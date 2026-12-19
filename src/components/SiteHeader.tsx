'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';

const HOT_NOW_LINKS = [
  { num: '01', label: 'Film Indonesia', href: '/country/indonesia' },
  { num: '02', label: 'K-Drama & Korea', href: '/country/south-korea' },
  { num: '03', label: 'Anime & Jepang', href: '/country/japan' },
  { num: '04', label: 'Top Rated IMDb', href: '/trending' },
  { num: '05', label: 'Koleksi Pilihan', href: '/featured' },
  { num: '06', label: 'Nobar (Watch Party)', href: '/watch-party' }
];

const MOVIE_GENRES = [
  { label: 'Action', href: '/genre/action', icon: 'bolt' },
  { label: 'Comedy', href: '/genre/comedy', icon: 'smile' },
  { label: 'Romance', href: '/genre/romance', icon: 'heart' },
  { label: 'Horror', href: '/genre/horror', icon: 'ghost' },
  { label: 'Drama', href: '/genre/drama', icon: 'mask' },
  { label: 'Thriller', href: '/genre/thriller', icon: 'alert' },
  { label: 'Sci-Fi', href: '/genre/sci-fi', icon: 'planet' },
  { label: 'Animation', href: '/genre/animation', icon: 'spark' }
];

const SERIES_GENRES = [
  { label: 'Drama Series', href: '/series', icon: 'mask' },
  { label: 'Action & Adventure', href: '/genre/adventure', icon: 'bolt' },
  { label: 'Comedy', href: '/genre/comedy', icon: 'smile' },
  { label: 'Crime', href: '/genre/crime', icon: 'shield' },
  { label: 'Fantasy & Sci-Fi', href: '/genre/fantasy', icon: 'planet' },
  { label: 'Mystery', href: '/genre/mystery', icon: 'lens' },
  { label: 'Animation', href: '/genre/animation', icon: 'spark' },
  { label: 'K-Drama', href: '/country/south-korea', icon: 'heart' }
];

function GenreGlyph({ kind }: { kind: string }) {
  switch (kind) {
    case 'bolt':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M13 2 3 14h8l-1 8 10-12h-8z" />
        </svg>
      );
    case 'heart':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      );
    case 'ghost':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 10h.01M15 10h.01M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z" />
        </svg>
      );
    case 'alert':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4m0 4h.01" />
        </svg>
      );
    case 'planet':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <path d="M3 15c3.5 1.5 14.5-2.5 18-6" />
        </svg>
      );
    case 'shield':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case 'lens':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      );
    case 'smile':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
        </svg>
      );
    default:
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M7 8h10M7 12h6" />
        </svg>
      );
  }
}

