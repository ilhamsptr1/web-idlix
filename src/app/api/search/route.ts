import { NextRequest, NextResponse } from 'next/server';
import { getLeanCatalog, toLeanItem } from '@/lib/store';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  const catalog = getLeanCatalog();

  if (!q) {
    return NextResponse.json({
      results: catalog.slice(0, 12).map(toLeanItem)
    });
  }

  const lower = q.toLowerCase();
  const localMatches: ReturnType<typeof toLeanItem>[] = [];
  for (let i = 0; i < catalog.length && localMatches.length < 16; i++) {
    const item = catalog[i];
    if (
      item.title.toLowerCase().includes(lower) ||
      item.slug.toLowerCase().includes(lower) ||
      item.genres.some((g) => g.toLowerCase().includes(lower))
    ) {
      localMatches.push(toLeanItem(item));
    }
  }

  if (localMatches.length >= 5) {
    return NextResponse.json({
      results: localMatches
    });
  }

  // Otherwise fallback to Cinemeta with a strict 900ms timeout
  let remoteResults: any[] = [];
  if (q.length >= 2) {
    try {
      const [movieRes, seriesRes] = await Promise.all([
        fetch(`https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(q)}.json`, {
          signal: AbortSignal.timeout(900)
        }),
        fetch(`https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(q)}.json`, {
          signal: AbortSignal.timeout(900)
        })
      ]);
      const movieData = movieRes.ok ? await movieRes.json() : { metas: [] };
      const seriesData = seriesRes.ok ? await seriesRes.json() : { metas: [] };

      const combined = [
        ...(movieData.metas || []).slice(0, 8).map((m: any) => ({ ...m, _type: 'movie' })),
        ...(seriesData.metas || []).slice(0, 6).map((s: any) => ({ ...s, _type: 'series' }))
      ];

      remoteResults = combined
        .filter((m: any) => m && m.id && m.name)
        .map((m: any) => {
          const year = parseInt(String(m.releaseInfo || m.year || '2025').slice(0, 4), 10) || 2025;
          const cleanSlug =
            m.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') +
            '-' +
            m.id;
          return {
            id: `dyn-${m.id}`,
            type: m._type as 'movie' | 'series',
            slug: cleanSlug,
            title: m.name,
            year,
            imdbId: m.id,
            tmdbId: Number(m.moviedb_id) || 0,
            voteAverage: String(m.imdbRating || '8.0'),
            quality: m._type === 'series' ? 'TV' : 'BLU-RAY',
            poster: m.poster || 'https://image.tmdb.org/t/p/w342/rws34k2bqYVo2B5MkhKAbV8925j.jpg',
            backdrop: m.background || m.poster || '',
            genres: Array.isArray(m.genres) ? m.genres.slice(0, 3) : ['Drama']
          };
        });
    } catch {}
  }

  const seenSlugs = new Set(localMatches.map((x) => x.slug));
  const seenImdb = new Set(localMatches.map((x) => x.imdbId));
  const merged = [...localMatches];

  for (const r of remoteResults) {
    if (!seenSlugs.has(r.slug) && !seenImdb.has(r.imdbId)) {
      seenSlugs.add(r.slug);
      seenImdb.add(r.imdbId);
      merged.push(r);
    }
  }

  return NextResponse.json({
    results: merged.slice(0, 16)
  });
}
