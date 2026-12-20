import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type ServerAvailabilityStatus = 'verified' | 'reachable' | 'unavailable' | 'offline';

export interface ServerProbeEntry {
  id: string;
  status: ServerAvailabilityStatus;
  latencyMs: number;
  score: number;
  detail: string;
  preferredIdMode?: 'imdb' | 'tmdb';
  verifiedTitle?: string;
}

export interface ServerProbeResponse {
  recommendedServerId: string;
  rankedServerIds: string[];
  multiembedIdMode: 'imdb' | 'tmdb';
  servers: Record<string, ServerProbeEntry>;
  probedAt: number;
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function latencyBonus(ms: number): number {
  if (ms <= 500) return 14;
  if (ms <= 1100) return 9;
  if (ms <= 2200) return 4;
  return 0;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

// Rejects cross-ID collisions where an upstream embed returns a movie from a different era.
function isYearCompatible(rawEmbedTitle: string, expectedYear: number): boolean {
  if (!expectedYear || expectedYear < 1920) return true;
  const m = /\b(19\d{2}|20\d{2})\b/.exec(rawEmbedTitle);
  if (!m) return true;
  const foundYear = Number(m[1]);
  return Math.abs(foundYear - expectedYear) <= 2;
}

async function readUpToBytes(
  res: Response,
  maxBytes: number,
  maxTextChars = 48000
): Promise<{ totalBytes: number; headText: string }> {
  if (!res.body) {
    const txt = await res.text();
    return { totalBytes: txt.length, headText: txt.slice(0, maxTextChars) };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let headText = '';
  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      totalBytes += value.byteLength;
      if (headText.length < maxTextChars) {
        headText += decoder.decode(value, { stream: true });
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return { totalBytes, headText };
}

async function probeVidLink(
  tmdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean
): Promise<ServerProbeEntry> {
  if (!tmdb) {
    return {
      id: 'vidlink-pro',
      status: 'unavailable',
      latencyMs: 0,
      score: -500,
      detail: 'TMDB ID tidak tersedia'
    };
  }
  const t0 = Date.now();
  try {
    const url =
      type === 'tv'
        ? `https://vidlink.pro/tv/${encodeURIComponent(tmdb)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
        : `https://vidlink.pro/movie/${encodeURIComponent(tmdb)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA, Referer: 'https://imovie.web.id/' },
      signal: AbortSignal.timeout(2800),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (r.status === 404 || r.status >= 500) {
      r.body?.cancel().catch(() => {});
      return {
        id: 'vidlink-pro',
        status: 'unavailable',
        latencyMs: ms,
        score: -500,
        detail: 'Judul belum tersedia di VidLink'
      };
    }
    const { totalBytes } = await readUpToBytes(r, 24000, 12000);
    if (totalBytes < 10000) {
      return {
        id: 'vidlink-pro',
        status: 'unavailable',
        latencyMs: ms,
        score: -500,
        detail: 'Halaman stream kosong'
      };
    }
    const baseScore = isIndo ? 156 : 128;
    return {
      id: 'vidlink-pro',
      status: 'reachable',
      latencyMs: ms,
      score: baseScore + latencyBonus(ms),
      detail: isIndo ? 'Server Film Indo HD siap (verifikasi judul otomatis)' : 'Stream HD siap + Sub Indo sinkron'
    };
  } catch {
    return {
      id: 'vidlink-pro',
      status: 'offline',
      latencyMs: Date.now() - t0,
      score: -900,
      detail: 'Tidak merespons'
    };
  }
}

async function probeVidSrcVip(
  primaryId: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean
): Promise<ServerProbeEntry> {
  const t0 = Date.now();
  try {
    const embedPath =
      type === 'tv'
        ? `tv/${encodeURIComponent(primaryId)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}?ds_lang=id`
        : `movie/${encodeURIComponent(primaryId)}?ds_lang=id`;
    const r = await fetch(`https://vsembed.ru/embed/${embedPath}`, {
      method: 'HEAD',
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://imovie.web.id/'
      },
      signal: AbortSignal.timeout(2400),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    r.body?.cancel().catch(() => {});
    if (r.status === 404) {
      return {
        id: 'vidsrc-vip',
        status: 'unavailable',
        latencyMs: ms,
        score: -500,
        detail: 'Judul tidak ditemukan (404)'
      };
    }
    if (r.status >= 500) {
      return {
        id: 'vidsrc-vip',
        status: 'offline',
        latencyMs: ms,
        score: -900,
        detail: `HTTP ${r.status}`
      };
    }
    const baseScore = isIndo ? 124 : 148;
    return {
      id: 'vidsrc-vip',
      status: 'reachable',
      latencyMs: ms,
      score: baseScore + latencyBonus(ms),
      detail: isIndo ? 'Siap + deteksi otomatis judul asli' : 'Server utama siap + Sub Indo sinkron'
    };
  } catch {
    return {
      id: 'vidsrc-vip',
      status: 'offline',
      latencyMs: Date.now() - t0,
      score: -1000,
      detail: 'Tidak merespons'
    };
  }
}

async function probeSingleMultiEmbed(
  url: string,
  mode: 'imdb' | 'tmdb'
): Promise<{ ok: boolean; hasSources: boolean; ms: number; mode: 'imdb' | 'tmdb' }> {
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://imovie.web.id/',
        Accept: 'text/html,*/*'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(4000),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (!r.ok) {
      r.body?.cancel().catch(() => {});
      return { ok: false, hasSources: false, ms, mode };
    }
    const { totalBytes, headText } = await readUpToBytes(r, 65000, 32000);
    const noSourceText = /there are no sources|no sources for this video|video not found/i.test(
      headText
    );
    // MultiEmbed's TMDB endpoint returns a ~19 KB notice page when a movie has no sources, and a >60 KB bundle with welcome-play-form when sources exist.
    const hasSources = totalBytes >= 60000 && !noSourceText;
    return { ok: true, hasSources, ms, mode };
  } catch {
    return { ok: false, hasSources: false, ms: Date.now() - t0, mode };
  }
}

async function probeMultiEmbed(
  imdb: string,
  tmdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean
): Promise<ServerProbeEntry> {
  if (!imdb && !tmdb) {
    return {
      id: 'multiembed',
      status: 'unavailable',
      latencyMs: 0,
      score: -500,
      detail: 'ID tidak tersedia'
    };
  }

  // Probe via TMDB mode first when tmdb exists because MultiEmbed validates TMDB IDs against its real source index (whereas IMDb mode returns a 677 KB shell even for missing IDs).
  const probeMode: 'imdb' | 'tmdb' = tmdb ? 'tmdb' : 'imdb';
  const probeUrl =
    probeMode === 'tmdb'
      ? type === 'tv'
        ? `https://multiembed.mov/?video_id=${encodeURIComponent(tmdb)}&tmdb=1&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
        : `https://multiembed.mov/?video_id=${encodeURIComponent(tmdb)}&tmdb=1`
      : type === 'tv'
        ? `https://multiembed.mov/?video_id=${encodeURIComponent(imdb)}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
        : `https://multiembed.mov/?video_id=${encodeURIComponent(imdb)}`;

  const res = await probeSingleMultiEmbed(probeUrl, probeMode);

  if (res.hasSources) {
    // When verified available via TMDB index, prefer IMDb playback URL if a real IMDb ID also exists, otherwise TMDB mode.
    const playbackMode: 'imdb' | 'tmdb' = imdb ? 'imdb' : 'tmdb';
    const baseScore = isIndo ? 146 : 132;
    return {
      id: 'multiembed',
      status: 'verified',
      latencyMs: res.ms,
      score: baseScore + latencyBonus(res.ms),
      detail: `Film asli terverifikasi tersedia (${playbackMode.toUpperCase()})`,
      preferredIdMode: playbackMode
    };
  }

  if (res.ok && !res.hasSources) {
    return {
      id: 'multiembed',
      status: 'unavailable',
      latencyMs: res.ms,
      score: -500,
      detail: 'Judul belum tersedia di MultiEmbed',
      preferredIdMode: imdb ? 'imdb' : 'tmdb'
    };
  }

  return {
    id: 'multiembed',
    status: 'reachable',
    latencyMs: res.ms,
    score: isIndo ? 115 : 120,
    detail: 'Cadangan MultiEmbed siap',
    preferredIdMode: imdb ? 'imdb' : 'tmdb'
  };
}

async function probeTwoEmbed(
  imdb: string,
  primaryId: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean,
  expectedYear: number
): Promise<ServerProbeEntry> {
  const targetId = imdb || primaryId;
  if (!targetId) {
    return { id: '2embed', status: 'unavailable', latencyMs: 0, score: -500, detail: 'ID kosong' };
  }
  const t0 = Date.now();
  try {
    const url =
      type === 'tv'
        ? `https://www.2embed.cc/embedtv/${encodeURIComponent(targetId)}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
        : `https://www.2embed.cc/embed/${encodeURIComponent(targetId)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA, Referer: 'https://imovie.web.id/' },
      signal: AbortSignal.timeout(2800),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (!r.ok) {
      return { id: '2embed', status: 'offline', latencyMs: ms, score: -800, detail: `HTTP ${r.status}` };
    }
    const html = await r.text();
    const rawTitle = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || '';
    const title = decodeHtmlEntities(rawTitle);
    const mirrors = html.match(/go\('([^']+)'\)/gi) || [];
    const hasDedicatedSwish = /streamsrcs\.2embed\.cc\/swish\?id=/i.test(html);

    if (mirrors.length === 0 || /^2embed\.cc\s*-\s*player$/i.test(title)) {
      return {
        id: '2embed',
        status: 'unavailable',
        latencyMs: ms,
        score: -500,
        detail: 'Tidak ada mirror untuk judul ini'
      };
    }

    if (!isYearCompatible(title, expectedYear)) {
      return {
        id: '2embed',
        status: 'unavailable',
        latencyMs: ms,
        score: -600,
        detail: `ID bentrok dengan judul lain (${title.slice(0, 32)})`
      };
    }

    // Dedicated Swish HLS stream plays immediately; non-Swish default mirror (vidsrc.buzz) frequently returns 403 on Indonesian titles.
    if (hasDedicatedSwish) {
      const baseScore = isIndo ? 168 : 120;
      return {
        id: '2embed',
        status: 'verified',
        latencyMs: ms,
        score: baseScore + latencyBonus(ms),
        detail: `Film asli terverifikasi (${title.slice(0, 34)})`,
        verifiedTitle: title
      };
    }

    return {
      id: '2embed',
      status: 'reachable',
      latencyMs: ms,
      score: (isIndo ? 64 : 102) + latencyBonus(ms),
      detail: `${mirrors.length} mirror cadangan (${title.slice(0, 28)})`,
      verifiedTitle: title
    };
  } catch {
    return {
      id: '2embed',
      status: 'offline',
      latencyMs: Date.now() - t0,
      score: -900,
      detail: 'Tidak merespons'
    };
  }
}

async function probeNontonGo(
  imdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean
): Promise<{ indoEntry: ServerProbeEntry; cloudEntry: ServerProbeEntry }> {
  const t0 = Date.now();
  if (!imdb) {
    return {
      indoEntry: {
        id: 'nontongo-indo',
        status: 'reachable',
        latencyMs: 0,
        score: 76,
        detail: 'Mode rantai cadangan TMDB'
      },
      cloudEntry: {
        id: 'nontongo-cloud',
        status: 'reachable',
        latencyMs: 0,
        score: 72,
        detail: 'Mode rantai cadangan TMDB'
      }
    };
  }

  try {
    const url =
      type === 'tv'
        ? `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=tv&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}&autoplay=true`
        : `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=movie&autoplay=true`;
    const r = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://nontongo.win/',
        Origin: 'https://nontongo.win'
      },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (!r.ok) {
      r.body?.cancel().catch(() => {});
      return {
        indoEntry: { id: 'nontongo-indo', status: 'reachable', latencyMs: ms, score: 75, detail: 'Rantai cadangan aktif' },
        cloudEntry: { id: 'nontongo-cloud', status: 'reachable', latencyMs: ms, score: 71, detail: 'Rantai cadangan aktif' }
      };
    }

    // Stream buttons sit around ~165 KB in NontonGo's player HTML, so read up to 200 KB to detect genuine direct HLS streams.
    const { totalBytes, headText } = await readUpToBytes(r, 200000, 200000);
    const pageTitle = headText.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || '';
    if (/failed fetching data/i.test(pageTitle) || totalBytes < 4000) {
      return {
        indoEntry: { id: 'nontongo-indo', status: 'unavailable', latencyMs: ms, score: -300, detail: 'Data judul tidak ditemukan' },
        cloudEntry: { id: 'nontongo-cloud', status: 'unavailable', latencyMs: ms, score: -300, detail: 'Data judul tidak ditemukan' }
      };
    }

    const overlayTitle = decodeHtmlEntities(
      headText.match(/<div id="tmdb-title-overlay">([\s\S]*?)<\/div>/i)?.[1]?.replace(/<[^>]+>/g, '') || ''
    );
    const realStreamBtns = [...headText.matchAll(/<button[^>]+data-url="([^"]+)"/gi)]
      .map((m) => m[1])
      .filter(
        (u) =>
          (u.startsWith('https://') || u.startsWith('http://')) &&
          !u.includes('player-backup') &&
          !u.includes('.php') &&
          !u.includes('svsoapp.nontongo.win/bl/')
      );

    if (realStreamBtns.length > 0) {
      const verifiedScore = (isIndo ? 178 : 138) + latencyBonus(ms);
      return {
        indoEntry: {
          id: 'nontongo-indo',
          status: 'verified',
          latencyMs: ms,
          score: verifiedScore,
          detail: `${realStreamBtns.length} stream HLS film asli siap (Bebas Iklan)`,
          verifiedTitle: overlayTitle || undefined
        },
        cloudEntry: {
          id: 'nontongo-cloud',
          status: 'verified',
          latencyMs: ms,
          score: verifiedScore - 18,
          detail: `Cloud HLS film asli siap (${realStreamBtns.length} sumber)`,
          verifiedTitle: overlayTitle || undefined
        }
      };
    }

    const fallbackScore = (isIndo ? 84 : 98) + latencyBonus(ms);
    return {
      indoEntry: {
        id: 'nontongo-indo',
        status: 'reachable',
        latencyMs: ms,
        score: fallbackScore,
        detail: 'Mode rantai cadangan Cinema HD'
      },
      cloudEntry: {
        id: 'nontongo-cloud',
        status: 'reachable',
        latencyMs: ms,
        score: fallbackScore - 4,
        detail: 'Cloud mirror cadangan'
      }
    };
  } catch {
    const ms = Date.now() - t0;
    return {
      indoEntry: { id: 'nontongo-indo', status: 'reachable', latencyMs: ms, score: 74, detail: 'Rantai cadangan lokal' },
      cloudEntry: { id: 'nontongo-cloud', status: 'reachable', latencyMs: ms, score: 70, detail: 'Rantai cadangan lokal' }
    };
  }
}

async function probeAutoEmbed(
  tmdb: string,
  imdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean
): Promise<ServerProbeEntry> {
  const t0 = Date.now();
  if (!tmdb && !imdb) {
    return { id: 'autoembed', status: 'unavailable', latencyMs: 0, score: -500, detail: 'ID kosong' };
  }
  try {
    const checkUrl = tmdb
      ? type === 'tv'
        ? `https://autoembed.co/tv/tmdb/${encodeURIComponent(tmdb)}-${encodeURIComponent(season)}-${encodeURIComponent(episode)}`
        : `https://autoembed.co/movie/tmdb/${encodeURIComponent(tmdb)}`
      : type === 'tv'
        ? `https://autoembed.co/tv/imdb/${encodeURIComponent(imdb)}-${encodeURIComponent(season)}-${encodeURIComponent(episode)}`
        : `https://autoembed.co/movie/imdb/${encodeURIComponent(imdb)}`;
    const r = await fetch(checkUrl, {
      headers: { 'User-Agent': BROWSER_UA, Referer: 'https://imovie.web.id/' },
      signal: AbortSignal.timeout(2400),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    r.body?.cancel().catch(() => {});
    if (!r.ok) {
      return {
        id: 'autoembed',
        status: 'unavailable',
        latencyMs: ms,
        score: -500,
        detail: 'Judul belum tersedia di AutoEmbed'
      };
    }
    return {
      id: 'autoembed',
      status: 'reachable',
      latencyMs: ms,
      score: (isIndo ? 104 : 86) + latencyBonus(ms),
      detail: 'Judul terdaftar di AutoEmbed'
    };
  } catch {
    return {
      id: 'autoembed',
      status: 'offline',
      latencyMs: Date.now() - t0,
      score: -900,
      detail: 'AutoEmbed sedang offline'
    };
  }
}

async function probeVidSrcBackup(
  imdb: string,
  primaryId: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string
): Promise<ServerProbeEntry> {
  const t0 = Date.now();
  try {
    const idParam = imdb ? `imdb=${encodeURIComponent(imdb)}` : `tmdb=${encodeURIComponent(primaryId)}`;
    const url =
      type === 'tv'
        ? `https://vidsrc.sh/embed/tv?${idParam}&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}`
        : `https://vidsrc.sh/embed/movie?${idParam}`;
    const r = await fetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': BROWSER_UA, Referer: 'https://imovie.web.id/' },
      signal: AbortSignal.timeout(2200),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    r.body?.cancel().catch(() => {});
    if (r.status === 404) {
      return { id: 'vidsrc-sh', status: 'unavailable', latencyMs: ms, score: -500, detail: 'Judul tidak ditemukan' };
    }
    if (r.status >= 500) {
      return { id: 'vidsrc-sh', status: 'offline', latencyMs: ms, score: -700, detail: `HTTP ${r.status}` };
    }
    return {
      id: 'vidsrc-sh',
      status: 'reachable',
      latencyMs: ms,
      score: 96 + latencyBonus(ms),
      detail: 'Mirror VidSrc aktif'
    };
  } catch {
    return { id: 'vidsrc-sh', status: 'offline', latencyMs: Date.now() - t0, score: -900, detail: 'Tidak merespons' };
  }
}

// SmashyStream serves HTTP 200 with a fake Kapwing.mp4 placeholder video when a title is 404; inspect body text to reject fake streams.
async function probeSmashyStream(url: string): Promise<ServerProbeEntry> {
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA, Referer: 'https://imovie.web.id/' },
      signal: AbortSignal.timeout(2400),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (!r.ok) {
      r.body?.cancel().catch(() => {});
      return { id: 'smashystream', status: 'unavailable', latencyMs: ms, score: -700, detail: `HTTP ${r.status}` };
    }
    const { headText } = await readUpToBytes(r, 16000, 16000);
    if (/there is nothing here|kapwing\.mp4|404/i.test(headText)) {
      return {
        id: 'smashystream',
        status: 'unavailable',
        latencyMs: ms,
        score: -700,
        detail: 'Judul tidak tersedia (placeholder ditolak)'
      };
    }
    return {
      id: 'smashystream',
      status: 'reachable',
      latencyMs: ms,
      score: 66 + latencyBonus(ms),
      detail: 'Server cadangan siap'
    };
  } catch {
    return { id: 'smashystream', status: 'offline', latencyMs: Date.now() - t0, score: -1000, detail: 'Offline' };
  }
}

const memCache = new Map<string, { payload: ServerProbeResponse; at: number }>();
const MAX_MEM_CACHE = 60;
const inflightProbes = new Map<string, Promise<ServerProbeResponse>>();

function getEdgeCache(): Cache | null {
  try {
    const c = (globalThis as any).caches?.default;
    return c && typeof c.match === 'function' ? (c as Cache) : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawImdb = (sp.get('imdb') || '').trim();
  const hasRealImdb = /^tt\d{6,10}$/.test(rawImdb) && !/^tt88\d{5}$/.test(rawImdb);
  const imdb = hasRealImdb ? rawImdb : '';
  const rawTmdb = (sp.get('tmdb') || '').trim();
  const tmdb = /^\d+$/.test(rawTmdb) && Number(rawTmdb) > 0 ? rawTmdb : '';
  const type: 'movie' | 'tv' = sp.get('type') === 'tv' ? 'tv' : 'movie';
  const season = (sp.get('s') || '1').trim() || '1';
  const episode = (sp.get('e') || '1').trim() || '1';
  const isIndo = sp.get('indo') === '1';
  const expectedYear = Number(sp.get('year') || '0') || 0;
  const forceFresh = sp.get('fresh') === '1';

  const primaryId = imdb || tmdb;
  if (!primaryId) {
    return NextResponse.json({ error: 'Missing media identifier' }, { status: 400 });
  }

  const cacheKey = `v3|${imdb || 'noimdb'}_${tmdb || 'notmdb'}|${type}|${season}|${episode}|${isIndo ? 'indo' : 'intl'}|${expectedYear}`;
  const edgeCache = getEdgeCache();
  const edgeReq = edgeCache
    ? new Request(
        `https://imovie-edge-cache.local/server-probe-v3?k=${encodeURIComponent(cacheKey)}`,
        { method: 'GET' }
      )
    : null;

  if (!forceFresh) {
    if (edgeCache && edgeReq) {
      try {
        const cached = await edgeCache.match(edgeReq);
        if (cached && cached.ok) {
          const json = await cached.json();
          return NextResponse.json(json, {
            headers: { 'Cache-Control': 'public, max-age=900, s-maxage=1800' }
          });
        }
      } catch {}
    }
    const memHit = memCache.get(cacheKey);
    if (memHit && Date.now() - memHit.at < 15 * 60 * 1000) {
      return NextResponse.json(memHit.payload, {
        headers: { 'Cache-Control': 'public, max-age=900, s-maxage=1800' }
      });
    }
  }

  let job = inflightProbes.get(cacheKey);
  if (!job) {
    job = (async (): Promise<ServerProbeResponse> => {
      // Batch 1: 6 concurrent probes (fits Cloudflare Workers' 6-connection pool without queueing)
      const [vidlink, nontongo, twoEmbed, multiembed, vidsrcVip, autoembed] = await Promise.all([
        probeVidLink(tmdb, type, season, episode, isIndo),
        probeNontonGo(imdb, type, season, episode, isIndo),
        probeTwoEmbed(imdb, primaryId, type, season, episode, isIndo, expectedYear),
        probeMultiEmbed(imdb, tmdb, type, season, episode, isIndo),
        probeVidSrcVip(primaryId, type, season, episode, isIndo),
        probeAutoEmbed(tmdb, imdb, type, season, episode, isIndo)
      ]);

      // Batch 2: quick backup checks
      const smashyUrl =
        type === 'tv'
          ? `https://smashystream.xyz/playere.php?${imdb ? `imdb=${encodeURIComponent(imdb)}` : `tmdb=${encodeURIComponent(primaryId)}`}&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}`
          : `https://smashystream.xyz/playere.php?${imdb ? `imdb=${encodeURIComponent(imdb)}` : `tmdb=${encodeURIComponent(primaryId)}`}`;

      const [vidsrcBackup, smashy] = await Promise.all([
        probeVidSrcBackup(imdb, primaryId, type, season, episode),
        isIndo
          ? Promise.resolve<ServerProbeEntry>({
              id: 'smashystream',
              status: 'unavailable',
              latencyMs: 0,
              score: -800,
              detail: 'Dinonaktifkan untuk mencegah video placeholder'
            })
          : probeSmashyStream(smashyUrl)
      ]);

      const anyUpstreamWorking =
        nontongo.indoEntry.status === 'verified' ||
        twoEmbed.status === 'verified' ||
        multiembed.status === 'verified' ||
        vidlink.status === 'reachable';
      if (
        !anyUpstreamWorking &&
        multiembed.status === 'unavailable' &&
        twoEmbed.status === 'unavailable' &&
        nontongo.indoEntry.status === 'unavailable'
      ) {
        nontongo.indoEntry.score = -400;
        nontongo.cloudEntry.score = -450;
      }

      const entries: ServerProbeEntry[] = [
        vidlink,
        vidsrcVip,
        multiembed,
        twoEmbed,
        nontongo.indoEntry,
        nontongo.cloudEntry,
        autoembed,
        vidsrcBackup,
        ...(!isIndo ? [smashy] : [])
      ];

      const servers: Record<string, ServerProbeEntry> = {};
      for (const entry of entries) {
        servers[entry.id] = entry;
      }

      const rankedServerIds = [...entries]
        .sort((a, b) => b.score - a.score)
        .map((x) => x.id);

      const recommendedServerId =
        rankedServerIds[0] || (isIndo ? 'vidlink-pro' : 'vidsrc-vip');
      const multiembedIdMode: 'imdb' | 'tmdb' =
        multiembed.preferredIdMode || (imdb ? 'imdb' : 'tmdb');

      const payload: ServerProbeResponse = {
        recommendedServerId,
        rankedServerIds,
        multiembedIdMode,
        servers,
        probedAt: Date.now()
      };

      if (memCache.size >= MAX_MEM_CACHE) {
        const oldest = memCache.keys().next().value;
        if (oldest) memCache.delete(oldest);
      }
      memCache.set(cacheKey, { payload, at: Date.now() });

      if (edgeCache && edgeReq) {
        try {
          await edgeCache.put(
            edgeReq,
            NextResponse.json(payload, {
              headers: { 'Cache-Control': 'public, max-age=900, s-maxage=1800' }
            })
          );
        } catch {}
      }

      return payload;
    })().finally(() => {
      inflightProbes.delete(cacheKey);
    });

    inflightProbes.set(cacheKey, job);
  }

  const result = await job;
  return NextResponse.json(result, {
    headers: {
      'Cache-Control': forceFresh
        ? 'no-store'
        : 'public, max-age=900, s-maxage=1800'
    }
  });
}
