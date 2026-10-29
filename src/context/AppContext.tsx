'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import type {
  CatalogItem,
  CommentItem,
  WatchPartyRoom
} from '@/lib/store';

const INITIAL_COMMENTS: CommentItem[] = [];

const INITIAL_WATCH_PARTIES: WatchPartyRoom[] = [];

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  tier: 'FREE' | 'IMOVIE+ VIP';
  coins: number;
  reputation: number;
  lastClaimDate?: string;
}

export interface ContentRequestItem {
  id: string;
  title: string;
  type: 'movie' | 'series';
  imdbOrTmdb: string;
  notes: string;
  status: 'Completed' | 'Processing';
  slug: string;
  createdAt: string;
  upvotes: number;
}

export interface AppleTVAppSettings {
  playNextEpisode: boolean;
  playRecommendations: boolean;
  showSportsScores: boolean;
  autoDownload: boolean;
  streamingQuality: '4K' | '1080p' | '720p';
  downloadQuality: 'High (1080p)' | 'Fast (720p)';
  audioLanguage: string;
  subtitlesOnSkipBack: boolean;
  subtitlesOnMute: boolean;
  subtitlesOnLanguageMismatch: boolean;
  subtitleStyleProfile: 'semi-transparent' | 'transparent' | 'classic' | 'large-text' | 'outline';
  keepVideoOnTop: boolean;
  mediaFolderLocation: string;
  restrictionsEnabled: boolean;
  maxMovieRating: 'G' | 'PG' | 'PG-13' | 'R' | 'NC-17';
  maxTVRating: 'TV-Y' | 'TV-PG' | 'TV-14' | 'TV-MA';
  authorizedMachine: boolean;
}

export const DEFAULT_APPLE_TV_SETTINGS: AppleTVAppSettings = {
  playNextEpisode: true,
  playRecommendations: true,
  showSportsScores: true,
  autoDownload: true,
  streamingQuality: '4K',
  downloadQuality: 'High (1080p)',
  audioLanguage: 'Original (Dolby Atmos 5.1)',
  subtitlesOnSkipBack: true,
  subtitlesOnMute: true,
  subtitlesOnLanguageMismatch: true,
  subtitleStyleProfile: 'semi-transparent',
  keepVideoOnTop: false,
  mediaFolderLocation: 'C:\\Users\\Public\\Videos\\IMovie\\Media.localized',
  restrictionsEnabled: false,
  maxMovieRating: 'NC-17',
  maxTVRating: 'TV-MA',
  authorizedMachine: true
};

