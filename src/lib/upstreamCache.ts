import { getAllCatalog } from '@/lib/store';

export interface UpstreamStreamCandidate {
  name: string;
  rawUrl: string;
  proxyUrl: string;
}

export interface UpstreamTrackCandidate {
  label: string;
  src: string;
}

export interface UpstreamPlayerData {
  title: string;
  backdrop: string;
  streams: UpstreamStreamCandidate[];
  tracks: UpstreamTrackCandidate[];
  fetchedAt: number;
}

export const UPSTREAM_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://nontongo.win/',
  Origin: 'https://nontongo.win',
  Accept: '*/*',
  Connection: 'keep-alive'
};

const playerCache = new Map<string, UpstreamPlayerData>();
const inflightPlayerRequests = new Map<string, Promise<UpstreamPlayerData>>();

// Circuit breaker: when nontongo.win has a Cloudflare 504/502 outage, skip waiting for 2 minutes
// so Server 1 & Server 2 open in <5ms instead of hanging for 4.5s!
let nontongoDownUntil = 0;

const m3u8Cache = new Map<string, { body: string; at: number }>();
const MAX_M3U8_CACHE = 250;

export function getCachedM3u8(url: string): string | null {
  const hit = m3u8Cache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > 10 * 60 * 1000) {
    m3u8Cache.delete(url);
    return null;
  }
  return hit.body;
}

export function setCachedM3u8(url: string, body: string): void {
  if (m3u8Cache.size >= MAX_M3U8_CACHE) {
    const oldestKey = m3u8Cache.keys().next().value;
    if (oldestKey) m3u8Cache.delete(oldestKey);
  }
  m3u8Cache.set(url, { body, at: Date.now() });
}

function rewriteM3u8Playlist(fullText: string, baseUrl: string): string {
  return fullText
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
        return `/api/hls-proxy?url=${encodeURIComponent(abs)}`;
      } catch {
        return line;
      }
    })
    .join('\n');
}

export function getInstantPlayerData(
  imdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  slug?: string
): UpstreamPlayerData {
  const key = `${imdb}|${type}|${season}|${episode}`;
  const cached = playerCache.get(key);
  if (cached && cached.streams.length > 0 && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached;
  }

  fetchUpstreamPlayerData(imdb, type, season, episode).catch(() => {});

  const catalog = getAllCatalog();
  const item =
    (slug ? catalog.find((it) => it.slug === slug) : undefined) ||
    catalog.find((it) => it.imdbId === imdb);

  const title = item ? `${item.title} (${item.year})` : 'IMovie 4K Cinema';
  const backdrop = item?.backdrop || item?.poster || '';

  return {
    title,
    backdrop,
    streams: [],
    tracks: cached?.tracks || [],
    fetchedAt: Date.now()
  };
}

export async function fetchUpstreamPlayerData(
  imdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string
): Promise<UpstreamPlayerData> {
  const key = `${imdb}|${type}|${season}|${episode}`;
  const cached = playerCache.get(key);
  if (
    cached &&
    Date.now() - cached.fetchedAt < (cached.streams.length > 0 ? 30 * 60 * 1000 : 60 * 1000)
  ) {
    return cached;
  }

  const catalog = getAllCatalog();
  const localItem = catalog.find((it) => it.imdbId === imdb);
  const fallbackTitle = localItem ? `${localItem.title} (${localItem.year})` : 'IMovie 4K Cinema';
  const fallbackBackdrop = localItem?.backdrop || localItem?.poster || '';

  // Fast circuit-breaker: if nontongo.win recently returned 5xx, wait briefly (10s)
  if (Date.now() < nontongoDownUntil) {
    return {
      title: fallbackTitle,
      backdrop: fallbackBackdrop,
      streams: [],
      tracks: [],
      fetchedAt: Date.now()
    };
  }

  const inflight = inflightPlayerRequests.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = (async (): Promise<UpstreamPlayerData> => {
    const playerUrl =
      type === 'tv'
        ? `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=tv&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}&autoplay=true`
        : `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=movie&autoplay=true`;

    try {
      const res = await fetch(playerUrl, {
        headers: UPSTREAM_HEADERS,
        signal: AbortSignal.timeout(5000),
        cache: 'no-store'
      });

      if (!res.ok) {
        if (res.status >= 500) {
          nontongoDownUntil = Date.now() + 15 * 1000;
        }
        throw new Error(`Upstream status ${res.status}`);
      }

      const html = await res.text();

      const titleMatch = html.match(/<div id="tmdb-title-overlay">([\s\S]*?)<\/div>/i);
      const title = (titleMatch?.[1] || fallbackTitle)
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&#039;/g, "'")
        .replace(/&quot;/g, '"')
        .trim();

      const backdropMatch = html.match(/id="backdrop-div"[^>]+background:url\('([^']+)'\)/i);
      const backdrop = backdropMatch?.[1] || fallbackBackdrop;

      const buttonMatches = [
        ...html.matchAll(/<button[^>]+data-url="([^"]+)"[^>]*>([\s\S]*?)<\/button>/gi)
      ];

      // Filter out dead svsoapp.nontongo.win/bl/ (returns 404) and .php backup pages
      const rawCandidates: UpstreamStreamCandidate[] = buttonMatches
        .map((m) => {
          const rawUrl = m[1].split('#')[0].trim();
          const name = m[2].replace(/<[^>]+>/g, '').trim() || 'HD Stream';
          return {
            name,
            rawUrl,
            proxyUrl: `/api/hls-proxy?url=${encodeURIComponent(rawUrl)}`
          };
        })
        .filter(
          (c) =>
            (c.rawUrl.startsWith('https://') || c.rawUrl.startsWith('http://')) &&
            !c.rawUrl.includes('player-backup') &&
            !c.rawUrl.includes('.php') &&
            !c.rawUrl.includes('svsoapp.nontongo.win/bl/')
        );

      const verifiedUpstream: UpstreamStreamCandidate[] = [];
      if (rawCandidates.length > 0) {
        await Promise.all(
          rawCandidates.map(async (cand) => {
            try {
              const probe = await fetch(cand.rawUrl, {
                headers: UPSTREAM_HEADERS,
                signal: AbortSignal.timeout(4500),
                cache: 'no-store'
              });
              if (!probe.ok) return;
              const txt = await probe.text();
              if (txt.trimStart().startsWith('#EXTM3U')) {
                const rewritten = rewriteM3u8Playlist(txt, probe.url || cand.rawUrl);
                setCachedM3u8(cand.rawUrl, rewritten);
                verifiedUpstream.push(cand);
              }
            } catch {
              // Ignore dead/timeout candidate
            }
          })
        );
      }

      const trackMatches = [
        ...html.matchAll(/<track[^>]+data-src="([^"]+)"[^>]+label="([^"]+)"/gi)
      ];
      const tracks: UpstreamTrackCandidate[] = trackMatches.map((m) => ({
        src: m[1].trim(),
        label: m[2].trim()
      }));

      const data: UpstreamPlayerData = {
        title,
        backdrop,
        streams: verifiedUpstream,
        tracks,
        fetchedAt: Date.now()
      };

      playerCache.set(key, data);
      return data;
    } catch {
      nontongoDownUntil = Date.now() + 10 * 1000;
      const fallbackData: UpstreamPlayerData = {
        title: fallbackTitle,
        backdrop: fallbackBackdrop,
        streams: [],
        tracks: [],
        fetchedAt: Date.now()
      };
      playerCache.set(key, fallbackData);
      return fallbackData;
    } finally {
      inflightPlayerRequests.delete(key);
    }
  })();

  inflightPlayerRequests.set(key, promise);
  return promise;
}
