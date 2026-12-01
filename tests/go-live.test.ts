import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { amazonSearchUrl } from '../components/monetization/DeskEssentials';
import { fetchJoobleMarkets, JOOBLE_AE_LOCATIONS, JOOBLE_IN_LOCATIONS, JOOBLE_MAX_CALLS_PER_KEY } from '../lib/ingestion/sources';
import { regionBySlug } from '../lib/regions';
import { appBaseUrl, canonicalHostRedirect, robotsPolicy } from '../lib/site';
import { mapHimalayasJob, mapJobicyJob } from '../lib/sources/adapters';
import { sourceCredit } from '../lib/sources/policy';

test('Jooble uses the AE and IN keys and stays under the daily cap', async () => {
  const previous = {
    ae: process.env.JOOBLE_API_KEY_AE,
    inn: process.env.JOOBLE_API_KEY_IN,
    us: process.env.JOOBLE_API_KEY,
  };
  process.env.JOOBLE_API_KEY_AE = 'ae-key';
  process.env.JOOBLE_API_KEY_IN = 'in-key';
  delete process.env.JOOBLE_API_KEY;
  const calls: Array<{ url: string; body: string }> = [];
  try {
    const result = await fetchJoobleMarkets('nurse', async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body || '') });
      return { ok: true, status: 200, json: async () => ({ jobs: [] }) };
    });
    assert.equal(result.configured, true);
    assert.equal(calls.length, JOOBLE_AE_LOCATIONS.length + JOOBLE_IN_LOCATIONS.length);
    assert.ok(calls.length <= JOOBLE_MAX_CALLS_PER_KEY * 2);
    assert.ok(calls.every((call) => call.url.startsWith('https://ae.jooble.org/api/') || call.url.startsWith('https://in.jooble.org/api/')));
    assert.equal(calls.filter((call) => call.url.startsWith('https://ae.jooble.org/api/')).length, 3);
    const locations = calls.map((call) => JSON.parse(call.body).location as string);
    assert.deepEqual(locations.slice(0, 3), [...JOOBLE_AE_LOCATIONS]);
    assert.deepEqual(locations.slice(3), [...JOOBLE_IN_LOCATIONS]);
    assert.ok(JOOBLE_IN_LOCATIONS.length <= JOOBLE_MAX_CALLS_PER_KEY);
  } finally {
    if (previous.ae === undefined) delete process.env.JOOBLE_API_KEY_AE;
    else process.env.JOOBLE_API_KEY_AE = previous.ae;
    if (previous.inn === undefined) delete process.env.JOOBLE_API_KEY_IN;
    else process.env.JOOBLE_API_KEY_IN = previous.inn;
    if (previous.us === undefined) delete process.env.JOOBLE_API_KEY;
    else process.env.JOOBLE_API_KEY = previous.us;
  }
});

test('Himalayas and Jobicy keep a source credit, and Remotive and Remote OK already have one', () => {
  const himalayas = mapHimalayasJob({
    title: 'Backend engineer',
    companyName: 'Example',
    applicationLink: 'https://himalayas.app/companies/example/jobs/backend',
    description: '<p>Remote</p>',
    locationRestrictions: ['India'],
    pubDate: 1_700_000_000,
  });
  assert.equal(himalayas?.source, 'himalayas');
  assert.equal(himalayas?.region, 'India');
  assert.equal(sourceCredit('himalayas')?.href, 'https://himalayas.app');

  const jobicy = mapJobicyJob({
    id: 1,
    jobTitle: 'Support',
    companyName: 'Example',
    url: 'https://jobicy.com/jobs/1-support',
    jobDescription: 'Anywhere',
    jobGeo: 'Anywhere',
    jobType: ['Full-Time'],
  });
  assert.equal(jobicy?.source, 'jobicy');
  assert.equal(jobicy?.region, 'Remote');
  assert.equal(sourceCredit('jobicy')?.href, 'https://jobicy.com');
  assert.equal(sourceCredit('remotive')?.href, 'https://remotive.com');
  assert.equal(sourceCredit('remoteok')?.href, 'https://remoteok.com');
  assert.ok(regionBySlug('ae'));
});

