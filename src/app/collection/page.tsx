import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function CollectionPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  return (
    <CatalogBrowser
      title="Featured Movie & Series Collections"
      subtitle="Koleksi franchise terbaik, Live-Action Jepang, Sci-Fi Cyberpunk, dan Box Office Pilihan."
      items={items}
      totalCatalogCount={totalCount}
      defaultType="all"
    />
  );
}
