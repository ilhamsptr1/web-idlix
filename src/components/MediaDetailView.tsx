'use client';

import React, { useState, useEffect, useMemo } from 'react';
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

interface CastPhotoMap { [name: string]: string | null }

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
    downloadedSlugs,
    watchedSlugs,
    toggleWatchlist,
    toggleFavourite,
    toggleDownload,
    toggleWatched,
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
            overview: `Episode ${idx + 1} serial TV ${item.title}. Nonton full episode kualitas HD dengan subtitle Bahasa Indonesia.`,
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

  // Auto-resume last watched episode if user opened series without ?s= and ?e=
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
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Memutar Season ${seasonNum} Episode ${episodeNum}`);
  };
  const [commentText, setCommentText] = useState('');
  const [commentRating, setCommentRating] = useState(10);
  const [tmdbReviews, setTmdbReviews] = useState<TMDBReview[]>([]);
  const [tmdbReviewsLoading, setTmdbReviewsLoading] = useState(true);
  const [realRtRating, setRealRtRating] = useState<string | null>(null);

  // Dynamic Cast and Director with real TMDB / IMDb headshots
  const [dynamicCast, setDynamicCast] = useState<Array<{ id?: string | number; name: string; character: string; profileUrl: string | null }>>([]);
  const [directorPhoto, setDirectorPhoto] = useState<string | null>(null);
  const [castPhotos, setCastPhotos] = useState<CastPhotoMap>({});

  const scrollRow = (rowId: string, dir: 'left' | 'right') => {
    const el = document.getElementById(rowId);
    if (!el) return;
    el.scrollBy({ left: dir === 'left' ? -780 : 780, behavior: 'smooth' });
  };

  useEffect(() => {
    const imdb = item.imdbId || '';
    const tmdb = item.tmdbId || '';
    const type = item.type || 'movie';
    const title = item.title || '';

    fetch(
      `/api/cast-photos?imdb=${encodeURIComponent(imdb)}&tmdb=${encodeURIComponent(tmdb)}&type=${encodeURIComponent(type)}&title=${encodeURIComponent(title)}`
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

  // Fetch real TMDB reviews
  useEffect(() => {
    if (!item.imdbId) return;
    const t = item.type === 'series' ? 'tv' : 'movie';
    setTmdbReviewsLoading(true);
    fetch(
      `/api/reviews?imdb=${encodeURIComponent(item.imdbId)}&type=${t}&tmdb=${item.tmdbId || ''}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.reviews?.length) setTmdbReviews(data.reviews);
        if (data?.rtRating) setRealRtRating(data.rtRating);
      })
      .catch(() => {})
      .finally(() => setTmdbReviewsLoading(false));
  }, [item.imdbId, item.type, item.tmdbId]);

  const inWatchlist = watchlist.includes(item.slug);
  const inFavourites = favourites.includes(item.slug);
  const isDownloaded = downloadedSlugs.includes(item.slug);
  const isWatched = watchedSlugs.includes(item.slug);

  const cleanOverview = useMemo(() => {
    return (item.overview || '')
      .replace(/\s*\([^)]*(?:Subtitle|Sub Indo)[^)]*\)/gi, '')
      .replace(/\.{2,}/g, '.')
      .trim();
  }, [item.overview]);

  const itemComments = comments.filter(
    (c) => c.targetSlug === item.slug || c.targetSlug === 'all'
  );

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(item.slug, commentText.trim(), commentRating);
    setCommentText('');
  };

  const handleStartWatchParty = () => {
    const room = createWatchParty(
      item,
      `SharePlay: ${item.title}`,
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
    showToast('Link copied to clipboard!');
  };

  return (
    <div className="min-h-svh bg-black text-white">
      {/* ====================================================================
          CanonicalBannerView.xaml + CanonicalPanelView.xaml OR Active Player
          ==================================================================== */}
      <IMoviePlayer
        item={item}
        isPlaying={isPlaying}
        onStartPlay={() => setIsPlaying(true)}
        onClosePlay={() => setIsPlaying(false)}
        seasonNumber={selectedSeason}
        episodeNumber={selectedEpisode}
        onSelectEpisode={handleSelectEpisode}
        onStartWatchParty={handleStartWatchParty}
        onShare={handleShare}
      />

      {/* ====================================================================
          Active Video Companion Bar (Only visible when video is actively playing)
          ==================================================================== */}
      {isPlaying && (
        <div className="atv-chin-bar border-b border-white/15">
          <div className="max-w-[1440px] w-full mx-auto px-6 lg:px-10 py-2.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openTrailer(item.title, item.trailerUrl)}
                className="atv-liquid-pill"
              >
                <span>🎬 Trailer</span>
              </button>

              <button
                type="button"
                onClick={() => toggleWatchlist(item.slug)}
                className={`atv-liquid-pill ${inWatchlist ? 'atv-liquid-pill--active' : ''}`}
              >
                <span>{inWatchlist ? '✓ Di Watchlist' : '+ Watchlist'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleDownload(item.slug)}
                className={`atv-liquid-pill ${isDownloaded ? 'atv-liquid-pill--active' : ''}`}
              >
                <span>{isDownloaded ? '↓ Tersimpan' : '↓ Unduh'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleWatched(item.slug)}
                className={`atv-liquid-pill ${isWatched ? 'atv-liquid-pill--active' : ''}`}
              >
                <span>{isWatched ? '✓ Ditonton' : '○ Tandai Ditonton'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFavourite(item.slug)}
                className={`atv-liquid-pill ${inFavourites ? 'atv-liquid-pill--active' : ''}`}
              >
                <span>{inFavourites ? '♥ Favorit' : '♡ Favorit'}</span>
              </button>

              <button
                type="button"
                onClick={handleStartWatchParty}
                className="atv-liquid-pill"
              >
                <span>👥 SharePlay</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="atv-liquid-pill"
              >
                <span>↗ Bagikan</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-white/60">
              <img src="/imovie-logo.png" alt="IMovie" className="h-3.5 w-auto" />
              {item.genres.map((g, idx) => (
                <React.Fragment key={g}>
                  {idx > 0 && <span>·</span>}
                  <Link href={`/genre/${g.toLowerCase().replace(/\s+/g, '-')}`} className="text-white/90 hover:underline">
                    {g}
                  </Link>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MAIN CANONICAL DOCUMENT SECTIONS
          ==================================================================== */}
      <div className="max-w-[1440px] mx-auto px-6 lg:px-10 py-10 space-y-12">
        {/* 1. EpisodeCollectionView.xaml + EpisodeLockupView.xaml (Season ComboBox + 16:9 Cards) */}
        {item.type === 'series' && seasonsList && seasonsList.length > 0 && (
          <section className="pb-10 border-b border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-4">
                {/* Authentic EpisodeCollectionView.xaml ComboHeader Dropdown */}
                <div className="relative">
                  <select
                    aria-label="Select Season"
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
                      } catch {}
                    }}
                    className="bg-[#1c1c1e] hover:bg-[#2c2c2e] text-white text-base sm:text-lg font-bold px-4 py-2 rounded-xl border border-white/15 outline-none cursor-pointer"
                  >
                    {seasonsList.map((s) => (
                      <option key={s.seasonNumber} value={s.seasonNumber}>
                        Season {s.seasonNumber} ({s.episodes?.length || s.episodeCount || 0} Episodes)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quick Season Pill Switcher */}
                <div className="hidden sm:flex items-center gap-2 overflow-x-auto scrollbar-hide">
                  {seasonsList.map((s) => {
                    const active = selectedSeason === s.seasonNumber;
                    return (
                      <button
                        key={s.seasonNumber}
                        type="button"
                        onClick={() => {
                          setSelectedSeason(s.seasonNumber);
                          setSelectedEpisode(1);
                          saveSeriesEpisode(item.slug, s.seasonNumber, 1);
                          try {
                            const url = new URL(window.location.href);
                            url.searchParams.set('s', String(s.seasonNumber));
                            url.searchParams.set('e', '1');
                            window.history.replaceState({}, '', url.toString());
                          } catch {}
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'bg-white text-black shadow'
                            : 'bg-white/8 text-white/65 hover:bg-white/15 hover:text-white'
                        }`}
                      >
                        Season {s.seasonNumber}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-white/55">
                <img src="/apple-tv-assets/MetadataBadge_4k.svg" alt="4K" className="h-3.5 w-auto" />
                <img src="/apple-tv-assets/MetadataBadge_DolbyVision.svg" alt="Dolby Vision" className="h-3.5 w-auto" />
                <span>{currentSeasonObj?.episodes?.length || 0} Episodes Available</span>
              </div>
            </div>

            {/* Quick Episode Jump Bar */}
            <div className="flex items-center gap-1.5 flex-wrap mb-6 p-2.5 rounded-2xl bg-white/[0.04] border border-white/10">
              <span className="text-xs font-bold text-white/60 px-2 shrink-0 flex items-center gap-1.5">
                <span>⚡</span>
                <span>Pilih Episode (S{selectedSeason}):</span>
              </span>
              {(currentSeasonObj?.episodes || []).map((ep, epIdx) => {
                const isActive = selectedEpisode === ep.episodeNumber;
                return (
                  <button
                    key={`ep-jump-${ep.seasonNumber || selectedSeason}-${ep.episodeNumber}-${epIdx}`}
                    type="button"
                    onClick={() => handleSelectEpisode(selectedSeason, ep.episodeNumber)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#0a84ff] text-white shadow-[0_0_12px_rgba(10,132,255,0.7)] scale-105 ring-2 ring-white/40'
                        : 'bg-white/8 text-white/75 hover:bg-white/20 hover:text-white border border-white/5'
                    }`}
                  >
                    Eps {ep.episodeNumber}
                  </button>
                );
              })}
            </div>

            <div className="atv-grid-4">
              {(currentSeasonObj?.episodes || []).map((ep, epIdx) => {
                const isCurrent =
                  isPlaying &&
                  selectedSeason === ep.seasonNumber &&
                  selectedEpisode === ep.episodeNumber;
                return (
                  <div
                    key={ep.id ? `${ep.id}-${epIdx}` : `ep-grid-${ep.seasonNumber || selectedSeason}-${ep.episodeNumber}-${epIdx}`}
                    onClick={() => {
                      handleSelectEpisode(ep.seasonNumber, ep.episodeNumber);
                    }}
                    role="button"
                    tabIndex={0}
                    className={`group text-left rounded-2xl overflow-hidden bg-[#1c1c1e] border transition cursor-pointer flex flex-col ${
                      isCurrent
                        ? 'border-[#0a84ff] ring-2 ring-[#0a84ff]/40'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative w-full aspect-video bg-[#2c2c2e] overflow-hidden">
                      <img
                        src={ep.stillPath || item.backdrop || item.poster}
                        alt={ep.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                          ▶
                        </span>
                      </div>
                      <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white uppercase tracking-wider">
                        EPISODE {ep.episodeNumber}
                      </span>
                      <span className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded bg-black/80 text-[10px] font-medium text-white/80">
                        {ep.runtime || 45}m
                      </span>
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-sm font-bold text-white truncate">{ep.title}</p>
                        <p className="text-xs text-white/60 line-clamp-2 mt-1 leading-relaxed">
                          {ep.overview}
                        </p>
                      </div>
                      <div className="mt-3 pt-2 border-t border-white/8 flex items-center justify-between text-[11px] text-white/45">
                        <span>{ep.airDate}</span>
                        <span className="text-white/70 font-semibold group-hover:text-[#47a1ff]">
                          Play Episode →
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 2. TRAILERS & BONUS EXTRAS */}
        <section className="pb-10 border-b border-white/10">
          <div className="flex items-center gap-3 mb-4">
            <h2 className="text-lg sm:text-xl font-bold text-white">Trailer &amp; Video Ekstra</h2>
          </div>
          <div className="atv-grid-4">
            <button
              type="button"
              onClick={() => openTrailer(item.title, item.trailerUrl)}
              className="group text-left cursor-pointer"
            >
              <div className="relative aspect-video rounded-[14px] overflow-hidden bg-[#1c1c1e] border border-white/10">
                <img
                  src={item.backdrop || item.poster}
                  alt={`${item.title} Official Trailer`}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-white/90 text-black flex items-center justify-center shadow-xl group-hover:scale-110 transition">
                    ▶
                  </span>
                </div>
                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/80 text-[11px] font-semibold text-white">
                  2:24
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-white mt-2 truncate">
                Official Trailer · {item.title}
              </p>
              <p className="text-[11px] text-white/50">4K HDR · Dolby Atmos</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="group text-left cursor-pointer"
            >
              <div className="relative aspect-video rounded-[14px] overflow-hidden bg-[#1c1c1e] border border-white/10">
                <img
                  src={item.backdrop || item.poster}
                  alt={`${item.title} Full Stream`}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-[#0a84ff] text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition">
                    ▶
                  </span>
                </div>
                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-[#0a84ff] text-[11px] font-bold text-white">
                  FULL 4K STREAM
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-white mt-2 truncate">
                Tonton {item.type === 'series' ? 'Episode' : 'Film'} · {item.title}
              </p>
              <p className="text-[11px] text-white/50">5 Multi-Server Mirrors · Subtitle Indonesia</p>
            </button>
          </div>
        </section>

        {/* 4. CAST & CREW: Modern horizontal scroll cards with photo + gradient */}
        {((dynamicCast.length > 0) || (item.cast && item.cast.length > 0)) && (
          <section className="pb-10 border-b border-white/10">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg sm:text-xl font-bold text-white">Cast &amp; Crew</h2>
              <span className="text-xs text-white/60 font-medium">
                {(dynamicCast.length > 0 ? dynamicCast.length : item.cast?.length || 0) + (item.director ? 1 : 0)} People
              </span>
            </div>
            <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-3">
              {(dynamicCast.length > 0 ? dynamicCast : item.cast).map((actor: any, idx: number) => {
                const actorName =
                  typeof actor === 'string' ? actor : actor?.name || 'Cast Member';
                const actorCharacter =
                  typeof actor === 'string' ? 'Cast' : actor?.character || 'Cast';
                // Prioritize profileUrl from TMDB, then castPhotos map, then profilePath from catalog
                const actorProfile =
                  actor?.profileUrl ||
                  castPhotos[actorName] ||
                  (typeof actor === 'string' ? null : actor?.profilePath || null);
                const actorKey =
                  typeof actor === 'string'
                    ? `${actor}-${idx}`
                    : actor?.id || `${actorName}-${idx}`;
                const initials = actorName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
                const gradients = [
                  'from-purple-600 to-blue-500',
                  'from-rose-500 to-orange-400',
                  'from-emerald-500 to-cyan-400',
                  'from-amber-500 to-pink-500',
                  'from-indigo-500 to-purple-400',
                  'from-teal-500 to-green-400',
                ];
                const grad = gradients[idx % gradients.length];
                return (
                  <div key={actorKey} className="flex-shrink-0 w-[120px] group cursor-pointer">
                    <div className="relative w-[120px] h-[150px] rounded-2xl overflow-hidden mb-2.5 shadow-lg border border-white/10 group-hover:border-white/30 transition-all duration-300 group-hover:scale-[1.03]">
                      {actorProfile ? (
                        <img
                          alt={actorName}
                          className="w-full h-full object-cover object-top"
                          draggable={false}
                          src={actorProfile}
                          onError={(e) => {
                            // Fallback to initials if image fails to load
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                            const parent = (e.currentTarget as HTMLImageElement).parentElement;
                            if (parent) {
                              const fallback = parent.querySelector('.cast-initials-fallback') as HTMLElement;
                              if (fallback) fallback.style.display = 'flex';
                            }
                          }}
                        />
                      ) : null}
                      <div
                        className={`cast-initials-fallback w-full h-full bg-gradient-to-br ${grad} items-center justify-center ${actorProfile ? 'hidden absolute inset-0' : 'flex'}`}
                      >
                        <span className="text-white text-2xl font-black tracking-tight drop-shadow">{initials}</span>
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    </div>
                    <p className="text-xs font-bold text-white truncate leading-snug">{actorName}</p>
                    <p className="text-[11px] text-white/45 truncate mt-0.5 italic">{actorCharacter}</p>
                  </div>
                );
              })}

              {item.director && (() => {
                const initials = item.director.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <div className="flex-shrink-0 w-[120px] group cursor-pointer">
                    <div className="relative w-[120px] h-[150px] rounded-2xl overflow-hidden mb-2.5 shadow-lg border border-[#0a84ff]/40 group-hover:border-[#0a84ff]/80 transition-all duration-300 group-hover:scale-[1.03]">
                      {directorPhoto ? (
                        <img
                          alt={item.director}
                          className="w-full h-full object-cover object-top"
                          draggable={false}
                          src={directorPhoto}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                            const parent = (e.currentTarget as HTMLImageElement).parentElement;
                            if (parent) {
                              const fallback = parent.querySelector('.dir-initials-fallback') as HTMLElement;
                              if (fallback) fallback.style.display = 'flex';
                            }
                          }}
                        />
                      ) : null}
                      <div className={`dir-initials-fallback w-full h-full bg-gradient-to-br from-[#0a84ff] to-[#5ac8fa] items-center justify-center ${directorPhoto ? 'hidden absolute inset-0' : 'flex'}`}>
                        <span className="text-white text-2xl font-black tracking-tight drop-shadow">{initials}</span>
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <span className="absolute bottom-2 left-0 right-0 text-center text-[10px] font-bold text-white/90 uppercase tracking-widest">Director</span>
                    </div>
                    <p className="text-xs font-bold text-white truncate leading-snug">{item.director}</p>
                    <p className="text-[11px] text-[#47a1ff] truncate mt-0.5 font-semibold">🎬 Director</p>
                  </div>
                );
              })()}
            </div>
          </section>
        )}

        {/* 4B. REKOMENDASI FILM / SERIAL SERUPA (CONTEXTUAL RECOMMENDATIONS) */}
        {related && related.length > 0 && (
          <section className="atv-shelf group/shelf pb-10 border-b border-white/10" aria-label="Rekomendasi Serupa">
            <div className="atv-shelf-header">
              <div>
                <div className="flex items-center flex-wrap gap-2.5">
                  <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                    <span>✨</span>
                    <span>{item.type === 'series' ? 'Rekomendasi Serial Serupa' : 'Rekomendasi Film Serupa'}</span>
                  </h2>
                  <span className="atv-shelf-count-badge">
                    {item.genres[0] || 'Genre'} · Top Rated
                  </span>
                </div>
                <p className="text-xs text-white/50 mt-1">
                  Pilihan {item.type === 'series' ? 'serial' : 'film'} dengan atmosfer, genre {item.genres?.slice(0, 2).join(' & ')}, dan rating terbaik yang relevan.
                </p>
              </div>
              <Link
                href={item.type === 'series' ? '/series' : '/movie'}
                className="atv-see-all-btn"
              >
                <span>Lihat Semua</span>
                <span>›</span>
              </Link>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => scrollRow('detail-related-row', 'left')}
                aria-label="Previous Recommendations"
                className="atv-shelf-arrow items-center justify-center absolute left-2 top-1/2 -translate-y-1/2 z-20 atv-paddle-btn opacity-0 group-hover/shelf:opacity-100"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => scrollRow('detail-related-row', 'right')}
                aria-label="Next Recommendations"
                className="atv-shelf-arrow items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 z-20 atv-paddle-btn opacity-0 group-hover/shelf:opacity-100"
              >
                ›
              </button>

              <div id="detail-related-row" className="atv-shelf-scroll">
                {related.map((rel) => (
                  <ContentCard key={rel.slug} item={rel} variant="poster" />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 5. ABOUT: Glassmorphism cards with visual ratings & badges */}
        <section className="pb-10 border-b border-white/10">
          <h2 className="text-lg sm:text-xl font-bold text-white mb-6">About</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

            {/* Card 1: Synopsis with genre pills */}
            <div className="relative rounded-2xl overflow-hidden border border-white/10 p-5" style={{ background: 'linear-gradient(135deg, rgba(28,28,30,0.95) 0%, rgba(44,44,46,0.80) 100%)', backdropFilter: 'blur(20px)' }}>
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
              <h3 className="text-base font-bold text-white mb-2 leading-tight">{item.title}</h3>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {item.genres.slice(0, 4).map((g) => (
                  <span key={g} className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/10 text-white/70 border border-white/10">{g}</span>
                ))}
              </div>
              <p className="text-xs sm:text-sm text-white/70 leading-relaxed line-clamp-5">{cleanOverview}</p>
              <div className="mt-4 pt-3 border-t border-white/8 flex items-center gap-3 text-xs text-white/50">
                <span>📅 {item.year}</span>
                <span>·</span>
                <span>🌍 {item.country || 'USA'}</span>
                {item.runtime > 0 && <><span>·</span><span>⏱ {Math.floor(item.runtime/60)}h {item.runtime%60}m</span></>}
              </div>
            </div>

            {/* Card 2: Ratings with big visual score bars */}
            <div className="relative rounded-2xl overflow-hidden border border-white/10 p-5 flex flex-col justify-between" style={{ background: 'linear-gradient(135deg, rgba(28,28,30,0.95) 0%, rgba(44,44,46,0.80) 100%)', backdropFilter: 'blur(20px)' }}>
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[#ff4500]/40 to-transparent" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/60 mb-4">Ratings &amp; Score</p>

                {/* IMDb Score: big hero number */}
                <div className="flex items-end gap-3 mb-5">
                  <div>
                    <span className="text-5xl font-black text-[#ffd60a] leading-none">{item.voteAverage}</span>
                    <span className="text-lg font-bold text-white/50 ml-1">/10</span>
                  </div>
                  <div className="pb-1">
                    <p className="text-xs font-bold text-white/90">IMDb Score</p>
                    <p className="text-[11px] text-white/60">Rating Resmi Pengguna</p>
                  </div>
                </div>

                {/* Score bar */}
                <div className="mb-5">
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#ffd60a] to-[#ff9f0a]" style={{ width: `${Math.round(parseFloat(String(item.voteAverage)) * 10)}%` }} />
                  </div>
                </div>

                {/* Validated scores */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 border border-white/8">
                    {realRtRating ? (
                      <>
                        <img src="/apple-tv-assets/RTLargeCertified.svg" alt="RT" className="h-8 w-8 object-contain shrink-0" />
                        <div>
                          <p className="text-base font-extrabold text-white leading-none">{realRtRating}</p>
                          <p className="text-[10px] text-white/60 mt-0.5">Tomatometer</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="h-7 w-7 rounded-lg bg-[#f5c518] flex items-center justify-center font-black text-black text-xs shrink-0">
                          ★
                        </div>
                        <div>
                          <p className="text-base font-extrabold text-white leading-none">{item.voteAverage || '7.5'}</p>
                          <p className="text-[10px] text-white/60 mt-0.5">Skor IMDb</p>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 border border-white/8">
                    <div className="h-7 w-7 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-bold text-emerald-400 text-xs shrink-0">
                      ✓
                    </div>
                    <div>
                      <p className="text-base font-extrabold text-white leading-none">{item.quality || '1080p'}</p>
                      <p className="text-[10px] text-white/60 mt-0.5">Kualitas Video</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Tech specs with badge grid */}
            <div className="relative rounded-2xl overflow-hidden border border-white/10 p-5 flex flex-col justify-between" style={{ background: 'linear-gradient(135deg, rgba(28,28,30,0.95) 0%, rgba(44,44,46,0.80) 100%)', backdropFilter: 'blur(20px)' }}>
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-emerald-400/30 to-transparent" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/40 mb-4">Kualitas &amp; Fitur</p>

                {/* Rating + Age */}
                <div className="flex items-center gap-2 mb-4">
                  <img src={item.type === 'series' ? '/apple-tv-assets/MetadataBadge_TV-MA.svg' : '/apple-tv-assets/MetadataBadge_PG-13.svg'} alt="Rating" className="h-6 w-auto" />
                  <div className="flex items-center gap-1.5 bg-white/8 rounded-full px-2.5 py-1 border border-white/10">
                    <img src="/apple-tv-assets/Common_Sense_onDark.svg" alt="Common Sense" className="h-3.5 w-auto" />
                    <span className="text-xs font-bold text-white/80">Age 15+</span>
                  </div>
                </div>

                {/* Quality badge grid */}
                <div className="flex flex-wrap gap-2 mb-4">
                  {[
                    { src: '/apple-tv-assets/MetadataBadge_4k.svg', alt: '4K' },
                    { src: '/apple-tv-assets/MetadataBadge_DolbyVision.svg', alt: 'Dolby Vision' },
                    { src: '/apple-tv-assets/MetadataBadge_DolbyAtmos.svg', alt: 'Dolby Atmos' },
                    { src: '/apple-tv-assets/MetadataBadge_CC.svg', alt: 'CC' },
                    { src: '/apple-tv-assets/MetadataBadge_SDH.svg', alt: 'SDH' },
                    { src: '/apple-tv-assets/MetadataBadge_AD.svg', alt: 'AD' },
                  ].map((b) => (
                    <div key={b.alt} className="flex items-center gap-1.5 bg-white/6 border border-white/10 rounded-lg px-2 py-1.5">
                      <img src={b.src} alt={b.alt} className="h-3.5 w-auto" />
                      <span className="text-[10px] text-white/55 font-semibold">{b.alt}</span>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-white/50 leading-relaxed">
                  Streaming 4K Ultra HD · Dolby Vision HDR · Spatial Atmos · Subtitle Indonesia
                </p>
              </div>
              {/* Server status */}
              <div className="mt-4 pt-3 border-t border-white/8 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                <span className="text-xs text-emerald-400 font-semibold">6 Server Aktif · Sub Indo Tersedia</span>
              </div>
            </div>
          </div>
        </section>

        {/* 6. CUSTOMER REVIEWS: Real TMDB reviews + user reviews */}
        <section className="pb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold text-white">Ulasan Penonton</h2>
              <a
                href={`https://www.imdb.com/title/${item.imdbId}/reviews/`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#f5c518]/40 bg-[#f5c518]/10 text-[10px] font-bold text-[#f5c518] hover:bg-[#f5c518]/20 transition"
              >
                <span>⭐</span> IMDb · RT · Letterboxd
              </a>
            </div>
            <span className="px-3 py-1 rounded-full bg-white/8 border border-white/12 text-xs font-bold text-white/70">
              {tmdbReviews.length + itemComments.length} Ulasan
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Write local review form */}
            <div className="relative rounded-2xl overflow-hidden border border-[#0a84ff]/30 p-5" style={{ background: 'linear-gradient(135deg, rgba(10,132,255,0.08) 0%, rgba(28,28,30,0.95) 100%)', backdropFilter: 'blur(20px)' }}>
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[#0a84ff]/60 to-transparent" />
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[#0a84ff]/20 border border-[#0a84ff]/40 flex items-center justify-center text-sm">✍️</span>
                Tulis Ulasan
              </h3>
              <form onSubmit={handleSubmitComment}>
                <div className="mb-4">
                  <p className="text-[11px] text-white/50 mb-2 font-semibold uppercase tracking-wider">Rating Kamu</p>
                  <div className="flex items-center gap-0.5 mb-1.5">
                    {[1,2,3,4,5,6,7,8,9,10].map((r) => (
                      <button key={r} type="button" onClick={() => setCommentRating(r)} className="text-xl transition-transform cursor-pointer hover:scale-125" title={`${r}/10`}>
                        <span className={r <= commentRating ? 'text-[#ffd60a]' : 'text-white/20'}>★</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs font-bold text-[#ffd60a]">★ {commentRating}/10</p>
                </div>
                <textarea rows={4} value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder={`Bagikan pendapat kamu tentang ${item.title}...`} className="w-full rounded-xl bg-black/40 border border-white/12 p-3 text-xs sm:text-sm text-white placeholder:text-white/30 outline-none focus:border-[#0a84ff]/70 resize-none transition mb-3" />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0a84ff] to-[#5ac8fa] hover:opacity-90 text-xs sm:text-sm font-bold text-white transition cursor-pointer shadow-lg shadow-[#0a84ff]/20">Kirim Ulasan</button>
              </form>
              {itemComments.length > 0 && (
                <div className="mt-5 pt-4 border-t border-white/10 space-y-3">
                  <p className="text-[11px] text-white/40 font-semibold uppercase tracking-wider">Ulasan dari kamu</p>
                  {itemComments.map((c) => (
                    <div key={c.id} className="rounded-xl bg-white/5 border border-white/8 p-3">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-bold text-white">{c.authorName}</p>
                        <span className="text-[10px] font-bold text-[#ffd60a]">★ {c.rating}/10</span>
                      </div>
                      <p className="text-[11px] text-white/65 leading-relaxed line-clamp-3">{c.content}</p>
                      <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-white/8">
                        <span className="text-[10px] text-white/35">{c.createdAt}</span>
                        <button type="button" onClick={() => toggleCommentLike(c.id)} className={`text-[10px] px-2 py-0.5 rounded-full cursor-pointer ${c.likedByMe ? 'bg-[#0a84ff] text-white' : 'text-white/50 hover:text-white'}`}>♥ {c.likes}</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* TMDB real reviews grid */}
            <div className="lg:col-span-2">
              {tmdbReviewsLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[1,2,3,4].map((i) => (
                    <div key={i} className="rounded-2xl border border-white/8 p-4 animate-pulse" style={{ background: 'rgba(28,28,30,0.9)' }}>
                      <div className="flex items-center gap-2.5 mb-3"><div className="w-9 h-9 rounded-full bg-white/10" /><div className="flex-1 space-y-1.5"><div className="h-3 bg-white/10 rounded w-3/4" /><div className="h-2 bg-white/8 rounded w-1/2" /></div></div>
                      <div className="space-y-1.5"><div className="h-2 bg-white/8 rounded" /><div className="h-2 bg-white/8 rounded w-5/6" /><div className="h-2 bg-white/8 rounded w-4/6" /></div>
                    </div>
                  ))}
                </div>
              ) : tmdbReviews.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {tmdbReviews.map((r, idx) => {
                    const ratingColor = r.rating === null ? '#94a3b8' : r.rating >= 8 ? '#34d399' : r.rating >= 6 ? '#ffd60a' : '#f87171';
                    const avatarGrads = ['from-purple-500 to-blue-500','from-rose-500 to-orange-400','from-emerald-500 to-teal-400','from-amber-500 to-rose-500'];
                    const avGrad = avatarGrads[idx % avatarGrads.length];
                    const initials = r.author.split(' ').map((n: string) => n[0]).join('').slice(0,2).toUpperCase() || 'U';
                    // Source badge styling
                    const sourceMeta: Record<string, { color: string; bg: string; dot: string; label: string; icon: string }> = {
                      IMDb:              { color: '#f5c518', bg: 'rgba(245,197,24,0.12)',  dot: '#f5c518', label: 'IMDb', icon: '⭐' },
                      Letterboxd:        { color: '#00c030', bg: 'rgba(0,192,48,0.10)',    dot: '#00c030', label: 'Letterboxd', icon: '🟢' },
                      'Rotten Tomatoes': { color: '#fa320a', bg: 'rgba(250,50,10,0.12)',   dot: '#fa320a', label: 'Rotten Tomatoes', icon: '🍅' },
                      Metacritic:        { color: '#ffcc34', bg: 'rgba(255,204,52,0.10)',  dot: '#ffcc34', label: 'Metacritic', icon: 'Ⓜ️' },
                      TMDB:              { color: '#01b4e4', bg: 'rgba(1,180,228,0.10)',   dot: '#01b4e4', label: 'TMDB', icon: '🎬' },
                    };
                    const sm = sourceMeta[r.source] || sourceMeta['IMDb'];
                    const accentColor = r.source === 'IMDb'
                      ? 'via-[#f5c518]/30'
                      : r.source === 'Letterboxd'
                      ? 'via-[#00c030]/30'
                      : r.source === 'Rotten Tomatoes'
                      ? 'via-[#fa320a]/30'
                      : r.source === 'Metacritic'
                      ? 'via-[#ffcc34]/30'
                      : 'via-[#01b4e4]/30';
                    return (
                      <div key={r.id} className="relative rounded-2xl overflow-hidden border border-white/10 hover:border-white/20 transition-all duration-300 p-4 flex flex-col justify-between" style={{ background: 'linear-gradient(135deg, rgba(28,28,30,0.98) 0%, rgba(44,44,46,0.85) 100%)', backdropFilter: 'blur(16px)' }}>
                        <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent ${accentColor} to-transparent`} />
                        <div>
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-2.5">
                              {r.avatar ? (
                                <img src={r.avatar} alt={r.author} className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/20" />
                              ) : (
                                <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${avGrad} flex items-center justify-center text-xs font-black text-white shadow-md shrink-0`}>{initials}</div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white truncate">{r.author}</p>
                                <p className="text-[10px] text-white/40">@{r.username} · {r.createdAt}</p>
                              </div>
                            </div>
                            {r.rating !== null ? (
                              <div className="shrink-0 flex flex-col items-center justify-center w-10 h-10 rounded-full border-2 shadow-sm" style={{ borderColor: ratingColor, background: `${ratingColor}18` }}>
                                <span className="text-sm font-black leading-none" style={{ color: ratingColor }}>{r.rating}</span>
                                <span className="text-[8px] font-semibold text-white/30 leading-none">/10</span>
                              </div>
                            ) : (
                              <div className="shrink-0 w-10 h-10 rounded-full border border-white/15 bg-white/5 flex items-center justify-center">
                                <span className="text-[8px] text-white/40 font-bold text-center leading-tight">N/A</span>
                              </div>
                            )}
                          </div>
                          {r.rating !== null && (
                            <div className="flex gap-0.5 mb-2">
                              {Array.from({length:10}).map((_,i) => (
                                <span key={i} className={`text-[10px] ${i < r.rating! ? 'text-[#ffd60a]' : 'text-white/15'}`}>★</span>
                              ))}
                            </div>
                          )}
                          <p className="text-xs text-white/75 leading-relaxed line-clamp-5">{r.content}</p>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-white/8 flex items-center justify-between">
                          <a href={r.url} target="_blank" rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-[10px] font-bold hover:underline transition"
                            style={{ color: sm.color }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ background: sm.dot }} />
                            Lihat di {sm.label} →
                          </a>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold border inline-flex items-center gap-1" style={{ color: sm.color, borderColor: `${sm.dot}40`, background: sm.bg }}>
                            <span>{sm.icon}</span>
                            <span>{sm.label}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-48 rounded-2xl border border-white/8 text-center px-6" style={{ background: 'rgba(28,28,30,0.7)' }}>
                  <p className="text-3xl mb-3">🎬</p>
                  <p className="text-sm font-semibold text-white/60 mb-1">Belum ada ulasan dari TMDB</p>
                  <p className="text-xs text-white/35">Jadilah yang pertama menulis ulasan di form sebelah kiri</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ====================================================================
          Informasi & Spesifikasi Film (Apple TV+ Editorial Spec Sheet)
          ==================================================================== */}
      <section className="py-12 px-4 sm:px-6 lg:px-10 border-t border-white/8 bg-[#0a0a0c]">
        <div className="max-w-[1440px] mx-auto">
          {/* Section Header */}
          <div className="mb-8 flex items-end justify-between flex-wrap gap-4 pb-4 border-b border-white/8">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-white/40 mb-1">
                Spesifikasi Teknis
              </div>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Informasi {item.type === 'series' ? 'Series' : 'Film'}
              </h3>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-white/80">
                <img src="/apple-tv-assets/MetadataBadge_4k.svg" alt="4K" className="h-3.5 w-auto" />
                <span className="text-white/30">·</span>
                <img src="/apple-tv-assets/MetadataBadge_DolbyVision.svg" alt="Dolby Vision" className="h-3.5 w-auto" />
                <span className="text-white/30">·</span>
                <img src="/apple-tv-assets/MetadataBadge_DolbyAtmos.svg" alt="Dolby Atmos" className="h-3.5 w-auto" />
              </span>
            </div>
          </div>

          {/* 2-Column Responsive Editorial Specs Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 text-xs sm:text-sm">
            {/* Column 1: Produksi & Tata Suara */}
            <div className="space-y-6">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-white/50 mb-3 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                  Produksi & Klasifikasi
                </h4>
                <dl className="divide-y divide-white/6 rounded-xl bg-white/[0.02] border border-white/8 px-4 sm:px-5">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Studio / Network</dt>
                    <dd className="text-white font-semibold text-right">{item.network || 'Universal Pictures'}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Tahun Rilis</dt>
                    <dd className="text-white font-semibold">{item.year}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Durasi Tayang</dt>
                    <dd className="text-white font-semibold">
                      {item.type === 'series'
                        ? `${item.seasons?.length || 1} Musim (${item.runtime || 45} mnt/ep)`
                        : `${Math.floor(item.runtime / 60)}j ${item.runtime % 60}m`}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Klasifikasi Usia</dt>
                    <dd className="flex items-center gap-2">
                      <img
                        src={
                          item.type === 'series'
                            ? '/apple-tv-assets/MetadataBadge_TV-MA.svg'
                            : '/apple-tv-assets/MetadataBadge_PG-13.svg'
                        }
                        alt="Rating"
                        className="h-4 w-auto"
                      />
                      <span className="text-xs text-white/70 font-medium">
                        {item.type === 'series' ? 'Dewasa (17+)' : 'Bimbingan Orang Tua (13+)'}
                      </span>
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Negara Asal</dt>
                    <dd className="text-white font-semibold">{item.country || 'United States'}</dd>
                  </div>
                </dl>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-white/50 mb-3 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Format Audio
                </h4>
                <dl className="divide-y divide-white/6 rounded-xl bg-white/[0.02] border border-white/8 px-4 sm:px-5">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Trek Suara Asli</dt>
                    <dd className="text-white font-semibold">
                      {item.originalLanguage === 'id' ? 'Bahasa Indonesia' : 'English (Original Mix)'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-white/45 font-medium">Tata Suara</dt>
                    <dd className="text-white/90 font-medium text-right">
                      Dolby Atmos, 5.1 Surround, Stereo AAC
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Column 2: Teks Bahasa & Aksesibilitas */}
            <div className="space-y-6">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-white/50 mb-3 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                  Teks Terjemahan (Subtitles)
                </h4>
                <div className="rounded-xl bg-white/[0.02] border border-white/8 p-4 sm:p-5">
                  <div className="flex flex-wrap gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      Bahasa Indonesia (Resmi)
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-white/80">
                      English (CC / SDH)
                    </span>
                  </div>
                  <p className="text-xs text-white/50 leading-relaxed">
                    Sinkronisasi teks subtitle otomatis tersedia pada seluruh server tayang, serta mendukung unggah berkas teks kustom (.srt / .vtt) langsung melalui menu setelan di pemutar video.
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-white/50 mb-3 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                  Fitur Aksesibilitas Resmi
                </h4>
                <div className="divide-y divide-white/6 rounded-xl bg-white/[0.02] border border-white/8 px-4 sm:px-5">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <img src="/apple-tv-assets/MetadataBadge_CC.svg" alt="CC" className="h-4 w-auto" />
                      <span className="text-xs font-semibold text-white">Closed Captions</span>
                    </div>
                    <span className="text-xs font-medium text-emerald-400/90 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Tersedia
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <img src="/apple-tv-assets/MetadataBadge_SDH.svg" alt="SDH" className="h-4 w-auto" />
                      <span className="text-xs font-semibold text-white">Subtitles for Deaf & Hard of Hearing</span>
                    </div>
                    <span className="text-xs font-medium text-emerald-400/90 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Tersedia
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <img src="/apple-tv-assets/MetadataBadge_AD.svg" alt="AD" className="h-4 w-auto" />
                      <span className="text-xs font-semibold text-white">Audio Descriptions (AD)</span>
                    </div>
                    <span className="text-xs font-medium text-white/45">
                      Perangkat Kompatibel
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
