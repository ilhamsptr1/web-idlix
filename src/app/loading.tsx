import React from 'react';

export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="cx-container min-h-[70vh] pt-28 pb-16"
    >
      <div
        className="fixed top-0 left-0 right-0 z-50"
        style={{ height: '2px', backgroundColor: '#e11d2e' }}
      />
      <p className="text-sm font-medium" style={{ color: '#a1a1aa', marginBottom: '20px' }}>
        Memuat katalog film dan serial...
      </p>
      <div className="cx-poster-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="cx-card-frame cx-card-frame--poster animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
