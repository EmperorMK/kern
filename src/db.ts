/**
 * D1 access: the forge's bookkeeping only. Which repos exist, which tokens are
 * valid, what happened. Git content lives in the engine (src/engine/); the
 * split is what keeps the engine swappable without touching this file.
 */
import type { Env } from './env';

export interface RepoRow {
  name: string;
  description: string;
  is_private: number;
  artifacts_remote: string | null;
  created_at: number;
}

export type TokenScope = 'read' | 'write' | 'admin';

export interface TokenRow {
  id: string;
  token_hash: string;
  name: string;
  scope: TokenScope;
  created_at: number;
  expires_at: number | null;
  revoked_at: number | null;
}

export const REPO_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function getRepo(env: Env, name: string): Promise<RepoRow | null> {
  return env.DB
    .prepare('SELECT name, description, is_private, artifacts_remote, created_at FROM repos WHERE name = ?1')
    .bind(name)
    .first<RepoRow>();
}

export async function listRepos(env: Env): Promise<RepoRow[]> {
  const { results } = await env.DB
    .prepare('SELECT name, description, is_private, artifacts_remote, created_at FROM repos ORDER BY created_at DESC')
    .all<RepoRow>();
  return results;
}

export async function createRepo(env: Env, name: string, description: string, remote: string): Promise<boolean> {
  // INSERT OR IGNORE: the name is the primary key, so a race between two
  // create calls resolves to one row, and the caller reports the loser.
  const res = await env.DB
    .prepare('INSERT OR IGNORE INTO repos (name, description, is_private, artifacts_remote, created_at) VALUES (?1, ?2, 1, ?3, ?4)')
    .bind(name, description, remote, Math.floor(Date.now() / 1000))
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function audit(env: Env, action: string, detail: string): Promise<void> {
  // Audit is best-effort: a failed log write must never fail the request it
  // describes. Kern is single-owner, but the log is what makes "which token
  // pushed what" answerable months later, so it still earns a table.
  try {
    await env.DB
      .prepare('INSERT INTO audit_log (at, action, detail) VALUES (?1, ?2, ?3)')
      .bind(Math.floor(Date.now() / 1000), action, detail)
      .run();
  } catch {
    // intentionally swallowed; see above
  }
}

/**
 * Mints a token and returns the plaintext exactly once. D1 stores only the
 * SHA-256 hash, so a database leak is not a token list; losing the plaintext
 * means minting another, by design.
 */
export async function mintToken(env: Env, label: string, scope: TokenScope, ttlSeconds: number | null): Promise<{ row: TokenRow; plaintext: string }> {
  // 64 hex chars of randomness via two UUIDv4s stays inside the standard
  // library and is far beyond any realistic guessing budget here.
  const plaintext = `kern_${crypto.randomUUID().replaceAll('-', '')}${crypto.randomUUID().replaceAll('-', '')}`;
  const hash = await sha256Hex(plaintext);
  const now = Math.floor(Date.now() / 1000);
  const row: TokenRow = {
    id: crypto.randomUUID(),
    token_hash: hash,
    name: label,
    scope,
    created_at: now,
    expires_at: ttlSeconds === null ? null : now + ttlSeconds,
    revoked_at: null,
  };
  await env.DB
    .prepare('INSERT INTO tokens (id, token_hash, name, scope, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(row.id, row.token_hash, row.name, row.scope, row.created_at, row.expires_at)
    .run();
  return { row, plaintext };
}

/** Resolves a presented plaintext token to a live row, or null. Expiry and revocation are checked here so no caller can forget them. */
export async function lookupToken(env: Env, plaintext: string): Promise<TokenRow | null> {
  if (!plaintext) return null;
  const row = await env.DB
    .prepare('SELECT id, token_hash, name, scope, created_at, expires_at, revoked_at FROM tokens WHERE token_hash = ?1')
    .bind(await sha256Hex(plaintext))
    .first<TokenRow>();
  if (!row) return null;
  if (row.revoked_at !== null) return null;
  if (row.expires_at !== null && row.expires_at < Math.floor(Date.now() / 1000)) return null;
  return row;
}

export async function revokeToken(env: Env, id: string): Promise<boolean> {
  const res = await env.DB
    .prepare('UPDATE tokens SET revoked_at = ?1 WHERE id = ?2 AND revoked_at IS NULL')
    .bind(Math.floor(Date.now() / 1000), id)
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function listTokens(env: Env): Promise<TokenRow[]> {
  const { results } = await env.DB
    .prepare('SELECT id, token_hash, name, scope, created_at, expires_at, revoked_at FROM tokens ORDER BY created_at DESC')
    .all<TokenRow>();
  return results;
}

/** Admin covers write covers read. One comparison point, deliberately boring. */
export function scopeCovers(have: TokenScope, need: TokenScope): boolean {
  if (have === 'admin') return true;
  if (have === 'write') return need !== 'admin';
  return need === 'read';
}
