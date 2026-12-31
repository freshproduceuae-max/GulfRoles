import assert from 'node:assert/strict';
import test from 'node:test';
import { buildJobPostingJsonLd } from '../lib/jsonld';

test('JobPosting JSON-LD names the employer and includes baseSalary when pay is known', () => {
  const payload = buildJobPostingJsonLd({
    id: 'job-1',
    title: 'Nurse',
    description: '<p>Ward</p>',
    companyName: 'City Hospital',
    location: 'Dubai',
    region: 'UAE',
    datePosted: '2026-11-01T00:00:00Z',
    validThrough: '2026-12-01T00:00:00Z',
    employmentType: 'full-time',
    salaryMin: 5000,
    salaryMax: 8000,
    salaryCurrency: 'AED',
    salaryUnit: null,
    source: 'direct',
    directApply: false,
    url: 'https://jobbrowser.app/jobs/job-1',
  });

  assert.ok(payload);
  assert.equal(payload['@type'], 'JobPosting');
  assert.equal(payload.directApply, false);
  assert.equal(payload.employmentType, 'FULL_TIME');
  assert.deepEqual(payload.baseSalary, {
    '@type': 'MonetaryAmount',
    currency: 'AED',
    value: { '@type': 'QuantitativeValue', unitText: 'YEAR', minValue: 5000, maxValue: 8000 },
  });
  const location = payload.jobLocation as { address: { addressCountry: string } };
  assert.equal(location.address.addressCountry, 'AE');
});

test('CPC partners and Remotive do not get JobPosting markup', () => {
  const base = {
    id: 'job-2',
    title: 'Nurse',
    description: 'Ward',
    companyName: 'City Hospital',
    location: 'Dubai',
    region: 'UAE',
    datePosted: '2026-11-01T00:00:00Z',
    directApply: false,
    url: 'https://jobbrowser.app/jobs/job-2',
  };
  assert.equal(buildJobPostingJsonLd({ ...base, source: 'remotive' }), null);
  assert.equal(buildJobPostingJsonLd({ ...base, source: 'careerjet' }), null);
  assert.ok(buildJobPostingJsonLd({ ...base, source: 'greenhouse' }));
});

test('Remote jobs use TELECOMMUTE and never put Remote in addressCountry', () => {
  const base = {
    id: 'job-3',
    title: 'Support Lead',
    description: 'Pay Range: $80.00-$250.00/hr',
    companyName: 'Cloudbeds',
    location: 'Remote',
    region: 'Remote',
    datePosted: '2026-12-01T00:00:00Z',
    salaryMin: 80,
    salaryMax: 250,
    salaryCurrency: 'USD',
    source: 'greenhouse',
    directApply: false,
    url: 'https://jobbrowser.app/jobs/job-3',
  };
  const payload = buildJobPostingJsonLd(base);
  assert.ok(payload);
  assert.equal(payload.jobLocationType, 'TELECOMMUTE');
  assert.equal(payload.jobLocation, undefined);
  assert.equal(payload.applicantLocationRequirements, undefined);
  assert.equal((payload.baseSalary as { value: { unitText: string } }).value.unitText, 'HOUR');
  assert.doesNotMatch(JSON.stringify(payload), /addressCountry":"Remote/);

  const monthly = buildJobPostingJsonLd({ ...base, description: 'Salary AED 9,000 per month' });
  assert.equal((monthly!.baseSalary as { value: { unitText: string } }).value.unitText, 'MONTH');

  const none = buildJobPostingJsonLd({ ...base, salaryMin: null, salaryMax: null });
  assert.equal(none!.baseSalary, undefined);
});

test('City and region are split, and unknown address parts are left out', () => {
  const payload = buildJobPostingJsonLd({
    id: 'job-4',
    title: 'Engineer',
    description: 'Build',
    companyName: 'Acme',
    location: 'Austin, TX',
    region: 'USA',
    datePosted: '2026-12-01T00:00:00Z',
    source: 'direct',
    directApply: true,
    url: 'https://jobbrowser.app/jobs/job-4',
  });
  const address = (payload!.jobLocation as { address: Record<string, string> }).address;
  assert.deepEqual(address, { '@type': 'PostalAddress', addressLocality: 'Austin', addressRegion: 'TX', addressCountry: 'US' });
});

test('Known cities infer addressRegion and missing validThrough defaults to 30 days', () => {
  const payload = buildJobPostingJsonLd({
    id: 'job-5',
    title: 'Project Manager',
    description: 'Manage projects',
    companyName: 'Gulf Co',
    location: 'Dubai',
    region: 'UAE',
    datePosted: '2026-12-01T00:00:00.000Z',
    source: 'direct',
    directApply: true,
    url: 'https://jobbrowser.app/jobs/job-5',
  });
  assert.ok(payload);
  assert.equal(payload.validThrough, '2026-12-31T00:00:00.000Z');
  const address = (payload.jobLocation as { address: Record<string, string> }).address;
  assert.deepEqual(address, {
    '@type': 'PostalAddress',
    addressLocality: 'Dubai',
    addressRegion: 'Dubai',
    addressCountry: 'AE',
  });
});
