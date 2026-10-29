'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';

const FREE_FEATURES = [
  { icon: '🎬', text: 'Akses 18.000+ Film & TV Series' },
  { icon: '💬', text: 'Subtitle Bahasa Indonesia & Inggris' },
  { icon: '📺', text: 'Resolusi hingga 720p HD' },
  { icon: '📋', text: 'Watchlist & Komentar Komunitas' },
];

const VIP_FEATURES = [
  { icon: '🔥', text: 'Resolusi 1080p Full HD Blu-Ray di Semua Server' },
  { icon: '⚡', text: 'Lewati Pre-Roll Gate Secara Instan' },
  { icon: '📂', text: 'Upload Subtitle Custom (.SRT / .VTT) & Timing Delay' },
  { icon: '👥', text: 'Watch Party Tanpa Batas + 500 Bonus Coins' },
  { icon: '🎯', text: 'Akses Server VIP Eksklusif (Kualitas Tertinggi)' },
  { icon: '🔔', text: 'Notifikasi Episode Baru Lebih Awal' },
];

const FAQ_ITEMS = [
  {
    q: 'Bagaimana cara mengganti resolusi atau server pemutar film?',
    a: 'Di dalam pemutar video, klik tombol Server di bilah kontrol bawah untuk beralih antara Server Alpha, Nova, Hydra, atau Prime jika salah satu server mengalami buffering.',
  },
  {
    q: 'Mengapa subtitle terkadang mengalami delay atau tidak sinkron?',
    a: 'Kecepatan pemutaran antar server dapat berbeda beberapa detik. Kamu dapat menggunakan menu Subtitle di pemutar untuk menyesuaikan timing delay atau mengunggah file subtitle .SRT mandiri.',
  },
  {
    q: 'Apakah saya perlu mendaftar akun untuk menonton film?',
    a: 'Tidak. Seluruh film dan serial dapat langsung ditonton tanpa akun. Akun hanya digunakan untuk menyimpan riwayat tontonan dan daftar Watchlist di perangkat kamu.',
  },
  {
    q: 'Bagaimana jika ada film atau serial yang belum tersedia di katalog?',
    a: 'Kamu dapat memanfaatkan menu Request Film di navigasi atas. Cukup masukkan judul atau tautan IMDb untuk meminta judul baru dimasukkan ke antrean katalog.',
  },
];

