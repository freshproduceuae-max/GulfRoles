import assert from 'node:assert/strict';
import test from 'node:test';
import { renderLiteJobPage, escapeHtml } from '../lib/job-page-lite';

// The renderer reads jobs through Neon’s HTTP driver. CI has no database, so
// these tests answer that HTTP call with fixed rows.
process.env.CF_WORKER = '1';
process.env.DATABASE_URL = 'postgresql://user:pass@example.neon.tech/db';
process.env.SITE_PUBLIC = 'true';

type Row = Record<string, unknown>;
const jobs = new Map<string, Row>();
const similar: Row[] = [];

function neonResponse(rows: Row[]): Response {
  const names = rows.length ? Object.keys(rows[0]) : ['id'];
  return new Response(
    JSON.stringify({
      fields: names.map((name) => ({ name, dataTypeID: 25 })),
      rows: rows.map((row) => names.map((n) => (row[n] === null || row[n] === undefined ? null : String(row[n])))),
      command: 'SELECT',
      rowCount: rows.length,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
}

globalThis.fetch = (async (_input: unknown, init?: { body?: string }) => {
  const body = JSON.parse(String(init?.body || '{}')) as { query?: string; params?: unknown[] };
  const sql = body.query || '';
  if (/FROM jobs\s+WHERE id = \$1/.test(sql)) {
    const row = jobs.get(String(body.params?.[0]));
    return neonResponse(row ? [row] : []);
  }
  if (/region = \$1/.test(sql)) return neonResponse(similar);
  return neonResponse([]);
}) as typeof fetch;

const ctx = { waitUntil() {} };

function job(id: string, extra: Row = {}): Row {
  return {
    id,
    title: 'Accounts Executive',
    description: 'Handle accounts & reports.',
    company_name: 'Example Co',
    location: 'Dubai',
    region: 'UAE',
    salary_min: 7000,
    salary_max: 9000,
    salary_currency: 'AED',
    job_type: 'full-time',
    source: 'remoteok',
    source_url: 'https://example.com',
    apply_url: null,
    attribution: null,
    google_jobs_allowed: null,
    cpc_tracked: false,
    employer_verified: false,
    posted_at: '2026-12-20T00:00:00Z',
    expires_at: '2099-01-01T00:00:00Z',
    benefits: null,
    culture_notes: null,
    status: 'published',
    is_featured: false,
    listing_tier: 'free',
    ...extra,
  };
}

const LIVE = '11111111-1111-4111-8111-111111111111';
const EXPIRED = '22222222-2222-4222-8222-222222222222';
const UNPUBLISHED = '33333333-3333-4333-8333-333333333333';
const DIRECT = '44444444-4444-4444-8444-444444444444';
const MISSING = '55555555-5555-4555-8555-555555555555';

jobs.set(LIVE, job(LIVE));
jobs.set(EXPIRED, job(EXPIRED, { expires_at: '2026-12-24T09:42:37Z' }));
jobs.set(UNPUBLISHED, job(UNPUBLISHED, { status: 'expired' }));
jobs.set(DIRECT, job(DIRECT, { source: 'direct' }));
similar.push({ id: LIVE, title: 'Accounts Executive', company_name: 'Example Co', location: 'Dubai' });

async function render(path: string) {
  const res = await renderLiteJobPage(new Request(`https://jobbrowser.app${path}`), ctx);
  return res ? { res, body: await res.text() } : null;
}

test('a live partner job renders as a lite page with index, follow and JobPosting', async () => {
  const out = await render(`/jobs/${LIVE}`);
  assert.ok(out);
  assert.equal(out.res.status, 200);
  assert.equal(out.res.headers.get('x-jb-render'), 'lite');
  assert.match(out.body, /<meta name="robots" content="index, follow"\/>/);
  assert.match(out.body, /<title>Accounts Executive at Example Co \| JobBrowser<\/title>/);
  assert.match(out.body, /"@type":"JobPosting"/);
  assert.match(out.body, /Handle accounts &amp; reports\./);
});

test('an expired job shows the closed page with noindex, like the full page', async () => {
  const out = await render(`/jobs/${EXPIRED}`);
  assert.ok(out);
  assert.match(out.body, /<title>This job has closed \| JobBrowser<\/title>/);
  assert.match(out.body, /<meta name="robots" content="noindex, follow"\/>/);
  assert.doesNotMatch(out.body, /JobPosting/);
  assert.match(out.body, /href="\/jobs\/11111111-1111-4111-8111-111111111111"/);
});

test('an unpublished job shows the closed page with noindex', async () => {
  const out = await render(`/jobs/${UNPUBLISHED}`);
  assert.ok(out);
  assert.match(out.body, /This job has closed/);
  assert.match(out.body, /noindex, follow/);
});

test('a missing or deleted job shows the closed page with noindex', async () => {
  const out = await render(`/jobs/${MISSING}`);
  assert.ok(out);
  assert.match(out.body, /This job has closed/);
  assert.match(out.body, /noindex, follow/);
});

test('direct employer jobs, ?full=1 and non-UUID ids fall through to Next.js', async () => {
  assert.equal(await render(`/jobs/${DIRECT}`), null);
  assert.equal(await render(`/jobs/${LIVE}?full=1`), null);
  assert.equal(await render('/jobs/not-a-uuid'), null);
});

test('escapeHtml escapes markup', () => {
  assert.equal(escapeHtml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&#x27;&lt;/a&gt;');
});
