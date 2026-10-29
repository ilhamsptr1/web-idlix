'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import ContentCard from './ContentCard';
import { useApp } from '@/context/AppContext';

const FAQ_ITEMS = [
  {
    q: 'Apakah semua film dan series memiliki subtitle Bahasa Indonesia?',
    a: 'Ya, seluruh katalog film dan serial di IMovie telah dilengkapi dengan Subtitle Bahasa Indonesia (Sub Indo). Anda dapat mengaktifkan atau mengatur subtitle secara langsung melalui tombol CC di dalam pemutar video.'
  },
  {
    q: 'Bagaimana jika pemutar video mengalami buffering atau server tidak merespons?',
    a: 'Setiap tayangan didukung oleh 6 server streaming cadangan (Server 1 hingga Server 6). Jika pemutar utama sedang lambat di jaringan internet Anda, cukup klik salah satu tombol server alternatif di bawah video untuk berpindah server tanpa memuat ulang halaman.'
  },
  {
    q: 'Bagaimana cara memilih Season dan Episode untuk serial drama atau series?',
    a: 'Pada halaman pemutar series, klik tombol "Daftar Episode" di sisi kanan pemutar. Panel laci episode akan terbuka, memungkinkan Anda memilih nomor season dan episode yang ingin ditonton dengan cepat.'
  },
  {
    q: 'Apakah IMovie bisa ditonton dengan lancar di smartphone atau Smart TV?',
    a: 'Tentu. Tampilan antarmuka IMovie sepenuhnya responsif dan dioptimalkan untuk browser mobile (Android dan iOS), tablet, laptop, hingga browser bawaan Smart TV tanpa memerlukan aplikasi tambahan.'
  },
  {
    q: 'Mengapa video tidak langsung bersuara saat pertama kali diputar?',
    a: 'Kebijakan privasi browser modern (seperti Chrome, Safari, dan Edge) sering kali membisukan video putar otomatis. Anda cukup menekan tombol speaker atau volume di bilah kontrol pemutar untuk mendengarkan audio secara normal.'
  }
];

export interface CatalogEraStats {
  total: number;
  indoCount?: number;
  era1990s: number;
  era2000s: number;
  era2010s: number;
  era2020s: number;
}

