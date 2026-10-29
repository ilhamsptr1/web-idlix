import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TMDB_KEY = '8265bd1679663a7ea12ac168da84d2e8';

interface CastResult {
  id?: string | number;
  name: string;
  character: string;
  profileUrl: string | null;
}

interface DirectorResult {
  name: string;
  profileUrl: string | null;
}

// In-memory cache to ensure instant responses for repeated requests
const cache = new Map<string, { cast: CastResult[]; director: DirectorResult | null; photosByName: Record<string, string> }>();

async function fetchImdbPhoto(name: string): Promise<string | null> {
  try {
    const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const first = clean[0] || 'a';
    const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/${first}/${clean}.json`, {
      next: { revalidate: 86400 }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const match = data?.d?.find((x: any) => x.id?.startsWith('nm') && x.i?.imageUrl);
    return match?.i?.imageUrl || null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const imdb = searchParams.get('imdb') || '';
  const tmdbParam = searchParams.get('tmdb') || '';
  const typeParam = searchParams.get('type') || 'movie';
  const title = searchParams.get('title') || '';

  const cacheKey = `${imdb}_${tmdbParam}_${typeParam}_${title}`;
  if (cache.has(cacheKey)) {
    return NextResponse.json(cache.get(cacheKey));
  }

  let mediaType: 'movie' | 'tv' = typeParam === 'series' || typeParam === 'tv' ? 'tv' : 'movie';
  let targetTmdbId: string | number | null = tmdbParam && Number(tmdbParam) > 0 ? Number(tmdbParam) : null;

  // 1. Resolve TMDB ID from IMDb ID
  if (!targetTmdbId && imdb && imdb.startsWith('tt')) {
    try {
      const findRes = await fetch(
        `https://api.themoviedb.org/3/find/${encodeURIComponent(imdb)}?api_key=${TMDB_KEY}&external_source=imdb_id`
      );
      if (findRes.ok) {
        const findData = await findRes.json();
        if (findData.movie_results?.length) {
          targetTmdbId = findData.movie_results[0].id;
          mediaType = 'movie';
        } else if (findData.tv_results?.length) {
          targetTmdbId = findData.tv_results[0].id;
          mediaType = 'tv';
        }
      }
    } catch {
      // Continue to search by title
    }
  }

  // 2. Resolve TMDB ID from title search
  if (!targetTmdbId && title) {
    try {
      const cleanTitle = title.replace(/\([^)]*\)/g, '').trim();
      const searchRes = await fetch(
        `https://api.themoviedb.org/3/search/${mediaType}?api_key=${TMDB_KEY}&query=${encodeURIComponent(cleanTitle)}`
      );
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData.results?.length) {
          targetTmdbId = searchData.results[0].id;
        }
      }
    } catch {
      // Continue to fallback
    }
  }

  let cast: CastResult[] = [];
  let director: DirectorResult | null = null;
  const photosByName: Record<string, string> = {};

  if (targetTmdbId) {
    try {
      const creditsRes = await fetch(
        `https://api.themoviedb.org/3/${mediaType}/${targetTmdbId}/credits?api_key=${TMDB_KEY}`
      );
      if (creditsRes.ok) {
        const creditsData = await creditsRes.json();
        
        cast = (creditsData.cast || []).slice(0, 16).map((c: any) => {
          const profile = c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null;
          if (profile && c.name) photosByName[c.name] = profile;
          return {
            id: c.id,
            name: c.name,
            character: c.character || 'Pemeran',
            profileUrl: profile
          };
        });

        const dirObj = (creditsData.crew || []).find((c: any) => c.job === 'Director' || c.job === 'Creator');
        if (dirObj) {
          const dirProfile = dirObj.profile_path ? `https://image.tmdb.org/t/p/w185${dirObj.profile_path}` : null;
          director = {
            name: dirObj.name,
            profileUrl: dirProfile
          };
          if (dirProfile) photosByName[dirObj.name] = dirProfile;
        }
      }
    } catch {
      // Ignore
    }
  }

  // 3. Fallback: For the top cast members that still lack photos, query IMDb's free headshot suggestion API
  const enrichPromises = cast.slice(0, 6).map(async (member) => {
    if (!member.profileUrl) {
      const imdbPhoto = await fetchImdbPhoto(member.name);
      if (imdbPhoto) {
        member.profileUrl = imdbPhoto;
        photosByName[member.name] = imdbPhoto;
      }
    }
  });

  if (director && !director.profileUrl) {
    enrichPromises.push(
      (async () => {
        const dirPhoto = await fetchImdbPhoto(director!.name);
        if (dirPhoto) {
          director!.profileUrl = dirPhoto;
          photosByName[director!.name] = dirPhoto;
        }
      })()
    );
  }

  await Promise.all(enrichPromises);

  const result = { cast, director, photosByName };
  if (cast.length > 0) {
    cache.set(cacheKey, result);
  }

  return NextResponse.json(result);
}
