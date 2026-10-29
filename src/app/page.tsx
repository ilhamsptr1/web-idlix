import React from 'react';
import { getHomeCuratedData } from '@/lib/store';
import HomeView from '@/components/HomeView';

export default function HomePage() {
  const { homeCatalog, eraStats } = getHomeCuratedData();

  return (
    <HomeView
      catalog={homeCatalog}
      eraStats={eraStats}
    />
  );
}
