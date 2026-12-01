import React from 'react';

const ITEMS = [
  { name: 'Laptop bag', query: 'laptop bag' },
  { name: 'Noise-cancelling headphones', query: 'noise cancelling headphones' },
  { name: 'Interview and resume books', query: 'interview resume books' },
  { name: 'Webcam', query: 'webcam' },
  { name: 'Ergonomic desk items', query: 'ergonomic desk accessories' },
  { name: 'Power bank', query: 'power bank' },
] as const;

export const AMAZON_DISCLOSURE = 'As an Amazon Associate we earn from qualifying purchases.';

export function amazonSearchUrl(query: string, tag?: string | null): string {
  const url = new URL('https://www.amazon.in/s');
  url.searchParams.set('k', query);
  const trimmed = tag?.trim();
  if (trimmed) url.searchParams.set('tag', trimmed);
  return url.toString();
}

export function amazonTag(): string {
  return (process.env.NEXT_PUBLIC_AMAZON_TAG || '').trim();
}

export default function DeskEssentials({ compact = false }: { compact?: boolean }) {
  const tag = amazonTag();
  if (!tag) return null;
  return (
    <aside className={compact ? 'mt-6 text-sm' : 'mt-10 text-sm'} aria-label="Job seeker essentials">
      <h2 className={compact ? 'font-semibold text-gray-900 dark:text-white mb-2' : 'text-xl font-bold text-gray-900 dark:text-white mb-3'}>
        Job seeker essentials
      </h2>
      <p className="text-gray-600 dark:text-gray-400 mb-3">
        Popular items for interviews and a work desk. These are Amazon.in searches, not job requirements.
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ITEMS.map((item) => (
          <li key={item.name}>
            <a
              href={amazonSearchUrl(item.query, tag)}
              target="_blank"
              rel="nofollow sponsored noopener"
              className="text-primary-700 dark:text-primary-300 underline"
            >
              {item.name}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">{AMAZON_DISCLOSURE}</p>
    </aside>
  );
}
