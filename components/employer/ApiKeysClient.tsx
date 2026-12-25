'use client';

import { useCallback, useEffect, useState } from 'react';

interface ApiKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  revoked_at: string | null;
  blocked_at: string | null;
}

export default function ApiKeysClient() {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/employer/api-keys', { cache: 'no-store' });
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

  async function createKey() {
    setBusy(true);
    setError('');
    setNewKey('');
    try {
      const res = await fetch('/api/employer/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not create the key.');
        return;
      }
      setNewKey(data.key);
      setName('');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setError('');
    const res = await fetch(`/api/employer/api-keys/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Could not revoke the key.');
      return;
    }
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900">Create a key</h2>
        <p className="text-sm text-gray-600 mt-1">The key is shown once. Store it somewhere safe, like a password.</p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <input
            aria-label="Key name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="e.g. My AI assistant"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-gray-900"
          />
          <button
            type="button"
            onClick={createKey}
            disabled={busy}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg px-4 py-2 disabled:opacity-50"
          >
            Create key
          </button>
        </div>
        {newKey ? (
          <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
            <p className="text-sm text-green-800 font-medium">Copy this key now. It will not be shown again.</p>
            <code className="block mt-2 break-all text-sm text-gray-900">{newKey}</code>
          </div>
        ) : null}
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900">Your keys</h2>
        {keys.length === 0 ? (
          <p className="text-gray-600 mt-2">No API keys yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-200">
            {keys.map((k) => {
              const state = k.revoked_at ? 'Revoked' : k.blocked_at ? 'Disabled by admin' : 'Active';
              return (
                <li key={k.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-gray-900">{k.name}</p>
                    <p className="text-sm text-gray-600">
                      {k.key_prefix}… · {state} · created {new Date(k.created_at).toLocaleDateString('en-GB')}
                    </p>
                  </div>
                  {!k.revoked_at ? (
                    <button type="button" onClick={() => revoke(k.id)} className="text-sm text-red-700 underline">
                      Revoke
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
