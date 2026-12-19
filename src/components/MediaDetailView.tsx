'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { CatalogItem } from '@/lib/store';
import IMoviePlayer from './IMoviePlayer';
import ContentCard from './ContentCard';
import { useApp } from '@/context/AppContext';

interface TMDBReview {
  id: string;
  author: string;
  username: string;
  avatar: string | null;
  rating: number | null;
  content: string;
  createdAt: string;
  url: string;
  source: string;
}

interface CastPhotoMap {
  [name: string]: string | null;
}

export default function MediaDetailView({
  item,
  related
}: {
  item: CatalogItem;
  related: CatalogItem[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const autoPlayParam = searchParams.get('play') === '1';
  const rawS = searchParams.get('s');
  const rawE = searchParams.get('e');
  const sParam = rawS ? Number(rawS) : null;
  const eParam = rawE ? Number(rawE) : null;

  const {
    watchlist,
    favourites,
    toggleWatchlist,
    toggleFavourite,
    openTrailer,
    createWatchParty,
    comments,
    addComment,
    toggleCommentLike,
    showToast,
    saveSeriesEpisode,
    getSeriesEpisode
  } = useApp();

  const [selectedSeason, setSelectedSeason] = useState<number>(() => {
    if (sParam && sParam > 0) return sParam;
    if (item.type === 'series') {
      const saved = getSeriesEpisode(item.slug);
      if (saved?.season) return saved.season;
    }
    return 1;
  });

  const [selectedEpisode, setSelectedEpisode] = useState<number>(() => {
    if (eParam && eParam > 0) return eParam;
    if (item.type === 'series') {
      const saved = getSeriesEpisode(item.slug);
      if (saved?.episode) return saved.episode;
    }
    return 1;
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlayParam);
  const [expandOverview, setExpandOverview] = useState<boolean>(false);
  const [episodeQuery, setEpisodeQuery] = useState<string>('');
  const [episodeAscending, setEpisodeAscending] = useState<boolean>(true);
  const [episodeCompactView, setEpisodeCompactView] = useState<boolean>(false);

  const castTrackRef = useRef<HTMLDivElement | null>(null);

  const seasonsList = useMemo(() => {
    if (item.seasons && item.seasons.length > 0) return item.seasons;
    if (item.type === 'series') {
      return [
        {
          seasonNumber: 1,
          name: 'Season 1',
          episodeCount: 8,
          episodes: Array.from({ length: 8 }, (_, idx) => ({
            id: `${item.slug}-s1e${idx + 1}`,
            seasonNumber: 1,
            episodeNumber: idx + 1,
            title: `Episode ${idx + 1}`,
            overview: `Episode ${idx + 1} serial ${item.title} dengan kualitas HD dan subtitle Bahasa Indonesia.`,
            stillPath: item.backdrop || item.poster,
            runtime: 45,
            airDate: `${item.year || 2024}-01-01`
          }))
        }
      ];
    }
    return [];
  }, [item.seasons, item.type, item.slug, item.title, item.backdrop, item.poster, item.year]);

  const currentSeasonObj =
    seasonsList.find((s) => s.seasonNumber === selectedSeason) || seasonsList[0];

  useEffect(() => {
    if (item.type !== 'series') return;
    const urlParams = new URLSearchParams(window.location.search);
    const hasS = urlParams.has('s');
    const hasE = urlParams.has('e');
    if (!hasS && !hasE) {
      const saved = getSeriesEpisode(item.slug);
      if (saved && (saved.season !== selectedSeason || saved.episode !== selectedEpisode)) {
        setSelectedSeason(saved.season);
        setSelectedEpisode(saved.episode);
      }
    }
  }, [item.type, item.slug, getSeriesEpisode]);

  const handleSelectEpisode = (seasonNum: number, episodeNum: number) => {
    setSelectedSeason(seasonNum);
    setSelectedEpisode(episodeNum);
    saveSeriesEpisode(item.slug, seasonNum, episodeNum);
    setIsPlaying(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('s', String(seasonNum));
      url.searchParams.set('e', String(episodeNum));
      url.searchParams.set('play', '1');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history replace errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Memutar Season ${seasonNum} Episode ${episodeNum}`);
  };

  const handleStartPlay = () => {
    setIsPlaying(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('play', '1');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClosePlay = () => {
    setIsPlaying(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('play');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
  };

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push(item.type === 'series' ? '/series' : '/movie');
    }
  };

  const [commentText, setCommentText] = useState('');
  const [commentRating, setCommentRating] = useState(9);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [tmdbReviews, setTmdbReviews] = useState<TMDBReview[]>([]);
  const [tmdbReviewsLoading, setTmdbReviewsLoading] = useState(Boolean(item.imdbId));
  const [tmdbReviewsError, setTmdbReviewsError] = useState<string | null>(null);
  const [realRtRating, setRealRtRating] = useState<string | null>(null);

  const [dynamicCast, setDynamicCast] = useState<
    Array<{ id?: string | number; name: string; character: string; profileUrl: string | null }>
  >([]);
  const [directorPhoto, setDirectorPhoto] = useState<string | null>(null);
  const [castPhotos, setCastPhotos] = useState<CastPhotoMap>({});

  useEffect(() => {
    const imdb = item.imdbId || '';
    const tmdb = item.tmdbId || '';
    const type = item.type || 'movie';
    const title = item.title || '';

    fetch(
      `/api/cast-photos?imdb=${encodeURIComponent(imdb)}&tmdb=${encodeURIComponent(String(tmdb))}&type=${encodeURIComponent(type)}&title=${encodeURIComponent(title)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.cast && data.cast.length > 0) {
          setDynamicCast(data.cast);
        }
        if (data?.photosByName) {
          setCastPhotos(data.photosByName);
        }
        if (data?.director?.profileUrl) {
          setDirectorPhoto(data.director.profileUrl);
        }
      })
      .catch(() => {});
  }, [item.imdbId, item.tmdbId, item.type, item.title]);

  useEffect(() => {
    if (autoPlayParam) {
      setIsPlaying(true);
    }
  }, [autoPlayParam]);

  const loadReviews = () => {
    if (!item.imdbId) {
      setTmdbReviewsLoading(false);
      return;
    }
    const t = item.type === 'series' ? 'tv' : 'movie';
    setTmdbReviewsLoading(true);
    setTmdbReviewsError(null);
    fetch(
      `/api/reviews?imdb=${encodeURIComponent(item.imdbId)}&type=${t}&tmdb=${item.tmdbId || ''}`
    )
      .then((r) => {
        if (!r.ok) throw new Error('Gagal memuat ulasan');
        return r.json();
      })
      .then((data) => {
        if (Array.isArray(data?.reviews)) setTmdbReviews(data.reviews);
        if (data?.rtRating) setRealRtRating(data.rtRating);
      })
      .catch(() => {
        setTmdbReviewsError('Tidak dapat mengambil ulasan eksternal saat ini.');
      })
      .finally(() => setTmdbReviewsLoading(false));
  };

  useEffect(() => {
    loadReviews();
  }, [item.imdbId, item.type, item.tmdbId]);

  const inWatchlist = watchlist.includes(item.slug);
  const inFavourites = favourites.includes(item.slug);

  const cleanOverview = useMemo(() => {
    return (item.overview || '')
      .replace(/\s*\([^)]*(?:Subtitle|Sub Indo)[^)]*\)/gi, '')
      .replace(/\.{2,}/g, '.')
      .trim();
  }, [item.overview]);

  const filteredEpisodes = useMemo(() => {
    const raw = currentSeasonObj?.episodes || [];
    const q = episodeQuery.trim().toLowerCase();
    const matched = q
      ? raw.filter(
          (ep) =>
            ep.title.toLowerCase().includes(q) ||
            String(ep.episodeNumber).includes(q) ||
            (ep.overview || '').toLowerCase().includes(q)
        )
      : [...raw];
    if (!episodeAscending) {
      return [...matched].reverse();
    }
    return matched;
  }, [currentSeasonObj, episodeQuery, episodeAscending]);

  const itemComments = comments.filter(
    (c) => c.targetSlug === item.slug || c.targetSlug === 'all'
  );

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) {
      setCommentError('Tuliskan ulasan singkat terlebih dahulu sebelum mengirim.');
      return;
    }
    setCommentError(null);
    addComment(item.slug, commentText.trim(), commentRating);
    setCommentText('');
    showToast('Ulasan Anda berhasil dikirim');
  };

  const handleStartWatchParty = () => {
    const room = createWatchParty(
      item,
      `Watch Party: ${item.title}`,
      true,
      selectedSeason,
      selectedEpisode
    );
    router.push(`/watch-party/${room.code}`);
  };

  const handleShare = () => {
    if (typeof window !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    showToast('Tautan halaman disalin ke clipboard');
  };

  const scrollCast = (dir: 'left' | 'right') => {
    if (!castTrackRef.current) return;
    castTrackRef.current.scrollBy({
      left: dir === 'left' ? -520 : 520,
      behavior: 'smooth'
    });
  };

  const castEntries = useMemo(() => {
    const list: Array<{ key: string; name: string; role: string; photo: string | null }> = [];
    const rawCast = dynamicCast.length > 0 ? dynamicCast : item.cast || [];
    rawCast.forEach((actor: any, idx: number) => {
      const name = typeof actor === 'string' ? actor : actor?.name || 'Pemeran';
      const role = typeof actor === 'string' ? 'Cast' : actor?.character || 'Cast';
      const photo =
        actor?.profileUrl ||
        castPhotos[name] ||
        (typeof actor === 'string' ? null : actor?.profilePath || null);
      list.push({
        key: `${name}-${idx}`,
        name,
        role,
        photo
      });
    });
    if (item.director) {
      list.push({
        key: `director-${item.director}`,
        name: item.director,
        role: 'Director',
        photo: directorPhoto
      });
    }
    return list;
  }, [dynamicCast, item.cast, item.director, castPhotos, directorPhoto]);

  const durationText =
    item.type === 'series'
      ? `${seasonsList.length || 1} ${seasonsList.length === 1 ? 'Season' : 'Seasons'}`
      : `${Math.floor((item.runtime || 115) / 60)}h ${(item.runtime || 115) % 60}m`;

  return (
    <div className="min-h-svh" style={{ backgroundColor: 'var(--cx-bg)', color: 'var(--cx-text)' }}>
      {/* Pre-warms streams & subtitles when !isPlaying, renders full 8-server player when isPlaying */}
      <IMoviePlayer
        item={item}
        isPlaying={isPlaying}
        onStartPlay={handleStartPlay}
        onClosePlay={handleClosePlay}
        seasonNumber={selectedSeason}
        episodeNumber={selectedEpisode}
        onSelectEpisode={handleSelectEpisode}
        onStartWatchParty={handleStartWatchParty}
        onShare={handleShare}
      />

      {/* Cinex Detail Stage + Overlapping Display Lockup (when !isPlaying) */}
      {!isPlaying ? (
        <>
          <section className="cx-detail-stage" aria-label={`Poster latar ${item.title}`}>
            <img
              src={item.backdrop || item.poster}
              alt={item.title}
              width={1600}
              height={900}
              fetchPriority="high"
              decoding="async"
              className="cx-hero-bg cx-kenburns"
            />
            <div className="cx-hero-scrim-bottom" />
            <div className="cx-hero-scrim-left" />

            {/* Top Floating Back & Trailer Circle Controls */}
            <div className="cx-detail-float-bar">
              <div className="cx-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label="Kembali ke halaman sebelumnya"
                  className="cx-float-circle"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => openTrailer(item.title, item.trailerUrl)}
                  aria-label={`Putar trailer resmi ${item.title}`}
                  title="Putar Trailer"
                  className="cx-float-circle"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Center Frosted Circular Play Button */}
            <div className="cx-center-play">
              <button
                type="button"
                onClick={handleStartPlay}
                aria-label={`Putar ${item.title} sekarang`}
                className="cx-center-play-btn"
              >
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  style={{ marginLeft: '3px' }}
                >
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
              </button>
            </div>
          </section>

          {/* Overlapping Title, Metadata, Synopsis & Rectangular CTAs */}
          <section className="cx-detail-overlap" aria-label={`Informasi utama ${item.title}`}>
            <div className="cx-container">
              <h1 className="cx-detail-title cx-text-shadow">{item.title}</h1>

              <div className="cx-meta-row" style={{ marginTop: '16px' }}>
                <span className="cx-rating-badge">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="#e11d2e" aria-hidden="true">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                  <span>{item.voteAverage || '7.8'}</span>
                </span>
                <span className="cx-dot-sep" aria-hidden="true">•</span>
                <span>{item.year}</span>
                <span className="cx-dot-sep" aria-hidden="true">•</span>
                <span>{durationText}</span>
                {item.country && (
                  <>
                    <span className="cx-dot-sep" aria-hidden="true">•</span>
                    <span>{item.country}</span>
                  </>
                )}
                {item.genres?.length > 0 && (
                  <>
                    <span className="cx-dot-sep" aria-hidden="true">•</span>
                    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px' }}>
                      {item.genres.slice(0, 3).map((g, idx) => (
                        <React.Fragment key={g}>
                          {idx > 0 && <span className="cx-dot-sep">,</span>}
                          <Link
                            href={`/genre/${g.toLowerCase().replace(/\s+/g, '-')}`}
                            style={{ color: '#f4f4f5', textDecoration: 'underline', textUnderlineOffset: '3px' }}
                          >
                            {g}
                          </Link>
                        </React.Fragment>
                      ))}
                    </span>
                  </>
                )}
              </div>

              {cleanOverview && (
                <div style={{ marginTop: '16px', maxWidth: '720px' }}>
                  <p
                    style={{
                      fontSize: '15px',
                      lineHeight: 1.65,
                      color: 'var(--cx-text-secondary)',
                      ...(expandOverview
                        ? {}
                        : {
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          })
                    }}
                  >
                    {cleanOverview}
                  </p>
                  {cleanOverview.length > 190 && (
                    <button
                      type="button"
                      onClick={() => setExpandOverview((v) => !v)}
                      style={{
                        marginTop: '8px',
                        padding: '4px 0',
                        background: 'transparent',
                        border: 0,
                        color: '#ffffff',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase'
                      }}
                    >
                      {expandOverview ? 'Show Less' : 'Read More'}
                    </button>
                  )}
                </div>
              )}

              <div className="cx-cta-row">
                <button type="button" onClick={handleStartPlay} className="cx-btn-play">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M6 4l15 8-15 8V4z" />
                  </svg>
                  <span>
                    {item.type === 'series'
                      ? `Play S${selectedSeason}:E${selectedEpisode}`
                      : 'Play'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleWatchlist(item.slug)}
                  aria-pressed={inWatchlist}
                  className="cx-btn-secondary"
                  style={
                    inWatchlist
                      ? { borderColor: 'rgba(225, 29, 46, 0.7)', background: 'rgba(225, 29, 46, 0.16)' }
                      : undefined
                  }
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {inWatchlist ? <path d="M20 6 9 17l-5-5" /> : <path d="M12 5v14M5 12h14" />}
                  </svg>
                  <span>{inWatchlist ? 'In My List' : 'My List'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openTrailer(item.title, item.trailerUrl)}
                  className="cx-btn-secondary"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m10 9 5 3-5 3V9z" />
                  </svg>
                  <span>Trailer</span>
                </button>

                <button type="button" onClick={handleStartWatchParty} className="cx-btn-secondary">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span>Watch Party</span>
                </button>

                <button type="button" onClick={handleShare} className="cx-btn-secondary">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                  <span>Share</span>
                </button>
              </div>
            </div>
          </section>
        </>
      ) : (
        /* Companion Summary Bar while Player is Open */
        <section
          aria-label="Aksi cepat pemutar"
          style={{
            backgroundColor: '#12111c',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            padding: '14px 0'
          }}
        >
          <div
            className="cx-container"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <div>
              <h1 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#ffffff' }}>
                {item.title}
                {item.type === 'series' ? ` · Season ${selectedSeason} Episode ${selectedEpisode}` : ''}
              </h1>
              <p style={{ fontSize: '12px', color: 'var(--cx-text-muted)' }}>
                {item.year} · {durationText} · {item.genres.slice(0, 3).join(', ')}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                onClick={() => openTrailer(item.title, item.trailerUrl)}
                className="cx-sort-pill"
              >
                Trailer
              </button>
              <button
                type="button"
                onClick={() => toggleWatchlist(item.slug)}
                aria-pressed={inWatchlist}
                className={`cx-sort-pill ${inWatchlist ? 'cx-sort-pill--active' : ''}`}
              >
                {inWatchlist ? 'In My List' : '+ My List'}
              </button>
              <button
                type="button"
                onClick={() => toggleFavourite(item.slug)}
                aria-pressed={inFavourites}
                className={`cx-sort-pill ${inFavourites ? 'cx-sort-pill--active' : ''}`}
              >
                {inFavourites ? 'Favorited' : 'Favorite'}
              </button>
              <button type="button" onClick={handleStartWatchParty} className="cx-sort-pill">
                Watch Party
              </button>
              <button type="button" onClick={handleShare} className="cx-sort-pill">
                Share
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Stack: Episodes, Cast, You may like, Specs & Reviews */}
      <div
        className="cx-container"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '48px',
          paddingTop: '48px',
          paddingBottom: '72px'
        }}
      >
        {/* 1. Series Episodes Section matching cinex.watch/tv/:id */}
        {item.type === 'series' && seasonsList.length > 0 && (
          <section id="episodes" aria-label="Daftar episode">
            <div className="cx-row-head" style={{ marginBottom: '18px' }}>
              <h2 className="cx-sec-heading">
                <span className="cx-accent-bar" aria-hidden="true" />
                <span>Episodes</span>
              </h2>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                {/* Season Selector Pill */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label
                    htmlFor="cx-season-select"
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: 'var(--cx-text-muted)'
                    }}
                  >
                    Season
                  </label>
                  <select
                    id="cx-season-select"
                    value={selectedSeason}
                    onChange={(e) => {
                      const s = Number(e.target.value);
                      setSelectedSeason(s);
                      setSelectedEpisode(1);
                      saveSeriesEpisode(item.slug, s, 1);
                      try {
                        const url = new URL(window.location.href);
                        url.searchParams.set('s', String(s));
                        url.searchParams.set('e', '1');
                        window.history.replaceState({}, '', url.toString());
                      } catch {
                        // Ignore
                      }
                    }}
                    style={{
                      height: '38px',
                      padding: '0 14px',
                      borderRadius: '999px',
                      border: '1px solid rgba(255, 255, 255, 0.16)',
                      backgroundColor: '#12111c',
                      color: '#ffffff',
                      fontSize: '13px',
                      fontWeight: 600
                    }}
                  >
                    {seasonsList.map((s) => (
                      <option
                        key={s.seasonNumber}
                        value={s.seasonNumber}
                        style={{ backgroundColor: '#12111c', color: '#ffffff' }}
                      >
                        Season {s.seasonNumber} ({s.episodes?.length || s.episodeCount || 0})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Search Episode Pill */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label
                    htmlFor="cx-ep-search"
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: 'var(--cx-text-muted)'
                    }}
                  >
                    Filter
                  </label>
                  <div className="cx-search-form" style={{ width: '190px', height: '38px' }}>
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
                      id="cx-ep-search"
                      type="search"
                      value={episodeQuery}
                      onChange={(e) => setEpisodeQuery(e.target.value)}
                      placeholder="Search episode..."
                      className="cx-search-input"
                    />
                  </div>
                </div>

                {/* Sort Ascending/Descending Circle Button */}
                <button
                  type="button"
                  onClick={() => setEpisodeAscending((v) => !v)}
                  aria-label={episodeAscending ? 'Urutkan dari episode terbaru' : 'Urutkan dari episode pertama'}
                  title={episodeAscending ? 'Urutan: 1 ke akhir' : 'Urutan: Akhir ke 1'}
                  className="cx-arrow-btn"
                  style={{ width: '38px', height: '38px' }}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m3 16 4 4 4-4" />
                    <path d="M7 20V4" />
                    <path d="m21 8-4-4-4 4" />
                    <path d="M17 4v16" />
                  </svg>
                </button>

                {/* List vs Compact Grid Toggle */}
                <button
                  type="button"
                  onClick={() => setEpisodeCompactView((v) => !v)}
                  aria-label={episodeCompactView ? 'Tampilan daftar detail' : 'Tampilan kisi ringkas'}
                  aria-pressed={episodeCompactView}
                  title={episodeCompactView ? 'Tampilan Daftar' : 'Tampilan Ringkas'}
                  className="cx-arrow-btn"
                  style={{
                    width: '38px',
                    height: '38px',
                    borderColor: episodeCompactView ? 'rgba(225, 29, 46, 0.6)' : undefined
                  }}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </svg>
                </button>
              </div>
            </div>

            {filteredEpisodes.length === 0 ? (
              <div
                style={{
                  padding: '32px 20px',
                  textAlign: 'center',
                  borderRadius: '12px',
                  backgroundColor: '#12111c',
                  border: '1px solid rgba(255, 255, 255, 0.08)'
                }}
              >
                <p style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>
                  Episode tidak ditemukan
                </p>
                <button
                  type="button"
                  onClick={() => setEpisodeQuery('')}
                  className="cx-sort-pill cx-sort-pill--active"
                  style={{ marginTop: '10px' }}
                >
                  Reset Pencarian Episode
                </button>
              </div>
            ) : episodeCompactView ? (
              <div className="cx-chip-row">
                {filteredEpisodes.map((ep, epIdx) => {
                  const active =
                    selectedSeason === (ep.seasonNumber || selectedSeason) &&
                    selectedEpisode === ep.episodeNumber;
                  return (
                    <button
                      key={`compact-${ep.seasonNumber || selectedSeason}-${ep.episodeNumber}-${epIdx}`}
                      type="button"
                      onClick={() =>
                        handleSelectEpisode(ep.seasonNumber || selectedSeason, ep.episodeNumber)
                      }
                      className={`cx-chip ${active ? 'cx-chip--active' : ''}`}
                    >
                      Eps {ep.episodeNumber}: {ep.title}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredEpisodes.map((ep, epIdx) => {
                  const epSeason = ep.seasonNumber || selectedSeason;
                  const isCurrent =
                    selectedSeason === epSeason && selectedEpisode === ep.episodeNumber;
                  return (
                    <button
                      key={ep.id ? `${ep.id}-${epIdx}` : `ep-row-${epSeason}-${ep.episodeNumber}-${epIdx}`}
                      type="button"
                      onClick={() => handleSelectEpisode(epSeason, ep.episodeNumber)}
                      className={`cx-ep-row ${isCurrent ? 'cx-ep-row--active' : ''}`}
                    >
                      <div className="cx-ep-thumb">
                        <img
                          src={ep.stillPath || item.backdrop || item.poster}
                          alt={`Episode ${ep.episodeNumber}: ${ep.title}`}
                          width={320}
                          height={180}
                          loading="lazy"
                          decoding="async"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            bottom: '6px',
                            right: '6px',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: 'rgba(10, 9, 18, 0.84)',
                            fontSize: '10.5px',
                            fontWeight: 600,
                            color: '#ffffff'
                          }}
                        >
                          {ep.runtime || 45}m
                        </span>
                      </div>

                      <div style={{ flex: 1, minWidth: 0, paddingTop: '2px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            flexWrap: 'wrap'
                          }}
                        >
                          <span style={{ fontSize: '14.5px', fontWeight: 700, color: '#ffffff' }}>
                            {ep.episodeNumber}. {ep.title}
                          </span>
                          {isCurrent && (
                            <span
                              style={{
                                fontSize: '10.5px',
                                fontWeight: 700,
                                letterSpacing: '0.14em',
                                textTransform: 'uppercase',
                                color: 'var(--cx-accent-bright)'
                              }}
                            >
                              {isPlaying ? 'Now Playing' : 'Selected'}
                            </span>
                          )}
                        </div>
                        <p
                          style={{
                            marginTop: '6px',
                            fontSize: '13px',
                            lineHeight: 1.5,
                            color: 'var(--cx-text-muted)',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}
                        >
                          {ep.overview}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 2. Cast Portrait Row matching cinex.watch/movie/:id */}
        {castEntries.length > 0 && (
          <section aria-label="Pemeran dan sutradara">
            <div className="cx-row-head">
              <h2 className="cx-sec-heading">
                <span className="cx-accent-bar" aria-hidden="true" />
                <span>Cast</span>
              </h2>
              <div className="cx-row-actions">
                <div className="cx-arrow-group">
                  <button
                    type="button"
                    onClick={() => scrollCast('left')}
                    aria-label="Geser daftar pemeran ke kiri"
                    className="cx-arrow-btn"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCast('right')}
                    aria-label="Geser daftar pemeran ke kanan"
                    className="cx-arrow-btn"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div ref={castTrackRef} className="cx-track no-scrollbar">
              {castEntries.map((person) => {
                const initials = person.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <div key={person.key} className="cx-cast-card">
                    <div className="cx-cast-photo" style={{ position: 'relative' }}>
                      {person.photo ? (
                        <img
                          src={person.photo}
                          alt={person.name}
                          width={240}
                          height={360}
                          loading="lazy"
                          decoding="async"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center' }}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const fb = e.currentTarget.nextElementSibling as HTMLElement | null;
                            if (fb) fb.style.display = 'grid';
                          }}
                        />
                      ) : null}
                      <div
                        style={{
                          display: person.photo ? 'none' : 'grid',
                          placeItems: 'center',
                          width: '100%',
                          height: '100%',
                          backgroundColor: '#181725',
                          color: 'var(--cx-text-secondary)',
                          fontSize: '20px',
                          fontWeight: 800,
                          letterSpacing: '0.04em'
                        }}
                      >
                        {initials}
                      </div>
                    </div>
                    <p
                      style={{
                        marginTop: '8px',
                        fontSize: '13px',
                        fontWeight: 600,
                        color: '#ffffff',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {person.name}
                    </p>
                    <p
                      style={{
                        marginTop: '2px',
                        fontSize: '11.5px',
                        color: person.role === 'Director' ? 'var(--cx-accent-bright)' : 'var(--cx-text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {person.role}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. You may like (16:9 Widescreen Landscape Cards matching cinex-detail.png) */}
        {related && related.length > 0 && (
          <section aria-label="Rekomendasi serupa">
            <div className="cx-row-head">
              <h2 className="cx-sec-heading">
                <span className="cx-accent-bar" aria-hidden="true" />
                <span>You may like</span>
              </h2>
              <div className="cx-row-actions">
                <Link
                  href={item.type === 'series' ? '/series' : '/movie'}
                  className="cx-see-all-link"
                >
                  See All
                </Link>
              </div>
            </div>

            <div className="cx-landscape-grid">
              {related.slice(0, 8).map((rel) => (
                <ContentCard key={rel.slug} item={rel} variant="landscape" widthClass="w-full" />
              ))}
            </div>
          </section>
        )}

        {/* 4. Production Details & Verified Audience Reviews */}
        <section aria-label="Detail produksi dan ulasan penonton">
          <div className="cx-row-head" style={{ marginBottom: '20px' }}>
            <h2 className="cx-sec-heading">
              <span className="cx-accent-bar" aria-hidden="true" />
              <span>Details &amp; Reviews</span>
            </h2>
            {item.imdbId && (
              <a
                href={`https://www.imdb.com/title/${item.imdbId}/reviews/`}
                target="_blank"
                rel="noopener noreferrer"
                className="cx-see-all-link"
              >
                IMDb ({item.voteAverage || '7.5'})
                {realRtRating ? ` · RT ${realRtRating}` : ''}
              </a>
            )}
          </div>

          {/* Compact Technical Spec Strip */}
          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px',
              padding: '18px',
              borderRadius: '12px',
              backgroundColor: '#12111c',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              marginBottom: '24px'
            }}
          >
            <div>
              <dt style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--cx-text-muted)' }}>
                Network / Studio
              </dt>
              <dd style={{ marginTop: '4px', fontSize: '13.5px', fontWeight: 600, color: '#ffffff' }}>
                {item.network || 'Cinema Release'}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--cx-text-muted)' }}>
                Country
              </dt>
              <dd style={{ marginTop: '4px', fontSize: '13.5px', fontWeight: 600, color: '#ffffff' }}>
                {item.country || 'International'}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--cx-text-muted)' }}>
                Release &amp; Runtime
              </dt>
              <dd style={{ marginTop: '4px', fontSize: '13.5px', fontWeight: 600, color: '#ffffff' }}>
                {item.year} · {durationText}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--cx-text-muted)' }}>
                Subtitles
              </dt>
              <dd style={{ marginTop: '4px', fontSize: '13.5px', fontWeight: 600, color: '#6ee7b7' }}>
                Bahasa Indonesia &amp; English CC
              </dd>
            </div>
          </dl>

          {/* Reviews Grid + Write Review Form */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div
              style={{
                padding: '20px',
                borderRadius: '12px',
                backgroundColor: '#12111c',
                border: '1px solid rgba(255, 255, 255, 0.09)'
              }}
            >
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#ffffff', marginBottom: '14px' }}>
                Tulis Ulasan
              </h3>
              <form onSubmit={handleSubmitComment}>
                <div style={{ marginBottom: '14px' }}>
                  <label
                    htmlFor="cx-review-rating"
                    style={{
                      display: 'block',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: 'var(--cx-text-muted)',
                      marginBottom: '6px'
                    }}
                  >
                    Rating Anda ({commentRating}/10)
                  </label>
                  <select
                    id="cx-review-rating"
                    value={commentRating}
                    onChange={(e) => setCommentRating(Number(e.target.value))}
                    style={{
                      width: '100%',
                      height: '40px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      backgroundColor: '#0a0912',
                      color: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 600
                    }}
                  >
                    {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((score) => (
                      <option key={score} value={score} style={{ backgroundColor: '#0a0912', color: '#ffffff' }}>
                        {score} / 10
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <label
                    htmlFor="cx-review-body"
                    style={{
                      display: 'block',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: 'var(--cx-text-muted)',
                      marginBottom: '6px'
                    }}
                  >
                    Komentar
                  </label>
                  <textarea
                    id="cx-review-body"
                    rows={4}
                    value={commentText}
                    onChange={(e) => {
                      setCommentText(e.target.value);
                      if (commentError) setCommentError(null);
                    }}
                    placeholder={`Bagikan pendapat Anda tentang ${item.title}...`}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: commentError
                        ? '1px solid rgba(225, 29, 46, 0.85)'
                        : '1px solid rgba(255, 255, 255, 0.14)',
                      backgroundColor: '#0a0912',
                      color: '#ffffff',
                      fontSize: '13.5px',
                      resize: 'vertical'
                    }}
                  />
                  {commentError && (
                    <p role="alert" style={{ marginTop: '6px', fontSize: '12px', color: 'var(--cx-accent-bright)' }}>
                      {commentError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="cx-chip cx-chip--active"
                  style={{ width: '100%', minHeight: '42px', borderRadius: '6px' }}
                >
                  Kirim Ulasan
                </button>
              </form>

              {itemComments.length > 0 && (
                <div
                  style={{
                    marginTop: '18px',
                    paddingTop: '14px',
                    borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  {itemComments.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: '12px',
                        borderRadius: '8px',
                        backgroundColor: '#181725',
                        border: '1px solid rgba(255, 255, 255, 0.07)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#ffffff' }}>{c.authorName}</span>
                        <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--cx-accent-bright)' }}>
                          {c.rating}/10
                        </span>
                      </div>
                      <p style={{ fontSize: '12.5px', lineHeight: 1.5, color: 'var(--cx-text-secondary)' }}>
                        {c.content}
                      </p>
                      <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '11px', color: 'var(--cx-text-muted)' }}>{c.createdAt}</span>
                        <button
                          type="button"
                          onClick={() => toggleCommentLike(c.id)}
                          aria-pressed={c.likedByMe}
                          className={`cx-sort-pill ${c.likedByMe ? 'cx-sort-pill--active' : ''}`}
                          style={{ minHeight: '26px', padding: '0 10px', fontSize: '11px' }}
                        >
                          Like ({c.likes})
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-2">
              {tmdbReviewsLoading ? (
                <div role="status" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      style={{
                        height: '164px',
                        borderRadius: '12px',
                        backgroundColor: '#12111c',
                        border: '1px solid rgba(255, 255, 255, 0.07)'
                      }}
                    />
                  ))}
                </div>
              ) : tmdbReviewsError ? (
                <div
                  role="alert"
                  style={{
                    padding: '28px 20px',
                    borderRadius: '12px',
                    backgroundColor: '#12111c',
                    border: '1px solid rgba(225, 29, 46, 0.4)',
                    textAlign: 'center'
                  }}
                >
                  <p style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>
                    {tmdbReviewsError}
                  </p>
                  <button
                    type="button"
                    onClick={loadReviews}
                    className="cx-sort-pill cx-sort-pill--active"
                    style={{ marginTop: '12px' }}
                  >
                    Muat Ulang Ulasan
                  </button>
                </div>
              ) : tmdbReviews.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {tmdbReviews.map((r) => {
                    const initials = r.author
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase() || 'U';
                    return (
                      <article
                        key={r.id}
                        style={{
                          padding: '18px',
                          borderRadius: '12px',
                          backgroundColor: '#12111c',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                              {r.avatar ? (
                                <img
                                  src={r.avatar}
                                  alt={r.author}
                                  width={36}
                                  height={36}
                                  loading="lazy"
                                  style={{ width: '36px', height: '36px', borderRadius: '999px', objectFit: 'cover', flexShrink: 0 }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: '36px',
                                    height: '36px',
                                    borderRadius: '999px',
                                    backgroundColor: '#181725',
                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                    display: 'grid',
                                    placeItems: 'center',
                                    fontSize: '12px',
                                    fontWeight: 800,
                                    color: '#ffffff',
                                    flexShrink: 0
                                  }}
                                >
                                  {initials}
                                </div>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <p style={{ fontSize: '13px', fontWeight: 700, color: '#ffffff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {r.author}
                                </p>
                                <p style={{ fontSize: '11px', color: 'var(--cx-text-muted)' }}>
                                  {r.source} · {r.createdAt}
                                </p>
                              </div>
                            </div>

                            {r.rating !== null && (
                              <span
                                style={{
                                  padding: '3px 9px',
                                  borderRadius: '999px',
                                  backgroundColor: 'rgba(225, 29, 46, 0.16)',
                                  border: '1px solid rgba(225, 29, 46, 0.45)',
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  color: '#ffffff',
                                  flexShrink: 0
                                }}
                              >
                                {r.rating}/10
                              </span>
                            )}
                          </div>

                          <p
                            style={{
                              fontSize: '13px',
                              lineHeight: 1.55,
                              color: 'var(--cx-text-secondary)',
                              display: '-webkit-box',
                              WebkitLineClamp: 5,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden'
                            }}
                          >
                            {r.content}
                          </p>
                        </div>

                        <div
                          style={{
                            marginTop: '14px',
                            paddingTop: '10px',
                            borderTop: '1px solid rgba(255, 255, 255, 0.07)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--cx-accent-bright)' }}
                          >
                            Sumber: {r.source}
                          </a>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div
                  style={{
                    padding: '44px 24px',
                    borderRadius: '12px',
                    backgroundColor: '#12111c',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    textAlign: 'center'
                  }}
                >
                  <p style={{ fontSize: '15px', fontWeight: 700, color: '#ffffff' }}>
                    Belum ada ulasan eksternal
                  </p>
                  <p style={{ marginTop: '6px', fontSize: '13px', color: 'var(--cx-text-muted)' }}>
                    Tulis ulasan pertama Anda melalui formulir di sebelah kiri.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
