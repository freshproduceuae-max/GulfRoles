import { regionByDb, regionFromParam } from './regions';
import { allowsGoogleJobs } from './sources/policy';

export interface JobPostingInput {
  id: string;
  title: string;
  description: string;
  companyName: string;
  location: string;
  region: string;
  datePosted: string | Date;
  validThrough?: string | Date | null;
  employmentType?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  /** Set when the source says the figure is annual or monthly. */
  salaryUnit?: 'YEAR' | 'MONTH' | 'HOUR' | 'DAY' | 'WEEK' | null;
  /** Job text, used only to read the salary period (for example "per month" or "/hr"). */
  salaryText?: string | null;
  directApply: boolean;
  url: string;
  source?: string | null;
  googleJobsAllowed?: boolean | null;
}

const EMPLOYMENT: Record<string, string> = {
  'full-time': 'FULL_TIME',
  'part-time': 'PART_TIME',
  contract: 'CONTRACTOR',
  internship: 'INTERN',
};

const COUNTRY_NAMES: Array<[RegExp, string]> = [
  [/\b(united arab emirates|uae|dubai|abu dhabi|sharjah)\b/i, 'AE'],
  [/\b(saudi arabia|saudi|ksa|riyadh|jeddah)\b/i, 'SA'],
  [/\b(india|bengaluru|bangalore|mumbai|delhi|hyderabad|chennai|pune)\b/i, 'IN'],
  [/\b(australia|sydney|melbourne|brisbane|perth)\b/i, 'AU'],
  [/\b(united states|usa|u\.s\.|us)\b/i, 'US'],
  [/\b(qatar|doha)\b/i, 'QA'],
  [/\b(kuwait)\b/i, 'KW'],
  [/\b(oman|muscat)\b/i, 'OM'],
  [/\b(bahrain|manama)\b/i, 'BH'],
  [/\b(united kingdom|uk|london)\b/i, 'GB'],
  [/\b(canada|toronto|vancouver)\b/i, 'CA'],
];

const CITY_REGIONS: Array<[RegExp, string]> = [
  [/^dubai$/i, 'Dubai'],
  [/^abu dhabi$/i, 'Abu Dhabi'],
  [/^sharjah$/i, 'Sharjah'],
  [/^ajman$/i, 'Ajman'],
  [/^riyadh$/i, 'Riyadh'],
  [/^jeddah$/i, 'Makkah'],
  [/^dammam$/i, 'Eastern Province'],
  [/^(bengaluru|bangalore)$/i, 'Karnataka'],
  [/^mumbai$/i, 'Maharashtra'],
  [/^pune$/i, 'Maharashtra'],
  [/^(new delhi|delhi)$/i, 'Delhi'],
  [/^hyderabad$/i, 'Telangana'],
  [/^chennai$/i, 'Tamil Nadu'],
  [/^kolkata$/i, 'West Bengal'],
  [/^gurugram|gurgaon$/i, 'Haryana'],
  [/^noida$/i, 'Uttar Pradesh'],
  [/^sydney$/i, 'NSW'],
  [/^melbourne$/i, 'VIC'],
  [/^brisbane$/i, 'QLD'],
  [/^perth$/i, 'WA'],
  [/^adelaide$/i, 'SA'],
  [/^new york$/i, 'NY'],
  [/^san francisco$/i, 'CA'],
  [/^los angeles$/i, 'CA'],
  [/^seattle$/i, 'WA'],
  [/^chicago$/i, 'IL'],
  [/^boston$/i, 'MA'],
  [/^doha$/i, 'Doha'],
  [/^muscat$/i, 'Muscat'],
  [/^manama$/i, 'Capital'],
  [/^kuwait city$/i, 'Al Asimah'],
];

function regionFromCity(city: string | null | undefined): string | null {
  if (!city) return null;
  const trimmed = city.trim();
  for (const [pattern, region] of CITY_REGIONS) if (pattern.test(trimmed)) return region;
  return null;
}

const DEFAULT_VALID_DAYS = 30;

function countryFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const [pattern, code] of COUNTRY_NAMES) if (pattern.test(text)) return code;
  return null;
}

function isRemote(job: JobPostingInput): boolean {
  return /^remote$/i.test(job.region.trim()) || /\b(remote|worldwide|anywhere|work from home)\b/i.test(job.location || '');
}

