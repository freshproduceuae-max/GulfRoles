import { transaction } from '@/lib/db';
import { flagJob, type ModerationFlag } from '@/lib/moderation';
import { toUsd } from '@/lib/ingestion/normalize';

export interface DirectJobInput {
  title: string;
  description: string;
  companyName: string;
  location: string;
  /** Database region name, already resolved with regionFromParam. */
  regionDb: string;
  jobType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  sourceUrl: string | null;
  benefits: unknown;
}

export interface DirectJobPoster {
  companyId: string;
  email: string;
  verified: boolean;
}

export interface DirectJobResult {
  jobId: string;
  status: string;
  flag: { rule: string; reason: string; confidence: number } | null;
}

/**
 * Insert a direct employer job and run the moderation rules, in one transaction.
 * Used by the web form (POST /api/jobs) and by the employer posting API, so both
 * follow the same moderation path: flagged jobs wait for admin review, others publish.
 *
 * extraFlag lets the API hold a post for review (for example from a new account).
 * When the moderation rules already flagged the job, their flag is kept.
 */
export async function createDirectJob(
  input: DirectJobInput,
  poster: DirectJobPoster,
  extraFlag?: ModerationFlag | null
): Promise<DirectJobResult> {
  return transaction(async (client) => {
    const jobResult = await client.query(
      `INSERT INTO jobs (
        title, description, company_id, company_name, location, region, job_type,
        employer_email, employer_verified, salary_min, salary_max, salary_currency,
        salary_normalized_usd, source, source_url, benefits, status, posted_at, expires_at,
        google_jobs_allowed, cpc_tracked, redistributable
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12,
        $13, 'direct', $14, $15, 'draft', NOW(), NOW() + INTERVAL '30 days',
        true, false, true
      )
      RETURNING id`,
      [
        input.title,
        input.description,
        poster.companyId,
        input.companyName,
        input.location,
        input.regionDb,
        input.jobType,
        poster.email,
        poster.verified,
        input.salaryMin,
        input.salaryMax,
        input.salaryCurrency,
        toUsd(input.salaryMin, input.salaryMax, input.salaryCurrency, null),
        input.sourceUrl || null,
        input.benefits ? JSON.stringify(input.benefits) : null,
      ]
    );

    const jobId = jobResult.rows[0].id as string;

    const ruleFlag = await flagJob({
      title: input.title,
      description: input.description,
      company_name: input.companyName,
      employer_verified: poster.verified,
      employer_email: poster.email,
      source_url: input.sourceUrl || undefined,
    });
    const flag = ruleFlag ?? extraFlag ?? null;

    let finalStatus = 'published';
    let flagData = null;

    if (flag) {
      finalStatus = 'flagged';
      flagData = { rule: flag.rule, reason: flag.reason, confidence: flag.confidence };
      await client.query(
        `INSERT INTO moderation_flags (job_id, rule_triggered, confidence, status)
         VALUES ($1, $2, $3, $4)`,
        [jobId, flag.rule, flag.confidence, 'flagged']
      );
    }

    await client.query(`UPDATE jobs SET status = $1, updated_at = NOW() WHERE id = $2`, [finalStatus, jobId]);

    return { jobId, status: finalStatus, flag: flagData };
  });
}
