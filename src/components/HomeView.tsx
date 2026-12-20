'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import ContentCard from './ContentCard';
import ServiceStrip from './ServiceStrip';
import { useApp } from '@/context/AppContext';

function buildFaqItems(totalCount?: number) {
  const formatted = String(totalCount || 21900).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return [
    {
      q: 'Apakah semua film dan series memiliki subtitle Bahasa Indonesia?',
      a: 'Ya, seluruh katalog film, anime, drama Asia, dan serial di IMovie dilengkapi Subtitle Bahasa Indonesia. Pada film internasional, tombol CC Sub Indo aktif otomatis di dalam pemutar utama.'
    },
    {
      q: 'Bagaimana jika pemutar video buffering atau tidak merespons?',
      a: 'Setiap judul memiliki hingga 8 server streaming cadangan di bawah layar pemutar. Jika server utama lambat di jaringan Anda, klik server alternatif tanpa memuat ulang halaman.'
    },
    {
      q: 'Apakah perlu mendaftar akun atau berlangganan untuk menonton?',
      a: `Tidak perlu. Seluruh katalog ${formatted} film dan serial (termasuk film bioskop Hollywood, Asia, Anime, Bollywood, dan Indonesia) dapat langsung diputar dari browser tanpa registrasi.`
    },
    {
      q: 'Bagaimana cara memilih Season dan Episode untuk serial atau K-Drama?',
      a: 'Buka halaman detail series, lalu pilih Season dan klik judul episode pada daftar Episodes di bawah area pemutar.'
    },
    {
      q: 'Apakah IMovie nyaman dibuka di HP, tablet, atau Smart TV?',
      a: 'Ya. Antarmuka IMovie responsif penuh di Android, iPhone, iPad, laptop, hingga browser Smart TV, serta dapat disimpan sebagai aplikasi layar utama (PWA).'
    }
  ];
}

export interface CatalogEraStats {
  total: number;
  indoCount?: number;
  era1990s: number;
  era2000s: number;
  era2010s: number;
  era2020s: number;
}

