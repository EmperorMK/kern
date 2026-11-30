/**
 * Git Smart HTTP protocol v0, implemented directly: ref advertisement,
 * upload-pack (fetch/clone) and receive-pack (push).
 *
 * Design choices, all deliberate:
 * - No side-band: without advertising side-band-64k, git transfers the
 *   packfile raw after the negotiation lines, which keeps the response a
 *   plain concatenation.
 * - No ofs-delta in the advertised capabilities: clients then pack with
 *   REF_DELTA only, one less delta format to resolve on ingest.
 * - No shallow/multi_ack/thin-pack: clones are full, negotiation uses the
 *   classic single-ack flow, and packs arriving for push are self-contained.
 * - Fetches reply ACK/NAK honestly and omit objects already reachable from
 *   common `have` commits while returning already-fetched objects in one pass.
 */
import { decodeCommandSection, decodePktStream, encodePkt, FLUSH_PKT, splitCapabilities } from './packline';
import { buildPack, concatBytes, parsePack } from './packio';
import { GitStore, type StoredObject, ZERO_SHA } from './store';

const AGENT = 'agent=kern/1';

function pkt(text: string): Uint8Array {
  return encodePkt(text);
}

/** Hex sha from 20 raw bytes. */
function hex(raw: Uint8Array): string {
  return [...raw].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isZero(sha: string): boolean {
  return sha === ZERO_SHA || /^0+$/.test(sha);
}

interface WantLine { sha: string; caps: string }

interface FetchRequest {
  wants: WantLine[];
  haves: string[];
  done: boolean;
}

/** Parses an upload-pack request body: want lines up to the first flush, then have rounds, ending at "done" if the client sent one. */
function parseFetchBody(body: Uint8Array): FetchRequest {
  const pkts = decodePktStream(body);
  const req: FetchRequest = { wants: [], haves: [], done: false };
  let seenFlush = false;
  for (const p of pkts) {
    if (p.flush) { seenFlush = true; continue; }
    const line = new TextDecoder().decode(p.data).trim();
    if (line === 'done') { req.done = true; break; }
    if (line.startsWith('want ')) {
      const caps = splitCapabilities(p.data);
      const sha = caps.text.slice('want '.length).trim().split(' ')[0];
      req.wants.push({ sha, caps: caps.caps });
    } else if (line.startsWith('have ')) {
      req.haves.push(line.slice('have '.length).trim());
    } else if (line.startsWith('shallow ') || line.startsWith('deepen')) {
      throw new Error('shallow fetch is not supported by this server');
    }
    // any other line: ignore silently, the protocol allows unknown extras
  }
  if (!seenFlush && req.wants.length) throw new Error('want list not terminated by flush');
  return req;
}

interface TreeEntry { mode: string; name: string; sha: string }

/** Parses a tree object's binary entry stream: "<mode> <name>\0<20 raw sha bytes>" repeated. */
function parseTree(data: Uint8Array): TreeEntry[] {
  const entries: TreeEntry[] = [];
  let pos = 0;
  const decoder = new TextDecoder();
  while (pos < data.length) {
    const sp = data.indexOf(0x20, pos);
    const nul = data.indexOf(0x00, sp);
    if (sp < 0 || nul < 0) throw new Error('malformed tree object');
    const mode = decoder.decode(data.subarray(pos, sp));
    const name = decoder.decode(data.subarray(sp + 1, nul));
    const sha = hex(data.subarray(nul + 1, nul + 21));
    pos = nul + 21;
    entries.push({ mode, name, sha });
  }
  return entries;
}

/** Pulls the graph pointers out of a commit or tag object's header lines. */
function parseCommitRefs(data: Uint8Array): { tree?: string; parents: string[]; object?: string } {
  const text = new TextDecoder().decode(data);
  const refs = { parents: [] as string[] };
  for (const line of text.split('\n')) {
    if (line.startsWith('tree ')) (refs as { tree?: string }).tree = line.slice(5).trim();
    else if (line.startsWith('parent ')) refs.parents.push(line.slice(7).trim());
    else if (line.startsWith('object ')) (refs as { object?: string }).object = line.slice(7).trim();
    else if (line === '') break; // headers end at the first blank line
  }
  return refs;
}

/**
 * Every object reachable from `roots` and not reachable from `excludeRoots`,
 * discovered breadth-first. Gitlinks (submodules) are skipped: their target
 * lives in another repository.
 */
export async function objectClosure(
  store: GitStore,
  roots: string[],
  excludeRoots: string[] = []
): Promise<Map<string, StoredObject>> {
  const excluded = new Set<string>();
  const excludeQueue = [...excludeRoots];
  while (excludeQueue.length) {
    const sha = excludeQueue.shift()!;
    if (excluded.has(sha)) continue;
    excluded.add(sha);
    const obj = await store.getObject(sha);
    if (!obj) continue;
    if (obj.type === 'commit' || obj.type === 'tag') {
      const refs = parseCommitRefs(obj.data);
      if (refs.tree) excludeQueue.push(refs.tree);
      excludeQueue.push(...refs.parents);
      if (refs.object) excludeQueue.push(refs.object);
    } else if (obj.type === 'tree') {
      for (const e of parseTree(obj.data)) {
        if (e.mode === '160000') continue; // gitlink
        excludeQueue.push(e.sha);
      }
    }
  }

  const out = new Map<string, StoredObject>();
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length) {
    const sha = queue.shift()!;
    if (seen.has(sha) || excluded.has(sha)) continue;
    seen.add(sha);
    const obj = await store.getObject(sha);
    if (!obj) throw new Error(`missing object ${sha} referenced by history`);
    out.set(sha, obj);
    if (obj.type === 'commit' || obj.type === 'tag') {
      const refs = parseCommitRefs(obj.data);
      if (refs.tree) queue.push(refs.tree);
      queue.push(...refs.parents);
      if (refs.object) queue.push(refs.object);
    } else if (obj.type === 'tree') {
      for (const e of parseTree(obj.data)) {
        if (e.mode === '160000') continue; // gitlink
        queue.push(e.sha);
      }
    }
    // blobs have no children
  }
  return out;
}

