/**
 * City and city + role hub pages (/jobs/dubai, /jobs/dubai/accountant).
 *
 * Hub pages list jobs as link-only rows that send the visitor straight to the
 * original posting. They carry no JobPosting structured data. Link-only jobs
 * from the owner's job bots (data/bot-link-jobs.json) never get their own page.
 */

import botLinkJobs from '@/data/bot-link-jobs.json';

export const MIN_HUB_JOBS = 5;
export const MAX_HUB_ROWS = 150;
const BOT_JOB_MAX_AGE_DAYS = 60;

export interface HubCity {
  slug: string;
  name: string;
  /** Place phrase used in titles and intros. */
  place: string;
  regionSlug: string | null;
  regionName: string | null;
  match: RegExp;
  /** Lowercase substrings; a location containing one belongs to this city (SQL prefilter and JS check). */
  terms: string[];
}

export const HUB_CITIES: HubCity[] = [
  { slug: 'dubai', name: 'Dubai', place: 'Dubai, UAE', regionSlug: 'ae', regionName: 'United Arab Emirates', match: /\b(dubai|dxb)\b/, terms: ['dubai', 'dxb'] },
  { slug: 'abu-dhabi', name: 'Abu Dhabi', place: 'Abu Dhabi, UAE', regionSlug: 'ae', regionName: 'United Arab Emirates', match: /\b(abu dhabi|auh)\b/, terms: ['abu dhabi', 'auh'] },
  { slug: 'sharjah', name: 'Sharjah', place: 'Sharjah, UAE', regionSlug: 'ae', regionName: 'United Arab Emirates', match: /\bsharjah\b/, terms: ['sharjah'] },
  { slug: 'riyadh', name: 'Riyadh', place: 'Riyadh, Saudi Arabia', regionSlug: 'sa', regionName: 'Saudi Arabia', match: /\briyadh\b/, terms: ['riyadh'] },
  { slug: 'bangalore', name: 'Bangalore', place: 'Bangalore (Bengaluru), India', regionSlug: 'in', regionName: 'India', match: /\b(bangalore|bengaluru)\b/, terms: ['bangalore', 'bengaluru'] },
  { slug: 'mumbai', name: 'Mumbai', place: 'Mumbai, India', regionSlug: 'in', regionName: 'India', match: /\bmumbai\b/, terms: ['mumbai'] },
  { slug: 'pune', name: 'Pune', place: 'Pune, India', regionSlug: 'in', regionName: 'India', match: /\bpune\b/, terms: ['pune'] },
  { slug: 'hyderabad', name: 'Hyderabad', place: 'Hyderabad, India', regionSlug: 'in', regionName: 'India', match: /\b(hyderabad|secunderabad)\b/, terms: ['hyderabad', 'secunderabad'] },
  { slug: 'chennai', name: 'Chennai', place: 'Chennai, India', regionSlug: 'in', regionName: 'India', match: /\bchennai\b/, terms: ['chennai'] },
  { slug: 'delhi', name: 'Delhi', place: 'Delhi, India', regionSlug: 'in', regionName: 'India', match: /\bdelhi\b/, terms: ['delhi'] },
  { slug: 'gurgaon', name: 'Gurgaon', place: 'Gurgaon (Gurugram), India', regionSlug: 'in', regionName: 'India', match: /\b(gurgaon|gurugram)\b/, terms: ['gurgaon', 'gurugram'] },
  { slug: 'noida', name: 'Noida', place: 'Noida, India', regionSlug: 'in', regionName: 'India', match: /\bnoida\b/, terms: ['noida'] },
  { slug: 'new-york', name: 'New York', place: 'New York, NY', regionSlug: 'us', regionName: 'United States', match: /\b(new york|nyc)\b/, terms: ['new york', 'nyc'] },
  { slug: 'singapore', name: 'Singapore', place: 'Singapore', regionSlug: null, regionName: null, match: /\bsingapore\b/, terms: ['singapore'] },
  { slug: 'london', name: 'London', place: 'London, UK', regionSlug: null, regionName: null, match: /\blondon\b/, terms: ['london'] },
  { slug: 'toronto', name: 'Toronto', place: 'Toronto, Canada', regionSlug: null, regionName: null, match: /\btoronto\b/, terms: ['toronto'] },
];

export interface HubRole {
  slug: string;
  name: string;
  plural: string;
  match: RegExp;
}

