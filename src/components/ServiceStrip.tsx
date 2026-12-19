'use client';

import React, { useRef } from 'react';
import Link from 'next/link';

interface ServiceItem {
  id: string;
  name: string;
  href: string;
  tint: string;
  logo: string;
  short: string;
}

const SERVICES: ServiceItem[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    href: '/network?chip=Netflix',
    tint: '#E50914',
    logo: 'https://image.tmdb.org/t/p/original/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg',
    short: 'N'
  },
  {
    id: 'disney',
    name: 'Disney+',
    href: '/genre/adventure',
    tint: '#113CCF',
    logo: 'https://image.tmdb.org/t/p/original/97yvRBw1GzX7fXprcF80er19ot.jpg',
    short: 'Disney+'
  },
  {
    id: 'hbo',
    name: 'HBO Max',
    href: '/network?chip=HBO',
    tint: '#7B2BF9',
    logo: 'https://image.tmdb.org/t/p/original/jbe4gVSfRlbPTdESXhEKpornsfu.jpg',
    short: 'HBO'
  },
  {
    id: 'prime',
    name: 'Prime Video',
    href: '/network?chip=Prime%20Video',
    tint: '#00A8E1',
    logo: 'https://image.tmdb.org/t/p/original/pvske1MyAoymrs5bguRfVqYiM9a.jpg',
    short: 'Prime'
  },
  {
    id: 'apple',
    name: 'Apple TV+',
    href: '/featured',
    tint: '#E8E8ED',
    logo: 'https://image.tmdb.org/t/p/original/mcbz1LgtErU9p4UdbZ0rG6RTWHX.jpg',
    short: 'tv+'
  },
  {
    id: 'indo',
    name: 'Bioskop Indo',
    href: '/country/indonesia',
    tint: '#e11d2e',
    logo: '',
    short: 'ID FILM'
  },
  {
    id: 'hulu',
    name: 'Hulu',
    href: '/series',
    tint: '#1CE783',
    logo: 'https://image.tmdb.org/t/p/original/bxBlRPEPpMVDc4jMhSrTf2339DW.jpg',
    short: 'hulu'
  },
  {
    id: 'paramount',
    name: 'Paramount+',
    href: '/genre/action',
    tint: '#0064FF',
    logo: 'https://image.tmdb.org/t/p/original/h5DcR0J2EESLitnhR8xLG1QymTE.jpg',
    short: 'P+'
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    href: '/genre/animation',
    tint: '#F47521',
    logo: 'https://image.tmdb.org/t/p/original/fzN5Jok5Ig1eJ7gyNGoMhnLSCfh.jpg',
    short: 'Anime'
  },
  {
    id: 'kdrama',
    name: 'K-Drama',
    href: '/country/south-korea',
    tint: '#ec4899',
    logo: '',
    short: 'K-TV'
  },
  {
    id: 'peacock',
    name: 'Peacock',
    href: '/genre/comedy',
    tint: '#FFC947',
    logo: 'https://image.tmdb.org/t/p/original/2aGrp1xw3qhwCYvNGAJZPdjfeeX.jpg',
    short: 'Peacock'
  },
  {
    id: 'tubi',
    name: 'Tubi',
    href: '/trending',
    tint: '#A855F7',
    logo: 'https://image.tmdb.org/t/p/original/zLYr7OPvpskMA4S79E3vlCi71iC.jpg',
    short: 'tubi'
  }
];

export default function ServiceStrip() {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollTrack = (dir: 'left' | 'right') => {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({
      left: dir === 'left' ? -560 : 560,
      behavior: 'smooth'
    });
  };

  return (
    <section aria-label="Pilih layanan streaming">
      <div className="cx-container">
        <div className="cx-row-head">
          <h2 className="cx-sec-heading">
            <span className="cx-accent-bar" aria-hidden="true" />
            <span>Pick a service</span>
          </h2>
          <div className="cx-row-actions">
            <div className="cx-arrow-group">
              <button
                type="button"
                onClick={() => scrollTrack('left')}
                aria-label="Geser layanan ke kiri"
                className="cx-arrow-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollTrack('right')}
                aria-label="Geser layanan ke kanan"
                className="cx-arrow-btn"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div ref={trackRef} className="cx-track no-scrollbar">
          {SERVICES.map((srv) => (
            <Link
              key={srv.id}
              href={srv.href}
              className="cx-service-tile"
              style={{ ['--service-glow' as any]: srv.tint }}
            >
              <div
                className="cx-service-box"
                style={{
                  background: srv.logo
                    ? '#161522'
                    : `linear-gradient(145deg, ${srv.tint}33 0%, #151421 100%)`
                }}
              >
                {srv.logo ? (
                  <img
                    src={srv.logo}
                    alt={srv.name}
                    width={100}
                    height={100}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                    style={{ position: 'absolute', inset: 0 }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="cx-service-wordmark">{srv.short}</span>
                )}
              </div>
              <p className="cx-service-name">{srv.name}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
