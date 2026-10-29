import React, { Suspense } from 'react';
import { getLeanCatalog, fetchOrResolveItemBySlug, getSmartRecommendations } from '@/lib/store';
import MediaDetailView from '@/components/MediaDetailView';
import { notFound } from 'next/navigation';

export default async function MovieDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await fetchOrResolveItemBySlug('movie', slug);
  if (!item) return notFound();

  const related = getSmartRecommendations(item, 16);

  return (
    <Suspense fallback={<div className="pt-28 text-center text-white/60">Memuat Full Movie...</div>}>
      <MediaDetailView item={item} related={related} />
    </Suspense>
  );
}
