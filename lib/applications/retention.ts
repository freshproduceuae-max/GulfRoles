import { query } from '@/lib/db';
import type { Queryable } from '@/lib/ingestion/db-types';
import { createBlobResumeStorage, createNeonResumeStorage, createR2ResumeStorage, type ResumeStorage } from '@/lib/storage/resume-store';
import type { SubrequestBudget } from '@/lib/workers/budget';

export const RESUME_RETENTION = '12 months';

interface ExpiredResume extends Record<string, unknown> {
  id: string;
  resume_store: string | null;
  resume_key: string | null;
}

/**
 * Delete applications, including the CV, 12 months after they were submitted.
 * A blob that cannot be deleted is left in place so the next run can retry.
 */
export async function purgeExpiredApplications(
  now = new Date(),
  db: Queryable = { query },
  budget?: SubrequestBudget
): Promise<{ deleted: number }> {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 12);

  const expired = await db.query<ExpiredResume>(
    `SELECT id, resume_store, resume_key
     FROM applications
     WHERE created_at < $1`,
    [cutoff]
  );

  const deletedIds: string[] = [];
  for (const row of expired.rows) {
    try {
      if ((row.resume_store === 'blob' || row.resume_store === 'r2') && row.resume_key) {
        if (budget && !budget.consume()) break;
        const storage = storageFor(row.resume_store);
        await storage.delete({ store: row.resume_store, key: row.resume_key });
      }
      deletedIds.push(row.id);
    } catch (error) {
      console.error(
        'CV retention could not delete a file',
        row.id,
        error instanceof Error ? error.message : error
      );
    }
  }

  if (deletedIds.length > 0) {
    await db.query('DELETE FROM applications WHERE id = ANY($1::uuid[])', [deletedIds]);
  }

  return { deleted: deletedIds.length };
}

function storageFor(store: string): ResumeStorage {
  if (store === 'blob') {
    return createBlobResumeStorage(process.env.BLOB_READ_WRITE_TOKEN || '');
  }
  if (store === 'r2') return createR2ResumeStorage();
  return createNeonResumeStorage();
}