interface AppContextValue {
  user: UserProfile | null;
  login: (emailOrUser: string, name?: string) => void;
  logout: () => void;
  upgradeToVip: () => void;
  claimDailyCoins: () => boolean;
  watchlist: string[];
  favourites: string[];
  downloadedSlugs: string[];
  watchedSlugs: string[];
  toggleWatchlist: (slug: string) => void;
  toggleFavourite: (slug: string) => void;
  toggleDownload: (slug: string) => void;
  toggleWatched: (slug: string) => void;
  watchProgress: Record<string, { time: number; duration: number; updatedAt: number }>;
  saveWatchProgress: (slug: string, time: number, duration: number) => void;
  seriesLastWatched: Record<string, { season: number; episode: number; updatedAt: number }>;
  saveSeriesEpisode: (slug: string, season: number, episode: number) => void;
  getSeriesEpisode: (slug: string) => { season: number; episode: number } | null;
  clearPlayHistory: () => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  appSettings: AppleTVAppSettings;
  updateAppSettings: (partial: Partial<AppleTVAppSettings>) => void;
  resetAppSettings: () => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (open: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  comments: CommentItem[];
  addComment: (targetSlug: string, content: string, rating: number) => void;
  toggleCommentLike: (commentId: string) => void;
  watchParties: WatchPartyRoom[];
  createWatchParty: (item: CatalogItem, roomTitle: string, isPublic?: boolean, season?: number, episode?: number) => WatchPartyRoom;
  requests: ContentRequestItem[];
  submitRequest: (req: Omit<ContentRequestItem, 'id' | 'createdAt' | 'upvotes' | 'status'>) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  trailerModal: { open: boolean; title: string; url: string };
  openTrailer: (title: string, url: string) => void;
  closeTrailer: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  locale: 'id' | 'en';
  setLocale: (loc: 'id' | 'en') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>([
    'dune-part-two-2024',
    'cyberpunk-edgerunners-2022',
    'one-cut-of-the-dead-2017'
  ]);
  const [favourites, setFavourites] = useState<string[]>(['cyberpunk-edgerunners-2022', 'dune-part-two-2024']);
  const [downloadedSlugs, setDownloadedSlugs] = useState<string[]>(['dune-part-two-2024', 'oppenheimer-2023']);
  const [watchedSlugs, setWatchedSlugs] = useState<string[]>(['one-cut-of-the-dead-2017']);
  const [watchProgress, setWatchProgress] = useState<Record<string, { time: number; duration: number; updatedAt: number }>>({
    'dune-part-two-2024': { time: 2840, duration: 9960, updatedAt: Date.now() - 3600000 },
    'cyberpunk-edgerunners-2022': { time: 890, duration: 1440, updatedAt: Date.now() - 7200000 }
  });
  const [seriesLastWatched, setSeriesLastWatched] = useState<
    Record<string, { season: number; episode: number; updatedAt: number }>
  >({
    'cyberpunk-edgerunners-2022': { season: 1, episode: 1, updatedAt: Date.now() - 7200000 }
  });
  const [recentSearches, setRecentSearches] = useState<string[]>(['Dune: Part Two', 'Oppenheimer', 'Severance', 'Cyberpunk']);
  const [appSettings, setAppSettings] = useState<AppleTVAppSettings>(DEFAULT_APPLE_TV_SETTINGS);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [comments, setComments] = useState<CommentItem[]>(INITIAL_COMMENTS);
  const [watchParties, setWatchParties] = useState<WatchPartyRoom[]>(INITIAL_WATCH_PARTIES);
  const [requests, setRequests] = useState<ContentRequestItem[]>([
    {
      id: 'req-1',
      title: 'One Cut of the Dead (2017)',
      type: 'movie',
      imdbOrTmdb: 'tt7914416',
      notes: '4K Dolby Vision + Subtitle Indonesia',
      status: 'Completed',
      slug: 'one-cut-of-the-dead-2017',
      createdAt: '1 day ago',
      upvotes: 42
    },
    {
      id: 'req-2',
      title: 'Cyberpunk: Edgerunners (2022)',
      type: 'series',
      imdbOrTmdb: 'tt12590266',
      notes: 'Full Season 1 Complete Sub Indo',
      status: 'Completed',
      slug: 'cyberpunk-edgerunners-2022',
      createdAt: '2 days ago',
      upvotes: 89
    }
  ]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trailerModal, setTrailerModal] = useState<{ open: boolean; title: string; url: string }>({
    open: false,
    title: '',
    url: ''
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [locale, setLocale] = useState<'id' | 'en'>('id');

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem('imovie_user');
      if (savedUser) setUser(JSON.parse(savedUser));
      const savedWl = localStorage.getItem('imovie_watchlist');
      if (savedWl) setWatchlist(JSON.parse(savedWl));
      const savedFav = localStorage.getItem('imovie_favourites');
      if (savedFav) setFavourites(JSON.parse(savedFav));
      const savedDl = localStorage.getItem('imovie_downloaded');
      if (savedDl) setDownloadedSlugs(JSON.parse(savedDl));
      const savedWatched = localStorage.getItem('imovie_watched');
      if (savedWatched) setWatchedSlugs(JSON.parse(savedWatched));
      const savedProg = localStorage.getItem('imovie_progress');
      if (savedProg) setWatchProgress(JSON.parse(savedProg));
      const savedSeries = localStorage.getItem('imovie_series_last_watched');
      if (savedSeries) setSeriesLastWatched(JSON.parse(savedSeries));
      const savedRecent = localStorage.getItem('imovie_recent_searches');
      if (savedRecent) setRecentSearches(JSON.parse(savedRecent));
      const savedSettings = localStorage.getItem('imovie_atv_settings');
      if (savedSettings) setAppSettings({ ...DEFAULT_APPLE_TV_SETTINGS, ...JSON.parse(savedSettings) });
      const savedComments = localStorage.getItem('imovie_comments');
      if (savedComments) setComments(JSON.parse(savedComments));
      const savedParties = localStorage.getItem('imovie_parties');
      if (savedParties) setWatchParties(JSON.parse(savedParties));
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--atv-sidebar-width', sidebarCollapsed ? '72px' : '260px');
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsModalOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setSettingsModalOpen(false);
        setTrailerModal((prev) => ({ ...prev, open: false }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const login = (emailOrUser: string, name?: string) => {
    const cleanHandle = emailOrUser.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'apple_user';
    const newUser: UserProfile = {
      id: 'usr-' + Date.now(),
      name: name || cleanHandle.charAt(0).toUpperCase() + cleanHandle.slice(1),
      username: cleanHandle,
      email: emailOrUser.includes('@') ? emailOrUser : `${cleanHandle}@icloud.com`,
      tier: 'IMOVIE+ VIP',
      coins: 250,
      reputation: 50
    };
    setUser(newUser);
    try {
      localStorage.setItem('imovie_user', JSON.stringify(newUser));
    } catch (e) {}
    showToast(`Signed in to IMovie (IMovie) as ${newUser.name}`);
  };

  const logout = () => {
    setUser(null);
    try {
      localStorage.removeItem('imovie_user');
    } catch (e) {}
    showToast('Signed out of IMovie Account.');
  };

  const upgradeToVip = () => {
    if (!user) {
      login('vip@icloud.com', 'IMovie+ Subscriber');
      return;
    }
    const updated: UserProfile = { ...user, tier: 'IMOVIE+ VIP', coins: user.coins + 500 };
    setUser(updated);
    try {
      localStorage.setItem('imovie_user', JSON.stringify(updated));
    } catch (e) {}
    showToast('IMovie+ & IMOVIE+ VIP (4K Dolby Vision & Atmos) Active!');
  };

  const claimDailyCoins = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (!user) {
      login('member@icloud.com', 'IMovie Member');
      return true;
    }
    if (user.lastClaimDate === today) {
      showToast('Hadiah harian sudah diklaim hari ini! Kembali lagi besok.');
      return false;
    }
    const updated: UserProfile = {
      ...user,
      coins: user.coins + 25,
      reputation: user.reputation + 5,
      lastClaimDate: today
    };
    setUser(updated);
    try {
      localStorage.setItem('imovie_user', JSON.stringify(updated));
    } catch (e) {}
    showToast('+25 IMovie Credits berhasil diklaim!');
    return true;
  };

  const toggleWatchlist = (slug: string) => {
    setWatchlist((prev) => {
      const exists = prev.includes(slug);
      const next = exists ? prev.filter((s) => s !== slug) : [slug, ...prev];
      try {
        localStorage.setItem('imovie_watchlist', JSON.stringify(next));
      } catch (e) {}
      showToast(exists ? 'Removed from Up Next' : 'Added to Up Next');
      return next;
    });
  };

  const toggleFavourite = (slug: string) => {
    setFavourites((prev) => {
      const exists = prev.includes(slug);
      const next = exists ? prev.filter((s) => s !== slug) : [slug, ...prev];
      try {
        localStorage.setItem('imovie_favourites', JSON.stringify(next));
      } catch (e) {}
      showToast(exists ? 'Removed from Favorites' : 'Added to Favorites');
      return next;
    });
  };

  const toggleDownload = (slug: string) => {
    setDownloadedSlugs((prev) => {
      const exists = prev.includes(slug);
      const next = exists ? prev.filter((s) => s !== slug) : [slug, ...prev];
      try {
        localStorage.setItem('imovie_downloaded', JSON.stringify(next));
      } catch (e) {}
      showToast(exists ? 'Removed Download from Library' : 'Downloaded to Library (Offline Ready)');
      return next;
    });
  };

  const toggleWatched = (slug: string) => {
    setWatchedSlugs((prev) => {
      const exists = prev.includes(slug);
      const next = exists ? prev.filter((s) => s !== slug) : [slug, ...prev];
      try {
        localStorage.setItem('imovie_watched', JSON.stringify(next));
      } catch (e) {}
      showToast(exists ? 'Marked as Unwatched' : 'Marked as Watched');
      return next;
    });
  };

  const saveWatchProgress = (slug: string, time: number, duration: number) => {
    setWatchProgress((prev) => {
      const next = { ...prev, [slug]: { time, duration, updatedAt: Date.now() } };
      try {
        localStorage.setItem('imovie_progress', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const saveSeriesEpisode = (slug: string, season: number, episode: number) => {
    setSeriesLastWatched((prev) => {
      const next = { ...prev, [slug]: { season, episode, updatedAt: Date.now() } };
      try {
        localStorage.setItem('imovie_series_last_watched', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const getSeriesEpisode = (slug: string) => {
    if (seriesLastWatched[slug]) {
      return { season: seriesLastWatched[slug].season, episode: seriesLastWatched[slug].episode };
    }
    try {
      const saved = localStorage.getItem('imovie_series_last_watched');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed[slug]) {
          return { season: parsed[slug].season, episode: parsed[slug].episode };
        }
      }
    } catch (e) {}
    return null;
  };

  const clearPlayHistory = () => {
    setWatchProgress({});
    setWatchedSlugs([]);
    setSeriesLastWatched({});
    try {
      localStorage.removeItem('imovie_progress');
      localStorage.removeItem('imovie_watched');
      localStorage.removeItem('imovie_series_last_watched');
    } catch (e) {}
    showToast('Play History & Up Next Progress Cleared.');
  };

  const addRecentSearch = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem('imovie_recent_searches', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('imovie_recent_searches');
    } catch (e) {}
    showToast('Recent Searches Cleared.');
  };

  const updateAppSettings = (partial: Partial<AppleTVAppSettings>) => {
    setAppSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem('imovie_atv_settings', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const resetAppSettings = () => {
    setAppSettings(DEFAULT_APPLE_TV_SETTINGS);
    try {
      localStorage.setItem('imovie_atv_settings', JSON.stringify(DEFAULT_APPLE_TV_SETTINGS));
    } catch (e) {}
    showToast('All IMovie Windows App settings reset to default.');
  };

  const addComment = (targetSlug: string, content: string, rating: number) => {
    const newComment: CommentItem = {
      id: 'c-' + Date.now(),
      targetSlug,
      authorName: user ? user.name : 'IMovie Viewer',
      authorHandle: user ? user.username : 'atv_viewer',
      rating,
      content,
      likes: 1,
      likedByMe: true,
      createdAt: 'Just now',
      reputation: user ? user.reputation : 15
    };
    setComments((prev) => {
      const next = [newComment, ...prev];
      try {
        localStorage.setItem('imovie_comments', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    showToast('Review & rating submitted!');
  };

  const toggleCommentLike = (commentId: string) => {
    setComments((prev) => {
      const next = prev.map((c) => {
        if (c.id !== commentId) return c;
        const liked = !c.likedByMe;
        return {
          ...c,
          likedByMe: liked,
          likes: liked ? c.likes + 1 : Math.max(0, c.likes - 1)
        };
      });
      try {
        localStorage.setItem('imovie_comments', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const createWatchParty = (
    item: CatalogItem,
    roomTitle: string,
    isPublic = true,
    season?: number,
    episode?: number
  ): WatchPartyRoom => {
    const code = 'ATV-' + Math.floor(1000 + Math.random() * 9000);
    const room: WatchPartyRoom = {
      id: 'wp-' + Date.now(),
      code,
      title: roomTitle || `SharePlay: ${item.title}`,
      hostName: user ? user.name : 'IMovie Host',
      hostHandle: user ? user.username : 'atv_host',
      mediaSlug: item.slug,
      mediaType: item.type,
      mediaTitle: item.title,
      mediaPoster: item.poster,
      mediaBackdrop: item.backdrop,
      seasonNumber: season || (item.type === 'series' ? 1 : undefined),
      episodeNumber: episode || (item.type === 'series' ? 1 : undefined),
      participantsCount: 1,
      isPublic,
      status: 'live',
      createdAt: 'Just now'
    };
    setWatchParties((prev) => {
      const next = [room, ...prev];
      try {
        localStorage.setItem('imovie_parties', JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    showToast(`SharePlay Room ${code} created!`);
    return room;
  };

  const submitRequest = (req: Omit<ContentRequestItem, 'id' | 'createdAt' | 'upvotes' | 'status'>) => {
    const newReq: ContentRequestItem = {
      ...req,
      id: 'req-' + Date.now(),
      status: 'Completed',
      createdAt: 'Just now',
      upvotes: 1
    };
    setRequests((prev) => [newReq, ...prev]);
    showToast(`"${req.title}" added to IMovie Library Catalog!`);
  };

  const openTrailer = (title: string, url: string) => {
    setTrailerModal({ open: true, title, url });
  };

  const closeTrailer = () => {
    setTrailerModal((prev) => ({ ...prev, open: false }));
  };

  return (
    <AppContext.Provider
      value={{
        user,
        login,
        logout,
        upgradeToVip,
        claimDailyCoins,
        watchlist,
        favourites,
        downloadedSlugs,
        watchedSlugs,
        toggleWatchlist,
        toggleFavourite,
        toggleDownload,
        toggleWatched,
        watchProgress,
        saveWatchProgress,
        seriesLastWatched,
        saveSeriesEpisode,
        getSeriesEpisode,
        clearPlayHistory,
        recentSearches,
        addRecentSearch,
        clearRecentSearches,
        appSettings,
        updateAppSettings,
        resetAppSettings,
        settingsModalOpen,
        setSettingsModalOpen,
        sidebarCollapsed,
        setSidebarCollapsed,
        comments,
        addComment,
        toggleCommentLike,
        watchParties,
        createWatchParty,
        requests,
        submitRequest,
        searchOpen,
        setSearchOpen,
        trailerModal,
        openTrailer,
        closeTrailer,
        toastMessage,
        showToast,
        locale,
        setLocale
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
