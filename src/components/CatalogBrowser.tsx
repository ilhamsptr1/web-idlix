'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import ContentCard from './ContentCard';
import ServiceStrip from './ServiceStrip';

interface CatalogBrowserProps {
  title: string;
  subtitle: string;
  items: CatalogItem[];
  totalCatalogCount?: number;
  defaultType?: 'all' | 'movie' | 'series';
  filterChips?: string[];
  filterKey?: 'genre' | 'country' | 'year' | 'network';
  initialChip?: string;
}

const DEFAULT_GENRE_CHIPS = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Thriller'
];

const ERA_OPTIONS = [
  { id: 'all', label: 'All Eras' },
  { id: '2020s', label: '2020s' },
  { id: '2010s', label: '2010s' },
  { id: '2000s', label: '2000s' },
  { id: '1990s', label: '1990s' }
] as const;

export default function CatalogBrowser({
  title,
  subtitle,
  items,
  totalCatalogCount,
  defaultType = 'all',
  filterChips = [],
  filterKey,
  initialChip = 'All'
}: CatalogBrowserProps) {
  const activeFilterKey = filterKey || 'genre';
  const activeChips = filterChips.length > 0 ? filterChips : DEFAULT_GENRE_CHIPS;

  const isCategoryView =
    activeFilterKey === 'genre' &&
    defaultType === 'all' &&
    (title.toLowerCase().includes('genre') || title.toLowerCase().includes('categor'));

  const [selectedChip, setSelectedChip] = useState<string>(initialChip);
  const [selectedEra, setSelectedEra] = useState<'all' | '1990s' | '2000s' | '2010s' | '2020s'>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'year' | 'rating'>('popular');
  const [query, setQuery] = useState('');
  const [extraItems, setExtraItems] = useState<CatalogItem[]>([]);
  const [serverTotal, setServerTotal] = useState<number | null>(totalCatalogCount || null);
  const [visibleCount, setVisibleCount] = useState<number>(isCategoryView ? 24 : 30);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [skipOffset, setSkipOffset] = useState<number>(60);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const chipParam = params.get('chip');
      if (chipParam) {
        setSelectedChip(chipParam);
      }
      const eraParam = params.get('era');
      if (eraParam === '1990s' || eraParam === '2000s' || eraParam === '2010s' || eraParam === '2020s') {
        setSelectedEra(eraParam);
      }
      const yearParam = params.get('y');
      if (yearParam && activeFilterKey === 'year') {
        setSelectedChip(yearParam);
      }
    } catch {
      // Ignore malformed query parameters in non-browser contexts
    }
  }, [activeFilterKey]);

  const allItems = useMemo(() => {
    const map = new Map<string, CatalogItem>();
    for (const it of items) {
      if (!map.has(it.slug)) map.set(it.slug, it);
    }
    for (const it of extraItems) {
      if (!map.has(it.slug)) map.set(it.slug, it);
    }
    return [...map.values()];
  }, [items, extraItems]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingMore(true);
      setFetchError(null);
      try {
        const typesToQuery =
          defaultType === 'all' ? (['movie', 'series'] as const) : ([defaultType] as const);
        const fetched: CatalogItem[] = [];
        for (const t of typesToQuery) {
          const res = await fetch(`/api/catalog?type=${t}&search=${encodeURIComponent(q)}`);
          if (!res.ok) throw new Error('Gagal memuat hasil pencarian katalog.');
          const data = await res.json();
          if (Array.isArray(data.items)) fetched.push(...data.items);
        }
        if (!cancelled && fetched.length > 0) {
          setExtraItems((prev) => [...prev, ...fetched]);
        }
      } catch {
        if (!cancelled) setFetchError('Koneksi katalog sedang sibuk. Menampilkan data lokal yang tersedia.');
      } finally {
        if (!cancelled) setLoadingMore(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, defaultType]);

  useEffect(() => {
    if (selectedChip === 'All' && selectedEra === 'all') {
      if (totalCatalogCount) setServerTotal(totalCatalogCount);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingMore(true);
      setFetchError(null);
      try {
        const params = new URLSearchParams();
        params.set('type', defaultType);
        params.set('limit', '120');
        if (selectedEra !== 'all') params.set('era', selectedEra);
        if (selectedChip !== 'All') {
          params.set(activeFilterKey, selectedChip);
        }
        const res = await fetch(`/api/catalog?${params.toString()}`);
        if (!res.ok) throw new Error('Gagal memuat filter katalog.');
        const data = await res.json();
        if (!cancelled) {
          if (Array.isArray(data.items)) {
            setExtraItems((prev) => [...prev, ...data.items]);
          }
          if (typeof data.total === 'number') {
            setServerTotal(data.total);
          }
        }
      } catch {
        if (!cancelled) setFetchError('Gagal memuat tambahan katalog dari server.');
      } finally {
        if (!cancelled) setLoadingMore(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedChip, selectedEra, activeFilterKey, defaultType, totalCatalogCount]);

  const filtered = useMemo(() => {
    return allItems
      .filter((it) => {
        if (defaultType !== 'all' && it.type !== defaultType) return false;
        if (query.trim() && !it.title.toLowerCase().includes(query.toLowerCase())) return false;
        if (selectedEra === '1990s' && (it.year < 1990 || it.year > 1999)) return false;
        if (selectedEra === '2000s' && (it.year < 2000 || it.year > 2009)) return false;
        if (selectedEra === '2010s' && (it.year < 2010 || it.year > 2019)) return false;
        if (selectedEra === '2020s' && (it.year < 2020 || it.year > 2026)) return false;
        if (selectedChip !== 'All') {
          if (activeFilterKey === 'genre') {
            return it.genres.some((g) => g.toLowerCase() === selectedChip.toLowerCase());
          }
          if (activeFilterKey === 'country') {
            const c = (it.country || '').toLowerCase();
            if (selectedChip.toLowerCase() === 'indonesia') {
              return c === 'indonesia' || c === 'id' || it.originalLanguage === 'id';
            }
            return c === selectedChip.toLowerCase();
          }
          if (activeFilterKey === 'year') {
            return String(it.year) === selectedChip;
          }
          if (activeFilterKey === 'network') {
            return (it.network || '').toLowerCase().includes(selectedChip.toLowerCase());
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return parseFloat(b.voteAverage) - parseFloat(a.voteAverage);
        if (sortBy === 'year') return b.year - a.year;
        return 0;
      });
  }, [allItems, defaultType, query, selectedEra, selectedChip, activeFilterKey, sortBy]);

  const handleLoadMore = async () => {
    setVisibleCount((prev) => prev + (isCategoryView ? 24 : 36));
    setLoadingMore(true);
    setFetchError(null);
    try {
      const targetType = defaultType === 'series' ? 'series' : 'movie';
      const extraFilter =
        selectedChip !== 'All'
          ? `&${encodeURIComponent(activeFilterKey)}=${encodeURIComponent(selectedChip)}`
          : '';
      const res = await fetch(`/api/catalog?type=${targetType}&skip=${skipOffset}${extraFilter}`);
      if (!res.ok) throw new Error('Gagal memuat halaman berikutnya.');
      const data = await res.json();
      if (Array.isArray(data.items) && data.items.length > 0) {
        setExtraItems((prev) => [...prev, ...data.items]);
      }
      setSkipOffset((prev) => prev + 50);
    } catch {
      setFetchError('Tidak dapat memuat judul tambahan saat ini. Silakan coba lagi.');
    } finally {
      setLoadingMore(false);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setSelectedChip('All');
    setSelectedEra('all');
    setSortBy('popular');
    setFetchError(null);
  };

  const displayedItems = filtered.slice(0, visibleCount);
  const spotlightItem = useMemo(() => {
    return (
      filtered.find((it) => Boolean(it.backdrop)) ||
      filtered[0] ||
      allItems.find((it) => Boolean(it.backdrop)) ||
      allItems[0] ||
      null
    );
  }, [filtered, allItems]);

  const totalAvailable = query.trim()
    ? filtered.length
    : Math.max(filtered.length, serverTotal || 0);

  const sectionHeadingLabel = useMemo(() => {
    if (defaultType === 'movie' && selectedChip === 'All') return 'All Movies';
    if (defaultType === 'series' && selectedChip === 'All') return 'All TV Shows';
    if (selectedChip !== 'All') return `${selectedChip}`;
    return title.replace(/\s*\([^)]*\)\s*/g, '').trim() || title;
  }, [defaultType, selectedChip, title]);

  const showServiceStrip =
    !isCategoryView &&
    (defaultType === 'movie' || defaultType === 'series' || activeFilterKey === 'network');

  const visibleChips = useMemo(() => {
    const filteredChips = activeChips.filter((chip) => {
      if (activeFilterKey !== 'year' || selectedEra === 'all') return true;
      const y = Number(chip);
      if (selectedEra === '1990s') return y >= 1990 && y <= 1999;
      if (selectedEra === '2000s') return y >= 2000 && y <= 2009;
      if (selectedEra === '2010s') return y >= 2010 && y <= 2019;
      if (selectedEra === '2020s') return y >= 2020 && y <= 2026;
      return true;
    });
    return ['All', ...filteredChips];
  }, [activeChips, activeFilterKey, selectedEra]);

  const spotlightHref = spotlightItem
    ? `/${spotlightItem.type === 'series' ? 'series' : 'movie'}/${spotlightItem.slug}`
    : '/movie';

  const spotlightOverview = useMemo(() => {
    if (!spotlightItem?.overview) return subtitle;
    return spotlightItem.overview
      .replace(/\s*\([^)]*(?:Subtitle|Sub Indo)[^)]*\)/gi, '')
      .trim();
  }, [spotlightItem, subtitle]);

  if (isCategoryView) {
    return (
      <div
        className="min-h-svh"
        style={{ backgroundColor: 'var(--cx-bg)', color: 'var(--cx-text)', paddingTop: '104px', paddingBottom: '64px' }}
      >
        <div className="cx-container">
          {/* Cinex Category Display Title */}
          <div style={{ marginBottom: '28px' }}>
            <h1
              className="font-display uppercase text-white"
              style={{ fontSize: 'clamp(2.6rem, 5.5vw, 4.5rem)', lineHeight: 0.94 }}
            >
              {selectedChip === 'All' ? 'Categories' : selectedChip}
            </h1>
            <p style={{ marginTop: '10px', fontSize: '14px', color: 'var(--cx-text-muted)', maxWidth: '640px' }}>
              {subtitle} ({String(totalAvailable).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} judul tersedia)
            </p>
          </div>

          {/* Genre Pill Tablist */}
          <div
            role="tablist"
            aria-label="Filter kategori genre"
            className="cx-chip-row"
            style={{ marginBottom: '24px' }}
          >
            {visibleChips.map((chip) => {
              const active = selectedChip.toLowerCase() === chip.toLowerCase();
              return (
                <button
                  key={chip}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedChip(chip);
                    setVisibleCount(24);
                  }}
                  className={`cx-chip ${active ? 'cx-chip--active' : ''}`}
                >
                  {chip === 'All' ? 'All Genres' : chip}
                </button>
              );
            })}
          </div>

          {/* Filter & Sort Controls */}
          <div
            className="cx-row-head"
            style={{
              marginBottom: '24px',
              paddingBottom: '16px',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <label
                htmlFor="cx-cat-search"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: 'var(--cx-text-muted)'
                }}
              >
                Filter
              </label>
              <div className="cx-search-form" style={{ width: '250px', height: '38px' }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ color: 'var(--cx-text-muted)', flexShrink: 0 }}
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  id="cx-cat-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(36);
                  }}
                  placeholder="Cari judul di kategori ini..."
                  className="cx-search-input"
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'popular', label: 'Popular' },
                  { id: 'year', label: 'Newest' },
                  { id: 'rating', label: 'Top Rated' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  aria-pressed={sortBy === opt.id}
                  className={`cx-sort-pill ${sortBy === opt.id ? 'cx-sort-pill--active' : ''}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {fetchError && (
            <div
              role="alert"
              style={{
                marginBottom: '20px',
                padding: '12px 16px',
                borderRadius: '10px',
                border: '1px solid rgba(225, 29, 46, 0.45)',
                background: 'rgba(225, 29, 46, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap'
              }}
            >
              <span style={{ fontSize: '13px', color: '#ffffff' }}>{fetchError}</span>
              <button type="button" onClick={handleLoadMore} className="cx-sort-pill cx-sort-pill--active">
                Coba Lagi
              </button>
            </div>
          )}

          {/* 4-Column 16:9 Widescreen Landscape Grid matching cinex.watch/category */}
          {displayedItems.length > 0 ? (
            <div className="cx-landscape-grid">
              {displayedItems.map((item) => (
                <ContentCard key={item.slug} item={item} variant="landscape" widthClass="w-full" />
              ))}
            </div>
          ) : loadingMore ? (
            <div role="status" className="cx-landscape-grid">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  style={{
                    aspectRatio: '16 / 9',
                    borderRadius: '10px',
                    background: 'var(--cx-surface-2)',
                    border: '1px solid rgba(255, 255, 255, 0.07)'
                  }}
                />
              ))}
            </div>
          ) : (
            <div
              style={{
                padding: '56px 24px',
                textAlign: 'center',
                borderRadius: '14px',
                background: 'var(--cx-surface)',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}
            >
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#ffffff' }}>
                Tidak ada judul yang cocok
              </h2>
              <p style={{ marginTop: '6px', fontSize: '13.5px', color: 'var(--cx-text-muted)' }}>
                Coba ubah kata kunci pencarian atau pilih kategori genre lain.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="cx-chip cx-chip--active"
                style={{ marginTop: '18px' }}
              >
                Reset Filter
              </button>
            </div>
          )}

          {/* SEE MORE Button */}
          {displayedItems.length > 0 && (
            <div style={{ marginTop: '40px', display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="cx-chip"
                style={{ minHeight: '44px', padding: '0 26px', gap: '8px', letterSpacing: '0.14em', textTransform: 'uppercase', fontSize: '12px' }}
              >
                <span>{loadingMore ? 'LOADING...' : 'SEE MORE'}</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-svh" style={{ backgroundColor: 'var(--cx-bg)', color: 'var(--cx-text)' }}>
      {/* Cinex Compact Spotlight Hero Banner (/browse/movie & /browse/tv) */}
      {spotlightItem && (
        <section className="cx-hero cx-hero--compact" aria-label={`Sorotan ${sectionHeadingLabel}`}>
          <img
            src={spotlightItem.backdrop || spotlightItem.poster}
            alt={spotlightItem.title}
            width={1600}
            height={900}
            fetchPriority="high"
            decoding="async"
            className="cx-hero-bg cx-kenburns"
          />
          <div className="cx-hero-scrim-bottom" />
          <div className="cx-hero-scrim-left" />

          <div className="cx-container cx-hero-content">
            <h1 className="cx-hero-title cx-text-shadow">{spotlightItem.title}</h1>

            <div className="cx-meta-row">
              <span className="cx-rating-badge">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="#e11d2e"
                  aria-hidden="true"
                >
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
                <span>{spotlightItem.voteAverage || '7.8'}</span>
              </span>
              <span className="cx-dot-sep" aria-hidden="true">•</span>
              <span>{spotlightItem.year}</span>
              <span className="cx-dot-sep" aria-hidden="true">•</span>
              <span>{spotlightItem.type === 'series' ? 'TV Show' : 'Movie'}</span>
              {spotlightItem.genres?.length > 0 && (
                <>
                  <span className="cx-dot-sep" aria-hidden="true">•</span>
                  <span>{spotlightItem.genres.slice(0, 2).join(', ')}</span>
                </>
              )}
            </div>

            <p className="cx-hero-overview">{spotlightOverview}</p>

            <div className="cx-cta-row">
              <Link href={`${spotlightHref}?play=1`} className="cx-btn-play">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
                <span>Play</span>
              </Link>
              <Link href={spotlightHref} className="cx-btn-secondary">
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
                <span>See More</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Pick a Service Strip */}
      {showServiceStrip && (
        <div style={{ paddingTop: spotlightItem ? '28px' : '96px' }}>
          <ServiceStrip />
        </div>
      )}

      {/* Main Catalog Section */}
      <section
        className="cx-container"
        aria-label={sectionHeadingLabel}
        style={{
          paddingTop: spotlightItem ? '34px' : showServiceStrip ? '34px' : '104px',
          paddingBottom: '68px'
        }}
      >
        <div className="cx-row-head" style={{ marginBottom: '18px' }}>
          <div>
            {spotlightItem ? (
              <h2 className="cx-sec-heading">
                <span className="cx-accent-bar" aria-hidden="true" />
                <span>{sectionHeadingLabel}</span>
              </h2>
            ) : (
              <h1 className="cx-sec-heading">
                <span className="cx-accent-bar" aria-hidden="true" />
                <span>{sectionHeadingLabel}</span>
              </h1>
            )}
            <p style={{ marginTop: '4px', fontSize: '12.5px', color: 'var(--cx-text-muted)' }}>
              {String(totalAvailable).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} judul tersedia · Subtitle Indonesia
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label
                htmlFor="cx-browse-search"
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: 'var(--cx-text-muted)'
                }}
              >
                Cari
              </label>
              <div className="cx-search-form" style={{ width: '220px', height: '36px' }}>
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
                  style={{ color: 'var(--cx-text-muted)', flexShrink: 0 }}
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  id="cx-browse-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(42);
                  }}
                  placeholder="Judul film / series..."
                  className="cx-search-input"
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'popular', label: 'Popular' },
                  { id: 'year', label: 'Newest' },
                  { id: 'rating', label: 'Top Rated' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  aria-pressed={sortBy === opt.id}
                  className={`cx-sort-pill ${sortBy === opt.id ? 'cx-sort-pill--active' : ''}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Filter Chips + Era Chips */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
          {visibleChips.length > 1 && (
            <div className="cx-chip-row" role="group" aria-label={`Filter ${activeFilterKey}`}>
              {visibleChips.map((chip) => {
                const active = selectedChip.toLowerCase() === chip.toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedChip(chip);
                      setVisibleCount(36);
                    }}
                    className={`cx-chip ${active ? 'cx-chip--active' : ''}`}
                    style={{ minHeight: '34px', padding: '0 14px', fontSize: '12.5px' }}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          )}

          <div className="cx-chip-row" role="group" aria-label="Filter dekade rilis">
            {ERA_OPTIONS.map((era) => {
              const active = selectedEra === era.id;
              return (
                <button
                  key={era.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedEra(era.id);
                    if (activeFilterKey === 'year') setSelectedChip('All');
                    setVisibleCount(36);
                  }}
                  className={`cx-sort-pill ${active ? 'cx-sort-pill--active' : ''}`}
                >
                  {era.label}
                </button>
              );
            })}
          </div>
        </div>

        {fetchError && (
          <div
            role="alert"
            style={{
              marginBottom: '20px',
              padding: '12px 16px',
              borderRadius: '10px',
              border: '1px solid rgba(225, 29, 46, 0.45)',
              background: 'rgba(225, 29, 46, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap'
            }}
          >
            <span style={{ fontSize: '13px', color: '#ffffff' }}>{fetchError}</span>
            <button type="button" onClick={handleLoadMore} className="cx-sort-pill cx-sort-pill--active">
              Coba Lagi
            </button>
          </div>
        )}

        {/* 6-Column 2:3 Poster Grid */}
        {displayedItems.length > 0 ? (
          <div className="cx-poster-grid">
            {displayedItems.map((item) => (
              <ContentCard key={item.slug} item={item} variant="poster" widthClass="w-full" />
            ))}
          </div>
        ) : loadingMore ? (
          <div role="status" className="cx-poster-grid">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                style={{
                  aspectRatio: '2 / 3',
                  borderRadius: '10px',
                  background: 'var(--cx-surface-2)',
                  border: '1px solid rgba(255, 255, 255, 0.07)'
                }}
              />
            ))}
          </div>
        ) : (
          <div
            style={{
              padding: '56px 24px',
              textAlign: 'center',
              borderRadius: '14px',
              background: 'var(--cx-surface)',
              border: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#ffffff' }}>
              Judul belum ditemukan
            </h3>
            <p style={{ marginTop: '6px', fontSize: '13.5px', color: 'var(--cx-text-muted)' }}>
              Ubah filter kategori, dekade rilis, atau kata kunci pencarian untuk melihat seluruh koleksi.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="cx-chip cx-chip--active"
              style={{ marginTop: '18px' }}
            >
              Tampilkan Semua
            </button>
          </div>
        )}

        {/* Centered SEE MORE Pill Button */}
        {displayedItems.length > 0 && (
          <div style={{ marginTop: '44px', display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="cx-chip"
              style={{
                minHeight: '44px',
                padding: '0 28px',
                gap: '8px',
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontSize: '12px'
              }}
            >
              <span>{loadingMore ? 'LOADING...' : 'SEE MORE'}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
