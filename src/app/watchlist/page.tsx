'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';
import ContentCard from '@/components/ContentCard';

const TAB_LABELS: Record<string, string> = {
  recent: 'Watchlist',
  movies: 'Film',
  series: 'Series',
  downloaded: 'Diunduh',
  favourites: 'Favorit',
};

const EMPTY_CONFIGS: Record<string, { icon: string; title: string; desc: string; cta?: string; ctaHref?: string }> = {
  recent: {
    icon: '📋',
    title: 'Watchlist Masih Kosong',
    desc: 'Tambahkan film atau series ke watchlist agar mudah ditemukan kembali. Klik ikon + pada kartu konten mana saja.',
    cta: 'Jelajahi Film & Series',
    ctaHref: '/',
  },
  movies: {
    icon: '🎬',
    title: 'Belum Ada Film di Library',
    desc: 'Film yang kamu tandai sebagai ditonton atau diunduh akan muncul di sini.',
    cta: 'Temukan Film Terbaru',
    ctaHref: '/movie',
  },
  series: {
    icon: '📺',
    title: 'Belum Ada Series di Library',
    desc: 'Series yang kamu tambahkan ke watchlist atau sedang kamu tonton akan muncul di sini.',
    cta: 'Jelajahi Series & Anime',
    ctaHref: '/series',
  },
  downloaded: {
    icon: '⬇️',
    title: 'Belum Ada Video Diunduh',
    desc: 'Film dan series yang kamu unduh untuk ditonton secara offline akan muncul di sini. Klik tombol Unduh pada halaman detail konten.',
    cta: 'Mulai Mengunduh',
    ctaHref: '/',
  },
  favourites: {
    icon: '♥',
    title: 'Belum Ada Favorit',
    desc: 'Tandai film dan series favoritmu agar mudah ditemukan. Klik ikon ♡ pada halaman detail konten.',
    cta: 'Cari Konten Favorit',
    ctaHref: '/',
  },
};

