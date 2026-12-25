import { query } from '@/lib/db';
import { LIVE_JOB_SQL } from '@/lib/jobs';
import { readEdgeCache, writeEdgeCache } from '@/lib/edge-cache';
import { buildHubIndex, type HubIndex, type SiteJobLite } from '@/lib/hubs';

const CACHE_KEY = 'https://jobbrowser.app/cache/hubs/site-jobs-v1';
const CACHE_SECONDS = 1800;

async function loadSiteJobs(): Promise<SiteJobLite[]> {
  const cached = await readEdgeCache(CACHE_KEY);
  if (cached) {
    try {
      return JSON.parse(cached) as SiteJobLite[];
    } catch {
      // fall through to the database
    }
  }
  const result = await query<SiteJobLite>(
    'SELECT id, title, company_name, location, source, source_url, apply_url, posted_at ' +
      'FROM jobs WHERE ' + LIVE_JOB_SQL + ' ORDER BY posted_at DESC NULLS LAST LIMIT 20000'
  );
  await writeEdgeCache(CACHE_KEY, JSON.stringify(result.rows), CACHE_SECONDS);
  return result.rows;
}

export async function loadHubIndex(): Promise<HubIndex> {
  let siteJobs: SiteJobLite[] = [];
  try {
    siteJobs = await loadSiteJobs();
  } catch (error) {
    console.error('Hub jobs unavailable', error instanceof Error ? error.message : error);
  }
  return buildHubIndex(siteJobs);
}
