import homeSnapshotData from '@/data/home-snapshot.json';

export interface CastMember {
  id: string;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface EpisodeItem {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  stillPath: string;
  runtime: number;
  airDate: string;
}

export interface SeasonItem {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  episodes: EpisodeItem[];
}

export interface CatalogItem {
  id: string;
  type: 'movie' | 'series';
  slug: string;
  title: string;
  year: number;
  releaseDate: string;
  imdbId: string;
  tmdbId: number;
  voteAverage: string;
  runtime: number;
  quality: string;
  status: string;
  country: string;
  originalLanguage: string;
  director: string;
  tagline: string;
  overview: string;
  poster: string;
  backdrop: string;
  logo: string | null;
  genres: string[];
  cast: CastMember[];
  seasons: SeasonItem[];
  trailerUrl: string;
  commentCount: number;
  watchlistCount: number;
  favouriteCount: number;
  shareCount: number;
  network: string;
  streams: {
    hlsUrl: string;
    backupHlsUrl?: string;
    mp4Url: string;
    durationSec: number;
  };
}

export interface CommentItem {
  id: string;
  targetSlug: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  rating: number;
  content: string;
  likes: number;
  likedByMe?: boolean;
  createdAt: string;
  reputation: number;
}

export interface WatchPartyRoom {
  id: string;
  code: string;
  title: string;
  hostName: string;
  hostHandle: string;
  mediaSlug: string;
  mediaType: 'movie' | 'series';
  mediaTitle: string;
  mediaPoster: string;
  mediaBackdrop: string;
  seasonNumber?: number;
  episodeNumber?: number;
  participantsCount: number;
  isPublic: boolean;
  status: 'live' | 'waiting';
  createdAt: string;
}

export interface HomeCuratedData {
  homeCatalog: CatalogItem[];
  eraStats: {
    total: number;
    indoCount: number;
    era1990s: number;
    era2000s: number;
    era2010s: number;
    era2020s: number;
  };
}

interface HomeSnapshot {
  homeCatalog: CatalogItem[];
  eraStats: HomeCuratedData['eraStats'];
  countries: string[];
  presets: {
    all: { items: CatalogItem[]; totalCount: number };
    movie: { items: CatalogItem[]; totalCount: number };
    series: { items: CatalogItem[]; totalCount: number };
    trending: { items: CatalogItem[]; totalCount: number };
  };
}

type LiteTuple = [
  number,   // 0: typeBit (0=movie, 1=series)
  string,   // 1: slug
  string,   // 2: title
  number,   // 3: year
  string,   // 4: imdbShort
  number,   // 5: tmdbId
  number,   // 6: vote10
  number,   // 7: qualityIdx
  number,   // 8: countryIdx
  number,   // 9: langIdx
  string,   // 10: director
  number,   // 11: networkIdx
  string,   // 12: posterShort
  string,   // 13: backdropShort
  number[]  // 14: genreIdxs
];

interface LiteIndexPayload {
  tables: {
    countries: string[];
    genres: string[];
    qualities: string[];
    langs: string[];
    networks: string[];
  };
  tuples: LiteTuple[];
}

const snapshot = homeSnapshotData as unknown as HomeSnapshot;
const dynamicItemsBySlug = new Map<string, CatalogItem>();

let cachedLiteIndex: LiteIndexPayload | null = null;
let inflightLiteIndex: Promise<LiteIndexPayload> | null = null;

const detailShardCache = new Map<number, Record<string, CatalogItem>>();
const MAX_SHARD_CACHE = 8;
const inflightShards = new Map<number, Promise<Record<string, CatalogItem>>>();

function hashSlug(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) & 63;
}

function expandImg(u: string): string {
  if (!u) return '';
  if (u.startsWith('@w/')) return 'https://image.tmdb.org/t/p/w342/' + u.slice(3);
  if (u.startsWith('@5/')) return 'https://image.tmdb.org/t/p/w500/' + u.slice(3);
  if (u.startsWith('@o/')) return 'https://image.tmdb.org/t/p/original/' + u.slice(3);
  if (u.startsWith('@mp/')) return 'https://images.metahub.space/poster/medium/' + u.slice(4);
  if (u.startsWith('@mb/')) return 'https://images.metahub.space/background/medium/' + u.slice(4);
  return u;
}

