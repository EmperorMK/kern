-- Kern's D1 schema: forge bookkeeping only. Git content never lands here; it
-- lives in the engine (Cloudflare Artifacts). Keeping the two apart is what
-- lets the engine be swapped without touching this file.

CREATE TABLE IF NOT EXISTS repos (
  name            TEXT PRIMARY KEY,          -- bare name, no .git suffix
  description     TEXT NOT NULL DEFAULT '',
  is_private      INTEGER NOT NULL DEFAULT 1, -- private by default; 0 only by explicit act
  artifacts_remote TEXT,                     -- engine remote URL; NULL until created in the engine
  created_at      INTEGER NOT NULL           -- unix seconds
);

CREATE TABLE IF NOT EXISTS tokens (
  id         TEXT PRIMARY KEY,               -- visible id, safe to log
  token_hash TEXT NOT NULL UNIQUE,           -- sha256 of the plaintext; the plaintext is shown once
  name       TEXT NOT NULL DEFAULT '',
  scope      TEXT NOT NULL DEFAULT 'write',  -- 'read' | 'write' | 'admin'; admin implies write implies read
  created_at INTEGER NOT NULL,
  expires_at INTEGER,                        -- NULL = no expiry
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tokens_hash ON tokens(token_hash);

CREATE TABLE IF NOT EXISTS audit_log (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  at     INTEGER NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
