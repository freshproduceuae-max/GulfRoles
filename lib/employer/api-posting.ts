import { query } from '@/lib/db';
import { regionFromParam } from '@/lib/regions';
import { createDirectJob } from '@/lib/employer/create-direct-job';
import type { ModerationFlag } from '@/lib/moderation';

/**
 * Employer posting API (POST /api/v1/jobs) for AI tools and scripts.
 *
 * Order of checks, cheapest first, so spam costs almost nothing:
 * 1. Body size from Content-Length, and key format, with no database access.
 * 2. One indexed lookup of the hashed key, which also returns the account state.
 * 3. One statement that counts this request against the key and account limits.
 * 4. Only then is the body read, parsed, validated and checked for duplicates.
 * 5. The job is saved through createDirectJob, the same moderation path as the web form.
 * No email is sent.
 */

export const API_LIMITS = {
  maxBodyBytes: 32 * 1024,
  perKeyPerHour: 10,
  perKeyPerDay: 30,
  perAccountPerHour: 10,
  perAccountPerDay: 30,
  maxActiveJobsPerAccount: 50,
  maxActiveKeysPerAccount: 5,
  duplicateWindowDays: 30,
  newAccountDays: 7,
  title: 200,
  companyName: 200,
  location: 200,
  descriptionMin: 50,
  descriptionMax: 20000,
  url: 2048,
} as const;

export const JOB_TYPES = ['full-time', 'part-time', 'contract', 'internship'] as const;

const KEY_PATTERN = /^jb_live_[A-Za-z0-9_-]{43}$/;

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

export function generateApiKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `jb_live_${b64}`;
}

export async function hashApiKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function readBearerKey(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match || !KEY_PATTERN.test(match[1])) return null;
  return match[1];
}

/** Remove tags, decode a few common entities, and tidy whitespace. Keeps line breaks. */
export function stripHtml(value: string): string {
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|ul|ol|tr)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/** True when text holds a link with a scheme other than http or https, such as javascript: or data:. */
export function hasUnsafeLink(value: string): boolean {
  if (/\b(javascript|data|vbscript|file|ftp)\s*:/i.test(value)) return true;
  const schemes = value.match(/\b[a-z][a-z0-9+.-]*:\/\//gi) || [];
  return schemes.some((scheme) => !/^https?:\/\//i.test(scheme));
}

export interface ValidJob {
  title: string;
  description: string;
  companyName: string;
  location: string;
  regionDb: string;
  jobType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  applyUrl: string | null;
}

export type Validation = { ok: true; job: ValidJob } | { ok: false; error: string };

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function salary(value: unknown): number | null | 'bad' {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > 100_000_000) return 'bad';
  return n;
}

export function validateApiJob(raw: unknown, accountCompanyName: string): Validation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Body must be a JSON object.' };
  const body = raw as Record<string, unknown>;

  const clean = (field: string, max: number, fallback?: string): string | { error: string } => {
    const v = body[field];
    if ((v === undefined || v === null || v === '') && fallback !== undefined) return fallback;
    const s = text(v);
    if (s === null) return { error: `${field} must be text.` };
    if (s.length > max * 2) return { error: `${field} is too long (max ${max} characters).` };
    const stripped = stripHtml(s).replace(/\s+/g, ' ').trim();
    if (!stripped) return { error: `Missing required field: ${field}` };
    if (stripped.length > max) return { error: `${field} is too long (max ${max} characters).` };
    return stripped;
  };

  const title = clean('title', API_LIMITS.title);
  if (typeof title !== 'string') return { ok: false, error: title.error };
  const companyName = clean('company_name', API_LIMITS.companyName, accountCompanyName);
  if (typeof companyName !== 'string') return { ok: false, error: companyName.error };
  const location = clean('location', API_LIMITS.location);
  if (typeof location !== 'string') return { ok: false, error: location.error };

  const descRaw = text(body.description);
  if (descRaw === null || !descRaw.trim()) return { ok: false, error: 'Missing required field: description' };
  if (descRaw.length > API_LIMITS.descriptionMax * 2) {
    return { ok: false, error: `description is too long (max ${API_LIMITS.descriptionMax} characters).` };
  }
  const description = stripHtml(descRaw);
  if (description.length < API_LIMITS.descriptionMin) {
    return { ok: false, error: `description must be at least ${API_LIMITS.descriptionMin} characters.` };
  }
  if (description.length > API_LIMITS.descriptionMax) {
    return { ok: false, error: `description is too long (max ${API_LIMITS.descriptionMax} characters).` };
  }

  for (const [field, value] of [['title', title], ['company_name', companyName], ['location', location], ['description', description]] as const) {
    if (hasUnsafeLink(value)) return { ok: false, error: `${field} contains a link that is not http or https.` };
  }

  const regionRaw = text(body.region);
  if (!regionRaw) return { ok: false, error: 'Missing required field: region' };
  const region = regionFromParam(regionRaw.trim());
  if (!region) return { ok: false, error: 'Invalid region. Use UAE, Saudi, India, Australia, or USA' };

  const jobType = text(body.job_type)?.trim().toLowerCase() || '';
  if (!(JOB_TYPES as readonly string[]).includes(jobType)) {
    return { ok: false, error: `Invalid job_type. Must be one of: ${JOB_TYPES.join(', ')}` };
  }

  const salaryMin = salary(body.salary_min);
  const salaryMax = salary(body.salary_max);
  if (salaryMin === 'bad' || salaryMax === 'bad') return { ok: false, error: 'salary_min and salary_max must be whole numbers.' };
  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
    return { ok: false, error: 'salary_min cannot be more than salary_max.' };
  }
  let salaryCurrency: string | null = null;
  if (body.salary_currency !== undefined && body.salary_currency !== null && body.salary_currency !== '') {
    const c = text(body.salary_currency)?.trim().toUpperCase() || '';
    if (!/^[A-Z]{3}$/.test(c)) return { ok: false, error: 'salary_currency must be a 3-letter code such as AED.' };
    salaryCurrency = c;
  }

  let applyUrl: string | null = null;
  const urlRaw = body.apply_url ?? body.source_url;
  if (urlRaw !== undefined && urlRaw !== null && urlRaw !== '') {
    const u = text(urlRaw)?.trim() || '';
    if (!u || u.length > API_LIMITS.url || !isHttpUrl(u)) {
      return { ok: false, error: 'apply_url must be an http or https link.' };
    }
    applyUrl = u;
  }

  return {
    ok: true,
    job: {
      title,
      description,
      companyName,
      location,
      regionDb: region.db,
      jobType,
      salaryMin,
      salaryMax,
      salaryCurrency: salaryCurrency || region.currency,
      applyUrl,
    },
  };
}

