import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function SeriesPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'series' });
  return (
    <CatalogBrowser
      title="TV Series, Anime & Drama Korea"
      subtitle="Streaming serial TV, anime, dan drama Korea lengkap semua season dan full episode subtitle Indonesia."
      items={items}
      totalCatalogCount={totalCount}
      defaultType="series"
      filterChips={['Drama', 'Action', 'Animation', 'Crime', 'Mystery', 'Comedy']}
      filterKey="genre"
    />
  );
}