export const HUB_ROLES: HubRole[] = [
  { slug: 'accountant', name: 'Accountant', plural: 'Accountant', match: /\baccount(ant|ants|ing)\b/ },
  { slug: 'business-analyst', name: 'Business Analyst', plural: 'Business analyst', match: /\bbusiness analyst|\bbusiness analysis|\bba\b/ },
  { slug: 'data-analyst', name: 'Data Analyst', plural: 'Data analyst', match: /\bdata analy|\banalytics\b|\bbusiness intelligence\b/ },
  { slug: 'software-engineer', name: 'Software Engineer', plural: 'Software engineer', match: /\bsoftware\b|\bdeveloper\b|\bfull[ -]?stack\b|\bfront[ -]?end\b|\bback[ -]?end\b/ },
  { slug: 'engineer', name: 'Engineer', plural: 'Engineer', match: /\bengineers?\b/ },
  { slug: 'civil-engineer', name: 'Civil Engineer', plural: 'Civil engineer', match: /\bcivil\b/ },
  { slug: 'mechanical-engineer', name: 'Mechanical Engineer', plural: 'Mechanical engineer', match: /\bmechanical\b|\bhvac\b/ },
  { slug: 'electrical-engineer', name: 'Electrical Engineer', plural: 'Electrical engineer', match: /\belectrical\b|\belectricians?\b/ },
  { slug: 'project-manager', name: 'Project Manager', plural: 'Project manager', match: /\bproject manager|\bproject management|\bpmo\b/ },
  { slug: 'product-manager', name: 'Product Manager', plural: 'Product manager', match: /\bproduct manager|\bproduct owner/ },
  { slug: 'sales', name: 'Sales', plural: 'Sales', match: /\bsales\b|\bbusiness development\b/ },
  { slug: 'marketing', name: 'Marketing', plural: 'Marketing', match: /\bmarketing\b|\bseo\b|\bsocial media\b/ },
  { slug: 'nurse', name: 'Nurse', plural: 'Nurse', match: /\bnurs(e|es|ing)\b/ },
  { slug: 'teacher', name: 'Teacher', plural: 'Teacher', match: /\bteachers?\b|\btutors?\b|\bteaching\b/ },
  { slug: 'driver', name: 'Driver', plural: 'Driver', match: /\bdrivers?\b|\bchauffeur/ },
  { slug: 'chef', name: 'Chef', plural: 'Chef and cook', match: /\bchefs?\b|\bcooks?\b|\bcommis\b/ },
  { slug: 'customer-service', name: 'Customer Service', plural: 'Customer service', match: /\bcustomer (service|support|care|success)\b|\bcall cent(er|re)\b/ },
  { slug: 'hr', name: 'HR', plural: 'HR and recruitment', match: /\bhr\b|\bhuman resources?\b|\brecruit(er|ment)\b|\btalent acquisition\b/ },
  { slug: 'finance', name: 'Finance', plural: 'Finance', match: /\bfinance\b|\bfinancial\b|\btreasury\b|\baudit/ },
  { slug: 'receptionist', name: 'Receptionist', plural: 'Receptionist', match: /\breceptionists?\b|\bfront desk\b/ },
  { slug: 'admin', name: 'Admin', plural: 'Admin and office', match: /\badmins?\b|\badministrat(ive|or|ion)\b|\boffice assistant\b|\bsecretary\b/ },
  { slug: 'warehouse', name: 'Warehouse', plural: 'Warehouse and logistics', match: /\bwarehouse\b|\blogistics\b|\bforklift\b|\bstorekeeper\b/ },
  { slug: 'technician', name: 'Technician', plural: 'Technician', match: /\btechnicians?\b/ },
  { slug: 'designer', name: 'Designer', plural: 'Designer', match: /\bdesigners?\b|\bui\/ux\b|\bux\b/ },
  { slug: 'security', name: 'Security', plural: 'Security', match: /\bsecurity (guard|officer|supervisor)s?\b/ },
  { slug: 'pharmacist', name: 'Pharmacist', plural: 'Pharmacist', match: /\bpharmac(ist|ists|y)\b/ },
  { slug: 'manager', name: 'Manager', plural: 'Manager', match: /\bmanagers?\b/ },
];

export function cityBySlug(slug: string): HubCity | null {
  return HUB_CITIES.find((city) => city.slug === slug) || null;
}

export function roleBySlug(slug: string): HubRole | null {
  return HUB_ROLES.find((role) => role.slug === slug) || null;
}

export function cityForLocation(location: string | null | undefined): HubCity | null {
  const text = (location || '').toLowerCase();
  return HUB_CITIES.find((city) => city.terms.some((term) => text.includes(term))) || null;
}

export interface HubRow {
  key: string;
  title: string;
  company: string;
  location: string;
  href: string;
  external: boolean;
  sponsored: boolean;
  source: string;
  postedAt: string | null;
  bot: boolean;
  /** Credit for link jobs from boards that allow reuse through a public feed. */
  via: string | null;
}

export interface SiteJobLite {
  id: string;
  title: string;
  company_name: string;
  location: string;
  source: string;
  source_url: string | null;
  apply_url: string | null;
  posted_at: string | Date | null;
}

