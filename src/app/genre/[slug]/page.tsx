import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

const SLUG_TO_CHIP: Record<string, string> = {
  action: 'Action',
  'science-fiction': 'Sci-Fi',
  'sci-fi': 'Sci-Fi',
  drama: 'Drama',
  thriller: 'Thriller',
  horror: 'Horror',
  comedy: 'Comedy',
  animation: 'Animation',
  adventure: 'Adventure',
  crime: 'Crime',
  fantasy: 'Fantasy',
  mystery: 'Mystery',
  romance: 'Romance'
};

export default async function GenreDetailPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const normalized = (slug || '').toLowerCase();

  if (normalized === 'indonesia' || normalized === 'sinema-indonesia') {
    const { items, totalCount } = getInitialBrowserCatalog({
      filter: (x) => x.country === 'Indonesia' || x.country === 'ID'
    });
    const countries = ['Indonesia', 'United States', 'South Korea', 'Japan', 'United Kingdom'];
    return (
      <CatalogBrowser
        title="Sinema Indonesia Pilihan (Sub Indo)"
        subtitle="Koleksi film dan serial terbaik karya sineas Indonesia lengkap dengan Subtitle Bahasa Indonesia & kualitas 4K HDR."
        items={items}
        totalCatalogCount={totalCount}
        defaultType="all"
        filterChips={countries}
        initialChip="Indonesia"
        filterKey="country"
      />
    );
  }

  const initialChip =
    SLUG_TO_CHIP[normalized] ||
    normalized.charAt(0).toUpperCase() + normalized.slice(1).replace(/-/g, ' ');

  const { items, totalCount } = getInitialBrowserCatalog({
    filter: (x) => x.genres.some((g) => g.toLowerCase() === initialChip.toLowerCase())
  });

  return (
    <CatalogBrowser
      title={`Genre: ${initialChip} (Sub Indo)`}
      subtitle={`Koleksi lengkap film & serial ${initialChip} kualitas 4K HDR dengan Subtitle Bahasa Indonesia resmi.`}
      items={items}
      totalCatalogCount={totalCount}
      defaultType="all"
      initialChip={initialChip}
      filterKey="genre"
    />
  );
}
