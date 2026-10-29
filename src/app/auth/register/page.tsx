'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';

export default function RegisterPage() {
  const router = useRouter();
  const { login } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    login(email.trim(), name.trim() || undefined);
    router.push('/');
  };

  return (
    <div className="pt-24 pb-16 px-4 flex items-center justify-center min-h-[80vh]">
      <div className="w-full max-w-md bg-[#141418] border border-white/15 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-6">
          <img src="/imovie.svg" alt="IMovie" className="h-9 mx-auto mb-3" />
          <h1 className="text-xl sm:text-2xl font-black text-white">Buat Akun IMovie Baru</h1>
          <p className="text-xs text-text-secondary mt-1">
            Daftar gratis dan dapatkan +250 IMovie Coins & akses IMovie+ VIP!
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-white/75 mb-1.5">Nama Lengkap</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Anda"
              className="w-full px-4 py-3 rounded-xl bg-black/60 border border-white/15 text-sm text-white outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-white/75 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full px-4 py-3 rounded-xl bg-black/60 border border-white/15 text-sm text-white outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-white/75 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl bg-black/60 border border-white/15 text-sm text-white outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            className="w-full btn-gradient py-3 rounded-xl text-sm font-bold text-white cursor-pointer"
          >
            Daftar & Aktifkan IMovie+
          </button>
        </form>

        <p className="text-center text-xs text-text-muted mt-5">
          Sudah punya akun?{' '}
          <Link href="/auth/login" className="text-primary font-bold hover:underline">
            Masuk (Sign In)
          </Link>
        </p>
      </div>
    </div>
  );
}