export default function PlansPage() {
  const { upgradeToVip, user } = useApp();
  const isVip = user?.tier === 'IMOVIE+ VIP';
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  return (
    <div className="relative min-h-svh bg-black text-white overflow-hidden">
      {/* Background ambient glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[500px] rounded-full bg-[#d50032]/10 blur-[120px]" />
        <div className="absolute top-40 right-0 w-[400px] h-[400px] rounded-full bg-[#0a84ff]/8 blur-[100px]" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-12 pt-24 pb-20">

        {/* Hero Header */}
        <div className="text-center mb-14">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#d50032]/20 border border-[#d50032]/40 text-[#ff3b5c] text-xs font-bold tracking-widest uppercase mb-4">
            IMovie+ VIP Membership
          </span>
          <h1 className="text-3xl sm:text-5xl font-black text-white leading-tight tracking-tight mt-2 mb-4">
            Streaming Tanpa Batas
            <br className="hidden sm:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ff3b5c] to-[#ff9f0a]">
              {' '}dalam Kualitas Terbaik
            </span>
          </h1>
          <p className="text-sm sm:text-base text-white/55 max-w-xl mx-auto leading-relaxed">
            Akses penuh 18.000+ judul film dan series, resolusi 1080p Blu-Ray, tanpa iklan pre-roll,
            dengan subtitle Bahasa Indonesia.
          </p>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-4 mb-12">
          {[
            { value: '18.000+', label: 'Judul Tersedia' },
            { value: '1080p FHD', label: 'Kualitas Maksimal' },
            { value: 'Gratis', label: 'Aktivasi VIP' },
          ].map((s) => (
            <div key={s.label} className="text-center p-4 rounded-2xl bg-white/[0.04] border border-white/8">
              <p className="text-xl sm:text-2xl font-black text-white">{s.value}</p>
              <p className="text-xs text-white/45 mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-16">

          {/* Free Card */}
          <div className="bg-[#141418] border border-white/10 rounded-2xl p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-lg font-bold text-white">IMovie Free</h2>
              </div>
              <p className="text-3xl font-black text-white mt-3">
                Rp 0
                <span className="text-base font-normal text-white/40"> / selamanya</span>
              </p>
              <ul className="mt-6 space-y-3">
                {FREE_FEATURES.map((f) => (
                  <li key={f.text} className="flex items-center gap-3 text-sm text-white/70">
                    <span className="text-base shrink-0">{f.icon}</span>
                    <span>{f.text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              disabled
              className="mt-8 w-full py-3 rounded-xl bg-white/8 text-sm font-bold text-white/40 border border-white/10 cursor-not-allowed"
            >
              Paket Standar Aktif
            </button>
          </div>

          {/* VIP Card */}
          <div className="relative bg-gradient-to-br from-[#1f0f14] via-[#160d18] to-[#0f0f18] border-2 border-[#d50032] rounded-2xl p-7 flex flex-col justify-between shadow-[0_0_60px_rgba(213,0,50,0.25)] overflow-hidden">
            {/* Corner glow */}
            <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-[#d50032]/20 blur-2xl pointer-events-none" />

            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <h2 className="text-lg font-bold text-white">IMovie+ VIP</h2>
                <span className="px-2.5 py-1 rounded-full bg-[#d50032] text-white text-[10px] font-bold uppercase tracking-wider">
                  Terpopuler
                </span>
              </div>
              <p className="text-3xl font-black text-white mt-3">
                Gratis
                <span className="text-base font-normal text-white/40"> · Aktivasi Instan</span>
              </p>
              <ul className="mt-6 space-y-3">
                {VIP_FEATURES.map((f) => (
                  <li key={f.text} className="flex items-center gap-3 text-sm text-white/90">
                    <span className="text-base shrink-0">{f.icon}</span>
                    <span>{f.text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={upgradeToVip}
              className="relative mt-8 w-full py-3.5 rounded-xl text-sm font-bold text-white cursor-pointer transition-all btn-gradient shadow-[0_4px_24px_rgba(213,0,50,0.4)] hover:shadow-[0_4px_32px_rgba(213,0,50,0.6)] hover:scale-[1.01] active:scale-[0.99]"
            >
              {isVip ? 'IMovie+ VIP Sudah Aktif' : 'Aktifkan IMovie+ VIP Sekarang'}
            </button>
          </div>
        </div>

        {/* Trust Badges */}
        <div className="flex flex-wrap justify-center items-center gap-6 sm:gap-10 mb-16 py-6 border-y border-white/8">
          {[
            { icon: '🔒', label: 'Data Aman' },
            { icon: '📵', label: 'Tanpa Iklan' },
            { icon: '🌐', label: 'Sub Indonesia' },
            { icon: '♾️', label: 'Akses Selamanya' },
          ].map((b) => (
            <div key={b.label} className="flex flex-col items-center gap-1.5 text-center">
              <span className="text-2xl">{b.icon}</span>
              <span className="text-xs text-white/50 font-medium">{b.label}</span>
            </div>
          ))}
        </div>

        {/* FAQ */}
        <div className="max-w-2xl mx-auto">
          <h2 className="text-xl font-bold text-white text-center mb-6">Pertanyaan Umum</h2>
          <div className="space-y-3">
            {FAQ_ITEMS.map((faq, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left text-sm font-semibold text-white hover:text-white/80 transition cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <span className={`text-white/40 text-xs transition-transform duration-200 ${openFaq === idx ? 'rotate-180' : ''}`}>
                    ▼
                  </span>
                </button>
                {openFaq === idx && (
                  <div className="px-5 pb-4 text-sm text-white/60 leading-relaxed border-t border-white/8 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="text-center mt-14">
          <p className="text-xs text-white/30 mb-2">Belum siap upgrade? Tetap nikmati ribuan konten gratis.</p>
          <Link href="/" className="text-xs text-[#47a1ff] hover:underline font-medium">
            Kembali ke Beranda
          </Link>
        </div>

      </div>
    </div>
  );
}
