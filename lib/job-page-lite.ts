/**
 * Lightweight renderer for public job pages, used by the Worker on a cache MISS.
 *
 * The Next.js render of /jobs/[id] costs well over the free plan's 10 ms CPU
 * limit on a cold page (React SSR plus a ~60 KB RSC payload that repeats the
 * description). This builds the same page as plain HTML: same stylesheet,
 * header, footer and markup, the same metadata and JobPosting JSON-LD, and a
 * small inline script for search, the mobile menu, Save job and alert signup.
 *
 * Anything this renderer does not handle returns null and falls through to
 * Next.js unchanged: direct (employer-posted) jobs with the on-site apply
 * form, ?full=1 requests, non-UUID ids, and database errors.
 */

import { getJobById, isPublicListing, type PublicJob } from './jobs';
import { query } from './db';
import { readEdgeCache, writeEdgeCache } from './edge-cache';
import { appBaseUrl, canonicalHostRedirect, isSitePublic } from './site';
import { stripHtml } from './ingestion/normalize';
import { regionByDb } from './regions';
import { buildJobPostingJsonLd, serializeJsonLd } from './jsonld';
import { policyFor, sourceCredit } from './sources/policy';
import { amazonSearchUrl, amazonTag, AMAZON_DISCLOSURE } from '@/components/monetization/DeskEssentials';
import { SHELL_HEADER, SHELL_FOOTER } from './job-page-shell';
import { JOB_PAGE_CSS } from './job-page-css';

interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

const JOB_PATH = /^\/jobs\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/?$/i;

const AMAZON_ITEMS = [
  { name: 'Laptop bag', query: 'laptop bag' },
  { name: 'Noise-cancelling headphones', query: 'noise cancelling headphones' },
  { name: 'Interview and resume books', query: 'interview resume books' },
  { name: 'Webcam', query: 'webcam' },
  { name: 'Ergonomic desk items', query: 'ergonomic desk accessories' },
  { name: 'Power bank', query: 'power bank' },
];

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

