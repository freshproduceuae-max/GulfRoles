import { screenListingContent } from '../moderation';
import type { Queryable } from './db-types';
import { dedupeKey, type NormalizedListing } from './normalize';
import { planSlot } from './queries';
import { fetchAdzuna, fetchCareerjet, fetchJoobleMarkets, type FetchLike, type SourceFetchResult } from './sources';
import { policyFor } from '../sources/policy';
import { budgetedFetch, isBudgetError, type SubrequestBudget } from '../workers/budget';

const UPSERT_CHUNK = 40;

export interface ListingFlag {
  rule: string;
  confidence: number;
  reason: string;
}

export interface UpsertResult {
  inserted: number;
  updated: number;
  flagged: number;
}

export interface IngestReport {
  slots: number;
  keyword: string;
  region: string;
  fetched: number;
  inserted: number;
  updated: number;
  flagged: number;
  sources: Array<{
    source: string;
    configured: boolean;
    skippedReason?: string;
    error?: string;
    count: number;
  }>;
}

interface PreparedListing {
  listing: NormalizedListing;
  flag: ListingFlag | null;
  status: string;
  dedupe: string;
}

export async function upsertListings(
  db: Queryable,
  listings: NormalizedListing[],
  screen: (listing: NormalizedListing) => ListingFlag | null = (listing) =>
    screenListingContent({
      title: listing.title,
      description: listing.description,
      company_name: listing.companyName,
      employer_verified: true,
      source_url: listing.sourceUrl,
    })
): Promise<UpsertResult> {
  const result: UpsertResult = { inserted: 0, updated: 0, flagged: 0 };
  if (listings.length === 0) return result;

  const prepared = dedupePrepared(
    listings.map((listing) => {
      const flag = screen(listing);
      if (flag) result.flagged += 1;
      return {
        listing,
        flag,
        status: flag ? 'flagged' : 'published',
        dedupe: dedupeKey(listing.title, listing.companyName, listing.location, listing.region),
      };
    })
  );

  const companyId = await upsertCompanies(db, prepared);
  const flags: Array<{ id: string; rule: string; confidence: number }> = [];

  for (let offset = 0; offset < prepared.length; offset += UPSERT_CHUNK) {
    const chunk = prepared.slice(offset, offset + UPSERT_CHUNK).filter((row) => companyId.has(row.listing.companyName));
    if (chunk.length === 0) continue;
    const saved = await db.query<{ id: string; dedupe_key?: string; inserted: boolean }>(
      jobUpsertSql(chunk.length),
      jobUpsertParams(chunk, companyId)
    );
    saved.rows.forEach((row, index) => {
      const item = chunk[index];
      if (!item || !row?.id) return;
      if (row.inserted) result.inserted += 1;
      else result.updated += 1;
      if (item.flag && row.inserted) {
        flags.push({ id: row.id, rule: item.flag.rule, confidence: item.flag.confidence });
      }
    });
    if (saved.rows.length === 1 && chunk.length === 1 && saved.rows[0]?.id) {
      const row = saved.rows[0];
      if (chunk[0].flag && row.inserted && !flags.some((flag) => flag.id === row.id)) {
        flags.push({ id: row.id, rule: chunk[0].flag.rule, confidence: chunk[0].flag.confidence });
      }
    }
  }

  if (flags.length > 0) {
    await db.query(
      `INSERT INTO moderation_flags (job_id, rule_triggered, confidence, status)
       SELECT u.job_id, u.rule, u.confidence, 'flagged'
       FROM UNNEST($1::uuid[], $2::text[], $3::numeric[]) AS u(job_id, rule, confidence)`,
      [flags.map((flag) => flag.id), flags.map((flag) => flag.rule), flags.map((flag) => flag.confidence)]
    );
  }

  return result;
}

function dedupePrepared(rows: PreparedListing[]): PreparedListing[] {
  const byKey = new Map<string, PreparedListing>();
  for (const row of rows) byKey.set(row.dedupe, row);
  return [...byKey.values()];
}

async function upsertCompanies(db: Queryable, rows: PreparedListing[]): Promise<Map<string, string>> {
  const byName = new Map<string, string>();
  for (const row of rows) {
    if (!byName.has(row.listing.companyName)) byName.set(row.listing.companyName, row.listing.region);
  }
  const names = [...byName.keys()];
  const regions = names.map((name) => byName.get(name));
  const saved = await db.query<{ id: string; name?: string }>(
    `INSERT INTO companies (name, region, verified)
     SELECT name, region, false
     FROM UNNEST($1::text[], $2::text[]) AS t(name, region)
     ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
     RETURNING id, name`,
    [names, regions]
  );
  const ids = new Map<string, string>();
  for (const row of saved.rows) {
    if (row.id && row.name) ids.set(row.name, row.id);
  }
  if (ids.size === 0 && saved.rows[0]?.id && names.length === 1) {
    ids.set(names[0], saved.rows[0].id);
  }
  return ids;
}

