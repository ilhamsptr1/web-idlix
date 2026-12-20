import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Cue {
  start: number;
  end: number;
  text: string;
}

interface TrackCandidate {
  src: string;
  tag: string;
  needsUpstreamHeaders?: boolean;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'Timing-Allow-Origin': '*'
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const NONTONGO_HEADERS: Record<string, string> = {
  'User-Agent': BROWSER_UA,
  Referer: 'https://nontongo.win/',
  Origin: 'https://nontongo.win',
  Accept: '*/*'
};

const SPAM_RE =
  /(?:https?:\/\/|www\.|opensubtitles|subscene|yify|support us|advertis|donate|sub(?:title)?s? by|translated by|synced? (?:and|&) corrected|downloaded from|livestream|telegram|whatsapp|vip member)/i;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function parseTime(raw: string): number {
  const t = raw.trim().replace(',', '.');
  const c1 = t.indexOf(':');
  if (c1 === -1) return Number(t);
  const c2 = t.indexOf(':', c1 + 1);
  if (c2 === -1) {
    return Number(t.slice(0, c1)) * 60 + Number(t.slice(c1 + 1));
  }
  return (
    Number(t.slice(0, c1)) * 3600 +
    Number(t.slice(c1 + 1, c2)) * 60 +
    Number(t.slice(c2 + 1))
  );
}

function fmtTime(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const ms = totalMs % 1000;
  const totalSec = (totalMs - ms) / 1000;
  const s = totalSec % 60;
  const totalMin = (totalSec - s) / 60;
  const m = totalMin % 60;
  const h = (totalMin - m) / 60;
  const p2 = (n: number) => (n < 10 ? '0' + n : String(n));
  const p3 = (n: number) => (n < 10 ? '00' + n : n < 100 ? '0' + n : String(n));
  return `${p2(h)}:${p2(m)}:${p2(s)}.${p3(ms)}`;
}

function cleanCueLine(line: string): string {
  let out = line;
  if (out.indexOf('<') !== -1) out = out.replace(/<[^>]+>/g, '');
  if (out.indexOf('{') !== -1) out = out.replace(/\{\\[^}]*\}/g, '');
  if (out.indexOf('&') !== -1) {
    out = out
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'");
  }
  return out.trim();
}

function isSpamCue(body: string): boolean {
  const low = body.toLowerCase();
  if (
    low.indexOf('http') === -1 &&
    low.indexOf('www.') === -1 &&
    low.indexOf('.com') === -1 &&
    low.indexOf('.org') === -1 &&
    low.indexOf('.net') === -1 &&
    low.indexOf('.io') === -1 &&
    low.indexOf('sub') === -1 &&
    low.indexOf('translat') === -1 &&
    low.indexOf('sync') === -1 &&
    low.indexOf('download') === -1 &&
    low.indexOf('telegram') === -1 &&
    low.indexOf('whatsapp') === -1 &&
    low.indexOf('iklan') === -1 &&
    low.indexOf('donate') === -1
  ) {
    return false;
  }
  return SPAM_RE.test(body) || /\b[a-z0-9-]+\.(?:com|ru|net|org|io|me|tv|cc|xyz|club)\b/i.test(body);
}

// Subscene and OpenSubtitles files occasionally arrive in UTF-16 or Windows-1252.
function decodeSubtitleBuffer(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function parseAssDialogue(text: string): Cue[] {
  const lines = text.split(/\r?\n/);
  const cues: Cue[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith('Dialogue:')) continue;
    const parts = line.slice(9).split(',');
    if (parts.length < 10) continue;
    const start = parseTime(parts[1]);
    const end = parseTime(parts[2]);
    if (!isFinite(start) || !isFinite(end) || end <= start) continue;
    const rawBody = parts
      .slice(9)
      .join(',')
      .replace(/\\[Nn]/g, '\n');
    const cleaned = rawBody
      .split('\n')
      .map(cleanCueLine)
      .filter(Boolean)
      .join('\n');
    if (!cleaned || isSpamCue(cleaned)) continue;
    cues.push({ start, end, text: cleaned });
  }
  cues.sort((a, b) => a.start - b.start);
  return cues;
}

