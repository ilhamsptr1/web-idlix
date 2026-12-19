'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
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
      { rootMargin: '360px 240px', threshold: 0.01 }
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
  const { watchlist, watchProgress, toggleWatchlist } = useApp();
  const [inView, setInView] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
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
  const prog = watchProgress[item.slug];
  const progressPercent =
    prog && prog.duration > 0 ? Math.min(98, Math.max(5, Math.round((prog.time / prog.duration) * 100))) : 0;

  const isLandscape = variant === 'landscape';
  const rawImgSrc = isLandscape ? item.backdrop || item.poster : item.poster || item.backdrop;

  const placeholderSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
    isLandscape
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#181725"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"><rect width="400" height="600" fill="#181725"/></svg>'
  )}`;
  const imgSrc = inView && rawImgSrc ? rawImgSrc : placeholderSvg;

  const handleImgError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    const step = target.dataset.fallbackStep || '0';
    if (step === '0') {
      target.dataset.fallbackStep = '1';
      const altUrl = rawImgSrc === item.poster ? item.backdrop : item.poster;
      if (altUrl && altUrl !== rawImgSrc) {
        target.src = altUrl;
        return;
      }
    }
    target.dataset.fallbackStep = '2';
    target.onerror = null;
    const safeTitle = (item.title || 'IMovie').replace(/[<>&"']/g, '').slice(0, 26);
    const w = isLandscape ? 640 : 400;
    const h = isLandscape ? 360 : 600;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e1c2e"/><stop offset="100%" stop-color="#0e0d17"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><text x="50%" y="48%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="700" font-size="20">${safeTitle}</text><text x="50%" y="57%" dominant-baseline="middle" text-anchor="middle" fill="#a1a1aa" font-family="sans-serif" font-weight="600" font-size="14">${item.year || ''}</text></svg>`;
    target.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  };

  const sizeClass =
    widthClass === 'w-full'
      ? 'cx-card--full'
      : widthClass || (isLandscape ? 'cx-card--landscape' : 'cx-card--poster');

  const formattedRank = typeof rank === 'number' ? String(rank).padStart(2, '0') : null;
  const score = item.voteAverage && Number(item.voteAverage) > 0 ? Number(item.voteAverage).toFixed(1) : null;
  const mediaLabel = item.type === 'series' ? 'TV Show' : 'Movie';

  return (
    <div
      ref={rootRef}
      className={`cx-card ${sizeClass}`}
      onMouseEnter={() => prewarmStream(item)}
    >
      <Link href={href} className="block">
        <div className={`cx-card-frame ${isLandscape ? 'cx-card-frame--landscape' : 'cx-card-frame--poster'}`}>
          {formattedRank && (
            <div className="cx-top-ribbon" aria-label={`Peringkat Top ${formattedRank}`}>
              <span className="cx-top-ribbon-label">TOP</span>
              <span className="cx-top-ribbon-num">{formattedRank}</span>
            </div>
          )}

          <img
            src={imgSrc}
            alt={item.title}
            width={isLandscape ? 640 : 400}
            height={isLandscape ? 360 : 600}
            loading="lazy"
            decoding="async"
            onError={handleImgError}
            className="cx-card-img"
          />

          {progressPercent > 0 && (
            <div className="cx-card-progress" aria-hidden="true">
              <div className="cx-card-progress-fill" style={{ width: `${progressPercent}%` }} />
            </div>
          )}
        </div>

        <div className="cx-card-caption">
          <div className="cx-card-title">{item.title}</div>
          <div className="cx-card-sub">
            {score && (
              <>
                <span className="inline-flex items-center gap-1" style={{ color: '#e4e4e7', fontWeight: 500 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="#e11d2e" aria-hidden="true">
                    <path d="M12 2 15 8.6l7 1-5 4.9 1.2 7L12 18l-6.2 3.5L7 14.5l-5-4.9 7-1z" />
                  </svg>
                  {score}
                </span>
                <span aria-hidden="true">•</span>
              </>
            )}
            {item.year ? (
              <>
                <span>{item.year}</span>
                <span aria-hidden="true">•</span>
              </>
            ) : null}
            <span>{mediaLabel}</span>
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleWatchlist(item.slug);
        }}
        aria-label={inWatchlist ? `Hapus ${item.title} dari My List` : `Simpan ${item.title} ke My List`}
        aria-pressed={inWatchlist}
        title={inWatchlist ? 'Tersimpan di My List' : 'Tambah ke My List'}
        className={`cx-card-quick-btn ${inWatchlist ? 'cx-card-quick-btn--saved' : ''}`}
        style={inWatchlist ? { backgroundColor: '#e11d2e', borderColor: '#e11d2e' } : undefined}
      >
        {inWatchlist ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
      </button>
    </div>
  );
}

const ContentCard = React.memo(ContentCardComponent);
export default ContentCard;
