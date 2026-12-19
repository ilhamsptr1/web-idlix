import { NextRequest, NextResponse } from 'next/server';
import { CatalogItem, getLeanCatalog, registerDynamicItem, toLeanItem } from '@/lib/store';

function slugify(title: string, year: number, imdbId: string) {
  const base = String(title || 'movie')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base}-${year || 2024}-${imdbId}`;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slugsParam = sp.get('slugs') || '';
  const typeParam = sp.get('type') || 'all';
  const genre = sp.get('genre') || '';
  const year = sp.get('year') || '';
  const era = sp.get('era') || '';
  const country = sp.get('country') || '';
  const network = sp.get('network') || '';
  const search = (sp.get('search') || '').trim().toLowerCase();
  const sort = sp.get('sort') || 'popular';
  const skip = Math.max(0, Number(sp.get('skip') || 0));
  const limit = Math.min(200, Math.max(1, Number(sp.get('limit') || 60)));

  const localCatalog = getLeanCatalog();

  // Fast lookup by explicit comma-separated slugs (for Watchlist / Watch Party)
  if (slugsParam) {
    const slugSet = new Set(
      slugsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    const matched = localCatalog.filter((x) => slugSet.has(x.slug)).map(toLeanItem);
    return NextResponse.json({ items: matched, total: matched.length });
  }

  // Filter local 8,201+ catalog in memory (< 2ms)
  let filtered = localCatalog.filter((it) => {
    if (typeParam !== 'all' && it.type !== typeParam) return false;
    if (era === '1990s' && (it.year < 1990 || it.year > 1999)) return false;
    if (era === '2000s' && (it.year < 2000 || it.year > 2009)) return false;
    if (era === '2010s' && (it.year < 2010 || it.year > 2019)) return false;
    if (era === '2020s' && (it.year < 2020 || it.year > 2025)) return false;
    if (year && year !== 'All' && String(it.year) !== year) return false;
    if (
      genre &&
      genre !== 'All' &&
      !it.genres.some((g) => g.toLowerCase() === genre.toLowerCase())
    ) {
      return false;
    }
    if (country && country !== 'All' && it.country.toLowerCase() !== country.toLowerCase()) {
      return false;
    }
    if (network && network !== 'All' && it.network.toLowerCase() !== network.toLowerCase()) {
      return false;
    }
    if (search) {
      const hay = `${it.title} ${it.director} ${it.year} ${it.genres.join(' ')} ${it.country}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (sort === 'rating') {
    filtered = [...filtered].sort((a, b) => parseFloat(b.voteAverage) - parseFloat(a.voteAverage));
  } else if (sort === 'year') {
    filtered = [...filtered].sort((a, b) => b.year - a.year);
  }

  const total = filtered.length;
  const pagedLocal = filtered.slice(skip, skip + limit).map(toLeanItem);

  if (pagedLocal.length > 0 || !search) {
    return NextResponse.json({ items: pagedLocal, total });
  }

  const catalogType: 'movie' | 'series' = typeParam === 'series' ? 'series' : 'movie';

  let url = `https://v3-cinemeta.strem.io/catalog/${catalogType}/top.json`;
  if (search.trim()) {
    url = `https://v3-cinemeta.strem.io/catalog/${catalogType}/top/search=${encodeURIComponent(search.trim())}.json`;
  } else if (year && /^\d{4}$/.test(year)) {
    url =
      skip > 0
        ? `https://v3-cinemeta.strem.io/catalog/${catalogType}/year/genre=${year}&skip=${skip}.json`
        : `https://v3-cinemeta.strem.io/catalog/${catalogType}/year/genre=${year}.json`;
  } else if (genre && genre !== 'All') {
    url =
      skip > 0
        ? `https://v3-cinemeta.strem.io/catalog/${catalogType}/top/genre=${encodeURIComponent(genre)}&skip=${skip}.json`
        : `https://v3-cinemeta.strem.io/catalog/${catalogType}/top/genre=${encodeURIComponent(genre)}.json`;
  } else if (skip > 0) {
    url = `https://v3-cinemeta.strem.io/catalog/${catalogType}/top/skip=${skip}.json`;
  }

  try {
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) {
      return NextResponse.json({ items: [] });
    }
    const data = await res.json();
    const metas = Array.isArray(data.metas) ? data.metas : [];

    const items: CatalogItem[] = [];
    for (let i = 0; i < metas.length; i++) {
      const meta = metas[i];
      const imdbId = meta.imdb_id || meta.id;
      const tmdbId = Number(meta.moviedb_id) || (catalogType === 'series' ? 5920 : 693134);
      if (!imdbId || !String(imdbId).startsWith('tt')) continue;

      const rawYear = String(meta.year || meta.releaseInfo || '2024').match(/\d{4}/);
      const itemYear = rawYear ? parseInt(rawYear[0], 10) : 2024;
      if (itemYear > 2025) continue;

      const slug = slugify(meta.name || 'Title', itemYear, imdbId);
      const runtimeMatch = String(meta.runtime || '115 min').match(/\d+/);
      const runtime = runtimeMatch ? parseInt(runtimeMatch[0], 10) : catalogType === 'series' ? 45 : 115;
      const genres =
        Array.isArray(meta.genres || meta.genre) && (meta.genres || meta.genre).length > 0
          ? (meta.genres || meta.genre).slice(0, 4)
          : ['Action', 'Drama'];
      const castArr = Array.isArray(meta.cast) ? meta.cast : [];

      const newItem: CatalogItem = {
        id: `${catalogType}-${imdbId}`,
        type: catalogType,
        slug,
        title: meta.name || slug,
        year: itemYear,
        releaseDate: meta.released ? String(meta.released).slice(0, 10) : `${itemYear}-01-01`,
        imdbId,
        tmdbId,
        voteAverage: meta.imdbRating && String(meta.imdbRating).trim() !== '' ? String(meta.imdbRating) : '7.8',
        runtime,
        quality: catalogType === 'series' ? 'S1-S2 HD' : 'BLU-RAY',
        status: catalogType === 'series' ? 'ONGOING' : 'Released',
        country: meta.country ? String(meta.country).split(',')[0].trim() : 'United States',
        originalLanguage: 'en',
        director: Array.isArray(meta.director) && meta.director[0] ? meta.director[0] : 'IMovie Studio',
        tagline: `Nonton ${meta.name} (${itemYear}) Full ${catalogType === 'series' ? 'Series' : 'Movie'} Sub Indo`,
        overview:
          meta.description ||
          `Streaming full ${meta.name} (${itemYear}) kualitas Blu-Ray 1080p dengan Subtitle Bahasa Indonesia dan Inggris di IMovie.`,
        poster: meta.poster || `https://images.metahub.space/poster/medium/${imdbId}/img`,
        backdrop: meta.background || `https://images.metahub.space/background/medium/${imdbId}/img`,
        logo: meta.logo || null,
        genres,
        cast: castArr.slice(0, 10).map((actor: any, idx: number) => ({
          id: `cast-${imdbId}-${idx}`,
          name: typeof actor === 'string' ? actor : actor?.name || 'Cast Member',
          character: 'Main Cast',
          profilePath: null
        })),
        seasons:
          catalogType === 'series'
            ? [
                {
                  seasonNumber: 1,
                  name: 'Season 1',
                  episodeCount: 10,
                  episodes: Array.from({ length: 10 }, (_, epIdx) => ({
                    id: `${slug}-s1e${epIdx + 1}`,
                    seasonNumber: 1,
                    episodeNumber: epIdx + 1,
                    title: `Episode ${epIdx + 1}`,
                    overview: meta.description || `Full Episode ${epIdx + 1}`,
                    stillPath: meta.background || meta.poster || '',
                    runtime: 45,
                    airDate: `${itemYear}-01-01`
                  }))
                }
              ]
            : [],
        trailerUrl:
          meta.trailers && meta.trailers[0] && meta.trailers[0].source
            ? `https://www.youtube.com/embed/${meta.trailers[0].source}?autoplay=1`
            : 'https://www.youtube.com/embed/Way9Dexny3w?autoplay=1',
        commentCount: 18,
        watchlistCount: 140,
        favouriteCount: 65,
        shareCount: 22,
        network: 'Netflix',
        streams: {
          hlsUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
          mp4Url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          durationSec: 734
        }
      };

      registerDynamicItem(newItem);
      items.push(newItem);
    }

    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ items: [] });
  }
}
