import React from 'react';

export default function Loading() {
  return (
    <div className="relative w-full min-h-[60vh] px-4 sm:px-8 py-6 animate-pulse">
      {/* Top slim navigation progress bar */}
      <div className="fixed top-0 left-0 right-0 z-50 h-[3px] bg-gradient-to-r from-[#0a84ff] via-[#47a1ff] to-[#34d399] animate-pulse" />

      {/* Skeleton Hero Stage */}
      <div className="relative w-full h-[320px] sm:h-[420px] rounded-3xl bg-white/[0.04] border border-white/10 overflow-hidden mb-8 flex flex-col justify-end p-6 sm:p-10">
        <div className="h-4 w-32 rounded-full bg-white/10 mb-3" />
        <div className="h-8 sm:h-12 w-64 sm:w-96 rounded-xl bg-white/15 mb-4" />
        <div className="h-4 w-72 rounded-full bg-white/10 mb-6" />
        <div className="flex items-center gap-3">
          <div className="h-10 w-28 rounded-full bg-[#0a84ff]/30" />
          <div className="h-10 w-28 rounded-full bg-white/10" />
        </div>
      </div>

      {/* Skeleton Card Grid Row */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-48 rounded-lg bg-white/10" />
          <div className="h-4 w-20 rounded-full bg-white/10" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[2/3] rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden flex flex-col justify-end p-3"
            >
              <div className="h-3 w-3/4 rounded bg-white/10 mb-2" />
              <div className="h-2 w-1/2 rounded bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