interface KeyRow {
  key_id: string;
  company_id: string;
  created_by_email: string;
  key_blocked: boolean;
  key_revoked: boolean;
  account_blocked: boolean;
  verified: boolean;
  company_name: string;
  account_created_at: string;
}

const UNAUTHORIZED: ApiResult = {
  status: 401,
  body: { error: 'Missing or invalid API key. Send Authorization: Bearer <key>.' },
  headers: { 'WWW-Authenticate': 'Bearer' },
};

function tooMany(message: string, retryAfterSeconds: number): ApiResult {
  return { status: 429, body: { error: message }, headers: { 'Retry-After': String(Math.max(1, retryAfterSeconds)) } };
}

export async function handleApiJobPost(request: Request, baseUrl: string): Promise<ApiResult> {
  // 1. Cheap checks with no database access.
  const declared = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(declared) && declared > API_LIMITS.maxBodyBytes) {
    return { status: 413, body: { error: `Request body too large (max ${API_LIMITS.maxBodyBytes} bytes).` } };
  }
  const key = readBearerKey(request.headers.get('authorization'));
  if (!key) return UNAUTHORIZED;

  // 2. One indexed lookup by key hash.
  const keyHash = await hashApiKey(key);
  const found = await query<KeyRow>(
    `SELECT k.id AS key_id, k.company_id, k.created_by_email,
            (k.blocked_at IS NOT NULL) AS key_blocked,
            (k.revoked_at IS NOT NULL) AS key_revoked,
            COALESCE(c.api_posting_blocked, FALSE) AS account_blocked,
            COALESCE(c.verified, FALSE) AS verified,
            c.name AS company_name,
            c.created_at AS account_created_at
     FROM employer_api_keys k
     JOIN companies c ON c.id = k.company_id
     WHERE k.key_hash = $1`,
    [keyHash]
  );
  const row = found.rows[0];
  if (!row || row.key_revoked) return UNAUTHORIZED;
  if (row.key_blocked || row.account_blocked) {
    return { status: 403, body: { error: 'API posting is disabled for this key or account.' } };
  }
  if (!row.verified) {
    return { status: 403, body: { error: 'The employer account is not verified.' } };
  }

  // 3. Count this request against fixed hourly and daily windows, in one statement.
  const counted = await query<{
    key_hour: number; key_day: number; account_hour: number; account_day: number;
    hour_reset: number; day_reset: number;
  }>(
    `WITH upsert AS (
       INSERT INTO employer_api_rate (scope, scope_id, window_kind, window_start, hits)
       SELECT v.scope, v.scope_id, v.window_kind,
              date_trunc(v.window_kind, NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', 1
       FROM (VALUES ('key'::varchar, $1::uuid, 'hour'::varchar), ('key', $1::uuid, 'day'),
                    ('account', $2::uuid, 'hour'), ('account', $2::uuid, 'day')) AS v(scope, scope_id, window_kind)
       ON CONFLICT (scope, scope_id, window_kind, window_start)
       DO UPDATE SET hits = employer_api_rate.hits + 1
       RETURNING scope, window_kind, hits
     )
     SELECT
       COALESCE(MAX(hits) FILTER (WHERE scope = 'key' AND window_kind = 'hour'), 0)::int AS key_hour,
       COALESCE(MAX(hits) FILTER (WHERE scope = 'key' AND window_kind = 'day'), 0)::int AS key_day,
       COALESCE(MAX(hits) FILTER (WHERE scope = 'account' AND window_kind = 'hour'), 0)::int AS account_hour,
       COALESCE(MAX(hits) FILTER (WHERE scope = 'account' AND window_kind = 'day'), 0)::int AS account_day,
       CEIL(EXTRACT(EPOCH FROM ((date_trunc('hour', NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour') - (NOW() AT TIME ZONE 'UTC'))))::int AS hour_reset,
       CEIL(EXTRACT(EPOCH FROM ((date_trunc('day', NOW() AT TIME ZONE 'UTC') + INTERVAL '1 day') - (NOW() AT TIME ZONE 'UTC'))))::int AS day_reset
     FROM upsert`,
    [row.key_id, row.company_id]
  );
  const c = counted.rows[0];
  if (c.key_day > API_LIMITS.perKeyPerDay || c.account_day > API_LIMITS.perAccountPerDay) {
    return tooMany(`Daily limit reached (${API_LIMITS.perAccountPerDay} API posts per day).`, c.day_reset);
  }
  if (c.key_hour > API_LIMITS.perKeyPerHour || c.account_hour > API_LIMITS.perAccountPerHour) {
    return tooMany(`Hourly limit reached (${API_LIMITS.perAccountPerHour} API posts per hour).`, c.hour_reset);
  }

  // 4. Read and validate the body.
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).length > API_LIMITS.maxBodyBytes) {
    return { status: 413, body: { error: `Request body too large (max ${API_LIMITS.maxBodyBytes} bytes).` } };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: 'Body must be valid JSON.' } };
  }
  const valid = validateApiJob(parsed, row.company_name);
  if (!valid.ok) return { status: 400, body: { error: valid.error } };
  const job = valid.job;

  // Duplicate and active-job cap, in one query.
  const checks = await query<{ duplicate_id: string | null; active_jobs: number; published_before: number }>(
    `SELECT
       (SELECT j.id FROM jobs j
         WHERE j.source = 'direct' AND j.deleted_at IS NULL AND j.status <> 'rejected'
           AND j.posted_at > NOW() - ($4 || ' days')::interval
           AND lower(btrim(j.title)) = lower(btrim($1))
           AND lower(btrim(j.company_name)) = lower(btrim($2))
           AND lower(btrim(j.location)) = lower(btrim($3))
         LIMIT 1) AS duplicate_id,
       (SELECT COUNT(*) FROM jobs a
         WHERE a.company_id = $5 AND a.source = 'direct' AND a.deleted_at IS NULL
           AND a.status IN ('published', 'flagged', 'draft')
           AND (a.expires_at IS NULL OR a.expires_at > NOW()))::int AS active_jobs,
       (SELECT COUNT(*) FROM jobs p
         WHERE p.company_id = $5 AND p.source = 'direct' AND p.status = 'published')::int AS published_before`,
    [job.title, job.companyName, job.location, String(API_LIMITS.duplicateWindowDays), row.company_id]
  );
  const check = checks.rows[0];
  if (check.duplicate_id) {
    return {
      status: 409,
      body: {
        error: `A job with the same title, company and location was posted in the last ${API_LIMITS.duplicateWindowDays} days.`,
        existing_job_url: `${baseUrl}/jobs/${check.duplicate_id}`,
      },
    };
  }
  if (check.active_jobs >= API_LIMITS.maxActiveJobsPerAccount) {
    return {
      status: 429,
      body: { error: `This account already has ${API_LIMITS.maxActiveJobsPerAccount} active jobs. Close one before posting another.` },
    };
  }

  // New accounts: hold API posts for review until the account is a week old and has a published job.
  const ageMs = Date.now() - new Date(row.account_created_at).getTime();
  const isNew = !(ageMs >= API_LIMITS.newAccountDays * 24 * 60 * 60 * 1000) || check.published_before === 0;
  const extraFlag: ModerationFlag | null = isNew
    ? {
        shouldFlag: true,
        rule: 'api_new_account',
        reason: 'Posted through the API by a new account or an account with no published job yet',
        confidence: 0.6,
      }
    : null;

  // 5. Same insert and moderation path as the web form.
  const result = await createDirectJob(
    {
      title: job.title,
      description: job.description,
      companyName: job.companyName,
      location: job.location,
      regionDb: job.regionDb,
      jobType: job.jobType,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: job.salaryCurrency || 'USD',
      sourceUrl: job.applyUrl,
      benefits: null,
    },
    { companyId: row.company_id, email: row.created_by_email, verified: row.verified },
    extraFlag
  );

  return {
    status: 201,
    body: {
      success: true,
      job_id: result.jobId,
      status: result.status,
      job_url: `${baseUrl}/jobs/${result.jobId}`,
      ...(result.status === 'flagged'
        ? { message: 'Saved and waiting for review before it appears publicly.' }
        : { message: 'Published.' }),
    },
  };
}
