import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Cue {
  start: number;
  end: number;
  text: string;
}

interface DialogueInterval {
  start: number;
  end: number;
}

interface TrackCandidate {
  src: string;
  tag: string;
  needsUpstreamHeaders?: boolean;
  releaseBonus?: number;
}

interface PackedBitset {
  words: Uint32Array;
  ones: number;
  numWords: number;
}

interface ReferenceTimeline {
  speech: DialogueInterval[];
  firstStart: number;
  lastEnd: number;
  maxCoarseBins: number;
  maxFineBins: number;
  coarseSet: PackedBitset;
  fineSet: PackedBitset;
}

interface EvaluatedCandidate {
  cues: Cue[];
  tag: string;
  syncNote: string;
  qualityScore: number;
  bestIoU: number;
  isAuthentic: boolean;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': 'X-Sub-Source, X-Sub-Sync',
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

const YIFY_HEADERS: Record<string, string> = {
  'User-Agent': BROWSER_UA,
  Referer: 'https://yifysubtitles.ch/',
  Accept: '*/*'
};

const SPAM_RE =
  /(?:https?:\/\/|www\.|opensubtitles|subscene|yify|explosiveskull|support us|advertis|donate|sub(?:title)?s? by|terjemahan (?:subtitle|indonesia)|alih bahasa|penerjemah\s*:|translated by|synced? (?:and|&) corrected|downloaded from|livestream|telegram|whatsapp|vip member|agen bola|casino|slot gacor|togel|klikbookie|maxwin)/i;

const COARSE_BIN_SEC = 2.0;
const INV_COARSE_BIN = 0.5;
const FINE_BIN_SEC = 0.2;
const INV_FINE_BIN = 5.0;

const FPS_FAMILIES: Array<{ coarseScale: number; fineScales: number[] }> = [
  {
    coarseScale: 1.0,
    fineScales: [1.0, 24 / 23.976023976, 23.976023976 / 24]
  },
  {
    coarseScale: 25 / 23.976023976,
    fineScales: [25 / 23.976023976, 25 / 24]
  },
  {
    coarseScale: 23.976023976 / 25,
    fineScales: [23.976023976 / 25, 24 / 25]
  }
];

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
    low.indexOf('terjemah') === -1 &&
    low.indexOf('alih bahasa') === -1 &&
    low.indexOf('penerjemah') === -1 &&
    low.indexOf('agen bola') === -1 &&
    low.indexOf('casino') === -1 &&
    low.indexOf('slot ') === -1 &&
    low.indexOf('togel') === -1 &&
    low.indexOf('translat') === -1 &&
    low.indexOf('explosiveskull') === -1 &&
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

async function inflateRawDeflate(compSlice: Uint8Array): Promise<Uint8Array | null> {
  try {
    const ds = new DecompressionStream('deflate-raw');
    const copy = new Uint8Array(compSlice.byteLength);
    copy.set(compSlice);
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  } catch {
    return null;
  }
}

// Extracts the largest .srt/.vtt/.ass file from a ZIP archive buffer using the Central Directory.
async function decodeZipSubtitleBuffer(buf: ArrayBuffer): Promise<ArrayBuffer | null> {
  const bytes = new Uint8Array(buf);
  if (bytes.length < 30) return null;
  const view = new DataView(buf);
  if (view.getUint32(0, true) !== 0x04034b50) return null;

  let eocd = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let p = bytes.length - 22; p >= minSearch; p--) {
    if (view.getUint32(p, true) === 0x06054b50) {
      eocd = p;
      break;
    }
  }

  let bestRaw: Uint8Array | null = null;

  if (eocd !== -1) {
    const cdCount = view.getUint16(eocd + 10, true);
    let cdOff = view.getUint32(eocd + 16, true);
    for (let k = 0; k < cdCount && cdOff + 46 <= bytes.length; k++) {
      if (view.getUint32(cdOff, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOff + 10, true);
      const compSize = view.getUint32(cdOff + 20, true);
      const nameLen = view.getUint16(cdOff + 28, true);
      const extraLen = view.getUint16(cdOff + 30, true);
      const commentLen = view.getUint16(cdOff + 32, true);
      const localHdrOff = view.getUint32(cdOff + 42, true);
      const fileName = new TextDecoder().decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
      cdOff += 46 + nameLen + extraLen + commentLen;

      if (!/\.(srt|vtt|ass|ssa)$/i.test(fileName) || /__MACOSX/i.test(fileName)) continue;
      if (localHdrOff + 30 > bytes.length) continue;
      const localNameLen = view.getUint16(localHdrOff + 26, true);
      const localExtraLen = view.getUint16(localHdrOff + 28, true);
      const dataStart = localHdrOff + 30 + localNameLen + localExtraLen;
      if (dataStart + compSize > bytes.length) continue;

      const compSlice = bytes.subarray(dataStart, dataStart + compSize);
      const raw =
        method === 0
          ? compSlice
          : method === 8
          ? await inflateRawDeflate(compSlice)
          : null;
      if (raw && (!bestRaw || raw.byteLength > bestRaw.byteLength)) {
        bestRaw = raw;
      }
    }
  }

  if (!bestRaw) return null;
  const out = new Uint8Array(bestRaw.byteLength);
  out.set(bestRaw);
  return out.buffer;
}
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

// Strips SDH sound effects, music notations, and speaker labels so alignment compares only spoken dialogue.
function extractDialogueIntervals(cues: Cue[]): DialogueInterval[] {
  const out: DialogueInterval[] = [];
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const dur = c.end - c.start;
    if (dur < 0.16 || dur > 14) continue;
    if (/[♪♫♬]/.test(c.text)) continue;

    const lines = c.text.split('\n');
    let hasSpokenWords = false;
    for (let j = 0; j < lines.length; j++) {
      let ln = lines[j].trim();
      if (!ln || /^#\s*.*\s*#$/.test(ln)) continue;
      ln = ln
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/^[-–\s]+/, '')
        .replace(/^[A-Z0-9 .'-]{2,24}:\s*/, '')
        .trim();
      if (/[a-zA-Z\u00C0-\u024F\u0400-\u04FF]{2,}/.test(ln)) {
        hasSpokenWords = true;
        break;
      }
    }
    if (hasSpokenWords) {
      out.push({ start: c.start, end: Math.min(c.end, c.start + 7.5) });
    }
  }
  return out;
}

// Removes pure SDH sound-effect cues before machine-translating an English reference track.
function filterTranslatableDialogueCues(cues: Cue[]): Cue[] {
  const out: Cue[] = [];
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (/[♪♫♬]/.test(c.text)) continue;
    const cleanedLines = c.text
      .split('\n')
      .map((ln) =>
        ln
          .replace(/\[[^\]]*\]/g, '')
          .replace(/^\([^)]*\)$/g, '')
          .trim()
      )
      .filter((ln) => /[a-zA-Z\u00C0-\u024F]{2,}/.test(ln));
    if (cleanedLines.length > 0) {
      out.push({ start: c.start, end: c.end, text: cleanedLines.join('\n') });
    }
  }
  return out.length >= 20 ? out : cues;
}

