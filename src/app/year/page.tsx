import React from 'react';
import { getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

const YEAR_CHIPS = Array.from({ length: 36 }, (_, i) => String(2025 - i));

export default function YearPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  return (
    <CatalogBrowser
      title="Browse by Release Year"
      subtitle="Filter katalog Full Movie & Series dari Era 90-an (1990) hingga Sekarang (2025)."
      items={items}
      totalCatalogCount={totalCount}
      filterChips={YEAR_CHIPS}
      filterKey="year"
    />
  );
}
