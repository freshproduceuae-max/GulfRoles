import Link from 'next/link';
import { HUB_CITIES } from '@/lib/hubs';

/** Links to the city hub pages. Cities that drop below 5 live jobs return 404 and are left out of the sitemap. */
const LINKED_SLUGS = new Set(['dubai', 'abu-dhabi', 'sharjah', 'bangalore', 'mumbai', 'pune', 'hyderabad', 'chennai', 'delhi', 'gurgaon', 'noida', 'new-york', 'singapore', 'london', 'toronto']);

export default function CityHubLinks({ regionSlug }: { regionSlug?: string }) {
  const cities = HUB_CITIES.filter((city) => LINKED_SLUGS.has(city.slug) && (!regionSlug || city.regionSlug === regionSlug));
  if (cities.length === 0) return null;
  return (
    <section className="px-4 sm:px-6 lg:px-8 py-8" aria-label="Jobs by city">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-3">Jobs by city</h2>
        <ul className="flex flex-wrap gap-2">
          {cities.map((city) => (
            <li key={city.slug}>
              <Link href={`/jobs/${city.slug}`} className="inline-block px-3 py-1 rounded-full text-sm border border-gray-300 text-gray-700 dark:text-gray-200">
                Jobs in {city.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export const LINKED_CITIES = HUB_CITIES.filter((city) => LINKED_SLUGS.has(city.slug));
