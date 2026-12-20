import React from 'react';
import { getCatalogCountries, getInitialBrowserCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

export default function CountryPage() {
  const { items, totalCount } = getInitialBrowserCatalog({ type: 'all' });
  const priorityCountries = [
    'United States',
    'Indonesia',
    'South Korea',
    'Japan',
    'India',
    'Thailand',
    'China',
    'Hong Kong',
    'United Kingdom',
    'France'
  ];
  const otherCountries = getCatalogCountries()
    .filter((c): c is string => Boolean(c) && !priorityCountries.includes(c));
  const countries = [...priorityCountries, ...otherCountries];

  const formattedTotal = String(totalCount || 21900).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return (
    <CatalogBrowser
      title="Browse Global Cinema by Country"
      subtitle={`Jelajahi ${formattedTotal} film dan serial TV internasional berdasarkan negara produksi lengkap dengan Subtitle Bahasa Indonesia.`}
      items={items}
      totalCatalogCount={totalCount}
      filterChips={countries}
      filterKey="country"
    />
  );
}
