import { Suspense } from 'react';
import type { Metadata } from 'next';
import SearchPageClient from './search-client';
import CityHubLinks from '@/components/seeker/CityHubLinks';
import { appBaseUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  const url = `${appBaseUrl()}/search`;
  const title = 'Search jobs | JobBrowser';
  const description = 'Search jobs in the UAE, Saudi Arabia, India, Australia, and the United States by keyword, city and job type.';
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
  };
}

function SearchPageFallback() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
        <p className="text-gray-600 dark:text-gray-400">Loading jobs...</p>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <>
      <Suspense fallback={<SearchPageFallback />}>
        <SearchPageClient />
      </Suspense>
      <CityHubLinks />
    </>
  );
}
