'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';

interface ContentCardProps {
  item: CatalogItem;
  rank?: number;
  widthClass?: string;
  variant?: 'poster' | 'landscape';
}

const observerCallbacks = new WeakMap<Element, () => void>();
let sharedObserver: IntersectionObserver | null = null;
const prewarmedImdbSet = new Set<string>();

function prewarmStream(item: CatalogItem) {
  const imdb = item.imdbId;
  if (!imdb || !imdb.startsWith('tt') || prewarmedImdbSet.has(imdb)) return;
  prewarmedImdbSet.add(imdb);
  const t = item.type === 'series' ? 'tv' : 'movie';
  fetch(`/api/clean-embed?imdb=${encodeURIComponent(imdb)}&type=${t}&s=1&e=1&warm=1`).catch(() => {});
}

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return null;
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const cb = observerCallbacks.get(entry.target);
            if (cb) {
              observerCallbacks.delete(entry.target);
              sharedObserver?.unobserve(entry.target);
              cb();
            }
          }
        }
      },
      { rootMargin: '320px 220px', threshold: 0.01 }
    );
  }
  return sharedObserver;
}

function ContentCardComponent({
  item,
  rank,
  widthClass,
  variant = 'poster'
}: ContentCardProps) {
  const router = useRouter();
  const {
    watchlist,
    favourites,
    downloadedSlugs,
    watchedSlugs,
    watchProgress,
    toggleWatchlist,
    toggleFavourite,
    toggleDownload,
    toggleWatched,
    openTrailer
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const [inView, setInView] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = menuRef.current;
    if (!el || inView) return;
    const obs = getSharedObserver();
    if (!obs) {
      setInView(true);
      return;
    }
    observerCallbacks.set(el, () => setInView(true));
    obs.observe(el);
    return () => {
      observerCallbacks.delete(el);
      obs.unobserve(el);
    };
  }, [inView]);

  const href = `/${item.type === 'series' ? 'series' : 'movie'}/${item.slug}`;
  const inWatchlist = watchlist.includes(item.slug);
  const inFavourites = favourites.includes(item.slug);
  const isDownloaded = downloadedSlugs.includes(item.slug);
  const isWatched = watchedSlugs.includes(item.slug);
  const prog = watchProgress[item.slug];
  const progressPercent =
    prog && prog.duration > 0 ? Math.min(98, Math.max(5, Math.round((prog.time / prog.duration) * 100))) : 0;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const isOrdinal = typeof rank === 'number';

  const defaultWidth = isOrdinal
    ? 'atv-card-ordinal'
    : variant === 'landscape'
      ? 'atv-card-landscape'
      : 'atv-card-poster';

  const cardWidth = widthClass === 'w-full' ? 'atv-card-full' : widthClass || defaultWidth;
  const rawImgSrc =
    variant === 'landscape' && !isOrdinal ? item.backdrop || item.poster : item.poster || item.backdrop;
  const placeholderSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"><rect width="400" height="600" fill="#181a24"/></svg>`
  )}`;
  const imgSrc = inView ? rawImgSrc : placeholderSvg;

  const handleImgError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    const step = target.dataset.fallbackStep || '0';
    if (step === '0' && rawImgSrc) {
      target.dataset.fallbackStep = '1';
      setTimeout(() => {
        if (target) {
          target.src = rawImgSrc.includes('?') ? `${rawImgSrc}&retry=1` : `${rawImgSrc}?retry=1`;
        }
      }, 350);
      return;
    }
    if (step === '1') {
      target.dataset.fallbackStep = '2';
      const altUrl = rawImgSrc === item.poster ? item.backdrop : item.poster;
      if (altUrl && altUrl !== rawImgSrc) {
        target.src = altUrl;
        return;
      }
    }
    target.dataset.fallbackStep = '3';
    target.onerror = null;
    const safeTitle = (item.title || 'IMovie').replace(/[<>&"']/g, '').slice(0, 26);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e2436"/><stop offset="100%" stop-color="#0f111a"/></linearGradient></defs><rect width="400" height="600" fill="url(#g)"/><text x="50%" y="48%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="700" font-size="22" opacity="0.85">${safeTitle}</text><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="#47a1ff" font-family="sans-serif" font-weight="600" font-size="16" opacity="0.8">${item.year || ''}</text></svg>`;
    target.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  };

  const renderContextMenu = () => {
    if (!menuOpen) return null;
    return (
      <div
        className="atv-context-menu"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            router.push(`${href}#player-section`);
          }}
          className="atv-context-item"
        >
           <span>▶</span>
           <span>{item.type === 'series' ? 'Tonton Episode 1' : 'Tonton Film'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleWatchlist(item.slug);
            setMenuOpen(false);
          }}
          className="atv-context-item"
        >
           <span>{inWatchlist ? '✓' : '+'}</span>
           <span>{inWatchlist ? 'Hapus dari Watchlist' : 'Tambah ke Watchlist'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleDownload(item.slug);
            setMenuOpen(false);
          }}
          className="atv-context-item"
        >
           <span>{isDownloaded ? '✓' : '↓'}</span>
           <span>{isDownloaded ? 'Hapus dari Offline' : 'Simpan Offline'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleWatched(item.slug);
            setMenuOpen(false);
          }}
          className="atv-context-item"
        >
           <span>{isWatched ? '○' : '✓'}</span>
           <span>{isWatched ? 'Tandai Belum Ditonton' : 'Tandai Sudah Ditonton'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleFavourite(item.slug);
            setMenuOpen(false);
          }}
          className="atv-context-item"
        >
           <span>{inFavourites ? '♥' : '♡'}</span>
           <span>{inFavourites ? 'Hapus dari Favorit' : 'Tambah ke Favorit'}</span>
        </button>

        {item.trailerUrl && (
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              openTrailer(item.title, item.trailerUrl);
            }}
            className="atv-context-item"
          >
             <span>▷</span>
             <span>Lihat Trailer</span>
          </button>
        )}
      </div>
    );
  };

  /* ========================================================================
     1. OrdinalLockupView.xaml (Top 10 Ranked Cards: CornerRadius=19)
        Rank number (40px vertical gradient) is inside the Top-Left of the card!
     ======================================================================== */
  if (isOrdinal) {
    return (
      <div
        ref={menuRef}
        onPointerDown={() => prewarmStream(item)}
        className={`group relative block flex-shrink-0 ${cardWidth}`}
      >
        <div className="relative">
          <Link className="atv-lockup atv-ordinal-lockup block" draggable={false} href={href}>
            <div className="relative w-full overflow-hidden bg-[#1c1c1e]" style={{ aspectRatio: '2 / 3' }}>
              <img
                alt={item.title}
                className="absolute inset-0 w-full h-full object-cover"
                decoding="async"
                draggable={false}
                src={imgSrc}
                onError={handleImgError}
              />

              {/* NumberBkgGradient (OrdinalLockupView.xaml Top-Left Protection Gradient) */}
              <div
                className="absolute inset-x-0 top-0 h-24 pointer-events-none"
                style={{
                  background: 'linear-gradient(180deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 100%)'
                }}
              />

              {/* Top-Left Ordinal Rank Number (FontSize="40" FontWeight="Bold" Gradient) */}
              <div className="absolute top-1.5 left-4 z-10 pointer-events-none select-none">
                <span className="atv-ordinal-number">{rank}</span>
              </div>

              {/* BottomGradient (OrdinalLockupView.xaml Centered Title & Genre) */}
              <div
                className="absolute inset-x-0 bottom-0 h-32 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.75) 55%, rgba(0,0,0,0.96) 100%)'
                }}
              />

              <div className="absolute inset-x-3 bottom-3 z-10 text-center pointer-events-none">
                <p className="text-xs sm:text-sm font-bold text-white truncate drop-shadow-md">{item.title}</p>
                <p className="text-[11px] text-white/65 truncate">
                  {item.genres?.slice(0, 2).join(' · ') || 'IMovie+'}
                </p>
              </div>
            </div>
          </Link>

          {/* EllipsisContextMenuButton (•••) on Hover */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
             title="Opsi lainnya"
             aria-label="Opsi lainnya"
             className="absolute bottom-2.5 right-2.5 z-20 atv-liquid-mini-btn md:opacity-0 md:group-hover:opacity-100 transition-opacity"
          >
            •••
          </button>

          {renderContextMenu()}
        </div>
      </div>
    );
  }

  /* ========================================================================
     2. LockupViewTemplate_chin & UpNextLockupView.xaml (16:9 Landscape Chin)
     ======================================================================== */
  if (variant === 'landscape') {
    return (
      <div
        ref={menuRef}
        onPointerDown={() => prewarmStream(item)}
        className={`group relative block flex-shrink-0 ${cardWidth}`}
      >
        <div className="relative">
          <div className="atv-lockup overflow-hidden">
            <Link draggable={false} href={href} className="block relative w-full bg-[#1c1c1e]" style={{ aspectRatio: '16 / 9' }}>
              <img
                alt={item.title}
                className="absolute inset-0 w-full h-full object-cover"
                decoding="async"
                draggable={false}
                src={imgSrc}
                onError={handleImgError}
              />

               {isDownloaded && (
                 <span className="absolute top-2.5 right-2.5 z-10 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-bold text-[#47a1ff] border border-white/15">
                   Offline
                 </span>
               )}

              {/* Hover Play Overlay (UnifiedOverlayView) */}
              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center pointer-events-none">
                <span className="atv-liquid-play-orb">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5">
                    <path d="M6 4l15 8-15 8V4z" />
                  </svg>
                </span>
              </div>

              {/* PlaybackStatusView Progress Bar at Bottom of 16:9 Artwork */}
              {progressPercent > 0 && (
                <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25 z-10">
                  <div className="h-full bg-[#0a84ff]" style={{ width: `${progressPercent}%` }} />
                </div>
              )}
            </Link>

            {/* LockupViewTemplate_chin Bottom Chin Bar with EllipsisContextMenuButton */}
            <div className="atv-chin-bar">
              <Link href={href} className="min-w-0 flex-1">
                <p className="text-xs sm:text-[13px] font-semibold text-white truncate">{item.title}</p>
                <p className="text-[11px] text-white/55 truncate mt-0.5">
                   {progressPercent > 0
                     ? `Lanjutkan (${progressPercent}%) · ${item.year}`
                     : `${item.type === 'series' ? 'Series' : 'Film'} · ${item.genres?.[0] || 'Drama'} · ${item.year}`}
                </p>
              </Link>

               <div className="flex items-center gap-1 shrink-0">
                 <button
                   type="button"
                   onClick={(e) => {
                     e.preventDefault();
                     e.stopPropagation();
                     setMenuOpen((v) => !v);
                   }}
                   title="Opsi lainnya"
                   aria-label="Opsi lainnya"
                   className="atv-liquid-mini-btn"
                 >
                   •••
                 </button>
              </div>
            </div>
          </div>

          {renderContextMenu()}
        </div>
      </div>
    );
  }

  /* ========================================================================
     3. LockupViewTemplate_tall (2:3 Vertical Poster Lockup)
     ======================================================================== */
  return (
    <div
      ref={menuRef}
      onPointerDown={() => prewarmStream(item)}
      className={`group relative block flex-shrink-0 ${cardWidth}`}
    >
      <div className="relative">
        <Link className="atv-lockup block" draggable={false} href={href}>
          <div className="relative w-full overflow-hidden bg-[#1c1c1e]" style={{ aspectRatio: '2 / 3' }}>
            <img
              alt={item.title}
              className="absolute inset-0 w-full h-full object-cover"
              decoding="async"
              draggable={false}
              src={imgSrc}
              onError={handleImgError}
            />

             {isDownloaded && (
               <span className="absolute top-2 right-2 z-10 w-5 h-5 rounded-full bg-[#0a84ff] text-white text-[9px] font-bold flex items-center justify-center shadow">
                 ↓
               </span>
             )}

            {/* Hover Play Indicator */}
            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center pointer-events-none">
              <span className="atv-liquid-play-orb">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5">
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
              </span>
            </div>

            {/* Progress Bar if in WatchProgress */}
            {progressPercent > 0 && (
              <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25 z-10">
                <div className="h-full bg-[#0a84ff]" style={{ width: `${progressPercent}%` }} />
              </div>
            )}
          </div>
        </Link>

        {/* Minimal card action: keep only the overflow menu visible on demand */}
        <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            title="Opsi lainnya"
            aria-label="Opsi lainnya"
            className="atv-liquid-mini-btn"
          >
            •••
          </button>
        </div>

        {renderContextMenu()}
      </div>

      {/* Below-Poster Metadata */}
      <div className="mt-2.5 px-0.5">
        <Link
          href={href}
          className="block text-xs sm:text-[13px] font-semibold text-white/95 truncate group-hover:text-[#47a1ff] transition-colors"
        >
          {item.title}
        </Link>
        <p className="text-[11px] text-white/55 truncate mt-0.5 flex items-center gap-1">
          <span>{item.year}</span>
          <span>·</span>
           <span className="truncate">{item.genres?.[0] || 'Film'}</span>
          <span>·</span>
          <span className="text-[#ffd60a] font-semibold shrink-0">★ {item.voteAverage}</span>
        </p>
      </div>
    </div>
  );
}

const ContentCard = React.memo(ContentCardComponent);
export default ContentCard;
