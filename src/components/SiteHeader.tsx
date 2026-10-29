'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentTab = searchParams?.get('tab') || '';

  const {
    user,
    logout,
    claimDailyCoins,
    watchlist,
    favourites,
    downloadedSlugs,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    clearPlayHistory,
    appSettings,
    updateAppSettings,
    resetAppSettings,
    settingsModalOpen,
    setSettingsModalOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    searchOpen,
    setSearchOpen,
    trailerModal,
    closeTrailer,
    toastMessage,
    showToast,
    locale,
    setLocale
  } = useApp();

  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [genreFlyoutOpen, setGenreFlyoutOpen] = useState(false);
  const [pendingRoute, setPendingRoute] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<'general' | 'playback' | 'files' | 'restrictions' | 'advanced'>('general');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchFlyoutRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPendingRoute(null);
    setMobileDrawerOpen(false);
    setAccountOpen(false);
    setSearchFocused(false);
    setGenreFlyoutOpen(false);
  }, [pathname, currentTab]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideInput = searchContainerRef.current?.contains(target);
      const insideFlyout = searchFlyoutRef.current?.contains(target);
      if (!insideInput && !insideFlyout) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!searchFocused && !searchOpen && !searchQuery.trim()) return;
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setSearchResults(data.results || []);
        }
      } catch {
        // ignore
      }
      if (!cancelled) setSearching(false);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchFocused, searchOpen]);

  const getEmbedYoutube = (url: string) => {
    const m = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1` : url;
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      addRecentSearch(searchQuery.trim());
    }
    if (searchResults.length > 0) {
      const first = searchResults[0];
      setSearchFocused(false);
      setSearchOpen(false);
      router.push(`/${first.type === 'series' ? 'series' : 'movie'}/${first.slug}`);
    } else if (searchQuery.trim()) {
      setSearchFocused(false);
      router.push(`/movie`);
    }
  };

  const primaryNav = [
    {
      href: '/',
      label: 'Home',
      exact: true,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
        </svg>
      )
    },
    {
      href: '/movie',
      label: 'Film',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="M2 8h20M2 16h20M6 4v16M18 4v16" />
        </svg>
      )
    },
    {
      href: '/series',
      label: 'Series',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="6" width="20" height="14" rx="2" />
          <path d="M8 2l4 4 4-4" />
        </svg>
      )
    },
    {
      href: '/year',
      label: 'Koleksi Era',
      badge: '90s-2025',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      )
    },
    {
      href: '/trending',
      label: 'Top IMDb',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      )
    },
    {
      href: '/watchlist',
      label: 'Watchlist',
      count: watchlist.length,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
      )
    }
  ];

  const genreQuickLinks = [
    { slug: 'action', label: 'Action' },
    { slug: 'science-fiction', label: 'Sci-Fi' },
    { slug: 'horror', label: 'Horror' },
    { slug: 'comedy', label: 'Comedy' },
    { slug: 'drama', label: 'Drama' },
    { slug: 'animation', label: 'Anime' }
  ];

  const flyoutLeftStyle = {
    left: sidebarCollapsed ? '80px' : '268px'
  };

  return (
    <>
      {/* ====================================================================
          Windows 11 WinUI 3 Left Navigation Sidebar (IMovie Web)
          ==================================================================== */}
      <aside
        className={`atv-win-sidebar ${sidebarCollapsed ? 'atv-win-sidebar--collapsed' : ''}`}
        aria-label="IMovie Windows Navigation Sidebar"
      >
        {/* Sidebar Brand & Window Controls */}
        <div className="atv-win-titlebar flex items-center justify-between px-3 py-3">
          {sidebarCollapsed ? (
            <button
              type="button"
              data-testid="sidebar-toggle-btn"
              onClick={() => setSidebarCollapsed(false)}
              className="atv-win-icon-btn mx-auto"
              style={{ width: '44px', height: '36px' }}
              title="Buka Navigasi Sidebar"
              aria-label="Expand Navigation Sidebar"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M9 4v16" />
              </svg>
            </button>
          ) : (
            <>
              <Link href="/" className="flex items-center gap-2.5 group">
                <img
                  src="/imovie-logo.png"
                  alt="IMovie"
                  width={28}
                  height={28}
                  style={{ width: 28, height: 28 }}
                  className="h-7 w-7 rounded-lg object-contain shadow-sm"
                />
                <div className="flex flex-col">
                  <span className="text-sm font-bold tracking-tight text-white group-hover:text-neutral-200 transition-colors leading-tight">
                    IMovie
                  </span>
                  <span className="text-[10px] font-medium text-neutral-400 leading-tight">
                    Streaming HD
                  </span>
                </div>
              </Link>

              <button
                type="button"
                data-testid="sidebar-toggle-btn"
                onClick={() => setSidebarCollapsed(true)}
                className="atv-win-icon-btn p-1.5 rounded-lg text-neutral-400 hover:text-white"
                title="Tutup Sidebar"
                aria-label="Collapse Navigation Sidebar"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <path d="M9 4v16" />
                </svg>
              </button>
            </>
          )}
        </div>

        {/* Sidebar_SearchAutoSuggestbox */}
        <div ref={searchContainerRef} className="atv-win-search-wrap relative">
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => {
                setGenreFlyoutOpen(false);
                setSearchFocused((v) => !v);
              }}
              className={`atv-win-nav-item ${searchFocused ? 'atv-win-nav-item--active' : ''}`}
              title="Cari Film & Series (Ctrl+K)"
              aria-label="Cari Film & Series"
            >
              <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor">
                <path d="M11.87 10.835q.027.022.051.047l3.864 3.863a.735.735 0 1 1-1.04 1.04l-3.863-3.864-.047-.051a6.667 6.667 0 1 1 1.035-1.035M6.667 12a5.333 5.333 0 1 0 0-10.667 5.333 5.333 0 0 0 0 10.667" />
              </svg>
            </button>
          ) : (
            <form onSubmit={handleSearchSubmit} className="atv-win-search-box">
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="text-white/50 shrink-0"
              >
                <path d="M11.87 10.835q.027.022.051.047l3.864 3.863a.735.735 0 1 1-1.04 1.04l-3.863-3.864-.047-.051a6.667 6.667 0 1 1 1.035-1.035M6.667 12a5.333 5.333 0 1 0 0-10.667 5.333 5.333 0 0 0 0 10.667" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Cari film, series..."
                aria-label="Search movies, TV shows, cast"
                className="atv-win-search-input"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-white/45 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold text-white/45 bg-white/[0.06] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] select-none">
                  Ctrl+K
                </kbd>
              )}
            </form>
          )}
        </div>

        {/* Clean Main Navigation + Direct "By Genre" Bar */}
        <nav className="atv-win-nav-scroll" aria-label="IMovie Main Navigation">
          <div className="space-y-0.5">
            {primaryNav.map((item) => {
              const isTargetPending = pendingRoute === item.href;
              const active = isTargetPending || (item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(item.href + '/'));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onMouseEnter={() => router.prefetch(item.href)}
                  onClick={() => setPendingRoute(item.href)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`atv-win-nav-item ${active ? 'atv-win-nav-item--active' : ''} ${
                    isTargetPending ? 'ring-1 ring-[#0a84ff]/60 bg-white/[0.08]' : ''
                  }`}
                >
                  <span className="shrink-0 text-white/90">{item.icon}</span>
                  {!sidebarCollapsed ? (
                    <>
                      <span className="truncate">{item.label}</span>
                      {isTargetPending ? (
                        <span className="ml-auto w-2 h-2 rounded-full bg-[#0a84ff] animate-ping" />
                      ) : (
                        item.badge && (
                          <span className="ml-auto px-2 py-0.5 rounded-full bg-white/[0.06] text-white/70 text-[10px] font-semibold border border-white/10 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.15)]">
                            {item.badge}
                          </span>
                        )
                      )}
                      {typeof item.count === 'number' && item.count > 0 && !isTargetPending && (
                        <span className="atv-win-badge">{item.count}</span>
                      )}
                    </>
                  ) : (
                    <>
                      {isTargetPending ? (
                        <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#0a84ff] animate-ping" />
                      ) : (
                        typeof item.count === 'number' &&
                        item.count > 0 && <span className="atv-win-mini-badge">{item.count}</span>
                      )}
                    </>
                  )}
                </Link>
              );
            })}
          </div>

          {/* ================================================================
              BY GENRE SECTION (Direct & Neat in Expanded + Flyout in Collapsed)
              ================================================================ */}
          {sidebarCollapsed ? (
            <>
              <div className="atv-win-divider" />
              <button
                type="button"
                onClick={() => {
                  setSearchFocused(false);
                  setGenreFlyoutOpen((v) => !v);
                }}
                title="Pilih Berdasarkan Genre (By Genre)"
                aria-label="By Genre"
                className={`atv-win-nav-item ${
                  pathname.startsWith('/genre') || genreFlyoutOpen ? 'atv-win-nav-item--active' : ''
                }`}
              >
                <span className="shrink-0 text-white/90">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="3" width="7" height="7" rx="1.5" />
                    <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    <rect x="14" y="14" width="7" height="7" rx="1.5" />
                  </svg>
                </span>
              </button>
            </>
          ) : (
            <div className="mt-4 pt-3.5 border-t border-white/8">
              <div className="flex items-center justify-between px-2 mb-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Kategori Genre
                </span>
                <Link
                  href="/genre"
                  className="text-[11px] font-medium text-neutral-400 hover:text-white transition-colors"
                >
                  Lihat Semua →
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-1.5 px-0.5">
                {genreQuickLinks.map((g) => {
                  const active = pathname === `/genre/${g.slug}`;
                  return (
                    <Link
                      key={g.slug}
                      href={`/genre/${g.slug}`}
                      className={`atv-glass-genre-tile ${
                        active ? 'atv-glass-genre-tile--active' : ''
                      }`}
                    >
                      <span className="truncate">{g.label}</span>
                    </Link>
                  );
                })}
              </div>

              <Link
                href="/genre"
                className={`atv-glass-all-genres ${
                  pathname === '/genre' ? 'atv-glass-genre-tile--active' : ''
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
                <span>Jelajahi Semua Genre</span>
              </Link>
            </div>
          )}
        </nav>

        {/* Clean Crafted Sidebar Footer (Liquid Glass Control Dock) */}
        <div className="atv-win-sidebar-footer p-2.5">
          {!sidebarCollapsed ? (
            <div className="rounded-2xl bg-gradient-to-b from-white/[0.05] to-white/[0.02] border border-white/10 p-2 space-y-2 backdrop-blur-xl shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.18),0_6px_20px_rgba(0,0,0,0.35)]">
              {/* Creator Card */}
              <div className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white/[0.03] border border-white/6">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-white/20 to-white/5 border border-white/20 shadow-inner flex items-center justify-center text-[10.5px] font-bold text-white tracking-wider">
                    IS
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[11.5px] font-semibold text-white/95 leading-tight">Ilham Saputra</span>
                    <span className="text-[9.5px] text-white/45 leading-tight flex items-center gap-1.5 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                      Developer
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <a
                    href="https://www.instagram.com/ilhammsptra_/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white/60 hover:text-white bg-white/[0.03] hover:bg-white/[0.12] border border-white/6 hover:border-white/20 transition-all"
                    title="Instagram @ilhammsptra_"
                    aria-label="Instagram"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                      <circle cx="12" cy="12" r="4"/>
                      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
                    </svg>
                  </a>
                  <a
                    href="https://github.com/ilhamsptr1"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white/60 hover:text-white bg-white/[0.03] hover:bg-white/[0.12] border border-white/6 hover:border-white/20 transition-all"
                    title="GitHub @ilhamsptr1"
                    aria-label="GitHub"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
                    </svg>
                  </a>
                </div>
              </div>

              {/* Settings Action Row */}
              <button
                type="button"
                data-testid="sidebar-settings-btn"
                onClick={() => setSettingsModalOpen(true)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white bg-white/[0.04] hover:bg-white/[0.1] border border-white/6 hover:border-white/18 transition-all cursor-pointer shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-white/60">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                  <span>Pengaturan</span>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-gradient-to-br from-white/15 to-white/5 border border-white/15 text-[10px] font-bold text-white tracking-wider shadow-sm">
                  {appSettings.streamingQuality}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <a
                href="https://www.instagram.com/ilhammsptra_/"
                target="_blank"
                rel="noopener noreferrer"
                title="Instagram: @ilhammsptra_"
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 hover:bg-white/15 text-neutral-400 hover:text-white transition"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                  <circle cx="12" cy="12" r="4"/>
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
                </svg>
              </a>
              <a
                href="https://github.com/ilhamsptr1"
                target="_blank"
                rel="noopener noreferrer"
                title="GitHub: @ilhamsptr1"
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 hover:bg-white/15 text-neutral-400 hover:text-white transition"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
                </svg>
              </a>
              <button
                type="button"
                data-testid="sidebar-settings-btn"
                onClick={() => setSettingsModalOpen(true)}
                title="Pengaturan Player & Subtitle"
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5 hover:bg-white/15 text-neutral-400 hover:text-white transition"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Floating "By Genre" Quick-Picker Flyout when Sidebar is Collapsed */}
      {sidebarCollapsed && genreFlyoutOpen && (
        <div
          className="rounded-2xl border border-white/15 shadow-2xl"
          style={{
            position: 'fixed',
            left: '82px',
            top: '180px',
            width: '268px',
            padding: '14px 16px',
            zIndex: 100000,
            background: '#191a22',
            boxShadow: '0 20px 50px rgba(0,0,0,0.85)'
          }}
        >
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
              Pilih Genre Film
            </span>
            <button
              type="button"
              onClick={() => setGenreFlyoutOpen(false)}
              className="text-white/50 hover:text-white text-xs cursor-pointer px-1"
            >
              ✕
            </button>
          </div>
          <div className="atv-sidebar-genre-grid">
            {genreQuickLinks.map((g) => {
              const active = pathname === `/genre/${g.slug}`;
              return (
                <Link
                  key={g.slug}
                  href={`/genre/${g.slug}`}
                  onClick={() => setGenreFlyoutOpen(false)}
                  className={`atv-sidebar-genre-chip ${
                    active ? 'atv-sidebar-genre-chip--active' : ''
                  }`}
                >
                  <span>{g.label}</span>
                </Link>
              );
            })}
          </div>
          <Link
            href="/genre"
            onClick={() => setGenreFlyoutOpen(false)}
            className="atv-sidebar-all-genres-btn mt-3"
          >
            <span>Lihat Semua Genre ›</span>
          </Link>
        </div>
      )}

      {/* ====================================================================
          Mobile Top Header Bar (< 768px)
          ==================================================================== */}
      <header className="atv-mobile-topbar">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen((v) => !v)}
            className="atv-win-icon-btn"
            aria-label="Open Navigation Menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
          <Link href="/" className="flex items-center gap-2">
            <img
              src="/imovie-logo.png"
              alt="IMovie"
              width={28}
              height={28}
              style={{ width: 28, height: 28 }}
              className="h-7 w-7 rounded-lg object-contain"
            />
            <span className="text-xs font-bold text-white/90 tracking-tight">IMovie</span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/genre"
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
              pathname.startsWith('/genre')
                ? 'bg-[#0a84ff]/30 border-[#47a1ff] text-white'
                : 'bg-white/8 border-white/15 text-[#7cc0ff]'
            }`}
          >
            Genre
          </Link>
          <button
            type="button"
            data-testid="mobile-search-btn"
            onClick={() => {
              setMobileDrawerOpen(false);
              setSearchFocused((v) => !v);
            }}
            className="atv-win-icon-btn"
            aria-label="Search"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
              <path d="M11.87 10.835q.027.022.051.047l3.864 3.863a.735.735 0 1 1-1.04 1.04l-3.863-3.864-.047-.051a6.667 6.667 0 1 1 1.035-1.035M6.667 12a5.333 5.333 0 1 0 0-10.667 5.333 5.333 0 0 0 0 10.667" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="atv-win-icon-btn"
            aria-label="Settings"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </header>

      {/* ====================================================================
          Mobile Bottom Navigation Tab Bar (< 768px)
          ==================================================================== */}
      <nav className="atv-mobile-bottomnav" aria-label="Mobile Bottom Navigation">
        <Link
          href="/"
          className={`atv-mobile-tab ${pathname === '/' ? 'atv-mobile-tab--active' : ''}`}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
          </svg>
          <span>Home</span>
        </Link>
        <Link
          href="/movie"
          className={`atv-mobile-tab ${pathname.startsWith('/movie') ? 'atv-mobile-tab--active' : ''}`}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <path d="M2 8h20M2 16h20M6 4v16M18 4v16" />
          </svg>
                   <span>Film</span>
        </Link>
        <Link
          href="/series"
          className={`atv-mobile-tab ${pathname.startsWith('/series') ? 'atv-mobile-tab--active' : ''}`}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="6" width="20" height="14" rx="2" />
            <path d="M8 2l4 4 4-4" />
          </svg>
          <span>Series</span>
        </Link>
        <Link
          href="/genre"
          className={`atv-mobile-tab ${pathname.startsWith('/genre') ? 'atv-mobile-tab--active' : ''}`}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
           <span>Genre</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            setSearchFocused((v) => !v);
          }}
          className={`atv-mobile-tab ${searchFocused ? 'atv-mobile-tab--active' : ''}`}
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
            <path d="M11.87 10.835q.027.022.051.047l3.864 3.863a.735.735 0 1 1-1.04 1.04l-3.863-3.864-.047-.051a6.667 6.667 0 1 1 1.035-1.035M6.667 12a5.333 5.333 0 1 0 0-10.667 5.333 5.333 0 0 0 0 10.667" />
          </svg>
          <span>Cari</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-[130] bg-black/80 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[82vw] h-full bg-[#161618] border-r border-white/10 p-4 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <img
                    src="/imovie-logo.png"
                    alt="IMovie"
                    width={28}
                    height={28}
                    style={{ width: 28, height: 28 }}
                    className="h-7 w-7 rounded-lg object-contain"
                  />
                  <span className="text-xs font-bold text-white/90">IMovie</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="text-white/60 hover:text-white text-sm px-2 py-1"
                >
                  ✕
                </button>
              </div>
              {primaryNav.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`atv-win-nav-item ${active ? 'atv-win-nav-item--active' : ''}`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="ml-auto px-1.5 py-0.5 rounded bg-[#0a84ff]/20 text-[#64b5ff] text-[10px] font-semibold">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
              <div className="pt-3 pb-1.5 px-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-white/50">By Genre</span>
                <Link
                  href="/genre"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="text-[11px] font-semibold text-[#64b5ff]"
                >
                  Semua ›
                </Link>
              </div>
              <div className="atv-sidebar-genre-grid px-1">
                {genreQuickLinks.map((g) => (
                  <Link
                    key={g.slug}
                    href={`/genre/${g.slug}`}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`atv-sidebar-genre-chip ${
                      pathname === `/genre/${g.slug}` ? 'atv-sidebar-genre-chip--active' : ''
                    }`}
                  >
                    <span>{g.label}</span>
                  </Link>
                ))}
              </div>
              <Link
                href="/genre"
                onClick={() => setMobileDrawerOpen(false)}
                className="atv-sidebar-all-genres-btn mt-2"
              >
                <span>Jelajahi Semua Genre</span>
              </Link>
            </div>
            <div className="pt-3 mt-4 border-t border-white/10 space-y-2">
              <div className="flex items-center gap-2">
                <a
                  href="https://www.instagram.com/ilhammsptra_/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-white/5 hover:bg-gradient-to-r hover:from-[#f09433]/20 hover:to-[#bc1888]/20 border border-white/10 text-xs font-semibold text-white/80 hover:text-white transition"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                    <circle cx="12" cy="12" r="4"/>
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
                  </svg>
                  Instagram
                </a>
                <a
                  href="https://github.com/ilhamsptr1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-xs font-semibold text-white/80 hover:text-white transition"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
                  </svg>
                  GitHub
                </a>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  setSettingsModalOpen(true);
                }}
                className="atv-win-nav-item"
              >
                <span>Pengaturan Player & Subtitle</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SearchView.xaml & RecentlySearchedView.xaml Popover Flyout
          ==================================================================== */}
      {(searchFocused || searchOpen) && (
        <div
          ref={searchFlyoutRef}
          className="atv-search-flyout rounded-2xl border border-white/15 shadow-2xl overflow-hidden"
          style={{
            ...flyoutLeftStyle,
            position: 'fixed',
            top: 56,
            zIndex: 100000,
            width: 'calc(100vw - 32px)',
            maxWidth: 460,
            background: 'rgba(26, 26, 30, 0.985)',
            backdropFilter: 'saturate(180%) blur(28px)',
            WebkitBackdropFilter: 'saturate(180%) blur(28px)',
            boxShadow: '0 24px 60px rgba(0,0,0,0.75)'
          }}
        >
          {/* Search Input inside Flyout on Mobile (< 768px) or when Desktop Sidebar is Collapsed */}
          <form
            onSubmit={handleSearchSubmit}
            className={`p-3 border-b border-white/10 ${sidebarCollapsed ? '' : 'atv-mobile-only-block'}`}
          >
            <div className="atv-win-search-box">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" className="text-white/50 shrink-0">
                <path d="M11.87 10.835q.027.022.051.047l3.864 3.863a.735.735 0 1 1-1.04 1.04l-3.863-3.864-.047-.051a6.667 6.667 0 1 1 1.035-1.035M6.667 12a5.333 5.333 0 1 0 0-10.667 5.333 5.333 0 0 0 0 10.667" />
              </svg>
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari film, series, aktor..."
                className="atv-win-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-white/45 hover:text-white text-xs cursor-pointer px-1"
                >
                  ✕
                </button>
              )}
            </div>
          </form>

          {/* RecentlySearchedView.xaml when query is empty */}
          {!searchQuery.trim() && recentSearches.length > 0 && (
            <div className="p-3.5 border-b border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-white/55 uppercase tracking-wider">
                  Recently Searched
                </span>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-[11px] font-semibold text-[#0a84ff] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setSearchQuery(term)}
                    className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-white/85 cursor-pointer transition"
                  >
                    🔍 {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-[11px] font-semibold text-white/50 uppercase tracking-wider">
            <span>{searchQuery.trim() ? `Search Results for "${searchQuery}"` : 'Trending on IMovie'}</span>
            <div className="flex items-center gap-2">
              {searching && <span className="text-[#0a84ff] animate-pulse">Searching...</span>}
              <button
                type="button"
                onClick={() => {
                  setSearchFocused(false);
                  setSearchOpen(false);
                }}
                className="text-white/45 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>

          <div
            className="divide-y divide-white/5 p-1.5"
            style={{ maxHeight: '62vh', overflowY: 'auto' }}
          >
            {!searching && searchResults.length === 0 && (
              <div className="py-8 text-center text-xs text-white/50">
                No results found for &ldquo;{searchQuery}&rdquo;.
              </div>
            )}
            {searchResults.slice(0, 10).map((item) => {
              const href = `/${item.type === 'series' ? 'series' : 'movie'}/${item.slug}`;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => {
                    if (searchQuery.trim()) addRecentSearch(searchQuery.trim());
                    setSearchFocused(false);
                    setSearchOpen(false);
                    router.push(href);
                  }}
                  className="w-full flex items-center gap-3 p-2 hover:bg-white/10 rounded-xl text-left transition cursor-pointer"
                >
                  <img
                    src={item.poster || item.backdrop}
                    alt={item.title}
                    onError={(e) => {
                      const t = e.currentTarget;
                      if (item.backdrop && t.src !== item.backdrop) {
                        t.src = item.backdrop;
                      } else {
                        t.onerror = null;
                      }
                    }}
                    className="w-11 h-16 object-cover rounded-lg bg-[#2c2c2e] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-white/55 mt-0.5 truncate">
                      {item.type === 'series' ? 'TV Show' : 'Movie'} · {item.year} · ★ {item.voteAverage}
                    </p>
                  </div>
                  <span className="text-white/40 text-sm">›</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ====================================================================
          IMovie Account Flyout (AccountControl from AMP.Services.winmd)
          ==================================================================== */}
      {accountOpen && (
        <div
          className="fixed bottom-4 w-80 rounded-2xl border border-white/15 p-4 shadow-2xl z-[140]"
          style={{
            ...flyoutLeftStyle,
            background: 'rgba(26, 26, 30, 0.97)',
            backdropFilter: 'saturate(180%) blur(28px)',
            WebkitBackdropFilter: 'saturate(180%) blur(28px)'
          }}
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <img src="/imovie-logo.png" alt="IMovie" className="h-7 w-7 rounded-lg object-contain" />
              <span className="text-xs font-bold text-white/80">IMovie Account</span>
            </div>
            <button
              type="button"
              onClick={() => setAccountOpen(false)}
              className="text-white/50 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          {user ? (
            <div className="mb-3 p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-white">{user.name}</p>
                  <p className="text-xs text-white/55">{user.email}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#0a84ff]/25 border border-[#0a84ff]/50 text-[#47a1ff] text-[10px] font-bold">
                  {user.tier}
                </span>
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-white/80 font-medium">Balance: {user.coins} Credits</span>
                <button
                  type="button"
                  onClick={claimDailyCoins}
                  className="px-2.5 py-1 rounded-md bg-[#0a84ff] text-white font-semibold hover:bg-[#0071e3] cursor-pointer"
                >
                  Redeem +25
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-3 pb-3 border-b border-white/10">
              <p className="text-sm font-bold text-white">Sign In with IMovie Account</p>
              <p className="text-xs text-white/55 mt-0.5 mb-2.5">
                 Akses Watchlist, unduhan, dan pengaturan pemutaran IMovie.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/auth/login"
                  className="py-2 rounded-lg bg-[#0a84ff] hover:bg-[#0071e3] text-center text-xs font-bold text-white"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth/register"
                  className="py-2 rounded-lg bg-white/10 hover:bg-white/15 text-center text-xs font-semibold text-white"
                >
                  Create IMovie ID
                </Link>
              </div>
            </div>
          )}

          <div className="space-y-1 text-xs">
            <Link
              href="/watchlist"
              className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10 text-white/90 font-medium"
            >
               <span>Watchlist</span>
              <span className="text-white/50">{watchlist.length}</span>
            </Link>
            <Link
              href="/watchlist?tab=downloaded"
              className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10 text-white/90 font-medium"
            >
               <span>Offline</span>
              <span className="text-white/50">{downloadedSlugs.length}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                updateAppSettings({ authorizedMachine: true });
                showToast('This Windows PC is authorized for IMovie 4K HDR playback.');
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10 text-white/90 font-medium cursor-pointer"
            >
              <span>Authorize This Computer</span>
              <span className="text-emerald-400 font-semibold">
                {appSettings.authorizedMachine ? 'Authorized ✓' : 'Authorize'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                setSettingsModalOpen(true);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10 text-white/90 font-medium cursor-pointer"
            >
              <span>Application Settings...</span>
              <span className="text-white/50">Ctrl+,</span>
            </button>
            <Link
              href="/plans"
              className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10 text-white/90 font-medium"
            >
               <span>Kelola Langganan IMovie One</span>
              <span className="text-white/50">→</span>
            </Link>
          </div>

          {user && (
            <button
              type="button"
              onClick={logout}
              className="w-full mt-3 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      )}

      {/* ====================================================================
          Windows IMovie App Settings Dialog (SettingsPage from resources.pri)
          5 Authentic Tabs: General | Playback | Files | Restrictions | Advanced
          ==================================================================== */}
      {settingsModalOpen && (
        <div
          className="atv-modal-backdrop"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl bg-[#1c1c1f] border border-white/15 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[86vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Dialog Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#161618]">
              <div className="flex items-center gap-3">
                <img src="/imovie-logo.png" alt="IMovie" className="h-5 w-auto" />
                <div>
                  <h2 className="text-base font-bold text-white">IMovie Settings</h2>
                  <p className="text-[11px] text-white/50">
                    IMovie Web v1.1540.23558.0 · IMovie 4K HDR Engine
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-white flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* 5-Tab Bar (General, Playback, Files, Restrictions, Advanced) */}
            <div className="flex items-center gap-1 px-6 pt-3 border-b border-white/10 bg-[#161618] overflow-x-auto">
              {(
                [
                  { id: 'general', label: 'General' },
                  { id: 'playback', label: 'Playback' },
                  { id: 'files', label: 'Files' },
                  { id: 'restrictions', label: 'Restrictions' },
                  { id: 'advanced', label: 'Advanced' }
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsTab(t.id)}
                  className={`px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
                    settingsTab === t.id
                      ? 'border-[#0a84ff] text-white'
                      : 'border-transparent text-white/55 hover:text-white/85'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Content Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-sm">
              {settingsTab === 'general' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Play Next Episode Automatically</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Show the Post-Play countdown overlay and automatically start the next episode.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.playNextEpisode}
                      onClick={() => updateAppSettings({ playNextEpisode: !appSettings.playNextEpisode })}
                      className={`atv-toggle ${appSettings.playNextEpisode ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Play Recommended Content</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Automatically play related movies or series after playback finishes.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.playRecommendations}
                      onClick={() => updateAppSettings({ playRecommendations: !appSettings.playRecommendations })}
                      className={`atv-toggle ${appSettings.playRecommendations ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Show Sports Scores</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Display live scores on MLS Season Pass and Friday Night Baseball lockups.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.showSportsScores}
                      onClick={() => updateAppSettings({ showSportsScores: !appSettings.showSportsScores })}
                      className={`atv-toggle ${appSettings.showSportsScores ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">App Language / Locale</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Choose primary display language and subtitle preference.
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLocale('id')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          locale === 'id' ? 'bg-[#0a84ff] text-white' : 'bg-white/10 text-white/70'
                        }`}
                      >
                        Bahasa Indonesia
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocale('en')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          locale === 'en' ? 'bg-[#0a84ff] text-white' : 'bg-white/10 text-white/70'
                        }`}
                      >
                        English
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {settingsTab === 'playback' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Streaming Quality</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        High-resolution 4K HDR Dolby Vision streaming when available.
                      </p>
                    </div>
                    <select
                      value={appSettings.streamingQuality}
                      onChange={(e) => updateAppSettings({ streamingQuality: e.target.value as any })}
                      className="bg-[#2c2c2e] text-white text-xs font-semibold px-3 py-2 rounded-lg border border-white/15 outline-none"
                    >
                      <option value="4K">Up to 4K HDR (Dolby Vision)</option>
                      <option value="1080p">High Definition (1080p Blu-Ray)</option>
                      <option value="720p">Data Saver (720p HD)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Show Subtitles on Skip Back</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Automatically turn on subtitles for 10 seconds when you skip back (FeatureFlags.json).
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.subtitlesOnSkipBack}
                      onClick={() => updateAppSettings({ subtitlesOnSkipBack: !appSettings.subtitlesOnSkipBack })}
                      className={`atv-toggle ${appSettings.subtitlesOnSkipBack ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Show Subtitles When Muted</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Automatically display subtitles whenever the player audio is muted (FeatureFlags.json).
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.subtitlesOnMute}
                      onClick={() => updateAppSettings({ subtitlesOnMute: !appSettings.subtitlesOnMute })}
                      className={`atv-toggle ${appSettings.subtitlesOnMute ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Subtitle Style Profile (MediaAccessibility)</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        FCC-compliant closed caption appearance profile from Windows IMovie package.
                      </p>
                    </div>
                    <select
                      value={appSettings.subtitleStyleProfile}
                      onChange={(e) => updateAppSettings({ subtitleStyleProfile: e.target.value as any })}
                      className="bg-[#2c2c2e] text-white text-xs font-semibold px-3 py-2 rounded-lg border border-white/15 outline-none"
                    >
                      <option value="semi-transparent">Semi-Transparent Box</option>
                      <option value="transparent">Transparent Background</option>
                      <option value="classic">Classic Black Box</option>
                      <option value="large-text">Large Yellow Text</option>
                      <option value="outline">Outline Text</option>
                    </select>
                  </div>
                </div>
              )}

              {settingsTab === 'files' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-white/5 border border-white/8 space-y-2">
                    <p className="font-semibold text-white">Media Folder Location</p>
                    <p className="text-xs font-mono text-white/70 bg-black/50 px-3 py-2 rounded-lg border border-white/10">
                      {appSettings.mediaFolderLocation}
                    </p>
                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs text-white/50">
                        Downloaded titles in Library: <strong className="text-white">{downloadedSlugs.length}</strong>
                      </span>
                      <Link
                        href="/watchlist?tab=downloaded"
                        onClick={() => setSettingsModalOpen(false)}
                        className="px-3 py-1.5 rounded-lg bg-[#0a84ff] text-white text-xs font-semibold hover:bg-[#0071e3]"
                      >
                        Open Downloaded Library →
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {settingsTab === 'restrictions' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Content Restrictions</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Manage age-rating limits for Movies and TV Shows on this computer.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.restrictionsEnabled}
                      onClick={() => updateAppSettings({ restrictionsEnabled: !appSettings.restrictionsEnabled })}
                      className={`atv-toggle ${appSettings.restrictionsEnabled ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-white/5 border border-white/8 flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Movies Rating</span>
                      <select
                        value={appSettings.maxMovieRating}
                        onChange={(e) => updateAppSettings({ maxMovieRating: e.target.value as any })}
                        className="bg-[#2c2c2e] text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-white/15"
                      >
                        <option value="G">G</option>
                        <option value="PG">PG</option>
                        <option value="PG-13">PG-13</option>
                        <option value="R">R</option>
                        <option value="NC-17">Allow All (NC-17)</option>
                      </select>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white/5 border border-white/8 flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">TV Shows Rating</span>
                      <select
                        value={appSettings.maxTVRating}
                        onChange={(e) => updateAppSettings({ maxTVRating: e.target.value as any })}
                        className="bg-[#2c2c2e] text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-white/15"
                      >
                        <option value="TV-Y">TV-Y</option>
                        <option value="TV-PG">TV-PG</option>
                        <option value="TV-14">TV-14</option>
                        <option value="TV-MA">Allow All (TV-MA)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {settingsTab === 'advanced' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Keep Video Playback On Top</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Keep the Picture-in-Picture / Mini Player window floating above other windows.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.keepVideoOnTop}
                      onClick={() => updateAppSettings({ keepVideoOnTop: !appSettings.keepVideoOnTop })}
                      className={`atv-toggle ${appSettings.keepVideoOnTop ? 'atv-toggle--on' : ''}`}
                    >
                      <span className="atv-toggle-thumb" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Clear Play History</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Clear your watched progress bars and Up Next playback state on this device.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearPlayHistory}
                      className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                    >
                      Clear Play History
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/8">
                    <div>
                      <p className="font-semibold text-white">Reset IMovie App Settings</p>
                      <p className="text-xs text-white/55 mt-0.5">
                        Restore all Windows IMovie preferences and FeatureFlags to default.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetAppSettings}
                      className="px-3.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-semibold cursor-pointer"
                    >
                      Reset Defaults
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Dialog Footer */}
            <div className="px-6 py-3.5 border-t border-white/10 bg-[#161618] flex items-center justify-between text-xs text-white/50">
              <span>IMovie Windows App Package · x64 WinUI 3</span>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-[#0a84ff] hover:bg-[#0071e3] text-white font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMovie+ Style Trailer Modal */}
      {trailerModal.open && (
        <div
          className="atv-modal-backdrop"
          onClick={closeTrailer}
        >
          <div
            className="w-full max-w-4xl bg-[#1c1c1e] border border-white/15 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <img src="/imovie-logo.png" alt="IMovie" className="h-7 w-7 rounded-lg object-contain" />
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Official Trailer · {trailerModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeTrailer}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={getEmbedYoutube(trailerModal.url)}
                title={trailerModal.title}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

      {/* IMovie Frosted Pill Toast Notification */}
      {toastMessage && (
        <div
          className="fixed bottom-6 right-6 z-[160] max-w-sm text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-medium border border-white/15"
          style={{
            background: 'rgba(28, 28, 30, 0.94)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)'
          }}
        >
          <img src="/imovie-logo.png" alt="IMovie" className="h-4 w-auto shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}

