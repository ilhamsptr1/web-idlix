import React from 'react';
import { getTrendingBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function TrendingChartsPage() {
  const { items, totalCount } = getTrendingBrowserCatalog();
  return (
    <CatalogBrowser
      title="Top Rated IMDb & Trending Charts (Sub Indo)"
      subtitle="Daftar film dan serial dengan rating IMDb tertinggi dalam kualitas 4K Subtitle Bahasa Indonesia."
      items={items}
      totalCatalogCount={totalCount}
      defaultType="all"
      filterChips={['Action', 'Adventure', 'Sci-Fi', 'Crime', 'Drama', 'Thriller', 'Comedy']}
      filterKey="genre"
    />
  );
}