function EmptyState({ tab, allLibraryItems }: { tab: string; allLibraryItems: CatalogItem[] }) {
  const cfg = EMPTY_CONFIGS[tab] || EMPTY_CONFIGS.recent;
  const hasOtherItems = allLibraryItems.length > 0;

  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="w-24 h-24 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center text-4xl mb-6 shadow-inner">
        {cfg.icon}
      </div>
      <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">{cfg.title}</h2>
      <p className="text-sm text-white/55 max-w-sm leading-relaxed mb-6">{cfg.desc}</p>
      {cfg.cta && cfg.ctaHref && (
        <Link
          href={cfg.ctaHref}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0a84ff] hover:bg-[#0071e3] text-white text-sm font-bold transition shadow-lg"
        >
          <span>▶</span>
          <span>{cfg.cta}</span>
        </Link>
      )}

      {/* Jika tab ini kosong tapi ada item di tab lain, tampilkan saran */}
      {hasOtherItems && tab === 'recent' && (
        <div className="mt-8 pt-6 border-t border-white/10 w-full max-w-md">
          <p className="text-xs text-white/40 mb-3 uppercase tracking-wider font-semibold">Ada di Library</p>
          <div className="flex flex-wrap justify-center gap-2">
            {[
              { label: 'Film', href: '/watchlist?tab=movies' },
              { label: 'Series', href: '/watchlist?tab=series' },
              { label: 'Diunduh', href: '/watchlist?tab=downloaded' },
              { label: 'Favorit', href: '/watchlist?tab=favourites' },
            ].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="px-3.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-white/70 hover:text-white text-xs font-semibold transition border border-white/10"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function LibraryContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = searchParams?.get('tab') || '';

  const { watchlist, favourites, downloadedSlugs, watchedSlugs, seriesLastWatched, getSeriesEpisode } = useApp();
  const [activeTab, setActiveTab] = useState<'recent' | 'movies' | 'series' | 'downloaded' | 'favourites'>('recent');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);

  useEffect(() => {
    if (urlTab === 'movies') setActiveTab('movies');
    else if (urlTab === 'series') setActiveTab('series');
    else if (urlTab === 'downloaded') setActiveTab('downloaded');
    else if (urlTab === 'favourites') setActiveTab('favourites');
    else setActiveTab('recent');
  }, [urlTab]);

  const allLibrarySlugs = Array.from(new Set([...watchlist, ...downloadedSlugs, ...favourites, ...watchedSlugs]));

  useEffect(() => {
    if (allLibrarySlugs.length === 0) {
      setCatalog([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/catalog?slugs=${encodeURIComponent(allLibrarySlugs.join(','))}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.items)) setCatalog(d.items);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [allLibrarySlugs.join(',')]);

  const allLibraryItems = catalog.filter((x) => allLibrarySlugs.includes(x.slug));

  let displayedItems = allLibraryItems;
  if (activeTab === 'recent') {
    displayedItems = catalog.filter((x) => watchlist.includes(x.slug));
  } else if (activeTab === 'movies') {
    displayedItems = allLibraryItems.filter((x) => x.type === 'movie');
  } else if (activeTab === 'series') {
    displayedItems = allLibraryItems.filter((x) => x.type === 'series');
  } else if (activeTab === 'downloaded') {
    displayedItems = catalog.filter((x) => downloadedSlugs.includes(x.slug));
  } else if (activeTab === 'favourites') {
    displayedItems = catalog.filter((x) => favourites.includes(x.slug));
  }

  const tabs = [
    { id: 'recent', label: TAB_LABELS.recent, count: watchlist.length, href: '/watchlist' },
    { id: 'movies', label: TAB_LABELS.movies, count: allLibraryItems.filter((x) => x.type === 'movie').length, href: '/watchlist?tab=movies' },
    { id: 'series', label: TAB_LABELS.series, count: allLibraryItems.filter((x) => x.type === 'series').length, href: '/watchlist?tab=series' },
    { id: 'downloaded', label: TAB_LABELS.downloaded, count: downloadedSlugs.length, href: '/watchlist?tab=downloaded' },
    { id: 'favourites', label: TAB_LABELS.favourites, count: favourites.length, href: '/watchlist?tab=favourites' },
  ] as const;

  const totalInLibrary = allLibrarySlugs.length;
  const resumableSeries = Object.entries(seriesLastWatched || {}).slice(0, 3);

  return (
    <div className="py-10 px-6 lg:px-10 max-w-[1440px] mx-auto bg-black text-white min-h-svh">

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8 pb-6 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <img src="/imovie-logo.png" alt="IMovie" className="h-5 w-auto" />
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Library Saya
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-white/50 mt-0.5">
            Watchlist, unduhan offline, dan favorit tersimpan di sini.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-white/40">
          <span className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/10 font-semibold text-white/60">
            {totalInLibrary} judul
          </span>
        </div>
      </div>

      {/* Lanjutkan Menonton (Resume Series) */}
      {resumableSeries.length > 0 && (
        <div className="mb-8">
          <h2 className="text-sm font-bold text-white/60 uppercase tracking-wider mb-3">Lanjutkan Menonton</h2>
          <div className="flex flex-wrap gap-3">
            {resumableSeries.map(([slug, info]) => {
              const item = catalog.find((c) => c.slug === slug);
              return (
                <Link
                  key={slug}
                  href={`/series/${slug}?s=${info.season}&e=${info.episode}&play=1`}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition group"
                >
                  {item?.poster && (
                    <img src={item.poster} alt={item.title} className="w-10 h-14 rounded-lg object-cover shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate group-hover:text-[#47a1ff] transition">
                      {item?.title || slug}
                    </p>
                    <p className="text-xs text-white/50 mt-0.5">
                      Lanjut S{info.season}:E{info.episode}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-[#0a84ff] flex items-center justify-center text-white text-[8px]">▶</span>
                      <span className="text-[10px] text-[#47a1ff] font-semibold">Putar Sekarang</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setActiveTab(t.id);
              router.push(t.href);
            }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition border ${
              activeTab === t.id
                ? 'bg-[#0a84ff] text-white border-[#0a84ff] shadow-[0_0_12px_rgba(10,132,255,0.4)]'
                : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] text-white/70 border-white/10'
            }`}
          >
            <span>{t.label}</span>
            {t.count > 0 && (
              <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                activeTab === t.id ? 'bg-white/20 text-white' : 'bg-white/10 text-white/50'
              }`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      {displayedItems.length === 0 ? (
        <EmptyState tab={activeTab} allLibraryItems={allLibraryItems} />
      ) : (
        <div className="atv-catalog-grid">
          {displayedItems.map((it) => (
            <ContentCard key={it.slug} item={it} widthClass="w-full" />
          ))}
        </div>
      )}
    </div>
  );
}

export default function WatchlistPage() {
  return (
    <Suspense fallback={<div className="min-h-svh bg-black" />}>
      <LibraryContent />
    </Suspense>
  );
}