function parseSubtitles(raw: string): Cue[] {
  const trimmed = raw.replace(/^\uFEFF/, '').trimStart();
  if (!trimmed || /^<!doctype|^<html/i.test(trimmed)) return [];

  if (trimmed.indexOf('-->') === -1) {
    if (trimmed.indexOf('Dialogue:') !== -1) return parseAssDialogue(trimmed);
    return [];
  }

  const lines = trimmed.split(/\r?\n/);
  const cues: Cue[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const arrowIdx = line.indexOf('-->');
    if (arrowIdx === -1) {
      i++;
      continue;
    }

    const startRaw = line.slice(0, arrowIdx);
    const rightSide = line.slice(arrowIdx + 3).trim();
    const spaceIdx = rightSide.search(/\s/);
    const endRaw = spaceIdx === -1 ? rightSide : rightSide.slice(0, spaceIdx);

    const start = parseTime(startRaw);
    const end = parseTime(endRaw);
    i++;

    const textLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      if (!cur.trim()) {
        i++;
        break;
      }
      if (cur.indexOf('-->') !== -1) {
        break;
      }
      // Handle malformed SRT files missing blank lines before the next numeric cue index.
      if (
        /^\d+$/.test(cur.trim()) &&
        i + 1 < lines.length &&
        lines[i + 1].indexOf('-->') !== -1
      ) {
        i++;
        break;
      }
      const cleaned = cleanCueLine(cur);
      if (cleaned) textLines.push(cleaned);
      i++;
    }

    if (!textLines.length || !isFinite(start) || !isFinite(end) || end <= start) continue;
    const body = textLines.join('\n');
    if (isSpamCue(body)) continue;
    cues.push({ start, end, text: body });
  }

  cues.sort((x, y) => x.start - y.start);
  return cues;
}

function buildVtt(cues: Cue[]): string {
  const out = new Array<string>(cues.length * 4 + 2);
  let p = 0;
  out[p++] = 'WEBVTT';
  out[p++] = '';
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    out[p++] = String(i + 1);
    out[p++] = `${fmtTime(c.start)} --> ${fmtTime(c.end)}`;
    out[p++] = c.text;
    out[p++] = '';
  }
  return out.join('\n');
}

async function translateBatch(texts: string[]): Promise<string[]> {
  const joined = texts.map((t, i) => `#${i}#\n${t}`).join('\n');
  const res = await fetch(
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'q=' + encodeURIComponent(joined),
      signal: AbortSignal.timeout(5500),
      cache: 'no-store'
    }
  );
  if (!res.ok) throw new Error('translate ' + res.status);
  const data: any = await res.json();
  const full: string = (data?.[0] || []).map((seg: any) => seg?.[0] || '').join('');
  const out: string[] = new Array(texts.length).fill('');
  const parts = full.split(/#\s*(\d+)\s*#/);
  for (let i = 1; i < parts.length; i += 2) {
    const n = Number(parts[i]);
    if (n >= 0 && n < texts.length) out[n] = (parts[i + 1] || '').trim();
  }
  return out;
}