function popcount32(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function buildBitset(
  intervals: DialogueInterval[],
  scale: number,
  maxBins: number,
  invBinSec: number
): PackedBitset {
  const numWords = (maxBins + 31) >>> 5;
  const words = new Uint32Array(numWords);
  let ones = 0;
  for (let i = 0; i < intervals.length; i++) {
    const b0 = Math.max(0, (intervals[i].start * scale * invBinSec) | 0);
    const b1 = Math.min(maxBins - 1, Math.ceil(intervals[i].end * scale * invBinSec));
    for (let b = b0; b <= b1; b++) {
      const w = b >>> 5;
      const mask = 1 << (b & 31);
      if ((words[w] & mask) === 0) {
        words[w] |= mask;
        ones++;
      }
    }
  }
  return { words, ones, numWords };
}

function overlapAtLag(refSet: PackedBitset, candSet: PackedBitset, lagBins: number): number {
  const refWords = refSet.words;
  const candWords = candSet.words;
  const nRef = refSet.numWords;
  const nCand = candSet.numWords;
  const wordShift = Math.floor(lagBins / 32);
  const bitShift = ((lagBins % 32) + 32) % 32;
  let inter = 0;
  const wStart = Math.max(0, wordShift);
  const wEnd = Math.min(nRef, nCand + wordShift + 1);

  if (bitShift === 0) {
    for (let rw = wStart; rw < wEnd; rw++) {
      const cw = rw - wordShift;
      if (cw >= 0 && cw < nCand) {
        const v = refWords[rw] & candWords[cw];
        if (v) inter += popcount32(v);
      }
    }
  } else {
    const invShift = 32 - bitShift;
    for (let rw = wStart; rw < wEnd; rw++) {
      const cw = rw - wordShift;
      const lo = cw >= 0 && cw < nCand ? candWords[cw] << bitShift : 0;
      const hi = cw - 1 >= 0 && cw - 1 < nCand ? candWords[cw - 1] >>> invShift : 0;
      const v = refWords[rw] & (lo | hi);
      if (v) inter += popcount32(v);
    }
  }
  return inter;
}

function buildReferenceTimeline(refCues: Cue[]): ReferenceTimeline | null {
  const speech = extractDialogueIntervals(refCues);
  if (speech.length < 22) return null;
  const firstStart = speech[0].start;
  const lastEnd = speech[speech.length - 1].end;
  if (lastEnd - firstStart < 180) return null;

  const maxTime = lastEnd + 720;
  const maxCoarseBins = Math.ceil(maxTime * INV_COARSE_BIN);
  const maxFineBins = Math.ceil(maxTime * INV_FINE_BIN);
  return {
    speech,
    firstStart,
    lastEnd,
    maxCoarseBins,
    maxFineBins,
    coarseSet: buildBitset(speech, 1.0, maxCoarseBins, INV_COARSE_BIN),
    fineSet: buildBitset(speech, 1.0, maxFineBins, INV_FINE_BIN)
  };
}

function applyPiecewiseTransform(
  cues: Cue[],
  scale: number,
  globalOffset: number,
  segmentAnchors: Array<{ midRefTime: number; offset: number }> | null
): Cue[] {
  const out: Cue[] = new Array(cues.length);
  let prevStart = 0;

  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const scaledStart = c.start * scale;
    const scaledEnd = c.end * scale;
    const dur = Math.max(0.25, scaledEnd - scaledStart);

    let localOffset = globalOffset;
    if (segmentAnchors && segmentAnchors.length >= 2) {
      const approxRef = scaledStart + globalOffset;
      if (approxRef <= segmentAnchors[0].midRefTime) {
        localOffset = segmentAnchors[0].offset;
      } else if (approxRef >= segmentAnchors[segmentAnchors.length - 1].midRefTime) {
        localOffset = segmentAnchors[segmentAnchors.length - 1].offset;
      } else {
        for (let k = 0; k < segmentAnchors.length - 1; k++) {
          const a = segmentAnchors[k];
          const b = segmentAnchors[k + 1];
          if (approxRef >= a.midRefTime && approxRef <= b.midRefTime) {
            const frac = (approxRef - a.midRefTime) / Math.max(1, b.midRefTime - a.midRefTime);
            localOffset = a.offset + frac * (b.offset - a.offset);
            break;
          }
        }
      }
    }

    const nextStart = Math.max(prevStart, Math.max(0, scaledStart + localOffset));
    prevStart = nextStart;
    out[i] = {
      start: nextStart,
      end: nextStart + dur,
      text: c.text
    };
  }
  return out;
}

