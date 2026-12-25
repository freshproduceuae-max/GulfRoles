import { query } from '@/lib/db';
import { LIVE_JOB_SQL } from '@/lib/jobs';
import { readEdgeCache, writeEdgeCache } from '@/lib/edge-cache';
import {
  HUB_CITIES,
  MIN_HUB_JOBS,
  buildHubIndex,
  cityHubLinks,
  roleHubLinks,
  type HubCity,
  type HubIndex,
  type HubLink,
  type SiteJobLite,
} from '@/lib/hubs';

const CACHE_SECONDS = 1800;

function likePatterns(cities: HubCity[]): string[] {
  return cities.flatMap((city) => city.terms.map((term) => `%${term}%`));
}

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = await readEdgeCache(key);
  if (hit) {
    try {
      return JSON.parse(hit) as T;
    } catch {
      // fall through
    }
  }
  const value = await load();
  await writeEdgeCache(key, JSON.stringify(value), CACHE_SECONDS);
  return value;
}

/** Live site jobs whose location names this one city. Small result, cheap to parse. */
export async function loadCityRows(city: HubCity) {
  let siteJobs: SiteJobLite[] = [];
  try {
    siteJobs = await cached(`https://jobbrowser.app/cache/hubs/city-v2/${city.slug}`, async () => {
      const result = await query<SiteJobLite>(
        'SELECT id, title, company_name, location, source, source_url, apply_url, posted_at ' +
          'FROM jobs WHERE ' + LIVE_JOB_SQL + ' AND lower(location) LIKE ANY($1::text[]) ' +
          'ORDER BY posted_at DESC NULLS LAST LIMIT 1500',
        [likePatterns([city])]
      );
      return result.rows;
    });
  } catch (error) {
    console.error('Hub jobs unavailable', error instanceof Error ? error.message : error);
  }
  const index = buildHubIndex(siteJobs);
  return { rows: index.byCity.get(city.slug) || [], botStats: index.botStats };
}

interface SitemapHubs {
  cities: HubLink[];
  roles: HubLink[];
}

/** Hub links for the sitemap, from one query of title + location for jobs in hub cities. */
export async function loadSitemapHubs(): Promise<SitemapHubs> {
  return cached('https://jobbrowser.app/cache/hubs/sitemap-v2', async () => {
    const result = await query<SiteJobLite>(
      "SELECT '' AS id, title, company_name, location, source, source_url, NULL AS apply_url, posted_at " +
        'FROM jobs WHERE ' + LIVE_JOB_SQL + ' AND lower(location) LIKE ANY($1::text[]) LIMIT 20000',
      [likePatterns(HUB_CITIES)]
    );
    const index: HubIndex = buildHubIndex(result.rows);
    const cities = cityHubLinks(index);
    const roles: HubLink[] = [];
    for (const link of cities) {
      const city = HUB_CITIES.find((c) => '/jobs/' + c.slug === link.path);
      if (city) roles.push(...roleHubLinks(index, city));
    }
    return { cities, roles };
  });
}

export { MIN_HUB_JOBS };
