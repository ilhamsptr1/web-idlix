import React from 'react';
import { getInitialBrowserCatalog, isIndonesian } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function TrendingChartsPage() {
  const { items, totalCount } = getInitialBrowserCatalog({
    type: 'all',
    sort: (a, b) => {
      const aIsIndo = isIndonesian(a);
      const bIsIndo = isIndonesian(b);
      // Deprecate unverified 10.0 ratings with 1 vote so true classics shine
      const aScore = parseFloat(a.voteAverage || '0') - (aIsIndo && parseFloat(a.voteAverage || '0') >= 9.5 ? 2.0 : 0);
      const bScore = parseFloat(b.voteAverage || '0') - (bIsIndo && parseFloat(b.voteAverage || '0') >= 9.5 ? 2.0 : 0);
      return bScore - aScore;
    }
  });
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
