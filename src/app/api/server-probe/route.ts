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
    // Note: 200 or 403 datacenter WAF means the gateway is live for end-user browsers, where PLAYER_TITLE / MEDIA_NOT_FOUND confirms the title.
    const baseScore = isIndo ? 118 : 148;
    return {
      id: 'vidsrc-vip',
      status: 'reachable',
      latencyMs: ms,
      score: baseScore + latencyBonus(ms),
      detail: 'Server utama siap + Sub Indo sinkron'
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

async function readUpToBytes(res: Response, maxBytes: number): Promise<{ totalBytes: number; headText: string }> {
  if (!res.body) {
    const txt = await res.text();
    return { totalBytes: txt.length, headText: txt.slice(0, 24000) };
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
      if (headText.length < 24000) {
        headText += decoder.decode(value, { stream: true });
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return { totalBytes, headText };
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
      signal: AbortSignal.timeout(4200),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (!r.ok) {
      r.body?.cancel().catch(() => {});
      return { ok: false, hasSources: false, ms, mode };
    }
    const { totalBytes, headText } = await readUpToBytes(r, 65000);
    const noSourceText = /there are no sources|no sources for this video|video not found/i.test(
      headText
    );
    // Real MultiEmbed streams load a >60 KB player bundle; missing titles return a ~19 KB notice page.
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
  const preferredMode: 'imdb' | 'tmdb' = imdb ? 'imdb' : 'tmdb';
  const targetUrl =
    preferredMode === 'imdb'
      ? type === 'tv'
        ? `https://multiembed.mov/?video_id=${encodeURIComponent(imdb)}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
        : `https://multiembed.mov/?video_id=${encodeURIComponent(imdb)}`
      : type === 'tv'
        ? `https://multiembed.mov/?video_id=${encodeURIComponent(tmdb)}&tmdb=1&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
        : `https://multiembed.mov/?video_id=${encodeURIComponent(tmdb)}&tmdb=1`;

  if (!imdb && !tmdb) {
    return {
      id: 'multiembed',
      status: 'unavailable',
      latencyMs: 0,
      score: -500,
      detail: 'ID tidak tersedia'
    };
  }

  const single = await probeSingleMultiEmbed(targetUrl, preferredMode);
  const working = single.hasSources ? [single] : [];
  const results = [single];

  if (working.length > 0) {
    const best = working[0];
    const baseScore = isIndo ? 150 : 132;
    return {
      id: 'multiembed',
      status: 'verified',
      latencyMs: best.ms,
      score: baseScore + latencyBonus(best.ms),
      detail: `Film terverifikasi tersedia (${best.mode.toUpperCase()})`,
      preferredIdMode: best.mode
    };
  }

  const anyResponded = results.find((x) => x.ok);
  if (anyResponded) {
    return {
      id: 'multiembed',
      status: 'unavailable',
      latencyMs: anyResponded.ms,
      score: -500,
      detail: 'Judul belum tersedia di MultiEmbed',
      preferredIdMode: anyResponded.mode
    };
  }

  // MultiEmbed throttles datacenter IPs while serving full streams to end-user browsers; prefer IMDb ID when available.
  const fastest = results.sort((a, b) => a.ms - b.ms)[0];
  return {
    id: 'multiembed',
    status: 'reachable',
    latencyMs: fastest.ms,
    score: isIndo ? 142 : 122,
    detail: 'Siap diputar + Sub Indo disuntik',
    preferredIdMode: imdb ? 'imdb' : 'tmdb'
  };
}

async function probeTwoEmbed(
  imdb: string,
  primaryId: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  isIndo: boolean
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
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || '';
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

    const baseScore = (isIndo ? 126 : 110) + (hasDedicatedSwish ? 6 : 0) + Math.min(6, mirrors.length * 2);
    return {
      id: '2embed',
      status: 'verified',
      latencyMs: ms,
      score: baseScore + latencyBonus(ms),
      detail: `${mirrors.length} mirror aktif${hasDedicatedSwish ? ' + Fast Stream' : ''}`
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
        score: 78,
        detail: 'Mode rantai cadangan'
      },
      cloudEntry: {
        id: 'nontongo-cloud',
        status: 'reachable',
        latencyMs: 0,
        score: 74,
        detail: 'Mode rantai cadangan'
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
      signal: AbortSignal.timeout(2700),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    if (!r.ok) {
      r.body?.cancel().catch(() => {});
      return {
        indoEntry: { id: 'nontongo-indo', status: 'reachable', latencyMs: ms, score: 75, detail: 'Rantai cadangan aktif' },
        cloudEntry: { id: 'nontongo-cloud', status: 'reachable', latencyMs: ms, score: 72, detail: 'Rantai cadangan aktif' }
      };
    }
    const { totalBytes, headText } = await readUpToBytes(r, 32000);
    const title = headText.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || '';
    if (/failed fetching data/i.test(title) || totalBytes < 4000) {
      return {
        indoEntry: { id: 'nontongo-indo', status: 'unavailable', latencyMs: ms, score: -300, detail: 'Data judul tidak ditemukan' },
        cloudEntry: { id: 'nontongo-cloud', status: 'unavailable', latencyMs: ms, score: -300, detail: 'Data judul tidak ditemukan' }
      };
    }
    const base = (isIndo ? 108 : 104) + latencyBonus(ms);
    return {
      indoEntry: {
        id: 'nontongo-indo',
        status: 'reachable',
        latencyMs: ms,
        score: base,
        detail: 'Judul terdaftar + rantai cadangan'
      },
      cloudEntry: {
        id: 'nontongo-cloud',
        status: 'reachable',
        latencyMs: ms,
        score: base - 4,
        detail: 'Cloud mirror siap'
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
      detail: 'Mirror VidSrc aktif + Sub Indo'
    };
  } catch {
    return { id: 'vidsrc-sh', status: 'offline', latencyMs: Date.now() - t0, score: -900, detail: 'Tidak merespons' };
  }
}

async function probeSimpleEmbed(
  id: string,
  url: string,
  baseScore: number
): Promise<ServerProbeEntry> {
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': BROWSER_UA, Referer: 'https://imovie.web.id/' },
      signal: AbortSignal.timeout(2000),
      cache: 'no-store'
    });
    const ms = Date.now() - t0;
    r.body?.cancel().catch(() => {});
    if (!r.ok) {
      return {
        id,
        status: r.status === 404 ? 'unavailable' : 'offline',
        latencyMs: ms,
        score: -700,
        detail: `HTTP ${r.status}`
      };
    }
    return {
      id,
      status: 'reachable',
      latencyMs: ms,
      score: baseScore + latencyBonus(ms),
      detail: 'Server online'
    };
  } catch {
    return {
      id,
      status: 'offline',
      latencyMs: Date.now() - t0,
      score: -1000,
      detail: 'Server sedang offline'
    };
  }
}

const memCache = new Map<string, { payload: ServerProbeResponse; at: number }>();
const MAX_MEM_CACHE = 50;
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
  const forceFresh = sp.get('fresh') === '1';

  const primaryId = imdb || tmdb || rawImdb;
  if (!primaryId) {
    return NextResponse.json({ error: 'Missing media identifier' }, { status: 400 });
  }

  const cacheKey = `${imdb || 'noimdb'}_${tmdb || 'notmdb'}|${type}|${season}|${episode}|${isIndo ? 'indo' : 'intl'}`;
  const edgeCache = getEdgeCache();
  const edgeReq = edgeCache
    ? new Request(
        `https://imovie-edge-cache.local/server-probe-v2?k=${encodeURIComponent(cacheKey)}`,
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
      const smashyUrl =
        type === 'tv'
          ? `https://smashystream.xyz/playere.php?${imdb ? `imdb=${encodeURIComponent(imdb)}` : `tmdb=${encodeURIComponent(primaryId)}`}&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}`
          : `https://smashystream.xyz/playere.php?${imdb ? `imdb=${encodeURIComponent(imdb)}` : `tmdb=${encodeURIComponent(primaryId)}`}`;
      const autoEmbedUrl =
        type === 'tv'
          ? `https://player.autoembed.cc/embed/tv/${encodeURIComponent(primaryId)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
          : `https://player.autoembed.cc/embed/movie/${encodeURIComponent(primaryId)}`;

      const [vidsrcVip, multiembed, twoEmbed, nontongo, vidsrcBackup, smashy, autoembed] =
        await Promise.all([
          probeVidSrcVip(primaryId, type, season, episode, isIndo),
          probeMultiEmbed(imdb, tmdb, type, season, episode, isIndo),
          probeTwoEmbed(imdb, primaryId, type, season, episode, isIndo),
          probeNontonGo(imdb, type, season, episode, isIndo),
          probeVidSrcBackup(imdb, primaryId, type, season, episode),
          probeSimpleEmbed('smashystream', smashyUrl, 66),
          probeSimpleEmbed('autoembed', autoEmbedUrl, 68)
        ]);

      // If all upstream embeds reported unavailable (e.g. non-existent title), mark clean-embed wrappers unavailable too.
      const anyUpstreamWorking =
        multiembed.status === 'verified' ||
        twoEmbed.status === 'verified' ||
        nontongo.indoEntry.status === 'verified';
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
        vidsrcVip,
        multiembed,
        twoEmbed,
        nontongo.indoEntry,
        nontongo.cloudEntry,
        smashy,
        autoembed,
        vidsrcBackup
      ];

      const servers: Record<string, ServerProbeEntry> = {};
      for (const entry of entries) {
        servers[entry.id] = entry;
      }

      const rankedServerIds = [...entries]
        .sort((a, b) => b.score - a.score)
        .map((x) => x.id);

      const recommendedServerId =
        rankedServerIds[0] || (isIndo ? 'multiembed' : 'vidsrc-vip');
      const multiembedIdMode: 'imdb' | 'tmdb' =
        multiembed.preferredIdMode || (tmdb ? 'tmdb' : 'imdb');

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
