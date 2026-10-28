/**
 * Storage seam for the git engine. Everything above this line (pack
 * negotiation, protocol handling) is storage-agnostic; the Durable Object
 * backs it with DO SQLite and the test harness backs it with plain memory.
 * Objects are content-addressed git-style: sha1("<type> <size>\\0" + bytes).
 */
export type ObjType = 'commit' | 'tree' | 'blob' | 'tag';

export const OBJ_TYPE_NUM: Record<ObjType, number> = { commit: 1, tree: 2, blob: 3, tag: 4 };
export const OBJ_NUM_TYPE: Record<number, ObjType> = { 1: 'commit', 2: 'tree', 3: 'blob', 4: 'tag' };

export interface StoredObject {
  type: ObjType;
  data: Uint8Array;
}

export interface GitStore {
  putObject(type: ObjType, data: Uint8Array): Promise<string>;
  getObject(sha: string): Promise<StoredObject | null>;
  hasObject(sha: string): Promise<boolean>;
  listRefs(): Promise<Map<string, string>>;
  getRef(name: string): Promise<string | null>;
  /** Writes a ref; null deletes it. */
  setRef(name: string, sha: string | null): Promise<void>;
  /** HEAD is a symref target like "refs/heads/main". */
  getHead(): Promise<string>;
}

export const ZERO_SHA = '0000000000000000000000000000000000000000';

export async function sha1Hex(parts: Uint8Array[]): Promise<string> {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const all = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { all.set(p, off); off += p.length; }
  const digest = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