interface BotLinkJob {
  title: string;
  company: string;
  city: string;
  url: string;
  seen: string;
  via?: string;
}

const TRACKING_PARAM = /^(utm_.*|ref|referrer|refid|trackingid|trk|src|gh_src|lever-source.*|fbclid|gclid|mc_.*)$/i;

/** Lowercase host without www, no tracking params, no trailing slash. */
export function normalizeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const params = [...url.searchParams.entries()]
      .filter(([key]) => !TRACKING_PARAM.test(key))
      .sort(([a], [b]) => a.localeCompare(b));
    const query = params.map(([k, v]) => k + '=' + v).join('&');
    return host + url.pathname.replace(/\/+$/, '') + (query ? '?' + query : '');
  } catch {
    return null;
  }
}

const COMPANY_SUFFIXES = new Set([
  'llc', 'fze', 'fzco', 'fz', 'ltd', 'limited', 'inc', 'incorporated', 'pvt', 'private',
  'group', 'co', 'corp', 'corporation', 'plc', 'llp', 'pte', 'gmbh', 'company',
]);

function plainWords(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function normalizeCompany(value: string | null | undefined): string {
  const joined = plainWords(value || '').join(' ').replace(/\bl l c\b/g, 'llc');
  return joined
    .split(' ')
    .filter((word) => word && !COMPANY_SUFFIXES.has(word))
    .join(' ');
}

const LEVEL_WORDS = new Set(['senior', 'sr', 'jr', 'junior']);

export function titleWords(value: string | null | undefined): Set<string> {
  return new Set(plainWords(value || '').filter((word) => !LEVEL_WORDS.has(word)));
}

/** Share of words in common, relative to the longer title. */
export function titleSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const word of a) if (b.has(word)) common += 1;
  return common / Math.max(a.size, b.size);
}

function companiesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return titleSimilarity(new Set(a.split(' ')), new Set(b.split(' '))) >= 0.9;
}

const AFFILIATE_SOURCES = new Set(['jooble', 'adzuna', 'careerjet']);
const BLOCKED_HOST = /(^|\.)(linkedin|indeed|glassdoor|gulftalent)\./;

function externalHref(applyUrl: string | null, sourceUrl: string | null): string | null {
  const raw = (applyUrl || sourceUrl || '').trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    if (BLOCKED_HOST.test(new URL(raw).hostname.toLowerCase() + '.')) return null;
  } catch {
    return null;
  }
  return raw;
}

