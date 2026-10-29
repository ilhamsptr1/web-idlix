import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function NetworkPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  return (
    <CatalogBrowser
      title="Network Originals (HBO, Netflix, Prime Video, IMovie+)"
      subtitle="Koleksi tayangan eksklusif dari jaringan televisi & streaming global."
      items={items}
      totalCatalogCount={totalCount}
      filterChips={['HBO', 'Netflix', 'Prime Video', 'IMovie+']}
      filterKey="network"
    />
  );
}
