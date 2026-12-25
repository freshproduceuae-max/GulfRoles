import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { NextRequest } from 'next/server';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://test@localhost/test';

interface KeyRecord {
  key_id: string;
  company_id: string;
  created_by_email: string;
  key_blocked: boolean;
  key_revoked: boolean;
  account_blocked: boolean;
  verified: boolean;
  company_name: string;
  account_created_at: string;
  hash: string;
}

const state = {
  keys: new Map<string, KeyRecord>(),
  rate: new Map<string, number>(),
  duplicateId: null as string | null,
  activeJobs: 0,
  publishedBefore: 1,
  velocity: 0,
  jobs: [] as unknown[][],
  flags: [] as unknown[][],
  dbCalls: 0,
};

function reset() {
  state.keys.clear();
  state.rate.clear();
  state.duplicateId = null;
  state.activeJobs = 0;
  state.publishedBefore = 1;
  state.velocity = 0;
  state.jobs = [];
  state.flags = [];
  state.dbCalls = 0;
}

async function run(text: string, values: unknown[] = []) {
  state.dbCalls += 1;
  if (text.includes('FROM employer_api_keys k')) {
    const row = state.keys.get(String(values[0]));
    return { rows: row ? [row] : [] };
  }
  if (text.includes('INSERT INTO employer_api_rate')) {
    const windows: Array<[string, string, string]> = [
      ['key', String(values[0]), 'hour'],
      ['key', String(values[0]), 'day'],
      ['account', String(values[1]), 'hour'],
      ['account', String(values[1]), 'day'],
    ];
    const out: Record<string, number> = { hour_reset: 600, day_reset: 3600 };
    for (const [scope, id, kind] of windows) {
      const k = `${scope}:${id}:${kind}`;
      const hits = (state.rate.get(k) || 0) + 1;
      state.rate.set(k, hits);
      out[`${scope}_${kind}`] = hits;
    }
    return { rows: [out] };
  }
  if (text.includes('AS duplicate_id')) {
    return { rows: [{ duplicate_id: state.duplicateId, active_jobs: state.activeJobs, published_before: state.publishedBefore }] };
  }
  if (text.includes('COUNT(*) as count')) {
    return { rows: [{ count: String(state.velocity) }] };
  }
  if (text.includes('INSERT INTO jobs')) {
    state.jobs.push(values);
    return { rows: [{ id: 'job-1' }] };
  }
  if (text.includes('INSERT INTO moderation_flags')) {
    state.flags.push(values);
    return { rows: [{ id: 'flag-1' }] };
  }
  return { rows: [] };
}

mock.module('@/lib/db', {
  namedExports: {
    query: run,
    queryOne: async (text: string, values?: unknown[]) => (await run(text, values)).rows[0] || null,
    transaction: async (cb: (client: { query: typeof run }) => Promise<unknown>) => cb({ query: run }),
  },
});

let api: typeof import('../lib/employer/api-posting');
let POST: typeof import('../app/api/v1/jobs/route').POST;

test.before(async () => {
  api = await import('../lib/employer/api-posting');
  ({ POST } = await import('../app/api/v1/jobs/route'));
});

const KEY = 'jb_live_' + 'A'.repeat(43);

async function addKey(overrides: Partial<KeyRecord> = {}) {
  const hash = await api.hashApiKey(KEY);
  state.keys.set(hash, {
    key_id: '11111111-1111-1111-1111-111111111111',
    company_id: '22222222-2222-2222-2222-222222222222',
    created_by_email: 'recruiter@example.com',
    key_blocked: false,
    key_revoked: false,
    account_blocked: false,
    verified: true,
    company_name: 'Example Co',
    account_created_at: new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString(),
    hash,
    ...overrides,
  });
}

const goodJob = {
  title: 'Accounts Assistant',
  description: 'We are hiring an accounts assistant to manage invoices, reconciliations and monthly reports in Dubai.',
  location: 'Dubai',
  region: 'UAE',
  job_type: 'full-time',
};

function post(body: unknown, key: string | null = KEY, headers: Record<string, string> = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return POST(
    new NextRequest('http://localhost/api/v1/jobs', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(text)),
        ...(key ? { authorization: `Bearer ${key}` } : {}),
        ...headers,
      },
      body: text,
    })
  );
}

test('generated keys have the expected format and hash to 64 hex chars', async () => {
  const key = api.generateApiKey();
  assert.equal(api.readBearerKey(`Bearer ${key}`), key);
  assert.match(await api.hashApiKey(key), /^[0-9a-f]{64}$/);
  assert.notEqual(api.generateApiKey(), key);
});

test('auth: missing, malformed or unknown keys are rejected before any heavy work', async () => {
  reset();
  let res = await post(goodJob, null);
  assert.equal(res.status, 401);
  assert.equal(state.dbCalls, 0);

  res = await post(goodJob, 'not-a-key');
  assert.equal(res.status, 401);
  assert.equal(state.dbCalls, 0);

  res = await post(goodJob);
  assert.equal(res.status, 401);
  assert.equal(state.dbCalls, 1);
  assert.equal(state.jobs.length, 0);
});

