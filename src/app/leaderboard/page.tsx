'use client';

import React from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';

const TIERS = [
  {
    name: 'Penonton Baru',
    threshold: 'Level 1',
    desc: 'Akses penuh ke seluruh katalog film dan serial, simpan watchlist, serta kelola riwayat pemutaran lokal.',
    badge: 'Member'
  },
  {
    name: 'Cinephile Komunitas',
    threshold: 'Level 2',
    desc: 'Dapat menulis ulasan film, memberikan rating, dan membuat ruang nonton bareng mandiri.',
    badge: 'Kontributor'
  },
  {
    name: 'Kurator Sinema',
    threshold: 'Level 3',
    desc: 'Lencana kurator terverifikasi untuk ulasan yang banyak membantu penonton lain memilih judul terbaik.',
    badge: 'Kurator'
  },
  {
    name: 'IMovie VIP Member',
    threshold: 'VIP Tier',
    desc: 'Akses penuh tanpa antrean, preferensi server utama, dan upload subtitle custom secara fleksibel.',
    badge: 'VIP'
  }
];

export default function LeaderboardPage() {
  const { user, claimDailyCoins } = useApp();

  return (
    <div className="pt-24 pb-16 px-4 sm:px-6 lg:px-12 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">Profil &amp; Tingkatan Komunitas</h1>
          <p className="text-xs sm:text-sm text-white/60 mt-1">
            Informasi keanggotaan, koleksi koin aktivitas, dan tingkatan peran komunitas IMovie.
          </p>
        </div>
        <button
          type="button"
          onClick={claimDailyCoins}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#b81d24] text-xs sm:text-sm font-bold text-white cursor-pointer hover:opacity-90 transition shadow-lg"
        >
          Klaim +25 Koin Harian
        </button>
      </div>

      {/* User Stats Card */}
      <div className="bg-[#141418] border border-white/10 rounded-2xl p-6 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#d50032]/20 border border-[#d50032]/40 flex items-center justify-center font-black text-xl text-white">
              {(user?.name || 'Guest').charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-white">{user?.name || 'Tamu Penonton'}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold text-[#ff3b5c]">
                  {user?.tier || 'FREE'}
                </span>
              </div>
              <p className="text-xs text-white/50">@{user?.username || 'tamu_lokal'}</p>
            </div>
          </div>
          <div className="flex items-center gap-6 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/8">
            <div>
              <p className="text-xs text-white/50">Total Koin</p>
              <p className="text-lg font-black text-[#ffd60a]">{user?.coins || 100} Koin</p>
            </div>
            <div>
              <p className="text-xs text-white/50">Reputasi Akun</p>
              <p className="text-lg font-black text-white">+{user?.reputation || 10}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tiers Guide */}
      <div className="mb-6">
        <h2 className="text-lg font-bold text-white mb-2">Panduan Tingkatan Anggota</h2>
        <p className="text-xs text-white/60 mb-4">
          Tingkat keaktifan bertambah seiring frekuensi tontonan, ulasan yang ditulis, dan interaksi di ruang nonton bareng.
        </p>
      </div>

      <div className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden divide-y divide-white/8">
        {TIERS.map((t, idx) => (
          <div key={t.name} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-4">
              <span className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs font-bold text-white/70 shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">{t.name}</span>
                  <span className="px-2 py-0.5 rounded-md bg-white/8 text-[10px] font-semibold text-white/70">
                    {t.badge}
                  </span>
                </div>
                <p className="text-xs text-white/60 mt-1 leading-relaxed max-w-xl">{t.desc}</p>
              </div>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <span className="text-xs font-semibold text-white/50">{t.threshold}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 p-4 rounded-xl bg-white/[0.03] border border-white/8 text-center text-xs text-white/50">
        Papan peringkat kompetitif global antar penonton akan aktif setelah sinkronisasi cloud akun dibuka secara publik.
      </div>
    </div>
  );
}
