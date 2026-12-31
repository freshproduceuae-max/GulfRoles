import { NextResponse } from 'next/server';
import { health } from '@/lib/db';

export async function GET() {
  try {
    const result = await health();

    // Return appropriate HTTP status code
    const statusCode = result.status === 'ok' ? 200 : 503;

    return NextResponse.json(result, {
      status: statusCode,
      headers:
        statusCode === 200
          ? { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=300' }
          : { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    return NextResponse.json(
      {
        status: 'error',
        database: 'disconnected',
        error: errorMessage,
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

// Export route config for Vercel
export const dynamic = 'force-dynamic';