export default function SiteHeader() {
  const pathname = usePathname() || '/';
  const router = useRouter();

  const {
    watchlist,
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
    searchOpen,
    setSearchOpen,
    trailerModal,
    closeTrailer,
    toastMessage,
    showToast
  } = useApp();

  const [scrolled, setScrolled] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'playback' | 'files' | 'advanced'>('general');
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  const browseWrapRef = useRef<HTMLDivElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);

  // On movie/series detail routes, hide top navbar at scroll top so the floating Back/Mute controls sit cleanly on the stage.
  const isDetailStageRoute = /^\/(movie|series)\/[^/]+/.test(pathname);
  const hideHeaderAtTop = isDetailStageRoute && !scrolled && !browseOpen && !searchFocused && !mobileMenuOpen;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 28);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  useEffect(() => {
    setBrowseOpen(false);
    setMobileMenuOpen(false);
    setSearchFocused(false);
    setSearchOpen(false);
  }, [pathname, setSearchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        setBrowseOpen(false);
        setSearchFocused(false);
        setSearchOpen(false);
        setMobileMenuOpen(false);
        setSettingsModalOpen(false);
        closeTrailer();
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isEditable = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement)?.isContentEditable;
      if (e.key === '/' && !isEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (window.innerWidth >= 860 && searchInputRef.current) {
          searchInputRef.current.focus();
          setSearchFocused(true);
        } else {
          setSearchOpen(true);
          setTimeout(() => mobileSearchInputRef.current?.focus(), 60);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [setSearchOpen, setSettingsModalOpen, closeTrailer]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (browseWrapRef.current && !browseWrapRef.current.contains(target)) {
        setBrowseOpen(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setSearchResults(Array.isArray(data.results) ? data.results.slice(0, 10) : []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    addRecentSearch(q);
    if (searchResults.length > 0) {
      const first = searchResults[0];
      setSearchFocused(false);
      setSearchOpen(false);
      router.push(`/${first.type === 'series' ? 'series' : 'movie'}/${first.slug}`);
    } else {
      setSearchFocused(false);
      setSearchOpen(false);
      router.push(`/movie`);
    }
  };

  const handleInstallOrSettings = async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        setDeferredInstallPrompt(null);
      } catch {
        setSettingsModalOpen(true);
      }
    } else {
      setSettingsModalOpen(true);
    }
  };

  const getEmbedYoutube = (url: string) => {
    const m = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1` : url;
  };

  const isHome = pathname === '/';
  const isMovies = pathname === '/movie';
  const isSeries = pathname === '/series';
  const isCategory = pathname.startsWith('/genre') || pathname.startsWith('/country') || pathname.startsWith('/network');
  const isMyList = pathname.startsWith('/watchlist');

  const renderSearchPanel = () => (
    <div>
      {searching ? (
        <div className="px-3 py-4 text-xs" style={{ color: '#a1a1aa' }}>
          Mencari &ldquo;{searchQuery}&rdquo;...
        </div>
      ) : searchQuery.trim() ? (
        searchResults.length > 0 ? (
          <div className="flex flex-col gap-1">
            {searchResults.map((r) => (
              <Link
                key={r.slug}
                href={`/${r.type === 'series' ? 'series' : 'movie'}/${r.slug}`}
                onClick={() => {
                  addRecentSearch(searchQuery.trim());
                  setSearchFocused(false);
                  setSearchOpen(false);
                }}
                className="flex items-center gap-3 p-2 rounded-lg transition-colors"
                style={{ backgroundColor: 'transparent' }}
              >
                <img
                  src={r.poster || r.backdrop || '/imovie-logo.png'}
                  alt={r.title}
                  width={40}
                  height={58}
                  className="rounded object-cover shrink-0"
                  style={{ width: 40, height: 58, backgroundColor: '#181725' }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{r.title}</p>
                  <p className="text-xs mt-0.5 flex items-center gap-1.5" style={{ color: '#a1a1aa' }}>
                    <span className="inline-flex items-center gap-1 text-white font-medium">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="#e11d2e" aria-hidden="true">
                        <path d="M12 2 15 8.6l7 1-5 4.9 1.2 7L12 18l-6.2 3.5L7 14.5l-5-4.9 7-1z" />
                      </svg>
                      {r.voteAverage || '7.5'}
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>{r.year}</span>
                    <span aria-hidden="true">•</span>
                    <span>{r.type === 'series' ? 'TV Show' : 'Movie'}</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="px-3 py-5 text-center text-xs" style={{ color: '#a1a1aa' }}>
            Tidak ditemukan judul untuk &ldquo;{searchQuery}&rdquo;. Coba kata kunci lain atau buka menu Browse.
          </div>
        )
      ) : recentSearches.length > 0 ? (
        <div className="p-2">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: '#a1a1aa' }}>
              Pencarian Terakhir
            </span>
            <button
              type="button"
              onClick={clearRecentSearches}
              className="text-[11px] font-semibold text-white/70 hover:text-white"
            >
              Hapus
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recentSearches.slice(0, 6).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSearchQuery(term)}
                className="px-2.5 py-1 rounded-full text-xs border border-white/10 bg-white/5 text-white hover:bg-white/10"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="px-3 py-3 text-xs" style={{ color: '#a1a1aa' }}>
          Ketik judul film, series, anime, atau film Indonesia.
        </div>
      )}
    </div>
  );

  return (
    <>
      <header
        className={`cx-header ${scrolled || browseOpen || searchFocused ? 'cx-header--scrolled' : ''} ${
          hideHeaderAtTop ? 'cx-header--hidden' : ''
        }`}
      >
        <div className="cx-container cx-header-inner">
          <Link href="/" aria-label="IMovie beranda" className="cx-brand">
            <img
              src="/imovie-logo.png"
              alt=""
              width={36}
              height={32}
              className="cx-brand-logo"
            />
            <span className="cx-brand-text">IMovie</span>
          </Link>

          <nav aria-label="Navigasi utama" className="cx-nav">
            <Link
              href="/"
              aria-current={isHome ? 'page' : undefined}
              className="cx-nav-link"
            >
              <span>HOME</span>
              <span aria-hidden="true" className="cx-nav-indicator" />
            </Link>

            <div ref={browseWrapRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={browseOpen}
                onClick={() => setBrowseOpen((prev) => !prev)}
                className={`cx-nav-link ${browseOpen ? 'cx-nav-link--active' : ''}`}
              >
                <span>BROWSE</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{
                    transform: browseOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 180ms ease'
                  }}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {browseOpen && (
                <div role="menu" aria-label="Jelajahi kategori" className="cx-megamenu">
                  <div aria-hidden="true" className="cx-megamenu-topline" />
                  <div className="cx-megamenu-grid">
                    <div className="cx-megamenu-hot">
                      <div className="cx-megamenu-eyebrow">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4-1 3 1 4 2 4-2-4 1-6 1-10z" />
                        </svg>
                        <span>HOT NOW</span>
                        <span className="ml-auto" style={{ color: '#a1a1aa', fontSize: '10px' }}>
                          2026
                        </span>
                      </div>
                      <ul className="cx-hot-list">
                        {HOT_NOW_LINKS.map((item) => (
                          <li key={item.num}>
                            <Link
                              href={item.href}
                              role="menuitem"
                              onClick={() => setBrowseOpen(false)}
                              className="cx-hot-link"
                            >
                              <span className="cx-hot-num">{item.num}</span>
                              <span>{item.label}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="cx-megamenu-right">
                      <div>
                        <div className="cx-megamenu-sec-head">
                          <span className="cx-megamenu-sec-title">MOVIES</span>
                          <span aria-hidden="true" className="cx-megamenu-sec-line" />
                          <Link
                            href="/movie"
                            onClick={() => setBrowseOpen(false)}
                            className="cx-megamenu-seeall"
                          >
                            SEE ALL
                          </Link>
                        </div>
                        <div className="cx-megamenu-cat-grid">
                          {MOVIE_GENRES.map((g) => (
                            <Link
                              key={`m-${g.label}`}
                              href={g.href}
                              role="menuitem"
                              onClick={() => setBrowseOpen(false)}
                              className="cx-megamenu-cat-link"
                            >
                              <span className="cx-megamenu-cat-icon">
                                <GenreGlyph kind={g.icon} />
                              </span>
                              <span>{g.label}</span>
                            </Link>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="cx-megamenu-sec-head">
                          <span className="cx-megamenu-sec-title">SERIES</span>
                          <span aria-hidden="true" className="cx-megamenu-sec-line" />
                          <Link
                            href="/series"
                            onClick={() => setBrowseOpen(false)}
                            className="cx-megamenu-seeall"
                          >
                            SEE ALL
                          </Link>
                        </div>
                        <div className="cx-megamenu-cat-grid">
                          {SERIES_GENRES.map((g) => (
                            <Link
                              key={`s-${g.label}`}
                              href={g.href}
                              role="menuitem"
                              onClick={() => setBrowseOpen(false)}
                              className="cx-megamenu-cat-link"
                            >
                              <span className="cx-megamenu-cat-icon">
                                <GenreGlyph kind={g.icon} />
                              </span>
                              <span>{g.label}</span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="cx-megamenu-footer">
                    <span>SUB INDO &amp; FULL HD</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span>PRESS</span>
                      <kbd className="cx-kbd">ESC</kbd>
                      <span>TO CLOSE</span>
                    </span>
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/movie"
              aria-current={isMovies ? 'page' : undefined}
              className="cx-nav-link"
            >
              <span>MOVIES</span>
              <span aria-hidden="true" className="cx-nav-indicator" />
            </Link>

            <Link
              href="/series"
              aria-current={isSeries ? 'page' : undefined}
              className="cx-nav-link"
            >
              <span>SERIES</span>
              <span aria-hidden="true" className="cx-nav-indicator" />
            </Link>

            <Link
              href="/genre"
              aria-current={isCategory ? 'page' : undefined}
              className="cx-nav-link"
            >
              <span>CATEGORY</span>
              <span aria-hidden="true" className="cx-nav-indicator" />
            </Link>

            <Link
              href="/watchlist"
              aria-current={isMyList ? 'page' : undefined}
              className="cx-nav-link"
            >
              <span>MY LIST</span>
              {watchlist.length > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: '#e11d2e', letterSpacing: 'normal' }}
                >
                  {watchlist.length}
                </span>
              )}
              <span aria-hidden="true" className="cx-nav-indicator" />
            </Link>
          </nav>

          <div className="cx-header-actions">
            <Link
              href="/watch-party"
              className="cx-pill-btn"
              title="Nobar Watch Party"
              aria-label="Nobar Watch Party"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a3aaff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span className="cx-pill-label">Watch Party</span>
            </Link>

            <button
              type="button"
              onClick={handleInstallOrSettings}
              className="cx-pill-btn cx-pill-btn--accent"
              aria-label={deferredInstallPrompt ? 'Install IMovie App' : 'Pengaturan Pemutar'}
              title={deferredInstallPrompt ? 'Install IMovie App' : 'Pengaturan Pemutar'}
            >
              {deferredInstallPrompt ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e11d2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e11d2e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              )}
              <span className="cx-pill-label">{deferredInstallPrompt ? 'Install App' : 'Settings'}</span>
            </button>

            <div ref={searchWrapRef} className="cx-search-wrap">
              <form onSubmit={handleSearchSubmit} className="cx-search-form" role="search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4d4d8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <label
                  htmlFor="cx-desktop-search"
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#a1a1aa',
                    flexShrink: 0
                  }}
                >
                  Cari
                </label>
                <input
                  id="cx-desktop-search"
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Film, series..."
                  className="cx-search-input"
                  autoComplete="off"
                />
                <kbd aria-hidden="true" className="cx-kbd">/</kbd>
              </form>

              {searchFocused && (
                <div className="cx-search-dropdown">
                  {renderSearchPanel()}
                </div>
              )}
            </div>

            <div className="cx-mobile-actions">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(true);
                  setTimeout(() => mobileSearchInputRef.current?.focus(), 60);
                }}
                className="cx-icon-btn"
                aria-label="Cari film dan serial"
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </button>

              <Link
                href="/watchlist"
                className="cx-icon-btn"
                aria-label="My List"
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 4h12v17l-6-4-6 4z" />
                </svg>
              </Link>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="cx-icon-btn"
                aria-label="Buka menu navigasi"
                aria-expanded={mobileMenuOpen}
              >
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Search Modal */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pencarian film dan serial"
          className="fixed inset-0 p-4 flex flex-col"
          style={{ backgroundColor: 'rgba(10, 9, 18, 0.96)', zIndex: 145 }}
        >
          <div className="flex items-center gap-2 mb-4">
            <form onSubmit={handleSearchSubmit} className="cx-search-form flex-1" role="search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4d4d8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <label
                htmlFor="cx-mobile-search"
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: '#a1a1aa',
                  flexShrink: 0
                }}
              >
                Cari
              </label>
              <input
                id="cx-mobile-search"
                ref={mobileSearchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Film, series, anime..."
                className="cx-search-input"
                autoComplete="off"
              />
            </form>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="cx-icon-btn"
              aria-label="Tutup pencarian"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto rounded-xl border border-white/10 p-2" style={{ backgroundColor: '#12111c' }}>
            {renderSearchPanel()}
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <>
          <div
            className="cx-drawer-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="cx-drawer"
          >
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="cx-brand"
              >
                <img src="/imovie-logo.png" alt="" width={28} height={28} className="cx-brand-logo" />
                <span className="text-lg font-extrabold text-white">IMovie</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="cx-icon-btn"
                aria-label="Tutup menu"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav aria-label="Menu mobile" className="flex flex-col gap-1">
              {[
                { href: '/', label: 'HOME' },
                { href: '/movie', label: 'MOVIES' },
                { href: '/series', label: 'SERIES' },
                { href: '/genre', label: 'CATEGORIES' },
                { href: '/country/indonesia', label: 'FILM INDONESIA' },
                { href: '/country/south-korea', label: 'K-DRAMA' },
                { href: '/watchlist', label: `MY LIST${watchlist.length ? ` (${watchlist.length})` : ''}` },
                { href: '/watch-party', label: 'WATCH PARTY' },
                { href: '/trending', label: 'TOP RATED' }
              ].map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between px-3.5 py-3 rounded-lg text-xs font-bold tracking-[0.16em] uppercase transition-colors"
                    style={{
                      minHeight: 44,
                      backgroundColor: active ? 'rgba(225, 29, 46, 0.14)' : 'transparent',
                      color: active ? '#ffffff' : '#d4d4d8',
                      borderLeft: active ? '3px solid #e11d2e' : '3px solid transparent'
                    }}
                  >
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-auto pt-6 border-t border-white/10 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSettingsModalOpen(true);
                }}
                className="w-full py-3 px-4 rounded-lg border border-white/15 bg-white/5 text-xs font-bold uppercase tracking-[0.14em] text-white text-left"
                style={{ minHeight: 44 }}
              >
                Pengaturan Pemutar
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Player & App Preferences Modal */}
      {settingsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan IMovie"
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.78)', zIndex: 155 }}
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-white/12 overflow-hidden shadow-2xl"
            style={{ backgroundColor: '#12111c' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="cx-accent-bar" aria-hidden="true" />
                <h2 className="text-base font-bold text-white">Pengaturan Pemutar &amp; Subtitle</h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="cx-icon-btn"
                aria-label="Tutup pengaturan"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex gap-2 px-5 pt-4 flex-wrap">
              {(
                [
                  { id: 'general', label: 'Umum' },
                  { id: 'playback', label: 'Subtitle & Kualitas' },
                  { id: 'files', label: 'Simpanan' },
                  { id: 'advanced', label: 'Riwayat' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSettingsTab(tab.id)}
                  className={`cx-sort-pill ${settingsTab === tab.id ? 'cx-sort-pill--active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto text-sm">
              {settingsTab === 'general' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10">
                    <div>
                      <p className="font-semibold text-white">Putar Episode Berikutnya Otomatis</p>
                      <p className="text-xs mt-0.5" style={{ color: '#a1a1aa' }}>
                        Lanjutkan ke episode selanjutnya saat menonton serial TV.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Putar episode berikutnya otomatis"
                      aria-checked={appSettings.playNextEpisode}
                      onClick={() => updateAppSettings({ playNextEpisode: !appSettings.playNextEpisode })}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold border"
                      style={{
                        backgroundColor: appSettings.playNextEpisode ? '#e11d2e' : 'rgba(255,255,255,0.06)',
                        borderColor: appSettings.playNextEpisode ? '#e11d2e' : 'rgba(255,255,255,0.15)',
                        color: '#ffffff'
                      }}
                    >
                      {appSettings.playNextEpisode ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                </div>
              )}

              {settingsTab === 'playback' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10 gap-3">
                    <label htmlFor="cx-quality-select" className="font-semibold text-white">
                      Kualitas Streaming Utama
                    </label>
                    <select
                      id="cx-quality-select"
                      value={appSettings.streamingQuality}
                      onChange={(e) => updateAppSettings({ streamingQuality: e.target.value as any })}
                      className="px-3 py-2 rounded-lg border border-white/15 text-xs font-semibold text-white"
                      style={{ backgroundColor: '#181725' }}
                    >
                      <option value="4K">4K Ultra HD</option>
                      <option value="1080p">1080p Full HD</option>
                      <option value="720p">720p Hemat Data</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10 gap-3">
                    <label htmlFor="cx-substyle-select" className="font-semibold text-white">
                      Gaya Tampilan Subtitle HUD
                    </label>
                    <select
                      id="cx-substyle-select"
                      value={appSettings.subtitleStyleProfile}
                      onChange={(e) => updateAppSettings({ subtitleStyleProfile: e.target.value as any })}
                      className="px-3 py-2 rounded-lg border border-white/15 text-xs font-semibold text-white"
                      style={{ backgroundColor: '#181725' }}
                    >
                      <option value="semi-transparent">Kotak Semi-Transparan</option>
                      <option value="transparent">Tanpa Latar</option>
                      <option value="classic">Kotak Hitam Klasik</option>
                      <option value="large-text">Teks Kuning Besar</option>
                      <option value="outline">Teks Garis Tepi</option>
                    </select>
                  </div>
                </div>
              )}

              {settingsTab === 'files' && (
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">Daftar Simpanan Offline</p>
                    <p className="text-xs mt-0.5" style={{ color: '#a1a1aa' }}>
                      Tersimpan di perangkat ini: <strong className="text-white">{downloadedSlugs.length}</strong> judul
                    </p>
                  </div>
                  <Link
                    href="/watchlist?tab=downloaded"
                    onClick={() => setSettingsModalOpen(false)}
                    className="cx-sort-pill cx-sort-pill--active"
                  >
                    Buka My List
                  </Link>
                </div>
              )}

              {settingsTab === 'advanced' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10 gap-3">
                    <div>
                      <p className="font-semibold text-white">Bersihkan Riwayat Tontonan</p>
                      <p className="text-xs mt-0.5" style={{ color: '#a1a1aa' }}>
                        Menghapus posisi detik terakhir dan episode terakhir di browser ini.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        clearPlayHistory();
                        showToast('Riwayat tontonan dibersihkan');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
                    >
                      Bersihkan
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/5 border border-white/10 gap-3">
                    <div>
                      <p className="font-semibold text-white">Reset Pengaturan</p>
                      <p className="text-xs mt-0.5" style={{ color: '#a1a1aa' }}>
                        Kembalikan semua pengaturan pemutar ke bawaan awal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetAppSettings();
                        showToast('Pengaturan dikembalikan ke bawaan');
                      }}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: '#b91c1c' }}
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-end" style={{ backgroundColor: '#0e0d17' }}>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="cx-sort-pill cx-sort-pill--active"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trailer Modal */}
      {trailerModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Trailer ${trailerModal.title}`}
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.84)', zIndex: 155 }}
          onClick={closeTrailer}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-white/15 overflow-hidden shadow-2xl"
            style={{ backgroundColor: '#12111c' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="cx-accent-bar" aria-hidden="true" />
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Official Trailer · {trailerModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeTrailer}
                className="cx-icon-btn"
                aria-label="Tutup trailer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={getEmbedYoutube(trailerModal.url)}
                title={`Trailer ${trailerModal.title}`}
                width={960}
                height={540}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed max-w-sm text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-medium border border-white/15"
          style={{ backgroundColor: '#141322', bottom: '20px', right: '20px', zIndex: 160 }}
        >
          <span className="cx-accent-bar" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}
