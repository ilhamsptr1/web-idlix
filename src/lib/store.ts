import catalogData from '@/data/catalog.json';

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

const runtimeCatalog: CatalogItem[] = catalogData as CatalogItem[];
let slugIndex: Map<string, CatalogItem> | null = null;
let imdbIndex: Map<string, CatalogItem> | null = null;
let cachedCountries: string[] | null = null;

function ensureIndexes() {
  if (slugIndex && imdbIndex) return;
  slugIndex = new Map<string, CatalogItem>();
  imdbIndex = new Map<string, CatalogItem>();
  for (let i = 0; i < runtimeCatalog.length; i++) {
    const it = runtimeCatalog[i];
    if (it.slug) slugIndex.set(it.slug, it);
    if (it.id) slugIndex.set(it.id, it);
    if (it.imdbId && !imdbIndex.has(it.imdbId)) imdbIndex.set(it.imdbId, it);
  }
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

let cachedHomeData: HomeCuratedData | null = null;
const browserCatalogCache = new Map<string, { items: CatalogItem[]; totalCount: number }>();

export function isIndonesian(item: CatalogItem): boolean {
  if (!item) return false;
  const c = (item.country || '').toLowerCase();
  const l = (item.originalLanguage || '').toLowerCase();
  return c === 'indonesia' || c === 'id' || c.includes('indonesia') || l === 'id';
}

const GENRE_MAP: Record<string, string> = {
  'kengerian': 'Horror',
  'horor': 'Horror',
  'horror': 'Horror',
  'aksi': 'Action',
  'action': 'Action',
  'petualangan': 'Adventure',
  'adventure': 'Adventure',
  'kejahatan': 'Crime',
  'kriminal': 'Crime',
  'crime': 'Crime',
  'drama': 'Drama',
  'komedi': 'Comedy',
  'comedy': 'Comedy',
  'percintaan': 'Romance',
  'romantis': 'Romance',
  'romance': 'Romance',
  'cerita seru': 'Thriller',
  'thriller': 'Thriller',
  'misteri': 'Mystery',
  'mystery': 'Mystery',
  'animasi': 'Animation',
  'animation': 'Animation',
  'fiksi ilmiah': 'Sci-Fi',
  'sci-fi': 'Sci-Fi',
  'science fiction': 'Sci-Fi',
  'fantasi': 'Fantasy',
  'fantasy': 'Fantasy',
  'keluarga': 'Family',
  'family': 'Family',
  'sejarah': 'History',
  'history': 'History',
  'perang': 'War',
  'war': 'War',
  'biografi': 'Biography',
  'biography': 'Biography',
  'musikal': 'Musical',
  'musik': 'Music',
  'music': 'Music'
};

export function normalizeGenre(genre: string): string {
  const clean = (genre || '').toLowerCase().trim();
  return GENRE_MAP[clean] || genre;
}

export function getSmartRecommendations(item: CatalogItem, limit: number = 16): CatalogItem[] {
  if (!item) return [];

  const isCurrentIndo = isIndonesian(item);
  const currentGenres = new Set((item.genres || []).map(normalizeGenre));
  const currentDirector = (item.director || '').toLowerCase().trim();
  const hasRealDirector = Boolean(currentDirector && currentDirector !== 'imovie studio');
  const currentYear = Number(item.year) || 2024;

  const stopwords = new Set([
    'the', 'and', 'part', 'chapter', 'movie', 'series', 'film', 'season',
    'full', 'version', 'dengan', 'yang', 'untuk', 'dari', 'pada', 'episode'
  ]);
  const currentKeywords = (item.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopwords.has(w));

  const top: Array<{ item: CatalogItem; score: number }> = [];
  let minTopScore = -Infinity;

  for (let i = 0; i < runtimeCatalog.length; i++) {
    const cand = runtimeCatalog[i];
    if (cand.slug === item.slug || cand.type !== item.type) continue;

    let score = 0;
    const candIndo = isIndonesian(cand);
    const candGenres = cand.genres || [];

    let genreMatches = 0;
    for (let g = 0; g < candGenres.length; g++) {
      if (currentGenres.has(normalizeGenre(candGenres[g]))) {
        score += 30;
        genreMatches++;
      }
    }
    if (genreMatches >= 2) score += 25;
    if (genreMatches >= 3) score += 20;

    if (isCurrentIndo) {
      if (candIndo) {
        score += 35;
      } else if (genreMatches >= 2) {
        score += 15;
      }
    } else if (!candIndo) {
      score += 45;
    } else if (cand.slug === 'the-raid-redemption-2012' || cand.slug === 'the-raid-2-berandal-2014' || cand.slug === 'the-big-4-2022') {
      score += 15;
    } else {
      score -= 60;
    }

    if (top.length >= limit && score + 135 <= minTopScore) {
      continue;
    }

    if (hasRealDirector && cand.director && cand.director.toLowerCase().trim() === currentDirector) {
      score += 50;
    }

    if (currentKeywords.length > 0) {
      const slugLow = cand.slug.toLowerCase();
      for (let k = 0; k < currentKeywords.length; k++) {
        if (slugLow.includes(currentKeywords[k])) {
          score += 55;
          break;
        }
      }
    }

    const rating = Number(cand.voteAverage) || 0;
    if (rating >= 8.5) score += 25;
    else if (rating >= 7.5) score += 15;
    else if (rating >= 6.5) score += 8;

    const yearDiff = Math.abs(currentYear - (Number(cand.year) || 2024));
    if (yearDiff <= 3) score += 12;
    else if (yearDiff <= 8) score += 6;

    if (cand.poster && cand.poster.charCodeAt(0) === 104) score += 5;
    if (cand.backdrop && cand.backdrop.charCodeAt(0) === 104) score += 5;

    if (top.length < limit) {
      top.push({ item: cand, score });
      if (top.length === limit) {
        top.sort((a, b) => b.score - a.score);
        minTopScore = top[limit - 1].score;
      }
    } else if (score > minTopScore) {
      top[limit - 1] = { item: cand, score };
      for (let j = limit - 1; j > 0 && top[j].score > top[j - 1].score; j--) {
        const tmp = top[j];
        top[j] = top[j - 1];
        top[j - 1] = tmp;
      }
      minTopScore = top[limit - 1].score;
    }
  }

  top.sort((a, b) => b.score - a.score);
  return top.map((s) => toLeanItem(s.item));
}

export function getHomeCuratedData(): HomeCuratedData {
  if (!cachedHomeData) {
    const fullCatalog = runtimeCatalog;
    let indoCount = 0;
    let count1990s = 0;
    let count2000s = 0;
    let count2010s = 0;
    let count2020s = 0;

    const indonesianItems: CatalogItem[] = [];
    const era1990s: CatalogItem[] = [];
    const era2000s: CatalogItem[] = [];
    const era2010s: CatalogItem[] = [];
    const era2020s: CatalogItem[] = [];
    const seriesItems: CatalogItem[] = [];
    const asianCinema: CatalogItem[] = [];
    const horrorList: CatalogItem[] = [];
    const comedyRomance: CatalogItem[] = [];
    const animationList: CatalogItem[] = [];
    const actionSciFi: CatalogItem[] = [];
    const crimeMystery: CatalogItem[] = [];

    const isMainstreamMovie = (x: CatalogItem) =>
      x.type === 'movie' &&
      !x.genres.some((g) => g === 'Documentary' || g === 'Music') &&
      !x.title.includes('Trilogy:') &&
      !x.title.includes('Live in') &&
      !x.title.includes('Review');

    // Priority global blockbusters to ensure top quality upfront
    const priorityGlobalSlugs = [
      'dune-part-two-2024',
      'oppenheimer-2023',
      'deadpool-and-wolverine-2024',
      'the-batman-2022',
      'spider-man-no-way-home-2021',
      'john-wick-chapter-4-2023',
      'interstellar-2014-tt0816692',
      'the-dark-knight-2008-tt0468569',
      'inception-2010-tt1375666',
      'avatar-the-way-of-water-2022-tt1630029',
      'the-shawshank-redemption-1994-tt0111161',
      'the-godfather-1972-tt0068646',
      'the-lord-of-the-rings-the-return-of-the-king-2003-tt0167260',
      'pulp-fiction-1994-tt0110912',
      'the-matrix-1999-tt0133093',
      'forrest-gump-1994-tt0109830',
      'fight-club-1999-tt0137523',
      'gladiator-2000-tt0172495',
      'the-lord-of-the-rings-the-fellowship-of-the-ring-2001-tt0120737',
      'the-lord-of-the-rings-the-two-towers-2002',
      'spider-man-across-the-spider-verse-2023',
      'attack-on-titan-the-last-attack-2024',
      'demon-slayer-kimetsu-no-yaiba-infinity-castle-2025',
      'the-wild-robot-2024',
      'society-of-the-snow-2024'
    ];

    const prioritySeriesSlugs = [
      'breaking-bad-2008-tt0903747',
      'shogun-2024',
      'cyberpunk-edgerunners-2022',
      'the-wire-2002',
      'succession-2018',
      'chernobyl-2019',
      'peaky-blinders-2013',
      'the-penguin-2024',
      'rome-2005',
      'modern-family-2009'
    ];

    const priorityIndoSlugs = [
      'agak-laen-2024',
      'siksa-kubur-2024',
      'the-raid-redemption-2012',
      'the-raid-2-berandal-2014',
      'pengabdi-setan-2-communion-2022',
      'pengabdi-setan-2017',
      'kkn-di-desa-penari-2022',
      'badarawuhi-di-desa-penari-2024',
      'mencuri-raden-saleh-2022',
      'sewu-dino-2023',
      '13-bom-di-jakarta-2023',
      'the-big-4-2022',
      'laskar-pelangi-2008',
      'budi-pekerti-2023',
      'petualangan-sherina-2-2023',
      'dilan-1990-2018',
      'dilan-1991-2019',
      'cek-toko-sebelah-2016',
      'imperfect-karier-cinta-timbangan-2019',
      'miracle-in-cell-no-7-indonesia-2022',
      'sekawan-limo-2024',
      'waktu-maghrib-2023',
      'pemandi-jenazah-2024',
      'di-ambang-kematian-2023'
    ];

    const priorityGlobalSet = new Set(priorityGlobalSlugs);
    const prioritySeriesSet = new Set(prioritySeriesSlugs);
    const priorityIndoSet = new Set(priorityIndoSlugs);

    const priorityGlobalItems: CatalogItem[] = [];
    const prioritySeriesItems: CatalogItem[] = [];
    const priorityIndoItems: CatalogItem[] = [];

    for (let i = 0; i < fullCatalog.length; i++) {
      const it = fullCatalog[i];
      const isIndo = isIndonesian(it);
      const rating = Number(it.voteAverage) || 0;
      const genres = it.genres || [];

      if (isIndo) {
        indoCount++;
        if (indonesianItems.length < 80) indonesianItems.push(it);
      }
      if (it.type === 'series' && seriesItems.length < 50) {
        seriesItems.push(it);
      }

      if (it.year >= 1990 && it.year <= 1999) {
        count1990s++;
        if (era1990s.length < 30 && isMainstreamMovie(it) && (!isIndo || rating < 9.0)) {
          era1990s.push(it);
        }
      } else if (it.year >= 2000 && it.year <= 2009) {
        count2000s++;
        if (era2000s.length < 30 && isMainstreamMovie(it) && (!isIndo || rating < 9.0)) {
          era2000s.push(it);
        }
      } else if (it.year >= 2010 && it.year <= 2019) {
        count2010s++;
        if (era2010s.length < 30 && isMainstreamMovie(it) && (!isIndo || rating < 9.0)) {
          era2010s.push(it);
        }
      } else if (it.year >= 2020 && it.year <= 2026) {
        count2020s++;
        if (era2020s.length < 30 && isMainstreamMovie(it) && (!isIndo || rating < 9.0)) {
          era2020s.push(it);
        }
      }

      if (
        asianCinema.length < 60 &&
        (it.country === 'Japan' ||
          it.originalLanguage === 'ja' ||
          it.country === 'South Korea' ||
          it.country === 'KR' ||
          it.originalLanguage === 'ko')
      ) {
        asianCinema.push(it);
      }

      let hasHorror = false;
      let hasComedyRom = false;
      let hasAnim = false;
      let hasActionSci = false;
      let hasCrimeMys = false;
      for (let g = 0; g < genres.length; g++) {
        const gn = genres[g];
        if (gn === 'Horror' || gn === 'Kengerian') hasHorror = true;
        else if (gn === 'Comedy' || gn === 'Romance' || gn === 'Komedi' || gn === 'Romantis') hasComedyRom = true;
        else if (gn === 'Animation' || gn === 'Anime') hasAnim = true;
        else if (gn === 'Action' || gn === 'Sci-Fi' || gn === 'Aksi' || gn === 'Petualangan') hasActionSci = true;
        else if (gn === 'Crime' || gn === 'Mystery') hasCrimeMys = true;
      }

      if (horrorList.length < 70 && hasHorror && rating >= 5.5) horrorList.push(it);
      if (comedyRomance.length < 70 && hasComedyRom && !hasHorror && rating >= 6.0) comedyRomance.push(it);
      if (animationList.length < 70 && hasAnim) animationList.push(it);
      if (actionSciFi.length < 80 && it.type === 'movie' && !hasAnim && hasActionSci && rating >= 6.5) actionSciFi.push(it);
      if (crimeMystery.length < 60 && it.type === 'movie' && hasCrimeMys && rating >= 6.5) crimeMystery.push(it);

      if (priorityGlobalSet.has(it.slug)) priorityGlobalItems.push(it);
      if (prioritySeriesSet.has(it.slug)) prioritySeriesItems.push(it);
      if (priorityIndoSet.has(it.slug)) priorityIndoItems.push(it);
    }

    era1990s.sort((a, b) => (Number(b.voteAverage) || 0) - (Number(a.voteAverage) || 0));
    era2000s.sort((a, b) => (Number(b.voteAverage) || 0) - (Number(a.voteAverage) || 0));
    era2010s.sort((a, b) => (Number(b.voteAverage) || 0) - (Number(a.voteAverage) || 0));
    era2020s.sort((a, b) => (Number(b.voteAverage) || 0) - (Number(a.voteAverage) || 0));

    const curatedPool = [
      ...priorityGlobalItems,
      ...prioritySeriesItems,
      ...priorityIndoItems,
      ...asianCinema,
      ...actionSciFi,
      ...horrorList,
      ...comedyRomance,
      ...animationList,
      ...crimeMystery,
      ...era2020s,
      ...era2010s,
      ...era2000s,
      ...era1990s,
      ...indonesianItems,
      ...seriesItems,
      ...fullCatalog.slice(845, 1050)
    ];

    const seen = new Set<string>();
    const homeCatalog: CatalogItem[] = [];
    for (const item of curatedPool) {
      if (!seen.has(item.slug)) {
        seen.add(item.slug);
        homeCatalog.push(toLeanItem(item));
      }
    }

    cachedHomeData = {
      homeCatalog,
      eraStats: {
        total: fullCatalog.length,
        indoCount,
        era1990s: count1990s,
        era2000s: count2000s,
        era2010s: count2010s,
        era2020s: count2020s
      }
    };
  }
  return cachedHomeData;
}

export function getAllCatalog(): CatalogItem[] {
  return runtimeCatalog;
}

export function getLeanCatalog(): CatalogItem[] {
  return runtimeCatalog;
}

export function getCatalogCountries(): string[] {
  if (!cachedCountries) {
    const set = new Set<string>();
    for (let i = 0; i < runtimeCatalog.length; i++) {
      const c = runtimeCatalog[i].country;
      if (c) set.add(c);
    }
    cachedCountries = Array.from(set);
  }
  return cachedCountries;
}

export function getInitialBrowserCatalog(options?: {
  type?: 'all' | 'movie' | 'series';
  filter?: (x: CatalogItem) => boolean;
  sort?: (a: CatalogItem, b: CatalogItem) => number;
}): { items: CatalogItem[]; totalCount: number } {
  // Check static cache if no custom filter or custom sort is provided
  const cacheKey = !options?.filter && !options?.sort ? (options?.type || 'all') : null;
  if (cacheKey && browserCatalogCache.has(cacheKey)) {
    return browserCatalogCache.get(cacheKey)!;
  }

  let pool = getLeanCatalog();
  if (options?.type && options.type !== 'all') {
    pool = pool.filter((x) => x.type === options.type);
  }
  if (options?.filter) {
    pool = pool.filter(options.filter);
  }
  if (options?.sort) {
    pool = [...pool].sort(options.sort);
  }
  const totalCount = pool.length;

  // Provide a balanced mix: top global hits, top recent releases, top acclaimed, and select local hits
  const globalPool = pool.filter((x) => !isIndonesian(x));
  const indoPool = pool.filter((x) => isIndonesian(x));

  const e2020 = globalPool.filter((x) => x.year >= 2020 && x.year <= 2025).slice(0, 20);
  const e2010 = globalPool.filter((x) => x.year >= 2010 && x.year <= 2019).slice(0, 16);
  const e2000 = globalPool.filter((x) => x.year >= 2000 && x.year <= 2009).slice(0, 12);
  const e1990 = globalPool.filter((x) => x.year >= 1990 && x.year <= 1999).slice(0, 12);
  const topIndo = indoPool.slice(0, 12);

  const combined = [
    ...globalPool.slice(0, 30),
    ...topIndo,
    ...e2020,
    ...e2010,
    ...e2000,
    ...e1990
  ];

  const seen = new Set<string>();
  const items: CatalogItem[] = [];
  for (const it of combined) {
    if (!seen.has(it.slug)) {
      seen.add(it.slug);
      items.push(toLeanItem(it));
    }
  }
  const result = { items, totalCount };
  if (cacheKey) {
    browserCatalogCache.set(cacheKey, result);
  }
  return result;
}

export function getItemBySlug(slug: string): CatalogItem | undefined {
  ensureIndexes();
  return slugIndex!.get(slug);
}

export function getItemByImdb(imdb: string): CatalogItem | undefined {
  ensureIndexes();
  return imdbIndex!.get(imdb);
}

export function registerDynamicItem(item: CatalogItem): CatalogItem {
  ensureIndexes();
  const existingItem = slugIndex!.get(item.slug);
  if (existingItem) {
    const existingIdx = runtimeCatalog.indexOf(existingItem);
    if (existingIdx !== -1) runtimeCatalog[existingIdx] = item;
  } else {
    runtimeCatalog.unshift(item);
  }
  slugIndex!.set(item.slug, item);
  if (item.id) slugIndex!.set(item.id, item);
  if (item.imdbId) imdbIndex!.set(item.imdbId, item);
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
        const data = await res.json();
        const meta = data?.meta;
        if (meta && Array.isArray(meta.videos) && meta.videos.length > 0) {
          const bySeason = new Map<number, EpisodeItem[]>();
          for (const v of meta.videos) {
            const sNum = v.season !== undefined && v.season !== null ? Number(v.season) : 1;
            if (sNum <= 0) continue;
            const epNum = v.episode !== undefined && v.episode !== null ? Number(v.episode) : Number(v.number || 1);
            if (epNum <= 0) continue;
            if (!bySeason.has(sNum)) bySeason.set(sNum, []);
            const existingEpisodes = bySeason.get(sNum)!;
            // Prevent duplicate episode entries if upstream provider lists multiple video streams
            if (existingEpisodes.some((e) => e.episodeNumber === epNum)) continue;

            existingEpisodes.push({
              id: v.id || `${slug}-s${sNum}e${epNum}`,
              seasonNumber: sNum,
              episodeNumber: epNum,
              title: v.name || v.title || `Episode ${epNum}`,
              overview: v.overview || v.description || meta.description || `Episode ${epNum} serial ${title}.`,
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

  // Fallback: Default Season 1 with 8 episodes if external metadata is unavailable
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

export async function fetchOrResolveItemBySlug(type: 'movie' | 'series', slug: string): Promise<CatalogItem | null> {
  const local = getItemBySlug(slug);
  if (local) {
    if (type === 'series' && (!local.seasons || local.seasons.length === 0)) {
      local.seasons = await resolveSeriesSeasons(
        local.imdbId,
        local.slug,
        local.title,
        local.backdrop || local.poster,
        local.year
      );
    }
    return local;
  }

  // Check if slug encodes an imdbId like tt1234567 or title-year
  const imdbMatch = slug.match(/(tt\d{6,10})/i);
  const catalogType = type === 'series' ? 'series' : 'movie';

  try {
    let imdbId = imdbMatch ? imdbMatch[1] : '';
    if (!imdbId) {
      const searchQuery = slug.replace(/-\d{4}$/, '').replace(/-/g, ' ').trim();
      const sRes = await fetch(`https://v3-cinemeta.strem.io/catalog/${catalogType}/top/search=${encodeURIComponent(searchQuery)}.json`, {
        next: { revalidate: 3600 }
      });
      if (sRes.ok) {
        const sData = await sRes.json();
        if (sData.metas && sData.metas[0]) {
          imdbId = sData.metas[0].id;
        }
      }
    }

    if (!imdbId) return null;

    const mRes = await fetch(`https://v3-cinemeta.strem.io/meta/${catalogType}/${imdbId}.json`, {
      next: { revalidate: 3600 }
    });
    if (!mRes.ok) return null;
    const mData = await mRes.json();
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
      overview: meta.description || `Streaming full ${meta.name} (${yearNum}) dalam kualitas HD Blu-Ray dengan Subtitle Bahasa Indonesia dan Inggris.`,
      poster: meta.poster || 'https://image.tmdb.org/t/p/w342/rws34k2bqYVo2B5MkhKAbV8925j.jpg',
      backdrop: meta.background || meta.poster || 'https://image.tmdb.org/t/p/original/bknKZO7DWVYKeByuJMnGI46PFZg.jpg',
      logo: meta.logo || null,
      genres: Array.isArray(meta.genres || meta.genre) ? (meta.genres || meta.genre).slice(0, 4) : ['Action', 'Drama'],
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
        hlsUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
        mp4Url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        durationSec: 734
      }
    };

    return registerDynamicItem(newItem);
  } catch (e) {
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
    content: '30 menit pertama akan terasa membosankan, setelahnya? Plot twist-nya bener-bener gila dan seru banget! Kualitas Blu-Ray 1080p di IMovie mantap lancar jaya.',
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
    content: 'Inget nonton film ini di PVJ literally sendiri, sekarang bisa rewatch full movie HD subtitle Indonesia di IMovie tanpa buffering!',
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
    content: 'Subtitle bahasa Indonesianya pas banget timingnya, pilihan server full movie-nya juga lengkap kalau server 1 penuh tinggal pindah server 2.',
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
