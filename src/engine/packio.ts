/**
 * Packfile reading and writing, hand-rolled against the pack format spec.
 * Kern stores every object whole (no delta compression on write, which git
 * accepts); deltas arriving from clients are resolved against their base
 * before storage, so the object store never holds deltas and any object id
 * can be read back independently.
 */
import { Inflate, deflate } from 'pako';
import { OBJ_NUM_TYPE, OBJ_TYPE_NUM, type ObjType, type StoredObject, sha1Hex } from './store';

const OBJ_COMMIT = 1, OBJ_TREE = 2, OBJ_BLOB = 3, OBJ_TAG = 4, OBJ_OFS_DELTA = 6, OBJ_REF_DELTA = 7;

/**
 * Inflates one zlib stream starting at `start` and reports where it ended.
 * Byte-feeding pako until the stream completes is the trick that makes
 * sequential object reads possible: a zlib stream carries its own end
 * marker, and pako's Inflate exposes .result exactly when it is reached.
 * The cost is one pako call per input byte; fine for pack sizes Kern
 * handles, and correctness beats speed here.
 */
function inflateOne(buf: Uint8Array, start: number): { data: Uint8Array; next: number } {
  const inf = new Inflate();
  for (let i = start; i < buf.length; i++) {
    inf.push(buf.subarray(i, i + 1));
    // pako's .result is an (empty) array from construction, so completion is
    // signalled by .ended. A natural zlib end lands here with .err 0 or 1
    // (Z_OK / Z_STREAM_END, observed both ways); anything negative is a
    // decode failure. The header size check downstream catches a premature
    // end regardless.
    if (inf.ended) {
      if (inf.err >= 0) return { data: new Uint8Array(inf.result), next: i + 1 };
      throw new Error(`zlib stream failed at byte ${i}, pako err ${inf.err}`);
    }
  }
  inf.push(new Uint8Array(0), 4 /* Z_FINISH: flush what remains, no more input is coming */);
  if (inf.ended && inf.err === 1) return { data: new Uint8Array(inf.result), next: buf.length };
  throw new Error('unterminated zlib stream in pack');
}

/** Reads an object entry header: first byte packs type and low size bits, continuation bytes extend the size 7 bits at a time. */
function readObjHeader(buf: Uint8Array, pos: number): { type: number; size: number; next: number } {
  let b = buf[pos++];
  const type = (b >> 4) & 0x07;
  let size = b & 0x0f;
  let shift = 4;
  while (b & 0x80) {
    b = buf[pos++];
    size |= (b & 0x7f) << shift;
    shift += 7;
  }
  return { type, size, next: pos };
}

