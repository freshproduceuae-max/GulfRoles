import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import HubView from '@/components/seeker/HubView';
import { loadCityRows } from '@/lib/hub-data';
import { cityBySlug, cityIntro, roleHubLinks, MIN_HUB_JOBS } from '@/lib/hubs';
import { appBaseUrl } from '@/lib/site';
import { LINKED_CITIES } from '@/components/seeker/CityHubLinks';

const HUB_CITY_LINKS = LINKED_CITIES.map((c) => ({ path: `/jobs/${c.slug}`, label: `Jobs in ${c.name}`, count: 0 }));

export async function cityHubMetadata(slug: string): Promise<Metadata> {
  const city = cityBySlug(slug);
  if (!city) return { title: 'Jobs | JobBrowser', robots: { index: false, follow: true } };
  const { rows: cityRows } = await loadCityRows(city);
  const count = cityRows.length;
  const url = `${appBaseUrl()}/jobs/${city.slug}`;
  const title = `Jobs in ${city.name} | JobBrowser`;
  const description = `${count} current jobs in ${city.place}. Each listing links straight to the original posting on the employer site or job board.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
    ...(count < MIN_HUB_JOBS ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CityHubPage({ slug }: { slug: string }) {
  const city = cityBySlug(slug);
  if (!city) notFound();
  const { rows } = await loadCityRows(city);
  const index = { byCity: new Map([[city.slug, rows]]) } as Parameters<typeof roleHubLinks>[0];
  if (rows.length < MIN_HUB_JOBS) notFound();
  const others = HUB_CITY_LINKS.filter((link) => link.path !== `/jobs/${city.slug}`);
  const roles = roleHubLinks(index, city);
  return (
    <>
      <HubView
        heading={`Jobs in ${city.name}`}
        intro={cityIntro(city, rows.length)}
        rows={rows}
        breadcrumbs={[
          { href: '/', label: 'Home' },
          ...(city.regionSlug ? [{ href: `/${city.regionSlug}`, label: city.regionName || '' }] : []),
          { href: `/jobs/${city.slug}`, label: city.name },
        ]}
        related={roles}
        relatedHeading={`Jobs by role in ${city.name}`}
      />
      {others.length > 0 ? (
        <div className="px-4 sm:px-6 lg:px-8 pb-10">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-3">Jobs in other cities</h2>
            <ul className="flex flex-wrap gap-2">
              {others.map((link) => (
                <li key={link.path}>
                  <a href={link.path} className="inline-block px-3 py-1 rounded-full text-sm border border-gray-300 text-gray-700 dark:text-gray-200">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
