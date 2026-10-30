import React from 'react';
import { getInitialBrowserCatalog, getLeanCatalog } from '@/lib/store';
import CatalogBrowser from '@/components/CatalogBrowser';

const SLUG_TO_COUNTRY: Record<string, string> = {
  indonesia: 'Indonesia',
  id: 'Indonesia',
  'sinema-indonesia': 'Indonesia',
  'united-states': 'United States',
  usa: 'United States',
  us: 'United States',
  'south-korea': 'South Korea',
  korea: 'South Korea',
  japan: 'Japan',
  'united-kingdom': 'United Kingdom',
  uk: 'United Kingdom'
};

function titleCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export default async function CountryDetailPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const normalized = decodeURIComponent(slug || '').toLowerCase();
  const country = SLUG_TO_COUNTRY[normalized] || titleCase(normalized);
  const isIndo = country === 'Indonesia';

  const { items, totalCount } = getInitialBrowserCatalog({
    filter: (x) =>
      x.country.toLowerCase() === country.toLowerCase() || (isIndo && x.country === 'ID')
  });

  const priority = ['Indonesia', 'United States', 'South Korea', 'Japan', 'United Kingdom'];
  const others = Array.from(new Set(getLeanCatalog().map((x) => x.country))).filter(
    (c): c is string => Boolean(c) && !priority.includes(c)
  );
  const chips = [...priority, ...others];

  return (
    <CatalogBrowser
      title={isIndo ? 'Sinema Indonesia Pilihan (Sub Indo)' : `Film & Serial dari ${country}`}
      subtitle={
        isIndo
          ? 'Koleksi film dan serial karya sineas Indonesia, lengkap dengan Subtitle Bahasa Indonesia.'
          : `Jelajahi film dan serial produksi ${country} lengkap dengan Subtitle Bahasa Indonesia.`
      }
      items={items}
      totalCatalogCount={totalCount}
      defaultType="all"
      filterChips={chips}
      initialChip={country}
      filterKey="country"
    />
  );
}