async function translateCues(cues: Cue[]): Promise<Cue[]> {
  const batches: { from: number; texts: string[] }[] = [];
  let cur: string[] = [];
  let curStart = 0;
  let size = 0;
  for (let i = 0; i < cues.length; i++) {
    const t = cues[i].text;
    if (cur.length >= 75 || size + t.length > 4500) {
      batches.push({ from: curStart, texts: cur });
      cur = [];
      size = 0;
      curStart = i;
    }
    cur.push(t);
    size += t.length + 8;
  }
  if (cur.length) batches.push({ from: curStart, texts: cur });

  const translated: string[] = cues.map((c) => c.text);
  const concurrency = Math.min(10, batches.length || 1);
  let pointer = 0;
  async function worker() {
    while (pointer < batches.length) {
      const my = batches[pointer++];
      try {
        const res = await translateBatch(my.texts);
        for (let k = 0; k < res.length; k++) {
          if (res[k]) translated[my.from + k] = res[k];
        }
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return cues.map((c, i) => ({ start: c.start, end: c.end, text: translated[i] }));
}

async function fetchWyzieTracks(
  mediaId: string,
  langCode: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string,
  tag: string
): Promise<TrackCandidate[]> {
  const key = process.env.WYZIE_API_KEY;
  if (!key || !mediaId) return [];
  try {
    const q = new URLSearchParams({ id: mediaId, language: langCode, key });
    if (type === 'tv') {
      q.set('season', season);
      q.set('episode', episode);
    }
    const r = await fetch(`https://sub.wyzie.io/search?${q.toString()}`, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(4800),
      cache: 'no-store'
    });
    if (!r.ok) return [];
    const arr = await r.json();
    if (!Array.isArray(arr)) return [];
    const clean = arr.filter((s: any) => s?.url && !s?.isHearingImpaired);
    const hi = arr.filter((s: any) => s?.url && s?.isHearingImpaired);
    return clean
      .concat(hi)
      .slice(0, 4)
      .map((s: any) => ({ src: String(s.url), tag }));
  } catch {
    return [];
  }
}

async function fetchOpenSubtitlesTracks(
  imdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string
): Promise<{
  indo: TrackCandidate[];
  eng: TrackCandidate[];
  other: TrackCandidate[];
}> {
  if (!imdb) return { indo: [], eng: [], other: [] };
  try {
    const osPath =
      type === 'tv'
        ? `series/${encodeURIComponent(imdb)}:${encodeURIComponent(season)}:${encodeURIComponent(episode)}`
        : `movie/${encodeURIComponent(imdb)}`;
    const r = await fetch(`https://opensubtitles-v3.strem.io/subtitles/${osPath}.json`, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
      cache: 'no-store'
    });
    if (!r.ok) return { indo: [], eng: [], other: [] };
    const data: any = await r.json();
    const subs: Array<{ lang: string; url: string }> = Array.isArray(data?.subtitles)
      ? data.subtitles
      : [];
    const indoExact = subs.filter((s) => (s.lang === 'ind' || s.lang === 'id') && s.url);
    const malayFallback = subs.filter((s) => s.lang === 'may' && s.url);
    const eng = subs.filter((s) => (s.lang === 'eng' || s.lang === 'en') && s.url);
    const preferred = new Set(['fre', 'spa', 'por', 'pob', 'ger', 'ita', 'dut', 'nld']);
    const otherRaw = subs.filter(
      (s) => s.url && !['ind', 'id', 'may', 'eng', 'en'].includes(s.lang)
    );
    const other = [
      ...otherRaw.filter((s) => preferred.has(s.lang)),
      ...otherRaw.filter((s) => !preferred.has(s.lang))
    ];
    return {
      indo: [...indoExact, ...malayFallback]
        .slice(0, 4)
        .map((s) => ({ src: s.url, tag: 'opensubtitles-id' })),
      eng: eng.slice(0, 3).map((s) => ({ src: s.url, tag: 'opensubtitles-en' })),
      other: other.slice(0, 3).map((s) => ({ src: s.url, tag: 'other-translated-id' }))
    };
  } catch {
    return { indo: [], eng: [], other: [] };
  }
}

// Lightweight <track> HTML lookup without M3U8 probing or catalog scanning.
async function fetchNontonGoTracks(
  imdb: string,
  type: 'movie' | 'tv',
  season: string,
  episode: string
): Promise<{ indo: TrackCandidate[]; eng: TrackCandidate[] }> {
  if (!imdb) return { indo: [], eng: [] };
  try {
    const url =
      type === 'tv'
        ? `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=tv&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode)}&autoplay=true`
        : `https://nontongo.win/01aus/player.php?id=${encodeURIComponent(imdb)}&type=movie&autoplay=true`;
    const r = await fetch(url, {
      headers: NONTONGO_HEADERS,
      signal: AbortSignal.timeout(2800),
      cache: 'no-store'
    });
    if (!r.ok) return { indo: [], eng: [] };
    const html = await r.text();
    const indo: TrackCandidate[] = [];
    const eng: TrackCandidate[] = [];
    const re = /<track[^>]+data-src="([^"]+)"[^>]+label="([^"]+)"/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const src = m[1].trim();
      const label = m[2].trim();
      if (/indonesia/i.test(label)) {
        indo.push({ src, tag: 'indonesian', needsUpstreamHeaders: true });
      } else if (/^english/i.test(label)) {
        eng.push({ src, tag: 'english', needsUpstreamHeaders: true });
      }
    }
    return { indo: indo.slice(0, 2), eng: eng.slice(0, 2) };
  } catch {
    return { indo: [], eng: [] };
  }
}