export default function HomeView({
  catalog,
  eraStats
}: {
  catalog: CatalogItem[];
  eraStats?: CatalogEraStats;
}) {
  const {
    openTrailer,
    watchlist,
    downloadedSlugs,
    watchProgress,
    toggleWatchlist,
    toggleDownload,
    appSettings,
    updateAppSettings
  } = useApp();

  const heroSlides = useMemo(
    () =>
      [
        catalog.find((x) => x.slug === 'dune-part-two-2024'),
        catalog.find((x) => x.slug === 'deadpool-and-wolverine-2024'),
        catalog.find((x) => x.slug === 'oppenheimer-2023'),
        catalog.find((x) => x.slug === 'the-batman-2022'),
        catalog.find((x) => x.slug === 'spider-man-no-way-home-2021'),
        catalog.find((x) => x.slug === 'john-wick-chapter-4-2023'),
        catalog.find((x) => x.slug === 'cyberpunk-edgerunners-2022'),
        ...catalog.slice(0, 10)
      ]
        .filter((x): x is CatalogItem => Boolean(x))
        .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
        .slice(0, 9),
    [catalog]
  );

  const [heroIdx, setHeroIdx] = useState(0);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeGlassTab, setActiveGlassTab] = useState<
    'all' | 'indo' | 'era90s' | 'originals' | 'top10' | '4k' | 'scifi' | 'series' | 'family'
  >('all');

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroSlides.length);
    }, 8500);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const currentHero = heroSlides[heroIdx] || catalog[0];
  const heroHref = `/${currentHero.type === 'series' ? 'series' : 'movie'}/${currentHero.slug}`;
  const inWatchlist = watchlist.includes(currentHero.slug);
  const isDownloaded = downloadedSlugs.includes(currentHero.slug);

  const {
    moviesAll,
    seriesAll,
    featuredPremieres,
    top10Movies,
    top10Series,
    indoAll,
    indonesianBoxOffice,
    indonesianAction,
    indonesianHorror,
    indonesianDramaComedy,
    indonesianSpotlight,
    greatMovies,
    newReleases,
    imdbMasterpieces,
    actionSciFi,
    horrorThrillers,
    comedyRomance,
    crimeMystery,
    animationFamily,
    bingeSeries,
    era1990sAll,
    era2000sAll,
    era2010sAll,
    era2020sAll,
    era1990sTop,
    era2000sTop,
    era2010sTop,
    era2020sTop
  } = useMemo(() => {
    const movies = catalog.filter((x) => x.type === 'movie');
    const series = catalog.filter((x) => x.type === 'series');

    const isMainstreamFeature = (x: CatalogItem) =>
      x.type === 'movie' &&
      !x.genres.some((g) => g === 'Documentary' || g === 'Music') &&
      !x.title.includes('Trilogy:');

    const isIndo = (x: CatalogItem) =>
      x.country === 'Indonesia' || x.country === 'ID' || x.originalLanguage === 'id';

    const indoItems = catalog.filter(isIndo);

    const indonesianBoxOfficeList = [
      ...indoItems.filter((x) =>
        [
          'agak-laen-2024',
          'siksa-kubur-2024',
          'pengabdi-setan-2-communion-2022',
          'pengabdi-setan-2017',
          'kkn-di-desa-penari-2022',
          'badarawuhi-di-desa-penari-2024',
          'sewu-dino-2023',
          'vina-sebelum-7-hari-2024',
          'ipar-adalah-maut-2024',
          'sekawan-limo-2024',
          'waktu-maghrib-2023',
          'sijjin-2023',
          'pemandi-jenazah-2024',
          'di-ambang-kematian-2023',
          'mencuri-raden-saleh-2022',
          '13-bom-di-jakarta-2023',
          'the-big-4-2022',
          'the-raid-redemption-2012',
          'the-raid-2-berandal-2014',
          'dilan-1990-2018',
          'dilan-1991-2019',
          'laskar-pelangi-2008',
          'petualangan-sherina-2-2023',
          'cek-toko-sebelah-2016',
          'imperfect-karier-cinta-timbangan-2019',
          'miracle-in-cell-no-7-indonesia-2022',
          'budi-pekerti-2023',
          'jatuh-cinta-seperti-di-film-film-2023'
        ].includes(x.slug)
      ),
      ...indoItems
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 24);

    const indonesianActionList = indoItems.filter((x) =>
      x.genres.some((g) => ['Aksi', 'Action', 'Petualangan', 'Adventure', 'Kejahatan', 'Crime'].includes(g))
    );

    const indonesianHorrorList = indoItems.filter((x) =>
      x.genres.some((g) => ['Horor', 'Horror', 'Misteri', 'Mystery', 'Thriller'].includes(g))
    );

    const indonesianDramaComedyList = indoItems.filter(
      (x) =>
        x.genres.some((g) =>
          ['Drama', 'Komedi', 'Comedy', 'Romance', 'Romantis', 'Keluarga', 'Musikal'].includes(g)
        ) && !indonesianHorrorList.some((h) => h.slug === x.slug)
    );

    const e1990s = catalog.filter((x) => x.year >= 1990 && x.year <= 1999);
    const e2000s = catalog.filter((x) => x.year >= 2000 && x.year <= 2009);
    const e2010s = catalog.filter((x) => x.year >= 2010 && x.year <= 2019);
    const e2020s = catalog.filter((x) => x.year >= 2020 && x.year <= 2025);

    const top10MovieSlugs = [
      'dune-part-two-2024',
      'oppenheimer-2023',
      'deadpool-and-wolverine-2024',
      'the-batman-2022',
      'spider-man-no-way-home-2021',
      'john-wick-chapter-4-2023',
      'interstellar-2014-tt0816692',
      'the-dark-knight-2008-tt0468569',
      'inception-2010-tt1375666',
      'avatar-the-way-of-water-2022-tt1630029'
    ];
    const top10MoviesList = [
      ...top10MovieSlugs.map((s) => catalog.find((x) => x.slug === s)).filter(Boolean) as CatalogItem[],
      ...movies.filter((x) => !isIndo(x) && parseFloat(x.voteAverage) >= 8.0)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 10);

    const top10Slugs = new Set(top10MoviesList.map((x) => x.slug));

    const top10SeriesSlugs = [
      'breaking-bad-2008-tt0903747',
      'shogun-2024',
      'cyberpunk-edgerunners-2022',
      'the-wire-2002',
      'succession-2018',
      'chernobyl-2019',
      'peaky-blinders-2013',
      'the-penguin-2024',
      'rome-2005',
      'modern-family-2009'
    ];
    const top10SeriesList = [
      ...top10SeriesSlugs.map((s) => catalog.find((x) => x.slug === s)).filter(Boolean) as CatalogItem[],
      ...series.filter((x) => !isIndo(x) && parseFloat(x.voteAverage) >= 8.5)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 10);

    const top10SeriesSlugsSet = new Set(top10SeriesList.map((x) => x.slug));

    const masterpieceSlugs = [
      'the-shawshank-redemption-1994-tt0111161',
      'the-godfather-1972-tt0068646',
      'the-dark-knight-2008-tt0468569',
      'the-lord-of-the-rings-the-return-of-the-king-2003-tt0167260',
      'the-lord-of-the-rings-the-fellowship-of-the-ring-2001-tt0120737',
      'the-lord-of-the-rings-the-two-towers-2002',
      'pulp-fiction-1994-tt0110912',
      'forrest-gump-1994-tt0109830',
      'fight-club-1999-tt0137523',
      'the-matrix-1999-tt0133093',
      'gladiator-2000-tt0172495',
      'spider-man-across-the-spider-verse-2023'
    ];
    const imdbMasterpiecesList = [
      ...masterpieceSlugs.map((s) => catalog.find((x) => x.slug === s)).filter(Boolean) as CatalogItem[],
      ...movies.filter((x) => !isIndo(x) && isMainstreamFeature(x) && parseFloat(x.voteAverage) >= 8.5)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 16);

    const newReleasesList = [
      ...catalog.filter(
        (x) =>
          x.type === 'movie' &&
          x.year >= 2024 &&
          !isIndo(x) &&
          isMainstreamFeature(x) &&
          !['dune-part-two-2024', 'deadpool-and-wolverine-2024'].includes(x.slug)
      ),
      ...indoItems.filter((x) =>
        x.year >= 2024 &&
        ['agak-laen-2024', 'siksa-kubur-2024', 'badarawuhi-di-desa-penari-2024', 'sekawan-limo-2024'].includes(x.slug)
      )
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 14);

    // Live-Action Action & Sci-Fi (excludes Top 10 to guarantee fresh discoveries)
    const actionSciFiList = [
      ...movies.filter(
        (x) =>
          !isIndo(x) &&
          !(x.genres || []).includes('Animation') &&
          (x.genres || []).some((g) => ['Action', 'Sci-Fi', 'Adventure', 'Aksi', 'Petualangan'].includes(g)) &&
          !top10Slugs.has(x.slug)
      ).slice(0, 14),
      ...indonesianActionList.slice(0, 3)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 16);

    // Dedicated Horror & Psychological Thrillers (pure horror, no blockbusters)
    const horrorThrillersList = [
      ...movies.filter(
        (x) =>
          !isIndo(x) &&
          !(x.genres || []).includes('Animation') &&
          (x.genres || []).some((g) => ['Horror', 'Kengerian'].includes(g)) &&
          !top10Slugs.has(x.slug)
      ).slice(0, 12),
      ...indonesianHorrorList.slice(0, 5)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 16);

    // Comedy & Warm Romance (pure comedy & romance, excludes horror/action)
    const comedyRomanceList = [
      ...movies.filter(
        (x) =>
          !isIndo(x) &&
          !(x.genres || []).includes('Animation') &&
          !(x.genres || []).some((g) => ['Action', 'Horror', 'Kengerian'].includes(g)) &&
          (x.genres || []).some((g) => ['Comedy', 'Romance', 'Komedi', 'Romantis'].includes(g)) &&
          !top10Slugs.has(x.slug)
      ).slice(0, 12),
      ...indonesianDramaComedyList.slice(0, 5)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 16);

    // Asian & Anime Spotlight (Japan, Korea & International acclaim)
    const isAsia = (x: CatalogItem) =>
      x.country === 'Japan' ||
      x.originalLanguage === 'ja' ||
      x.country === 'South Korea' ||
      x.country === 'KR' ||
      x.originalLanguage === 'ko';

    const asianCinemaList = catalog.filter(isAsia);
    const internationalAcclaimed = movies.filter(
      (x) =>
        !isIndo(x) &&
        !isAsia(x) &&
        parseFloat(x.voteAverage || '0') >= 7.8 &&
        !top10Slugs.has(x.slug) &&
        x.year >= 2022
    );

    const indonesianSpotlightList = [
      ...asianCinemaList,
      ...internationalAcclaimed.slice(0, 6)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 16);

    // Great Movies: Acclaimed classics and top catalog features (excludes Top 10)
    const greatMoviesList = [
      ...movies.filter(
        (x) =>
          !isIndo(x) &&
          parseFloat(x.voteAverage || '0') >= 7.6 &&
          !top10Slugs.has(x.slug)
      ).slice(0, 14),
      ...indonesianBoxOfficeList.slice(4, 8)
    ]
      .filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i)
      .slice(0, 16);

    return {
      moviesAll: movies,
      seriesAll: series,
      featuredPremieres: [
        ...top10MoviesList.slice(0, 6),
        ...top10SeriesList.slice(0, 4),
        ...indonesianBoxOfficeList.slice(0, 2)
      ].filter((x, i, a) => a.findIndex((y) => y.slug === x.slug) === i),
      top10Movies: top10MoviesList,
      top10Series: top10SeriesList,
      indoAll: indoItems,
      indonesianBoxOffice: indonesianBoxOfficeList,
      indonesianAction: indonesianActionList,
      indonesianHorror: indonesianHorrorList,
      indonesianDramaComedy: indonesianDramaComedyList,
      indonesianSpotlight: indonesianSpotlightList,
      greatMovies: greatMoviesList,
      newReleases: newReleasesList,
      imdbMasterpieces: imdbMasterpiecesList,
      actionSciFi: actionSciFiList,
      horrorThrillers: horrorThrillersList,
      comedyRomance: comedyRomanceList,
      crimeMystery: movies
        .filter((x) => !isIndo(x) && x.genres.some((g) => ['Crime', 'Mystery', 'Drama'].includes(g)))
        .slice(0, 16),
      animationFamily: catalog
        .filter((x) => x.genres.some((g) => ['Animation', 'Fantasy', 'Family'].includes(g)))
        .slice(0, 16),
      bingeSeries: top10SeriesList.concat(series.filter((x) => !isIndo(x)).slice(10, 26)).slice(0, 16),
      era1990sAll: e1990s,
      era2000sAll: e2000s,
      era2010sAll: e2010s,
      era2020sAll: e2020s,
      era1990sTop: e1990s.filter(isMainstreamFeature).slice(0, 16),
      era2000sTop: e2000s.filter(isMainstreamFeature).slice(0, 16),
      era2010sTop: e2010s.filter(isMainstreamFeature).slice(0, 16),
      era2020sTop: e2020s.filter(isMainstreamFeature).slice(0, 16)
    };
  }, [catalog]);

  // Build Up Next queue from watchProgress + watchlist
  const upNextItems = useMemo(() => {
    const upNextSlugs = Array.from(new Set([...Object.keys(watchProgress), ...watchlist]));
    return upNextSlugs
      .map((slug) => catalog.find((c) => c.slug === slug))
      .filter((x): x is CatalogItem => Boolean(x))
      .slice(0, 14);
  }, [watchProgress, watchlist, catalog]);

  const scrollRow = (rowId: string, dir: 'left' | 'right') => {
    const el = document.getElementById(rowId);
    if (!el) return;
    el.scrollBy({ left: dir === 'left' ? -780 : 780, behavior: 'smooth' });
  };

  const renderShelf = (
    rowId: string,
    title: string,
    subtitle: string | null,
    href: string,
    items: CatalogItem[],
    options?: { variant?: 'poster' | 'landscape'; ranked?: boolean; badge?: string }
  ) => {
    const variant = options?.variant || 'poster';
    const ranked = options?.ranked || false;
    const badge = options?.badge;

    return (
      <section className="atv-shelf group/shelf" aria-label={title}>
        <div className="atv-shelf-header">
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <Link href={href} className="atv-shelf-title-link">
                <span>{title}</span>
                <span className="atv-shelf-chevron">›</span>
              </Link>
              {badge && <span className="atv-shelf-count-badge">{badge}</span>}
            </div>
            {subtitle && <p className="text-xs text-white/50 mt-0.5">{subtitle}</p>}
          </div>
          <Link href={href} className="atv-see-all-btn">
            <span>Lihat Semua</span>
            <span>›</span>
          </Link>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => scrollRow(rowId, 'left')}
            aria-label="Previous Page"
            className="atv-shelf-arrow items-center justify-center absolute left-2 top-1/2 -translate-y-1/2 z-20 atv-paddle-btn opacity-0 group-hover/shelf:opacity-100"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => scrollRow(rowId, 'right')}
            aria-label="Next Page"
            className="atv-shelf-arrow items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 z-20 atv-paddle-btn opacity-0 group-hover/shelf:opacity-100"
          >
            ›
          </button>

          <div id={rowId} className="atv-shelf-scroll">
            {items.map((item, idx) => (
              <ContentCard
                key={item.slug}
                item={item}
                variant={variant}
                rank={ranked ? idx + 1 : undefined}
              />
            ))}
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="bg-black text-white">
      {/* ====================================================================
          MediaShowcaseCollectionView.xaml & MediaShowcaseLockupView.xaml
          16:9 Epic Stage with Authentic Shipped SVG Metadata Badges
          ==================================================================== */}
      <section
        className="atv-hero-stage group/hero"
        data-testid="epic-stage"
        aria-label="Featured Showcase"
      >
        <img
          key={currentHero.slug}
          alt={currentHero.title}
          className="atv-hero-backdrop"
          loading="eager"
          draggable={false}
          src={currentHero.backdrop || currentHero.poster}
          onError={(e) => {
            const target = e.currentTarget;
            if (!target.dataset.retried) {
              target.dataset.retried = '1';
              setTimeout(() => {
                if (target) {
                  const base = currentHero.backdrop || currentHero.poster;
                  target.src = base.includes('?') ? `${base}&r=1` : `${base}?r=1`;
                }
              }, 300);
            }
          }}
        />
        <div className="atv-hero-vignette" />

        {/* Left / Right Paddle Buttons (MinHeight="62" MinWidth="30" CornerRadius="14") */}
        <button
          type="button"
          onClick={() => setHeroIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
          aria-label="Previous Showcase Item"
          className="atv-shelf-arrow absolute left-4 top-1/2 -translate-y-1/2 atv-paddle-btn opacity-0 group-hover/hero:opacity-100 text-2xl"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={() => setHeroIdx((prev) => (prev + 1) % heroSlides.length)}
          aria-label="Next Showcase Item"
          className="atv-shelf-arrow absolute right-4 top-1/2 -translate-y-1/2 atv-paddle-btn opacity-0 group-hover/hero:opacity-100 text-2xl"
        >
          ›
        </button>

        {/* Bottom-Left & Bottom-Right Showcase Lockup Overlay */}
        <div className="absolute inset-x-0 bottom-0 z-10 px-6 lg:px-10 pb-14 sm:pb-16 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl">
            {/* Compact showcase label */}
            <div className="atv-liquid-badge mb-3">
              <img src="/imovie-logo.png" alt="IMovie" className="h-4 w-auto" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-white/90">
                {currentHero.type === 'series' ? 'Series Pilihan IMovie' : 'Film Pilihan IMovie'}
              </span>
            </div>

            {/* LogoTemplateLarge (MaxWidth="320" MaxHeight="80") */}
            <Link href={heroHref} className="block mb-3 hover:opacity-95 transition">
              {currentHero.logo && !failedLogos[currentHero.slug] ? (
                <img
                  alt={currentHero.title}
                  src={currentHero.logo}
                  draggable={false}
                  onError={() => setFailedLogos((prev) => ({ ...prev, [currentHero.slug]: true }))}
                  className="max-h-16 sm:max-h-20 w-auto max-w-[320px] object-contain object-left drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                />
              ) : (
                <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white uppercase drop-shadow-xl">
                  {currentHero.title}
                </h1>
              )}
            </Link>

            {/* Content type and genres */}
            <div className="flex items-center flex-wrap gap-2 text-xs sm:text-sm font-semibold text-white/90 mb-2">
              <span>{currentHero.type === 'series' ? 'Series' : 'Film'}</span>
              {currentHero.genres.slice(0, 2).map((g) => (
                <React.Fragment key={g}>
                  <span className="text-white/50">·</span>
                  <span>{g}</span>
                </React.Fragment>
              ))}
            </div>

            {/* CanonicalPanelView Row 3: 3-Line Description + MORE Button */}
            <div className="relative mb-3">
              <p className="text-xs sm:text-[14px] text-white/80 leading-relaxed line-clamp-3">
                {currentHero.overview}
              </p>
            </div>

            {/* Essential metadata only */}
            <div className="flex items-center flex-wrap gap-2.5 text-xs text-white/85 font-medium mb-4">
              <span className="font-semibold text-white">{currentHero.year}</span>
              <span className="text-white/40">·</span>
              <span>
                {currentHero.type === 'series'
                  ? `${currentHero.seasons?.length || 1} Seasons`
                  : `${Math.floor(currentHero.runtime / 60)}h ${currentHero.runtime % 60}m`}
              </span>
              <span className="text-white/40">·</span>
              <span>IMDb {currentHero.voteAverage}</span>
            </div>

            {/* CanonicalPanelView Row 6: Action Buttons */}
            <div className="flex items-center flex-wrap gap-2.5">
              <Link href={`${heroHref}?play=1`} className="atv-btn-white">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
                <span>{currentHero.type === 'series' ? 'Tonton Episode 1' : 'Tonton Film'}</span>
              </Link>

              <button
                type="button"
                onClick={() => openTrailer(currentHero.title, currentHero.trailerUrl)}
                className="atv-btn-glass"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
                <span>Lihat Trailer</span>
              </button>

              <button
                type="button"
                onClick={() => toggleWatchlist(currentHero.slug)}
                title={inWatchlist ? 'Hapus dari Watchlist' : 'Tambah ke Watchlist'}
                aria-label={inWatchlist ? 'Hapus dari Watchlist' : 'Tambah ke Watchlist'}
                className="atv-btn-circle text-lg font-bold"
              >
                {inWatchlist ? '✓' : '+'}
              </button>

              <button
                type="button"
                onClick={() => toggleDownload(currentHero.slug)}
                title={isDownloaded ? 'Hapus dari Offline' : 'Simpan Offline'}
                aria-label={isDownloaded ? 'Hapus dari Offline' : 'Simpan Offline'}
                className="atv-btn-circle text-sm font-bold"
              >
                {isDownloaded ? '↓✓' : '↓'}
              </button>
            </div>
          </div>

        </div>

        {/* PipsPager Platter (MaxVisiblePips="9") */}
        <div className="atv-hero-dots-wrap">
          <nav className="atv-dots-platter" aria-label="Showcase PipsPager">
            {heroSlides.map((slide, idx) => (
              <button
                key={slide.slug}
                type="button"
                onClick={() => setHeroIdx(idx)}
                aria-label={`Slide ${idx + 1}: ${slide.title}`}
                className={`atv-dot ${idx === heroIdx ? 'atv-dot--active' : ''}`}
              />
            ))}
          </nav>
        </div>
      </section>

      {/* ====================================================================
          FLOATING CATEGORY & GENRE FILTER BAR
          ==================================================================== */}
      <div className="atv-liquid-bar-wrap">
        <div className="atv-liquid-pill-bar" role="tablist" aria-label="Category & Genre Filter">
          {[
            { id: 'all', label: `Semua (${(eraStats?.total || catalog.length).toLocaleString()}+)` },
            { id: 'indo', label: `🇮🇩 Film Indonesia (${(eraStats?.indoCount || 845).toLocaleString()})` },
            { id: 'era90s', label: 'Era 90-an – 2025' },
            { id: 'top10', label: 'Top 10 & IMDb' },
            { id: 'scifi', label: 'Aksi, Sci-Fi & Horor' },
            { id: 'family', label: 'Komedi, Romantis & Anime' },
            { id: 'series', label: 'Series' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeGlassTab === tab.id}
              onClick={() => setActiveGlassTab(tab.id as any)}
              className={`atv-liquid-pill ${activeGlassTab === tab.id ? 'atv-liquid-pill--active' : ''}`}
            >
              <span>{tab.label}</span>
            </button>
          ))}
          <Link href="/genre" className="atv-liquid-pill text-[#64b5ff] hover:text-white">
            <span>Pilih Genre ›</span>
          </Link>
        </div>
      </div>

      {/* ====================================================================
          SHELF 0: UP NEXT QUEUE (UpNextLockupView.xaml: 16:9 Chin Lockups)
          ==================================================================== */}
      {activeGlassTab === 'all' &&
        upNextItems.length > 0 &&
        renderShelf(
          'shelf-up-next',
          'Lanjutkan Menonton',
          'Lanjutkan film dan series yang belum selesai atau tersimpan di Watchlist.',
          '/watchlist',
          upNextItems,
          { variant: 'landscape' }
        )}

      {/* ====================================================================
          SHELF 1: WATCH PREMIERES & FEATURED SPOTLIGHT (16:9 Chin Lockups)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'originals') &&
        renderShelf(
          'shelf-premieres',
          'Pilihan Tayang',
          'Film dan episode pilihan dengan subtitle Bahasa Indonesia.',
          '/featured',
          featuredPremieres,
          { variant: 'landscape' }
        )}

      {/* ====================================================================
          SHELF 2: TOP 10 MOVIES (OrdinalLockupView.xaml: Top-Left 40px Gradient Number)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'top10') &&
        renderShelf(
          'shelf-top10-movies',
          '10 Film Terpopuler Hari Ini',
          'Film blockbuster dunia paling banyak ditonton di IMovie.',
          '/movie',
          top10Movies,
          { variant: 'poster', ranked: true }
        )}

      {/* ====================================================================
          SHELF 3: TOP 10 TV SHOWS (OrdinalLockupView.xaml: Top-Left 40px Gradient Number)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'top10' || activeGlassTab === 'series') &&
        renderShelf(
          'shelf-top10-series',
          '10 Serial TV Terpopuler',
          'Serial drama dan tayangan TV dunia paling banyak ditonton.',
          '/series',
          top10Series,
          { variant: 'poster', ranked: true }
        )}

      {/* ====================================================================
          SHELF 4: FILM INDONESIA PILIHAN (BOX OFFICE INDO)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'indo') &&
        indonesianBoxOffice.length > 0 &&
        renderShelf(
          'shelf-indo-boxoffice',
          '🇮🇩 Film Bioskop Indonesia Pilihan',
          'Koleksi film bioskop Indonesia terbaik, terlaris, dan peraih piala citra.',
          '/country/indonesia',
          indonesianBoxOffice,
          {
            variant: 'poster',
            badge: `🇮🇩 Box Office Indo · ${(eraStats?.indoCount || 845).toLocaleString()} Judul`
          }
        )}

      {/* ====================================================================
          SHELF 5: NEW RELEASES 4K HDR (16:9 Chin Lockups)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === '4k') &&
        renderShelf(
          'shelf-new-releases',
          'Rilisan Baru 4K HDR',
          'Film terbaru dari 2024 hingga 2026 dalam kualitas Ultra HD.',
          '/year?y=2025',
          newReleases,
          { variant: 'landscape' }
        )}

      {/* ====================================================================
          SHELF 6: IMDB TOP RATED MASTERPIECES (SUB INDO)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'top10' || activeGlassTab === '4k') &&
        renderShelf(
          'shelf-imdb-masterpieces',
          'Mahakarya Rating IMDb Tertinggi (8.5+ · Sub Indo)',
          'Film-film legendaris dengan rating tertinggi sepanjang masa lengkap dengan Subtitle Bahasa Indonesia.',
          '/trending',
          imdbMasterpieces,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 7: ACTION & SCI-FI BLOCKBUSTERS
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'scifi') &&
        renderShelf(
          'shelf-action',
          'Film Aksi & Sci-Fi Spektakuler',
          'Pertarungan epik, efek visual futuristik, dan petualangan penuh adrenalin.',
          '/genre/action',
          actionSciFi,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 8: CHILLING HORROR & THRILLERS
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'scifi') &&
        renderShelf(
          'shelf-horror',
          'Horor & Thriller Mencekam',
          'Koleksi film horor, misteri, dan ketegangan psikologis terbaik.',
          '/genre/horror',
          horrorThrillers,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 9: COMEDY & ROMANCE
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'family') &&
        renderShelf(
          'shelf-comedy-romance',
          'Komedi & Romantis',
          'Kisah cinta hangat dan gelak tawa menghibur.',
          '/genre/comedy',
          comedyRomance,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 10: ANIMATION, ANIME & FAMILY
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'family') &&
        renderShelf(
          'shelf-animation',
          'Animasi, Anime & Keluarga (Sub Indo)',
          'Tontonan penuh imajinasi untuk semua umur.',
          '/genre/animation',
          animationFamily,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 11: CRIME, MYSTERY & PSYCHOLOGICAL THRILLERS
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'scifi') &&
        renderShelf(
          'shelf-crime-mystery',
          'Kriminal, Misteri & Thriller Psikologis',
          'Investigasi rumit dan intrik penuh teka-teki.',
          '/genre/crime',
          crimeMystery,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 12: BINGE-WORTHY TV SERIES
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'series') &&
        renderShelf(
          'shelf-series-binge',
          `Serial TV Terfavorit (${seriesAll.length}+)`,
          'Serial drama pilihan dan episode marathon terbaik.',
          '/series',
          bingeSeries,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 13: INTERNATIONAL & ASIAN BOX OFFICE SPOTLIGHT (SUB INDO)
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === 'originals' || activeGlassTab === '4k') &&
        renderShelf(
          'shelf-indo-spotlight',
          'Sorotan Sinema Asia & Internasional (Jepang, Korea & Dunia)',
          'Koleksi anime legendaris, sinema Asia terpopuler, dan film festival internasional lengkap dengan Sub Indo.',
          '/genre/animation',
          indonesianSpotlight,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          SHELF 14: GREAT MOVIES NOW ON IMOVIE
          ==================================================================== */}
      {(activeGlassTab === 'all' || activeGlassTab === '4k' || activeGlassTab === 'originals') &&
        renderShelf(
          'shelf-great-movies',
          `Koleksi Mahakarya Layar Lebar (${eraStats?.total ? eraStats.total.toLocaleString() : '18.154'}+ Judul)`,
          'Pilihan film blockbuster dan mahakarya perfilman dunia dengan rating tertinggi.',
          '/movie',
          greatMovies,
          { variant: 'poster' }
        )}

      {/* ====================================================================
          INDONESIAN DEDICATED SHELVES (SHOWN UNDER TAB INDO)
          ==================================================================== */}
      {activeGlassTab === 'indo' &&
        indonesianHorror.length > 0 &&
        renderShelf(
          'shelf-indo-horror',
          'Horor Indonesia Paling Mencekam',
          'Sensasi teror gaib dan kisah mistis legendaris perfilman nusantara.',
          '/genre/horror',
          indonesianHorror,
          {
            variant: 'poster',
            badge: `🇮🇩 Horor Indo · ${indonesianHorror.length} Film`
          }
        )}

      {activeGlassTab === 'indo' &&
        indonesianAction.length > 0 &&
        renderShelf(
          'shelf-indo-action',
          'Aksi & Laga Indonesia Kelas Dunia',
          'Koreografi pencak silat mendebarkan, baku tembak, dan aksi laga terhebat perfilman nusantara.',
          '/genre/action',
          indonesianAction,
          {
            variant: 'poster',
            badge: `🇮🇩 Aksi Laga · ${indonesianAction.length} Film`
          }
        )}

      {activeGlassTab === 'indo' &&
        indonesianDramaComedy.length > 0 &&
        renderShelf(
          'shelf-indo-drama-comedy',
          'Drama & Komedi Indonesia Terbaik',
          'Kisah haru keluarga, gelak tawa komedi, dan romansa khas sinema Indonesia.',
          '/genre/drama',
          indonesianDramaComedy,
          {
            variant: 'poster',
            badge: `🇮🇩 Sinema Indo · ${indonesianDramaComedy.length} Film`
          }
        )}

      {activeGlassTab === 'indo' &&
        indoAll.length > 0 &&
        renderShelf(
          'shelf-indo-all',
          'Semua Koleksi Film & Series Indonesia',
          'Daftar lengkap film layar lebar, series, dan mahakarya perfilman Indonesia.',
          '/country/indonesia',
          indoAll,
          {
            variant: 'poster',
            badge: `${indoAll.length} Judul Lengkap`
          }
        )}

      {/* ====================================================================
          DECADE COLLECTION SHELVES (SHOWN UNDER TAB ERA 90s - 2025)
          ==================================================================== */}
      {activeGlassTab === 'era90s' &&
        renderShelf(
          'shelf-era-1990s',
          'Klasik Emas Era 90-an',
          'Mahakarya sinema legendaris tahun 1990 hingga 1999 lengkap dengan Subtitle Bahasa Indonesia.',
          '/year?era=1990s',
          era1990sTop,
          {
            variant: 'poster',
            badge: `1990–1999 · ${(eraStats?.era1990s || era1990sAll.length).toLocaleString()}+ Film`
          }
        )}

      {activeGlassTab === 'era90s' &&
        renderShelf(
          'shelf-era-2000s',
          'Film Legendaris Era 2000-an',
          'Koleksi trilogi epik dan blockbuster terbaik dekade 2000 hingga 2009 (Sub Indo).',
          '/year?era=2000s',
          era2000sTop,
          {
            variant: 'poster',
            badge: `2000–2009 · ${(eraStats?.era2000s || era2000sAll.length).toLocaleString()}+ Film`
          }
        )}

      {activeGlassTab === 'era90s' &&
        renderShelf(
          'shelf-era-2010s',
          'Box Office Terbaik Era 2010-an',
          'Deretan film peraih Oscar dan fenomena sinema dunia tahun 2010 hingga 2019 (Sub Indo).',
          '/year?era=2010s',
          era2010sTop,
          {
            variant: 'poster',
            badge: `2010–2019 · ${(eraStats?.era2010s || era2010sAll.length).toLocaleString()}+ Film`
          }
        )}

      {activeGlassTab === 'era90s' &&
        renderShelf(
          'shelf-era-2020s',
          'Blockbuster Modern Era 2020-an',
          'Rilisan terbaru dekade 2020 hingga sekarang dalam kualitas 4K HDR Dolby Vision (Sub Indo).',
          '/year?era=2020s',
          era2020sTop,
          {
            variant: 'poster',
            badge: `2020–Sekarang · ${(eraStats?.era2020s || era2020sAll.length).toLocaleString()}+ Film`
          }
        )}

      {/* ====================================================================
          FAQ ACCORDION SECTION (Pusat Bantuan & FAQ - Craft & Anti-Slop)
          ==================================================================== */}
      <section className="py-12 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <div className="relative rounded-2xl sm:rounded-3xl bg-neutral-900/80 border border-neutral-800 p-4 sm:p-8 lg:p-10 shadow-2xl backdrop-blur-sm overflow-hidden">
          {/* Subtle ambient lighting on top */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-white/[0.04] to-transparent"
            aria-hidden="true"
          />

          {/* Header */}
          <div className="relative z-10 mb-6 sm:mb-10 text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] sm:text-xs font-medium text-neutral-300 bg-neutral-800/90 border border-neutral-700/60 mb-3 sm:mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Pusat Panduan & Bantuan
            </div>
            <h2 className="text-xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white mb-2 sm:mb-3">
              Pertanyaan yang Sering Diajukan
            </h2>
            <p className="text-xs sm:text-base text-neutral-400 leading-relaxed max-w-2xl">
              Informasi praktis seputar ketersediaan subtitle Indonesia, pemilihan server pemutar cadangan, dan kemudahan navigasi episode di IMovie.
            </p>
          </div>

          {/* Accordion list */}
          <div className="relative z-10 space-y-2.5 sm:space-y-3">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className={`rounded-xl sm:rounded-2xl border transition-all duration-200 overflow-hidden ${
                    isOpen
                      ? 'bg-neutral-800/40 border-neutral-700 shadow-sm'
                      : 'bg-neutral-900/60 border-neutral-800/70 hover:bg-neutral-800/30 hover:border-neutral-700/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between text-left p-3.5 sm:p-5 gap-3 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 rounded-xl sm:rounded-2xl group"
                  >
                    <span className="text-sm sm:text-base lg:text-lg font-semibold text-neutral-100 group-hover:text-white transition-colors pr-2">
                      {faq.q}
                    </span>
                    <span
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${
                        isOpen
                          ? 'bg-white/10 text-white rotate-180'
                          : 'bg-neutral-800 text-neutral-400 group-hover:text-neutral-200'
                      }`}
                      aria-hidden="true"
                    >
                      <svg
                        className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-3.5 sm:px-5 pb-4 sm:pb-5 pt-1 text-xs sm:text-sm lg:text-base text-neutral-300 leading-relaxed border-t border-white/5 animate-fadeIn">
                      <p>{faq.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer note */}
          <div className="relative z-10 mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-neutral-800/80 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3 text-[11px] sm:text-xs text-neutral-400 text-center sm:text-left">
            <span>Masih memiliki kendala pemutaran film atau link server?</span>
            <span className="text-neutral-300 font-medium">
              Gunakan tombol server alternatif di bawah video player untuk pengalaman terbaik.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
