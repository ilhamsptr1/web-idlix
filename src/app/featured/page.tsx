import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function FeaturedOriginalsPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  return (
    <CatalogBrowser
      title="Koleksi Film Pilihan & Unggulan (Sub Indo)"
      subtitle="Koleksi kurasi film dan serial populer pilihan berkualitas tinggi dengan Subtitle Bahasa Indonesia resmi."
      items={items}
      totalCatalogCount={totalCount}
      defaultType="all"
      filterChips={['Action', 'Sci-Fi', 'Drama', 'Thriller', 'Comedy', 'Horror', 'Animation', 'Adventure']}
      filterKey="genre"
    />
  );
}
