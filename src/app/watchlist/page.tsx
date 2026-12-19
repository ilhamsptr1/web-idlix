'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';
import ContentCard from '@/components/ContentCard';

const TAB_LABELS: Record<string, string> = {
  recent: 'My List',
  movies: 'Movies',
  series: 'TV Shows',
  downloaded: 'Saved Offline',
  favourites: 'Favorites'
};

const EMPTY_CONFIGS: Record<
  string,
  { title: string; desc: string; cta: string; ctaHref: string }
> = {
  recent: {
    title: 'Daftar tontonan masih kosong',
    desc: 'Simpan film atau serial favorit Anda dengan menekan tombol + pada poster atau tombol My List di halaman detail.',
    cta: 'Browse Movies',
    ctaHref: '/movie'
  },
  movies: {
    title: 'Belum ada film tersimpan',
    desc: 'Film yang Anda tambahkan ke daftar tontonan atau favorit akan muncul di sini.',
    cta: 'Lihat Semua Film',
    ctaHref: '/movie'
  },
  series: {
    title: 'Belum ada serial tersimpan',
    desc: 'Serial TV, K-Drama, dan anime yang Anda simpan akan muncul di sini.',
    cta: 'Lihat Semua Series',
    ctaHref: '/series'
  },
  downloaded: {
    title: 'Belum ada judul tersimpan offline',
    desc: 'Simpan judul pilihan Anda untuk akses cepat dari daftar perangkat ini.',
    cta: 'Kembali ke Beranda',
    ctaHref: '/'
  },
  favourites: {
    title: 'Belum ada judul favorit',
    desc: 'Tandai film atau serial favorit Anda dari halaman detail tayangan.',
    cta: 'Jelajahi Kategori',
    ctaHref: '/genre'
  }
};

function EmptyState({ tab }: { tab: string }) {
  const cfg = EMPTY_CONFIGS[tab] || EMPTY_CONFIGS.recent;

  return (
    <div
      style={{
        padding: '64px 24px',
        borderRadius: '14px',
        backgroundColor: '#12111c',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center'
      }}
    >
      <div
        style={{
          width: '64px',
          height: '64px',
          borderRadius: '16px',
          backgroundColor: '#181725',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          display: 'grid',
          placeItems: 'center',
          marginBottom: '18px',
          color: 'var(--cx-accent-bright)'
        }}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 4h12v17l-6-4-6 4z" />
        </svg>
      </div>
      <h2 style={{ fontSize: '19px', fontWeight: 700, color: '#ffffff' }}>{cfg.title}</h2>
      <p
        style={{
          marginTop: '8px',
          maxWidth: '420px',
          fontSize: '13.5px',
          lineHeight: 1.6,
          color: 'var(--cx-text-muted)'
        }}
      >
        {cfg.desc}
      </p>
      <Link
        href={cfg.ctaHref}
        className="cx-btn-play"
        style={{ marginTop: '22px' }}
      >
        <span>{cfg.cta}</span>
      </Link>
    </div>
  );
}

function LibraryContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = searchParams?.get('tab') || '';

  const { watchlist, favourites, downloadedSlugs, watchedSlugs, seriesLastWatched } = useApp();
  const [activeTab, setActiveTab] = useState<'recent' | 'movies' | 'series' | 'downloaded' | 'favourites'>('recent');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (urlTab === 'movies') setActiveTab('movies');
    else if (urlTab === 'series') setActiveTab('series');
    else if (urlTab === 'downloaded') setActiveTab('downloaded');
    else if (urlTab === 'favourites') setActiveTab('favourites');
    else setActiveTab('recent');
  }, [urlTab]);

  const allLibrarySlugs = Array.from(
    new Set([...watchlist, ...downloadedSlugs, ...favourites, ...watchedSlugs])
  );

  const fetchLibraryItems = () => {
    if (allLibrarySlugs.length === 0) {
      setCatalog([]);
      setLoading(false);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    fetch(`/api/catalog?slugs=${encodeURIComponent(allLibrarySlugs.join(','))}`)
      .then((r) => {
        if (!r.ok) throw new Error('Gagal memuat daftar');
        return r.json();
      })
      .then((d) => {
        if (Array.isArray(d.items)) setCatalog(d.items);
      })
      .catch(() => {
        setLoadError('Tidak dapat memuat detail daftar tontonan saat ini.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLibraryItems();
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
    {
      id: 'movies',
      label: TAB_LABELS.movies,
      count: allLibraryItems.filter((x) => x.type === 'movie').length,
      href: '/watchlist?tab=movies'
    },
    {
      id: 'series',
      label: TAB_LABELS.series,
      count: allLibraryItems.filter((x) => x.type === 'series').length,
      href: '/watchlist?tab=series'
    },
    {
      id: 'downloaded',
      label: TAB_LABELS.downloaded,
      count: downloadedSlugs.length,
      href: '/watchlist?tab=downloaded'
    },
    {
      id: 'favourites',
      label: TAB_LABELS.favourites,
      count: favourites.length,
      href: '/watchlist?tab=favourites'
    }
  ] as const;

  const resumableSeries = Object.entries(seriesLastWatched || {}).slice(0, 4);

  return (
    <div
      className="min-h-svh"
      style={{
        backgroundColor: 'var(--cx-bg)',
        color: 'var(--cx-text)',
        paddingTop: '104px',
        paddingBottom: '68px'
      }}
    >
      <div className="cx-container">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '28px',
            paddingBottom: '20px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
          }}
        >
          <div>
            <h1
              className="font-display uppercase text-white"
              style={{ fontSize: 'clamp(2.4rem, 5vw, 4rem)', lineHeight: 0.95 }}
            >
              My List
            </h1>
            <p style={{ marginTop: '8px', fontSize: '13.5px', color: 'var(--cx-text-muted)' }}>
              Koleksi film, serial, dan riwayat episode yang Anda simpan ({allLibrarySlugs.length} judul).
            </p>
          </div>
        </div>

        {/* Resume Series Strip */}
        {resumableSeries.length > 0 && (
          <section aria-label="Lanjutkan menonton serial" style={{ marginBottom: '32px' }}>
            <div className="cx-row-head" style={{ marginBottom: '12px' }}>
              <h2 className="cx-sec-heading" style={{ fontSize: '1.15rem' }}>
                <span className="cx-accent-bar" aria-hidden="true" />
                <span>Continue Series</span>
              </h2>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {resumableSeries.map(([slug, info]) => {
                const item = catalog.find((c) => c.slug === slug);
                return (
                  <Link
                    key={slug}
                    href={`/series/${slug}?s=${info.season}&e=${info.episode}&play=1`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      backgroundColor: '#12111c',
                      border: '1px solid var(--cx-control-border)',
                      textDecoration: 'none'
                    }}
                  >
                    {item?.poster && (
                      <img
                        src={item.poster}
                        alt={item.title}
                        width={40}
                        height={58}
                        style={{ width: '40px', height: '58px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
                      />
                    )}
                    <div>
                      <p style={{ fontSize: '13.5px', fontWeight: 700, color: '#ffffff' }}>
                        {item?.title || slug}
                      </p>
                      <p style={{ marginTop: '2px', fontSize: '12px', color: 'var(--cx-accent-bright)', fontWeight: 600 }}>
                        Play S{info.season}:E{info.episode}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Filter Tabs */}
        <div role="tablist" aria-label="Kategori daftar saya" className="cx-chip-row" style={{ marginBottom: '26px' }}>
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(t.id);
                  router.push(t.href);
                }}
                className={`cx-chip ${active ? 'cx-chip--active' : ''}`}
                style={{ gap: '8px' }}
              >
                <span>{t.label}</span>
                {t.count > 0 && (
                  <span
                    style={{
                      padding: '1px 7px',
                      borderRadius: '999px',
                      backgroundColor: active ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.1)',
                      fontSize: '11px',
                      fontWeight: 700
                    }}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loadError ? (
          <div
            role="alert"
            style={{
              padding: '24px',
              borderRadius: '12px',
              backgroundColor: '#12111c',
              border: '1px solid rgba(225, 29, 46, 0.45)',
              textAlign: 'center'
            }}
          >
            <p style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>{loadError}</p>
            <button
              type="button"
              onClick={fetchLibraryItems}
              className="cx-chip cx-chip--active"
              style={{ marginTop: '12px' }}
            >
              Coba Lagi
            </button>
          </div>
        ) : loading ? (
          <div role="status" className="cx-poster-grid">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                style={{
                  aspectRatio: '2 / 3',
                  borderRadius: '10px',
                  backgroundColor: '#181725',
                  border: '1px solid rgba(255, 255, 255, 0.07)'
                }}
              />
            ))}
          </div>
        ) : displayedItems.length === 0 ? (
          <EmptyState tab={activeTab} />
        ) : (
          <div className="cx-poster-grid">
            {displayedItems.map((item) => (
              <ContentCard key={item.slug} item={item} variant="poster" widthClass="w-full" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function WatchlistPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="min-h-svh"
          style={{ backgroundColor: '#0a0912', paddingTop: '108px' }}
        >
          <div className="cx-container">
            <p style={{ fontSize: '14px', color: '#a1a1aa' }}>Memuat daftar tontonan...</p>
          </div>
        </div>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
