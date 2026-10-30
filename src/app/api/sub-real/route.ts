import { NextRequest, NextResponse } from 'next/server';
import { UPSTREAM_HEADERS, fetchUpstreamPlayerData } from '@/lib/upstreamCache';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Cue {
  start: number;
  end: number;
  text: string;
}

// Spam / advertisement lines that subtitle uploaders inject into cues
const SPAM_RE =
  /(https?:\/\/|www\.|\.(com|ru|net|org|io|me|tv|cc|xyz|club)\b|opensubtitles|subscene|yts|yify|support us|advertis|iklan|donate|sub(?:title)?s? by|translated by|synced? (?:and|&) corrected|downloaded from|watch all sports|livestream|join us|telegram|whatsapp|vip member)/i;

function parseTime(raw: string): number {
  const t = raw.trim().replace(',', '.');
  const parts = t.split(':');
  let h = 0;
  let m = 0;
  let s = 0;
  if (parts.length === 3) {
    h = Number(parts[0]);
    m = Number(parts[1]);
    s = Number(parts[2]);
  } else if (parts.length === 2) {
    m = Number(parts[0]);
    s = Number(parts[1]);
  } else {
    s = Number(parts[0]);
  }
  return h * 3600 + m * 60 + s;
}

function fmtTime(sec: number): string {
  const total = Math.max(0, sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const ms = Math.round((total - Math.floor(total)) * 1000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const p3 = (n: number) => String(n).padStart(3, '0');
  return `${p2(h)}:${p2(m)}:${p2(s)}.${p3(Math.min(999, ms))}`;
}

function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

function parseVtt(text: string): Cue[] {
  const blocks = text.replace(/\r/g, '').replace(/^\uFEFF/, '').split(/\n{2,}/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => l.includes('-->'));
    if (idx === -1) continue;
    const [a, bRaw] = lines[idx].split('-->');
    const b = (bRaw || '').trim().split(/\s+/)[0];
    const start = parseTime(a);
    const end = parseTime(b);
    if (!isFinite(start) || !isFinite(end) || end <= start) continue;
    const body = cleanText(lines.slice(idx + 1).join('\n'));
    if (!body) continue;
    if (SPAM_RE.test(body)) continue;
    cues.push({ start, end, text: body });
  }
  cues.sort((x, y) => x.start - y.start);
  return cues;
}

function buildVtt(cues: Cue[]): string {
  const out: string[] = ['WEBVTT', ''];
  cues.forEach((c, i) => {
    out.push(String(i + 1));
    out.push(`${fmtTime(c.start)} --> ${fmtTime(c.end)}`);
    out.push(c.text);
    out.push('');
  });
  return out.join('\n');
}

async function translateBatch(texts: string[]): Promise<string[]> {
  // Join with numbered sentinel markers so each cue can be mapped back exactly
  const joined = texts.map((t, i) => `#${i}#\n${t}`).join('\n');
  const res = await fetch(
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'q=' + encodeURIComponent(joined),
      cache: 'no-store'
    }
  );
  if (!res.ok) throw new Error('translate ' + res.status);
  const data = await res.json();
  const full: string = (data?.[0] || []).map((seg: any) => seg?.[0] || '').join('');
  const out: string[] = new Array(texts.length).fill('');
  const parts = full.split(/#\s*(\d+)\s*#/);
  // parts: [pre, idx, text, idx, text, ...]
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
  cues.forEach((c, i) => {
    if (cur.length >= 60 || size + c.text.length > 4200) {
      batches.push({ from: curStart, texts: cur });
      cur = [];
      size = 0;
      curStart = i;
    }
    cur.push(c.text);
    size += c.text.length + 8;
  });
  if (cur.length) batches.push({ from: curStart, texts: cur });

  const translated: string[] = cues.map((c) => c.text);
  const CONCURRENCY = 12;
  let pointer = 0;
  async function worker() {
    while (pointer < batches.length) {
      const my = batches[pointer++];
      try {
        const res = await translateBatch(my.texts);
        res.forEach((t, k) => {
          if (t) translated[my.from + k] = t;
        });
      } catch {
        // keep original English for this batch if translation fails
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return cues.map((c, i) => ({ ...c, text: translated[i] }));
}

const cache = new Map<string, { vtt: string; source: string; at: number }>();

export async function GET(request: NextRequest) {
  const imdb = request.nextUrl.searchParams.get('imdb') || '';
  const type = request.nextUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie';
  const season = request.nextUrl.searchParams.get('s') || '1';
  const episode = request.nextUrl.searchParams.get('e') || '1';
  const lang = (request.nextUrl.searchParams.get('lang') || 'id').toLowerCase();

  if (!/^tt\d+$/.test(imdb)) {
    return new NextResponse('WEBVTT\n', { status: 400, headers: { 'Content-Type': 'text/vtt' } });
  }

  const key = `${imdb}|${type}|${season}|${episode}|${lang}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) {
    return new NextResponse(hit.vtt, {
      headers: {
        'Content-Type': 'text/vtt; charset=utf-8',
        'X-Sub-Source': hit.source,
        'Cache-Control': 'public, max-age=3600'
      }
    });
  }

  try {
    const playerData = await fetchUpstreamPlayerData(imdb, type, season, episode);
    const tracks = playerData.tracks;

    const indo = tracks.filter((t) => /indonesia/i.test(t.label));
    const english = tracks.filter((t) => /^english/i.test(t.label));

    async function load(list: { src: string }[]): Promise<Cue[]> {
      for (const t of list) {
        try {
          let r = await fetch(t.src, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              Accept: '*/*'
            },
            signal: AbortSignal.timeout(5500),
            cache: 'no-store'
          });
          if (!r.ok && t.src.includes('nontongo.win')) {
            r = await fetch(t.src, { headers: UPSTREAM_HEADERS, signal: AbortSignal.timeout(5500), cache: 'no-store' });
          }
          if (!r.ok) continue;
          const cues = parseVtt(await r.text());
          if (cues.length > 15) return cues;
        } catch {
          // try next
        }
      }
      return [];
    }

    // Wyzie aggregator (many community sources). Needs WYZIE_API_KEY; skipped silently when absent.
    async function wyzieList(l: string): Promise<{ src: string }[]> {
      const key = process.env.WYZIE_API_KEY;
      if (!key) return [];
      try {
        const q = new URLSearchParams({ id: imdb, language: l, key });
        if (type === 'tv') {
          q.set('season', season);
          q.set('episode', episode);
        }
        const r = await fetch(`https://sub.wyzie.io/search?${q.toString()}`, {
          signal: AbortSignal.timeout(7000),
          cache: 'no-store'
        });
        if (!r.ok) return [];
        const arr = await r.json();
        if (!Array.isArray(arr)) return [];
        return arr
          .filter((s: any) => s?.url && !s?.isHearingImpaired)
          .concat(arr.filter((s: any) => s?.url && s?.isHearingImpaired))
          .slice(0, 5)
          .map((s: any) => ({ src: String(s.url) }));
      } catch {
        return [];
      }
    }

    let cues: Cue[] = [];
    let source = '';
    let osAll: Array<{ lang: string; url: string }> = [];

    if (lang === 'id') {
      cues = await load(indo);
      source = 'indonesian';
    } else {
      cues = await load(english);
      source = 'english';
    }

    // Stage 2: OpenSubtitles v3 (native Indonesian / English)
    let osIndo: Array<{ lang: string; url: string }> = [];
    let osEng: Array<{ lang: string; url: string }> = [];
    if (!cues.length) {
      try {
        const osPath =
          type === 'tv'
            ? `series/${encodeURIComponent(imdb)}:${encodeURIComponent(season)}:${encodeURIComponent(episode)}`
            : `movie/${encodeURIComponent(imdb)}`;
        const osRes = await fetch(`https://opensubtitles-v3.strem.io/subtitles/${osPath}.json`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
          },
          signal: AbortSignal.timeout(7500),
          cache: 'no-store'
        });
        if (osRes.ok) {
          const osData = await osRes.json();
          const subs: Array<{ lang: string; url: string }> = osData?.subtitles || [];
          osAll = subs;
          osIndo = subs.filter((s) => s.lang === 'ind' || s.lang === 'id' || s.lang === 'may');
          osEng = subs.filter((s) => s.lang === 'eng' || s.lang === 'en');
        }
      } catch {
        // ignore fallback error
      }
      const osWanted = lang === 'id' ? osIndo : osEng;
      cues = await load(osWanted.slice(0, lang === 'id' ? 5 : 3).map((s) => ({ src: s.url })));
      if (cues.length) source = lang === 'id' ? 'opensubtitles-id' : 'opensubtitles-en';
    }

    // Stage 3: Wyzie native subtitle in the requested language
    if (!cues.length) {
      cues = await load(await wyzieList(lang === 'id' ? 'id' : 'en'));
      if (cues.length) source = lang === 'id' ? 'wyzie-id' : 'wyzie-en';
    }

    // Stage 4 (Indonesian only): translate English, then any other language
    if (!cues.length && lang === 'id') {
      let en = await load(english);
      if (!en.length) en = await load(osEng.slice(0, 5).map((s) => ({ src: s.url })));
      if (!en.length) en = await load(await wyzieList('en'));
      if (en.length) {
        cues = await translateCues(en);
        source = 'english-translated-id';
      }
    }

    if (!cues.length && lang === 'id' && osAll.length) {
      const others = osAll.filter((s) => !['ind', 'id', 'eng', 'en'].includes(s.lang));
      const preferred = ['fre', 'spa', 'por', 'pob', 'ger', 'ita', 'dut', 'nld'];
      const pick = [...others.filter((s) => preferred.includes(s.lang)), ...others].slice(0, 4);
      const any = await load(pick.map((s) => ({ src: s.url })));
      if (any.length) {
        cues = await translateCues(any);
        source = 'other-translated-id';
      }
    }

    if (!cues.length) {
      return new NextResponse('WEBVTT\n', {
        status: 404,
        headers: { 'Content-Type': 'text/vtt; charset=utf-8', 'X-Sub-Source': 'none' }
      });
    }

    const vtt = buildVtt(cues);
    cache.set(key, { vtt, source, at: Date.now() });
    return new NextResponse(vtt, {
      headers: {
        'Content-Type': 'text/vtt; charset=utf-8',
        'X-Sub-Source': source,
        'Cache-Control': 'public, max-age=3600'
      }
    });
  } catch (err: any) {
    return new NextResponse('WEBVTT\n', {
      status: 500,
      headers: { 'Content-Type': 'text/vtt; charset=utf-8', 'X-Error': String(err?.message || err) }
    });
  }
}
