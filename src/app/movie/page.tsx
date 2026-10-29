import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function MoviesPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'movie' });
  return (
    <CatalogBrowser
      title="Full Movies (Blu-Ray & Web-DL 1080p)"
      subtitle="Nonton koleksi film bioskop terbaru full movie kualitas HD dengan subtitle Bahasa Indonesia."
      items={items}
      totalCatalogCount={totalCount}
      defaultType="movie"
      filterChips={['Drama', 'Action', 'Comedy', 'Horror', 'Thriller', 'Sci-Fi']}
      filterKey="genre"
    />
  );
}
