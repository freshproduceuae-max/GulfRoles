import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { storedOutboundUrl } from '@/lib/outbound';
import { trackAffiliateClick } from '@/lib/affiliate';

export const dynamic = 'force-dynamic';

const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * GET /api/out/:id
 * One read of the stored apply link, one click row, then a 302.
 * The location is the partner URL saved at ingest, not a rebuilt search link.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await context.params;
  if (!JOB_ID.test(id)) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  const job = await queryOne<{
    id: string;
    source: string;
    source_url: string | null;
    apply_url: string | null;
  }>(
    `SELECT id, source, source_url, apply_url
     FROM jobs
     WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!job || job.source === 'direct') {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  const target = storedOutboundUrl(job.apply_url, job.source_url);
  if (!target) {
    return NextResponse.json({ error: 'This listing does not have an apply link' }, { status: 404 });
  }

  const forwardedFor = request.headers.get('x-forwarded-for');
  await trackAffiliateClick(
    job.id,
    job.source,
    undefined,
    request.headers.get('user-agent') || undefined,
    request.headers.get('referer') || undefined,
    forwardedFor ? forwardedFor.split(',')[0].trim() : undefined
  );

  return NextResponse.redirect(target, 302);
}
