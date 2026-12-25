import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { LIVE_JOB_SQL, isPublicListing, type PublicJob } from '../lib/jobs';
import { SITEMAP_PAGE_SIZE } from '../lib/sitemap-xml';

const HOUR = 3600 * 1000;

function job(overrides: Partial<PublicJob>): PublicJob {
  return {
    status: 'published',
    expires_at: null,
    ...overrides,
  } as PublicJob;
}

test('the sitemap live condition is the job page live check in SQL', () => {
  assert.equal(
    LIVE_JOB_SQL,
    "status = 'published' AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())"
  );
  const route = readFileSync(new URL('../app/sitemap.xml/route.ts', import.meta.url), 'utf8');
  assert.match(route, /WHERE \$\{LIVE_JOB_SQL\}/);
  // Only the id and lastmod are read, so the sitemap stays cheap on Worker CPU.
  assert.match(route, /SELECT id, updated_at/);
});

test('isPublicListing agrees with the sitemap condition for each job state', () => {
  const future = new Date(Date.now() + HOUR).toISOString();
  const past = new Date(Date.now() - HOUR).toISOString();
  assert.equal(isPublicListing(job({})), true);
  assert.equal(isPublicListing(job({ expires_at: future })), true);
  assert.equal(isPublicListing(job({ expires_at: past })), false);
  for (const status of ['draft', 'flagged', 'rejected', 'expired', 'paused', 'closed']) {
    assert.equal(isPublicListing(job({ status })), false, status);
  }
});

test('a closed job page is noindex, so it must not be listed', () => {
  const page = readFileSync(new URL('../app/(seeker)/jobs/[id]/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /!job \|\| !isPublicListing\(job\)[\s\S]*robots: \{ index: false/);
  const lookup = readFileSync(new URL('../lib/jobs.ts', import.meta.url), 'utf8');
  assert.match(lookup, /WHERE id = \$1 AND deleted_at IS NULL/);
});

test('sitemap pages stay under the 50,000 URL limit', () => {
  assert.ok(SITEMAP_PAGE_SIZE <= 50000);
});
