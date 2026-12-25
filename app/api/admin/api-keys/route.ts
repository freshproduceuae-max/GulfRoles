import { NextRequest, NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/access';
import { query } from '@/lib/db';
import { serverErrorResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f-]{36}$/i;

/** GET /api/admin/api-keys: recent employer API keys with account state. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    if (!(await isAdminRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const result = await query(
      `SELECT k.id, k.name, k.key_prefix, k.created_at, k.revoked_at, k.blocked_at,
              c.id AS company_id, c.name AS company_name, c.api_posting_blocked
       FROM employer_api_keys k JOIN companies c ON c.id = k.company_id
       ORDER BY k.created_at DESC LIMIT 200`
    );
    return NextResponse.json({ keys: result.rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverErrorResponse(error, 'Failed to load API keys');
  }
}

/**
 * POST /api/admin/api-keys
 * { key_id, blocked } disables or re-enables one key.
 * { company_id, blocked } disables or re-enables API posting for a whole account.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    if (!(await isAdminRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const blocked = body?.blocked !== false;
    if (typeof body?.key_id === 'string' && UUID.test(body.key_id)) {
      const r = await query(
        `UPDATE employer_api_keys SET blocked_at = CASE WHEN $2 THEN NOW() ELSE NULL END WHERE id = $1 RETURNING id`,
        [body.key_id, blocked]
      );
      if (r.rows.length === 0) return NextResponse.json({ error: 'Unknown key.' }, { status: 404 });
      return NextResponse.json({ success: true, blocked });
    }
    if (typeof body?.company_id === 'string' && UUID.test(body.company_id)) {
      const r = await query(`UPDATE companies SET api_posting_blocked = $2 WHERE id = $1 RETURNING id`, [
        body.company_id,
        blocked,
      ]);
      if (r.rows.length === 0) return NextResponse.json({ error: 'Unknown account.' }, { status: 404 });
      return NextResponse.json({ success: true, blocked });
    }
    return NextResponse.json({ error: 'Send key_id or company_id.' }, { status: 400 });
  } catch (error) {
    return serverErrorResponse(error, 'Failed to update API key');
  }
}
