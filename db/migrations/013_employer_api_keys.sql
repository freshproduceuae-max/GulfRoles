-- Employer posting API for AI tools and scripts.
-- Keys are stored only as SHA-256 hashes. Rate counters are fixed windows per key and per account.
-- Not applied to production by this PR. The deploy workflow runs migrations on merge to master.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS api_posting_blocked BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS employer_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by_email VARCHAR(255) NOT NULL,
  name VARCHAR(80) NOT NULL DEFAULT 'API key',
  key_prefix VARCHAR(16) NOT NULL,
  key_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  blocked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_employer_api_keys_company
  ON employer_api_keys (company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS employer_api_rate (
  scope VARCHAR(10) NOT NULL CHECK (scope IN ('key', 'account')),
  scope_id UUID NOT NULL,
  window_kind VARCHAR(10) NOT NULL CHECK (window_kind IN ('hour', 'day')),
  window_start TIMESTAMPTZ NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (scope, scope_id, window_kind, window_start)
);