/** Reads the pay period from job text. Returns null when the text does not say. */
export function salaryPeriodFromText(text: string | null | undefined): 'HOUR' | 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | null {
  if (!text) return null;
  if (/(\/|per |an |a )\s*(hr|hour)\b|hourly/i.test(text)) return 'HOUR';
  if (/(\/|per |a )\s*day\b|daily rate/i.test(text)) return 'DAY';
  if (/(\/|per |a )\s*(wk|week)\b|weekly/i.test(text)) return 'WEEK';
  if (/per month|monthly|\/\s*month|a month|\/\s*mo\b|\/\s*mos\b/i.test(text)) return 'MONTH';
  if (/per annum|per year|annual|yearly|\/\s*(year|yr)\b|a year|p\.a\b/i.test(text)) return 'YEAR';
  return null;
}

function clean(value: string | null | undefined): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed || /^(remote|worldwide|anywhere|n\/?a|unknown|null)$/i.test(trimmed)) return null;
  return trimmed;
}

function isoDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}

export function buildJobPostingJsonLd(job: JobPostingInput): Record<string, unknown> | null {
  if (!allowsGoogleJobs(job.source, job.googleJobsAllowed)) return null;
  const region = regionByDb(job.region) || regionFromParam(job.region);
  const description = job.description.trim() || job.title;
  const payload: Record<string, unknown> = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description,
    datePosted: isoDate(job.datePosted),
    hiringOrganization: {
      '@type': 'Organization',
      name: job.companyName,
    },
    ...locationFields(job, region?.country || null),
    identifier: {
      '@type': 'PropertyValue',
      name: 'JobBrowser',
      value: job.id,
    },
    url: job.url,
    directApply: job.directApply,
  };

  if (job.validThrough) {
    payload.validThrough = isoDate(job.validThrough);
  } else {
    const posted = new Date(isoDate(job.datePosted));
    const fallback = new Date(posted.getTime() + DEFAULT_VALID_DAYS * 24 * 60 * 60 * 1000);
    payload.validThrough = fallback.toISOString();
  }

  const employmentType = job.employmentType ? EMPLOYMENT[job.employmentType] : undefined;
  if (employmentType) {
    payload.employmentType = employmentType;
  }

  const salaryMin = Number(job.salaryMin) || null;
  const salaryMax = Number(job.salaryMax) || null;
  if (salaryMin || salaryMax) {
    // The database does not store the pay period, so read it from the job text.
    // When the text does not say, YEAR is the schema default (sources treat unlabelled pay as annual).
    const unitText = job.salaryUnit || salaryPeriodFromText(job.salaryText || job.description) || 'YEAR';
    const value: Record<string, unknown> = {
      '@type': 'QuantitativeValue',
      unitText,
    };
    if (salaryMin) value.minValue = salaryMin;
    if (salaryMax) value.maxValue = salaryMax;
    if (!salaryMin && salaryMax) value.value = salaryMax;
    if (salaryMin && !salaryMax) value.value = salaryMin;
    payload.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: job.salaryCurrency || region?.currency || 'USD',
      value,
    };
  }

  return payload;
}


function locationFields(job: JobPostingInput, regionCountry: string | null): Record<string, unknown> {
  const localityRaw = (job.location || '').trim();
  if (isRemote(job)) {
    const fields: Record<string, unknown> = { jobLocationType: 'TELECOMMUTE' };
    // Only name the countries applicants may live in when the listing says so.
    const country = regionCountry || countryFromText(localityRaw);
    if (country) {
      fields.applicantLocationRequirements = { '@type': 'Country', name: country };
    }
    return fields;
  }

  const address: Record<string, unknown> = { '@type': 'PostalAddress' };
  const parts = localityRaw.split(',').map((part) => part.trim()).filter(Boolean);
  const locality = clean(parts[0]) || clean(localityRaw);
  if (locality) address.addressLocality = locality;
  // "City, Region" or "City, Region, Country": the middle part is the region.
  if (parts.length >= 3) {
    const regionPart = clean(parts[1]);
    if (regionPart) address.addressRegion = regionPart;
  } else if (parts.length === 2 && !countryFromText(parts[1])) {
    const regionPart = clean(parts[1]);
    if (regionPart) address.addressRegion = regionPart;
  } else if (parts.length === 2 && /^[A-Z]{2}$/.test(parts[1]) && !countryFromText(parts[1])) {
    address.addressRegion = parts[1];
  }
  const country = regionCountry || countryFromText(localityRaw);
  if (country) address.addressCountry = country;
  if (!address.addressRegion && locality) {
    const inferredRegion = regionFromCity(locality);
    if (inferredRegion) address.addressRegion = inferredRegion;
  }
  return { jobLocation: { '@type': 'Place', address } };
}

/** Safe to drop into a script tag. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