async function loadStaticCatalogAsset<T>(assetPath: string): Promise<T> {
  // 1. Cloudflare Workers ASSETS binding (zero network hop, zero Worker recursion)
  try {
    const cfModName = 'cloudflare:workers';
    const cf: any = await import(/* webpackIgnore: true */ /* @vite-ignore */ cfModName);
    const assets = cf?.env?.ASSETS;
    if (assets && typeof assets.fetch === 'function') {
      const res = await assets.fetch(new URL(assetPath, 'https://imovie.web.id'));
      if (res.ok) return (await res.json()) as T;
    }
  } catch {}

  // 2. Local Node.js filesystem (next dev / next build / next start)
  try {
    const fsModName = 'node:fs/promises';
    const pathModName = 'node:path';
    const fsMod: any = await import(/* webpackIgnore: true */ /* @vite-ignore */ fsModName);
    const pathMod: any = await import(/* webpackIgnore: true */ /* @vite-ignore */ pathModName);
    const diskPath = pathMod.join(process.cwd(), 'public', assetPath.replace(/^\/+/, ''));
    const raw = await fsMod.readFile(diskPath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {}

  // 3. Public CDN fallback
  const res = await fetch(`https://imovie.web.id${assetPath}`);
  if (!res.ok) {
    throw new Error(`Failed loading static catalog asset ${assetPath}: ${res.status}`);
  }
  return (await res.json()) as T;
}

async function ensureLiteIndex(): Promise<LiteIndexPayload> {
  if (cachedLiteIndex) return cachedLiteIndex;
  if (inflightLiteIndex) return inflightLiteIndex;
  inflightLiteIndex = loadStaticCatalogAsset<LiteIndexPayload>('/_catalog/index-lite.json')
    .then((data) => {
      cachedLiteIndex = data;
      return data;
    })
    .finally(() => {
      inflightLiteIndex = null;
    });
  return inflightLiteIndex;
}

async function loadDetailShard(shardIdx: number): Promise<Record<string, CatalogItem>> {
  const hit = detailShardCache.get(shardIdx);
  if (hit) return hit;
  const inflight = inflightShards.get(shardIdx);
  if (inflight) return inflight;

  const shardName = `shard-${String(shardIdx).padStart(2, '0')}.json`;
  const job = loadStaticCatalogAsset<Record<string, CatalogItem>>(`/_catalog/details/${shardName}`)
    .then((data) => {
      if (detailShardCache.size >= MAX_SHARD_CACHE) {
        const oldest = detailShardCache.keys().next().value;
        if (oldest !== undefined) detailShardCache.delete(oldest);
      }
      detailShardCache.set(shardIdx, data);
      return data;
    })
    .catch(() => ({} as Record<string, CatalogItem>))
    .finally(() => {
      inflightShards.delete(shardIdx);
    });

  inflightShards.set(shardIdx, job);
  return job;
}

function tupleToLeanItem(t: LiteTuple, tables: LiteIndexPayload['tables']): CatalogItem {
  const slug = t[1];
  const year = t[3];
  const imdbId = t[4] ? (t[4].startsWith('tt') ? t[4] : 'tt' + t[4]) : '';
  const voteAverage = (t[6] / 10).toFixed(1).replace(/\.0$/, '');
  const genres = t[14].map((gIdx) => tables.genres[gIdx] || '').filter(Boolean);
  return {
    id: slug,
    type: t[0] === 1 ? 'series' : 'movie',
    slug,
    title: t[2],
    year,
    releaseDate: `${year}-01-01`,
    imdbId,
    tmdbId: t[5],
    voteAverage: t[6] > 0 ? (t[6] % 10 === 0 ? `${t[6] / 10}.0` : voteAverage) : '0',
    runtime: t[0] === 1 ? 45 : 115,
    quality: tables.qualities[t[7]] || 'HD',
    status: t[0] === 1 ? 'ONGOING' : 'Released',
    country: tables.countries[t[8]] || '',
    originalLanguage: tables.langs[t[9]] || 'en',
    director: t[10] || 'IMovie Studio',
    tagline: '',
    overview: '',
    poster: expandImg(t[12]),
    backdrop: expandImg(t[13]),
    logo: null,
    genres,
    cast: [],
    seasons: [],
    trailerUrl: '',
    commentCount: 0,
    watchlistCount: 0,
    favouriteCount: 0,
    shareCount: 0,
    network: tables.networks[t[11]] || '',
    streams: {
      hlsUrl: '',
      backupHlsUrl: '',
      mp4Url: '',
      durationSec: 0
    }
  };
}

export function toLeanItem(it: CatalogItem): CatalogItem {
  return {
    ...it,
    overview: it.overview ? it.overview.slice(0, 90) : '',
    tagline: '',
    cast: [],
    seasons: [],
    streams: {
      hlsUrl: '',
      backupHlsUrl: '',
      mp4Url: '',
      durationSec: 0
    }
  };
}

export function isIndonesian(item: Pick<CatalogItem, 'country' | 'originalLanguage'>): boolean {
  if (!item) return false;
  const c = (item.country || '').toLowerCase();
  const l = (item.originalLanguage || '').toLowerCase();
  return c === 'indonesia' || c === 'id' || c.includes('indonesia') || l === 'id';
}

function isTupleIndo(t: LiteTuple, tables: LiteIndexPayload['tables']): boolean {
  const c = (tables.countries[t[8]] || '').toLowerCase();
  const l = (tables.langs[t[9]] || '').toLowerCase();
  return c === 'indonesia' || c === 'id' || c.includes('indonesia') || l === 'id';
}

const GENRE_MAP: Record<string, string> = {
  kengerian: 'Horror',
  horor: 'Horror',
  horror: 'Horror',
  aksi: 'Action',
  action: 'Action',
  petualangan: 'Adventure',
  adventure: 'Adventure',
  kejahatan: 'Crime',
  kriminal: 'Crime',
  crime: 'Crime',
  drama: 'Drama',
  komedi: 'Comedy',
  comedy: 'Comedy',
  percintaan: 'Romance',
  romantis: 'Romance',
  romance: 'Romance',
  'cerita seru': 'Thriller',
  thriller: 'Thriller',
  misteri: 'Mystery',
  mystery: 'Mystery',
  animasi: 'Animation',
  animation: 'Animation',
  'fiksi ilmiah': 'Sci-Fi',
  'sci-fi': 'Sci-Fi',
  'science fiction': 'Sci-Fi',
  fantasi: 'Fantasy',
  fantasy: 'Fantasy',
  keluarga: 'Family',
  family: 'Family',
  sejarah: 'History',
  history: 'History',
  perang: 'War',
  war: 'War',
  biografi: 'Biography',
  biography: 'Biography',
  musikal: 'Musical',
  musik: 'Music',
  music: 'Music'
};

export function normalizeGenre(genre: string): string {
  const clean = (genre || '').toLowerCase().trim();
  return GENRE_MAP[clean] || genre;
}

export function getHomeCuratedData(): HomeCuratedData {
  return {
    homeCatalog: snapshot.homeCatalog,
    eraStats: snapshot.eraStats
  };
}

export function getCatalogCountries(): string[] {
  return snapshot.countries;
}

export function getTrendingBrowserCatalog(): { items: CatalogItem[]; totalCount: number } {
  return snapshot.presets.trending;
}

export function getInitialBrowserCatalog(options?: {
  type?: 'all' | 'movie' | 'series';
  filter?: (x: CatalogItem) => boolean;
  sort?: (a: CatalogItem, b: CatalogItem) => number;
}): { items: CatalogItem[]; totalCount: number } {
  const t = options?.type || 'all';
  if (!options?.filter && !options?.sort) {
    return snapshot.presets[t] || snapshot.presets.all;
  }
  const base = (snapshot.presets[t] || snapshot.presets.all).items;
  let filtered = options.filter ? base.filter(options.filter) : [...base];
  if (options.sort) filtered = [...filtered].sort(options.sort);
  return { items: filtered, totalCount: filtered.length };
}

export async function getBrowserCatalogAsync(options?: {
  type?: 'all' | 'movie' | 'series';
  country?: string;
  genre?: string;
}): Promise<{ items: CatalogItem[]; totalCount: number }> {
  const idx = await ensureLiteIndex();
  const { tables, tuples } = idx;
  const wantType = options?.type && options.type !== 'all' ? (options.type === 'series' ? 1 : 0) : -1;
  const wantCountry = (options?.country || '').trim().toLowerCase();
  const isWantIndo = wantCountry === 'indonesia' || wantCountry === 'id';
  const wantGenre = (options?.genre || '').trim().toLowerCase();

  let totalCount = 0;
  const globalPick: LiteTuple[] = [];
  const indoPick: LiteTuple[] = [];

  for (let i = 0; i < tuples.length; i++) {
    const t = tuples[i];
    if (wantType !== -1 && t[0] !== wantType) continue;

    if (wantCountry) {
      const c = (tables.countries[t[8]] || '').toLowerCase();
      const matchCountry = c === wantCountry || (isWantIndo && isTupleIndo(t, tables));
      if (!matchCountry) continue;
    }

    if (wantGenre) {
      let gMatch = false;
      for (let g = 0; g < t[14].length; g++) {
        if ((tables.genres[t[14][g]] || '').toLowerCase() === wantGenre) {
          gMatch = true;
          break;
        }
      }
      if (!gMatch) continue;
    }

    totalCount++;
    if (isTupleIndo(t, tables)) {
      if (indoPick.length < 72) indoPick.push(t);
    } else {
      if (globalPick.length < 72) globalPick.push(t);
    }
  }

  const chosen = isWantIndo
    ? indoPick.slice(0, 72)
    : [...globalPick.slice(0, 60), ...indoPick.slice(0, 12)];

  return {
    items: chosen.map((t) => tupleToLeanItem(t, tables)),
    totalCount
  };
}

export async function searchCatalogAsync(query: string, limit = 16): Promise<CatalogItem[]> {
  const q = query.trim().toLowerCase();
  if (!q) {
    return snapshot.homeCatalog.slice(0, 12);
  }

  const idx = await ensureLiteIndex();
  const { tables, tuples } = idx;
  const results: CatalogItem[] = [];
  const seen = new Set<string>();

  for (const dyn of dynamicItemsBySlug.values()) {
    if (
      dyn.title.toLowerCase().includes(q) ||
      dyn.slug.toLowerCase().includes(q) ||
      dyn.genres.some((g) => g.toLowerCase().includes(q))
    ) {
      results.push(toLeanItem(dyn));
      seen.add(dyn.slug);
      if (results.length >= limit) return results;
    }
  }

  for (let i = 0; i < tuples.length && results.length < limit; i++) {
    const t = tuples[i];
    if (seen.has(t[1])) continue;
    let matched = t[2].toLowerCase().includes(q) || t[1].toLowerCase().includes(q);
    if (!matched) {
      for (let g = 0; g < t[14].length; g++) {
        if ((tables.genres[t[14][g]] || '').toLowerCase().includes(q)) {
          matched = true;
          break;
        }
      }
    }
    if (matched) {
      seen.add(t[1]);
      results.push(tupleToLeanItem(t, tables));
    }
  }

  return results;
}

export async function queryCatalogAsync(params: {
  slugs?: string[];
  type?: string;
  era?: string;
  year?: string;
  genre?: string;
  country?: string;
  network?: string;
  search?: string;
  sort?: string;
  skip: number;
  limit: number;
}): Promise<{ items: CatalogItem[]; total: number }> {
  const idx = await ensureLiteIndex();
  const { tables, tuples } = idx;

  if (params.slugs && params.slugs.length > 0) {
    const slugSet = new Set(params.slugs);
    const items: CatalogItem[] = [];
    for (const s of slugSet) {
      const dyn = dynamicItemsBySlug.get(s);
      if (dyn) items.push(toLeanItem(dyn));
    }
    for (let i = 0; i < tuples.length; i++) {
      const t = tuples[i];
      if (slugSet.has(t[1]) && !dynamicItemsBySlug.has(t[1])) {
        items.push(tupleToLeanItem(t, tables));
      }
    }
    return { items, total: items.length };
  }

  const wantType =
    params.type && params.type !== 'all' ? (params.type === 'series' ? 1 : 0) : -1;
  const wantYear = params.year && params.year !== 'All' ? Number(params.year) : 0;
  const wantGenre = params.genre && params.genre !== 'All' ? params.genre.toLowerCase() : '';
  const wantCountry =
    params.country && params.country !== 'All' ? params.country.toLowerCase() : '';
  const isWantIndo = wantCountry === 'indonesia' || wantCountry === 'id';
  const wantNetwork =
    params.network && params.network !== 'All' ? params.network.toLowerCase() : '';
  const wantSearch = (params.search || '').trim().toLowerCase();

  const matched: LiteTuple[] = [];
  for (let i = 0; i < tuples.length; i++) {
    const t = tuples[i];
    if (wantType !== -1 && t[0] !== wantType) continue;
    const yr = t[3];
    if (params.era === '1990s' && (yr < 1990 || yr > 1999)) continue;
    if (params.era === '2000s' && (yr < 2000 || yr > 2009)) continue;
    if (params.era === '2010s' && (yr < 2010 || yr > 2019)) continue;
    if (params.era === '2020s' && (yr < 2020 || yr > 2026)) continue;
    if (wantYear && yr !== wantYear) continue;

    if (wantGenre) {
      let gOk = false;
      for (let g = 0; g < t[14].length; g++) {
        if ((tables.genres[t[14][g]] || '').toLowerCase() === wantGenre) {
          gOk = true;
          break;
        }
      }
      if (!gOk) continue;
    }

    if (wantCountry) {
      const c = (tables.countries[t[8]] || '').toLowerCase();
      if (c !== wantCountry && !(isWantIndo && isTupleIndo(t, tables))) continue;
    }

    if (wantNetwork) {
      const n = (tables.networks[t[11]] || '').toLowerCase();
      if (n !== wantNetwork) continue;
    }

    if (wantSearch) {
      const titleLow = t[2].toLowerCase();
      const dirLow = t[10].toLowerCase();
      const countryLow = (tables.countries[t[8]] || '').toLowerCase();
      let sOk =
        titleLow.includes(wantSearch) ||
        dirLow.includes(wantSearch) ||
        String(yr) === wantSearch ||
        countryLow.includes(wantSearch);
      if (!sOk) {
        for (let g = 0; g < t[14].length; g++) {
          if ((tables.genres[t[14][g]] || '').toLowerCase().includes(wantSearch)) {
            sOk = true;
            break;
          }
        }
      }
      if (!sOk) continue;
    }

    matched.push(t);
  }

  if (params.sort === 'rating') {
    matched.sort((a, b) => b[6] - a[6]);
  } else if (params.sort === 'year') {
    matched.sort((a, b) => b[3] - a[3]);
  }

  const total = matched.length;
  const pageTuples = matched.slice(params.skip, params.skip + params.limit);
  return {
    items: pageTuples.map((t) => tupleToLeanItem(t, tables)),
    total
  };
}

export async function getSmartRecommendationsAsync(
  item: CatalogItem,
  limit = 16
): Promise<CatalogItem[]> {
  if (!item) return [];
  const idx = await ensureLiteIndex();
  const { tables, tuples } = idx;

  const isCurrentIndo = isIndonesian(item);
  const currentGenres = new Set((item.genres || []).map(normalizeGenre));
  const normalizedGenreTable = tables.genres.map(normalizeGenre);

  const currentDirector = (item.director || '').toLowerCase().trim();
  const hasRealDirector = Boolean(currentDirector && currentDirector !== 'imovie studio');
  const currentYear = Number(item.year) || 2024;
  const wantTypeBit = item.type === 'series' ? 1 : 0;

  const stopwords = new Set([
    'the', 'and', 'part', 'chapter', 'movie', 'series', 'film', 'season',
    'full', 'version', 'dengan', 'yang', 'untuk', 'dari', 'pada', 'episode'
  ]);
  const currentKeywords = (item.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopwords.has(w));

  const top: Array<{ tuple: LiteTuple; score: number }> = [];
  let minTopScore = -Infinity;

  for (let i = 0; i < tuples.length; i++) {
    const t = tuples[i];
    if (t[0] !== wantTypeBit || t[1] === item.slug) continue;

    let score = 0;
    let genreMatches = 0;
    const gArr = t[14];
    for (let g = 0; g < gArr.length; g++) {
      if (currentGenres.has(normalizedGenreTable[gArr[g]])) {
        score += 30;
        genreMatches++;
      }
    }
    if (genreMatches >= 2) score += 25;
    if (genreMatches >= 3) score += 20;

    const candIndo = isTupleIndo(t, tables);
    if (isCurrentIndo) {
      if (candIndo) score += 35;
      else if (genreMatches >= 2) score += 15;
    } else if (!candIndo) {
      score += 45;
    } else if (
      t[1] === 'the-raid-redemption-2012' ||
      t[1] === 'the-raid-2-berandal-2014' ||
      t[1] === 'the-big-4-2022'
    ) {
      score += 15;
    } else {
      score -= 60;
    }

    if (top.length >= limit && score + 135 <= minTopScore) continue;

    if (hasRealDirector && t[10] && t[10].toLowerCase().trim() === currentDirector) {
      score += 50;
    }

    if (currentKeywords.length > 0) {
      const slugLow = t[1].toLowerCase();
      for (let k = 0; k < currentKeywords.length; k++) {
        if (slugLow.includes(currentKeywords[k])) {
          score += 55;
          break;
        }
      }
    }

    const v10 = t[6];
    if (v10 >= 85) score += 25;
    else if (v10 >= 75) score += 15;
    else if (v10 >= 65) score += 8;

    const yearDiff = Math.abs(currentYear - t[3]);
    if (yearDiff <= 3) score += 12;
    else if (yearDiff <= 8) score += 6;

    if (t[12]) score += 5;
    if (t[13]) score += 5;

    if (top.length < limit) {
      top.push({ tuple: t, score });
      if (top.length === limit) {
        top.sort((a, b) => b.score - a.score);
        minTopScore = top[limit - 1].score;
      }
    } else if (score > minTopScore) {
      top[limit - 1] = { tuple: t, score };
      for (let j = limit - 1; j > 0 && top[j].score > top[j - 1].score; j--) {
        const tmp = top[j];
        top[j] = top[j - 1];
        top[j - 1] = tmp;
      }
      minTopScore = top[limit - 1].score;
    }
  }

  top.sort((a, b) => b.score - a.score);
  return top.map((entry) => tupleToLeanItem(entry.tuple, tables));
}

export async function getItemBySlugAsync(slug: string): Promise<CatalogItem | undefined> {
  if (!slug) return undefined;
  const dyn = dynamicItemsBySlug.get(slug);
  if (dyn) return dyn;

  const shard = await loadDetailShard(hashSlug(slug));
  if (shard[slug]) return shard[slug];

  // Fallback if caller passed item.id instead of item.slug
  const idx = await ensureLiteIndex();
  const found = idx.tuples.find((t) => t[1] === slug || t[4] === slug.replace(/^tt/, ''));
  if (found) {
    const s2 = await loadDetailShard(hashSlug(found[1]));
    return s2[found[1]] || tupleToLeanItem(found, idx.tables);
  }
  return undefined;
}

export function getItemBySlug(slug: string): CatalogItem | undefined {
  return dynamicItemsBySlug.get(slug) || snapshot.homeCatalog.find((x) => x.slug === slug);
}

export function getLeanCatalog(): CatalogItem[] {
  return snapshot.homeCatalog;
}

export function getAllCatalog(): CatalogItem[] {
  return snapshot.homeCatalog;
}

export function registerDynamicItem(item: CatalogItem): CatalogItem {
  dynamicItemsBySlug.set(item.slug, item);
  return item;
}

export async function resolveSeriesSeasons(
  imdbId: string,
  slug: string,
  title: string,
  fallbackImage: string,
  year: number
): Promise<SeasonItem[]> {
  if (imdbId && imdbId.startsWith('tt')) {
    try {
      const res = await fetch(`https://v3-cinemeta.strem.io/meta/series/${imdbId}.json`, {
        next: { revalidate: 86400 }
      });
      if (res.ok) {
        const data: any = await res.json();
        const meta = data?.meta;
        if (meta && Array.isArray(meta.videos) && meta.videos.length > 0) {
          const bySeason = new Map<number, EpisodeItem[]>();
          for (const v of meta.videos) {
            const sNum = v.season !== undefined && v.season !== null ? Number(v.season) : 1;
            if (sNum <= 0) continue;
            const epNum =
              v.episode !== undefined && v.episode !== null
                ? Number(v.episode)
                : Number(v.number || 1);
            if (epNum <= 0) continue;
            if (!bySeason.has(sNum)) bySeason.set(sNum, []);
            const existingEpisodes = bySeason.get(sNum)!;
            if (existingEpisodes.some((e) => e.episodeNumber === epNum)) continue;

            existingEpisodes.push({
              id: v.id || `${slug}-s${sNum}e${epNum}`,
              seasonNumber: sNum,
              episodeNumber: epNum,
              title: v.name || v.title || `Episode ${epNum}`,
              overview:
                v.overview ||
                v.description ||
                meta.description ||
                `Episode ${epNum} serial ${title}.`,
              stillPath: v.thumbnail || fallbackImage,
              runtime: 45,
              airDate: v.released ? String(v.released).slice(0, 10) : `${year || 2024}-01-01`
            });
          }
          if (bySeason.size > 0) {
            return [...bySeason.entries()]
              .sort((a, b) => a[0] - b[0])
              .map(([sNum, eps]) => ({
                seasonNumber: sNum,
                name: `Season ${sNum}`,
                episodeCount: eps.length,
                episodes: eps.sort((a, b) => a.episodeNumber - b.episodeNumber)
              }));
          }
        }
      }
    } catch {}
  }

  return [
    {
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: 8,
      episodes: Array.from({ length: 8 }, (_, idx) => ({
        id: `${slug}-s1e${idx + 1}`,
        seasonNumber: 1,
        episodeNumber: idx + 1,
        title: `Episode ${idx + 1}`,
        overview: `Episode ${idx + 1} serial ${title}. Streaming full episode kualitas HD dengan subtitle Bahasa Indonesia.`,
        stillPath: fallbackImage,
        runtime: 45,
        airDate: `${year || 2024}-01-01`
      }))
    }
  ];
}

export async function fetchOrResolveItemBySlug(
  type: 'movie' | 'series',
  slug: string
): Promise<CatalogItem | null> {
  const local = await getItemBySlugAsync(slug);
  if (local) {
    if (type === 'series' && (!local.seasons || local.seasons.length === 0)) {
      const seasons = await resolveSeriesSeasons(
        local.imdbId,
        local.slug,
        local.title,
        local.backdrop || local.poster,
        local.year
      );
      return { ...local, seasons };
    }
    return local;
  }

  const imdbMatch = slug.match(/(tt\d{6,10})/i);
  const catalogType = type === 'series' ? 'series' : 'movie';

  try {
    let imdbId = imdbMatch ? imdbMatch[1] : '';
    if (!imdbId) {
      const searchQuery = slug.replace(/-\d{4}$/, '').replace(/-/g, ' ').trim();
      const sRes = await fetch(
        `https://v3-cinemeta.strem.io/catalog/${catalogType}/top/search=${encodeURIComponent(searchQuery)}.json`,
        { next: { revalidate: 3600 } }
      );
      if (sRes.ok) {
        const sData: any = await sRes.json();
        if (sData.metas && sData.metas[0]) {
          imdbId = sData.metas[0].id;
        }
      }
    }

    if (!imdbId) return null;

    const mRes = await fetch(
      `https://v3-cinemeta.strem.io/meta/${catalogType}/${imdbId}.json`,
      { next: { revalidate: 3600 } }
    );
    if (!mRes.ok) return null;
    const mData: any = await mRes.json();
    const meta = mData.meta;
    if (!meta) return null;

    const yearNum = parseInt(String(meta.year || meta.releaseInfo || '2025').slice(0, 4), 10) || 2025;
    const seasons: SeasonItem[] =
      type === 'series'
        ? await resolveSeriesSeasons(
            meta.imdb_id || imdbId,
            slug,
            meta.name || slug,
            meta.background || meta.poster || '',
            yearNum
          )
        : [];

    const newItem: CatalogItem = {
      id: `dyn-${imdbId}`,
      type,
      slug,
      title: meta.name || slug,
      year: yearNum,
      releaseDate: `${yearNum}-01-01`,
      imdbId: meta.imdb_id || imdbId,
      tmdbId: Number(meta.moviedb_id) || 693134,
      voteAverage: String(meta.imdbRating || '8.1'),
      runtime: parseInt(String(meta.runtime || '115'), 10) || 115,
      quality: type === 'series' ? `S${seasons.length || 1}` : 'BLU-RAY',
      status: type === 'series' ? 'ONGOING' : 'Released',
      country: meta.country ? String(meta.country).split(',')[0].trim() : 'US',
      originalLanguage: 'en',
      director: Array.isArray(meta.director) && meta.director[0] ? meta.director[0] : 'IMovie Studio',
      tagline: `Watch ${meta.name} Full ${type === 'series' ? 'Series' : 'Movie'} HD on IMovie`,
      overview:
        meta.description ||
        `Streaming full ${meta.name} (${yearNum}) dalam kualitas HD Blu-Ray dengan Subtitle Bahasa Indonesia dan Inggris.`,
      poster: meta.poster || 'https://image.tmdb.org/t/p/w342/rws34k2bqYVo2B5MkhKAbV8925j.jpg',
      backdrop:
        meta.background ||
        meta.poster ||
        'https://image.tmdb.org/t/p/original/bknKZO7DWVYKeByuJMnGI46PFZg.jpg',
      logo: meta.logo || null,
      genres: Array.isArray(meta.genres || meta.genre)
        ? (meta.genres || meta.genre).slice(0, 4)
        : ['Action', 'Drama'],
      cast: Array.isArray(meta.cast)
        ? meta.cast.slice(0, 12).map((name: string, i: number) => ({
            id: `cast-${imdbId}-${i}`,
            name,
            character: 'Cast',
            profilePath: null
          }))
        : [],
      seasons,
      trailerUrl:
        meta.trailers && meta.trailers[0] && meta.trailers[0].source
          ? `https://www.youtube.com/watch?v=${meta.trailers[0].source}`
          : 'https://www.youtube.com/watch?v=Du2XfUDfjN0',
      commentCount: 14,
      watchlistCount: 95,
      favouriteCount: 38,
      shareCount: 9,
      network: 'Netflix',
      streams: {
        hlsUrl:
          'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
        mp4Url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        durationSec: 734
      }
    };

    return registerDynamicItem(newItem);
  } catch {
    return null;
  }
}

export const INITIAL_COMMENTS: CommentItem[] = [
  {
    id: 'c-1',
    targetSlug: 'all',
    authorName: 'Rizky Pratama',
    authorHandle: 'rizkycinema',
    rating: 9,
    content:
      '30 menit pertama akan terasa membosankan, setelahnya? Plot twist-nya bener-bener gila dan seru banget! Kualitas Blu-Ray 1080p di IMovie mantap lancar jaya.',
    likes: 18,
    createdAt: '2 days ago',
    reputation: 47
  },
  {
    id: 'c-2',
    targetSlug: 'all',
    authorName: 'Mbappe',
    authorHandle: 'bros4bros',
    rating: 10,
    content:
      'Inget nonton film ini di PVJ literally sendiri, sekarang bisa rewatch full movie HD subtitle Indonesia di IMovie tanpa buffering!',
    likes: 11,
    createdAt: '5 days ago',
    reputation: 82
  },
  {
    id: 'c-3',
    targetSlug: 'all',
    authorName: 'AnonymusUjang',
    authorHandle: 'moviesucker',
    rating: 8,
    content:
      'Subtitle bahasa Indonesianya pas banget timingnya, pilihan server full movie-nya juga lengkap kalau server 1 penuh tinggal pindah server 2.',
    likes: 6,
    createdAt: '1 week ago',
    reputation: 19
  }
];

export const INITIAL_WATCH_PARTIES: WatchPartyRoom[] = [
  {
    id: 'wp-1',
    code: 'IMV-8821',
    title: 'Mabar Nonton Bareng Cyberpunk Edgerunners Full Marathon!',
    hostName: 'Aldi Taher',
    hostHandle: 'alditaher_official',
    mediaSlug: 'cyberpunk-edgerunners-2022',
    mediaType: 'series',
    mediaTitle: 'Cyberpunk: Edgerunners',
    mediaPoster: 'https://image.tmdb.org/t/p/w342/tGwHJVf9dYJjHlvyOqbGq3Y1Wpc.jpg',
    mediaBackdrop: 'https://image.tmdb.org/t/p/original/bknKZO7DWVYKeByuJMnGI46PFZg.jpg',
    seasonNumber: 1,
    episodeNumber: 1,
    participantsCount: 24,
    isPublic: true,
    status: 'live',
    createdAt: 'Started 12m ago'
  },
  {
    id: 'wp-2',
    code: 'IMV-4092',
    title: 'Horror Night: One Cut of the Dead (2017) Blu-Ray Sub Indo',
    hostName: 'Sarah Violita',
    hostHandle: 'sarahv',
    mediaSlug: 'one-cut-of-the-dead-2017',
    mediaType: 'movie',
    mediaTitle: 'One Cut of the Dead',
    mediaPoster: 'https://image.tmdb.org/t/p/w342/rws34k2bqYVo2B5MkhKAbV8925j.jpg',
    mediaBackdrop: 'https://image.tmdb.org/t/p/original/oslUsPw3PUhDVK7a5soTvCAuaO7.jpg',
    participantsCount: 16,
    isPublic: true,
    status: 'live',
    createdAt: 'Started 28m ago'
  },
  {
    id: 'wp-3',
    code: 'IMV-7710',
    title: 'Doctor X: Mafia in White Episode Terbaru Bareng Komunitas!',
    hostName: 'Kevin Anggara',
    hostHandle: 'kevinchocs',
    mediaSlug: 'doctor-x-mafia-in-white-2026',
    mediaType: 'series',
    mediaTitle: 'Doctor X: Mafia in White',
    mediaPoster: 'https://image.tmdb.org/t/p/w342/nDDVzQfv95PGwj9nV2fJvUrkcvU.jpg',
    mediaBackdrop: 'https://image.tmdb.org/t/p/original/nDDVzQfv95PGwj9nV2fJvUrkcvU.jpg',
    seasonNumber: 1,
    episodeNumber: 1,
    participantsCount: 39,
    isPublic: true,
    status: 'live',
    createdAt: 'Started 5m ago'
  }
];
