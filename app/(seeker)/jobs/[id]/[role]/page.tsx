import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import HubView from '@/components/seeker/HubView';
import { loadCityRows } from '@/lib/hub-data';
import { cityBySlug, roleBySlug, roleHubLinks, roleIntro, rowsForRole, MIN_HUB_JOBS } from '@/lib/hubs';
import { appBaseUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string; role: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id, role: roleSlug } = await params;
  const city = cityBySlug(id);
  const role = roleBySlug(roleSlug);
  if (!city || !role) return { title: 'Jobs | JobBrowser', robots: { index: false, follow: true } };
  const { rows: cityRows } = await loadCityRows(city);
  const count = rowsForRole(cityRows, role).length;
  const url = `${appBaseUrl()}/jobs/${city.slug}/${role.slug}`;
  const title = `${role.name} jobs in ${city.name} | JobBrowser`;
  const description = `${count} current ${role.plural.toLowerCase()} jobs in ${city.place}. Each listing links straight to the original posting on the employer site or job board.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
    ...(count < MIN_HUB_JOBS ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function RoleHubPage({ params }: { params: Params }) {
  const { id, role: roleSlug } = await params;
  const city = cityBySlug(id);
  const role = roleBySlug(roleSlug);
  if (!city || !role) notFound();
  const { rows: cityRows } = await loadCityRows(city);
  const index = { byCity: new Map([[city.slug, cityRows]]) } as Parameters<typeof roleHubLinks>[0];
  const rows = rowsForRole(cityRows, role);
  if (rows.length < MIN_HUB_JOBS) notFound();
  const related = roleHubLinks(index, city).filter((link) => link.path !== `/jobs/${city.slug}/${role.slug}`);
  return (
    <HubView
      heading={`${role.name} jobs in ${city.name}`}
      intro={roleIntro(city, role, rows.length)}
      rows={rows}
      breadcrumbs={[
        { href: '/', label: 'Home' },
        { href: `/jobs/${city.slug}`, label: `Jobs in ${city.name}` },
        { href: `/jobs/${city.slug}/${role.slug}`, label: role.name },
      ]}
      related={related}
      relatedHeading={`Other roles in ${city.name}`}
    />
  );
}