// Scores an Indonesian track against the stream's spoken-dialogue timeline and corrects FPS stretch + intro/cut offsets.
function evaluateAndAlignCandidate(
  cues: Cue[],
  tag: string,
  releaseBonus: number,
  ref: ReferenceTimeline | null,
  expectedDurSec: number
): EvaluatedCandidate {
  const idSpeech = extractDialogueIntervals(cues);

  if (!ref) {
    const lastCueEnd = cues[cues.length - 1]?.end || 0;
    let durScore = 0.55;
    let authentic = cues.length >= 25;
    if (expectedDurSec > 600 && lastCueEnd > 0) {
      const ratio = lastCueEnd / expectedDurSec;
      if (ratio >= 0.72 && ratio <= 1.15) {
        durScore = 0.75 - Math.abs(ratio - 0.94) * 0.5;
      } else if (ratio < 0.5 || ratio > 1.35) {
        durScore = 0.15;
        authentic = false;
      }
    }
    const densityBonus = Math.min(0.15, cues.length / 8000);
    return {
      cues,
      tag,
      syncNote: 'unreferenced',
      qualityScore: durScore + densityBonus + releaseBonus,
      bestIoU: durScore,
      isAuthentic: authentic
    };
  }

  if (idSpeech.length < 18) {
    return {
      cues,
      tag,
      syncNote: 'too-few-speech-cues',
      qualityScore: 0,
      bestIoU: 0,
      isAuthentic: false
    };
  }

  // Stage 1: Coarse 2.0s search across [-300s, +300s] for all 3 framerate conversion families.
  const coarsePeaks: Array<{ famIdx: number; offsetSec: number; score: number }> = [];
  for (let f = 0; f < FPS_FAMILIES.length; f++) {
    const scale = FPS_FAMILIES[f].coarseScale;
    const candCoarse = buildBitset(idSpeech, scale, ref.maxCoarseBins, INV_COARSE_BIN);
    let bestLag = 0;
    let bestScore = -1;
    for (let lag = -150; lag <= 150; lag++) {
      const inter = overlapAtLag(ref.coarseSet, candCoarse, lag);
      const union = ref.coarseSet.ones + candCoarse.ones - inter;
      const iou = union > 0 ? inter / union : 0;
      const offsetSec = lag * COARSE_BIN_SEC;
      const score = iou + (f === 0 ? 0.005 : 0) - Math.abs(offsetSec) * 0.000015;
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }
    coarsePeaks.push({ famIdx: f, offsetSec: bestLag * COARSE_BIN_SEC, score: bestScore });
  }
  coarsePeaks.sort((a, b) => b.score - a.score);

  // Stage 2: Fine 0.2s refinement around the top 2 framerate families.
  const baseCandFine = buildBitset(idSpeech, 1.0, ref.maxFineBins, INV_FINE_BIN);
  const baseInter = overlapAtLag(ref.fineSet, baseCandFine, 0);
  const baseUnion = ref.fineSet.ones + baseCandFine.ones - baseInter;
  const baseIoU = baseUnion > 0 ? baseInter / baseUnion : 0;

  let bestScale = 1.0;
  let bestOffset = 0.0;
  let bestIoU = baseIoU;
  let bestFineScore = -1;
  const midSpeechTime = idSpeech[idSpeech.length >> 1].start;

  for (let p = 0; p < Math.min(2, coarsePeaks.length); p++) {
    const peak = coarsePeaks[p];
    const family = FPS_FAMILIES[peak.famIdx];
    for (let s = 0; s < family.fineScales.length; s++) {
      const scale = family.fineScales[s];
      const candFine =
        scale === 1.0
          ? baseCandFine
          : buildBitset(idSpeech, scale, ref.maxFineBins, INV_FINE_BIN);
      const adjCenterSec = peak.offsetSec + midSpeechTime * (family.coarseScale - scale);
      const centerLag = Math.round(adjCenterSec * INV_FINE_BIN);
      for (let lag = centerLag - 18; lag <= centerLag + 18; lag++) {
        const inter = overlapAtLag(ref.fineSet, candFine, lag);
        const union = ref.fineSet.ones + candFine.ones - inter;
        const iou = union > 0 ? inter / union : 0;
        const offsetSec = lag * FINE_BIN_SEC;
        const score = iou + (scale === 1.0 ? 0.004 : 0) - Math.abs(offsetSec) * 0.000015;
        if (score > bestFineScore) {
          bestFineScore = score;
          bestIoU = iou;
          bestScale = scale;
          bestOffset = offsetSec;
        }
      }
    }
  }

  // Stage 3: Piecewise 4-quarter cut-drift check for feature films (>= 40 min) when Extended vs Theatrical cuts diverge mid-movie.
  let segmentAnchors: Array<{ midRefTime: number; offset: number }> | null = null;
  let piecewiseImprovedIoU = bestIoU;
  const spanSec = ref.lastEnd - ref.firstStart;

  if (spanSec >= 2400 && bestIoU >= 0.24 && bestIoU < 0.86) {
    const qAnchors: Array<{ midRefTime: number; offset: number }> = [];
    let anyQuarterShifted = false;
    let interSum = 0;
    let unionSum = 0;

    for (let q = 0; q < 4; q++) {
      const tStart = ref.firstStart + (spanSec * q) / 4;
      const tEnd = ref.firstStart + (spanSec * (q + 1)) / 4;
      const qRef = ref.speech.filter((iv) => iv.start >= tStart && iv.end <= tEnd);
      const qId = idSpeech.filter((iv) => {
        const approx = iv.start * bestScale + bestOffset;
        return approx >= tStart - 95 && approx <= tEnd + 95;
      });
      if (qRef.length < 30 || qId.length < 25) {
        qAnchors.push({ midRefTime: (tStart + tEnd) * 0.5, offset: bestOffset });
        continue;
      }

      const qMaxBins = Math.ceil((tEnd + 180) * 1.0);
      const qRefSet = buildBitset(qRef, 1.0, qMaxBins, 1.0);
      const qCandSet = buildBitset(qId, bestScale, qMaxBins, 1.0);
      const baseLag = Math.round(bestOffset);
      const baseQInter = overlapAtLag(qRefSet, qCandSet, baseLag);
      const baseQUnion = qRefSet.ones + qCandSet.ones - baseQInter;
      const baseQIoU = baseQUnion > 0 ? baseQInter / baseQUnion : 0;

      let bestQLag = baseLag;
      let bestQIoU = baseQIoU;
      let bestQInter = baseQInter;
      let bestQUnion = baseQUnion;

      for (let dLag = -75; dLag <= 75; dLag++) {
        const lag = baseLag + dLag;
        const inter = overlapAtLag(qRefSet, qCandSet, lag);
        const union = qRefSet.ones + qCandSet.ones - inter;
        const iou = union > 0 ? inter / union : 0;
        if (iou > bestQIoU) {
          bestQIoU = iou;
          bestQLag = lag;
          bestQInter = inter;
          bestQUnion = union;
        }
      }

      if (Math.abs(bestQLag - baseLag) >= 2 && bestQIoU >= baseQIoU + 0.12 && bestQIoU >= 0.38) {
        anyQuarterShifted = true;
        qAnchors.push({ midRefTime: (tStart + tEnd) * 0.5, offset: bestQLag });
        interSum += bestQInter;
        unionSum += bestQUnion;
      } else {
        qAnchors.push({ midRefTime: (tStart + tEnd) * 0.5, offset: bestOffset });
        interSum += baseQInter;
        unionSum += baseQUnion;
      }
    }

    if (anyQuarterShifted && qAnchors.length === 4) {
      segmentAnchors = qAnchors;
      if (unionSum > 0) {
        piecewiseImprovedIoU = Math.max(bestIoU, interSum / unionSum);
      }
    }
  }

  const alignedLastEnd = idSpeech[idSpeech.length - 1].end * bestScale + bestOffset;
  const alignedEndRatio = alignedLastEnd / Math.max(1, ref.lastEnd);
  const countRatio = idSpeech.length / Math.max(1, ref.speech.length);

  // Reject wrong-movie or truncated uploads (e.g. a 59m TV episode uploaded under a 96m movie ID).
  const isAuthentic =
    piecewiseImprovedIoU >= 0.30 &&
    alignedEndRatio >= 0.74 &&
    alignedEndRatio <= 1.28 &&
    idSpeech.length >= Math.min(30, ref.speech.length * 0.28);

  const shouldApplyTransform =
    isAuthentic &&
    (segmentAnchors !== null ||
      ((Math.abs(bestOffset) >= 0.5 || Math.abs(bestScale - 1.0) >= 0.0008) &&
        bestIoU >= baseIoU + 0.02));

  const finalCues = shouldApplyTransform
    ? applyPiecewiseTransform(cues, bestScale, bestOffset, segmentAnchors)
    : cues;

  const completeness = Math.min(1.0, countRatio / 0.72);
  const nativeStabilityBonus = !shouldApplyTransform ? 0.008 : 0;
  const qualityScore = isAuthentic
    ? piecewiseImprovedIoU * (0.76 + 0.24 * completeness) + releaseBonus + nativeStabilityBonus
    : piecewiseImprovedIoU * 0.3;

  const syncNote = shouldApplyTransform
    ? `aligned(scale=${bestScale.toFixed(5)},off=${bestOffset >= 0 ? '+' : ''}${bestOffset.toFixed(2)}s${segmentAnchors ? ',piecewise' : ''},iou=${baseIoU.toFixed(2)}->${piecewiseImprovedIoU.toFixed(2)})`
    : `verified(iou=${bestIoU.toFixed(2)},off=${bestOffset >= 0 ? '+' : ''}${bestOffset.toFixed(2)}s)`;

  return {
    cues: finalCues,
    tag,
    syncNote,
    qualityScore,
    bestIoU: piecewiseImprovedIoU,
    isAuthentic
  };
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
  let full = '';
  const res = await fetch(
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t',
    {
      method: 'POST',
      headers: {
        'User-Agent': BROWSER_UA,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json,text/plain,*/*'
      },
      body: 'q=' + encodeURIComponent(joined),
      signal: AbortSignal.timeout(5500),
      cache: 'no-store'
    }
  );
  if (res.ok) {
    const data: any = await res.json();
    full = (data?.[0] || []).map((seg: any) => seg?.[0] || '').join('');
  } else {
    const fb = await fetch(
      'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=id',
      {
        method: 'POST',
        headers: {
          'User-Agent': BROWSER_UA,
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          Accept: 'application/json,*/*'
        },
        body: 'q=' + encodeURIComponent(joined),
        signal: AbortSignal.timeout(5500),
        cache: 'no-store'
      }
    );
    if (!fb.ok) throw new Error('translate ' + res.status + '/' + fb.status);
    const fbData: any = await fb.json();
    full = Array.isArray(fbData)
      ? typeof fbData[0] === 'string'
        ? fbData[0]
        : Array.isArray(fbData[0])
        ? fbData[0][0] || ''
        : ''
      : '';
  }

  const out: string[] = new Array(texts.length).fill('');
  const parts = full.split(/#\s*(\d+)\s*#/);
  for (let i = 1; i < parts.length; i += 2) {
    const n = Number(parts[i]);
    if (n >= 0 && n < texts.length) out[n] = (parts[i + 1] || '').trim();
  }
  return out;
}

