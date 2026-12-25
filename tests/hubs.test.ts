import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHubIndex, normalizeUrl, normalizeCompany, cityForLocation, rowsForRole, roleBySlug, type SiteJobLite } from '../lib/hubs';

const site = (over: Partial<SiteJobLite>): SiteJobLite => ({
  id: over.id || Math.random().toString(16).slice(2),
  title: 'Accountant',
  company_name: 'Acme',
  location: 'Dubai',
  source: 'jooble',
  source_url: 'https://ae.jooble.org/jdp/' + Math.random(),
  apply_url: null,
  posted_at: '2026-12-20T00:00:00Z',
  ...over,
});

test('normalizes urls', () => {
  assert.equal(normalizeUrl('https://WWW.Example.com/jobs/1/?utm_source=x&ref=y'), 'example.com/jobs/1');
  assert.equal(normalizeUrl('https://example.com/jobs/1?gh_jid=5&utm_campaign=a'), 'example.com/jobs/1?gh_jid=5');
});

test('normalizes companies and cities', () => {
  assert.equal(normalizeCompany('Gulf Trading L.L.C.'), 'gulf trading');
  assert.equal(normalizeCompany('Alpha FZ-LLC'), 'alpha');
  assert.equal(cityForLocation('DXB')?.slug, 'dubai');
  assert.equal(cityForLocation('AUH')?.slug, 'abu-dhabi');
  assert.equal(cityForLocation('Bengaluru, Karnataka')?.slug, 'bangalore');
});

test('drops bot copies of partner jobs by title + company + city, keeps partner version', () => {
  const jobs = [site({ id: 'a', title: 'Senior Accountant', company_name: 'Gulf Trading LLC', location: 'DXB' })];
  const bot = [
    { title: 'Accountant', company: 'Gulf Trading', city: 'dubai', url: 'https://employer.example/careers/123', seen: '2026-12-10' },
    { title: 'Payroll Officer', company: 'Other Co', city: 'dubai', url: 'https://employer.example/careers/999', seen: '2026-12-10' },
  ];
  const index = buildHubIndex(jobs, bot, Date.parse('2026-12-25T00:00:00Z'));
  const rows = index.byCity.get('dubai') || [];
  assert.equal(index.botStats.duplicateOfSite, 1);
  assert.equal(rows.length, 2);
  assert.ok(rows.some((row) => row.key === 'site:a'));
  assert.ok(!rows.some((row) => row.href.includes('/123')));
});

test('drops bot jobs older than 60 days and site duplicates on a hub', () => {
  const jobs = [
    site({ id: 'a', title: 'Nurse', company_name: 'Clinic', source_url: 'https://x.example/1' }),
    site({ id: 'b', title: 'Senior Nurse', company_name: 'Clinic LLC', source_url: 'https://x.example/2' }),
  ];
  const bot = [{ title: 'Driver', company: 'Fleet', city: 'dubai', url: 'https://e.example/d', seen: '2026-09-01' }];
  const index = buildHubIndex(jobs, bot, Date.parse('2026-12-25T00:00:00Z'));
  assert.equal((index.byCity.get('dubai') || []).length, 1);
  assert.equal(index.botStats.considered, 0);
});

test('role matching', () => {
  const index = buildHubIndex([site({ title: 'Staff Accountant' }), site({ title: 'Driver' })], []);
  const rows = rowsForRole(index.byCity.get('dubai') || [], roleBySlug('accountant')!);
  assert.equal(rows.length, 1);
});
