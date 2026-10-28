/**
 * In-memory GitStore used by the standalone test harness. It exists so the
 * protocol code can be exercised against the real git binary on this box
 * before anything touches Cloudflare; the DO-backed store implements the
 * same interface with DO SQLite.
 */
import { sha1Hex, type GitStore, type ObjType, type StoredObject } from './store';

export class MemStore implements GitStore {
  private objects = new Map<string, StoredObject>();
  private refs = new Map<string, string>();
  private head = 'refs/heads/main';

  async putObject(type: ObjType, data: Uint8Array): Promise<string> {
    const sha = await sha1Hex([new TextEncoder().encode(`${type} ${data.length}\0`), data]);
    if (!this.objects.has(sha)) this.objects.set(sha, { type, data: data.slice() });
    return sha;
  }

  async getObject(sha: string): Promise<StoredObject | null> {
    return this.objects.get(sha) ?? null;
  }

  async hasObject(sha: string): Promise<boolean> {
    return this.objects.has(sha);
  }

  async listRefs(): Promise<Map<string, string>> {
    return new Map(this.refs);
  }

  async getRef(name: string): Promise<string | null> {
    return this.refs.get(name) ?? null;
  }

  async setRef(name: string, sha: string | null): Promise<void> {
    if (sha === null) this.refs.delete(name);
    else this.refs.set(name, sha);
  }

  async getHead(): Promise<string> {
    return this.head;
  }
}
