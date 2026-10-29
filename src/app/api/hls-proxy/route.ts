import { NextRequest, NextResponse } from 'next/server';
import { UPSTREAM_HEADERS, getCachedM3u8, setCachedM3u8 } from '@/lib/upstreamCache';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const targetUrl = request.nextUrl.searchParams.get('url');
  if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
    return NextResponse.json({ error: 'Invalid or missing url parameter' }, { status: 400 });
  }

  // 1. Instant Memory Cache Hit for M3U8 Playlists (< 1ms)
  const cachedM3u8 = getCachedM3u8(targetUrl);
  if (cachedM3u8) {
    return new NextResponse(cachedM3u8, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300',
        'X-IMovie-Cache': 'HIT'
      }
    });
  }

  try {
    const reqHeaders: Record<string, string> = { ...UPSTREAM_HEADERS };
    const rangeHeader = request.headers.get('range');
    if (rangeHeader) {
      reqHeaders['Range'] = rangeHeader;
    }

    const upstream = await fetch(targetUrl, {
      headers: reqHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
      cache: 'no-store'
    });

    if (!upstream.ok && upstream.status !== 206) {
      return new NextResponse(`Upstream error: ${upstream.status}`, {
        status: upstream.status,
        headers: { 'Access-Control-Allow-Origin': '*' }
      });
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(upstream.headers.get('content-length') || '0');
    const lowerUrl = targetUrl.toLowerCase();

    // 2. Fast Zero-Copy Streaming for Video/Audio Binary Segments (.ts, .m4s, .mp4, etc.)
    const isDefinitelyBinarySegment =
      contentLength > 524288 ||
      contentType.includes('video/') ||
      contentType.includes('audio/') ||
      contentType.includes('mp2t') ||
      (lowerUrl.match(/\.(ts|m4s|mp4|aac|cmfv|cmfa)(\?|$)/) && !lowerUrl.includes('.m3u8'));

    if (isDefinitelyBinarySegment && upstream.body) {
      const resHeaders: Record<string, string> = {
        'Content-Type': contentType || 'video/mp2t',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400, immutable'
      };
      if (contentLength > 0) {
        resHeaders['Content-Length'] = String(contentLength);
      }
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        resHeaders['Content-Range'] = contentRange;
      }
      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: resHeaders
      });
    }

    // 3. Inspect Payload for M3U8 Playlists, WebVTT Subtitles, or Small Segments
    const arrayBuffer = await upstream.arrayBuffer();
    const headBytes = new Uint8Array(arrayBuffer.slice(0, 64));
    const headText = new TextDecoder().decode(headBytes).trimStart();

    if (headText.startsWith('#EXTM3U')) {
      const fullText = new TextDecoder().decode(arrayBuffer);
      const baseUrl = upstream.url || targetUrl;
      const childPlaylistUrls: string[] = [];

      const rewritten = fullText
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;

          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/g, (_match, uri) => {
              try {
                const abs = new URL(uri, baseUrl).toString();
                return `URI="/api/hls-proxy?url=${encodeURIComponent(abs)}"`;
              } catch {
                return _match;
              }
            });
          }

          try {
            const abs = new URL(trimmed, baseUrl).toString();
            if (abs.includes('.m3u8') || fullText.includes('#EXT-X-STREAM-INF')) {
              childPlaylistUrls.push(abs);
            }
            return `/api/hls-proxy?url=${encodeURIComponent(abs)}`;
          } catch {
            return line;
          }
        })
        .join('\n');

      setCachedM3u8(targetUrl, rewritten);

      // Background pre-warm the first variant playlist if this is a Master Playlist
      if (childPlaylistUrls.length > 0) {
        const firstVariant = childPlaylistUrls[0];
        if (!getCachedM3u8(firstVariant)) {
          fetch(firstVariant, { headers: UPSTREAM_HEADERS, signal: AbortSignal.timeout(5000) })
            .then((r) => (r.ok ? r.text() : ''))
            .then((txt) => {
              if (txt.trimStart().startsWith('#EXTM3U')) {
                const variantRewritten = txt
                  .split(/\r?\n/)
                  .map((l) => {
                    const tr = l.trim();
                    if (!tr) return l;
                    if (tr.startsWith('#')) {
                      return l.replace(/URI="([^"]+)"/g, (_m, u) => {
                        try {
                          return `URI="/api/hls-proxy?url=${encodeURIComponent(new URL(u, firstVariant).toString())}"`;
                        } catch {
                          return _m;
                        }
                      });
                    }
                    try {
                      return `/api/hls-proxy?url=${encodeURIComponent(new URL(tr, firstVariant).toString())}`;
                    } catch {
                      return l;
                    }
                  })
                  .join('\n');
                setCachedM3u8(firstVariant, variantRewritten);
              }
            })
            .catch(() => {});
        }
      }

      return new NextResponse(rewritten, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=300'
        }
      });
    }

    if (headText.startsWith('WEBVTT') || lowerUrl.endsWith('.vtt')) {
      return new NextResponse(arrayBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'text/vtt; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=86400'
        }
      });
    }

    if (
      contentType.includes('text/html') ||
      headText.toLowerCase().startsWith('<!doctype') ||
      headText.toLowerCase().startsWith('<html')
    ) {
      return new NextResponse('Upstream returned HTML instead of media stream', {
        status: 502,
        headers: { 'Access-Control-Allow-Origin': '*' }
      });
    }

    // Small binary segment
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType || 'video/mp2t',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400, immutable'
      }
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Failed to proxy HLS resource', message: err?.message || String(err) },
      { status: 502, headers: { 'Access-Control-Allow-Origin': '*' } }
    );
  }
}