function ShelfRow({
  id,
  title,
  items,
  seeAllHref,
  badge,
  ranked = false,
  variant = 'poster'
}: {
  id: string;
  title: string;
  items: CatalogItem[];
  seeAllHref?: string;
  badge?: string;
  ranked?: boolean;
  variant?: 'poster' | 'landscape';
}) {
  if (!items || items.length === 0) return null;

  const scrollRow = (dir: 'left' | 'right') => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollBy({ left: dir === 'left' ? -760 : 760, behavior: 'smooth' });
  };

  return (
    <section aria-label={title}>
      <div className="cx-container">
        <div className="cx-row-head">
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            <h2 className="cx-sec-heading">
              <span className="cx-accent-bar" aria-hidden="true" />
              <span>{title}</span>
            </h2>
            {badge && (
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-white/12"
                style={{ backgroundColor: 'rgba(255,255,255,0.04)', color: '#d4d4d8' }}
              >
                {badge}
              </span>
            )}
          </div>

          <div className="cx-row-actions">
            {seeAllHref && (
              <Link href={seeAllHref} className="cx-see-all-link">
                See All
              </Link>
            )}
            <div className="cx-arrow-group">
              <button
                type="button"
                onClick={() => scrollRow('left')}
                aria-label={`Geser ${title} ke kiri`}
                className="cx-arrow-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollRow('right')}
                aria-label={`Geser ${title} ke kanan`}
                className="cx-arrow-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div id={id} className="cx-track no-scrollbar">
          {items.map((it, idx) => (
            <ContentCard
              key={it.slug}
              item={it}
              rank={ranked ? idx + 1 : undefined}
              variant={variant}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default function HomeView({
  catalog,
  eraStats
}: {
  catalog: CatalogItem[];
  eraStats?: CatalogEraStats;
}) {
  const { watchProgress } = useApp();

  const heroSlides = useMemo(
    () =>
      [
        catalog.find((x) => x.slug === 'the-odyssey-2026'),
        catalog.find((x) => x.slug === 'avatar-fire-and-ash-2025-tt1757678'),
        catalog.find((x) => x.slug === 'dune-part-two-2024'),
        catalog.find((x) => x.slug === 'deadpool-and-wolverine-2024'),
        catalog.find((x) => x.slug === 'mencuri-raden-saleh-2022-836225') ||
          catalog.find((x) => x.slug === 'mencuri-raden-saleh-2022'),
        ...catalog.slice(0, 8)
      ]
        .filter((x): x is CatalogItem => Boolean(x) && Boolean(x.backdrop || x.poster))
        .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
        .slice(0, 5),
    [catalog]
  );

  const [heroIdx, setHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroSlides.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const currentHero = heroSlides[heroIdx] || catalog[0];
  const heroDetailHref = `/${currentHero.type === 'series' ? 'series' : 'movie'}/${currentHero.slug}`;
  const heroPlayHref = `${heroDetailHref}?play=1`;

  const continueWatching = useMemo(() => {
    const entries = Object.entries(watchProgress || {})
      .filter(([, v]) => v && v.time > 10)
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
      .slice(0, 12);
    return entries
      .map(([slug]) => catalog.find((c) => c.slug === slug))
      .filter((x): x is CatalogItem => Boolean(x));
  }, [watchProgress, catalog]);

  const {
    top10Today,
    trendingMovies,
    indonesianBoxOffice,
    popularSeries,
    asianKdrama,
    animeCollection,
    actionSciFi,
    horrorThrillers,
    imdbMasterpieces
  } = useMemo(() => {
    const isIndo = (x: CatalogItem) =>
      x.country === 'Indonesia' || x.country === 'ID' || x.originalLanguage === 'id';

    const movies = catalog.filter((x) => x.type === 'movie');
    const series = catalog.filter((x) => x.type === 'series');
    const indoItems = catalog.filter(isIndo);

    const priorityTop10 = [
      'the-odyssey-2026',
      'avatar-fire-and-ash-2025-tt1757678',
      'zootopia-2-2025-tt26443597',
      'spider-man-brand-new-day-2026-tt22084616',
      'superman-2025-tt5950044',
      'a-minecraft-movie-2025',
      'jurassic-world-rebirth-2025-tt31036941',
      'dune-part-two-2024',
      'sinners-2025-tt31193180',
      'deadpool-and-wolverine-2024'
    ];

    const top10List = [
      ...(priorityTop10.map((s) => catalog.find((x) => x.slug === s)).filter(Boolean) as CatalogItem[]),
      ...catalog.filter((x) => !isIndo(x) && parseFloat(x.voteAverage || '0') >= 8.0)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 10);

    const top10Set = new Set(top10List.map((x) => x.slug));

    const trendingList = movies
      .filter((x) => !isIndo(x) && !top10Set.has(x.slug) && x.year >= 2021 && parseFloat(x.voteAverage || '0') >= 6.4)
      .slice(0, 18);

    const priorityIndoSlugs = [
      'agak-laen-2024-1214314',
      'agak-laen-2024',
      'mencuri-raden-saleh-2022-836225',
      'mencuri-raden-saleh-2022',
      'siksa-kubur-2024',
      'di-ambang-kematian-2023',
      'pemandi-jenazah-2024',
      'sekawan-limo-2024',
      'pengabdi-setan-2-communion-2022',
      'kkn-di-desa-penari-2022',
      '13-bom-di-jakarta-2023',
      'miracle-in-cell-no-7-indonesia-2022',
      'the-raid-2-berandal-2014',
      'the-raid-redemption-2012',
      'jatuh-cinta-seperti-di-film-film-2023',
      'petualangan-sherina-2-2023'
    ];

    const indoBoxList = [
      ...(priorityIndoSlugs.map((s) => indoItems.find((x) => x.slug === s)).filter(Boolean) as CatalogItem[]),
      ...indoItems.filter((x) => Boolean(x.poster))
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 20);

    const seriesList = series.filter((x) => !isIndo(x)).slice(0, 18);

    const kdramaList = catalog
      .filter(
        (x) =>
          x.country === 'South Korea' ||
          x.originalLanguage === 'ko' ||
          (!isIndo(x) && ['Japan', 'Thailand', 'China', 'Hong Kong', 'India'].includes(x.country))
      )
      .slice(0, 18);

    const animeList = catalog
      .filter((x) => x.genres.some((g) => ['Animation', 'Animasi', 'Anime'].includes(g)))
      .slice(0, 18);

    const actionList = movies
      .filter(
        (x) =>
          !isIndo(x) &&
          !top10Set.has(x.slug) &&
          x.genres.some((g) => ['Action', 'Sci-Fi', 'Science Fiction', 'Adventure'].includes(g))
      )
      .slice(0, 18);

    const horrorList = movies
      .filter((x) => x.genres.some((g) => ['Horror', 'Horor', 'Thriller', 'Mystery'].includes(g)))
      .slice(0, 18);

    const classicsList = movies
      .filter((x) => !isIndo(x) && parseFloat(x.voteAverage || '0') >= 8.3 && Boolean(x.backdrop))
      .slice(0, 14);

    return {
      top10Today: top10List,
      trendingMovies: trendingList,
      indonesianBoxOffice: indoBoxList,
      popularSeries: seriesList,
      asianKdrama: kdramaList,
      animeCollection: animeList,
      actionSciFi: actionList,
      horrorThrillers: horrorList,
      imdbMasterpieces: classicsList
    };
  }, [catalog]);

  const showHeroLogo = Boolean(currentHero?.logo && !failedLogos[currentHero.slug]);
  const heroScore =
    currentHero?.voteAverage && Number(currentHero.voteAverage) > 0
      ? Number(currentHero.voteAverage).toFixed(1)
      : '8.2';

  return (
    <div style={{ backgroundColor: '#0a0912' }}>
      {/* Full-bleed Widescreen Hero Banner */}
      <section aria-label="Tayangan unggulan" className="cx-hero">
        <img
          key={currentHero.slug}
          src={currentHero.backdrop || currentHero.poster}
          alt=""
          width={1600}
          height={900}
          fetchPriority="high"
          loading="eager"
          decoding="async"
          draggable={false}
          className="cx-hero-bg cx-kenburns"
        />
        <div aria-hidden="true" className="cx-hero-scrim-bottom" />
        <div aria-hidden="true" className="cx-hero-scrim-left" />

        <div className="cx-container cx-hero-content">
          <div className="max-w-2xl">
            {showHeroLogo ? (
              <>
                <h1 className="sr-only">{currentHero.title}</h1>
                <img
                  src={currentHero.logo}
                  alt={currentHero.title}
                  width={480}
                  height={150}
                  draggable={false}
                  onError={() => setFailedLogos((prev) => ({ ...prev, [currentHero.slug]: true }))}
                  className="cx-hero-logo"
                />
              </>
            ) : (
              <h1 className="cx-hero-title cx-text-shadow">{currentHero.title}</h1>
            )}

            <div className="cx-meta-row">
              <span className="cx-rating-badge">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="#e11d2e" aria-hidden="true">
                  <path d="M12 2 15 8.6l7 1-5 4.9 1.2 7L12 18l-6.2 3.5L7 14.5l-5-4.9 7-1z" />
                </svg>
                <span>{heroScore}</span>
              </span>
              {currentHero.year ? (
                <>
                  <span aria-hidden="true" className="cx-dot-sep">•</span>
                  <span>{currentHero.year}</span>
                </>
              ) : null}
              {(currentHero.genres || []).slice(0, 3).map((g) => (
                <React.Fragment key={g}>
                  <span aria-hidden="true" className="cx-dot-sep">•</span>
                  <span>{g}</span>
                </React.Fragment>
              ))}
            </div>

            {currentHero.overview && (
              <p className="cx-hero-overview">{currentHero.overview}</p>
            )}

            <div className="cx-cta-row">
              <Link href={heroPlayHref} className="cx-btn-play">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M6 4v16l14-8z" />
                </svg>
                <span>Play</span>
              </Link>

              <Link href={heroDetailHref} className="cx-btn-secondary">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
                <span>More Info</span>
              </Link>
            </div>

            <div className="cx-hero-indicators">
              {heroSlides.map((slide, idx) => (
                <button
                  key={slide.slug}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  aria-label={`Slide ${idx + 1}: ${slide.title}`}
                  aria-current={idx === heroIdx ? 'true' : 'false'}
                  className="cx-slide-hit"
                >
                  <span className="cx-slide-bar" />
                </button>
              ))}

              <button
                type="button"
                onClick={() => setHeroPaused((p) => !p)}
                aria-label={heroPaused ? 'Putar rotasi slide otomatis' : 'Jeda rotasi slide otomatis'}
                aria-pressed={heroPaused}
                title={heroPaused ? 'Putar slide' : 'Jeda slide'}
                className="cx-pause-btn"
              >
                {heroPaused ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M6 4v16l14-8z" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Content Rows Stack */}
      <div className="cx-rows-stack">
        {continueWatching.length > 0 && (
          <ShelfRow
            id="cx-row-continue"
            title="Continue Watching"
            items={continueWatching}
            seeAllHref="/watchlist"
          />
        )}

        <ShelfRow
          id="cx-row-top10"
          title="TOP 10 Today"
          items={top10Today}
          ranked
        />

        <ServiceStrip />

        <ShelfRow
          id="cx-row-trending"
          title="Trending Movies"
          items={trendingMovies}
          seeAllHref="/movie"
        />

        <ShelfRow
          id="cx-row-indo"
          title="Box Office Indonesia"
          badge={`${String(eraStats?.indoCount || 2223).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} Judul`}
          items={indonesianBoxOffice}
          seeAllHref="/country/indonesia"
        />

        <ShelfRow
          id="cx-row-series"
          title="Popular TV Series"
          items={popularSeries}
          seeAllHref="/series"
        />

        <ShelfRow
          id="cx-row-kdrama"
          title="K-Drama & Asian Hits"
          items={asianKdrama}
          seeAllHref="/country/south-korea"
        />

        <ShelfRow
          id="cx-row-anime"
          title="Anime & Animation"
          items={animeCollection}
          seeAllHref="/genre/animation"
        />

        <ShelfRow
          id="cx-row-action"
          title="Action & Sci-Fi"
          items={actionSciFi}
          seeAllHref="/genre/action"
        />

        <ShelfRow
          id="cx-row-horror"
          title="Horror & Thriller"
          items={horrorThrillers}
          seeAllHref="/genre/horror"
        />

        <ShelfRow
          id="cx-row-classics"
          title="Top Rated Classics"
          items={imdbMasterpieces}
          seeAllHref="/trending"
          variant="landscape"
        />

        {/* Product-specific FAQ Section */}
        <section aria-label="Pertanyaan umum seputar pemutaran" className="cx-container pt-4">
          <div className="cx-row-head">
            <h2 className="cx-sec-heading">
              <span className="cx-accent-bar" aria-hidden="true" />
              <span>Panduan Pemutaran</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {buildFaqItems(eraStats?.total).map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-xl border border-white/10 overflow-hidden transition-colors"
                  style={{ backgroundColor: '#12111c' }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between text-left p-4 gap-3 text-sm font-semibold text-white hover:bg-white/5"
                  >
                    <span>{faq.q}</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#a1a1aa"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="shrink-0"
                      style={{
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 180ms ease'
                      }}
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs sm:text-sm leading-relaxed" style={{ color: '#d4d4d8' }}>
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
