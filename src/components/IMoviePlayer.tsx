'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';

function isIndonesian(item: CatalogItem): boolean {
  if (!item) return false;
  const c = (item.country || '').toLowerCase();
  const l = (item.originalLanguage || '').toLowerCase();
  return c === 'indonesia' || c === 'id' || c.includes('indonesia') || l === 'id';
}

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
  const rawImdb = (item.imdbId || '').trim();
  const hasRealImdb = /^tt\d{6,10}$/.test(rawImdb) && !/^tt88\d{5}$/.test(rawImdb);
  const imdbId = hasRealImdb ? rawImdb : '';
  const [resolvedTmdbId, setResolvedTmdbId] = useState<number>(item.tmdbId || 0);
  const [externalOrigin, setExternalOrigin] = useState<string>('https://imovie.web.id');
  const tmdbQueryVal = resolvedTmdbId > 0 ? String(resolvedTmdbId) : '';
  const primaryEmbedId = imdbId || tmdbQueryVal;

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin.startsWith('https://')) {
      setExternalOrigin(window.location.origin);
    }
  }, []);

  // Resolve exact numeric TMDB ID from Cinemeta (by IMDb) or TMDB search (by title + year) when missing, never falling back to a hard-coded demo movie.
  useEffect(() => {
    setResolvedTmdbId(item.tmdbId || 0);
    if (item.tmdbId && item.tmdbId > 0) return;
    let cancelled = false;
    const typePath = isSeries ? 'series' : 'movie';
    const resolveId = async () => {
      if (imdbId) {
        try {
          const r = await fetch(`https://v3-cinemeta.strem.io/meta/${typePath}/${imdbId}.json`);
          if (r.ok) {
            const data: any = await r.json();
            const realId = Number(data?.meta?.moviedb_id);
            if (!cancelled && realId > 0) {
              setResolvedTmdbId(realId);
              return;
            }
          }
        } catch {}
      }
      if (item.title) {
        try {
          const tmdbType = isSeries ? 'tv' : 'movie';
          const yrParam = item.year ? `&year=${encodeURIComponent(String(item.year))}` : '';
          const r2 = await fetch(
            `https://api.themoviedb.org/3/search/${tmdbType}?api_key=8265bd1679663a7ea12ac168da84d2e8&query=${encodeURIComponent(item.title)}${yrParam}`
          );
          if (r2.ok) {
            const d2: any = await r2.json();
            const hit = d2?.results?.[0];
            if (!cancelled && hit?.id) {
              setResolvedTmdbId(Number(hit.id));
            }
          }
        } catch {}
      }
    };
    resolveId();
    return () => {
      cancelled = true;
    };
  }, [imdbId, isSeries, item.tmdbId, item.title, item.year]);

  const inWatchlist = watchlist.includes(item.slug);
  const inFavourites = favourites.includes(item.slug);
  const isDownloaded = downloadedSlugs.includes(item.slug);

  const primaryHlsStream = item.streams?.hlsUrl || '';
  const secondaryHlsStream = item.streams?.backupHlsUrl || '';
  const directMp4Stream = item.streams?.mp4Url || '';

  const isIndo = isIndonesian(item);

  const [probeStatus, setProbeStatus] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [probeMap, setProbeMap] = useState<
    Record<
      string,
      {
        status: 'verified' | 'reachable' | 'unavailable' | 'offline';
        latencyMs: number;
        score: number;
        detail: string;
      }
    >
  >({});
  const [rankedServerIds, setRankedServerIds] = useState<string[]>([]);
  const [multiembedIdMode, setMultiembedIdMode] = useState<'imdb' | 'tmdb'>(
    item.tmdbId && item.tmdbId > 0 ? 'tmdb' : 'imdb'
  );
  const [failedServerIds, setFailedServerIds] = useState<string[]>([]);
  const failedServerIdsRef = useRef<Set<string>>(new Set());
  const [confirmedServerId, setConfirmedServerId] = useState<string | null>(null);
  const confirmedServerIdRef = useRef<string | null>(null);
  const [autoModeActive, setAutoModeActive] = useState<boolean>(true);
  const [probeTick, setProbeTick] = useState<number>(0);

  const servers: ServerOption[] = useMemo(() => {
    const mediaType = isSeries ? 'tv' : 'movie';
    const expectedDurSec = Math.max(0, Math.round((item.runtime || 0) * 60));
    const cleanTitle = `${item.title} (${item.year})`;
    const cleanBackdrop = item.backdrop || item.poster || '';
    const cleanBase = `/api/clean-embed?imdb=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(
      tmdbQueryVal
    )}&type=${mediaType}&s=${seasonNumber}&e=${episodeNumber}&dur=${expectedDurSec}&slug=${encodeURIComponent(
      item.slug
    )}&title=${encodeURIComponent(cleanTitle)}&backdrop=${encodeURIComponent(cleanBackdrop)}`;

    const absSubIndoUrl = `${externalOrigin}/api/sub-real?imdb=${encodeURIComponent(
      imdbId
    )}&tmdb=${encodeURIComponent(
      tmdbQueryVal
    )}&type=${mediaType}&s=${seasonNumber}&e=${episodeNumber}&dur=${expectedDurSec}&lang=id`;
    const subEmbedQuery = !isIndo
      ? `&sub_url=${encodeURIComponent(absSubIndoUrl)}&sub_label=${encodeURIComponent('Bahasa Indonesia')}`
      : '';
    const vidlinkSubQuery = !isIndo
      ? `&sub_file=${encodeURIComponent(absSubIndoUrl)}&sub_label=${encodeURIComponent('Bahasa Indonesia')}`
      : '';

    const useImdbForMulti = multiembedIdMode === 'imdb' && Boolean(imdbId);
    const multiVideoId = useImdbForMulti
      ? imdbId
      : resolvedTmdbId > 0
      ? String(resolvedTmdbId)
      : primaryEmbedId;
    const multiTmdbFlag = !useImdbForMulti && resolvedTmdbId > 0 ? 1 : 0;
    const multiEmbedUrl = isSeries
      ? `https://multiembed.mov/?video_id=${encodeURIComponent(multiVideoId)}&tmdb=${multiTmdbFlag}&s=${seasonNumber}&e=${episodeNumber}${subEmbedQuery}`
      : `https://multiembed.mov/?video_id=${encodeURIComponent(multiVideoId)}&tmdb=${multiTmdbFlag}${subEmbedQuery}`;

    const vidsrcUrl = isSeries
      ? `https://vsembed.ru/embed/tv/${encodeURIComponent(primaryEmbedId)}/${seasonNumber}/${episodeNumber}?ds_lang=id${subEmbedQuery}`
      : `https://vsembed.ru/embed/movie/${encodeURIComponent(primaryEmbedId)}?ds_lang=id${subEmbedQuery}`;

    const vidsrcBackupIdQuery = imdbId
      ? `imdb=${encodeURIComponent(imdbId)}`
      : `tmdb=${encodeURIComponent(primaryEmbedId)}`;
    const vidsrcBackupUrl = isSeries
      ? `https://vidsrc.sh/embed/tv?${vidsrcBackupIdQuery}&season=${seasonNumber}&episode=${episodeNumber}&ds_lang=id${subEmbedQuery}`
      : `https://vidsrc.sh/embed/movie?${vidsrcBackupIdQuery}&ds_lang=id${subEmbedQuery}`;

    const twoEmbedId = imdbId || primaryEmbedId;
    const twoEmbedUrl = isSeries
      ? `https://www.2embed.cc/embedtv/${encodeURIComponent(twoEmbedId)}&s=${seasonNumber}&e=${episodeNumber}`
      : `https://www.2embed.cc/embed/${encodeURIComponent(twoEmbedId)}`;

    const smashyUrl = isSeries
      ? `https://smashystream.xyz/playere.php?${imdbId ? `imdb=${encodeURIComponent(imdbId)}` : `tmdb=${encodeURIComponent(primaryEmbedId)}`}&season=${seasonNumber}&episode=${episodeNumber}`
      : `https://smashystream.xyz/playere.php?${imdbId ? `imdb=${encodeURIComponent(imdbId)}` : `tmdb=${encodeURIComponent(primaryEmbedId)}`}`;

    const autoEmbedId = tmdbQueryVal || primaryEmbedId;
    const autoEmbedUrl = isSeries
      ? `https://player.autoembed.me/embed/tv/${encodeURIComponent(autoEmbedId)}/${seasonNumber}/${episodeNumber}`
      : `https://player.autoembed.me/embed/movie/${encodeURIComponent(autoEmbedId)}`;

    const vidlinkUrl = isSeries
      ? `https://vidlink.pro/tv/${encodeURIComponent(tmdbQueryVal || primaryEmbedId)}/${seasonNumber}/${episodeNumber}?autoplay=true&primaryColor=e11d2e${vidlinkSubQuery}`
      : `https://vidlink.pro/movie/${encodeURIComponent(tmdbQueryVal || primaryEmbedId)}?autoplay=true&primaryColor=e11d2e${vidlinkSubQuery}`;

    const list: ServerOption[] = isIndo
      ? [
          ...(tmdbQueryVal
            ? [
                {
                  id: 'vidlink-pro',
                  name: 'Server 1 · VidLink HD (Film Indo Asli)',
                  badge: 'FILM ASLI HD',
                  kind: 'embed' as const,
                  url: vidlinkUrl
                }
              ]
            : []),
          {
            id: 'nontongo-indo',
            name: 'Server 2 · Cinema HD (Clean HLS)',
            badge: 'CINEMA HD',
            kind: 'embed',
            url: `${cleanBase}&srv=0`
          },
          {
            id: 'multiembed',
            name: 'Server 3 · MultiEmbed HD (Film Indo)',
            badge: 'FILM INDO HD',
            kind: 'embed',
            url: multiEmbedUrl
          },
          {
            id: '2embed',
            name: 'Server 4 · 2Embed HD',
            badge: 'FAST STREAM',
            kind: 'embed',
            url: twoEmbedUrl
          },
          {
            id: 'vidsrc-vip',
            name: 'Server 5 · VidSrc VIP',
            badge: 'VIDSRC',
            kind: 'embed',
            url: vidsrcUrl
          },
          {
            id: 'nontongo-cloud',
            name: 'Server 6 · Cloud Stream',
            badge: 'CLOUD STREAM',
            kind: 'embed',
            url: `${cleanBase}&srv=1`
          },
          {
            id: 'autoembed',
            name: 'Server 7 · AutoEmbed HD',
            badge: 'AUTOEMBED',
            kind: 'embed',
            url: autoEmbedUrl
          },
          {
            id: 'vidsrc-sh',
            name: 'Server 8 · VidSrc Backup',
            badge: 'BACKUP VIP',
            kind: 'embed',
            url: vidsrcBackupUrl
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
            name: 'Server 2 · MultiEmbed HD (Sub Indo + CC)',
            badge: 'SUB INDO OTOMATIS',
            kind: 'embed',
            url: multiEmbedUrl
          },
          {
            id: '2embed',
            name: 'Server 3 · 2Embed HD (Fast Stream)',
            badge: 'SUB INDO HUD',
            kind: 'embed',
            url: twoEmbedUrl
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
          ...(tmdbQueryVal
            ? [
                {
                  id: 'vidlink-pro',
                  name: 'Server 6 · VidLink HD (Sub Indo Sinkron)',
                  badge: 'SUB INDO SINKRON',
                  kind: 'embed' as const,
                  url: vidlinkUrl
                }
              ]
            : []),
          {
            id: 'smashystream',
            name: 'Server 7 · SmashyStream (Backup)',
            badge: 'SUB INDO HUD',
            kind: 'embed',
            url: smashyUrl
          },
          {
            id: 'autoembed',
            name: 'Server 8 · AutoEmbed (CC Sub Indo)',
            badge: 'CC SUB INDO',
            kind: 'embed',
            url: autoEmbedUrl
          },
          {
            id: 'vidsrc-sh',
            name: 'Server 9 · VidSrc Backup (Sub Indo Sinkron)',
            badge: 'SUB INDO SINKRON',
            kind: 'embed',
            url: vidsrcBackupUrl
          }
        ];

    return list;
  }, [isSeries, imdbId, tmdbQueryVal, primaryEmbedId, resolvedTmdbId, multiembedIdMode, seasonNumber, episodeNumber, item.slug, item.title, item.year, item.runtime, item.backdrop, item.poster, isIndo, externalOrigin]);

  const defaultIndoServer = item.tmdbId && item.tmdbId > 0 ? 'vidlink-pro' : 'nontongo-indo';
  const [activeServerId, setActiveServerId] = useState<string>(isIndo ? defaultIndoServer : 'vidsrc-vip');
  const [confirmedTitleLabel, setConfirmedTitleLabel] = useState<string>('');
  const activeServerIdRef = useRef<string>(activeServerId);
  useEffect(() => {
    activeServerIdRef.current = activeServerId;
  }, [activeServerId]);
  useEffect(() => {
    confirmedServerIdRef.current = confirmedServerId;
  }, [confirmedServerId]);

  useEffect(() => {
    failedServerIdsRef.current = new Set();
    setFailedServerIds([]);
    setConfirmedServerId(null);
    setConfirmedTitleLabel('');
    confirmedServerIdRef.current = null;
    if (!userPickedServer.current) {
      setActiveServerId(
        isIndonesian(item)
          ? item.tmdbId && item.tmdbId > 0
            ? 'vidlink-pro'
            : 'nontongo-indo'
          : 'vidsrc-vip'
      );
    }
  }, [item.slug, seasonNumber, episodeNumber]);
  // Servers whose own player already renders our injected synced VTT (sub_url / sub_file) or native Indonesian audio.
  const NATIVE_SUB_SERVERS = isIndo
    ? ['vidlink-pro', 'nontongo-indo', 'nontongo-cloud', 'multiembed', '2embed', 'vidsrc-vip', 'autoembed', 'vidsrc-sh']
    : ['nontongo-indo', 'nontongo-cloud', 'vidsrc-vip', 'multiembed', 'vidsrc-sh', 'vidlink-pro'];
  const [hudOverride, setHudOverride] = useState(false);
  const liveClockSyncedRef = useRef(false);
  useEffect(() => {
    setHudOverride(false);
    liveClockSyncedRef.current = false;
  }, [activeServerId, imdbId, tmdbQueryVal, seasonNumber, episodeNumber]);
  const hudAllowedOnServer = !NATIVE_SUB_SERVERS.includes(activeServerId) || hudOverride;
  const userPickedServer = useRef(false);
  const [customSubtitles, setCustomSubtitles] = useState<Array<{ lang: string; label: string; path: string }>>([]);
  const subtitles = useMemo(() => {
    const t = isSeries ? 'tv' : 'movie';
    const dur = Math.max(0, Math.round((item.runtime || 0) * 60));
    const q = `imdb=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(tmdbQueryVal)}&type=${t}&s=${seasonNumber}&e=${episodeNumber}&dur=${dur}`;
    return [
      { lang: 'id', label: 'Bahasa Indonesia (Sub Indo Resmi)', path: `/api/sub-real?${q}&lang=id` },
      { lang: 'en', label: 'English (CC/SDH)', path: `/api/sub-real?${q}&lang=en` },
      ...customSubtitles
    ];
  }, [imdbId, tmdbQueryVal, isSeries, seasonNumber, episodeNumber, item.runtime, customSubtitles]);
  const [activeSubLang, setActiveSubLang] = useState<string>('id');
  const [subIndoHudEnabled, setSubIndoHudEnabled] = useState<boolean>(true);
  const [introHudNotice, setIntroHudNotice] = useState<boolean>(true);
  const [realCues, setRealCues] = useState<SubCue[]>([]);
  const [subStatus, setSubStatus] = useState<'loading' | 'ready' | 'none'>('loading');
  const [subSource, setSubSource] = useState<string>('');
  const [subRetryTick, setSubRetryTick] = useState<number>(0);
  const [hudElapsed, setHudElapsed] = useState<number>(0);
  const [hudPlaying, setHudPlaying] = useState<boolean>(false);

  // Fetch real VTT subtitles from /api/sub-real with automatic retry on transient errors.
  useEffect(() => {
    if (activeSubLang === 'off') {
      setRealCues([]);
      setSubStatus('none');
      setSubSource('');
      return;
    }

    const customTrack = customSubtitles.find((s) => s.lang === activeSubLang);
    if (customTrack) {
      setSubStatus('loading');
      fetch(customTrack.path)
        .then((r) => (r.ok ? r.text() : ''))
        .then((txt) => {
          const parsed = txt ? parseVttTextToCues(txt) : [];
          setRealCues(parsed);
          setSubStatus(parsed.length > 0 ? 'ready' : 'none');
          setSubSource('custom');
        })
        .catch(() => {
          setRealCues([]);
          setSubStatus('none');
        });
      return;
    }

    if (!imdbId && !tmdbQueryVal) {
      setSubStatus('none');
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setSubStatus('loading');
    const t = isSeries ? 'tv' : 'movie';
    const dur = Math.max(0, Math.round((item.runtime || 0) * 60));
    const subUrl = `/api/sub-real?imdb=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(tmdbQueryVal)}&type=${t}&s=${seasonNumber}&e=${episodeNumber}&dur=${dur}&lang=${activeSubLang}`;

    const attemptFetch = async () => {
      const delays = [0, 900, 2200];
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (cancelled) return;
        if (delays[attempt] > 0) {
          await new Promise((res) => setTimeout(res, delays[attempt]));
          if (cancelled) return;
        }
        try {
          const r = await fetch(subUrl, { signal: controller.signal });
          if (!r.ok) {
            if (r.status >= 500 && attempt + 1 < delays.length) continue;
            if (!cancelled) {
              setRealCues([]);
              setSubStatus('none');
              setSubSource('');
            }
            return;
          }
          const srcHeader = r.headers.get('x-sub-source') || 'id';
          const txt = await r.text();
          if (cancelled) return;
          const parsed = txt ? parseVttTextToCues(txt) : [];
          setRealCues(parsed);
          if (parsed.length > 0) {
            setSubStatus('ready');
            setSubSource(srcHeader);
            setSubIndoHudEnabled(true);
            setIntroHudNotice(true);
          } else {
            setSubStatus('none');
            setSubSource('');
          }
          return;
        } catch {
          if (attempt + 1 < delays.length) continue;
          if (!cancelled) {
            setRealCues([]);
            setSubStatus('none');
            setSubSource('');
          }
        }
      }
    };

    attemptFetch();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [imdbId, tmdbQueryVal, isSeries, seasonNumber, episodeNumber, activeSubLang, customSubtitles, subRetryTick]);

  // Auto-hide intro HUD notification after 7 seconds
  useEffect(() => {
    if (isPlaying && subStatus === 'ready') {
      setIntroHudNotice(true);
      const timer = setTimeout(() => setIntroHudNotice(false), 7000);
      return () => clearTimeout(timer);
    }
  }, [isPlaying, subStatus, activeServerId]);

  // Free-run HUD timer only when the active embed does not emit real video currentTime messages.
  useEffect(() => {
    if (!isPlaying || !subIndoHudEnabled || !hudPlaying || activeSubLang === 'off') return;
    if (!hudAllowedOnServer) return;
    const timer = setInterval(() => {
      if (liveClockSyncedRef.current) return;
      setHudElapsed((prev) => prev + 0.25);
    }, 250);
    return () => clearInterval(timer);
  }, [isPlaying, subIndoHudEnabled, hudPlaying, activeSubLang, hudAllowedOnServer]);

  // Reset HUD elapsed timer whenever media or server changes.
  useEffect(() => {
    setHudElapsed(0);
    setHudPlaying(false);
    setIntroHudNotice(true);
  }, [imdbId, tmdbQueryVal, seasonNumber, episodeNumber, activeServerId]);

  const [activeChapter, setActiveChapter] = useState<number>(1);
  const [smartCcNotice, setSmartCcNotice] = useState<string | null>(null);
  const [quality, setQuality] = useState<number>(1080);
  const [showCcPanel, setShowCcPanel] = useState(false);
  const [showQualityPanel, setShowQualityPanel] = useState(false);
  const [ccColor, setCcColor] = useState('#ffffff');
  const [ccSize, setCcSize] = useState<'18px' | '24px' | '32px' | '40px'>('24px');
  const [ccBgOpacity, setCcBgOpacity] = useState(0.75);
  const [ccDelay, setCcDelay] = useState(0);
  const [hudControlsVisible, setHudControlsVisible] = useState(true);
  const hudHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const savedSize = localStorage.getItem('imovie_sub_size_v2');
      const savedColor = localStorage.getItem('imovie_sub_color_v2');
      const savedBg = localStorage.getItem('imovie_sub_bg_v2');
      if (savedSize === '18px' || savedSize === '24px' || savedSize === '32px' || savedSize === '40px') {
        setCcSize(savedSize);
      }
      if (savedColor) setCcColor(savedColor);
      if (savedBg !== null && !Number.isNaN(Number(savedBg))) {
        setCcBgOpacity(Number(savedBg));
      }
    } catch {}
  }, []);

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

  const wakeHudControls = () => {
    setHudControlsVisible(true);
    if (hudHideTimerRef.current) clearTimeout(hudHideTimerRef.current);
    if (hudPlaying || playerStatus === 'ready') {
      hudHideTimerRef.current = setTimeout(() => {
        setHudControlsVisible(false);
      }, 3600);
    }
  };

  useEffect(() => {
    if (!hudPlaying && playerStatus !== 'ready') {
      setHudControlsVisible(true);
      if (hudHideTimerRef.current) clearTimeout(hudHideTimerRef.current);
      return;
    }
    setHudControlsVisible(true);
    hudHideTimerRef.current = setTimeout(() => {
      setHudControlsVisible(false);
    }, 3600);
    return () => {
      if (hudHideTimerRef.current) clearTimeout(hudHideTimerRef.current);
    };
  }, [hudPlaying, playerStatus, activeServerId]);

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

  const markServerFailed = (serverId: string) => {
    if (!failedServerIdsRef.current.has(serverId)) {
      const nextSet = new Set(failedServerIdsRef.current);
      nextSet.add(serverId);
      failedServerIdsRef.current = nextSet;
      setFailedServerIds(Array.from(nextSet));
    }
  };

  const pickBestAvailableServer = (
    excludeSet: Set<string>,
    orderOverride?: string[],
    mapOverride?: typeof probeMap
  ): ServerOption | null => {
    const pMap = mapOverride || probeMap;
    const candidateIds =
      orderOverride && orderOverride.length > 0
        ? orderOverride
        : rankedServerIds.length > 0
        ? rankedServerIds
        : servers.map((s) => s.id);

    for (const id of candidateIds) {
      if (excludeSet.has(id)) continue;
      const st = pMap[id]?.status;
      if (st === 'unavailable' || st === 'offline') continue;
      const found = servers.find((s) => s.id === id);
      if (found) return found;
    }

    for (const id of candidateIds) {
      if (excludeSet.has(id)) continue;
      if (pMap[id]?.status === 'offline') continue;
      const found = servers.find((s) => s.id === id);
      if (found) return found;
    }

    return null;
  };

  const advanceToNextBestServer = (reason: string) => {
    const currentId = activeServerIdRef.current;
    markServerFailed(currentId);
    const nextSrv = pickBestAvailableServer(failedServerIdsRef.current);
    if (nextSrv && nextSrv.id !== currentId) {
      setConfirmedServerId(null);
      confirmedServerIdRef.current = null;
      setActiveServerId(nextSrv.id);
      setPlayerStatus('loading');
      setPlayerError('');
      showToast(`${reason}. Dialihkan otomatis ke ${nextSrv.name}`);
      return true;
    }
    return false;
  };

  // Probe all configured servers in parallel and auto-select the best verified server for this title.
  useEffect(() => {
    if (!imdbId && !tmdbQueryVal) return;
    let cancelled = false;
    const controller = new AbortController();
    setProbeStatus('scanning');

    const mediaType = isSeries ? 'tv' : 'movie';
    const probeUrl = `/api/server-probe?imdb=${encodeURIComponent(
      imdbId
    )}&tmdb=${encodeURIComponent(
      tmdbQueryVal
    )}&type=${mediaType}&s=${seasonNumber}&e=${episodeNumber}&indo=${isIndo ? '1' : '0'}&year=${
      item.year || 0
    }${probeTick > 0 ? '&fresh=1' : ''}`;

    const fetchWithRetry = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) {
          await new Promise((res) => setTimeout(res, 800));
        }
        try {
          const r = await fetch(probeUrl, { signal: controller.signal });
          if (r.ok) return await r.json();
        } catch {}
      }
      return null;
    };

    fetchWithRetry()
      .then((data: any) => {
        if (cancelled || !data || !data.servers) {
          if (!cancelled) setProbeStatus('done');
          return;
        }
        const nextMap = data.servers;
        const nextRanked: string[] = Array.isArray(data.rankedServerIds)
          ? data.rankedServerIds
          : [];
        setProbeMap(nextMap);
        setRankedServerIds(nextRanked);
        if (data.multiembedIdMode === 'imdb' || data.multiembedIdMode === 'tmdb') {
          setMultiembedIdMode(data.multiembedIdMode);
        }
        setProbeStatus('done');

        if (userPickedServer.current) return;

        const curId = activeServerIdRef.current;
        const curConfirmed = confirmedServerIdRef.current === curId;
        if (isPlaying && curConfirmed && !failedServerIdsRef.current.has(curId)) {
          return;
        }

        const bestSrv = pickBestAvailableServer(
          failedServerIdsRef.current,
          nextRanked,
          nextMap
        );
        if (!bestSrv) return;

        const curEntry = nextMap[curId];
        const bestEntry = nextMap[bestSrv.id];
        const curFailedOrDead =
          failedServerIdsRef.current.has(curId) ||
          curEntry?.status === 'unavailable' ||
          curEntry?.status === 'offline';
        const shouldSwitch =
          bestSrv.id !== curId &&
          (isIndo ||
            probeTick > 0 ||
            !isPlaying ||
            curFailedOrDead ||
            (bestEntry?.status === 'verified' && curEntry?.status !== 'verified' && !curConfirmed));

        if (shouldSwitch) {
          setActiveServerId(bestSrv.id);
          if (isPlaying) {
            showToast(`Server terbaik dipilih otomatis: ${bestSrv.name}`);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setProbeStatus('done');
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [imdbId, tmdbQueryVal, isSeries, seasonNumber, episodeNumber, isIndo, item.year, probeTick]);

  const awaitingIndoProbe =
    isIndo &&
    autoModeActive &&
    !userPickedServer.current &&
    probeStatus !== 'done' &&
    Boolean(imdbId || tmdbQueryVal);

  const markPlayerLoading = () => {
    clearPlayerStatusTimer();
    setPlayerStatus('loading');
    setPlayerError('');
    playerStatusTimerRef.current = setTimeout(() => {
      playerStatusTimerRef.current = null;
      if (!userPickedServer.current && advanceToNextBestServer('Server lambat merespons')) {
        return;
      }
      setPlayerStatus('error');
      setPlayerError('Server belum merespons setelah beberapa detik.');
    }, 10000);
  };

  const markPlayerReady = () => {
    clearPlayerStatusTimer();
    setPlayerStatus('ready');
    setPlayerError('');
  };

  const markPlayerError = (message = 'Server tidak dapat memuat video.') => {
    clearPlayerStatusTimer();
    if (!userPickedServer.current && advanceToNextBestServer('Server gagal memuat video')) {
      return;
    }
    setPlayerStatus('error');
    setPlayerError(message);
  };

  const retryPlayer = () => {
    setPlayerAttempt((attempt) => attempt + 1);
    markPlayerLoading();
  };

  useEffect(() => {
    if (!isPlaying || awaitingIndoProbe) {
      clearPlayerStatusTimer();
      return;
    }
    markPlayerLoading();
    return clearPlayerStatusTimer;
  }, [isPlaying, activeServerId, playerAttempt, awaitingIndoProbe]);

  // Watchdog for VidLink on Indonesian titles: if MEDIA_DATA[tmdbId] has not confirmed the real movie stream within 7.5s, auto-advance to the next verified server.
  useEffect(() => {
    if (
      !isPlaying ||
      awaitingIndoProbe ||
      !isIndo ||
      !autoModeActive ||
      userPickedServer.current ||
      activeServerId !== 'vidlink-pro'
    ) {
      return;
    }
    const timer = setTimeout(() => {
      if (
        activeServerIdRef.current === 'vidlink-pro' &&
        confirmedServerIdRef.current !== 'vidlink-pro' &&
        !userPickedServer.current
      ) {
        advanceToNextBestServer('Mencari server berikutnya yang memutar film asli');
      }
    }, 7500);
    return () => clearTimeout(timer);
  }, [isPlaying, awaitingIndoProbe, isIndo, autoModeActive, activeServerId]);

  // Listen for playback sync (PLAYER_EVENT), authentic title confirmation (PLAYER_TITLE / MEDIA_DATA), and missing-media failover signals.
  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const handleMessage = (ev: MessageEvent) => {
      const d = ev?.data;
      if (!d || typeof d !== 'object') return;

      if (d.type === 'MEDIA_DATA' && d.data && typeof d.data === 'object') {
        const entry = tmdbQueryVal ? (d.data as Record<string, any>)[tmdbQueryVal] : null;
        if (entry && (Number(entry.id) === resolvedTmdbId || entry.title)) {
          setConfirmedServerId(activeServerIdRef.current);
          confirmedServerIdRef.current = activeServerIdRef.current;
          if (entry.title) setConfirmedTitleLabel(String(entry.title));
          const watched = entry.progress?.watched;
          if (typeof watched === 'number' && isFinite(watched) && watched >= 0) {
            liveClockSyncedRef.current = true;
            setHudElapsed(watched);
            setHudPlaying(true);
          }
          markPlayerReady();
        }
        return;
      }

      if (d.type === 'PLAYER_TITLE' || d.type === 'TV_INFO') {
        const reportedTitle = String(d.title || d.data || '').trim();
        const yearMatch = /\b(19\d{2}|20\d{2})\b/.exec(reportedTitle);
        if (yearMatch && item.year && item.year > 1920) {
          const reportedYear = Number(yearMatch[1]);
          if (Math.abs(reportedYear - item.year) > 2) {
            if (!userPickedServer.current) {
              advanceToNextBestServer('Judul di server ini tidak sesuai film asli');
            } else {
              markServerFailed(activeServerIdRef.current);
            }
            return;
          }
        }
        setConfirmedServerId(activeServerIdRef.current);
        confirmedServerIdRef.current = activeServerIdRef.current;
        if (reportedTitle) setConfirmedTitleLabel(reportedTitle);
        markPlayerReady();
        return;
      }

      if (d.type === 'PLAYER_EVENT' && d.data) {
        setConfirmedServerId(activeServerIdRef.current);
        confirmedServerIdRef.current = activeServerIdRef.current;
        const evName = String(d.data.event || d.data.player_status || '').toLowerCase();
        const reportedTime =
          typeof d.data.currentTime === 'number' && isFinite(d.data.currentTime)
            ? d.data.currentTime
            : typeof d.data.player_progress === 'number' && isFinite(d.data.player_progress)
            ? d.data.player_progress
            : null;
        if (reportedTime !== null && reportedTime >= 0) {
          liveClockSyncedRef.current = true;
          setHudElapsed(reportedTime);
        }
        if (evName === 'play' || evName === 'playing' || evName === 'timeupdate') {
          setHudPlaying(true);
        } else if (evName === 'pause' || evName === 'paused' || evName === 'ended' || evName === 'waiting') {
          setHudPlaying(false);
        }
        return;
      }

      if (d.type === 'MEDIA_NOT_FOUND' || d.type === 'IMOVIE_NO_SOURCE') {
        if (!userPickedServer.current) {
          const switched = advanceToNextBestServer('Film belum tersedia di server ini');
          if (!switched) {
            setPlayerStatus('error');
            setPlayerError('Judul ini belum tersedia di server aktif. Silakan coba server cadangan lain.');
          }
        } else {
          markServerFailed(activeServerIdRef.current);
          showToast('Judul tidak ditemukan di server ini. Klik Auto untuk mencari server terbaik.');
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isPlaying, servers, rankedServerIds, probeMap, showToast]);

  // Auto-start the HUD subtitle timer when the viewer clicks Play inside a cross-origin embed iframe.
  useEffect(() => {
    if (!isPlaying || !hudAllowedOnServer || subStatus !== 'ready' || hudPlaying || hudElapsed > 0) {
      return;
    }
    let startTimer: ReturnType<typeof setTimeout> | null = null;
    const onWindowBlur = () => {
      if (document.activeElement === iframeRef.current) {
        startTimer = setTimeout(() => {
          setHudPlaying(true);
        }, 1200);
      }
    };
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      if (startTimer) clearTimeout(startTimer);
    };
  }, [isPlaying, hudAllowedOnServer, subStatus, hudPlaying, hudElapsed]);

  const updateSubtitleConfig = (
    nextSize: '18px' | '24px' | '32px' | '40px',
    nextColor: string,
    sizeLabel?: string,
    nextBgOpacity: number = ccBgOpacity
  ) => {
    setCcSize(nextSize);
    setCcColor(nextColor);
    setCcBgOpacity(nextBgOpacity);
    try {
      localStorage.setItem('imovie_sub_size_v2', nextSize);
      localStorage.setItem('imovie_sub_color_v2', nextColor);
      localStorage.setItem('imovie_sub_bg_v2', String(nextBgOpacity));
    } catch {}
    try {
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'IMOVIE_SUB_CONFIG',
          size: nextSize,
          color: nextColor,
          bgOpacity: nextBgOpacity,
          previewText: sizeLabel ? 'Anginnya kencang sekali.' : undefined
        },
        '*'
      );
    } catch {}
    if (sizeLabel) {
      showToast(`Tampilan Subtitle: ${sizeLabel}`);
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
        if (typeof d.bgOpacity === 'number' && isFinite(d.bgOpacity)) {
          setCcBgOpacity(d.bgOpacity);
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


  useEffect(() => {
    let hasSavedBg = false;
    try {
      hasSavedBg = localStorage.getItem('imovie_sub_bg_v2') !== null;
    } catch {}
    if (hasSavedBg) return;

    if (appSettings.subtitleStyleProfile === 'transparent') {
      setCcBgOpacity(0);
      setCcColor('#ffffff');
    } else if (appSettings.subtitleStyleProfile === 'large-text') {
      setCcBgOpacity(0.75);
      setCcColor('#ffd60a');
      setCcSize('32px');
    } else if (appSettings.subtitleStyleProfile === 'outline') {
      setCcBgOpacity(0);
      setCcColor('#38bdf8');
    } else {
      setCcBgOpacity(0.75);
      setCcColor('#ffffff');
      setCcSize('24px');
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
      setCustomSubtitles((prev) => [...prev, { lang: customLang, label: `Custom: ${file.name}`, path: blobUrl }]);
      setActiveSubLang(customLang);
      setHudOverride(true);
      setSubIndoHudEnabled(true);
      showToast(`Subtitle "${file.name}" dimuat!`);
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

  if (!isPlaying) {
    return null;
  }

  /* ========================================================================
     ACTIVE CINEMA PLAYER STAGE (Cinex Obsidian & Crimson Player Shell)
     ======================================================================== */
  return (
    <>
      {dimmerActive && (
        <div
          onClick={() => {
            setDimmerActive(false);
            showToast('Lampu layar kembali normal');
          }}
          className="fixed inset-0 cursor-pointer transition-opacity duration-500"
          style={{ background: 'rgba(0,0,0,0.9)', zIndex: 28, backdropFilter: 'blur(4px)' }}
          title="Klik di area redup untuk menyalakan lampu"
        />
      )}
    <div
      id="player-section"
      className="relative w-full border-b border-white/10 transition-all duration-500"
      style={{
        backgroundColor: '#0a0912',
        paddingTop: onClosePlay ? '78px' : '16px',
        paddingBottom: '24px',
        position: 'relative',
        zIndex: dimmerActive ? 35 : 20
      }}
    >
      <div className={theaterMode ? 'w-full mx-auto px-2 sm:px-6' : 'cx-container'} style={theaterMode ? { maxWidth: '1800px' } : undefined}>
        {/* Player bar: back button, title, connection status, server pills, close */}
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-2.5 border border-white/10"
          style={{ backgroundColor: '#12111c' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {onClosePlay && (
              <button
                type="button"
                onClick={onClosePlay}
                aria-label="Kembali ke detail"
                className="cx-sort-pill"
                style={{ minHeight: '32px', padding: '0 12px', gap: '5px' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
                <span>Detail</span>
              </button>
            )}
            <img src="/imovie-icon.svg" alt="IMovie" width={20} height={20} className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                {item.title}
                {isSeries ? ` · S${seasonNumber}:E${episodeNumber}` : ''}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    playerStatus === 'ready'
                      ? 'bg-emerald-400'
                      : playerStatus === 'error'
                        ? 'bg-red-400'
                        : 'bg-amber-300'
                  }`}
                />
                <span>
                  {awaitingIndoProbe
                    ? `Memindai 8 server untuk film asli ${item.title}...`
                    : probeStatus === 'scanning' && playerStatus === 'loading'
                      ? `Mencari server terbaik (${activeServer.name})...`
                      : playerStatus === 'ready'
                        ? confirmedServerId === activeServer.id ||
                          probeMap[activeServer.id]?.status === 'verified'
                          ? `${activeServer.name} · Film asli terverifikasi siap${confirmedTitleLabel ? ` (${confirmedTitleLabel})` : ''}`
                          : `${activeServer.name} terhubung`
                        : playerStatus === 'error'
                          ? 'Gagal memuat server'
                          : `Menghubungkan ke ${activeServer.name}`}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center flex-wrap gap-1.5 shrink-0">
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
                    className="cx-sort-pill"
                    style={{ minHeight: '32px', padding: '0 10px', gap: '4px' }}
                  >
                    <span aria-hidden="true">&lsaquo;</span>
                    <span className="hidden md:inline">{prevEpisodeInfo.label}</span>
                  </button>
                )}

                <button
                  type="button"
                  title="Pilih Season & Episode"
                  data-testid="choose-episode-btn"
                  onClick={() => setShowEpisodeModal((v) => !v)}
                  className={`cx-sort-pill ${showEpisodeModal ? 'cx-sort-pill--active' : ''}`}
                  style={{ minHeight: '32px', padding: '0 12px', gap: '6px' }}
                >
                  <span>S{seasonNumber}:E{episodeNumber}</span>
                  <span className="text-[10px] opacity-80 hidden sm:inline">Episodes</span>
                </button>

                {nextEpisodeInfo && (
                  <button
                    type="button"
                    title={`Episode Berikutnya (${nextEpisodeInfo.label}${nextEpisodeInfo.isCrossSeason ? ' · Season Baru' : ''})`}
                    onClick={() => {
                      onSelectEpisode?.(nextEpisodeInfo.season, nextEpisodeInfo.episode);
                      showToast(`Beralih ke S${nextEpisodeInfo.season}:E${nextEpisodeInfo.episode}`);
                    }}
                    className="cx-sort-pill cx-sort-pill--active"
                    style={{ minHeight: '32px', padding: '0 12px', gap: '4px' }}
                  >
                    <span className="hidden sm:inline">Next:</span>
                    <span>{nextEpisodeInfo.label}</span>
                    <span aria-hidden="true">&rsaquo;</span>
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
              className={`cx-sort-pill ${showCcPanel ? 'cx-sort-pill--active' : ''}`}
              style={{
                minHeight: '32px',
                padding: '0 12px',
                gap: '6px',
                borderColor: !showCcPanel && activeSubLang !== 'off' ? 'rgba(52, 211, 153, 0.45)' : undefined,
                color: !showCcPanel && activeSubLang !== 'off' ? '#6ee7b7' : undefined
              }}
            >
              <span>CC</span>
              <span>
                {activeSubLang === 'id' ? 'Sub Indo' : activeSubLang === 'en' ? 'English' : 'Off'}
              </span>
            </button>

            {/* Auto Best Server Selector Button */}
            <button
              type="button"
              title="Pindai dan pilih otomatis server terbaik yang menyediakan film ini"
              aria-label="Pilih otomatis server terbaik"
              data-testid="auto-best-server-btn"
              onClick={() => {
                userPickedServer.current = false;
                setAutoModeActive(true);
                failedServerIdsRef.current = new Set();
                setFailedServerIds([]);
                const immediateBest = pickBestAvailableServer(new Set());
                if (immediateBest && immediateBest.id !== activeServer?.id) {
                  setConfirmedServerId(null);
                  confirmedServerIdRef.current = null;
                  setActiveServerId(immediateBest.id);
                  markPlayerLoading();
                  showToast(`Server terbaik aktif: ${immediateBest.name}`);
                } else {
                  showToast('Memindai server terbaik yang menyediakan film ini...');
                }
                setProbeTick((n) => n + 1);
              }}
              className={`cx-sort-pill ${autoModeActive ? 'cx-sort-pill--active' : ''}`}
              style={{ minHeight: '32px', padding: '0 11px', gap: '5px' }}
            >
              <span>{probeStatus === 'scanning' ? 'Mencari...' : 'Auto Terbaik'}</span>
            </button>

            {servers.map((srv, i) => {
              const active = srv.id === activeServer?.id;
              const pInfo = probeMap[srv.id];
              const isFailed =
                failedServerIds.includes(srv.id) ||
                pInfo?.status === 'unavailable' ||
                pInfo?.status === 'offline';
              const isVerified =
                !isFailed &&
                (confirmedServerId === srv.id || pInfo?.status === 'verified');
              const statusHint = isFailed
                ? pInfo?.detail || 'Tidak tersedia untuk judul ini'
                : pInfo?.detail
                  ? `${pInfo.detail} (${pInfo.latencyMs}ms)`
                  : 'Siap dipilih';
              return (
                <button
                  key={srv.id}
                  type="button"
                  title={`${srv.name} · ${statusHint}`}
                  aria-label={`Pilih ${srv.name} (${statusHint})`}
                  data-testid={`server-btn-${srv.id}`}
                  onClick={() => {
                    userPickedServer.current = true;
                    setAutoModeActive(false);
                    setConfirmedServerId(null);
                    confirmedServerIdRef.current = null;
                    setActiveServerId(srv.id);
                    markPlayerLoading();
                    const toastText =
                      srv.id === 'vidsrc-vip'
                        ? `${srv.name} · Sub Indonesia aktif otomatis di player`
                        : srv.id === 'nontongo-indo' || srv.id === 'nontongo-cloud'
                        ? `${srv.name} · Sub Indo Otomatis Aktif`
                        : srv.id === 'vidsrc-sh' || srv.id === 'multiembed'
                        ? `${srv.name} · Sub Indonesia disuntik ke player`
                        : `${srv.name} · Layar Sub Indo HUD siap`;
                    showToast(toastText);
                  }}
                  className={`cx-sort-pill ${active ? 'cx-sort-pill--active' : ''}`}
                  style={{
                    minHeight: '32px',
                    minWidth: '32px',
                    padding: '0 10px',
                    opacity: !active && isFailed ? 0.45 : 1,
                    borderColor:
                      !active && isVerified ? 'rgba(52, 211, 153, 0.5)' : undefined
                  }}
                >
                  {i + 1}
                </button>
              );
            })}

            {/* Dimmer button */}
            <button
              type="button"
              title={dimmerActive ? 'Nyalakan Lampu' : 'Redupkan Lampu (Dimmer Mode)'}
              onClick={() => {
                const next = !dimmerActive;
                setDimmerActive(next);
                showToast(next ? 'Lampu latar diredupkan' : 'Lampu latar menyala');
              }}
              className={`cx-sort-pill ${dimmerActive ? 'cx-sort-pill--active' : ''}`}
              style={{ minHeight: '32px', padding: '0 11px' }}
            >
              <span>{dimmerActive ? 'Lights On' : 'Dim'}</span>
            </button>

            {/* Theater Mode button */}
            <button
              type="button"
              title={theaterMode ? 'Keluar Theater Mode (Normal)' : 'Theater Mode: layar lebar bioskop'}
              onClick={() => {
                const next = !theaterMode;
                setTheaterMode(next);
                showToast(next ? 'Theater Mode aktif' : 'Theater Mode normal');
              }}
              className={`cx-sort-pill ${theaterMode ? 'cx-sort-pill--active' : ''}`}
              style={{ minHeight: '32px', padding: '0 11px', gap: '5px' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="3" width="20" height="18" rx="2" />
                <path d="M8 21V3M16 21V3" />
              </svg>
              <span className="hidden sm:inline">Theater</span>
            </button>

            {onClosePlay && (
              <button
                type="button"
                onClick={onClosePlay}
                aria-label="Tutup pemutar"
                className="cx-sort-pill"
                style={{ minHeight: '32px', minWidth: '32px', padding: '0 9px' }}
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
                    className="px-3.5 py-1.5 rounded-lg text-white text-xs font-bold transition shadow shrink-0 cursor-pointer"
                    style={{ backgroundColor: '#e11d2e' }}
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
                          ? 'text-white ring-2 ring-white/50'
                          : 'bg-white/8 text-white/80 hover:bg-white/20 hover:text-white border border-white/10'
                      }`}
                      style={isActive ? { backgroundColor: '#e11d2e' } : undefined}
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
                    ? `Subtitle ${activeSubLang === 'id' ? 'Indonesia' : 'English'} Siap (${realCues.length} Teks${subSource ? ` · ${subSource}` : ''})`
                    : subStatus === 'loading'
                    ? 'Mengunduh Subtitle...'
                    : 'Belum Ada Subtitle'}
                </span>
                {subStatus === 'none' && activeSubLang !== 'off' && (
                  <button
                    type="button"
                    onClick={() => setSubRetryTick((n) => n + 1)}
                    className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white border border-white/25 hover:bg-white/15 cursor-pointer"
                    style={{ backgroundColor: '#e11d2e' }}
                  >
                    Muat Ulang Subtitle
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label="Tutup panel subtitle"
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
                        ? 'text-white shadow-md'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                    style={activeSubLang === 'id' ? { backgroundColor: '#e11d2e' } : undefined}
                  >
                    <span>ID · Bahasa Indonesia (Sub Indo)</span>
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
                        ? 'text-white shadow-md'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                    style={activeSubLang === 'en' ? { backgroundColor: '#e11d2e' } : undefined}
                  >
                    <span>EN · English (CC/SDH)</span>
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
                    {([['18px', 'Kecil'], ['24px', 'Standar (Default)'], ['32px', 'Besar'], ['40px', 'Jumbo']] as const).map(([sz, lbl]) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateSubtitleConfig(sz, ccColor, lbl, ccBgOpacity)}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                          ccSize === sz
                            ? 'text-white font-bold'
                            : 'bg-white/8 text-white/70 hover:bg-white/15'
                        }`}
                        style={ccSize === sz ? { backgroundColor: '#e11d2e' } : undefined}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-2.5">
                  <span className="text-[11px] text-white/50 block mb-1">Latar Kotak Subtitle:</span>
                  <div className="flex gap-1.5 flex-wrap">
                    {([
                      [0.75, 'Kotak Transparan (Default)'],
                      [0.9, 'Kotak Pekat'],
                      [0, 'Tanpa Kotak']
                    ] as const).map(([op, lbl]) => {
                      const active = Math.abs(ccBgOpacity - op) < 0.08;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => updateSubtitleConfig(ccSize, ccColor, lbl, op)}
                          className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                            active
                              ? 'text-white font-bold'
                              : 'bg-white/8 text-white/70 hover:bg-white/15'
                          }`}
                          style={active ? { backgroundColor: '#e11d2e' } : undefined}
                        >
                          {lbl}
                        </button>
                      );
                    })}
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
                        onClick={() => updateSubtitleConfig(ccSize, col, undefined, ccBgOpacity)}
                        style={{ backgroundColor: col }}
                        className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                          ccColor === col ? 'border-[#0a84ff] scale-125 shadow-lg' : 'border-black/50 hover:scale-110'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-2.5 rounded-lg bg-zinc-800/80 px-3 py-2.5 flex justify-center items-center border border-white/10">
                  <span
                    style={{
                      display: 'inline-block',
                      color: ccColor,
                      fontSize: ccSize === '40px' ? '22px' : ccSize === '32px' ? '19px' : ccSize === '18px' ? '13px' : '16px',
                      fontWeight: 400,
                      fontFamily: "'Roboto', 'Inter', system-ui, -apple-system, sans-serif",
                      lineHeight: 1.4,
                      backgroundColor: ccBgOpacity > 0.05 ? `rgba(8, 8, 8, ${ccBgOpacity})` : 'transparent',
                      padding: ccBgOpacity > 0.05 ? '3px 10px' : '1px 4px',
                      borderRadius: '5px',
                      textShadow:
                        ccBgOpacity >= 0.35
                          ? 'none'
                          : '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000'
                    }}
                  >
                    Anginnya kencang sekali.
                  </span>
                </div>

                <div className="mt-3 pt-2 border-t border-white/10">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={subIndoHudEnabled && hudAllowedOnServer}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        if (checked) {
                          setSubIndoHudEnabled(true);
                          if (NATIVE_SUB_SERVERS.includes(activeServer.id)) {
                            setHudOverride(true);
                          }
                          setHudPlaying(true);
                        } else if (NATIVE_SUB_SERVERS.includes(activeServer.id) && hudOverride) {
                          setHudOverride(false);
                        } else {
                          setSubIndoHudEnabled(false);
                        }
                      }}
                      className="rounded accent-[#0a84ff] cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-white/90">
                      Tampilkan Layar Subtitle HUD IMovie di Atas Video
                    </span>
                  </label>
                  <p className="text-[10px] text-white/50 mt-0.5 leading-relaxed">
                    Subtitle Indonesia sudah disuntik otomatis ke player Server 1, 2, 4, 5, dan 8. Centang opsi ini bila ingin menampilkan teks HUD IMovie berukuran besar langsung di atas layar.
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

                <div className="mt-3 p-2 rounded-lg border border-white/15 text-[11px] text-white/80 leading-relaxed" style={{ backgroundColor: 'rgba(225, 29, 46, 0.1)' }}>
                  <strong>Info Server:</strong> Server 1 sudah menyertakan subtitle Indonesia terpasang otomatis. Pada MultiEmbed, Anda juga dapat klik tombol <strong>[CC]</strong> di pojok kanan bawah video player bawaan.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main 16:9 Cinema Video Frame */}
        <div
          ref={frameRef}
          onMouseMove={wakeHudControls}
          onTouchStart={wakeHudControls}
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
              {!awaitingIndoProbe && primaryEmbedId ? (
                <iframe
                  ref={iframeRef}
                  key={`${activeServer.id}-${primaryEmbedId}-${seasonNumber}-${episodeNumber}-${playerAttempt}`}
                  src={activeServer.url}
                  title={`Tonton ${item.title}`}
                  className="w-full h-full border-0"
                  onLoad={markPlayerReady}
                  onError={() => markPlayerError('Server embed gagal dimuat.')}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                  allowFullScreen
                />
              ) : null}
              {(awaitingIndoProbe || !primaryEmbedId || playerStatus !== 'ready') && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-4 text-center">
                  <div className="max-w-sm rounded-2xl border border-white/15 bg-[#17181d]/95 px-5 py-4 shadow-2xl">
                    {awaitingIndoProbe ? (
                      <>
                        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[#e11d2e]" />
                        <p className="text-sm font-semibold text-white">Mencari server film asli</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/65">
                          Memverifikasi ketersediaan film asli {item.title} ({item.year}) di seluruh server...
                        </p>
                      </>
                    ) : !primaryEmbedId ? (
                      <>
                        <p className="text-sm font-semibold text-white">Judul belum memiliki sumber stream</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/60">
                          Film {item.title} belum terdaftar di jaringan server streaming saat ini.
                        </p>
                      </>
                    ) : playerStatus === 'loading' ? (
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
                              userPickedServer.current = false;
                              setAutoModeActive(true);
                              if (!advanceToNextBestServer('Mencari server berikutnya')) {
                                failedServerIdsRef.current = new Set();
                                setFailedServerIds([]);
                                setProbeTick((n) => n + 1);
                                retryPlayer();
                              }
                            }}
                            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
                          >
                            Cari Server Terbaik Lain
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
              {NATIVE_SUB_SERVERS.includes(activeServer.id) && !isIndo && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !hudOverride;
                    setHudOverride(next);
                    if (next) {
                      setSubIndoHudEnabled(true);
                      if (activeSubLang === 'off') setActiveSubLang('id');
                      setHudPlaying(true);
                    }
                    showToast(
                      next
                        ? 'Sub Indo Layar IMovie aktif di atas video'
                        : 'Menggunakan Subtitle Indonesia bawaan player'
                    );
                  }}
                  title="Jika subtitle bawaan player belum muncul, tampilkan Layar Subtitle Indonesia IMovie"
                  className={`absolute top-2 left-2 z-[45] h-8 px-3 rounded-full text-[11px] font-bold text-white border border-white/25 backdrop-blur-xl cursor-pointer transition-opacity duration-300 ${
                    hudControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                  style={{ background: hudOverride ? '#e11d2e' : 'rgba(12, 14, 20, 0.88)' }}
                >
                  {hudOverride ? 'CC · Pakai Sub Bawaan' : 'CC · Sub Indo Layar'}
                </button>
              )}
              {hudAllowedOnServer && (
                <button
                  type="button"
                  onClick={toggleFrameFullscreen}
                  aria-label={frameFullscreen ? 'Keluar layar penuh' : 'Layar penuh dengan subtitle'}
                  title={frameFullscreen ? 'Keluar layar penuh' : 'Layar penuh (subtitle tetap tampil)'}
                  className={`absolute top-2 right-2 z-[45] h-9 px-3 rounded-full text-xs font-bold text-white border border-white/25 backdrop-blur-xl cursor-pointer transition-opacity duration-300 ${
                    hudControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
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
                    bottom: '44px',
                    zIndex: 40,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    padding: '0 16px',
                    pointerEvents: 'none'
                  }}
                >
                  {/* Auto-hiding mini HUD sync bar (fades out during playback so only the clean subtitle box remains) */}
                  {hudControlsVisible && (
                  <div
                    className="mb-2 px-3 py-1 rounded-full flex items-center gap-1.5 pointer-events-auto border border-white/20 shadow-2xl backdrop-blur-xl transition-opacity duration-300"
                    style={{ background: 'rgba(12, 14, 20, 0.92)' }}
                  >
                    <span className="text-[10px] font-bold text-white/90 flex items-center gap-1">
                      <span>ID</span>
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
                  )}

                  {/* Active Cue Display matching clean dark translucent box style */}
                  {activeCue ? (
                    <div
                      className="text-center max-w-[88%] transition-opacity duration-150"
                      style={{
                        display: 'inline-block',
                        color: ccColor,
                        fontSize: `clamp(15px, 2.2vw, ${ccSize})`,
                        fontWeight: 400,
                        fontFamily: "'Roboto', 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
                        lineHeight: 1.4,
                        letterSpacing: '0.005em',
                        backgroundColor: ccBgOpacity > 0.05 ? `rgba(8, 8, 8, ${ccBgOpacity})` : 'transparent',
                        padding: ccBgOpacity > 0.05 ? '4px 12px' : '2px 6px',
                        borderRadius: '5px',
                        textShadow:
                          ccBgOpacity >= 0.35
                            ? 'none'
                            : '-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 2px 6px rgba(0,0,0,0.92)'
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
                      <span>ID · Film Produksi Indonesia (Audio Asli Bahasa Indonesia)</span>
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
                              userPickedServer.current = false;
                              setAutoModeActive(true);
                              if (!advanceToNextBestServer('Mencari server berikutnya')) {
                                failedServerIdsRef.current = new Set();
                                setFailedServerIds([]);
                                setProbeTick((n) => n + 1);
                                retryPlayer();
                              }
                            }}
                            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
                          >
                            Cari Server Terbaik Lain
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
                  <label htmlFor="custom-stream-url" className="font-bold mb-2 block">Custom HLS / MP4 URL:</label>
                  <input
                    id="custom-stream-url"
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
          className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-4 py-2.5 border border-white/10 text-xs"
          style={{
            background: '#12111c'
          }}
        >
          <div className="flex items-center flex-wrap gap-2">
            <span className="font-bold text-white/95">
              {item.title} ({item.year}) · {item.type === 'series' ? `Episode S${seasonNumber}:E${episodeNumber}` : 'Film'} ({Math.floor((item.runtime || 115) / 60)}h {(item.runtime || 115) % 60}m)
            </span>
            <span className="px-2 py-0.5 rounded bg-white/10 text-white/80 font-mono text-[11px]">
              IMDb: {imdbId || rawImdb || '-'} · TMDB: {resolvedTmdbId || '-'}
            </span>
            <span className="text-white/60">
              {item.country === 'Indonesia' || item.originalLanguage === 'id'
                ? 'Server 1 & Server 2 dioptimalkan untuk Film Indonesia dengan audio asli Bahasa Indonesia.'
                : 'Subtitle Bahasa Indonesia (Sub Indo) aktif di Server 1 & Server 2. Buka tombol CC di atas player untuk ukuran, warna, atau delay.'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-white/70">
            <button
              type="button"
              onClick={() => {
                const nextExclusion = new Set(failedServerIdsRef.current);
                nextExclusion.add(activeServer.id);
                const bestNext = pickBestAvailableServer(nextExclusion);
                const nextServer =
                  bestNext ||
                  servers[(servers.findIndex((srv) => srv.id === activeServer.id) + 1) % servers.length];
                userPickedServer.current = true;
                setAutoModeActive(false);
                setConfirmedServerId(null);
                confirmedServerIdRef.current = null;
                setActiveServerId(nextServer.id);
                retryPlayer();
                showToast(`Beralih ke server tersedia berikutnya: ${nextServer.name}`);
              }}
              className="cx-sort-pill cx-sort-pill--active"
              style={{ minHeight: '30px', padding: '0 12px' }}
            >
              <span>Server Terbaik Berikutnya</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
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
                    className={`cx-sort-pill ${isActive ? 'cx-sort-pill--active' : ''}`}
                    style={{ minHeight: '28px', padding: '0 10px' }}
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
                  className="ml-auto cx-sort-pill cx-sort-pill--active"
                  style={{ minHeight: '30px', padding: '0 14px', gap: '6px' }}
                >
                  <span>Episode Selanjutnya ({nextEpisodeInfo.label})</span>
                  <span aria-hidden="true">&rsaquo;</span>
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
