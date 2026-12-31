import type { Metadata } from 'next';
import { Suspense } from 'react';
import SearchPageClient from './search-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Search Jobs | JobBrowser',
  description:
    'Search and filter live job openings across the UAE, Saudi Arabia, India, Australia, and the United States.',
  alternates: {
    canonical: '/search',
  },
};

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
    <Suspense fallback={<SearchPageFallback />}>
      <SearchPageClient />
    </Suspense>
  );
}
