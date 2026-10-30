'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { isIndonesian, type CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';

export interface ServerOption {
  id: string;
  name: string;
  badge: string;
  kind: 'embed' | 'native';
  url?: string;
  hlsUrl?: string;
  mp4Url?: string;
}

interface IMoviePlayerProps {
  item: CatalogItem;
  isPlaying: boolean;
  onStartPlay: () => void;
  onClosePlay?: () => void;
  seasonNumber?: number;
  episodeNumber?: number;
  onSelectEpisode?: (season: number, episode: number) => void;
  onStartWatchParty?: () => void;
  onShare?: () => void;
}

function srtToVtt(srtText: string): string {
  const normalized = srtText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return 'WEBVTT\n\n' + normalized;
}

export interface SubCue {
  start: number;
  end: number;
  text: string;
}

function parseVttTextToCues(txt: string): SubCue[] {
  const out: SubCue[] = [];
  const parseTs = (s: string) => {
    const p = s.trim().replace(',', '.').split(':').map(Number);
    if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
    if (p.length === 2) return p[0] * 60 + p[1];
    return p[0] || 0;
  };
  const blocks = txt.replace(/\r/g, '').replace(/^\uFEFF/, '').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => l.includes('-->'));
    if (idx === -1) continue;
    const [a, bRaw] = lines[idx].split('-->');
    const b = (bRaw || '').trim().split(/\s+/)[0];
    const start = parseTs(a);
    const end = parseTs(b);
    const body = lines.slice(idx + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    if (body && isFinite(start) && isFinite(end)) {
      out.push({ start, end, text: body });
    }
  }
  return out;
}

