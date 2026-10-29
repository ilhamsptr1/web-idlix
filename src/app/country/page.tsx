import React from 'react';
import { getInitialBrowserCatalog, getLeanCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function CountryPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  const priorityCountries = ['United States', 'South Korea', 'Japan', 'United Kingdom'];
  const otherCountries = Array.from(new Set(getLeanCatalog().map((x) => x.country)))
    .filter((c): c is string => Boolean(c) && !priorityCountries.includes(c));
  const countries = [...priorityCountries, ...otherCountries];

  return (
    <CatalogBrowser
      title="Browse Global Cinema by Country"
      subtitle="Jelajahi 8.200+ film dan serial TV internasional berdasarkan negara produksi lengkap dengan Subtitle Bahasa Indonesia."
      items={items}
      totalCatalogCount={totalCount}
      filterChips={countries}
      filterKey="country"
    />
  );
}