async function translateCues(cues: Cue[]): Promise<Cue[]> {
  const cleanInput = filterTranslatableDialogueCues(cues);
  const batches: { from: number; texts: string[] }[] = [];
  let cur: string[] = [];
  let curStart = 0;
  let size = 0;
  for (let i = 0; i < cleanInput.length; i++) {
    const t = cleanInput[i].text;
    if (cur.length >= 135 || size + t.length > 6800) {
      batches.push({ from: curStart, texts: cur });
      cur = [];
      size = 0;
      curStart = i;
    }
    cur.push(t);
    size += t.length + 8;
  }
  if (cur.length) batches.push({ from: curStart, texts: cur });

  // Keep total Worker subrequests safely below Cloudflare Free Plan's 50-fetch ceiling.
  const cappedBatches = batches.slice(0, 24);
  const translated: string[] = cleanInput.map((c) => c.text);
  const concurrency = Math.min(4, cappedBatches.length || 1);
  let pointer = 0;
  async function worker() {
    while (pointer < cappedBatches.length) {
      const my = cappedBatches[pointer++];
      try {
        const res = await translateBatch(my.texts);
        for (let k = 0; k < res.length; k++) {
          if (res[k]) translated[my.from + k] = res[k];
        }
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return cleanInput.map((c, i) => ({ start: c.start, end: c.end, text: translated[i] }));
}

function scoreReleaseMeta(rawMeta: string, isHi: boolean): number {
  let bonus = isHi ? -0.006 : 0.006;
  if (/\b(web-?dl|webrip|amzn|nf|dsnp|atvp|hmax|bluray|brrip|bdrip)\b/i.test(rawMeta)) {
    bonus += 0.012;
  }
  if (/\b(cam|hdcam|hdts|telesync|workprint|dvdscr)\b/i.test(rawMeta)) {
    bonus -= 0.04;
  }
  if (/\b(extended|director'?s?.cut|unrated|redux)\b/i.test(rawMeta)) {
    bonus -= 0.01;
  }
  return bonus;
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
      signal: AbortSignal.timeout(4500),
      cache: 'no-store'
    });
    if (!r.ok) return [];
    const arr = await r.json();
    if (!Array.isArray(arr)) return [];

    const ranked = arr
      .filter((s: any) => s?.url)
      .map((s: any) => {
        const meta = `${s.release || ''} ${s.media || ''} ${s.fileName || ''} ${s.url || ''}`;
        const releaseBonus = scoreReleaseMeta(meta, Boolean(s.isHearingImpaired));
        return {
          src: String(s.url),
          tag,
          releaseBonus
        };
      })
      .sort((a, b) => (b.releaseBonus || 0) - (a.releaseBonus || 0));

    return ranked.slice(0, 4);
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
      signal: AbortSignal.timeout(4200),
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
      indo: [
        ...indoExact.map((s) => ({ src: s.url, tag: 'opensubtitles-id', releaseBonus: 0.005 })),
        ...malayFallback.map((s) => ({ src: s.url, tag: 'opensubtitles-ms', releaseBonus: -0.015 }))
      ].slice(0, 6),
      eng: eng.slice(0, 3).map((s) => ({ src: s.url, tag: 'opensubtitles-en' })),
      other: other.slice(0, 2).map((s) => ({ src: s.url, tag: 'other-translated-id' }))
    };
  } catch {
    return { indo: [], eng: [], other: [] };
  }
}

