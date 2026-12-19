'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import type { CatalogItem } from '@/lib/store';
import { useApp } from '@/context/AppContext';
import IMoviePlayer from '@/components/IMoviePlayer';

export default function WatchPartyRoomPage({
  params
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const { watchParties, user, showToast } = useApp();
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);

  useEffect(() => {
    fetch('/api/catalog?limit=25')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.items)) setCatalog(d.items);
      })
      .catch(() => {});
  }, []);

  const room =
    watchParties.find((r) => r.code.toUpperCase() === code.toUpperCase()) ||
    watchParties[0];
  const mediaItem =
    catalog.find((x) => x.slug === room?.mediaSlug) || catalog[0] || ({
      id: 'dune-part-two-2024',
      type: 'movie',
      slug: 'dune-part-two-2024',
      title: room?.mediaTitle || 'Dune: Part Two',
      year: 2024,
      releaseDate: '2024-03-01',
      imdbId: 'tt15239678',
      tmdbId: 693134,
      voteAverage: '8.5',
      runtime: 166,
      quality: '4K',
      status: 'Released',
      country: 'United States',
      originalLanguage: 'en',
      director: 'Denis Villeneuve',
      tagline: '',
      overview: '',
      poster: room?.mediaPoster || '',
      backdrop: room?.mediaBackdrop || '',
      logo: null,
      genres: ['Sci-Fi', 'Adventure'],
      cast: [],
      seasons: [],
      trailerUrl: '',
      commentCount: 0,
      watchlistCount: 0,
      favouriteCount: 0,
      shareCount: 0,
      network: 'IMovie+',
      streams: { hlsUrl: '', mp4Url: '', durationSec: 9960 }
    } as CatalogItem);

  const [messages, setMessages] = useState([
    {
      id: 'm1',
      sender: 'Sistem Room',
      text: `Selamat datang di room ${code}! Room siap digunakan untuk menonton ${mediaItem.title}.`,
      time: 'Baru saja'
    }
  ]);
  const [chatInput, setChatInput] = useState('');

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setMessages((prev) => [
      ...prev,
      {
        id: 'm-' + Date.now(),
        sender: user ? user.name : 'Penonton IMovie',
        text: chatInput.trim(),
        time: 'Just now'
      }
    ]);
    setChatInput('');
  };

  const sendQuickReaction = (emoji: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: 'm-' + Date.now(),
        sender: user ? user.name : 'Penonton IMovie',
        text: `Mengirim reaksi ${emoji}`,
        time: 'Just now'
      }
    ]);
  };

  return (
    <div className="pt-24 pb-12 px-4 sm:px-6 lg:px-10 mx-auto" style={{ maxWidth: '1600px' }}>
      {/* Top Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-3 mb-2 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Link
            href="/watch-party"
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
          >
            ← Semua Room
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-primary text-white text-[11px] font-bold">
                ROOM {code.toUpperCase()}
              </span>
              <h1 className="text-sm sm:text-lg font-bold text-white">
                {room?.title || `Nonton Bareng ${mediaItem.title}`}
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-white">
            👥 {(room?.participantsCount || 15) + 1} Penonton Online
          </span>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && navigator.clipboard) {
                navigator.clipboard.writeText(window.location.href).catch(() => {});
              }
              showToast(`Link undangan Room ${code} berhasil disalin!`);
            }}
            className="btn-gradient px-3.5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
          >
            + Undang Teman
          </button>
        </div>
      </div>

      {/* Main Split Layout: Synchronized Full Movie Player + Live Chat Rail */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
        <div className="xl:col-span-3">
          <IMoviePlayer
            item={mediaItem}
            isPlaying={true}
            onStartPlay={() => {}}
            seasonNumber={room?.seasonNumber || 1}
            episodeNumber={room?.episodeNumber || 1}
          />
        </div>

        {/* Live Chat Rail */}
        <div className="bg-[#141418] border border-white/15 rounded-2xl flex flex-col h-[520px] xl:h-[600px] overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs sm:text-sm font-bold text-white">
              💬 Live Watch Party Chat
            </span>
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.map((m) => (
              <div key={m.id} className="bg-white/[0.04] rounded-xl p-2.5 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-primary">{m.sender}</span>
                  <span className="text-[10px] text-white/40">{m.time}</span>
                </div>
                <p className="text-white/90 leading-relaxed">{m.text}</p>
              </div>
            ))}
          </div>

          {/* Quick Reactions */}
          <div className="px-3 py-2 border-t border-white/10 flex items-center justify-around bg-black/30">
            {['🔥', '🍿', '😂', '😱', '❤️', '👏'].map((emo) => (
              <button
                key={emo}
                type="button"
                onClick={() => sendQuickReaction(emo)}
                className="text-base hover:scale-125 transition cursor-pointer"
              >
                {emo}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendChat} className="p-3 border-t border-white/10 flex flex-col gap-1.5">
            <label htmlFor="wp-chat-input" className="text-[11px] font-bold uppercase tracking-wider text-white/70">
              Pesan Obrolan
            </label>
            <div className="flex gap-2">
              <input
                id="wp-chat-input"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ketik pesan ke room..."
                className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/25 text-xs text-white"
              />
              <button
                type="submit"
                className="cx-chip cx-chip--active"
                style={{ minHeight: '36px', padding: '0 16px', borderRadius: '8px' }}
              >
                Kirim
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
