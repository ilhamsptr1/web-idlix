'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';

export default function WatchPartyLobbyPage() {
  const router = useRouter();
  const { watchParties, createWatchParty, showToast } = useApp();
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);

  const [joinCode, setJoinCode] = useState('');
  const [selectedSlug, setSelectedSlug] = useState('dune-part-two-2024');
  const [roomTitle, setRoomTitle] = useState('');

  useEffect(() => {
    fetch('/api/catalog?limit=30')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.items) && d.items.length > 0) {
          setCatalog(d.items);
          setSelectedSlug(d.items[0].slug);
        }
      })
      .catch(() => {});
  }, []);

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const item = catalog.find((x) => x.slug === selectedSlug) || catalog[0];
    if (!item) return;
    const room = createWatchParty(
      item,
      roomTitle.trim() || `Mabar Nonton ${item.title} Full HD`,
      true
    );
    router.push(`/watch-party/${room.code}`);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      showToast('Masukkan kode room terlebih dahulu');
      return;
    }
    router.push(`/watch-party/${encodeURIComponent(joinCode.trim().toUpperCase())}`);
  };

  return (
    <div className="pt-20 sm:pt-24 pb-16 px-4 sm:px-6 lg:px-12 max-w-[1520px] mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
        {/* Left: Hero & Join by Code */}
        <div className="lg:col-span-2 bg-gradient-to-br from-[#181820] to-[#101014] border border-white/10 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 border border-primary/40 text-primary text-xs font-bold mb-3">
              ● NONTON BARENG (WATCH PARTY)
            </span>
            <h1 className="text-2xl sm:text-4xl font-black text-white mb-2">
              IMovie Watch Party
            </h1>
            <p className="text-sm sm:text-base text-text-secondary max-w-xl mb-6">
              Nonton film dan serial bersama teman dalam satu room dengan tautan kode khusus dan ruang obrolan.
            </p>
          </div>

          <form onSubmit={handleJoinByCode} className="flex flex-col gap-2">
            <label htmlFor="wp-join-code" className="text-xs font-bold uppercase tracking-wider text-white/75">
              Kode Room
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                id="wp-join-code"
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Contoh: IMV-8821"
                className="flex-1 min-w-[220px] px-4 py-3 rounded-xl bg-black/60 border border-white/25 text-sm text-white"
              />
              <button
                type="submit"
                className="cx-chip cx-chip--active"
                style={{ minHeight: '46px', padding: '0 22px', borderRadius: '8px' }}
              >
                Gabung Room
              </button>
            </div>
          </form>
        </div>

        {/* Right: Create New Room */}
        <form
          onSubmit={handleCreateRoom}
          className="bg-[#141418] border border-white/10 rounded-2xl p-6 flex flex-col justify-between"
        >
          <div>
            <h2 className="text-lg font-bold text-white mb-1">Buat Room Watch Party Baru</h2>
            <p className="text-xs text-text-muted mb-4">
              Pilih film atau serial TV untuk ditonton bersama.
            </p>

            <label htmlFor="wp-room-title" className="block text-xs text-white/75 mb-1.5">Judul Room:</label>
            <input
              id="wp-room-title"
              type="text"
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
              placeholder="Contoh: Malam Minggu Nonton Bareng!"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/25 text-xs sm:text-sm text-white mb-3"
            />

            <label htmlFor="wp-media-select" className="block text-xs text-white/75 mb-1.5">Pilih Film / Series:</label>
            <select
              id="wp-media-select"
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/25 text-xs sm:text-sm text-white mb-4"
            >
              {catalog.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title} ({c.year}) · {c.type === 'series' ? 'TV Series' : 'Full Movie'}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="w-full btn-gradient py-3 rounded-xl text-sm font-bold text-white cursor-pointer"
          >
            + Mulai Watch Party Sekarang
          </button>
        </form>
      </div>

      {/* Live Public Watch Parties */}
      <h2 className="text-xl font-bold text-white mb-4">
        Public Rooms Sedang Berlangsung ({watchParties.length})
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {watchParties.map((room) => (
          <Link
            key={room.id}
            href={`/watch-party/${room.code}`}
            className="group bg-[#141418] border border-white/10 hover:border-primary/50 rounded-2xl overflow-hidden transition flex flex-col"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-bg-card">
              <img
                src={room.mediaBackdrop || room.mediaPoster}
                alt={room.mediaTitle}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-md bg-primary text-white text-[11px] font-bold">
                  ● LIVE · {room.code}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-black/70 text-white text-[11px] font-semibold">
                  👥 {room.participantsCount} Penonton
                </span>
              </div>
              <div className="absolute bottom-3 left-3 right-3">
                <p className="text-xs text-primary font-bold uppercase">
                  {room.mediaType === 'series'
                    ? `${room.mediaTitle} · S${room.seasonNumber || 1}:E${room.episodeNumber || 1}`
                    : `${room.mediaTitle} · Full Movie`}
                </p>
                <h3 className="text-sm sm:text-base font-bold text-white truncate">
                  {room.title}
                </h3>
              </div>
            </div>
            <div className="p-3.5 flex items-center justify-between text-xs text-white/70">
              <span>Host: @{room.hostHandle}</span>
              <span className="text-primary font-bold">Ikut Nonton →</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
