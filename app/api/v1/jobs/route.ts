import { NextRequest, NextResponse } from 'next/server';
import { handleApiJobPost } from '@/lib/employer/api-posting';
import { serverErrorResponse } from '@/lib/http';
import { appBaseUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** POST /api/v1/jobs: post a job with an employer API key. See /api/v1/openapi.json. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const result = await handleApiJobPost(request, appBaseUrl());
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store', ...(result.headers || {}) },
    });
  } catch (error) {
    return serverErrorResponse(error, 'Failed to create job');
  }
}
