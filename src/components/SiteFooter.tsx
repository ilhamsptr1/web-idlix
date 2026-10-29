'use client';

import React from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';

export default function SiteFooter() {
  const { setSettingsModalOpen } = useApp();

  const navLinks = [
    { href: '/', label: 'Beranda' },
    { href: '/movie', label: 'Film' },
    { href: '/series', label: 'Series' },
    { href: '/watchlist', label: 'Watchlist' },
  ];

  return (
    <footer className="atv-footer-shell bg-[#0a0a0c] border-t border-white/10 text-white/50 text-xs">
      <div className="max-w-[1440px] mx-auto px-6 lg:px-12 py-8">

        {/* Top row: Logo + nav links + social */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-white/8">

          {/* Brand */}
          <div className="flex items-center gap-3">
            <img
              src="/imovie-logo.png"
              alt="IMovie"
              width={20}
              height={20}
              style={{ width: 20, height: 20 }}
              className="h-5 w-5 object-contain opacity-90"
            />
            <div>
              <p className="text-sm font-bold text-white leading-tight">IMovie</p>
              <p className="text-[10px] text-white/35 leading-tight">Streaming 4K · Sub Indo</p>
            </div>
          </div>

          {/* Nav links: compact */}
          <nav className="flex items-center gap-5 flex-wrap">
            {navLinks.map((l) => (
              <Link key={l.href} href={l.href} className="text-white/65 hover:text-white transition text-xs font-medium">
                {l.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="text-white/65 hover:text-white transition text-xs font-medium cursor-pointer"
            >
              Pengaturan
            </button>
          </nav>

          {/* Social links: Instagram & GitHub */}
          <div className="flex items-center gap-2.5">
            <a
              href="https://www.instagram.com/ilhammsptra_/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="w-9 h-9 rounded-full flex items-center justify-center border border-white/12 bg-white/5 hover:bg-gradient-to-br hover:from-[#f09433] hover:via-[#e6683c] hover:to-[#bc1888] hover:border-transparent transition-all duration-300 group"
            >
              {/* Instagram SVG */}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-white/60 group-hover:text-white transition">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                <circle cx="12" cy="12" r="4"/>
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
              </svg>
            </a>
            <a
              href="https://github.com/ilhamsptr1"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="w-9 h-9 rounded-full flex items-center justify-center border border-white/12 bg-white/5 hover:bg-white/15 hover:border-white/25 transition-all duration-300 group"
            >
              {/* GitHub SVG */}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-white/60 group-hover:text-white transition">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
              </svg>
            </a>
          </div>
        </div>

        {/* Bottom row: copyright + region */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-5">
          <p className="text-white/60 text-[11px]">
            © {new Date().getFullYear()} IMovie · Dibuat oleh{' '}
            <a href="https://github.com/ilhamsptr1" target="_blank" rel="noopener noreferrer" className="text-white/80 hover:text-white transition underline underline-offset-2">
              ilhamsptr1
            </a>
          </p>
          <div className="flex items-center gap-3 text-white/55 text-[11px]">
            <span>Indonesia & United States</span>
            <span>·</span>
            <div className="flex items-center gap-1.5">
              <img src="/apple-tv-assets/4k.theme-dark.svg" alt="4K" className="h-3 w-auto opacity-60" />
              <img src="/apple-tv-assets/dolbyvision.theme-dark.svg" alt="Dolby Vision" className="h-3 w-auto opacity-60" />
              <img src="/apple-tv-assets/DolbyAtmosForMovie.theme-dark.svg" alt="Dolby Atmos" className="h-3 w-auto opacity-60" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