/** Applies a git delta instruction stream to its base: copy-from-base ops (0x80 flag, variable-length offset/size) and insert-literal ops. */
function applyDelta(base: Uint8Array, delta: Uint8Array): Uint8Array {
  let p = 0;
  const readVarint = (): number => {
    let v = 0, shift = 0, b: number;
    do { b = delta[p++]; v |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
    return v;
  };
  const srcSize = readVarint();
  const targetSize = readVarint();
  if (srcSize !== base.length) throw new Error(`delta base size mismatch: ${srcSize} != ${base.length}`);
  const out = new Uint8Array(targetSize);
  let o = 0;
  while (p < delta.length) {
    const op = delta[p++];
    if (op & 0x80) {
      let offset = 0, size = 0;
      if (op & 0x01) offset |= delta[p++];
      if (op & 0x02) offset |= delta[p++] << 8;
      if (op & 0x04) offset |= delta[p++] << 16;
      if (op & 0x08) offset |= delta[p++] << 24;
      if (op & 0x10) size |= delta[p++];
      if (op & 0x20) size |= delta[p++] << 8;
      if (op & 0x40) size |= delta[p++] << 16;
      if (size === 0) size = 0x10000;
      out.set(base.subarray(offset, offset + size), o);
      o += size;
    } else if (op > 0) {
      out.set(delta.subarray(p, p + op), o);
      p += op;
      o += op;
    } else {
      throw new Error('invalid delta opcode 0');
    }
  }
  if (o !== targetSize) throw new Error(`delta produced ${o} bytes, expected ${targetSize}`);
  return out;
}

/** The trailing 20-byte SHA-1 over everything before it is the pack's integrity check; a mismatch means a truncated or corrupted transfer. */
async function verifyPackTrailer(buf: Uint8Array): Promise<void> {
  const digest = await sha1Hex([buf.subarray(0, buf.length - 20)]);
  const trailer = [...buf.subarray(buf.length - 20)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (digest !== trailer) throw new Error('pack trailer checksum mismatch');
}

interface RawEntry {
  type: number;
  data: Uint8Array;
  baseOfs?: number;   // for OFS_DELTA: byte offset in pack where the base entry begins
  baseRef?: string;   // for REF_DELTA: sha of the base object
  startOfs: number;   // where this entry's header began (needed to resolve OFS_DELTA)
  sha?: string;
}

/**
 * Parses a complete packfile into materialized objects. The caller buffers
 * the whole pack under a size cap. Delta chains resolve breadth-first over
 * repeated passes. Push packs are thin by design (git sends deltas against
 * objects it believes the server already holds), so a ref-delta whose base
 * is neither in the pack nor resolved yet falls through to `externalBase`,
 * the receiving store's own object lookup.
 */
export async function parsePack(
  buf: Uint8Array,
  externalBase?: (sha: string) => Promise<StoredObject | null>
): Promise<StoredObject[]> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length < 32 || new TextDecoder().decode(buf.subarray(0, 4)) !== 'PACK') throw new Error('not a packfile');
  const version = dv.getUint32(4);
  if (version !== 2 && version !== 3) throw new Error(`unsupported pack version ${version}`);
  const count = dv.getUint32(8);
  await verifyPackTrailer(buf);

  const raw: RawEntry[] = [];
  let pos = 12;
  for (let i = 0; i < count; i++) {
    const startOfs = pos;
    const hdr = readObjHeader(buf, pos);
    pos = hdr.next;
    const entry: RawEntry = { type: hdr.type, data: new Uint8Array(0), startOfs };
    if (hdr.type === OBJ_OFS_DELTA) {
      let c = buf[pos++];
      let ofs = c & 0x7f;
      while (c & 0x80) { c = buf[pos++]; ofs = ((ofs + 1) << 7) | (c & 0x7f); }
      entry.baseOfs = startOfs - ofs;
      const inflated = inflateOne(buf, pos);
      pos = inflated.next;
      entry.data = inflated.data;
    } else if (hdr.type === OBJ_REF_DELTA) {
      entry.baseRef = [...buf.subarray(pos, pos + 20)].map((b) => b.toString(16).padStart(2, '0')).join('');
      pos += 20;
      const inflated = inflateOne(buf, pos);
      pos = inflated.next;
      entry.data = inflated.data;
    } else {
      const inflated = inflateOne(buf, pos);
      pos = inflated.next;
      if (inflated.data.length !== hdr.size) {
        throw new Error(`object size mismatch: got ${inflated.data.length}, header says ${hdr.size}`);
      }
      entry.data = inflated.data;
    }
    raw.push(entry);
  }

  // Pass 1 materializes plain objects and fingerprints them; later passes
  // resolve deltas whose base is now known, repeating until the pack closes.
  const bySha = new Map<string, StoredObject>();
  const byStart = new Map<number, StoredObject>();
  let pending = raw;
  while (pending.length) {
    const next: RawEntry[] = [];
    let progress = false;
    for (const e of pending) {
      if (e.type === OBJ_OFS_DELTA || e.type === OBJ_REF_DELTA) {
        let base: StoredObject | undefined = e.baseRef ? bySha.get(e.baseRef) : byStart.get(e.baseOfs!);
        if (!base && e.baseRef && externalBase) {
          const found = await externalBase(e.baseRef);
          if (found) base = found;
        }
        if (!base) { next.push(e); continue; }
        const data = applyDelta(base.data, e.data);
        const sha = await sha1Hex([new TextEncoder().encode(`blob ${data.length}\0`), data]);
        // delta output is always a blob from git's perspective? No: a delta
        // reproduces its base's type. Materialized type comes from the base.
        const obj: StoredObject = { type: base.type, data };
        bySha.set(sha, obj);
        byStart.set(e.startOfs, obj);
        e.sha = sha;
        progress = true;
      } else {
        const type = OBJ_NUM_TYPE[e.type];
        const sha = await sha1Hex([new TextEncoder().encode(`${type} ${e.data.length}\0`), e.data]);
        bySha.set(sha, { type, data: e.data });
        byStart.set(e.startOfs, { type, data: e.data });
        e.sha = sha;
        progress = true;
      }
    }
    if (!progress) throw new Error('pack contains an unresolvable delta chain');
    pending = next;
  }

  // Return objects in pack order, newest-first as git writes them, so the
  // store sees referenced-before-base ordering that keeps chains local.
  const out: StoredObject[] = [];
  for (const e of raw) {
    const obj = byStart.get(e.startOfs)!;
    out.push({ type: obj.type, data: obj.data });
  }
  return out;
}

function encodeObjHeader(typeNum: number, size: number): Uint8Array {
  const bytes: number[] = [];
  let b = (typeNum << 4) | (size & 0x0f);
  size >>>= 4;
  while (size > 0) {
    bytes.push(b | 0x80);
    b = size & 0x7f;
    size >>>= 7;
  }
  bytes.push(b);
  return new Uint8Array(bytes);
}

/**
 * Builds a packfile from whole objects in the given order. Kern writes no
 * deltas: every object is stored verbatim, which every git client accepts
 * and which keeps the writer a fraction of the reader's complexity.
 */
export async function buildPack(objects: { type: ObjType; data: Uint8Array }[]): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const head = new Uint8Array(12);
  new DataView(head.buffer).setUint32(0, 0x5041434b); // "PACK"
  new DataView(head.buffer).setUint32(4, 2);          // version
  new DataView(head.buffer).setUint32(8, objects.length);
  chunks.push(head);
  for (const obj of objects) {
    chunks.push(encodeObjHeader(OBJ_TYPE_NUM[obj.type], obj.data.length));
    chunks.push(deflate(obj.data, { level: 6 }));
  }
  const digest = await sha1Hex(chunks);
  chunks.push(new Uint8Array(digest.match(/.{2}/g)!.map((h) => parseInt(h, 16))));
  return concatBytes(chunks);
}

export function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}