async function loadJob(id: string, ctx: Ctx): Promise<PublicJob | null> {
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
  if (job) {
    const write = writeEdgeCache(key, JSON.stringify(job), 3600);
    try {
      ctx.waitUntil(write);
    } catch {
      await write;
    }
  }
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

const SCRIPT = `<script>(function(){
function search(f){f.addEventListener('submit',function(e){e.preventDefault();var i=f.querySelectorAll('input');var p=new URLSearchParams();var t=(i[0]&&i[0].value||'').trim();var l=(i[1]&&i[1].value||'').trim();if(t)p.set('q',t);if(l)p.set('location',l);location.href='/search?'+p.toString();});}
['jb-search','jb-search-m'].forEach(function(id){var f=document.getElementById(id);if(f)search(f);});
var mb=document.getElementById('jb-menu-btn'),mm=document.getElementById('jb-menu');
if(mb&&mm){mb.addEventListener('click',function(){var open=mm.hasAttribute('hidden');if(open){mm.removeAttribute('hidden');}else{mm.setAttribute('hidden','');}mb.setAttribute('aria-expanded',open?'true':'false');});}
var sb=document.getElementById('jb-save');
if(sb){var id=sb.getAttribute('data-job');function ids(){try{var r=JSON.parse(localStorage.getItem('savedJobs')||'[]');return Array.isArray(r)?r:[];}catch(e){return [];}}
function paint(){sb.textContent=ids().indexOf(id)>-1?'Saved':'Save job';}
paint();
sb.addEventListener('click',function(){var list=ids();var saved=list.indexOf(id)>-1;var next=saved?list.filter(function(x){return x!==id;}):list.concat([id]);try{localStorage.setItem('savedJobs',JSON.stringify(next));}catch(e){}paint();});}
var af=document.getElementById('jb-alerts');
if(af){af.addEventListener('submit',function(e){e.preventDefault();var inp=af.querySelector('input[type=email]');var btn=af.querySelector('button');var msg=document.getElementById('jb-alerts-msg');if(btn)btn.disabled=true;
fetch('/api/alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:inp?inp.value:'',frequency:'weekly',preferences:{keywords:[],locations:[]}})}).then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});}).then(function(x){if(btn)btn.disabled=false;if(!x.ok){if(msg)msg.textContent=x.d.error||'Could not save that alert.';return;}if(msg)msg.textContent='You are subscribed. One email a week, and you can unsubscribe from any message.';if(inp)inp.value='';}).catch(function(){if(btn)btn.disabled=false;if(msg)msg.textContent='Could not save that alert.';});});}
})();</script>`;

function robotsMeta(index: boolean): string {
  if (!isSitePublic()) return '<meta name="robots" content="noindex, nofollow"/>';
  return index
    ? '<meta name="robots" content="index, follow"/><meta name="googlebot" content="index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1"/>'
    : '<meta name="robots" content="noindex, follow"/>';
}

function document_(opts: {
  title: string;
  ogTitle?: string;
  description?: string;
  canonical?: string;
  index: boolean;
  body: string;
  jsonLd?: string;
}): string {
  const desc = opts.description !== undefined ? `<meta name="description" content="${escapeHtml(opts.description)}"/>` : '';
  const og =
    opts.canonical && opts.ogTitle !== undefined && opts.description !== undefined
      ? `<meta property="og:title" content="${escapeHtml(opts.ogTitle)}"/>` +
        `<meta property="og:description" content="${escapeHtml(opts.description)}"/>` +
        `<meta property="og:url" content="${escapeHtml(opts.canonical)}"/>` +
        '<meta property="og:type" content="website"/>' +
        '<meta name="twitter:card" content="summary"/>' +
        `<meta name="twitter:title" content="${escapeHtml(opts.ogTitle)}"/>` +
        `<meta name="twitter:description" content="${escapeHtml(opts.description)}"/>`
      : '';
  return (
    '<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"/>' +
    `<style>${JOB_PAGE_CSS}</style>` +
    `<title>${escapeHtml(opts.title)}</title>` +
    desc +
    '<meta name="author" content="JobBrowser"/>' +
    '<meta name="keywords" content="jobs,careers,job search,employment,UAE jobs,Saudi jobs"/>' +
    robotsMeta(opts.index) +
    (opts.canonical ? `<link rel="canonical" href="${escapeHtml(opts.canonical)}"/>` : '') +
    '<meta name="google-site-verification" content="xvcBa3Rcg01cwR6motO1Nc0yREQ44lVHulkvABZgtTA"/>' +
    og +
    '</head>' +
    SHELL_HEADER +
    '<main class="flex-1">' +
    (opts.jsonLd ? `<script type="application/ld+json">${opts.jsonLd}</script>` : '') +
    opts.body +
    '</main>' +
    SHELL_FOOTER.replace(
      '</form></div></div></div></footer>',
      '</form><p id="jb-alerts-msg" class="text-sm text-gray-300" aria-live="polite"></p></div></div></div></footer>'
    ) +
    SCRIPT +
    '</body></html>'
  );
}

function closedBody(similar: Array<{ id: string; title: string; company_name: string; location: string }>): string {
  const list =
    similar.length === 0
      ? '<a class="text-primary-600 underline" href="/search">Search open jobs</a>'
      : '<ul class="space-y-3">' +
        similar
          .map(
            (job) =>
              `<li><a class="block rounded-lg border border-gray-200 p-4 hover:bg-gray-50 dark:hover:bg-gray-700" href="/jobs/${escapeHtml(job.id)}"><span class="font-semibold text-gray-900 dark:text-white">${escapeHtml(job.title)}</span><span class="block text-sm text-gray-600 dark:text-gray-400">${escapeHtml(job.company_name)} · ${escapeHtml(job.location)}</span></a></li>`
          )
          .join('') +
        '</ul>';
  return `<article class="px-4 sm:px-6 lg:px-8 py-16"><div class="max-w-3xl mx-auto"><h1 class="text-3xl font-bold text-gray-900 dark:text-white mb-3">This job has closed</h1><p class="text-gray-600 dark:text-gray-400 mb-8">The listing is no longer open. These are other jobs still on JobBrowser.</p>${list}</div></article>`;
}

function formatSalary(job: PublicJob, currency: string): string | null {
  if (!job.salary_min && !job.salary_max) return null;
  const min = job.salary_min ? job.salary_min.toLocaleString('en-US') : '';
  const max = job.salary_max ? job.salary_max.toLocaleString('en-US') : '';
  if (job.salary_min && job.salary_max) return `${currency} ${min} - ${max}`;
  if (job.salary_min) return `From ${currency} ${min}`;
  return `Up to ${currency} ${max}`;
}

function deskEssentials(): string {
  const tag = amazonTag();
  if (!tag) return '';
  return (
    '<aside class="mt-6 text-sm" aria-label="Job seeker essentials"><h2 class="font-semibold text-gray-900 dark:text-white mb-2">Job seeker essentials</h2>' +
    '<p class="text-gray-600 dark:text-gray-400 mb-3">Popular items for interviews and a work desk. These are Amazon.in searches, not job requirements.</p>' +
    '<ul class="grid grid-cols-1 sm:grid-cols-2 gap-2">' +
    AMAZON_ITEMS.map(
      (item) =>
        `<li><a href="${escapeHtml(amazonSearchUrl(item.query, tag))}" target="_blank" rel="nofollow sponsored noopener" class="text-primary-700 dark:text-primary-300 underline">${item.name}</a></li>`
    ).join('') +
    `</ul><p class="mt-3 text-xs text-gray-500">${AMAZON_DISCLOSURE}</p></aside>`
  );
}

function jobBody(job: PublicJob, description: string): string {
  const region = regionByDb(job.region);
  const currency = job.salary_currency || region?.currency || 'USD';
  const posted = new Date(job.posted_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const salary = formatSalary(job, currency);
  const location = (job.location || '').trim();
  const regionText = (job.region || '').trim();
  const regionAdds =
    regionText && regionText.toLowerCase() !== location.toLowerCase() && !location.toLowerCase().includes(regionText.toLowerCase());
  const jobType = job.job_type && job.job_type.toLowerCase() !== location.toLowerCase() ? job.job_type : null;
  const facts = [location, regionAdds ? regionText : null, jobType, posted, salary].filter(Boolean).join(' · ');
  const partner = job.source !== 'direct';
  const credit = sourceCredit(job.source);
  const via = credit || (partner ? { label: policyFor(job.source).label, href: '' } : null);

  const apply = partner
    ? `<a href="/api/out/${encodeURIComponent(job.id)}" target="_blank" rel="nofollow sponsored noopener" class="inline-flex items-center justify-center rounded-lg bg-primary-500 px-6 py-3 font-medium text-white hover:bg-primary-600">Apply</a>`
    : '';
  const viaHtml = via
    ? `<p class="text-sm text-gray-500">Via ${via.href ? `<a href="${escapeHtml(via.href)}" target="_blank" rel="noopener noreferrer" class="underline">${escapeHtml(via.label)}</a>` : escapeHtml(via.label)}</p>`
    : '';

  const culture = job.culture_notes
    ? `<div class="mb-8"><h2 class="text-2xl font-bold text-gray-900 dark:text-white mb-4">Company culture</h2><p class="text-gray-700 dark:text-gray-300 leading-relaxed">${escapeHtml(job.culture_notes)}</p></div>`
    : '';
  const benefits =
    job.benefits && Object.keys(job.benefits).length > 0
      ? '<div class="mb-8"><h2 class="text-2xl font-bold text-gray-900 dark:text-white mb-4">Benefits</h2><ul class="space-y-2">' +
        Object.entries(job.benefits)
          .map(
            ([key, value]) =>
              `<li class="text-gray-700 dark:text-gray-300"><span class="font-medium capitalize">${escapeHtml(key.replace(/_/g, ' '))}</span>${typeof value === 'string' ? `: ${escapeHtml(value)}` : ''}</li>`
          )
          .join('') +
        '</ul></div>'
      : '';

  return (
    '<div class="min-h-screen bg-white dark:bg-gray-950"><article class="px-4 sm:px-6 lg:px-8 py-8 sm:py-12"><div class="max-w-3xl mx-auto"><header class="mb-8">' +
    `<h1 class="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-2">${escapeHtml(job.title)}</h1>` +
    `<p class="text-lg text-gray-600 dark:text-gray-400 mb-3">${escapeHtml(job.company_name)}` +
    (job.employer_verified ? '<span class="text-sm text-green-700"> · Verified</span>' : '') +
    (job.is_featured ? '<span class="text-sm text-amber-700"> · Featured</span>' : '') +
    '</p>' +
    `<p class="text-gray-600 dark:text-gray-400 mb-4">${escapeHtml(facts)}</p>` +
    '<div class="flex flex-wrap items-center gap-3">' +
    apply +
    `<button type="button" id="jb-save" data-job="${escapeHtml(job.id)}" class="inline-flex items-center justify-center rounded-lg border border-gray-300 px-6 py-3 font-medium text-gray-900">Save job</button>` +
    viaHtml +
    '</div></header>' +
    `<div class="mt-8 mb-8"><h2 class="sr-only">Job description</h2><div class="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">${escapeHtml(description)}</div></div>` +
    deskEssentials() +
    culture +
    benefits +
    '</div></article></div>'
  );
}

function html(body: string, status = 200): Response {
  const headers = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'x-jb-render': 'lite',
  });
  if (!isSitePublic()) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(body, { status, headers });
}

