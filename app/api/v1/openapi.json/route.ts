import { NextResponse } from 'next/server';
import { API_LIMITS, JOB_TYPES } from '@/lib/employer/api-posting';
import { appBaseUrl } from '@/lib/site';

export const dynamic = 'force-static';

/** GET /api/v1/openapi.json: machine-readable description of the free employer posting API. */
export async function GET(): Promise<NextResponse> {
  const base = appBaseUrl();
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'JobBrowser employer posting API',
      version: '1.0.0',
      description:
        'Post jobs free, anytime. No fees, no credit card. Create an API key in the employer dashboard after signing in with a verified account. ' +
        `Limits: ${API_LIMITS.perKeyPerHour} posts per hour and ${API_LIMITS.perKeyPerDay} per day per key and per account, ` +
        `at most ${API_LIMITS.maxActiveJobsPerAccount} active jobs per account, and no duplicate title, company and location within ${API_LIMITS.duplicateWindowDays} days. ` +
        'Posts from new accounts wait for review. HTML is removed and only http or https links are accepted.',
    },
    servers: [{ url: base }],
    paths: {
      '/api/v1/jobs': {
        post: {
          operationId: 'postJob',
          summary: 'Post a job (free)',
          security: [{ bearerApiKey: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/JobPost' },
                example: {
                  title: 'Accounts Assistant',
                  description: 'We are hiring an accounts assistant to manage invoices, reconciliations and monthly reports in Dubai.',
                  location: 'Dubai',
                  region: 'UAE',
                  job_type: 'full-time',
                  salary_min: 5000,
                  salary_max: 7000,
                  salary_currency: 'AED',
                  apply_url: 'https://example.com/careers/accounts-assistant',
                },
              },
            },
          },
          responses: {
            '201': { description: 'Saved. status is "published", or "flagged" when the job waits for review.' },
            '400': { description: 'Validation failed.' },
            '401': { description: 'Missing, invalid or revoked API key.' },
            '403': { description: 'Key or account disabled, or account not verified.' },
            '409': { description: 'Duplicate job.' },
            '413': { description: `Body larger than ${API_LIMITS.maxBodyBytes} bytes.` },
            '429': { description: 'Rate limit or active-job cap reached. See Retry-After.' },
          },
        },
      },
    },
    components: {
      securitySchemes: { bearerApiKey: { type: 'http', scheme: 'bearer' } },
      schemas: {
        JobPost: {
          type: 'object',
          required: ['title', 'description', 'location', 'region', 'job_type'],
          additionalProperties: false,
          properties: {
            title: { type: 'string', maxLength: API_LIMITS.title },
            description: {
              type: 'string',
              minLength: API_LIMITS.descriptionMin,
              maxLength: API_LIMITS.descriptionMax,
              description: 'Plain text. HTML is removed.',
            },
            company_name: { type: 'string', maxLength: API_LIMITS.companyName, description: 'Defaults to the account company name.' },
            location: { type: 'string', maxLength: API_LIMITS.location },
            region: { type: 'string', enum: ['UAE', 'Saudi', 'India', 'Australia', 'USA'] },
            job_type: { type: 'string', enum: [...JOB_TYPES] },
            salary_min: { type: 'integer', minimum: 0 },
            salary_max: { type: 'integer', minimum: 0 },
            salary_currency: { type: 'string', minLength: 3, maxLength: 3 },
            apply_url: { type: 'string', format: 'uri', maxLength: API_LIMITS.url, description: 'http or https only.' },
          },
        },
      },
    },
  };
  return NextResponse.json(spec, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