export default function IMoviePlayer({
  item,
  isPlaying,
  onStartPlay,
  onClosePlay,
  seasonNumber = 1,
  episodeNumber = 1,
  onSelectEpisode,
  onStartWatchParty,
  onShare
}: IMoviePlayerProps) {
  const {
    watchlist,
    favourites,
    downloadedSlugs,
    toggleWatchlist,
    toggleFavourite,
    toggleDownload,
    openTrailer,
    saveWatchProgress,
    appSettings,
    showToast,
    saveSeriesEpisode
  } = useApp();

  const isSeries = item.type === 'series';
  const imdbId = item.imdbId || (isSeries ? 'tt1196946' : 'tt15239678');
  const [resolvedTmdbId, setResolvedTmdbId] = useState<number>(item.tmdbId || 0);

  // Pre-warm the video stream manifest & Indonesian subtitle in the background as soon as the movie page opens!
  useEffect(() => {
    if (!imdbId || !imdbId.startsWith('tt')) return;
    const t = isSeries ? 'tv' : 'movie';
    fetch(
      `/api/clean-embed?imdb=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(resolvedTmdbId > 0 ? String(resolvedTmdbId) : '')}&type=${t}&s=${seasonNumber}&e=${episodeNumber}&slug=${encodeURIComponent(item.slug)}&warm=1`
    ).catch(() => {});
    fetch(
      `/api/sub-real?imdb=${encodeURIComponent(imdbId)}&type=${t}&s=${seasonNumber}&e=${episodeNumber}&lang=id`
    ).catch(() => {});
  }, [imdbId, isSeries, seasonNumber, episodeNumber, resolvedTmdbId, item.country, item.originalLanguage, item.slug]);

  // Dynamically verify/resolve exact TMDB ID (moviedb_id) from Cinemeta only if missing
  useEffect(() => {
    setResolvedTmdbId(item.tmdbId || 0);
    if (item.tmdbId && item.tmdbId > 0) return;
    if (!imdbId || !imdbId.startsWith('tt')) return;
    let cancelled = false;
    const typePath = isSeries ? 'series' : 'movie';
    fetch(`https://v3-cinemeta.strem.io/meta/${typePath}/${imdbId}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const realId = Number(data?.meta?.moviedb_id);
        if (!cancelled && realId && realId > 0) {
          setResolvedTmdbId(realId);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [imdbId, isSeries, item.tmdbId]);

  const inWatchlist = watchlist.includes(item.slug);
  const inFavourites = favourites.includes(item.slug);
  const isDownloaded = downloadedSlugs.includes(item.slug);

  const primaryHlsStream = item.streams?.hlsUrl || '';
  const secondaryHlsStream = item.streams?.backupHlsUrl || '';
  const directMp4Stream = item.streams?.mp4Url || '';

  const isIndo = isIndonesian(item);

  const servers: ServerOption[] = useMemo(() => {
    const cleanBase = `/api/clean-embed?imdb=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(
      resolvedTmdbId > 0 ? String(resolvedTmdbId) : ''
    )}&type=${isSeries ? 'tv' : 'movie'}&s=${seasonNumber}&e=${episodeNumber}&slug=${encodeURIComponent(
      item.slug
    )}`;

    const multiEmbedUrl = isSeries
      ? `https://multiembed.mov/?video_id=${resolvedTmdbId > 0 ? resolvedTmdbId : imdbId}&tmdb=${resolvedTmdbId > 0 ? 1 : 0}&s=${seasonNumber}&e=${episodeNumber}`
      : `https://multiembed.mov/?video_id=${resolvedTmdbId > 0 ? resolvedTmdbId : imdbId}&tmdb=${resolvedTmdbId > 0 ? 1 : 0}`;

    const vidsrcUrl = isSeries
      ? `https://vsembed.ru/embed/tv/${imdbId || (resolvedTmdbId > 0 ? resolvedTmdbId : '')}/${seasonNumber}/${episodeNumber}?ds_lang=id`
      : `https://vsembed.ru/embed/movie/${imdbId || (resolvedTmdbId > 0 ? resolvedTmdbId : '')}?ds_lang=id`;

    // Indonesian films: MultiEmbed & Cinema HD have 95%+ coverage for full movie streams.
    // International films: VidSrc (with synced Sub Indo via CC) is top priority.
    const list: ServerOption[] = isIndo
      ? [
          {
            id: 'multiembed',
            name: 'Server 1 · MultiEmbed HD (Film Indo)',
            badge: 'FILM INDO HD',
            kind: 'embed',
            url: multiEmbedUrl
          },
          {
            id: 'nontongo-indo',
            name: 'Server 2 · Cinema HD (Clean)',
            badge: 'CINEMA HD',
            kind: 'embed',
            url: `${cleanBase}&srv=0`
          },
          {
            id: '2embed',
            name: 'Server 3 · 2Embed HD',
            badge: 'FAST STREAM',
            kind: 'embed',
            url: isSeries
              ? `https://www.2embed.cc/embedtv/${imdbId}&s=${seasonNumber}&e=${episodeNumber}`
              : `https://www.2embed.cc/embed/${imdbId}`
          },
          {
            id: 'vidsrc-vip',
            name: 'Server 4 · VidSrc VIP',
            badge: 'VIDSRC',
            kind: 'embed',
            url: vidsrcUrl
          },
          {
            id: 'nontongo-cloud',
            name: 'Server 5 · Cloud Stream',
            badge: 'CLOUD STREAM',
            kind: 'embed',
            url: `${cleanBase}&srv=1`
          },
          {
            id: 'smashystream',
            name: 'Server 6 · SmashyStream',
            badge: 'BACKUP',
            kind: 'embed',
            url: isSeries
              ? `https://smashystream.xyz/playere.php?imdb=${imdbId}&season=${seasonNumber}&episode=${episodeNumber}`
              : `https://smashystream.xyz/playere.php?imdb=${imdbId}`
          },
          {
            id: 'autoembed',
            name: 'Server 7 · AutoEmbed',
            badge: 'AUTOEMBED',
            kind: 'embed',
            url: isSeries
              ? `https://player.autoembed.cc/embed/tv/${imdbId || (resolvedTmdbId > 0 ? resolvedTmdbId : '')}/${seasonNumber}/${episodeNumber}`
              : `https://player.autoembed.cc/embed/movie/${imdbId || (resolvedTmdbId > 0 ? resolvedTmdbId : '')}`
          },
          {
            id: 'vidsrc-sh',
            name: 'Server 8 · VidSrc Backup',
            badge: 'BACKUP VIP',
            kind: 'embed',
            url: isSeries
              ? `https://vidsrc.sh/embed/tv?imdb=${imdbId}&season=${seasonNumber}&episode=${episodeNumber}`
              : `https://vidsrc.sh/embed/movie?imdb=${imdbId}`
          }
        ]
      : [
          {
            id: 'vidsrc-vip',
            name: 'Server 1 · VidSrc (Sub Indo Sinkron)',
            badge: 'SUB INDO SINKRON',
            kind: 'embed',
            url: vidsrcUrl
          },
          {
            id: 'multiembed',
            name: 'Server 2 · MultiEmbed HD (Pilihan CC)',
            badge: 'CC PILIHAN',
            kind: 'embed',
            url: multiEmbedUrl
          },
          {
            id: '2embed',
            name: 'Server 3 · 2Embed HD (Fast Stream)',
            badge: 'SUB INDO HUD',
            kind: 'embed',
            url: isSeries
              ? `https://www.2embed.cc/embedtv/${imdbId}&s=${seasonNumber}&e=${episodeNumber}`
              : `https://www.2embed.cc/embed/${imdbId}`
          },
          {
            id: 'nontongo-indo',
            name: 'Server 4 · Cinema HD (Sub Indo Otomatis)',
            badge: 'SUB INDO OTOMATIS',
            kind: 'embed',
            url: `${cleanBase}&srv=0`
          },
          {
            id: 'nontongo-cloud',
            name: 'Server 5 · Cloud Stream (Sub Indo Otomatis)',
            badge: 'SUB INDO OTOMATIS',
            kind: 'embed',
            url: `${cleanBase}&srv=1`
          },
          {
            id: 'smashystream',
            name: 'Server 6 · SmashyStream (Backup)',
            badge: 'SUB INDO HUD',
            kind: 'embed',
            url: isSeries
              ? `https://smashystream.xyz/playere.php?imdb=${imdbId}&season=${seasonNumber}&episode=${episodeNumber}`
              : `https://smashystream.xyz/playere.php?imdb=${imdbId}`
          },
          {
            id: 'autoembed',
            name: 'Server 7 · AutoEmbed (CC Sub Indo)',
            badge: 'CC SUB INDO',
            kind: 'embed',
            url: isSeries
              ? `https://player.autoembed.cc/embed/tv/${imdbId || (resolvedTmdbId > 0 ? resolvedTmdbId : '')}/${seasonNumber}/${episodeNumber}`
              : `https://player.autoembed.cc/embed/movie/${imdbId || (resolvedTmdbId > 0 ? resolvedTmdbId : '')}`
          },
          {
            id: 'vidsrc-sh',
            name: 'Server 8 · VidSrc Backup (CC Sub Indo)',
            badge: 'CC SUB INDO',
            kind: 'embed',
            url: isSeries
              ? `https://vidsrc.sh/embed/tv?imdb=${imdbId}&season=${seasonNumber}&episode=${episodeNumber}`
              : `https://vidsrc.sh/embed/movie?imdb=${imdbId}`
          }
        ];

    return list;
  }, [isSeries, imdbId, resolvedTmdbId, seasonNumber, episodeNumber, item.slug, isIndo]);

  const [activeServerId, setActiveServerId] = useState<string>(isIndo ? 'multiembed' : 'vidsrc-vip');

  useEffect(() => {
    if (!userPickedServer.current) {
      setActiveServerId(isIndonesian(item) ? 'multiembed' : 'vidsrc-vip');
    }
  }, [item.slug]);
  // Servers whose own player already renders a synced Indonesian subtitle (no external HUD needed).
  const NATIVE_SUB_SERVERS = ['nontongo-indo', 'vidsrc-vip'];
  const [hudOverride, setHudOverride] = useState(false);
  useEffect(() => {
    setHudOverride(false);
  }, [activeServerId, imdbId, seasonNumber, episodeNumber]);
  const hudAllowedOnServer = !NATIVE_SUB_SERVERS.includes(activeServerId) || (activeServerId === 'vidsrc-vip' && hudOverride);
  const userPickedServer = useRef(false);
  const [subtitles, setSubtitles] = useState<Array<{ lang: string; label: string; path: string }>>([
    { lang: 'id', label: 'Bahasa Indonesia (Sub Indo Resmi)', path: `/api/sub-real?imdb=${imdbId}&type=${isSeries ? 'tv' : 'movie'}&s=${seasonNumber}&e=${episodeNumber}&lang=id` },
    { lang: 'en', label: 'English (CC/SDH)', path: `/api/sub-real?imdb=${imdbId}&type=${isSeries ? 'tv' : 'movie'}&s=${seasonNumber}&e=${episodeNumber}&lang=en` }
  ]);
  const [activeSubLang, setActiveSubLang] = useState<string>('id');
  const [subIndoHudEnabled, setSubIndoHudEnabled] = useState<boolean>(true);
  const [introHudNotice, setIntroHudNotice] = useState<boolean>(true);
  const [realCues, setRealCues] = useState<SubCue[]>([]);
  const [subStatus, setSubStatus] = useState<'loading' | 'ready' | 'none'>('loading');
  const [hudElapsed, setHudElapsed] = useState<number>(0);
  const [hudPlaying, setHudPlaying] = useState<boolean>(true);

  // Fetch real VTT subtitles from /api/sub-real for the active language
  useEffect(() => {
    if (activeSubLang === 'off') {
      setRealCues([]);
      setSubStatus('none');
      return;
    }
    setSubStatus('loading');
    const t = isSeries ? 'tv' : 'movie';
    const subUrl = `/api/sub-real?imdb=${encodeURIComponent(imdbId)}&type=${t}&s=${seasonNumber}&e=${episodeNumber}&lang=${activeSubLang}`;
    fetch(subUrl)
      .then((r) => (r.ok ? r.text() : ''))
      .then((txt) => {
        if (!txt) {
          setRealCues([]);
          setSubStatus('none');
          return;
        }
        const parsed = parseVttTextToCues(txt);
        setRealCues(parsed);
        if (parsed.length > 0) {
          setSubStatus('ready');
          setSubIndoHudEnabled(true);
          setIntroHudNotice(true);
        } else {
          setSubStatus('none');
        }
      })
      .catch(() => {
        setRealCues([]);
        setSubStatus('none');
      });
  }, [imdbId, isSeries, seasonNumber, episodeNumber, activeSubLang]);

  // Auto-hide intro HUD notification after 7 seconds
  useEffect(() => {
    if (isPlaying && subStatus === 'ready') {
      setIntroHudNotice(true);
      const timer = setTimeout(() => setIntroHudNotice(false), 7000);
      return () => clearTimeout(timer);
    }
  }, [isPlaying, subStatus, activeServerId]);

  // HUD timer for synchronized subtitle display over embed video frames
  useEffect(() => {
    if (!isPlaying || !subIndoHudEnabled || !hudPlaying || activeSubLang === 'off') return;
    if (!hudAllowedOnServer) return;
    const timer = setInterval(() => {
      setHudElapsed((prev) => prev + 0.25);
    }, 250);
    return () => clearInterval(timer);
  }, [isPlaying, subIndoHudEnabled, hudPlaying, activeSubLang, hudAllowedOnServer]);

  // Reset HUD elapsed timer whenever media or server changes.
  // Third-party embeds cannot report playback time across origins, so the timer
  // stays paused until the viewer presses "Putar" at the moment the film starts.
  useEffect(() => {
    setHudElapsed(0);
    setHudPlaying(false);
    setIntroHudNotice(true);
  }, [imdbId, seasonNumber, episodeNumber, activeServerId]);

  const [activeChapter, setActiveChapter] = useState<number>(1);
  const [smartCcNotice, setSmartCcNotice] = useState<string | null>(null);
  const [quality, setQuality] = useState<number>(1080);
  const [showCcPanel, setShowCcPanel] = useState(false);
  const [showQualityPanel, setShowQualityPanel] = useState(false);
  const [ccColor, setCcColor] = useState('#ffffff');
  const [ccSize, setCcSize] = useState<'18px' | '24px' | '32px' | '40px'>('32px');
  const [ccBgOpacity, setCcBgOpacity] = useState(0);
  const [ccDelay, setCcDelay] = useState(0);

  // Calculate current active subtitle cue
  const activeCue = useMemo(() => {
    if (activeSubLang === 'off' || !realCues.length) return null;
    const effectiveTime = hudElapsed - ccDelay;
    return realCues.find((c) => effectiveTime >= c.start && effectiveTime <= c.end) || null;
  }, [activeSubLang, realCues, hudElapsed, ccDelay]);
  const [customStreamUrl, setCustomStreamUrl] = useState('');
  const [showCustomUrlModal, setShowCustomUrlModal] = useState(false);
  const [expandOverview, setExpandOverview] = useState(false);
  const [playerStatus, setPlayerStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [playerError, setPlayerError] = useState('');
  const [playerAttempt, setPlayerAttempt] = useState(0);
  const [theaterMode, setTheaterMode] = useState(false);
  const [dimmerActive, setDimmerActive] = useState(false);
  const [showEpisodeModal, setShowEpisodeModal] = useState(false);

  const seasonsList = useMemo(() => {
    if (item.seasons && item.seasons.length > 0) return item.seasons;
    if (isSeries) {
      return [
        {
          seasonNumber: 1,
          name: 'Season 1',
          episodeCount: 8,
          episodes: Array.from({ length: 8 }, (_, idx) => ({
            id: `${item.slug}-s1e${idx + 1}`,
            seasonNumber: 1,
            episodeNumber: idx + 1,
            title: `Episode ${idx + 1}`,
            overview: `Episode ${idx + 1} serial TV ${item.title}.`,
            stillPath: item.backdrop || item.poster || '',
            runtime: 45,
            airDate: '2024'
          }))
        }
      ];
    }
    return [];
  }, [item.seasons, isSeries, item.slug, item.title, item.backdrop, item.poster]);

  const activeSeasonData =
    seasonsList.find((s) => s.seasonNumber === seasonNumber) || seasonsList[0];
  const maxEpisodeInSeason = activeSeasonData?.episodes?.length || 8;

  const [modalSeason, setModalSeason] = useState<number>(seasonNumber);

  useEffect(() => {
    setModalSeason(seasonNumber);
  }, [seasonNumber]);

  const modalSeasonData =
    seasonsList.find((s) => s.seasonNumber === modalSeason) || activeSeasonData;

  const { prevEpisodeInfo, nextEpisodeInfo } = useMemo(() => {
    if (!isSeries || !seasonsList.length) {
      return { prevEpisodeInfo: null, nextEpisodeInfo: null };
    }

    const sortedSeasons = [...seasonsList].sort((a, b) => a.seasonNumber - b.seasonNumber);
    const currentSeasonIdx = sortedSeasons.findIndex((s) => s.seasonNumber === seasonNumber);
    const currentSeason = currentSeasonIdx !== -1 ? sortedSeasons[currentSeasonIdx] : sortedSeasons[0];
    const totalEpisodesInCurrentSeason = currentSeason?.episodes?.length || currentSeason?.episodeCount || 8;

    let nextInfo: { season: number; episode: number; label: string; isCrossSeason?: boolean } | null = null;
    let prevInfo: { season: number; episode: number; label: string; isCrossSeason?: boolean } | null = null;

    // Check next episode
    if (episodeNumber < totalEpisodesInCurrentSeason) {
      nextInfo = {
        season: seasonNumber,
        episode: episodeNumber + 1,
        label: `Eps ${episodeNumber + 1}`,
        isCrossSeason: false
      };
    } else if (currentSeasonIdx !== -1 && currentSeasonIdx < sortedSeasons.length - 1) {
      const nextSeason = sortedSeasons[currentSeasonIdx + 1];
      nextInfo = {
        season: nextSeason.seasonNumber,
        episode: 1,
        label: `S${nextSeason.seasonNumber}:E1`,
        isCrossSeason: true
      };
    }

    // Check prev episode
    if (episodeNumber > 1) {
      prevInfo = {
        season: seasonNumber,
        episode: episodeNumber - 1,
        label: `Eps ${episodeNumber - 1}`,
        isCrossSeason: false
      };
    } else if (currentSeasonIdx > 0) {
      const prevSeason = sortedSeasons[currentSeasonIdx - 1];
      const prevMaxEp = prevSeason?.episodes?.length || prevSeason?.episodeCount || 8;
      prevInfo = {
        season: prevSeason.seasonNumber,
        episode: prevMaxEp,
        label: `S${prevSeason.seasonNumber}:E${prevMaxEp}`,
        isCrossSeason: true
      };
    }

    return { prevEpisodeInfo: prevInfo, nextEpisodeInfo: nextInfo };
  }, [isSeries, seasonsList, seasonNumber, episodeNumber]);

  useEffect(() => {
    if (isSeries && item.slug) {
      saveSeriesEpisode(item.slug, seasonNumber, episodeNumber);
    }
  }, [isSeries, item.slug, seasonNumber, episodeNumber, saveSeriesEpisode]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameFullscreen, setFrameFullscreen] = useState(false);

  // Fullscreen on the wrapper (not the iframe) so the subtitle overlay stays visible.
  // iPhone Safari cannot fullscreen a div, so a fixed full-viewport layout is used as fallback.
  const toggleFrameFullscreen = () => {
    const el = frameRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    const doc = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element | null };
    if (frameFullscreen) {
      setFrameFullscreen(false);
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        (doc.exitFullscreen?.() || doc.webkitExitFullscreen?.()) as unknown;
      }
      return;
    }
    setFrameFullscreen(true);
    try {
      const p = el?.requestFullscreen?.() ?? el?.webkitRequestFullscreen?.();
      (p as Promise<void> | undefined)?.catch?.(() => {});
    } catch {}
  };

  useEffect(() => {
    const onChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        setFrameFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const playerStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPlayerStatusTimer = () => {
    if (playerStatusTimerRef.current) {
      clearTimeout(playerStatusTimerRef.current);
      playerStatusTimerRef.current = null;
    }
  };

  const markPlayerLoading = () => {
    clearPlayerStatusTimer();
    setPlayerStatus('loading');
    setPlayerError('');
    playerStatusTimerRef.current = setTimeout(() => {
      setPlayerStatus('error');
      setPlayerError('Server belum merespons setelah beberapa detik.');
      playerStatusTimerRef.current = null;
    }, 12000);
  };

  const markPlayerReady = () => {
    clearPlayerStatusTimer();
    setPlayerStatus('ready');
    setPlayerError('');
  };

  const markPlayerError = (message = 'Server tidak dapat memuat video.') => {
    clearPlayerStatusTimer();
    setPlayerStatus('error');
    setPlayerError(message);
  };

  const retryPlayer = () => {
    setPlayerAttempt((attempt) => attempt + 1);
    markPlayerLoading();
  };

  useEffect(() => {
    if (!isPlaying) {
      clearPlayerStatusTimer();
      return;
    }
    markPlayerLoading();
    return clearPlayerStatusTimer;
  }, [isPlaying, activeServerId, playerAttempt]);

  // Listen for messages from the clean-embed inner player iframe
  // Detect "no sources" situation and auto-advance to next outer server
  const autoSwitchTriedRef = useRef(false);
  useEffect(() => {
    if (!isPlaying) {
      autoSwitchTriedRef.current = false;
      return;
    }
    const handleMessage = (ev: MessageEvent) => {
      const d = ev?.data;
      // Inner iframe signals "no sources" → auto-advance outer server
      if (d && d.type === 'IMOVIE_NO_SOURCE' && !userPickedServer.current && !autoSwitchTriedRef.current) {
        autoSwitchTriedRef.current = true;
        setActiveServerId((cur) => {
          const currentIndex = servers.findIndex((s) => s.id === cur);
          const next = servers[(currentIndex + 1) % servers.length];
          showToast(`⚠️ Server kosong: beralih ke ${next.name}`);
          return next.id;
        });
        markPlayerLoading();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isPlaying, servers, showToast]);

  const updateSubtitleConfig = (
    nextSize: '18px' | '24px' | '32px' | '40px',
    nextColor: string,
    sizeLabel?: string
  ) => {
    setCcSize(nextSize);
    setCcColor(nextColor);
    try {
      localStorage.setItem('imovie_sub_size', nextSize);
      localStorage.setItem('imovie_sub_color', nextColor);
    } catch {}
    try {
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'IMOVIE_SUB_CONFIG',
          size: nextSize,
          color: nextColor,
          bgOpacity: ccBgOpacity,
          previewText: sizeLabel ? `[Preview Subtitle Indonesia] Ukuran: ${sizeLabel}` : undefined
        },
        '*'
      );
    } catch {}
    if (sizeLabel) {
      showToast(`Ukuran Subtitle: ${sizeLabel} (${nextSize})`);
    }
  };

  useEffect(() => {
    const handleSubMessage = (ev: MessageEvent) => {
      const d = ev?.data;
      if (d && d.type === 'IMOVIE_SUB_CHANGED') {
        if (d.size === '18px' || d.size === '24px' || d.size === '32px' || d.size === '40px') {
          setCcSize(d.size);
        }
        if (typeof d.color === 'string') {
          setCcColor(d.color);
        }
      }
    };
    window.addEventListener('message', handleSubMessage);
    return () => window.removeEventListener('message', handleSubMessage);
  }, []);

  const activeServer = servers.find((s) => s.id === activeServerId) || servers[0];

  // While a third-party embed is playing, ask for confirmation before the page is navigated away
  // by the embed (ad redirects), so viewers are not thrown to another website mid-movie.
  useEffect(() => {
    if (!isPlaying) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [isPlaying]);


  // Apply FCC Subtitle Style Profile from appSettings.subtitleStyleProfile
  useEffect(() => {
    if (appSettings.subtitleStyleProfile === 'transparent') {
      setCcBgOpacity(0);
      setCcColor('#ffffff');
    } else if (appSettings.subtitleStyleProfile === 'classic') {
      setCcBgOpacity(0);
      setCcColor('#ffffff');
    } else if (appSettings.subtitleStyleProfile === 'large-text') {
      setCcBgOpacity(0);
      setCcColor('#ffd60a');
      setCcSize('40px');
    } else if (appSettings.subtitleStyleProfile === 'outline') {
      setCcBgOpacity(0);
      setCcColor('#38bdf8');
    } else {
      setCcBgOpacity(0);
      setCcColor('#ffffff');
    }
  }, [appSettings.subtitleStyleProfile]);

  useEffect(() => {
    if (!isPlaying || !activeServer || activeServer.kind !== 'native') return;
    const video = videoRef.current;
    if (!video) return;

    const fallbackChain = [
      customStreamUrl,
      activeServer.hlsUrl,
      activeServer.mp4Url
    ].filter((u): u is string => Boolean(u));

    let currentIdx = 0;
    let hlsInstance: any = null;

    const loadStreamAtIndex = (idx: number) => {
      const targetUrl = fallbackChain[idx] || fallbackChain[0];
      if (!targetUrl) {
        markPlayerError('Belum ada sumber video untuk server ini.');
        return;
      }

      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }

      if (targetUrl.includes('.m3u8')) {
        import('hls.js')
          .then(({ default: Hls }) => {
            if (Hls.isSupported()) {
              hlsInstance = new Hls({
                enableWorker: true,
                lowLatencyMode: false,
                startLevel: -1,
                maxBufferLength: 90,
                maxMaxBufferLength: 180,
                backBufferLength: 60,
                maxBufferHole: 0.5,
                nudgeMaxRetry: 10,
                fragLoadingMaxRetry: 6,
                fragLoadingRetryDelay: 400
              });
              hlsInstance.loadSource(targetUrl);
              hlsInstance.attachMedia(video);
               hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
                 markPlayerReady();
                 video.play().catch(() => {
                   video.muted = true;
                   video.play().catch(() => {});
                });
              });
              hlsInstance.on(Hls.Events.ERROR, (_evt: any, data: any) => {
                if (data?.fatal) {
                  if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                    try {
                      hlsInstance.recoverMediaError();
                      return;
                    } catch {}
                  }
                   if (idx + 1 < fallbackChain.length) {
                     loadStreamAtIndex(idx + 1);
                   } else {
                     markPlayerError('Sumber video gagal dimuat.');
                   }
                 }
               });
             } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
               video.src = targetUrl;
              video.play().catch(() => {
                video.muted = true;
                video.play().catch(() => {});
               });
               video.onloadedmetadata = markPlayerReady;
             }
           })
           .catch(() => {
             if (idx + 1 < fallbackChain.length) {
               loadStreamAtIndex(idx + 1);
             } else {
               markPlayerError('Sumber video gagal dimuat.');
             }
           });
       } else {
         video.src = targetUrl;
         video.onloadedmetadata = markPlayerReady;
         video.onerror = () => {
           if (idx + 1 < fallbackChain.length) {
             loadStreamAtIndex(idx + 1);
           } else {
             markPlayerError('File video tidak dapat diputar.');
           }
         };
        video.play().catch(() => {
          video.muted = true;
          video.play().catch(() => {});
        });
      }
    };

    loadStreamAtIndex(currentIdx);

    return () => {
      if (hlsInstance) hlsInstance.destroy();
    };
  }, [isPlaying, activeServer, customStreamUrl, quality, playerAttempt]);

  // Otomatis aktifkan Subtitle selama 10 detik saat tombol mundur 10 detik ditekan
  const handleSkipBack10s = () => {
    const v = videoRef.current;
    if (v) {
      v.currentTime = Math.max(0, v.currentTime - 10);
    }
    if (appSettings.subtitlesOnSkipBack) {
      setActiveSubLang((curr) => (curr === 'off' ? 'id' : curr));
      setSmartCcNotice('Subtitle Aktif Otomatis (Mundur 10 Detik)');
      setTimeout(() => setSmartCcNotice(null), 4000);
    }
  };

  const handleSkipForward10s = () => {
    const v = videoRef.current;
    if (v) {
      v.currentTime = v.currentTime + 10;
    }
  };

  const handleSubtitleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const vttContent = file.name.toLowerCase().endsWith('.srt') ? srtToVtt(raw) : raw;
      const blob = new Blob([vttContent], { type: 'text/vtt' });
      const blobUrl = URL.createObjectURL(blob);
      const customLang = 'custom-' + Date.now();
      setSubtitles((prev) => [...prev, { lang: customLang, label: `Custom: ${file.name}`, path: blobUrl }]);
      setActiveSubLang(customLang);
      showToast(`Subtitle "${file.name}" loaded!`);
    };
    reader.readAsText(file);
  };

  const castNames = useMemo(() => {
    return (item.cast || [])
      .slice(0, 4)
      .map((c: any) => (typeof c === 'string' ? c : c?.name))
      .filter(Boolean);
  }, [item.cast]);

  const cleanOverview = useMemo(() => {
    return (item.overview || '')
      .replace(/\s*\([^)]*(?:Subtitle|Sub Indo)[^)]*\)/gi, '')
      .replace(/\.{2,}/g, '.')
      .trim();
  }, [item.overview]);

  const handleShare = () => {
    if (onShare) {
      onShare();
      return;
    }
    if (typeof window !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    showToast('Tautan berhasil disalin ke clipboard!');
  };

  /* ========================================================================
     CanonicalBannerView.xaml + CanonicalPanelView.xaml (When !isPlaying)
     ======================================================================== */
  if (!isPlaying) {
    return (
      <section className="atv-hero-stage" aria-label={item.title}>
        <img
          alt={item.title}
          className="atv-hero-backdrop cursor-pointer"
          draggable={false}
          src={item.backdrop || item.poster}
          onClick={onStartPlay}
          title={`Klik untuk memutar ${item.title}`}
        />
        <div className="atv-hero-vignette pointer-events-none" />

        {/* CanonicalPanelView.xaml Unified Hero Lockup */}
        <div className="absolute inset-x-0 bottom-0 z-20 px-6 lg:px-10 pb-6 sm:pb-8 flex flex-col justify-end pointer-events-none">
          <div className="max-w-5xl pointer-events-none">
            {/* Row 0: IMovie Badge */}
            <div className="inline-flex items-center gap-2 mb-1.5 select-none">
              <img src="/imovie-logo.png" alt="IMovie" className="h-4 w-auto" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-white/75">
                {item.type === 'series' ? 'Series Original IMovie' : 'Film Pilihan IMovie'}
              </span>
            </div>

            {/* Row 1: Title Logo or Bold Display Title */}
            {item.logo ? (
              <img
                alt={item.title}
                src={item.logo}
                draggable={false}
                className="max-h-14 sm:max-h-18 w-auto max-w-[340px] object-contain object-left mb-2.5 drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] select-none"
              />
            ) : (
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white uppercase mb-2.5 drop-shadow-xl select-none">
                {item.title}
              </h1>
            )}

            {/* Row 2: Type · Genre · Official Rating Badge */}
            <div className="flex items-center flex-wrap gap-2 text-xs sm:text-sm font-semibold text-white/90 mb-1.5 select-none">
              <span>{item.type === 'series' ? 'Series' : 'Film'}</span>
              {item.genres.slice(0, 3).map((g) => (
                <React.Fragment key={g}>
                  <span className="text-white/50">·</span>
                  <span>{g}</span>
                </React.Fragment>
              ))}
              <img
                src={
                  item.type === 'series'
                    ? '/apple-tv-assets/MetadataBadge_TV-MA.svg'
                    : '/apple-tv-assets/MetadataBadge_PG-13.svg'
                }
                alt="Rating"
                className="atv-svg-badge ml-1"
              />
            </div>

            {/* Row 2.5: Integrated Cast / Pemeran */}
            {castNames.length > 0 && (
              <p className="text-xs text-white/65 mb-2 flex items-center gap-1.5 flex-wrap select-none">
                <span className="text-white/45 font-medium">Pemeran:</span>
                <span className="text-white/90 font-medium">{castNames.join(', ')}</span>
              </p>
            )}

            {/* Row 3: Clean Synopsis with MORE toggle */}
            <div className="mb-2.5">
              <p
                className={`text-xs sm:text-[14px] text-white/80 leading-relaxed select-none ${
                  expandOverview ? '' : 'line-clamp-3'
                }`}
              >
                {cleanOverview}
              </p>
              {cleanOverview.length > 120 && (
                <button
                  type="button"
                  onClick={() => setExpandOverview((v) => !v)}
                  className="mt-1 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white uppercase tracking-wider cursor-pointer pointer-events-auto"
                >
                  {expandOverview ? 'LESS' : 'MORE'}
                </button>
              )}
            </div>

            {/* Row 4: Authentic Metadata Badges */}
            <div className="flex items-center flex-wrap gap-2.5 text-xs text-white/85 font-medium mb-4 select-none">
              <span className="font-semibold text-white">{item.year}</span>
              <span className="text-white/40">·</span>
              <span>
                {item.type === 'series'
                  ? `${item.seasons?.length || 1} Seasons`
                  : `${Math.floor(item.runtime / 60)}h ${item.runtime % 60}m`}
              </span>
              <span className="text-white/40">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <span className="text-[#f5c518]">★</span>
                <span>{item.voteAverage || '7.5'}</span>
                <span className="text-[10px] text-white/60">IMDb</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <img
                  src="/apple-tv-assets/Common_Sense_onDark.svg"
                  alt="Common Sense"
                  className="atv-svg-badge"
                />
                <span>15+</span>
              </span>
              <img src="/apple-tv-assets/MetadataBadge_4k.svg" alt="4K" className="atv-svg-badge" />
              <img src="/apple-tv-assets/MetadataBadge_DolbyVision.svg" alt="Dolby Vision" className="atv-svg-badge" />
              <img src="/apple-tv-assets/MetadataBadge_DolbyAtmos.svg" alt="Dolby Atmos" className="atv-svg-badge" />
              <img src="/apple-tv-assets/MetadataBadge_CC.svg" alt="CC" className="atv-svg-badge" />
            </div>

            {/* Row 5: Unified Single Master Action Bar */}
            <div className="flex items-center flex-wrap gap-2.5 pt-1 pointer-events-auto">
              <button
                type="button"
                onClick={onStartPlay}
                className="atv-btn-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                style={{ height: '42px', padding: '0 22px', fontSize: '13.5px', fontWeight: 700 }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
                <span>
                  {item.type === 'series'
                    ? (seasonNumber > 1 || episodeNumber > 1)
                      ? `Lanjutkan S${seasonNumber}:E${episodeNumber}`
                      : `Putar S${seasonNumber}:E${episodeNumber}`
                    : 'Tonton Film'}
                </span>
                {item.type === 'series' && (seasonNumber > 1 || episodeNumber > 1) && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] bg-black/15 text-black font-bold uppercase tracking-wider">
                    Terakhir Ditonton
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => openTrailer(item.title, item.trailerUrl)}
                className="atv-btn-glass hover:scale-105 active:scale-95 transition-all"
                style={{ height: '38px', padding: '0 16px', fontSize: '12.5px' }}
              >
                <span>🎬 Trailer</span>
              </button>

              <button
                type="button"
                onClick={() => toggleWatchlist(item.slug)}
                className={`atv-liquid-pill ${inWatchlist ? 'atv-liquid-pill--active' : ''}`}
                style={{ height: '38px', padding: '0 14px', fontSize: '12px' }}
              >
                <span>{inWatchlist ? '✓ Di Watchlist' : '+ Watchlist'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleDownload(item.slug)}
                className={`atv-liquid-pill ${isDownloaded ? 'atv-liquid-pill--active' : ''}`}
                style={{ height: '38px', padding: '0 14px', fontSize: '12px' }}
              >
                <span>{isDownloaded ? '↓ Tersimpan' : '↓ Unduh'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFavourite(item.slug)}
                className={`atv-liquid-pill ${inFavourites ? 'atv-liquid-pill--active' : ''}`}
                style={{ height: '38px', padding: '0 14px', fontSize: '12px' }}
              >
                <span>{inFavourites ? '♥ Favorit' : '♡ Favorit'}</span>
              </button>

              {onStartWatchParty && (
                <button
                  type="button"
                  onClick={onStartWatchParty}
                  className="atv-liquid-pill hidden sm:inline-flex"
                  style={{ height: '38px', padding: '0 14px', fontSize: '12px' }}
                >
                  <span>👥 SharePlay</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="atv-liquid-pill hidden sm:inline-flex"
                style={{ height: '38px', padding: '0 14px', fontSize: '12px' }}
              >
                <span>↗ Bagikan</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ========================================================================
     ACTIVE CINEMA PLAYER STAGE (DynamicPlayerTabsContentView.xaml)
     ======================================================================== */
  return (
    <>
      {/* Dimmer Overlay - fixed behind player, above page content. Click to wake. */}
      {dimmerActive && (
        <div
          onClick={() => {
            setDimmerActive(false);
            showToast('💡 Lampu menyala');
          }}
          className="fixed inset-0 cursor-pointer transition-opacity duration-500"
          style={{ background: 'rgba(0,0,0,0.88)', zIndex: 28, backdropFilter: 'blur(4px)' }}
          title="Klik di area redup untuk menyalakan lampu"
        />
      )}
    <div
      id="player-section"
      className="relative w-full bg-black border-b border-white/10 transition-all duration-500"
      style={{
        paddingTop: '20px',
        paddingBottom: '24px',
        position: 'relative',
        zIndex: dimmerActive ? 35 : 20
      }}
    >
      <div className={theaterMode ? 'w-full max-w-[1800px] mx-auto px-2 sm:px-6' : 'max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10'}>
        {/* Player bar: title, clear connection status, server pills, close */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3 py-2 border border-white/10 bg-[#161619]">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/imovie-logo.png" alt="IMovie" className="h-4 w-auto shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                {item.title}
                {isSeries ? ` · S${seasonNumber}:E${episodeNumber}` : ''}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-white/55">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    playerStatus === 'ready'
                      ? 'bg-emerald-400'
                      : playerStatus === 'error'
                        ? 'bg-red-400'
                        : 'bg-amber-300 animate-pulse'
                  }`}
                />
                <span>
                  {playerStatus === 'ready'
                    ? `${activeServer.name} terhubung`
                    : playerStatus === 'error'
                      ? 'Gagal memuat server'
                      : `Menghubungkan ke ${activeServer.name}`}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {/* If Series: Episode & Season Quick Selector Button */}
            {isSeries && (
              <div className="flex items-center gap-1 mr-1">
                {prevEpisodeInfo && (
                  <button
                    type="button"
                    title={`Episode Sebelumnya (${prevEpisodeInfo.label})`}
                    onClick={() => {
                      onSelectEpisode?.(prevEpisodeInfo.season, prevEpisodeInfo.episode);
                      showToast(`Beralih ke S${prevEpisodeInfo.season}:E${prevEpisodeInfo.episode}`);
                    }}
                    className="flex items-center gap-1 px-2.5 h-8 rounded-full text-xs font-semibold bg-white/10 text-white/80 hover:bg-white/20 transition cursor-pointer"
                  >
                    <span>⏮</span>
                    <span className="hidden md:inline">{prevEpisodeInfo.label}</span>
                  </button>
                )}

                <button
                  type="button"
                  title="Pilih Season & Episode"
                  data-testid="choose-episode-btn"
                  onClick={() => setShowEpisodeModal((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-bold transition cursor-pointer ${
                    showEpisodeModal
                      ? 'bg-[#0a84ff] text-white shadow-[0_0_14px_rgba(10,132,255,0.7)]'
                      : 'bg-[#0a84ff]/20 text-[#64b5ff] border border-[#0a84ff]/40 hover:bg-[#0a84ff]/35'
                  }`}
                >
                  <span>📺</span>
                  <span>S{seasonNumber}:E{episodeNumber}</span>
                  <span className="text-[10px] opacity-75 hidden sm:inline">Pilih Episode ▾</span>
                </button>

                {nextEpisodeInfo && (
                  <button
                    type="button"
                    title={`Episode Berikutnya (${nextEpisodeInfo.label}${nextEpisodeInfo.isCrossSeason ? ' · Season Baru' : ''})`}
                    onClick={() => {
                      onSelectEpisode?.(nextEpisodeInfo.season, nextEpisodeInfo.episode);
                      showToast(`Beralih ke S${nextEpisodeInfo.season}:E${nextEpisodeInfo.episode}`);
                    }}
                    className="flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-bold bg-[#0a84ff] text-white hover:bg-[#0071e3] shadow-[0_0_12px_rgba(10,132,255,0.6)] transition cursor-pointer"
                  >
                    <span className="hidden sm:inline">Next:</span>
                    <span>{nextEpisodeInfo.label}</span>
                    <span>⏭</span>
                  </button>
                )}
              </div>
            )}

            {/* Subtitle Selector / Toggle Button */}
            <button
              type="button"
              title="Pengaturan Subtitle Indonesia (CC)"
              data-testid="sub-toggle-btn"
              onClick={() => {
                setShowCcPanel((v) => !v);
                setShowEpisodeModal(false);
              }}
              className={`flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-semibold transition cursor-pointer ${
                showCcPanel
                  ? 'bg-[#0a84ff] text-white shadow-[0_0_12px_rgba(10,132,255,0.7)]'
                  : activeSubLang !== 'off'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
            >
              <span>💬</span>
              <span>
                {activeSubLang === 'id' ? 'Sub Indo: Aktif' : activeSubLang === 'en' ? 'Sub: English' : 'Sub: Mati'}
              </span>
              <span className="text-[10px] opacity-75">▾</span>
            </button>

            {servers.map((srv, i) => {
              const active = srv.id === activeServer?.id;
              return (
                <button
                  key={srv.id}
                  type="button"
                  title={srv.name}
                  data-testid={`server-btn-${srv.id}`}
                  onClick={() => {
                    userPickedServer.current = true;
                    setActiveServerId(srv.id);
                    markPlayerLoading();
                    const toastText =
                      srv.id === 'vidsrc-vip'
                        ? `${srv.name} · Sub Indonesia dipilih otomatis di player`
                        : srv.id === 'nontongo-indo' || srv.id === 'nontongo-cloud'
                        ? `${srv.name} · Sub Indo Otomatis Aktif`
                        : srv.id === 'vidsrc-sh' || srv.id === 'autoembed'
                        ? `${srv.name} · Cek CC Player / Sub Indo HUD`
                        : `${srv.name} · Tekan ▶ Putar Sub Indo`;
                    showToast(toastText);
                  }}
                  className={`px-3 h-8 rounded-full text-xs font-semibold transition-colors ${
                    active ? 'bg-[#0a84ff] text-white' : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
            {/* Dimmer button (Redupkan Lampu) */}
            <button
              type="button"
              title={dimmerActive ? 'Nyalakan Lampu' : 'Redupkan Lampu (Dimmer Mode)'}
              onClick={() => {
                const next = !dimmerActive;
                setDimmerActive(next);
                showToast(next ? '🌑 Lampu diredupkan' : '💡 Lampu menyala');
              }}
              className={`flex items-center gap-1 px-2.5 h-8 rounded-full text-xs font-semibold transition-all ${
                dimmerActive
                  ? 'bg-amber-400 text-black shadow-[0_0_14px_rgba(251,191,36,0.7)]'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
            >
              <span>{dimmerActive ? '💡' : '🌑'}</span>
              <span className="hidden sm:inline">{dimmerActive ? 'Lampu' : 'Redup'}</span>
            </button>
            {/* Theater Mode button */}
            <button
              type="button"
              title={theaterMode ? 'Keluar Theater Mode (Normal)' : 'Theater Mode: layar lebar bioskop'}
              onClick={() => {
                const next = !theaterMode;
                setTheaterMode(next);
                showToast(next ? '🎬 Theater Mode aktif' : '🎬 Theater Mode normal');
              }}
              className={`flex items-center gap-1 px-2.5 h-8 rounded-full text-xs font-semibold transition-all ${
                theaterMode
                  ? 'bg-[#0a84ff] text-white shadow-[0_0_14px_rgba(10,132,255,0.7)]'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="18" rx="2" />
                <path d="M8 21V3M16 21V3" />
              </svg>
              <span className="hidden sm:inline">Theater</span>
            </button>
            {onClosePlay && (
              <button
                type="button"
                onClick={onClosePlay}
                aria-label="Tutup"
                className="ml-1 w-8 h-8 rounded-full bg-white/10 text-white/80 hover:bg-white/20"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Series Season & Episode Selection Drawer */}
        {isSeries && showEpisodeModal && (
          <div
            className="mb-3 rounded-2xl p-4 border border-white/15 shadow-2xl backdrop-blur-2xl transition-all"
            style={{ background: 'rgba(20, 20, 24, 0.95)' }}
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm sm:text-base font-bold text-white">
                  Pilih Season &amp; Episode · {item.title}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#0a84ff]/25 text-[#47a1ff] text-xs font-bold border border-[#0a84ff]/40">
                  Sedang Diputar: S{seasonNumber}:E{episodeNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowEpisodeModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Next Episode Banner Card (Cross-Season or Next in Season) */}
            {nextEpisodeInfo && (
              <div className="mb-3.5 p-3 rounded-xl bg-gradient-to-r from-[#0a84ff]/25 via-[#0a84ff]/15 to-transparent border border-[#0a84ff]/40 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-[#0a84ff] text-white flex items-center justify-center text-sm font-bold shadow shrink-0">
                    ⏭
                  </span>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                      <span>Lanjut ke Season {nextEpisodeInfo.season} Episode {nextEpisodeInfo.episode}</span>
                      {nextEpisodeInfo.isCrossSeason && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-500/30 text-emerald-300 font-bold uppercase tracking-wider">
                          Season Baru
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-white/65">
                      {nextEpisodeInfo.isCrossSeason
                        ? `Season ${seasonNumber} selesai. Lanjut otomatis ke Episode 1 Season ${nextEpisodeInfo.season}.`
                        : `Episode selanjutnya dalam Season ${seasonNumber}.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectEpisode?.(nextEpisodeInfo.season, nextEpisodeInfo.episode);
                    setShowEpisodeModal(false);
                    showToast(`Memutar S${nextEpisodeInfo.season}:E${nextEpisodeInfo.episode}`);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0a84ff] hover:bg-[#0071e3] text-white text-xs font-bold transition shadow shrink-0 cursor-pointer"
                >
                  Putar Selanjutnya
                </button>
              </div>
            )}

            {/* Season Tabs Switcher */}
            {seasonsList.length > 1 && (
              <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-1 scrollbar-hide">
                <span className="text-xs font-semibold text-white/50 shrink-0">Lihat Season:</span>
                {seasonsList.map((s) => {
                  const isViewingSeason = modalSeason === s.seasonNumber;
                  const isCurrentPlayingSeason = seasonNumber === s.seasonNumber;
                  return (
                    <button
                      key={s.seasonNumber}
                      type="button"
                      onClick={() => setModalSeason(s.seasonNumber)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                        isViewingSeason
                          ? 'bg-white text-black shadow-lg scale-105'
                          : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
                      }`}
                    >
                      <span>Season {s.seasonNumber} ({s.episodeCount || s.episodes?.length} Eps)</span>
                      {isCurrentPlayingSeason && (
                        <span className={`w-1.5 h-1.5 rounded-full ${isViewingSeason ? 'bg-[#0a84ff]' : 'bg-emerald-400'}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Episode Grid with One-Click Play */}
            <div>
              <p className="text-xs font-semibold text-white/60 mb-2">
                Daftar Episode Season {modalSeason} (Klik episode untuk langsung memutar):
              </p>
              <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto pr-1">
                {(modalSeasonData?.episodes || []).map((ep, idx) => {
                  const isActive = seasonNumber === modalSeason && episodeNumber === ep.episodeNumber;
                  return (
                    <button
                      key={`modal-ep-${modalSeason}-${ep.episodeNumber}-${idx}`}
                      type="button"
                      onClick={() => {
                        onSelectEpisode?.(modalSeason, ep.episodeNumber);
                        setShowEpisodeModal(false);
                        showToast(`Memutar S${modalSeason}:E${ep.episodeNumber}`);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                        isActive
                          ? 'bg-[#0a84ff] text-white shadow-[0_0_12px_rgba(10,132,255,0.7)] ring-2 ring-white/50'
                          : 'bg-white/8 text-white/80 hover:bg-white/20 hover:text-white border border-white/10'
                      }`}
                    >
                      <span>Eps {ep.episodeNumber}</span>
                      {ep.title && ep.title !== `Episode ${ep.episodeNumber}` && (
                        <span className="opacity-75 max-w-[140px] truncate hidden sm:inline font-normal">
                          · {ep.title}
                        </span>
                      )}
                      {isActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Full Subtitles & Audio (CC) Control Drawer */}
        {showCcPanel && (
          <div
            className="mb-3 rounded-2xl p-4 border border-white/15 shadow-2xl backdrop-blur-2xl transition-all"
            style={{ background: 'rgba(20, 20, 24, 0.95)' }}
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <span>💬</span>
                  <span>Pengaturan Subtitle &amp; Audio (CC) · {item.title}</span>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    subStatus === 'ready'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : subStatus === 'loading'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
                      : 'bg-white/10 text-white/60 border-white/15'
                  }`}
                >
                  {subStatus === 'ready'
                    ? `✓ Subtitle ${activeSubLang === 'id' ? 'Indonesia' : 'English'} Siap (${realCues.length} Teks)`
                    : subStatus === 'loading'
                    ? '⏳ Mengunduh Subtitle...'
                    : 'Belum Ada Subtitle'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCcPanel(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* Col 1: Language Selection */}
              <div className="bg-white/[0.03] p-3 rounded-xl border border-white/8">
                <p className="text-white/60 font-semibold mb-2">Pilihan Bahasa Subtitle:</p>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubLang('id');
                      showToast('Subtitle Bahasa Indonesia Aktif');
                    }}
                    className={`px-3 py-2 rounded-xl text-left font-bold flex items-center justify-between transition cursor-pointer ${
                      activeSubLang === 'id'
                        ? 'bg-[#0a84ff] text-white shadow-md'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>🇮🇩 Bahasa Indonesia (Sub Indo)</span>
                    {activeSubLang === 'id' && <span>✓</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubLang('en');
                      showToast('English Subtitles Active');
                    }}
                    className={`px-3 py-2 rounded-xl text-left font-bold flex items-center justify-between transition cursor-pointer ${
                      activeSubLang === 'en'
                        ? 'bg-[#0a84ff] text-white shadow-md'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>🇬🇧 English (CC/SDH)</span>
                    {activeSubLang === 'en' && <span>✓</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubLang('off');
                      showToast('Subtitle Dimatikan');
                    }}
                    className={`px-3 py-2 rounded-xl text-left font-bold flex items-center justify-between transition cursor-pointer ${
                      activeSubLang === 'off'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/8 text-white/60 hover:bg-white/15'
                    }`}
                  >
                    <span>Matikan Subtitle (Off)</span>
                    {activeSubLang === 'off' && <span>✓</span>}
                  </button>
                </div>
              </div>

              {/* Col 2: Style & HUD */}
              <div className="bg-white/[0.03] p-3 rounded-xl border border-white/8">
                <p className="text-white/60 font-semibold mb-2">Tampilan &amp; Ukuran:</p>
                <div className="mb-2.5">
                  <span className="text-[11px] text-white/50 block mb-1">Ukuran Teks:</span>
                  <div className="flex gap-1.5 flex-wrap">
                    {([['18px', 'Kecil'], ['24px', 'Sedang'], ['32px', 'Besar (Bioskop)'], ['40px', 'Jumbo']] as const).map(([sz, lbl]) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateSubtitleConfig(sz, ccColor, lbl)}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                          ccSize === sz
                            ? 'bg-[#0a84ff] text-white font-bold'
                            : 'bg-white/8 text-white/70 hover:bg-white/15'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-white/50 block mb-1">Warna Subtitle:</span>
                  <div className="flex gap-2 items-center">
                    {[
                      ['#ffffff', 'Putih Jernih'],
                      ['#ffd60a', 'Kuning Bioskop'],
                      ['#38bdf8', 'Biru Cyan'],
                      ['#4ade80', 'Hijau Emerald']
                    ].map(([col, label]) => (
                      <button
                        key={col}
                        type="button"
                        title={label}
                        onClick={() => updateSubtitleConfig(ccSize, col)}
                        style={{ backgroundColor: col }}
                        className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                          ccColor === col ? 'border-[#0a84ff] scale-125 shadow-lg' : 'border-black/50 hover:scale-110'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-3 pt-2 border-t border-white/10">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={subIndoHudEnabled}
                      onChange={(e) => setSubIndoHudEnabled(e.target.checked)}
                      className="rounded accent-[#0a84ff] cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-white/90">
                      Aktifkan Layar Subtitle HUD di Atas Video
                    </span>
                  </label>
                  <p className="text-[10px] text-white/50 mt-0.5 leading-relaxed">
                    Menampilkan teks subtitle definisi tinggi langsung di layar player pemutar film.
                  </p>
                </div>
              </div>

              {/* Col 3: Sync Delay & Tips */}
              <div className="bg-white/[0.03] p-3 rounded-xl border border-white/8 flex flex-col justify-between">
                <div>
                  <p className="text-white/60 font-semibold mb-1">Sinkronisasi Waktu (Delay):</p>
                  <p className="text-[11px] text-white/50 mb-2">
                    Jika subtitle muncul terlalu cepat atau lambat:
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(-30, ccDelay - 1.0);
                        setCcDelay(next);
                        showToast(`Delay: ${next.toFixed(1)}s`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      -1.0s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(-30, ccDelay - 0.5);
                        setCcDelay(next);
                        showToast(`Delay: ${next.toFixed(1)}s`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      -0.5s
                    </button>
                    <span className="px-2 font-mono font-bold text-white text-xs">
                      {ccDelay >= 0 ? '+' : ''}{ccDelay.toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(30, ccDelay + 0.5);
                        setCcDelay(next);
                        showToast(`Delay: ${next.toFixed(1)}s`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      +0.5s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(30, ccDelay + 1.0);
                        setCcDelay(next);
                        showToast(`Delay: ${next.toFixed(1)}s`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                    >
                      +1.0s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCcDelay(0);
                        showToast('Delay di-reset ke 0s');
                      }}
                      className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-white/60 text-[10px] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="mt-3 p-2 rounded-lg bg-[#0a84ff]/10 border border-[#0a84ff]/20 text-[11px] text-white/80 leading-relaxed">
                  💡 <strong>Info Server:</strong> Server 1 (Cinema HD) sudah menyertakan subtitle Indonesia terpasang otomatis. Pada Server 2 (MultiEmbed), Anda juga dapat klik tombol <strong>[CC]</strong> di pojok kanan bawah video player bawaan.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main 16:9 Cinema Video Frame */}
        <div
          ref={frameRef}
          className={
            frameFullscreen
              ? 'fixed inset-0 z-[200] w-screen h-[100dvh] bg-black overflow-hidden'
              : `relative w-full aspect-video mx-auto rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl transition-all duration-500 ${
                  theaterMode ? 'max-h-[84vh]' : 'max-h-[680px]'
                }`
          }
          style={{
            boxShadow: dimmerActive
              ? '0 0 60px rgba(0, 0, 0, 0.95), 0 0 40px rgba(10, 132, 255, 0.25)'
              : undefined
          }}
        >
          {activeServer?.kind === 'embed' && (
            <div className="relative w-full h-full">
              <iframe
                ref={iframeRef}
                key={`${activeServer.id}-${imdbId}-${seasonNumber}-${episodeNumber}-${playerAttempt}`}
                src={activeServer.url}
                title={`Tonton ${item.title}`}
                className="w-full h-full border-0"
                onLoad={markPlayerReady}
                onError={() => markPlayerError('Server embed gagal dimuat.')}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
              />
              {playerStatus !== 'ready' && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 p-4 text-center">
                  <div className="max-w-sm rounded-2xl border border-white/15 bg-[#17181d]/95 px-5 py-4 shadow-2xl">
                    {playerStatus === 'loading' ? (
                      <>
                        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[#47a1ff]" />
                        <p className="text-sm font-semibold text-white">Menyiapkan pemutaran</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/60">
                          Menghubungkan ke {activeServer.name}. Tunggu beberapa detik.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-white">Video belum dapat dimuat</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/60">
                          {playerError || 'Coba ulangi atau pilih server lain.'}
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          <button
                            type="button"
                            onClick={retryPlayer}
                            className="rounded-lg bg-[#0a84ff] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0071e3]"
                          >
                            Coba Lagi
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const currentIndex = servers.findIndex((srv) => srv.id === activeServer.id);
                              const nextServer = servers[(currentIndex + 1) % servers.length];
                              userPickedServer.current = true;
                              setActiveServerId(nextServer.id);
                              retryPlayer();
                            }}
                            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
                          >
                            Coba Server Berikutnya
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
              {activeServer.id === 'vidsrc-vip' && (
                <button
                  type="button"
                  onClick={() => {
                    setHudOverride((v) => !v);
                    showToast(hudOverride ? 'Sub Indo bawaan VidSrc dipakai' : 'Sub Indo IMovie aktif: tekan ▶ Putar saat film mulai');
                  }}
                  title="Jika subtitle Indonesia bawaan player tidak muncul, pakai subtitle IMovie"
                  className="absolute top-2 left-2 z-[45] h-8 px-3 rounded-full text-[11px] font-bold text-white border border-white/25 backdrop-blur-xl cursor-pointer"
                  style={{ background: 'rgba(12, 14, 20, 0.85)' }}
                >
                  {hudOverride ? '↩ Pakai Sub Bawaan' : '💬 Sub Indo tidak muncul?'}
                </button>
              )}
              {hudAllowedOnServer && (
                <button
                  type="button"
                  onClick={toggleFrameFullscreen}
                  aria-label={frameFullscreen ? 'Keluar layar penuh' : 'Layar penuh dengan subtitle'}
                  title={frameFullscreen ? 'Keluar layar penuh' : 'Layar penuh (subtitle tetap tampil)'}
                  className="absolute top-2 right-2 z-[45] h-9 px-3 rounded-full text-xs font-bold text-white border border-white/25 backdrop-blur-xl cursor-pointer"
                  style={{ background: 'rgba(12, 14, 20, 0.85)' }}
                >
                  {frameFullscreen ? '✕ Keluar' : '⛶ Layar Penuh'}
                </button>
              )}
              {subIndoHudEnabled && activeSubLang !== 'off' && hudAllowedOnServer && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: '50px',
                    zIndex: 40,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    padding: '0 20px',
                    pointerEvents: 'none'
                  }}
                >
                  {/* Floating mini HUD timer bar */}
                  <div
                    className="mb-2 px-3 py-1 rounded-full flex items-center gap-1.5 pointer-events-auto border border-white/20 shadow-2xl backdrop-blur-xl"
                    style={{ background: 'rgba(12, 14, 20, 0.92)' }}
                  >
                    <span className="text-[10px] font-bold text-white/90 flex items-center gap-1">
                      <span>🇮🇩</span>
                      <span>Sub Indo:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setHudElapsed((t) => Math.max(0, t - 10))}
                      title="Mundur 10 Detik"
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      ↺ 10s
                    </button>
                    <button
                      type="button"
                      onClick={() => setHudPlaying((p) => !p)}
                      title={hudPlaying ? 'Jeda Timer Subtitle' : 'Lanjutkan Timer Subtitle'}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                        hudPlaying ? 'bg-emerald-500/30 text-emerald-300' : 'bg-amber-500/30 text-amber-300'
                      }`}
                    >
                      {hudPlaying ? '⏸ Jeda' : '▶ Putar'}
                    </button>
                    <span className="text-[11px] font-mono font-bold text-[#38bdf8] px-1">
                      {Math.floor(hudElapsed / 60).toString().padStart(2, '0')}:{(Math.floor(hudElapsed) % 60).toString().padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHudElapsed((t) => t + 10)}
                      title="Maju 10 Detik"
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      10s ↻
                    </button>
                    <div className="h-3 w-[1px] bg-white/20 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(-30, ccDelay - 1);
                        setCcDelay(next);
                        showToast(`Delay: ${next}s`);
                      }}
                      title="Mundurkan Subtitle 1 Detik"
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      -1s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(30, ccDelay + 1);
                        setCcDelay(next);
                        showToast(`Delay: +${next}s`);
                      }}
                      title="Majukan Subtitle 1 Detik"
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      +1s
                    </button>
                    <div className="h-3 w-[1px] bg-white/20 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => setShowCcPanel((v) => !v)}
                      title="Buka Pengaturan Lengkap Subtitle"
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      ⚙
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubIndoHudEnabled(false)}
                      title="Sembunyikan Overlay HUD"
                      className="ml-1 text-white/50 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Active Cue Display or Reassuring Feedback */}
                  {activeCue ? (
                    <div
                      className="px-4 py-1.5 text-center font-bold max-w-4xl transition-all"
                      style={{
                        color: ccColor,
                        fontSize: ccSize,
                        backgroundColor: 'transparent',
                        textShadow:
                          '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 3px 10px rgba(0,0,0,0.98), 0 0 16px rgba(0,0,0,0.85)'
                      }}
                      dangerouslySetInnerHTML={{ __html: activeCue.text.replace(/\n/g, '<br/>') }}
                    />
                  ) : subStatus === 'ready' && introHudNotice ? (
                    <div className="px-3.5 py-1.5 rounded-full bg-black/85 border border-emerald-500/40 text-emerald-300 text-xs font-semibold shadow-lg backdrop-blur-md flex items-center gap-2 pointer-events-auto animate-pulse">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>
                        {hudPlaying
                          ? `Subtitle Indonesia berjalan (${realCues.length} dialog)`
                          : 'Tekan ▶ Putar saat film mulai agar subtitle sinkron'}
                      </span>
                    </div>
                  ) : (item.country === 'Indonesia' || item.originalLanguage === 'id') ? (
                    <div className="px-3.5 py-1.5 rounded-full bg-black/85 border border-amber-500/40 text-amber-300 text-xs font-semibold shadow-lg backdrop-blur-md flex items-center gap-2 pointer-events-auto">
                      <span>🇮🇩</span>
                      <span>Film Produksi Indonesia · Audio Asli Bahasa Indonesia</span>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {activeServer?.kind === 'native' && (
            <div className="relative w-full h-full bg-black flex flex-col justify-between group">
              <video
                ref={videoRef}
                className="w-full h-full object-contain bg-black"
                controls
                autoPlay
                playsInline
                crossOrigin="anonymous"
                poster={item.backdrop || item.poster}
                onCanPlay={markPlayerReady}
                onError={() => markPlayerError('Video native gagal dimuat.')}
                onEnded={() => {
                  if (isSeries && nextEpisodeInfo) {
                    showToast(`Episode selesai. Memutar otomatis S${nextEpisodeInfo.season}:E${nextEpisodeInfo.episode}...`);
                    onSelectEpisode?.(nextEpisodeInfo.season, nextEpisodeInfo.episode);
                  }
                }}
                onVolumeChange={(e) => {
                  const v = e.currentTarget;
                  if (v.muted && appSettings.subtitlesOnMute) {
                    setActiveSubLang((curr) => (curr === 'off' ? 'id' : curr));
                    setSmartCcNotice('Subtitle Aktif Otomatis (Audio Dibisukan)');
                    setTimeout(() => setSmartCcNotice(null), 4000);
                  }
                }}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  if (v.currentTime > 5 && Math.floor(v.currentTime) % 10 === 0) {
                    saveWatchProgress(item.slug, v.currentTime, v.duration || 5760);
                  }
                }}
              >
                {subtitles.map((sub) => (
                  <track
                    key={sub.lang}
                    kind="subtitles"
                    src={sub.path}
                    srcLang={sub.lang}
                    label={sub.label}
                    default={sub.lang === activeSubLang}
                  />
                ))}
              </video>

              {playerStatus !== 'ready' && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 p-4 text-center">
                  <div className="max-w-sm rounded-2xl border border-white/15 bg-[#17181d]/95 px-5 py-4 shadow-2xl">
                    {playerStatus === 'loading' ? (
                      <>
                        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[#47a1ff]" />
                        <p className="text-sm font-semibold text-white">Menyiapkan pemutaran</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/60">
                          Menghubungkan ke {activeServer.name}. Tunggu beberapa detik.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-white">Video belum dapat dimuat</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/60">
                          {playerError || 'Coba ulangi atau pilih server lain.'}
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          <button
                            type="button"
                            onClick={retryPlayer}
                            className="rounded-lg bg-[#0a84ff] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0071e3]"
                          >
                            Coba Lagi
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const currentIndex = servers.findIndex((srv) => srv.id === activeServer.id);
                              const nextServer = servers[(currentIndex + 1) % servers.length];
                              userPickedServer.current = true;
                              setActiveServerId(nextServer.id);
                              retryPlayer();
                            }}
                            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
                          >
                            Coba Server Berikutnya
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Live Sub Indo Cinema HUD Overlay for Native Direct Streams */}
              {subIndoHudEnabled && activeSubLang !== 'off' && activeCue && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: '54px',
                    zIndex: 25,
                    display: 'flex',
                    justifyContent: 'center',
                    padding: '0 16px',
                    pointerEvents: 'none'
                  }}
                >
                  <div
                    className="px-4 py-1.5 text-center font-bold"
                    style={{
                      color: ccColor,
                      fontSize: ccSize,
                      backgroundColor: 'transparent',
                      textShadow:
                        '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 3px 10px rgba(0,0,0,0.98)'
                    }}
                    dangerouslySetInnerHTML={{ __html: activeCue.text.replace(/\n/g, '<br/>') }}
                  />
                </div>
              )}

              <style>{`
                video::cue {
                  color: ${ccColor} !important;
                  font-size: ${ccSize} !important;
                  background-color: transparent !important;
                  text-shadow: -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 2px 8px rgba(0,0,0,0.95) !important;
                  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif !important;
                }
              `}</style>

              {/* Smart CC HUD Notice Banner (subtitlesOnSkipBack & subtitlesOnMute) */}
              {smartCcNotice && (
                <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-black/85 border border-[#0a84ff]/50 text-xs font-semibold text-white shadow-xl flex items-center gap-2">
                  <img src="/apple-tv-assets/MetadataBadge_CC.svg" alt="CC" className="h-3.5 w-auto" />
                  <span>{smartCcNotice}</span>
                </div>
              )}

              {/* Windows IMovie Native Player Top Controls (Skip Back 10s, Skip Forward 10s, PiP, CC) */}
              <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onClick={handleSkipBack10s}
                    title="Skip Back 10s (Auto-Enables Subtitles)"
                    className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
                  >
                    ↺ 10s
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipForward10s}
                    title="Skip Forward 10s"
                    className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
                  >
                    10s ↻
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current as any;
                      if (v && v.requestPictureInPicture) {
                        v.requestPictureInPicture().catch(() => {});
                      } else {
                        showToast('Picture-in-Picture / Keep On Top Active');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
                  >
                    ⧉ PiP
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".srt,.vtt"
                    className="hidden"
                    onChange={handleSubtitleUpload}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
                  >
                    + .SRT / .VTT
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCcPanel((v) => !v);
                      setShowQualityPanel(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
                  >
                    CC ({activeSubLang.toUpperCase()})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQualityPanel((v) => !v);
                      setShowCcPanel(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0a84ff] hover:bg-[#0071e3] text-xs font-bold text-white backdrop-blur-md cursor-pointer"
                  >
                    {quality}p 4K/HD
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomUrlModal((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-xs font-semibold text-white/85 backdrop-blur-md cursor-pointer"
                  >
                    Stream URL
                  </button>
                </div>
              </div>

              {showQualityPanel && (
                <div className="absolute top-14 right-3 z-30 w-48 bg-[#1c1c1e]/95 border border-white/15 rounded-2xl p-3 shadow-2xl backdrop-blur-xl text-xs text-white">
                  <p className="font-bold mb-2 pb-1.5 border-b border-white/10">Video Resolution</p>
                  {[1080, 720, 480, 360].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setQuality(q);
                        setShowQualityPanel(false);
                        showToast(`Resolution set to ${q}p`);
                      }}
                      className={`w-full text-left px-3 py-1.5 rounded-xl mb-1 flex items-center justify-between cursor-pointer ${
                        quality === q ? 'bg-[#0a84ff] font-bold text-white' : 'hover:bg-white/10 text-white/80'
                      }`}
                    >
                      <span>{q}p</span>
                      <span className="text-[10px] opacity-80">{q >= 720 ? 'HD' : 'SD'}</span>
                    </button>
                  ))}
                </div>
              )}

              {showCustomUrlModal && (
                <div className="absolute top-14 right-3 z-30 w-80 bg-[#1c1c1e]/95 border border-white/15 rounded-2xl p-4 shadow-2xl backdrop-blur-xl text-xs text-white">
                  <p className="font-bold mb-2">Custom HLS / MP4 URL:</p>
                  <input
                    type="text"
                    value={customStreamUrl}
                    onChange={(e) => setCustomStreamUrl(e.target.value)}
                    placeholder="https://.../master.m3u8"
                    className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-white mb-2"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCustomUrlModal(false)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Title-Matched Full Movie Verification & Server Status Bar */}
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5 border border-white/12 text-xs"
          style={{
            background: 'rgba(22, 22, 26, 0.88)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)'
          }}
        >
          <div className="flex items-center flex-wrap gap-2">
            <span className="font-bold text-white/95">
              {item.title} ({item.year}) · {item.type === 'series' ? `Episode S${seasonNumber}:E${episodeNumber}` : 'Film'} ({Math.floor((item.runtime || 115) / 60)}h {(item.runtime || 115) % 60}m)
            </span>
            <span className="px-2 py-0.5 rounded bg-white/10 text-white/80 font-mono text-[11px]">
              IMDb: {imdbId} · TMDB: {resolvedTmdbId}
            </span>
            <span className="text-white/60">
              {item.country === 'Indonesia' || item.originalLanguage === 'id'
                ? '🎬 Server 1 (Cinema HD Clean) & Server 2 (MultiEmbed HD) dioptimalkan untuk Film Indonesia. Audio asli Bahasa Indonesia aktif.'
                : '💬 Subtitle Bahasa Indonesia (Sub Indo): Aktif otomatis di Server 1 & Server 2. Klik tombol 💬 Sub Indo di bar atas player untuk mengatur ukuran, warna, atau sinkronisasi delay.'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-white/70">
            <button
              type="button"
              onClick={() => {
                const currentIndex = servers.findIndex((srv) => srv.id === activeServer.id);
                const nextServer = servers[(currentIndex + 1) % servers.length];
                userPickedServer.current = true;
                setActiveServerId(nextServer.id);
                retryPlayer();
                showToast(`Beralih ke ${nextServer.name}`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0a84ff]/20 hover:bg-[#0a84ff]/40 text-[#47a1ff] border border-[#0a84ff]/40 font-semibold text-[11px] transition-all cursor-pointer"
            >
              <span>🔄 Ganti Server</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Aktif: {activeServer.name}
            </span>
          </div>

          {/* Quick Episode Jump Strip for Series */}
          {isSeries && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2.5 mt-2 border-t border-white/10 w-full">
              <span className="text-[11px] font-bold text-white/60">
                Pilih Episode (S{seasonNumber}):
              </span>
              {(activeSeasonData?.episodes || []).slice(0, 24).map((ep, idx) => {
                const isActive = episodeNumber === ep.episodeNumber;
                return (
                  <button
                    key={`strip-ep-${seasonNumber}-${ep.episodeNumber}-${idx}`}
                    type="button"
                    onClick={() => {
                      onSelectEpisode?.(seasonNumber, ep.episodeNumber);
                      showToast(`Memutar S${seasonNumber}:E${ep.episodeNumber}`);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      isActive
                        ? 'bg-[#0a84ff] text-white ring-1 ring-white/50 shadow-md scale-105'
                        : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    Eps {ep.episodeNumber}
                  </button>
                );
              })}
              {nextEpisodeInfo && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectEpisode?.(nextEpisodeInfo.season, nextEpisodeInfo.episode);
                    showToast(`Memutar S${nextEpisodeInfo.season}:E${nextEpisodeInfo.episode}`);
                  }}
                  className="ml-auto px-3.5 py-1.5 rounded-lg bg-[#0a84ff] hover:bg-[#0071e3] text-white text-xs font-bold transition cursor-pointer shadow flex items-center gap-1.5"
                >
                  <span>Episode Selanjutnya ({nextEpisodeInfo.label})</span>
                  <span>⏭</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
