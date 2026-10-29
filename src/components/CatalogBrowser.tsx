'use client';

import React, { useState, useMemo, useEffect } from 'react';
import type { CatalogItem } from '@/lib/store';
import ContentCard from './ContentCard';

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
  'Sci-Fi',
  'Horror',
  'Thriller',
  'Comedy',
  'Drama',
  'Crime',
  'Animation',
  'Fantasy',
  'Mystery',
  'Romance'
];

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

  const [selectedChip, setSelectedChip] = useState<string>(initialChip);
  const [selectedEra, setSelectedEra] = useState<'all' | '1990s' | '2000s' | '2010s' | '2020s'>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'rating' | 'year'>('popular');
  const [query, setQuery] = useState('');
  const [extraItems, setExtraItems] = useState<CatalogItem[]>([]);
  const [serverTotal, setServerTotal] = useState<number | null>(totalCatalogCount || null);
  const [visibleCount, setVisibleCount] = useState<number>(30);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [skipOffset, setSkipOffset] = useState<number>(60);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const eraParam = params.get('era');
      if (eraParam === '1990s' || eraParam === '2000s' || eraParam === '2010s' || eraParam === '2020s') {
        setSelectedEra(eraParam);
      }
      const yearParam = params.get('y');
      if (yearParam && activeFilterKey === 'year') {
        setSelectedChip(yearParam);
      }
    } catch {}
  }, [activeFilterKey]);

  // Merge local items + dynamically fetched global items without duplicates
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

  // Live global search when user types a query
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingMore(true);
      try {
        const typesToQuery =
          defaultType === 'all' ? (['movie', 'series'] as const) : ([defaultType] as const);
        const fetched: CatalogItem[] = [];
        for (const t of typesToQuery) {
          const res = await fetch(`/api/catalog?type=${t}&search=${encodeURIComponent(q)}`);
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.items)) fetched.push(...data.items);
          }
        }
        if (!cancelled && fetched.length > 0) {
          setExtraItems((prev) => [...prev, ...fetched]);
        }
      } catch {
        // ignore network error
      } finally {
        if (!cancelled) setLoadingMore(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, defaultType]);

  // Fetch matching items from fast local server API when user selects Era, Genre, Year, Country, or Network
  useEffect(() => {
    if (selectedChip === 'All' && selectedEra === 'all') {
      if (totalCatalogCount) setServerTotal(totalCatalogCount);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingMore(true);
      try {
        const params = new URLSearchParams();
        params.set('type', defaultType);
        params.set('limit', '120');
        if (selectedEra !== 'all') params.set('era', selectedEra);
        if (selectedChip !== 'All') {
          params.set(activeFilterKey, selectedChip);
        }
        const res = await fetch(`/api/catalog?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            if (Array.isArray(data.items)) {
              setExtraItems((prev) => [...prev, ...data.items]);
            }
            if (typeof data.total === 'number') {
              setServerTotal(data.total);
            }
          }
        }
      } catch {
        // ignore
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
        if (selectedEra === '2020s' && (it.year < 2020 || it.year > 2025)) return false;
        if (selectedChip !== 'All') {
          if (activeFilterKey === 'genre') {
            return it.genres.some((g) => g.toLowerCase() === selectedChip.toLowerCase());
          }
          if (activeFilterKey === 'country') {
            return it.country.toLowerCase() === selectedChip.toLowerCase();
          }
          if (activeFilterKey === 'year') {
            return String(it.year) === selectedChip;
          }
          if (activeFilterKey === 'network') {
            return it.network.toLowerCase() === selectedChip.toLowerCase();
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
    setVisibleCount((prev) => prev + 42);
    setLoadingMore(true);
    try {
      const targetType = defaultType === 'series' ? 'series' : 'movie';
      const genreQuery =
        activeFilterKey === 'genre' && selectedChip !== 'All'
          ? `&genre=${encodeURIComponent(selectedChip)}`
          : '';
      const res = await fetch(`/api/catalog?type=${targetType}&skip=${skipOffset}${genreQuery}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items) && data.items.length > 0) {
          setExtraItems((prev) => [...prev, ...data.items]);
        }
      }
      setSkipOffset((prev) => prev + 50);
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  };

  const displayedItems = filtered.slice(0, visibleCount);

  return (
    <div
      className="pb-14 px-4 sm:px-6 lg:px-10 max-w-[1440px] mx-auto bg-black text-white"
      style={{ paddingTop: '28px' }}
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <img src="/imovie-logo.png" alt="IMovie" className="h-6 w-6 rounded-md" />
            <h1 className="text-xl sm:text-4xl font-extrabold tracking-tight text-white">{title}</h1>
            <span className="atv-liquid-badge text-xs font-bold text-white">
              {(query.trim() ? filtered.length : Math.max(filtered.length, serverTotal || 0)).toLocaleString()}+ Titles · Sub Indo
            </span>
          </div>
          <p className="text-xs sm:text-sm text-white/55 mt-1">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <div className="atv-win-search-box flex-1 md:flex-initial" style={{ minWidth: '180px', maxWidth: '280px' }}>
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(49);
              }}
              placeholder="Cari judul film / series..."
              className="atv-win-search-input"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="atv-liquid-pill atv-liquid-pill--active outline-none cursor-pointer"
          >
            <option value="popular" className="bg-[#1c1c1e] text-white">Populer</option>
            <option value="rating" className="bg-[#1c1c1e] text-white">Rating IMDb</option>
            <option value="year" className="bg-[#1c1c1e] text-white">Rilis Terbaru</option>
          </select>
        </div>
      </div>

      {/* Decade / Era Quick Filter Bar (90-an s/d Sekarang) */}
      <div className="mb-3">
        <div className="atv-liquid-pill-bar">
          {[
            { id: 'all', label: 'Semua Era (1990–2025)' },
            { id: '1990s', label: 'Era 90-an (1990–1999)' },
            { id: '2000s', label: 'Era 2000-an (2000–2009)' },
            { id: '2010s', label: 'Era 2010-an (2010–2019)' },
            { id: '2020s', label: 'Era 2020-an (2020–Sekarang)' },
          ].map((era) => (
            <button
              key={era.id}
              type="button"
              onClick={() => {
                setSelectedEra(era.id as any);
                if (activeFilterKey === 'year') setSelectedChip('All');
                setVisibleCount(56);
              }}
              className={`atv-liquid-pill ${selectedEra === era.id ? 'atv-liquid-pill--active' : ''}`}
            >
              {era.label}
            </button>
          ))}
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="mb-6">
          <div className="atv-liquid-pill-bar">
            {['All', ...activeChips.filter((chip) => {
              if (activeFilterKey !== 'year' || selectedEra === 'all') return true;
              const y = Number(chip);
              if (selectedEra === '1990s') return y >= 1990 && y <= 1999;
              if (selectedEra === '2000s') return y >= 2000 && y <= 2009;
              if (selectedEra === '2010s') return y >= 2010 && y <= 2019;
              if (selectedEra === '2020s') return y >= 2020 && y <= 2025;
              return true;
            })].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setSelectedChip(chip);
                  setVisibleCount(56);
                }}
                className={`atv-liquid-pill ${selectedChip === chip ? 'atv-liquid-pill--active' : ''}`}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="atv-catalog-grid">
        {displayedItems.map((item) => (
          <ContentCard key={item.slug} item={item} widthClass="w-full" />
        ))}
      </div>

      {/* Load More / Fetch Global Server Button */}
      <div className="mt-12 flex flex-col items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={loadingMore}
          className="atv-btn-glass"
        >
          {loadingMore
            ? 'Loading More Titles from Global Catalog...'
            : `Load More ${defaultType === 'series' ? 'TV Shows' : 'Movies'} (${displayedItems.length} / ${filtered.length}+)`}
        </button>
        <p className="text-xs text-white/45">
          Showing {allItems.length} local titles + connected to live global IMDb/TMDB catalog (100% Subtitle Bahasa Indonesia).
        </p>
      </div>
    </div>
  );
}
