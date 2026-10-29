'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';

export default function RequestPage() {
  const router = useRouter();
  const { requests, submitRequest } = useApp();
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'movie' | 'series'>('movie');
  const [imdbOrTmdb, setImdbOrTmdb] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const slug =
      title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') +
      (imdbOrTmdb.trim().startsWith('tt') ? `-${imdbOrTmdb.trim()}` : '-2025');

    submitRequest({
      title: title.trim(),
      type,
      imdbOrTmdb: imdbOrTmdb.trim() || 'Auto-TMDB',
      notes: notes.trim() || '1080p Blu-Ray Sub Indo',
      slug
    });

    setTitle('');
    setImdbOrTmdb('');
    setNotes('');
  };

  return (
    <div className="pt-24 pb-16 px-4 sm:px-6 lg:px-12 max-w-5xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Request / Instant Auto-Import */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#141418] border border-white/15 rounded-2xl p-6 h-fit"
        >
          <span className="px-2.5 py-1 rounded-md bg-primary/20 text-primary text-xs font-bold">
            AUTO-INDEX FULL MOVIE
          </span>
          <h1 className="text-xl font-black text-white mt-2 mb-1">
            Request / Tambah Film & Series
          </h1>
          <p className="text-xs text-text-secondary mb-5">
            Masukkan judul film atau kode IMDb (contoh: <code className="text-white">tt15398776</code> untuk Oppenheimer), sistem IMovie akan langsung mengaktifkan Full Movie-nya!
          </p>

          <label className="block text-xs text-white/75 mb-1">Judul Film / Series:</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Oppenheimer / Deadpool & Wolverine"
            className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs sm:text-sm text-white mb-3 outline-none focus:border-primary"
          />

          <label className="block text-xs text-white/75 mb-1">Kategori:</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as any)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs sm:text-sm text-white mb-3 outline-none"
          >
            <option value="movie">Full Movie</option>
            <option value="series">TV Series / Anime / Drakor</option>
          </select>

          <label className="block text-xs text-white/75 mb-1">
            IMDb ID (Opsional, contoh: tt6263850):
          </label>
          <input
            type="text"
            value={imdbOrTmdb}
            onChange={(e) => setImdbOrTmdb(e.target.value)}
            placeholder="Kosongkan untuk pencarian otomatis"
            className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs sm:text-sm text-white mb-3 outline-none"
          />

          <label className="block text-xs text-white/75 mb-1">Catatan Kualitas / Subtitle:</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Blu-Ray 1080p Subtitle Indonesia"
            className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs sm:text-sm text-white mb-4 outline-none"
          />

          <button
            type="submit"
            className="w-full btn-gradient py-3 rounded-xl text-xs sm:text-sm font-bold text-white cursor-pointer"
          >
            + Tambahkan & Aktifkan Full Movie
          </button>
        </form>

        {/* Request List */}
        <div className="lg:col-span-2">
          <h2 className="text-xl font-bold text-white mb-4">
            Daftar Request yang Sudah Tersedia ({requests.length})
          </h2>
          <div className="space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className="bg-[#141418] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-green-500/20 text-green-400 text-[10px] font-bold">
                      ✓ READY TO WATCH
                    </span>
                    <span className="text-xs text-white/50 uppercase">{r.type}</span>
                    <span className="text-xs text-white/40">· {r.createdAt}</span>
                  </div>
                  <h3 className="text-base font-bold text-white mt-1">{r.title}</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    ID: {r.imdbOrTmdb} · {r.notes}
                  </p>
                </div>

                <Link
                  href={`/${r.type === 'series' ? 'series' : 'movie'}/${r.slug}?play=1`}
                  className="btn-gradient px-4 py-2 rounded-xl text-xs font-bold text-white"
                >
                  ▶ Tonton Full {r.type === 'series' ? 'Series' : 'Movie'}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
