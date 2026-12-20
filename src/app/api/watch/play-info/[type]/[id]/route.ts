import { NextRequest, NextResponse } from 'next/server';
import { getItemBySlugAsync } from '@/lib/store';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const { type, id } = await context.params;
  const season = Number(req.nextUrl.searchParams.get('s') || 1);
  const episode = Number(req.nextUrl.searchParams.get('e') || 1);

  const item = await getItemBySlugAsync(id);
  const isSeries = type === 'series' || type === 'episode' || item?.type === 'series';

  const rawImdb = item?.imdbId || id.match(/(tt\d{6,10})/i)?.[1] || '';
  const imdbId = /^tt\d{6,10}$/.test(rawImdb) && !/^tt88\d{5}$/.test(rawImdb) ? rawImdb : '';
  const tmdbId = item?.tmdbId || 0;
  if (!imdbId && !tmdbId) {
    return NextResponse.json({ kind: 'unavailable', error: 'Media ID not found' }, { status: 404 });
  }

  const servers = isSeries
    ? [
        {
          id: 'vidlink-pro',
          name: 'Server 1 · VidLink Pro (Full Episode 1080p)',
          badge: '1080p AUTO',
          kind: 'embed',
          url: `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}?autoplay=true&primaryColor=d50032`
        },
        ...(item?.streams?.hlsUrl
          ? [
              {
                id: 'imovie-native',
                name: 'Server 2 · IMovie Direct HLS (Sub Indo + Custom .SRT)',
                badge: 'INSTANT',
                kind: 'native',
                hlsUrl: item.streams.hlsUrl,
                mp4Url: item.streams.mp4Url || ''
              }
            ]
          : []),
        {
          id: 'multiembed',
          name: 'Server 3 · MultiEmbed VIP (Sub Indo/Eng)',
          badge: 'FULL HD',
          kind: 'embed',
          url: `https://multiembed.mov/?video_id=${imdbId}&s=${season}&e=${episode}`
        },
        {
          id: '2embed',
          name: 'Server 4 · 2Embed Global',
          badge: 'BACKUP',
          kind: 'embed',
          url: `https://www.2embed.cc/embedtv/${imdbId}&s=${season}&e=${episode}`
        },
        {
          id: 'autoembed',
          name: 'Server 5 · AutoEmbed Pro',
          badge: 'FAST',
          kind: 'embed',
          url: `https://autoembed.co/tv/imdb/${imdbId}-${season}-${episode}`
        }
      ]
    : [
        {
          id: 'vidlink-pro',
          name: 'Server 1 · VidLink Pro (Full Movie 1080p)',
          badge: '1080p BLU-RAY',
          kind: 'embed',
          url: `https://vidlink.pro/movie/${tmdbId}?autoplay=true&primaryColor=d50032`
        },
        ...(item?.streams?.hlsUrl
          ? [
              {
                id: 'imovie-native',
                name: 'Server 2 · IMovie Direct HLS (Sub Indo + Custom .SRT)',
                badge: 'INSTANT',
                kind: 'native',
                hlsUrl: item.streams.hlsUrl,
                mp4Url: item.streams.mp4Url || ''
              }
            ]
          : []),
        {
          id: 'multiembed',
          name: 'Server 3 · MultiEmbed VIP Full Movie',
          badge: 'FULL HD',
          kind: 'embed',
          url: `https://multiembed.mov/?video_id=${imdbId}`
        },
        {
          id: '2embed',
          name: 'Server 4 · 2Embed Full Movie',
          badge: 'BACKUP',
          kind: 'embed',
          url: `https://www.2embed.cc/embed/${imdbId}`
        },
        {
          id: 'autoembed',
          name: 'Server 5 · AutoEmbed Full Movie',
          badge: 'FAST',
          kind: 'embed',
          url: `https://autoembed.co/movie/imdb/${imdbId}`
        }
      ];

  return NextResponse.json({
    kind: 'ready',
    viewerTier: 'IMOVIE+ VIP',
    maxHeight: 1080,
    imdbId,
    tmdbId,
    servers,
    subtitles: [
      { lang: 'id', label: 'Bahasa Indonesia', path: '/subtitles/id.vtt' },
      { lang: 'en', label: 'English', path: '/subtitles/en.vtt' }
    ]
  });
}
