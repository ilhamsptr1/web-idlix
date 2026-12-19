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

  const imdbId =
    item?.imdbId ||
    id.match(/(tt\d{6,10})/i)?.[1] ||
    (isSeries ? 'tt1196946' : 'tt15239678');
  const tmdbId = item?.tmdbId || (isSeries ? 5920 : 693134);

  const servers = isSeries
    ? [
        {
          id: 'vidlink-pro',
          name: 'Server 1 · VidLink Pro (Full Episode 1080p)',
          badge: '1080p AUTO',
          kind: 'embed',
          url: `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}?autoplay=true&primaryColor=d50032`
        },
        {
          id: 'imovie-native',
          name: 'Server 2 · IMovie Direct HLS (Sub Indo + Custom .SRT)',
          badge: 'INSTANT',
          kind: 'native',
          hlsUrl:
            item?.streams?.hlsUrl ||
            'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
          mp4Url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
        },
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
        {
          id: 'imovie-native',
          name: 'Server 2 · IMovie Direct HLS (Sub Indo + Custom .SRT)',
          badge: 'INSTANT',
          kind: 'native',
          hlsUrl:
            item?.streams?.hlsUrl ||
            'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
          mp4Url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
        },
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