async function fetchYifyTracks(
  imdb: string,
  type: 'movie' | 'tv'
): Promise<TrackCandidate[]> {
  if (!imdb || type !== 'movie') return [];
  try {
    const r = await fetch(`https://yifysubtitles.ch/movie-imdb/${encodeURIComponent(imdb)}`, {
      headers: YIFY_HEADERS,
      signal: AbortSignal.timeout(3500),
      cache: 'no-store'
    });
    if (!r.ok) return [];
    const html = await r.text();
    const rows = html.split('<tr');
    const out: TrackCandidate[] = [];
    for (let i = 0; i < rows.length && out.length < 3; i++) {
      const row = rows[i];
      if (!/Indonesian/i.test(row)) continue;
      const m = row.match(/href="\/subtitles\/([^"]+)"/i);
      if (!m) continue;
      const slug = m[1].trim();
      const bonus = scoreReleaseMeta(row, false);
      out.push({
        src: `https://yifysubtitles.ch/subtitle/${slug}.zip`,
        tag: 'yify-id',
        releaseBonus: bonus
      });
    }
    return out;
  } catch {
    return [];
  }
}

// Prioritize vdrk v3 stream tracks ahead of v2 when multiple track revisions exist in NontonGo HTML.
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
      const isV3 = src.includes('/v3/');
      if (/indonesia/i.test(label)) {
        indo.push({
          src,
          tag: 'nontongo-id',
          needsUpstreamHeaders: true,
          releaseBonus: isV3 ? 0.018 : 0.012
        });
      } else if (/^english/i.test(label)) {
        eng.push({
          src,
          tag: 'nontongo-en',
          needsUpstreamHeaders: true,
          releaseBonus: isV3 ? 0.018 : 0.012
        });
      }
    }
    indo.sort((a, b) => (b.releaseBonus || 0) - (a.releaseBonus || 0));
    eng.sort((a, b) => (b.releaseBonus || 0) - (a.releaseBonus || 0));
    return { indo: indo.slice(0, 2), eng: eng.slice(0, 2) };
  } catch {
    return { indo: [], eng: [] };
  }
}