test('Amazon desk links omit the tag until NEXT_PUBLIC_AMAZON_TAG is set', () => {
  const plain = new URL(amazonSearchUrl('laptop stand'));
  assert.equal(plain.searchParams.get('k'), 'laptop stand');
  assert.equal(plain.searchParams.get('tag'), null);
  const tagged = new URL(amazonSearchUrl('webcam', 'jobbrowser-21'));
  assert.equal(tagged.searchParams.get('tag'), 'jobbrowser-21');
  assert.equal(tagged.hostname, 'www.amazon.in');
});

test('jobbrowser.app is canonical and the workers.dev host redirects', () => {
  const previousPublic = process.env.NEXT_PUBLIC_APP_BASE_URL;
  const previousAuth = process.env.NEXTAUTH_URL;
  process.env.NEXT_PUBLIC_APP_BASE_URL = 'https://jobbrowser.jobbrowser.workers.dev';
  delete process.env.NEXTAUTH_URL;
  assert.equal(appBaseUrl(), 'https://jobbrowser.app');
  process.env.NEXT_PUBLIC_APP_BASE_URL = 'http://127.0.0.1:3000';
  assert.equal(appBaseUrl(), 'http://127.0.0.1:3000');
  if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_APP_BASE_URL;
  else process.env.NEXT_PUBLIC_APP_BASE_URL = previousPublic;
  if (previousAuth === undefined) delete process.env.NEXTAUTH_URL;
  else process.env.NEXTAUTH_URL = previousAuth;

  assert.equal(
    canonicalHostRedirect('www.jobbrowser.app', '/search', '?q=nurse'),
    'https://jobbrowser.app/search?q=nurse'
  );
  assert.equal(
    canonicalHostRedirect('jobbrowser.jobbrowser.workers.dev', '/', ''),
    'https://jobbrowser.app/'
  );
  assert.equal(canonicalHostRedirect('jobbrowser.app', '/', ''), null);
});

test('SITE_PUBLIC=true is the only value that opens robots.txt', () => {
  const closed = robotsPolicy('https://jobbrowser.app', false);
  assert.deepEqual(closed.disallow, ['/']);
  assert.equal(closed.sitemap, 'https://jobbrowser.app/sitemap.xml');
  const open = robotsPolicy('https://jobbrowser.app', true);
  assert.equal(open.allow, '/');
  assert.equal(open.disallow.includes('/'), false);
  assert.equal(open.sitemap, 'https://jobbrowser.app/sitemap.xml');

  const config = fs.readFileSync('next.config.js', 'utf8');
  assert.match(config, /source: '\/jobs'/);
  assert.match(config, /destination: '\/search'/);
  assert.match(config, /permanent: true/);
  assert.equal(fs.existsSync('public/llms.txt'), true);
  assert.match(fs.readFileSync('public/llms.txt', 'utf8'), /jobbrowser\.app/);
  assert.doesNotMatch(fs.readFileSync('wrangler.jsonc', 'utf8'), /NEXTAUTH_URL/);
});

test('the root layout keeps the Google Search Console token', () => {
  const layout = fs.readFileSync('app/layout.tsx', 'utf8');
  assert.match(layout, /verification:\s*\{\s*google: 'xvcBa3Rcg01cwR6motO1Nc0yREQ44lVHulkvABZgtTA'/);
  assert.match(layout, /index: true/);
  assert.match(layout, /follow: true/);
});

test('a job page keeps one apply line and hides unknown salary', () => {
  const detail = fs.readFileSync('components/job/JobDetailView.tsx', 'utf8');
  const card = fs.readFileSync('components/job/JobCard.tsx', 'utf8');
  const page = fs.readFileSync('app/(seeker)/jobs/[id]/page.tsx', 'utf8');
  assert.match(detail, /Via\{' '\}/);
  assert.match(detail, /sourceCredit/);
  assert.doesNotMatch(detail, /Apply on the employer/);
  assert.doesNotMatch(detail, /Salary not specified/);
  assert.doesNotMatch(detail, /does not sell resumes/);
  assert.doesNotMatch(detail, /Jobs from/);
  assert.doesNotMatch(card, /Salary not specified/);
  assert.doesNotMatch(card, /Jobs from/);
  assert.match(page, /buildJobPostingJsonLd/);
});
