import Link from 'next/link';
import type { HubLink, HubRow } from '@/lib/hubs';
import { MAX_HUB_ROWS } from '@/lib/hubs';

function relFor(row: HubRow): string | undefined {
  if (!row.external) return undefined;
  return row.sponsored ? 'sponsored nofollow noopener' : 'nofollow noopener';
}

export default function HubView({
  heading,
  intro,
  rows,
  breadcrumbs,
  related,
  relatedHeading,
}: {
  heading: string;
  intro: string;
  rows: HubRow[];
  breadcrumbs: Array<{ href: string; label: string }>;
  related: HubLink[];
  relatedHeading: string;
}) {
  const shown = rows.slice(0, MAX_HUB_ROWS);
  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8 bg-white dark:bg-gray-950">
      <div className="max-w-4xl mx-auto">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-600 dark:text-gray-400 mb-4">
          <ol className="flex flex-wrap gap-1">
            {breadcrumbs.map((crumb, index) => (
              <li key={crumb.href}>
                {index > 0 ? <span aria-hidden="true"> / </span> : null}
                <Link href={crumb.href} className="underline">{crumb.label}</Link>
              </li>
            ))}
          </ol>
        </nav>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-3">{heading}</h1>
        <p className="text-gray-700 dark:text-gray-300 mb-6">{intro}</p>

        <ul className="divide-y divide-gray-200 dark:divide-gray-800 border border-gray-200 dark:border-gray-800 rounded-lg">
          {shown.map((row) => (
            <li key={row.key} className="p-4">
              <a
                href={row.href}
                rel={relFor(row)}
                target={row.external ? '_blank' : undefined}
                className="font-semibold text-primary-700 dark:text-primary-300 underline"
              >
                {row.title}
              </a>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                {row.company} · {row.location}
                {row.via ? ` · via ${row.via}` : ''}
                {row.external ? ' · opens the original posting' : ''}
              </p>
            </li>
          ))}
        </ul>
        {rows.length > shown.length ? (
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-3">
            Showing the {shown.length} newest of {rows.length} jobs.
          </p>
        ) : null}

        {related.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-3">{relatedHeading}</h2>
            <ul className="flex flex-wrap gap-2">
              {related.map((link) => (
                <li key={link.path}>
                  <Link href={link.path} className="inline-block px-3 py-1 rounded-full text-sm border border-gray-300 text-gray-700 dark:text-gray-200">
                    {link.label} ({link.count})
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
