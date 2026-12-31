import { NextRequest, NextResponse } from 'next/server';
import { getJobById, isPublicListing } from '@/lib/jobs';
import { canAccessJob } from '@/lib/access';
import { serverErrorResponse } from '@/lib/http';

export async function GET(
  request: NextRequest,
  { params: paramsPromise }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const params = await paramsPromise;
    const job = await getJobById(params.id);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    if (isPublicListing(job)) {
      return NextResponse.json(
        { job },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800',
          },
        }
      );
    }

    const owner = await canAccessJob(request, job.id);
    if (!owner) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    return NextResponse.json(
      { job },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return serverErrorResponse(error, 'Failed to load job');
  }
}

export const dynamic = 'force-dynamic';