/** Builds the raw ref advertisement. The first line carries the capabilities after NUL, the git convention for capability exchange. */
export async function buildAdvertisement(store: GitStore, service: 'git-upload-pack' | 'git-receive-pack'): Promise<Uint8Array> {
  const refs = await store.listRefs();
  const head = await store.getHead();
  let caps: string;
  if (service === 'git-upload-pack') caps = AGENT;
  else caps = `report-status delete-refs ${AGENT}`;

  const lines: Uint8Array[] = [];
  // HEAD is advertised like a ref when it resolves; git clients use the
  // symref capability to pick their default branch from it.
  if (head) {
    const headSha = await store.getRef(head);
    if (headSha) {
      // HEAD is advertised under its own name with a symref capability;
      // advertising it as the target ref would list the same ref twice and
      // every push would die with "dst refspec matches more than one".
      lines.push(pkt(`${headSha} HEAD\0${caps} symref=HEAD:${head}`));
    }
  }
  const sorted = [...refs.entries()].filter(([name]) => name !== 'HEAD').sort(([a], [b]) => a.localeCompare(b));
  let first = lines.length === 0;
  for (const [name, sha] of sorted) {
    lines.push(first ? pkt(`${sha} ${name}\0${caps}`) : pkt(`${sha} ${name}`));
    first = false;
  }
  if (lines.length === 0) {
    // An empty repository advertises the unborn HEAD with the pseudo-ref
    // name "capabilities^{}", the only line a client can bootstrap from.
    lines.push(pkt(`${ZERO_SHA} capabilities^{}\0${caps}${head ? ` symref=HEAD:${head}` : ''}`));
  }
  lines.push(FLUSH_PKT);
  return concatBytes(lines);
}

