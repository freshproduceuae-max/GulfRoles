import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { LIVE_JOB_SQL } from '@/lib/jobs';
import { readEdgeCache, writeEdgeCache } from '@/lib/edge-cache';
import { REGION_LIST } from '@/lib/regions';
import { appBaseUrl } from '@/lib/site';
import { loadHubIndex } from '@/lib/hub-data';
import { cityBySlug, cityHubLinks, roleHubLinks } from '@/lib/hubs';
import { renderSitemapIndex, renderUrlSet, SITEMAP_PAGE_SIZE, type SitemapUrl } from '@/lib/sitemap-xml';

export const dynamic = 'force-dynamic';

const CACHE_SECONDS = 3600;
const STATIC_PATHS = ['', '/search', '/about', '/privacy', '/terms', '/contact', '/help', '/faq', '/cookies', '/salary-guide'];

function xml(body: string): NextResponse {
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400`,
    },
  });
}

async function hubUrls(base: string, now: Date): Promise<SitemapUrl[]> {
  try {
    const index = await loadHubIndex();
    const urls: SitemapUrl[] = [];
    for (const link of cityHubLinks(index)) {
      urls.push({ loc: `${base}${link.path}`, lastModified: now });
      const city = cityBySlug(link.path.split('/')[2]);
      if (!city) continue;
      for (const role of roleHubLinks(index, city)) urls.push({ loc: `${base}${role.path}`, lastModified: now });
    }
    return urls;
  } catch (error) {
    console.error('Sitemap hub list skipped', error instanceof Error ? error.message : error);
    return [];
  }
}

function staticUrls(base: string, now: Date): SitemapUrl[] {
  return [
    ...STATIC_PATHS.map((path) => ({ loc: `${base}${path || '/'}`, lastModified: now })),
    ...REGION_LIST.map((region) => ({ loc: `${base}/${region.slug}`, lastModified: now })),
  ];
}

async function jobRows(offset: number, limit: number): Promise<Array<{ id: string; updated_at: string | Date }>> {
  if (!process.env.DATABASE_URL) return [];
  const jobs = await query<{ id: string; updated_at: string | Date }>(
    `SELECT id, updated_at
     FROM jobs
     WHERE ${LIVE_JOB_SQL}
     ORDER BY updated_at DESC NULLS LAST, id DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return jobs.rows;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const pageParam = request.nextUrl.searchParams.get('page');
  const page = pageParam === null ? null : Number(pageParam);
  const cacheKey = `https://jobbrowser.app/cache/sitemap/${page === null ? 'index' : page}`;
  const cached = await readEdgeCache(cacheKey);
  if (cached) return xml(cached);

  const base = appBaseUrl();
  const now = new Date();
  try {
    if (page !== null) {
      if (!Number.isInteger(page) || page < 1) return xml(renderUrlSet([]));
      const rows = await jobRows((page - 1) * SITEMAP_PAGE_SIZE, SITEMAP_PAGE_SIZE);
      const urls = rows.map((job) => ({ loc: `${base}/jobs/${job.id}`, lastModified: new Date(job.updated_at) }));
      const body = renderUrlSet(page === 1 ? [...staticUrls(base, now), ...(await hubUrls(base, now)), ...urls] : urls);
      await writeEdgeCache(cacheKey, body, CACHE_SECONDS);
      return xml(body);
    }

    const first = await jobRows(0, SITEMAP_PAGE_SIZE + 1);
    const overflow = first.length > SITEMAP_PAGE_SIZE;
    if (!overflow) {
      const body = renderUrlSet([
        ...staticUrls(base, now),
        ...(await hubUrls(base, now)),
        ...first.map((job) => ({ loc: `${base}/jobs/${job.id}`, lastModified: new Date(job.updated_at) })),
      ]);
      await writeEdgeCache(cacheKey, body, CACHE_SECONDS);
      return xml(body);
    }

    const pages = [1];
    let offset = SITEMAP_PAGE_SIZE;
    while (pages.length < 10) {
      const probe = await jobRows(offset, 1);
      if (probe.length === 0) break;
      pages.push(pages.length + 1);
      offset += SITEMAP_PAGE_SIZE;
    }
    const body = renderSitemapIndex(pages.map((number) => `${base}/sitemap.xml?page=${number}`));
    await writeEdgeCache(cacheKey, body, CACHE_SECONDS);
    return xml(body);
  } catch (error) {
    console.error('Sitemap query skipped', error instanceof Error ? error.message : error);
    return xml(renderUrlSet(staticUrls(base, now)));
  }
}