async function downloadSingleTrack(
  cand: TrackCandidate
): Promise<{ cues: Cue[]; cand: TrackCandidate } | null> {
  try {
    const isYify = cand.src.includes('yifysubtitles.ch') || cand.src.includes('yts-subs.com');
    const headers = isYify
      ? YIFY_HEADERS
      : cand.needsUpstreamHeaders
      ? NONTONGO_HEADERS
      : { 'User-Agent': BROWSER_UA, Accept: '*/*' };
    let r = await fetch(cand.src, {
      headers,
      signal: AbortSignal.timeout(4000),
      cache: 'no-store'
    });
    if (
      !r.ok &&
      (cand.src.includes('nontongo.win') || cand.src.includes('vdrk.site')) &&
      !cand.needsUpstreamHeaders
    ) {
      r = await fetch(cand.src, {
        headers: NONTONGO_HEADERS,
        signal: AbortSignal.timeout(4000),
        cache: 'no-store'
      });
    }
    if (!r.ok) return null;
    let buf = await r.arrayBuffer();
    if (buf.byteLength < 40 || buf.byteLength > 2_500_000) return null;

    if (
      buf.byteLength >= 4 &&
      new DataView(buf).getUint32(0, true) === 0x04034b50
    ) {
      const unzipped = await decodeZipSubtitleBuffer(buf);
      if (!unzipped) return null;
      buf = unzipped;
    }

    const decoded = decodeSubtitleBuffer(buf);
    const cues = parseSubtitles(decoded);
    if (cues.length >= 10) {
      return { cues, cand };
    }
  } catch {}
  return null;
}

async function downloadFirstValidTrack(
  candidates: TrackCandidate[]
): Promise<{ cues: Cue[]; tag: string } | null> {
  for (let i = 0; i < candidates.length; i++) {
    const res = await downloadSingleTrack(candidates[i]);
    if (res) {
      return { cues: res.cues, tag: res.cand.tag };
    }
  }
  return null;
}

const memCache = new Map<string, { vtt: string; source: string; sync: string; at: number }>();
const MAX_MEM_CACHE = 30;
const inflightRequests = new Map<
  string,
  Promise<{ vtt: string; source: string; sync: string } | null>
>();

function getEdgeCache(): Cache | null {
  try {
    const c = (globalThis as any).caches?.default;
    return c && typeof c.match === 'function' ? (c as Cache) : null;
  } catch {
    return null;
  }
}

