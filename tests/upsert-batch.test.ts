import assert from 'node:assert/strict';
import test from 'node:test';
import { upsertListings } from '../lib/ingestion/run';
import type { Queryable } from '../lib/ingestion/db-types';
import type { NormalizedListing } from '../lib/ingestion/normalize';
import { SubrequestBudget } from '../lib/workers/budget';

function listing(title: string, company: string): NormalizedListing {
  return {
    source: 'jooble',
    externalId: `jooble:${title}`,
    title,
    description: 'A normal hospital role with day shifts.',
    companyName: company,
    location: 'Dubai',
    region: 'UAE',
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: 'AED',
    salaryNormalizedUsd: null,
    salaryPeriod: null,
    jobType: 'full-time',
    sourceUrl: `https://jooble.org/j/${title}`,
    postedAt: null,
  };
}

test('upsert batches many listings into a few statements', async () => {
  const calls: string[] = [];
  const db: Queryable = {
    async query<T extends Record<string, unknown>>(sql: string) {
      calls.push(sql);
      if (sql.includes('INSERT INTO companies')) {
        return { rows: [{ id: 'company-1', name: 'Clinic' }, { id: 'company-2', name: 'Ward' }] as unknown as T[] };
      }
      if (sql.includes('INSERT INTO jobs')) {
        return {
          rows: [
            { id: 'job-1', dedupe_key: 'a', inserted: true },
            { id: 'job-2', dedupe_key: 'b', inserted: false },
            { id: 'job-3', dedupe_key: 'c', inserted: true },
          ] as unknown as T[],
        };
      }
      return { rows: [] as T[] };
    },
  };

  const saved = await upsertListings(
    db,
    [listing('Nurse', 'Clinic'), listing('Doctor', 'Clinic'), listing('Midwife', 'Ward')],
    () => null
  );
  assert.equal(saved.inserted, 2);
  assert.equal(saved.updated, 1);
  assert.equal(calls.filter((sql) => sql.includes('INSERT INTO companies')).length, 1);
  assert.equal(calls.filter((sql) => sql.includes('INSERT INTO jobs')).length, 1);
  assert.equal(calls.filter((sql) => sql.includes('moderation_flags')).length, 0);
});

test('the subrequest budget stops before the free-plan cap', () => {
  const budget = new SubrequestBudget(2);
  assert.equal(budget.consume(), true);
  assert.equal(budget.consume(), true);
  assert.equal(budget.consume(), false);
  assert.equal(budget.snapshot().skipped, 1);
  assert.ok(budget.snapshot().limit < 50);
});