/**
 * The Smart HTTP info/refs response is the ref advertisement wrapped in the
 * "# service=..." preamble. Git's remote-curl checks that preamble to tell a
 * smart server from a dumb one; without it the response is rejected before
 * any ref is read.
 */
export async function smartAdvertisement(store: GitStore, service: 'git-upload-pack' | 'git-receive-pack'): Promise<Uint8Array> {
  return concatBytes([pkt(`# service=${service}\n`), FLUSH_PKT, await buildAdvertisement(store, service)]);
}

/** Handles one upload-pack POST (stateless RPC: one self-contained request, one response). */
export async function handleUploadPack(store: GitStore, body: Uint8Array): Promise<Uint8Array> {
  const req = parseFetchBody(body);
  const out: Uint8Array[] = [];
  if (req.wants.length === 0) throw new Error('no wants in request');
  for (const w of req.wants) {
    if (isZero(w.sha)) continue;
    if (!(await store.hasObject(w.sha))) {
      return concatBytes([pkt(`ERR upload-pack: not our ref ${w.sha}\n`), FLUSH_PKT]);
    }
  }
  const commonHaves: string[] = [];
  for (const have of req.haves) {
    if (await store.hasObject(have)) commonHaves.push(have);
  }
  const lastCommon = commonHaves.length ? commonHaves[commonHaves.length - 1] : null;
  out.push(pkt(req.done && lastCommon ? `ACK ${lastCommon}\n` : 'NAK\n'));
  if (req.done) {
    const closure = await objectClosure(store, req.wants.map((w) => w.sha), commonHaves);
    out.push(await buildPack([...closure.values()]));
  }
  return concatBytes(out);
}

export interface PushCommand { oldSha: string; newSha: string; ref: string }

interface PushResult { response: Uint8Array; commands: PushCommand[] }

/** Handles one receive-pack POST: update commands, optional packfile, then the report-status reply the client asked for. */
export async function handleReceivePack(store: GitStore, body: Uint8Array): Promise<PushResult> {
  const { pkts, restOffset } = decodeCommandSection(body);
  const commands: PushCommand[] = [];
  let reportStatus = false;
  pkts.forEach((p, i) => {
    const caps = splitCapabilities(p.data);
    if (i === 0 && caps.caps.includes('report-status')) reportStatus = true;
    const parts = caps.text.split(' ');
    if (parts.length < 3) throw new Error(`malformed update command: ${caps.text}`);
    commands.push({ oldSha: parts[0], newSha: parts[1], ref: parts.slice(2).join(' ') });
  });

  // Everything after the command flush is the packfile; a ref-only push
  // (delete, or no-op) sends none.
  const pack = body.subarray(restOffset);

  if (pack.length) {
    const objects = await parsePack(pack, (sha) => store.getObject(sha));
    for (const obj of objects) await store.putObject(obj.type, obj.data);
  }

  const results: { ref: string; ok: boolean; reason?: string }[] = [];
  for (const cmd of commands) {
    if (isZero(cmd.newSha)) {
      await store.setRef(cmd.ref, null);
      results.push({ ref: cmd.ref, ok: true });
      continue;
    }
    const current = await store.getRef(cmd.ref);
    const expected = isZero(cmd.oldSha) ? null : cmd.oldSha;
    if (current !== expected) {
      results.push({ ref: cmd.ref, ok: false, reason: 'remote ref updated since fetch' });
      continue;
    }
    if (!(await store.hasObject(cmd.newSha))) {
      results.push({ ref: cmd.ref, ok: false, reason: 'missing new objects after pack ingest' });
      continue;
    }
    await store.setRef(cmd.ref, cmd.newSha);
    results.push({ ref: cmd.ref, ok: true });
  }

  if (!reportStatus) return { response: new Uint8Array(0), commands };
  const out: Uint8Array[] = [pkt('unpack ok\n')];
  for (const r of results) out.push(pkt(r.ok ? `ok ${r.ref}\n` : `ng ${r.ref} ${r.reason}\n`));
  out.push(FLUSH_PKT);
  return { response: concatBytes(out), commands };
}
