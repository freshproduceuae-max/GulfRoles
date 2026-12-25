import type { Metadata } from 'next';
import JobDetailView from '@/components/job/JobDetailView';
import ClosedJob from '@/components/job/ClosedJob';
import { buildJobPostingJsonLd, serializeJsonLd } from '@/lib/jsonld';
import { getJobById, isPublicListing, type PublicJob } from '@/lib/jobs';
import { query } from '@/lib/db';
import { readEdgeCache, writeEdgeCache } from '@/lib/edge-cache';
import { appBaseUrl } from '@/lib/site';
import { stripHtml } from '@/lib/ingestion/normalize';
import { regionByDb } from '@/lib/regions';
import CityHubPage, { cityHubMetadata } from '@/components/seeker/CityHubPage';
import { cityBySlug } from '@/lib/hubs';

export const revalidate = 3600;

const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function loadJob(id: string): Promise<PublicJob | null> {
  const key = `https://jobbrowser.app/cache/job/${id}`;
  const cached = await readEdgeCache(key);
  if (cached) {
    try {
      return JSON.parse(cached) as PublicJob;
    } catch {
      // A bad cache entry falls through to the database.
    }
  }
  const job = await getJobById(id);
  if (job) await writeEdgeCache(key, JSON.stringify(job), 3600);
  return job;
}

async function similarJobs(region: string, id: string) {
  const result = await query<{ id: string; title: string; company_name: string; location: string }>(
    `SELECT id, title, company_name, location
     FROM jobs
     WHERE status = 'published'
       AND deleted_at IS NULL
       AND (expires_at IS NULL OR expires_at > NOW())
       AND region = $1
       AND id <> $2
     ORDER BY posted_at DESC
     LIMIT 6`,
    [region, id]
  );
  return result.rows;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  try {
    const { id } = await params;
    if (!JOB_ID.test(id) && cityBySlug(id)) return cityHubMetadata(id);
    if (!JOB_ID.test(id)) return { title: 'This job has closed | JobBrowser', robots: { index: false, follow: true } };
    const job = await loadJob(id);
    if (!job || !isPublicListing(job)) return { title: 'This job has closed | JobBrowser', robots: { index: false, follow: true } };
    const description = (job.description || '').slice(0, 160);
    const url = `${appBaseUrl()}/jobs/${job.id}`;
    return {
      title: `${job.title} at ${job.company_name} | JobBrowser`,
      description,
      alternates: { canonical: url },
      openGraph: { title: job.title, description, url, type: 'website' },
    };
  } catch {
    return { title: 'Job | JobBrowser' };
  }
}

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!JOB_ID.test(id) && cityBySlug(id)) return <CityHubPage slug={id} />;
  if (!JOB_ID.test(id)) return <ClosedJob similar={[]} />;

  let job: PublicJob | null = null;
  try {
    job = await loadJob(id);
  } catch (error) {
    console.error('Job page database error', error instanceof Error ? error.message : error);
    return (
      <div className="px-4 py-16 text-center">
        <h1 className="text-2xl font-bold mb-2">Listings are temporarily unavailable</h1>
        <p className="text-gray-600">The page will work again once the database is connected.</p>
      </div>
    );
  }

  if (!job || !isPublicListing(job)) {
    let similar: Awaited<ReturnType<typeof similarJobs>> = [];
    if (job?.region) {
      similar = await similarJobs(job.region, job.id).catch(() => []);
    }
    return <ClosedJob similar={similar} />;
  }

  const region = regionByDb(job.region);
  const description = stripHtml(job.description || '');
  const jsonLd = buildJobPostingJsonLd({
    id: job.id,
    title: job.title,
    description,
    companyName: job.company_name,
    location: job.location,
    region: job.region,
    datePosted: job.posted_at,
    validThrough: job.expires_at,
    employmentType: job.job_type,
    salaryMin: job.salary_min,
    salaryMax: job.salary_max,
    salaryCurrency: job.salary_currency,
    salaryUnit: null,
    salaryText: `${job.title}\n${description}`,
    source: job.source,
    googleJobsAllowed: job.google_jobs_allowed,
    directApply: job.source === 'direct',
    url: `${appBaseUrl()}/jobs/${job.id}`,
  });

  return (
    <>
      {jsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      ) : null}
      <JobDetailView
        job={{
          ...job,
          description,
          salary_currency: job.salary_currency || region?.currency || null,
        }}
      />
    </>
  );
}