function jobUpsertSql(count: number): string {
  const groups: string[] = [];
  let n = 1;
  for (let row = 0; row < count; row += 1) {
    const cols = [
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::uuid`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::int`,
      `$${n++}::int`,
      `$${n++}::text`,
      `$${n++}::int`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::timestamptz`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::text`,
      `$${n++}::boolean`,
      `$${n++}::boolean`,
      `$${n++}::boolean`,
    ];
    groups.push(`(${cols.join(', ')})`);
  }
  return `
INSERT INTO jobs (
  title, description, company_id, company_name, location, region,
  salary_min, salary_max, salary_currency, salary_normalized_usd,
  job_type, source, source_url, source_external_id, dedupe_key,
  posted_at, expires_at, last_seen_at, status, employer_verified,
  apply_url, attribution, google_jobs_allowed, cpc_tracked, redistributable
)
SELECT
  v.title, v.description, v.company_id, v.company_name, v.location, v.region,
  v.salary_min, v.salary_max, v.salary_currency, v.salary_normalized_usd,
  v.job_type, v.source, v.source_url, v.source_external_id, v.dedupe_key,
  COALESCE(v.posted_at, NOW()), NOW() + INTERVAL '30 days', NOW(), v.status, false,
  v.apply_url, v.attribution, v.google_jobs_allowed, v.cpc_tracked, v.redistributable
FROM (VALUES ${groups.join(', ')}) AS v(
  title, description, company_id, company_name, location, region,
  salary_min, salary_max, salary_currency, salary_normalized_usd,
  job_type, source, source_url, source_external_id, dedupe_key,
  posted_at, status, apply_url, attribution, google_jobs_allowed, cpc_tracked, redistributable
)
ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL AND deleted_at IS NULL
DO UPDATE SET
  last_seen_at = NOW(),
  updated_at = NOW(),
  title = CASE WHEN jobs.source = 'direct' THEN jobs.title ELSE EXCLUDED.title END,
  location = CASE WHEN jobs.source = 'direct' THEN jobs.location ELSE EXCLUDED.location END,
  region = CASE WHEN jobs.source = 'direct' THEN jobs.region ELSE EXCLUDED.region END,
  description = CASE WHEN jobs.source = 'direct' THEN jobs.description ELSE EXCLUDED.description END,
  source_url = CASE WHEN jobs.source = 'direct' THEN jobs.source_url ELSE EXCLUDED.source_url END,
  apply_url = CASE WHEN jobs.source = 'direct' THEN jobs.apply_url ELSE EXCLUDED.apply_url END,
  attribution = CASE WHEN jobs.source = 'direct' THEN jobs.attribution ELSE EXCLUDED.attribution END,
  google_jobs_allowed = CASE WHEN jobs.source = 'direct' THEN jobs.google_jobs_allowed ELSE EXCLUDED.google_jobs_allowed END,
  cpc_tracked = CASE WHEN jobs.source = 'direct' THEN jobs.cpc_tracked ELSE EXCLUDED.cpc_tracked END,
  redistributable = CASE WHEN jobs.source = 'direct' THEN jobs.redistributable ELSE EXCLUDED.redistributable END,
  expires_at = CASE WHEN jobs.source = 'direct' THEN jobs.expires_at ELSE EXCLUDED.expires_at END,
  status = CASE
    WHEN jobs.status IN ('rejected', 'flagged') THEN jobs.status
    WHEN jobs.source = 'direct' THEN jobs.status
    ELSE EXCLUDED.status
  END
RETURNING id, dedupe_key, (xmax = 0) AS inserted
`;
}

function jobUpsertParams(rows: PreparedListing[], companyId: Map<string, string>): unknown[] {
  const params: unknown[] = [];
  for (const row of rows) {
    const listing = row.listing;
    const policy = policyFor(listing.source);
    params.push(
      listing.title,
      listing.description,
      companyId.get(listing.companyName),
      listing.companyName,
      listing.location,
      listing.region,
      listing.salaryMin,
      listing.salaryMax,
      listing.salaryCurrency,
      listing.salaryNormalizedUsd,
      listing.jobType,
      listing.source,
      listing.sourceUrl,
      listing.externalId,
      row.dedupe,
      listing.postedAt,
      row.status,
      listing.applyUrl || listing.sourceUrl,
      listing.attribution || policy.attribution,
      policy.googleJobs,
      policy.cpcTracked,
      policy.redistributable
    );
  }
  return params;
}

