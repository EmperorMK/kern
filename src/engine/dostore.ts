/**
 * DO SQLite-backed GitStore. Objects land content-addressed with their bytes
 * split across fixed-size chunk rows: a single SQLite row cannot hold a
 * large blob, and a packed Ceraa binary or a video thumbnail should not be
 * the thing that teaches us where that ceiling is. D1 is deliberately not
 * used here: a DO's storage lives with its compute, so object reads pay no
 * cross-service hop, and the DO keeps git work single-threaded per repo for
 * free.
 */
import type { DurableObjectStorage } from '@cloudflare/workers-types';
import { sha1Hex, type GitStore, type ObjType, type StoredObject } from './store';

const CHUNK = 512 * 1024;

export class DoStore implements GitStore {
  constructor(private storage: DurableObjectStorage) {}

  ensureSchema(): void {
    // executed once per DO wake-up; idempotent and cheap
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS objects (sha TEXT PRIMARY KEY, type TEXT NOT NULL, size INTEGER NOT NULL)`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS chunks (sha TEXT NOT NULL, seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (sha, seq))`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS refs (name TEXT PRIMARY KEY, sha TEXT NOT NULL)`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  }

  async putObject(type: ObjType, data: Uint8Array): Promise<string> {
    const sha = await sha1Hex([new TextEncoder().encode(`${type} ${data.length}\0`), data]);
    if (this.storage.sql.exec('SELECT 1 FROM objects WHERE sha = ?', sha).toArray().length) return sha;
    this.storage.sql.exec('INSERT INTO objects (sha, type, size) VALUES (?, ?, ?)', sha, type, data.length);
    for (let seq = 0; seq * CHUNK < data.length; seq++) {
      this.storage.sql.exec('INSERT INTO chunks (sha, seq, data) VALUES (?, ?, ?)', sha, seq, data.subarray(seq * CHUNK, (seq + 1) * CHUNK));
    }
    return sha;
  }

  async getObject(sha: string): Promise<StoredObject | null> {
    const meta = this.storage.sql.exec('SELECT type, size FROM objects WHERE sha = ?', sha).toArray();
    if (!meta.length) return null;
    const size = meta[0].size as number;
    const out = new Uint8Array(size);
    let off = 0;
    for (const row of this.storage.sql.exec('SELECT seq, data FROM chunks WHERE sha = ? ORDER BY seq', sha).toArray()) {
      out.set(new Uint8Array(row.data as ArrayBuffer), off);
      off += (row.data as ArrayBuffer).byteLength;
    }
    if (off !== size) throw new Error(`object ${sha}: chunks cover ${off} of ${size} bytes`);
    return { type: meta[0].type as ObjType, data: out };
  }

  async hasObject(sha: string): Promise<boolean> {
    return this.storage.sql.exec('SELECT 1 FROM objects WHERE sha = ?', sha).toArray().length > 0;
  }

  async listRefs(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const row of this.storage.sql.exec('SELECT name, sha FROM refs').toArray()) out.set(row.name as string, row.sha as string);
    return out;
  }

  async getRef(name: string): Promise<string | null> {
    const rows = this.storage.sql.exec('SELECT sha FROM refs WHERE name = ?', name).toArray();
    return rows.length ? (rows[0].sha as string) : null;
  }

  async setRef(name: string, sha: string | null): Promise<void> {
    if (sha === null) this.storage.sql.exec('DELETE FROM refs WHERE name = ?', name);
    else this.storage.sql.exec('INSERT INTO refs (name, sha) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET sha = excluded.sha', name, sha);
  }

  async getHead(): Promise<string> {
    const rows = this.storage.sql.exec("SELECT value FROM meta WHERE key = 'head'").toArray();
    return rows.length ? (rows[0].value as string) : 'refs/heads/main';
  }
}
