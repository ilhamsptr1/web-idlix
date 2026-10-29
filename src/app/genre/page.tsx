import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

const POPULAR_GENRES = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Thriller'
];

export default function GenrePage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  return (
    <CatalogBrowser
      title="Browse by Genre"
      subtitle="Pilih genre favorit Anda untuk menonton Full Movie & TV Series HD."
      items={items}
      totalCatalogCount={totalCount}
      filterChips={POPULAR_GENRES}
      filterKey="genre"
    />
  );
}