/**
 * Returns a lightweight job page response, or null to let Next.js render.
 * Only called for requests the page cache considers cacheable (anonymous GET).
 */
export async function renderLiteJobPage(request: Request, ctx: Ctx): Promise<Response | null> {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  const match = JOB_PATH.exec(url.pathname);
  if (!match || url.searchParams.has('full')) return null;

  const canonical = canonicalHostRedirect(request.headers.get('host'), url.pathname, url.search);
  if (canonical) return Response.redirect(canonical, 308);

  const id = match[1];
  let job: PublicJob | null;
  try {
    job = await loadJob(id, ctx);
  } catch (error) {
    console.error('Lite job page database error', error instanceof Error ? error.message : error);
    return null;
  }

  if (!job || !isPublicListing(job)) {
    let similar: Awaited<ReturnType<typeof similarJobs>> = [];
    if (job?.region) similar = await similarJobs(job.region, job.id).catch(() => []);
    return html(
      document_({
        title: 'This job has closed | JobBrowser',
        index: false,
        body: closedBody(similar),
      })
    );
  }

  // Employer-posted jobs use the on-site application form; keep the Next.js page for them.
  if (job.source === 'direct') return null;

  const description = stripHtml(job.description || '');
  const pageUrl = `${appBaseUrl()}/jobs/${job.id}`;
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
    directApply: false,
    url: pageUrl,
  });

  const rawDescription = job.description || '';
  return html(
    document_({
      title: `${job.title} at ${job.company_name} | JobBrowser`,
      ogTitle: job.title,
      description: rawDescription.slice(0, 160),
      canonical: pageUrl,
      index: true,
      body: jobBody(job, description),
      jsonLd: jsonLd ? serializeJsonLd(jsonLd) : undefined,
    })
  );
}

export function isLiteJobPath(pathname: string): boolean {
  return JOB_PATH.test(pathname);
}