async function downloadFirstValidTrack(
  candidates: TrackCandidate[]
): Promise<{ cues: Cue[]; tag: string } | null> {
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    try {
      const headers = cand.needsUpstreamHeaders
        ? NONTONGO_HEADERS
        : { 'User-Agent': BROWSER_UA, Accept: '*/*' };
      let r = await fetch(cand.src, {
        headers,
        signal: AbortSignal.timeout(4500),
        cache: 'no-store'
      });
      if (!r.ok && cand.src.includes('nontongo.win') && !cand.needsUpstreamHeaders) {
        r = await fetch(cand.src, {
          headers: NONTONGO_HEADERS,
          signal: AbortSignal.timeout(4500),
          cache: 'no-store'
        });
      }
      if (!r.ok) continue;
      const buf = await r.arrayBuffer();
      if (buf.byteLength < 40 || buf.byteLength > 2_500_000) continue;
      const decoded = decodeSubtitleBuffer(buf);
      const cues = parseSubtitles(decoded);
      if (cues.length >= 8) {
        return { cues, tag: cand.tag };
      }
    } catch {}
  }
  return null;
}

const memCache = new Map<string, { vtt: string; source: string; at: number }>();
const MAX_MEM_CACHE = 30;
const inflightRequests = new Map<string, Promise<{ vtt: string; source: string } | null>>();

function getEdgeCache(): Cache | null {
  try {
    const c = (globalThis as any).caches?.default;
    return c && typeof c.match === 'function' ? (c as Cache) : null;
  } catch {
    return null;
  }
}

