/**
 * KernRegistry: one Durable Object holding the forge's bookkeeping in DO
 * SQLite. Which repos exist, which tokens are valid, what happened. Git
 * content is NOT here: it lives in the per-repo KernRepo objects
 * (src/engine/). The first scaffold kept this in D1; it moved into the DO
 * family so the whole worker deploys on one storage system, and the
 * bookkeeping inherits the DO's single-threaded, strongly consistent writes.
 *
 * The class speaks a tiny JSON protocol over its fetch (POST {op, args}),
 * which keeps the client in src/db.ts thin and works from any bundle format.
 */
import type { DurableObjectState } from '@cloudflare/workers-types';

export interface RegistryRepoRow {
  name: string;
  description: string;
  is_private: number;
  created_at: number;
}

export interface RegistryTokenRow {
  id: string;
  token_hash: string;
  name: string;
  scope: string;
  created_at: number;
  expires_at: number | null;
  revoked_at: number | null;
}

export class KernRegistry {
  constructor(private state: DurableObjectState) {
    // executed once per DO wake-up; idempotent and cheap
    state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS repos (
        name TEXT PRIMARY KEY,
        description TEXT NOT NULL DEFAULT '',
        is_private INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tokens (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        scope TEXT NOT NULL CHECK (scope IN ('read', 'write', 'admin')),
        created_at INTEGER NOT NULL,
        expires_at INTEGER,
        revoked_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_tokens_hash ON tokens (token_hash);
      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        action TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at);
    `);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('registry speaks JSON over POST', { status: 405 });
    }
    const { op, args } = (await request.json()) as { op?: string; args?: Record<string, unknown> };
    try {
      return Response.json({ ok: true, data: await this.dispatch(String(op), args ?? {}) });
    } catch (err) {
      return Response.json({ ok: false, error: (err as Error).message });
    }
  }

  private async dispatch(op: string, args: Record<string, unknown>): Promise<unknown> {
    switch (op) {
      case 'getRepo':
        return this.one('SELECT name, description, is_private, created_at FROM repos WHERE name = ?', [args.name]);
      case 'listRepos':
        return this.all('SELECT name, description, is_private, created_at FROM repos ORDER BY created_at DESC');
      case 'createRepo': {
        // The DO serializes requests, so check-then-insert is race-free here;
        // the caller reports a loser instead of silently overwriting.
        if (this.one('SELECT 1 FROM repos WHERE name = ?', [args.name])) return { created: false };
        this.state.storage.sql.exec('INSERT INTO repos (name, description, is_private, created_at) VALUES (?, ?, 1, ?)', args.name, args.description, args.created_at);
        return { created: true };
      }
      case 'setRepoVisibility': {
        // Serialized by the DO, so the read-back in the same op always
        // reflects this write.
        this.state.storage.sql.exec('UPDATE repos SET is_private = ? WHERE name = ?', args.is_private ? 1 : 0, args.name);
        return this.one('SELECT name, description, is_private, created_at FROM repos WHERE name = ?', [args.name]);
      }
      case 'audit':
        this.state.storage.sql.exec('INSERT INTO audit_log (at, action, detail) VALUES (?, ?, ?)', args.at, args.action, args.detail);
        return {};
      case 'insertToken': {
        const row = args.row as RegistryTokenRow;
        this.state.storage.sql.exec('INSERT INTO tokens (id, token_hash, name, scope, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)', row.id, row.token_hash, row.name, row.scope, row.created_at, row.expires_at);
        return {};
      }
      case 'lookupTokenByHash':
        return this.one('SELECT id, token_hash, name, scope, created_at, expires_at, revoked_at FROM tokens WHERE token_hash = ?', [args.hash]);
      case 'revokeToken': {
        const row = this.one<{ revoked_at: number | null }>('SELECT revoked_at FROM tokens WHERE id = ?', [args.id]);
        if (!row || row.revoked_at !== null) return { revoked: false };
        this.state.storage.sql.exec('UPDATE tokens SET revoked_at = ? WHERE id = ?', args.at, args.id);
        return { revoked: true };
      }
      case 'listTokens':
        return this.all('SELECT id, token_hash, name, scope, created_at, expires_at, revoked_at FROM tokens ORDER BY created_at DESC');
      default:
        throw new Error(`unknown registry op "${op}"`);
    }
  }

  private one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T | null {
    const rows = this.state.storage.sql.exec(sql, ...params).toArray();
    return rows.length ? (rows[0] as T) : null;
  }

  private all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
    return this.state.storage.sql.exec(sql, ...params).toArray() as T[];
  }
}
