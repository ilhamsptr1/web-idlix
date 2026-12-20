import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UPSTREAM_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://nontongo.win/',
  Origin: 'https://nontongo.win'
};

export interface ExtractedStream {
  name: string;
  rawUrl: string;
  proxyUrl: string;
}

export interface ExtractedTrack {
  label: string;
  src: string;
  proxySrc: string;
}

export async function GET(request: NextRequest) {
  const imdb = (request.nextUrl.searchParams.get('imdb') || '').trim();
  if (!/^tt\d{6,10}$/.test(imdb)) {
    return NextResponse.json({ ok: false, error: 'Missing valid IMDb ID', streams: [], tracks: [] }, { status: 400 });
  }
  const type = request.nextUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie';
  const season = request.nextUrl.searchParams.get('s') || '1';
  const episode = request.nextUrl.searchParams.get('e') || '1';

  const playerUrl =
    type === 'tv'
      ? `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=tv&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}&autoplay=true`
      : `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=movie&autoplay=true`;

  try {
    const res = await fetch(playerUrl, {
      headers: UPSTREAM_HEADERS,
      cache: 'no-store'
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `Upstream player returned ${res.status}` },
        { status: 502 }
      );
    }

    const html = await res.text();

    // Extract candidate HLS streams from <button ... data-url="...">Name</button>
    const buttonMatches = [
      ...html.matchAll(/<button[^>]+data-url="([^"]+)"[^>]*>([\s\S]*?)<\/button>/gi)
    ];

    const candidates = buttonMatches
      .map((m) => {
        const rawUrl = m[1].split('#')[0].trim();
        const name = m[2].replace(/<[^>]+>/g, '').trim() || 'HD Stream';
        return { name, rawUrl };
      })
      .filter(
        (c) =>
          (c.rawUrl.startsWith('https://') || c.rawUrl.startsWith('http://')) &&
          !c.rawUrl.includes('player-backup.php')
      );

    // Extract VTT tracks
    const trackMatches = [
      ...html.matchAll(/<track[^>]+data-src="([^"]+)"[^>]+label="([^"]+)"/gi)
    ];
    const tracks: ExtractedTrack[] = trackMatches.map((m) => ({
      src: m[1].trim(),
      label: m[2].trim(),
      proxySrc: `/api/hls-proxy?url=${encodeURIComponent(m[1].trim())}`
    }));

    // Probe candidate streams in parallel (with 6s timeout) so we return working #EXTM3U streams first
    const verifiedChecks = await Promise.all(
      candidates.map(async (c) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        try {
          const probe = await fetch(c.rawUrl, {
            headers: UPSTREAM_HEADERS,
            signal: controller.signal,
            cache: 'no-store'
          });
          clearTimeout(timer);
          if (!probe.ok) return null;
          const text = await probe.text();
          if (text.trimStart().startsWith('#EXTM3U')) {
            return {
              name: c.name,
              rawUrl: c.rawUrl,
              proxyUrl: `/api/hls-proxy?url=${encodeURIComponent(c.rawUrl)}`
            } as ExtractedStream;
          }
          return null;
        } catch {
          clearTimeout(timer);
          return null;
        }
      })
    );

    const workingStreams = verifiedChecks.filter((s): s is ExtractedStream => Boolean(s));

    // Fallback to unprobed candidates if probe timed out
    const finalStreams: ExtractedStream[] =
      workingStreams.length > 0
        ? workingStreams
        : candidates.map((c) => ({
            name: c.name,
            rawUrl: c.rawUrl,
            proxyUrl: `/api/hls-proxy?url=${encodeURIComponent(c.rawUrl)}`
          }));

    return NextResponse.json({
      ok: finalStreams.length > 0,
      imdb,
      type,
      season,
      episode,
      streams: finalStreams,
      tracks
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to resolve movie stream' },
      { status: 500 }
    );
  }
}
