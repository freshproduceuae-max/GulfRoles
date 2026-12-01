const ITEMS = [
  { name: 'Laptop table', query: 'laptop table' },
  { name: 'Laptop stand', query: 'laptop stand' },
  { name: 'Phone stand', query: 'phone stand' },
  { name: 'Journal', query: 'journal notebook' },
  { name: 'Pens', query: 'pens' },
  { name: 'Document folder', query: 'document folder' },
  { name: 'Webcam', query: 'webcam' },
  { name: 'Desk lamp', query: 'desk lamp' },
  { name: 'Power bank', query: 'power bank' },
] as const;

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
  return (
    <aside className={compact ? 'mt-6 text-sm' : 'mt-10 text-sm'} aria-label="Work-from-desk essentials">
      <h2 className={compact ? 'font-semibold text-gray-900 dark:text-white mb-2' : 'text-xl font-bold text-gray-900 dark:text-white mb-3'}>
        Work-from-desk essentials
      </h2>
      <p className="text-gray-600 dark:text-gray-400 mb-3">
        Useful things for a desk at home. These are Amazon.in searches, not job requirements.
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ITEMS.map((item) => (
          <li key={item.name}>
            <a
              href={amazonSearchUrl(item.query, tag)}
              target="_blank"
              rel="sponsored nofollow noopener"
              className="text-primary-700 dark:text-primary-300 underline"
            >
              {item.name}
            </a>
          </li>
        ))}
      </ul>
      {tag ? (
        <p className="mt-3 text-xs text-gray-500">As an Amazon Associate we may earn from qualifying purchases.</p>
      ) : null}
    </aside>
  );
}
