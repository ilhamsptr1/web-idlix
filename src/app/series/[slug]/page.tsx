import React, { Suspense } from 'react';
import { fetchOrResolveItemBySlug, getSmartRecommendationsAsync } from '@/lib/store';
import MediaDetailView from '@/components/MediaDetailView';
import { notFound } from 'next/navigation';

export default async function SeriesDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await fetchOrResolveItemBySlug('series', slug);
  if (!item) return notFound();

  const related = await getSmartRecommendationsAsync(item, 16);

  return (
    <Suspense fallback={<div className="pt-28 text-center text-white/60">Memuat Serial TV...</div>}>
      <MediaDetailView item={item} related={related} />
    </Suspense>
  );
}