function isoDate(value: string | Date | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

interface Keyed {
  row: HubRow;
  city: string;
  urlKey: string | null;
  title: Set<string>;
  company: string;
}

function siteKeyed(job: SiteJobLite): Keyed | null {
  const city = cityForLocation(job.location);
  if (!city) return null;
  const external = job.source !== 'direct' ? externalHref(job.apply_url, job.source_url) : null;
  return {
    city: city.slug,
    urlKey: normalizeUrl(external),
    title: titleWords(job.title),
    company: normalizeCompany(job.company_name),
    row: {
      key: 'site:' + job.id,
      title: job.title,
      company: job.company_name,
      location: job.location,
      href: external || '/jobs/' + job.id,
      external: Boolean(external),
      sponsored: Boolean(external) && AFFILIATE_SOURCES.has((job.source || '').toLowerCase()),
      source: job.source,
      postedAt: isoDate(job.posted_at),
      bot: false,
      via: null,
    },
  };
}

function botKeyed(job: BotLinkJob, now: number): Keyed | null {
  const city = cityBySlug(job.city);
  if (!city) return null;
  const seen = new Date(job.seen + 'T00:00:00Z').getTime();
  if (Number.isNaN(seen) || now - seen > BOT_JOB_MAX_AGE_DAYS * 86400000) return null;
  if (!/^https:\/\//i.test(job.url)) return null;
  return {
    city: city.slug,
    urlKey: normalizeUrl(job.url),
    title: titleWords(job.title),
    company: normalizeCompany(job.company),
    row: {
      key: 'bot:' + job.url,
      title: job.title,
      company: job.company,
      location: city.name,
      href: job.url,
      external: true,
      sponsored: false,
      source: 'bot',
      postedAt: new Date(seen).toISOString(),
      bot: true,
      via: job.via || null,
    },
  };
}

function sameJob(a: Keyed, b: Keyed): boolean {
  if (a.urlKey && b.urlKey && a.urlKey === b.urlKey) return true;
  return a.city === b.city && companiesMatch(a.company, b.company) && titleSimilarity(a.title, b.title) >= 0.9;
}

export interface HubIndex {
  /** city slug -> deduplicated rows, newest first */
  byCity: Map<string, HubRow[]>;
  botStats: { considered: number; kept: number; duplicateOfSite: number; duplicateOfBot: number };
}

/**
 * Merge site jobs and bot link jobs. Site jobs (employer posts and partner feeds)
 * always win: a bot copy that matches one by URL or by title + company + city is dropped.
 */
export function buildHubIndex(siteJobs: SiteJobLite[], botJobs: BotLinkJob[] = botLinkJobs as BotLinkJob[], now = Date.now()): HubIndex {
  const site: Keyed[] = [];
  const siteUrls = new Set<string>();
  const siteByCity = new Map<string, Keyed[]>();
  for (const job of siteJobs) {
    const keyed = siteKeyed(job);
    if (!keyed) continue;
    site.push(keyed);
    if (keyed.urlKey) siteUrls.add(keyed.urlKey);
    const list = siteByCity.get(keyed.city) || [];
    list.push(keyed);
    siteByCity.set(keyed.city, list);
  }

  const botStats = { considered: 0, kept: 0, duplicateOfSite: 0, duplicateOfBot: 0 };
  const keptBot: Keyed[] = [];
  const botByCity = new Map<string, Keyed[]>();
  const botUrls = new Set<string>();
  for (const job of botJobs) {
    const keyed = botKeyed(job, now);
    if (!keyed) continue;
    botStats.considered += 1;
    const siteMatch =
      (keyed.urlKey !== null && siteUrls.has(keyed.urlKey)) ||
      (siteByCity.get(keyed.city) || []).some((other) => sameJob(keyed, other));
    if (siteMatch) {
      botStats.duplicateOfSite += 1;
      continue;
    }
    const botMatch =
      (keyed.urlKey !== null && botUrls.has(keyed.urlKey)) ||
      (botByCity.get(keyed.city) || []).some((other) => sameJob(keyed, other));
    if (botMatch) {
      botStats.duplicateOfBot += 1;
      continue;
    }
    if (keyed.urlKey) botUrls.add(keyed.urlKey);
    keptBot.push(keyed);
    const list = botByCity.get(keyed.city) || [];
    list.push(keyed);
    botByCity.set(keyed.city, list);
  }
  botStats.kept = keptBot.length;

  // Each job once per city: drop site rows that repeat an earlier site row.
  const byCity = new Map<string, HubRow[]>();
  for (const city of HUB_CITIES) {
    const accepted: Keyed[] = [];
    const urls = new Set<string>();
    for (const keyed of [...(siteByCity.get(city.slug) || []), ...(botByCity.get(city.slug) || [])]) {
      if (keyed.urlKey && urls.has(keyed.urlKey)) continue;
      if (accepted.some((other) => sameJob(keyed, other))) continue;
      if (keyed.urlKey) urls.add(keyed.urlKey);
      accepted.push(keyed);
    }
    accepted.sort((a, b) => (b.row.postedAt || '').localeCompare(a.row.postedAt || ''));
    byCity.set(city.slug, accepted.map((keyed) => keyed.row));
  }
  return { byCity, botStats };
}

export function rowsForRole(rows: HubRow[], role: HubRole): HubRow[] {
  return rows.filter((row) => role.match.test(row.title.toLowerCase()));
}

export interface HubLink {
  path: string;
  label: string;
  count: number;
}

export function cityHubLinks(index: HubIndex): HubLink[] {
  return HUB_CITIES.map((city) => ({
    path: '/jobs/' + city.slug,
    label: 'Jobs in ' + city.name,
    count: (index.byCity.get(city.slug) || []).length,
  })).filter((link) => link.count >= MIN_HUB_JOBS);
}

export function roleHubLinks(index: HubIndex, city: HubCity): HubLink[] {
  const rows = index.byCity.get(city.slug) || [];
  return HUB_ROLES.map((role) => ({
    path: '/jobs/' + city.slug + '/' + role.slug,
    label: role.name + ' jobs in ' + city.name,
    count: rowsForRole(rows, role).length,
  })).filter((link) => link.count >= MIN_HUB_JOBS);
}

export function cityIntro(city: HubCity, count: number): string {
  return (
    'This page lists ' + count + ' current jobs in ' + city.place + '. ' +
    'Each row shows the job title, the company and the location, and opens the original posting on the employer site or job board where it was published. ' +
    'JobBrowser does not charge job seekers, and employers can post a job here free.'
  );
}

export function roleIntro(city: HubCity, role: HubRole, count: number): string {
  return (
    'There are ' + count + ' current ' + role.plural.toLowerCase() + ' jobs in ' + city.place + ' on this page. ' +
    'Pick a row to go straight to the original posting on the employer site or job board, where you can read the full description and apply. ' +
    'New listings are added as they are published, and older ones drop off when they close.'
  );
}