async function readCursor(db: Queryable): Promise<number> {
  try {
    const existing = await db.query<{ cursor: number }>(
      `SELECT cursor FROM ingestion_cursors WHERE id = 'default'`
    );
    return Number(existing.rows[0]?.cursor || 0);
  } catch (error) {
    if (isBudgetError(error)) throw error;
    console.error('Ingestion cursor unavailable. Apply migrations.', error);
    return 0;
  }
}

async function writeCursor(db: Queryable, cursor: number): Promise<void> {
  try {
    await db.query(
      `INSERT INTO ingestion_cursors (id, cursor, updated_at)
       VALUES ('default', $1, NOW())
       ON CONFLICT (id) DO UPDATE SET cursor = EXCLUDED.cursor, updated_at = NOW()`,
      [cursor]
    );
  } catch (error) {
    if (isBudgetError(error)) throw error;
    console.error('Failed to store ingestion cursor', error);
  }
}

export async function runIngestion(options: {
  db: Queryable;
  fetchImpl?: FetchLike;
  slots?: number;
  budget?: SubrequestBudget;
}): Promise<IngestReport> {
  const fetchImpl = budgetedFetch(options.fetchImpl || fetch, options.budget);
  const slots = Math.min(Math.max(options.slots || 1, 1), 3);
  let cursor = await readCursor(options.db);
  const listings: NormalizedListing[] = [];
  const sources: IngestReport['sources'] = [];
  let keyword = '';
  let region = '';
  let stop = false;

  for (let index = 0; index < slots && !stop; index += 1) {
    const slot = planSlot(cursor);
    cursor = slot.nextCursor;
    keyword = slot.keyword;
    region = slot.region.db;
    const loaders: Array<[string, () => Promise<SourceFetchResult>]> = [
      ['adzuna', () => fetchAdzuna(slot.region, slot.keyword, fetchImpl)],
      ['careerjet', () => fetchCareerjet(slot.region, slot.keyword, fetchImpl)],
    ];
    for (const [source, load] of loaders) {
      try {
        const item = await load();
        sources.push(summarize(item));
        listings.push(...item.listings);
      } catch (error) {
        if (!isBudgetError(error)) throw error;
        sources.push({ source, configured: true, skippedReason: 'subrequest budget', count: 0 });
        stop = true;
        break;
      }
    }
  }

  try {
    await writeCursor(options.db, cursor);
  } catch (error) {
    if (!isBudgetError(error)) throw error;
    stop = true;
  }
  if (!stop) {
    try {
      const jooble = await fetchJoobleMarkets(keyword || 'jobs', fetchImpl);
      sources.push(summarize(jooble));
      listings.push(...jooble.listings);
    } catch (error) {
      if (!isBudgetError(error)) throw error;
      sources.push({ source: 'jooble', configured: true, skippedReason: 'subrequest budget', count: 0 });
    }
  } else {
    sources.push({ source: 'jooble', configured: true, skippedReason: 'subrequest budget', count: 0 });
  }
  let saved = { inserted: 0, updated: 0, flagged: 0 };
  try {
    if (listings.length) saved = await upsertListings(options.db, listings);
  } catch (error) {
    if (!isBudgetError(error)) throw error;
    sources.push({ source: 'upsert', configured: true, skippedReason: 'subrequest budget', count: listings.length });
  }

  return {
    slots,
    keyword,
    region,
    fetched: listings.length,
    inserted: saved.inserted,
    updated: saved.updated,
    flagged: saved.flagged,
    sources,
  };
}

function summarize(result: SourceFetchResult): IngestReport['sources'][number] {
  return {
    source: result.source,
    configured: result.configured,
    skippedReason: result.skippedReason,
    error: result.error,
    count: result.listings.length,
  };
}

export async function expireStaleJobs(db: Queryable): Promise<{ expired: number }> {
  const result = await db.query<{ id: string }>(
    `UPDATE jobs
     SET status = 'expired', updated_at = NOW()
     WHERE status = 'published'
       AND deleted_at IS NULL
       AND (
         (expires_at IS NOT NULL AND expires_at < NOW())
         OR (
           source <> 'direct'
           AND last_seen_at IS NOT NULL
           AND last_seen_at < NOW() - INTERVAL '30 days'
         )
       )
     RETURNING id`
  );
  return { expired: result.rows.length };
}