test('auth: revoked keys are rejected, disabled keys and accounts get 403, unverified accounts get 403', async () => {
  reset();
  await addKey({ key_revoked: true });
  assert.equal((await post(goodJob)).status, 401);

  reset();
  await addKey({ key_blocked: true });
  assert.equal((await post(goodJob)).status, 403);

  reset();
  await addKey({ account_blocked: true });
  assert.equal((await post(goodJob)).status, 403);

  reset();
  await addKey({ verified: false });
  assert.equal((await post(goodJob)).status, 403);
  assert.equal(state.jobs.length, 0);
});

test('rate limit: the 11th request from a key in an hour gets 429 without reading the body', async () => {
  reset();
  await addKey();
  for (let i = 0; i < 10; i += 1) {
    const res = await post({ ...goodJob, title: `Role ${i}` });
    assert.equal(res.status, 201, `request ${i + 1}`);
  }
  const before = state.jobs.length;
  const res = await post('this is not json');
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get('retry-after')) > 0);
  assert.equal(state.jobs.length, before);
});

test('rate limit: the daily cap of 30 per account applies across the day', async () => {
  reset();
  await addKey();
  state.rate.set('account:22222222-2222-2222-2222-222222222222:day', 30);
  const res = await post(goodJob);
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /Daily limit/);
});

test('active job cap: an account with 50 active jobs cannot add more', async () => {
  reset();
  await addKey();
  state.activeJobs = 50;
  const res = await post(goodJob);
  assert.equal(res.status, 429);
  assert.equal(state.jobs.length, 0);
});

test('duplicates: same title, company and location within 30 days is rejected with 409', async () => {
  reset();
  await addKey();
  state.duplicateId = 'existing-job';
  const res = await post(goodJob);
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.match(body.existing_job_url, /\/jobs\/existing-job$/);
  assert.equal(state.jobs.length, 0);
});

test('validation: missing fields, bad region, bad job type, bad salary and bad JSON are rejected', async () => {
  reset();
  await addKey();
  for (const bad of [
    { ...goodJob, title: '' },
    { ...goodJob, description: 'Too short' },
    { ...goodJob, region: 'Mars' },
    { ...goodJob, job_type: 'freelance' },
    { ...goodJob, salary_min: -5 },
    { ...goodJob, salary_min: 9000, salary_max: 100 },
    { ...goodJob, salary_currency: 'dirhams' },
    { ...goodJob, title: 'x'.repeat(201) },
    'not json',
  ]) {
    const res = await post(bad);
    assert.equal(res.status, 400, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(state.jobs.length, 0);
});

test('validation: links outside http/https are rejected, including inside the description', async () => {
  reset();
  await addKey();
  assert.equal((await post({ ...goodJob, apply_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await post({ ...goodJob, apply_url: 'ftp://example.com/job' })).status, 400);
  assert.equal((await post({ ...goodJob, description: `${goodJob.description} Apply at javascript:alert(1) now.` })).status, 400);
  assert.equal((await post({ ...goodJob, apply_url: 'https://example.com/apply' })).status, 201);
});

test('validation: HTML is stripped before the job is saved', async () => {
  reset();
  await addKey();
  const res = await post({
    ...goodJob,
    title: '<b>Accounts</b> Assistant',
    description: `<p>${goodJob.description}</p><script>alert(1)</script>`,
  });
  assert.equal(res.status, 201);
  assert.equal(state.jobs[0][0], 'Accounts Assistant');
  assert.equal(String(state.jobs[0][1]).includes('<'), false);
  assert.equal(String(state.jobs[0][1]).includes('alert(1)'), false);
});

test('body size: a request over 32 KB is rejected before any database access', async () => {
  reset();
  await addKey();
  const res = await post({ ...goodJob, description: 'a'.repeat(40 * 1024) });
  assert.equal(res.status, 413);
  assert.equal(state.dbCalls, 0);
});

test('moderation: an established account publishes, a new account waits for review', async () => {
  reset();
  await addKey();
  let res = await post(goodJob);
  assert.equal(res.status, 201);
  assert.equal((await res.json()).status, 'published');

  reset();
  await addKey({ account_created_at: new Date().toISOString() });
  res = await post(goodJob);
  assert.equal(res.status, 201);
  assert.equal((await res.json()).status, 'flagged');
  assert.equal(state.flags[0][1], 'api_new_account');

  reset();
  await addKey();
  state.publishedBefore = 0;
  res = await post(goodJob);
  assert.equal((await res.json()).status, 'flagged');
});

test('moderation: the same content rules as the web form still flag API posts', async () => {
  reset();
  await addKey();
  const res = await post({ ...goodJob, description: `${goodJob.description} Earn thousands from home today.` });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).status, 'flagged');
  assert.equal(state.flags[0][1], 'keyword_blocklist');
});

test('company_name defaults to the account company name', async () => {
  reset();
  await addKey();
  assert.equal((await post(goodJob)).status, 201);
  assert.equal(state.jobs[0][3], 'Example Co');
});
