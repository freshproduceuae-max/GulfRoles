import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedCron } from '@/lib/cron-auth';
import { expireStaleJobs, runIngestion } from '@/lib/ingestion/run';
import { ingestLicensedSources } from '@/lib/sources/ingest';
import { purgeExpiredApplications } from '@/lib/applications/retention';
import { query } from '@/lib/db';
import { serverErrorResponse } from '@/lib/http';
import { BudgetError, isBudgetError, SubrequestBudget } from '@/lib/workers/budget';

export const dynamic = 'force-dynamic';

async function handle(request: NextRequest): Promise<NextResponse> {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const slotsParam = Number(request.nextUrl.searchParams.get('slots') || '1');
  const slots = Number.isFinite(slotsParam) ? Math.min(Math.max(slotsParam, 1), 3) : 1;
  const budget = new SubrequestBudget();
  const db = {
    async query<T extends Record<string, unknown>>(sql: string, params?: unknown[]) {
      if (!budget.consume()) throw new BudgetError();
      return query<T>(sql, params);
    },
  };

  let ingest: Awaited<ReturnType<typeof runIngestion>> | null = null;
  let licensed: Awaited<ReturnType<typeof ingestLicensedSources>> | null = null;
  let expired: { expired: number } | null = null;
  let resumes: { deleted: number } | null = null;
  try {
    ingest = await runIngestion({ db, slots, budget });
    licensed = await ingestLicensedSources({ db, budget });
    expired = await expireStaleJobs(db);
    resumes = await purgeExpiredApplications(new Date(), db, budget);
    return NextResponse.json({ ok: true, ingest, licensed, expired, resumes, budget: budget.snapshot() });
  } catch (error) {
    if (isBudgetError(error)) {
      return NextResponse.json({
        ok: true,
        partial: true,
        ingest,
        licensed,
        expired,
        resumes,
        budget: budget.snapshot(),
      });
    }
    return serverErrorResponse(error, 'Daily job failed');
  }
}

export const GET = handle;
export const POST = handle;