function makeResponse(vtt: string, source: string, status = 200, cacheable = true): NextResponse {
  return new NextResponse(vtt, {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/vtt; charset=utf-8',
      'X-Sub-Source': source,
      'Cache-Control': cacheable
        ? 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800'
        : 'no-store'
    }
  });
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawImdb = (sp.get('imdb') || '').trim();
  const rawTmdb = (sp.get('tmdb') || '').trim();
  const type: 'movie' | 'tv' = sp.get('type') === 'tv' ? 'tv' : 'movie';
  const season = (sp.get('s') || '1').trim() || '1';
  const episode = (sp.get('e') || '1').trim() || '1';
  const lang = (sp.get('lang') || 'id').toLowerCase() === 'en' ? 'en' : 'id';

  // Synthetic tt88XXXXX IDs in the local catalog are placeholders; prefer real numeric TMDB IDs for them.
  const hasRealImdb = /^tt\d{6,10}$/.test(rawImdb) && !/^tt88\d{5}$/.test(rawImdb);
  const imdb = hasRealImdb ? rawImdb : '';
  const tmdb = /^\d+$/.test(rawTmdb) && Number(rawTmdb) > 0 ? rawTmdb : '';

  if (!imdb && !tmdb) {
    return makeResponse('WEBVTT\n\n', 'invalid-id', 400, false);
  }

  const cacheKeyId = `${imdb || 'noimdb'}_${tmdb || 'notmdb'}|${type}|${season}|${episode}|${lang}`;
  const edgeCache = getEdgeCache();
  const edgeCacheReq = edgeCache
    ? new Request(
        `https://imovie-edge-cache.local/sub-real-v3?k=${encodeURIComponent(cacheKeyId)}`,
        { method: 'GET' }
      )
    : null;

  if (edgeCache && edgeCacheReq) {
    try {
      const cachedRes = await edgeCache.match(edgeCacheReq);
      if (cachedRes && cachedRes.ok) {
        const body = await cachedRes.text();
        const src = cachedRes.headers.get('X-Sub-Source') || 'edge-cache';
        return makeResponse(body, src, 200, true);
      }
    } catch {}
  }

  const hit = memCache.get(cacheKeyId);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) {
    return makeResponse(hit.vtt, hit.source, 200, true);
  }

  let job = inflightRequests.get(cacheKeyId);
  if (!job) {
    job = (async (): Promise<{ vtt: string; source: string } | null> => {
      const targetWyzieLang = lang === 'id' ? 'id' : 'en';
      const primaryWyzieId = imdb || tmdb;

      const vdrkBase = tmdb
        ? type === 'tv'
          ? `https://cache.vdrk.site/v3/tv/${encodeURIComponent(tmdb)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
          : `https://cache.vdrk.site/v3/movie/${encodeURIComponent(tmdb)}`
        : '';
      const vdrkIndo: TrackCandidate[] = vdrkBase
        ? [{ src: `${vdrkBase}/Indonesian.vtt`, tag: 'vdrk-id', needsUpstreamHeaders: true }]
        : [];
      const vdrkEng: TrackCandidate[] = vdrkBase
        ? [{ src: `${vdrkBase}/English.vtt`, tag: 'vdrk-en', needsUpstreamHeaders: true }]
        : [];

      // Check uncapped subtitle indexes first to preserve the daily 1,000-call Wyzie API quota.
      const [osRes, ngRes] = await Promise.allSettled([
        fetchOpenSubtitlesTracks(imdb, type, season, episode),
        fetchNontonGoTracks(imdb, type, season, episode)
      ]);

      const osTracks =
        osRes.status === 'fulfilled' ? osRes.value : { indo: [], eng: [], other: [] };
      const ngTracks = ngRes.status === 'fulfilled' ? ngRes.value : { indo: [], eng: [] };

      const seenUrls = new Set<string>();
      const dedupe = (list: TrackCandidate[]) =>
        list.filter((item) => {
          if (!item.src || seenUrls.has(item.src)) return false;
          seenUrls.add(item.src);
          return true;
        });

      const freeNativeCandidates =
        lang === 'id'
          ? dedupe([...vdrkIndo, ...osTracks.indo, ...ngTracks.indo])
          : dedupe([...vdrkEng, ...osTracks.eng, ...ngTracks.eng]);

      let resolved = await downloadFirstValidTrack(freeNativeCandidates.slice(0, 5));

      if (!resolved && primaryWyzieId) {
        let wyzieTracks = await fetchWyzieTracks(
          primaryWyzieId,
          targetWyzieLang,
          type,
          season,
          episode,
          lang === 'id' ? 'wyzie-id' : 'wyzie-en'
        );
        if (!wyzieTracks.length && imdb && tmdb) {
          wyzieTracks = await fetchWyzieTracks(
            tmdb,
            targetWyzieLang,
            type,
            season,
            episode,
            lang === 'id' ? 'wyzie-tmdb-id' : 'wyzie-tmdb-en'
          );
        }
        resolved = await downloadFirstValidTrack(dedupe(wyzieTracks).slice(0, 4));
      }

      if (!resolved && lang === 'id') {
        const freeEnglishCandidates = dedupe([
          ...ngTracks.eng,
          ...vdrkEng,
          ...osTracks.eng,
          ...osTracks.other
        ]);
        let baseEn = await downloadFirstValidTrack(freeEnglishCandidates.slice(0, 4));

        if (!baseEn && primaryWyzieId) {
          let wyzieEn = await fetchWyzieTracks(
            primaryWyzieId,
            'en',
            type,
            season,
            episode,
            'wyzie-en'
          );
          if (!wyzieEn.length && imdb && tmdb) {
            wyzieEn = await fetchWyzieTracks(tmdb, 'en', type, season, episode, 'wyzie-tmdb-en');
          }
          baseEn = await downloadFirstValidTrack(dedupe(wyzieEn).slice(0, 3));
        }

        if (baseEn) {
          const translatedCues = await translateCues(baseEn.cues);
          resolved = { cues: translatedCues, tag: 'english-translated-id' };
        }
      }

      if (!resolved || !resolved.cues.length) return null;

      const vtt = buildVtt(resolved.cues);
      if (memCache.size >= MAX_MEM_CACHE) {
        const oldestKey = memCache.keys().next().value;
        if (oldestKey) memCache.delete(oldestKey);
      }
      memCache.set(cacheKeyId, { vtt, source: resolved.tag, at: Date.now() });

      if (edgeCache && edgeCacheReq) {
        try {
          await edgeCache.put(edgeCacheReq, makeResponse(vtt, resolved.tag, 200, true));
        } catch {}
      }

      return { vtt, source: resolved.tag };
    })().finally(() => {
      inflightRequests.delete(cacheKeyId);
    });

    inflightRequests.set(cacheKeyId, job);
  }

  try {
    const result = await job;
    if (!result) {
      return makeResponse('WEBVTT\n\n', 'none', 404, false);
    }
    return makeResponse(result.vtt, result.source, 200, true);
  } catch (err: any) {
    return new NextResponse('WEBVTT\n\n', {
      status: 500,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/vtt; charset=utf-8',
        'X-Sub-Source': 'error',
        'X-Error': String(err?.message || err),
        'Cache-Control': 'no-store'
      }
    });
  }
}
