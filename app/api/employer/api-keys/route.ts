import { NextRequest, NextResponse } from 'next/server';
import { getEmployerSession } from '@/lib/access';
import { query } from '@/lib/db';
import { canRecruit, companyRole } from '@/lib/employer/roles';
import { API_LIMITS, generateApiKey, hashApiKey } from '@/lib/employer/api-posting';
import { serverErrorResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function requireVerifiedRecruiter(request: NextRequest) {
  const session = await getEmployerSession(request);
  if (!session) return { error: NextResponse.json({ error: 'Sign in with the email link first.' }, { status: 401 }) };
  if (!session.verified) {
    return { error: NextResponse.json({ error: 'Verify your company email before using API keys.' }, { status: 403 }) };
  }
  const role = await companyRole(session.companyId, session.email);
  if (!canRecruit(role)) {
    return { error: NextResponse.json({ error: 'Your role cannot manage API keys.' }, { status: 403 }) };
  }
  return { session };
}

/** GET /api/employer/api-keys: list this account's keys (never the key itself). */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const auth = await requireVerifiedRecruiter(request);
    if (auth.error) return auth.error;
    const result = await query(
      `SELECT id, name, key_prefix, created_at, last_used_at, revoked_at, blocked_at
       FROM employer_api_keys WHERE company_id = $1 ORDER BY created_at DESC`,
      [auth.session.companyId]
    );
    return NextResponse.json({ keys: result.rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverErrorResponse(error, 'Failed to load API keys');
  }
}

/** POST /api/employer/api-keys: create a key. The full key is returned once and stored only as a hash. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const auth = await requireVerifiedRecruiter(request);
    if (auth.error) return auth.error;
    let name = 'API key';
    try {
      const body = await request.json();
      if (typeof body?.name === 'string' && body.name.trim()) name = body.name.trim().slice(0, 80);
    } catch {
      // no body is fine
    }
    const active = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM employer_api_keys WHERE company_id = $1 AND revoked_at IS NULL`,
      [auth.session.companyId]
    );
    if ((active.rows[0]?.n || 0) >= API_LIMITS.maxActiveKeysPerAccount) {
      return NextResponse.json(
        { error: `You can have up to ${API_LIMITS.maxActiveKeysPerAccount} active API keys. Revoke one first.` },
        { status: 409 }
      );
    }
    const key = generateApiKey();
    const hash = await hashApiKey(key);
    const inserted = await query<{ id: string; created_at: string }>(
      `INSERT INTO employer_api_keys (company_id, created_by_email, name, key_prefix, key_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
      [auth.session.companyId, auth.session.email, name, key.slice(0, 15), hash]
    );
    return NextResponse.json(
      {
        id: inserted.rows[0].id,
        name,
        key,
        message: 'Copy this key now. It is shown only once.',
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return serverErrorResponse(error, 'Failed to create API key');
  }
}
