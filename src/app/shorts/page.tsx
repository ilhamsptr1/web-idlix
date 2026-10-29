'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';

export default function ShortsPage() {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const { toggleWatchlist, watchlist, showToast, openTrailer } = useApp();
  const [activeIdx, setActiveIdx] = useState(0);
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch('/api/catalog?limit=15')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.items)) setCatalog(d.items);
      })
      .catch(() => {});
  }, []);

  if (catalog.length === 0) {
    return <div className="min-h-svh bg-black" />;
  }

  const current = catalog[activeIdx] || catalog[0];
  const fullHref = `/${current.type === 'series' ? 'series' : 'movie'}/${current.slug}?play=1`;

  return (
    <div className="pt-16 pb-10 min-h-svh flex flex-col items-center justify-center px-4 bg-black">
      <div className="w-full max-w-md relative aspect-[9/16] max-h-[80vh] rounded-3xl overflow-hidden bg-[#121216] border border-white/15 shadow-2xl">
        <img
          key={current.slug}
          src={current.poster}
          alt={current.title}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />

        {/* Top Spotlight Badge */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
          <span className="px-3 py-1 rounded-full bg-primary text-white text-xs font-bold">
            Sorotan Cuplikan #{activeIdx + 1}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-black/60 text-accent-gold text-xs font-bold">
            ★ {current.voteAverage}
          </span>
        </div>

        {/* Right Floating Action Buttons */}
        <div className="absolute right-3 bottom-28 flex flex-col items-center gap-4 z-20">
          <button
            type="button"
            onClick={() =>
              setLikedMap((p) => ({ ...p, [current.slug]: !p[current.slug] }))
            }
            className="w-11 h-11 rounded-full bg-black/70 border border-white/20 flex flex-col items-center justify-center text-white cursor-pointer"
          >
            <span>{likedMap[current.slug] ? '❤️' : '🤍'}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleWatchlist(current.slug)}
            className="w-11 h-11 rounded-full bg-black/70 border border-white/20 flex flex-col items-center justify-center text-white cursor-pointer"
          >
            <span>{watchlist.includes(current.slug) ? '🔖' : '➕'}</span>
          </button>
          <button
            type="button"
            onClick={() => showToast('Link Shorts disalin!')}
            className="w-11 h-11 rounded-full bg-black/70 border border-white/20 flex flex-col items-center justify-center text-white cursor-pointer"
          >
            <span>↗</span>
          </button>
        </div>

        {/* Bottom Info & Watch Full Movie CTA */}
        <div className="absolute bottom-4 left-4 right-4 z-20">
          <span className="text-xs font-bold text-primary uppercase">
            {current.type === 'series' ? 'TV Series' : 'Full Movie'} · {current.year}
          </span>
          <h2 className="text-xl font-black text-white mt-0.5 mb-1">
            {current.title}
          </h2>
          <p className="text-xs text-white/75 line-clamp-2 mb-3">
            {current.overview}
          </p>

          <div className="flex items-center gap-2">
            <Link
              href={fullHref}
              className="flex-1 btn-gradient py-2.5 rounded-xl text-center text-xs sm:text-sm font-bold text-white hover:opacity-95 transition"
            >
              ▶ Tonton Full {current.type === 'series' ? 'Episode' : 'Movie'}
            </Link>
            {current.trailerUrl && (
              <button
                type="button"
                onClick={() => openTrailer(current.title, current.trailerUrl)}
                className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>🎬</span> Trailer
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Prev / Next Clip Controls */}
      <div className="flex items-center gap-3 mt-4">
        <button
          type="button"
          onClick={() => setActiveIdx((i) => (i - 1 + catalog.length) % catalog.length)}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
        >
          ↑ Sebelumnya
        </button>
        <button
          type="button"
          onClick={() => setActiveIdx((i) => (i + 1) % catalog.length)}
          className="px-4 py-2 rounded-xl bg-primary text-xs font-bold text-white cursor-pointer"
        >
          Berikutnya ↓
        </button>
      </div>
    </div>
  );
}