function makeResponse(
  vtt: string,
  source: string,
  sync = 'ok',
  status = 200,
  cacheable = true
): NextResponse {
  return new NextResponse(vtt, {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/vtt; charset=utf-8',
      'X-Sub-Source': source,
      'X-Sub-Sync': sync,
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
  const expectedDurSec = Math.max(0, Number(sp.get('dur') || '0') || 0);
  const forceFresh = sp.get('fresh') === '1';

  const hasRealImdb = /^tt\d{6,10}$/.test(rawImdb) && !/^tt88\d{5}$/.test(rawImdb);
  const imdb = hasRealImdb ? rawImdb : '';
  const tmdb = /^\d+$/.test(rawTmdb) && Number(rawTmdb) > 0 ? rawTmdb : '';

  if (!imdb && !tmdb) {
    return makeResponse('WEBVTT\n\n', 'invalid-id', 'none', 400, false);
  }

  const cacheKeyId = `${imdb || 'noimdb'}_${tmdb || 'notmdb'}|${type}|${season}|${episode}|${lang}`;
  const edgeCache = getEdgeCache();
  const edgeCacheReq = edgeCache
    ? new Request(
        `https://imovie-edge-cache.local/sub-real-v6?k=${encodeURIComponent(cacheKeyId)}`,
        { method: 'GET' }
      )
    : null;

  if (!forceFresh) {
    if (edgeCache && edgeCacheReq) {
      try {
        const cachedRes = await edgeCache.match(edgeCacheReq);
        if (cachedRes && cachedRes.ok) {
          const body = await cachedRes.text();
          const src = cachedRes.headers.get('X-Sub-Source') || 'edge-cache';
          const sync = cachedRes.headers.get('X-Sub-Sync') || 'cached';
          return makeResponse(body, src, sync, 200, true);
        }
      } catch {}
    }

    const hit = memCache.get(cacheKeyId);
    if (hit && Date.now() - hit.at < 6 * 3600 * 1000) {
      return makeResponse(hit.vtt, hit.source, hit.sync, 200, true);
    }
  }

  let job = inflightRequests.get(cacheKeyId);
  if (!job) {
    job = (async (): Promise<{ vtt: string; source: string; sync: string } | null> => {
      const primaryWyzieId = imdb || tmdb;

      const vdrkBase = tmdb
        ? type === 'tv'
          ? `https://cache.vdrk.site/v3/tv/${encodeURIComponent(tmdb)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
          : `https://cache.vdrk.site/v3/movie/${encodeURIComponent(tmdb)}`
        : '';
      const vdrkIndo: TrackCandidate[] = vdrkBase
        ? [
            {
              src: `${vdrkBase}/Indonesian.vtt`,
              tag: 'vdrk-id',
              needsUpstreamHeaders: true,
              releaseBonus: 0.02
            }
          ]
        : [];
      const vdrkEng: TrackCandidate[] = vdrkBase
        ? [
            {
              src: `${vdrkBase}/English.vtt`,
              tag: 'vdrk-en',
              needsUpstreamHeaders: true,
              releaseBonus: 0.02
            }
          ]
        : [];

      const [osRes, ngRes, yifyRes] = await Promise.allSettled([
        fetchOpenSubtitlesTracks(imdb, type, season, episode),
        fetchNontonGoTracks(imdb, type, season, episode),
        lang === 'id' ? fetchYifyTracks(imdb, type) : Promise.resolve<TrackCandidate[]>([])
      ]);

      const osTracks =
        osRes.status === 'fulfilled' ? osRes.value : { indo: [], eng: [], other: [] };
      const ngTracks = ngRes.status === 'fulfilled' ? ngRes.value : { indo: [], eng: [] };
      const yifyTracks = yifyRes.status === 'fulfilled' ? yifyRes.value : [];

      const seenUrls = new Set<string>();
      const dedupe = (list: TrackCandidate[]) =>
        list.filter((item) => {
          if (!item.src || seenUrls.has(item.src)) return false;
          seenUrls.add(item.src);
          return true;
        });

      // English request fast-path: stream-native English tracks are already synced to the video timeline.
      if (lang === 'en') {
        const freeEn = dedupe([...vdrkEng, ...ngTracks.eng, ...osTracks.eng]);
        let enTrack = await downloadFirstValidTrack(freeEn.slice(0, 4));
        if (!enTrack && primaryWyzieId) {
          let wyzieEn = await fetchWyzieTracks(primaryWyzieId, 'en', type, season, episode, 'wyzie-en');
          if (!wyzieEn.length && imdb && tmdb) {
            wyzieEn = await fetchWyzieTracks(tmdb, 'en', type, season, episode, 'wyzie-tmdb-en');
          }
          enTrack = await downloadFirstValidTrack(dedupe(wyzieEn).slice(0, 3));
        }
        if (!enTrack) return null;
        const vtt = buildVtt(enTrack.cues);
        const out = { vtt, source: enTrack.tag, sync: 'stream-en' };
        if (memCache.size >= MAX_MEM_CACHE) {
          const oldest = memCache.keys().next().value;
          if (oldest) memCache.delete(oldest);
        }
        memCache.set(cacheKeyId, { ...out, at: Date.now() });
        if (edgeCache && edgeCacheReq) {
          try {
            await edgeCache.put(edgeCacheReq, makeResponse(vtt, out.source, out.sync, 200, true));
          } catch {}
        }
        return out;
      }

      const refCandidates = dedupe([...vdrkEng, ...ngTracks.eng, ...osTracks.eng]);
      const allFreeIndo = dedupe([...vdrkIndo, ...ngTracks.indo, ...osTracks.indo, ...yifyTracks]);
      const primaryFreeIndo = allFreeIndo.slice(0, 4);
      const secondaryFreeIndo = allFreeIndo.slice(4, 9);

      const [refTrack, ...downloadedFreeIndo] = await Promise.all([
        downloadFirstValidTrack(refCandidates.slice(0, 3)),
        ...primaryFreeIndo.map((c) => downloadSingleTrack(c))
      ]);

      let activeRefTrack = refTrack;
      let refTimeline = activeRefTrack ? buildReferenceTimeline(activeRefTrack.cues) : null;

      const evaluated: EvaluatedCandidate[] = [];
      for (const dl of downloadedFreeIndo) {
        if (!dl) continue;
        evaluated.push(
          evaluateAndAlignCandidate(
            dl.cues,
            dl.cand.tag,
            dl.cand.releaseBonus || 0,
            refTimeline,
            expectedDurSec
          )
        );
      }

      evaluated.sort((a, b) => b.qualityScore - a.qualityScore);
      let bestAuthentic = evaluated.find((e) => e.isAuthentic) || null;

      // If primary free tracks missed or had low cut overlap (< 0.62), inspect secondary free tracks (additional OpenSubtitles & YIFY BluRay releases).
      if ((!bestAuthentic || bestAuthentic.bestIoU < 0.62) && secondaryFreeIndo.length > 0) {
        const extraDownloads = await Promise.all(
          secondaryFreeIndo.map((c) => downloadSingleTrack(c))
        );
        for (const dl of extraDownloads) {
          if (!dl) continue;
          evaluated.push(
            evaluateAndAlignCandidate(
              dl.cues,
              dl.cand.tag,
              dl.cand.releaseBonus || 0,
              refTimeline,
              expectedDurSec
            )
          );
        }
        evaluated.sort((a, b) => b.qualityScore - a.qualityScore);
        bestAuthentic = evaluated.find((e) => e.isAuthentic) || null;
      }

      // Query Wyzie only if free candidates have no authentic match or achieved marginal overlap (< 0.44).
      if ((!bestAuthentic || bestAuthentic.bestIoU < 0.44) && primaryWyzieId) {
        let wyzieIndo = await fetchWyzieTracks(primaryWyzieId, 'id', type, season, episode, 'wyzie-id');
        if (!wyzieIndo.length && imdb && tmdb) {
          wyzieIndo = await fetchWyzieTracks(tmdb, 'id', type, season, episode, 'wyzie-tmdb-id');
        }
        const dedupedWyzie = dedupe(wyzieIndo).slice(0, 3);

        // If we still lacked an English reference timeline, fetch Wyzie English simultaneously.
        const needWyzieRef = !refTimeline;
        const [wyzieEnList, ...wyzieIndoDownloads] = await Promise.all([
          needWyzieRef
            ? fetchWyzieTracks(primaryWyzieId, 'en', type, season, episode, 'wyzie-en')
            : Promise.resolve<TrackCandidate[]>([]),
          ...dedupedWyzie.map((c) => downloadSingleTrack(c))
        ]);

        if (needWyzieRef && wyzieEnList.length > 0) {
          const dlEn = await downloadFirstValidTrack(dedupe(wyzieEnList).slice(0, 2));
          if (dlEn) {
            activeRefTrack = dlEn;
            refTimeline = buildReferenceTimeline(dlEn.cues);
            // Re-score any earlier free candidates now that a reference timeline exists.
            for (let idx = 0; idx < downloadedFreeIndo.length; idx++) {
              const dl = downloadedFreeIndo[idx];
              if (!dl) continue;
              evaluated.push(
                evaluateAndAlignCandidate(
                  dl.cues,
                  dl.cand.tag,
                  dl.cand.releaseBonus || 0,
                  refTimeline,
                  expectedDurSec
                )
              );
            }
          }
        }

        for (const dl of wyzieIndoDownloads) {
          if (!dl) continue;
          evaluated.push(
            evaluateAndAlignCandidate(
              dl.cues,
              dl.cand.tag,
              dl.cand.releaseBonus || 0,
              refTimeline,
              expectedDurSec
            )
          );
        }

        evaluated.sort((a, b) => b.qualityScore - a.qualityScore);
        bestAuthentic = evaluated.find((e) => e.isAuthentic) || null;
      }

      let finalCues: Cue[] | null = null;
      let finalSource = '';
      let finalSync = '';

      if (bestAuthentic) {
        finalCues = bestAuthentic.cues;
        finalSource = bestAuthentic.tag;
        finalSync = bestAuthentic.syncNote;
      } else if (activeRefTrack && activeRefTrack.cues.length >= 15) {
        // Every Indonesian upload online was either missing or belonged to a different movie/cut; translate the exact stream reference track.
        finalCues = await translateCues(activeRefTrack.cues);
        finalSource = 'stream-ref-translated-id';
        finalSync = `exact-stream-ref(${activeRefTrack.tag})`;
      } else {
        // Last fallback: translate a non-English stream track if present, or use any remaining candidate when no reference track exists.
        const otherTrack = await downloadFirstValidTrack(dedupe(osTracks.other).slice(0, 2));
        if (otherTrack) {
          finalCues = await translateCues(otherTrack.cues);
          finalSource = otherTrack.tag;
          finalSync = 'other-translated';
        } else if (evaluated.length > 0 && !refTimeline) {
          finalCues = evaluated[0].cues;
          finalSource = evaluated[0].tag;
          finalSync = evaluated[0].syncNote;
        }
      }

      if (!finalCues || !finalCues.length) return null;

      const vtt = buildVtt(finalCues);
      if (memCache.size >= MAX_MEM_CACHE) {
        const oldestKey = memCache.keys().next().value;
        if (oldestKey) memCache.delete(oldestKey);
      }
      memCache.set(cacheKeyId, { vtt, source: finalSource, sync: finalSync, at: Date.now() });

      if (edgeCache && edgeCacheReq && !forceFresh) {
        try {
          await edgeCache.put(
            edgeCacheReq,
            makeResponse(vtt, finalSource, finalSync, 200, true)
          );
        } catch {}
      }

      return { vtt, source: finalSource, sync: finalSync };
    })().finally(() => {
      inflightRequests.delete(cacheKeyId);
    });

    inflightRequests.set(cacheKeyId, job);
  }

  try {
    const result = await job;
    if (!result) {
      return makeResponse('WEBVTT\n\n', 'none', 'none', 404, false);
    }
    return makeResponse(result.vtt, result.source, result.sync, 200, !forceFresh);
  } catch (err: any) {
    return new NextResponse('WEBVTT\n\n', {
      status: 500,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/vtt; charset=utf-8',
        'X-Sub-Source': 'error',
        'X-Sub-Sync': 'error',
        'X-Error': String(err?.message || err),
        'Cache-Control': 'no-store'
      }
    });
  }
}
