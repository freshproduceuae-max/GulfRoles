'use client';

import { useCallback, useEffect, useState } from 'react';

interface AdminKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  revoked_at: string | null;
  blocked_at: string | null;
  company_id: string;
  company_name: string;
  api_posting_blocked: boolean;
}

export default function AdminApiKeys() {
  const [keys, setKeys] = useState<AdminKeyRow[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/api-keys', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not load API keys.');
      return;
    }
    setKeys(Array.isArray(data.keys) ? data.keys : []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(body: Record<string, unknown>) {
    setError('');
    const res = await fetch('/api/admin/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Update failed.');
      return;
    }
    await load();
  }

  return (
    <section className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-900">Employer API keys</h2>
      <p className="text-sm text-gray-600 mt-1">Disable a key, or API posting for a whole account, if it is used for spam.</p>
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
      {keys.length === 0 ? (
        <p className="text-gray-600 mt-3">No API keys yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-200 text-sm">
          {keys.map((k) => (
            <li key={k.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-gray-900">
                {k.company_name} · {k.name} ({k.key_prefix}…)
                {k.revoked_at ? ' · revoked' : ''}
                {k.blocked_at ? ' · key disabled' : ''}
                {k.api_posting_blocked ? ' · account disabled' : ''}
              </span>
              <span className="flex gap-3">
                <button type="button" className="underline text-blue-800" onClick={() => update({ key_id: k.id, blocked: !k.blocked_at })}>
                  {k.blocked_at ? 'Enable key' : 'Disable key'}
                </button>
                <button
                  type="button"
                  className="underline text-blue-800"
                  onClick={() => update({ company_id: k.company_id, blocked: !k.api_posting_blocked })}
                >
                  {k.api_posting_blocked ? 'Enable account' : 'Disable account'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
