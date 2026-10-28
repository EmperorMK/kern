/**
 * Registry access. The forge's bookkeeping (repos, token hashes, audit log)
 * lives in the KernRegistry Durable Object (src/registry.ts); this module is
 * its client and keeps the same surface the handlers already know. Git
 * content lives in the per-repo Durable Objects (src/engine/); the split
 * keeps storage swappable without touching this.
 */
import type { Env } from './env';

export interface RepoRow {
  name: string;
  description: string;
  is_private: number;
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

/** One round trip per call. The registry DO serializes its requests, so a
 * token minted by one request is already visible to the next. */
async function registry<R>(env: Env, op: string, args: Record<string, unknown> = {}): Promise<R> {
  const stub = env.REGISTRY.get(env.REGISTRY.idFromName('registry'));
  const res = await stub.fetch('https://registry/', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op, args }),
  });
  const body = (await res.json()) as { ok: boolean; data?: R; error?: string };
  if (!res.ok || !body.ok) throw new Error(`registry ${op} failed: ${body.error ?? res.status}`);
  return body.data as R;
}

export async function getRepo(env: Env, name: string): Promise<RepoRow | null> {
  return registry<RepoRow | null>(env, 'getRepo', { name });
}

export async function listRepos(env: Env): Promise<RepoRow[]> {
  return registry<RepoRow[]>(env, 'listRepos');
}

export async function createRepo(env: Env, name: string, description: string): Promise<boolean> {
  const { created } = await registry<{ created: boolean }>(env, 'createRepo', {
    name,
    description,
    created_at: Math.floor(Date.now() / 1000),
  });
  return created;
}

export async function setRepoVisibility(env: Env, name: string, isPrivate: boolean): Promise<RepoRow | null> {
  return registry<RepoRow | null>(env, 'setRepoVisibility', { name, is_private: isPrivate ? 1 : 0 });
}

export async function audit(env: Env, action: string, detail: string): Promise<void> {
  // Audit is best-effort: a failed log write must never fail the request it
  // describes. Kern is single-owner, but the log is what makes "which token
  // pushed what" answerable months later, so it still earns a table.
  try {
    await registry(env, 'audit', { at: Math.floor(Date.now() / 1000), action, detail });
  } catch {
    // intentionally swallowed; see above
  }
}

/**
 * Mints a token and returns the plaintext exactly once. The registry stores
 * only the SHA-256 hash, so a storage leak is not a token list; losing the
 * plaintext means minting another, by design.
 */
export async function mintToken(env: Env, label: string, scope: TokenScope, ttlSeconds: number | null): Promise<{ row: TokenRow; plaintext: string }> {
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
  await registry(env, 'insertToken', { row });
  return { row, plaintext };
}

/** Resolves a presented plaintext token to a live row, or null. Expiry and revocation are checked here so no caller can forget them. */
export async function lookupToken(env: Env, plaintext: string): Promise<TokenRow | null> {
  if (!plaintext) return null;
  const row = await registry<TokenRow | null>(env, 'lookupTokenByHash', { hash: await sha256Hex(plaintext) });
  if (!row) return null;
  if (row.revoked_at !== null) return null;
  if (row.expires_at !== null && row.expires_at < Math.floor(Date.now() / 1000)) return null;
  return row;
}

export async function revokeToken(env: Env, id: string): Promise<boolean> {
  const { revoked } = await registry<{ revoked: boolean }>(env, 'revokeToken', { id, at: Math.floor(Date.now() / 1000) });
  return revoked;
}

export async function listTokens(env: Env): Promise<TokenRow[]> {
  return registry<TokenRow[]>(env, 'listTokens');
}

/** Admin covers write covers read. One comparison point, deliberately boring. */
export function scopeCovers(have: TokenScope, need: TokenScope): boolean {
  if (have === 'admin') return true;
  if (have === 'write') return need !== 'admin';
  return need === 'read';
}
