import { NextRequest, NextResponse } from 'next/server';
import { getEmployerSession } from '@/lib/access';
import { query } from '@/lib/db';
import { canRecruit, companyRole } from '@/lib/employer/roles';
import { serverErrorResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** DELETE /api/employer/api-keys/[id]: revoke one of this account's keys. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const session = await getEmployerSession(request);
    if (!session) return NextResponse.json({ error: 'Sign in with the email link first.' }, { status: 401 });
    if (!session.verified) return NextResponse.json({ error: 'Verify your company email first.' }, { status: 403 });
    const role = await companyRole(session.companyId, session.email);
    if (!canRecruit(role)) return NextResponse.json({ error: 'Your role cannot manage API keys.' }, { status: 403 });
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Unknown key.' }, { status: 404 });
    const result = await query(
      `UPDATE employer_api_keys SET revoked_at = NOW()
       WHERE id = $1 AND company_id = $2 AND revoked_at IS NULL RETURNING id`,
      [id, session.companyId]
    );
    if (result.rows.length === 0) return NextResponse.json({ error: 'Unknown key.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverErrorResponse(error, 'Failed to revoke API key');
  }
}
