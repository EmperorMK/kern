/**
 * KernRepo: one Durable Object per repository. The DO owns that repo's
 * object database and refs, and serves git's Smart HTTP endpoints directly,
 * so a push or clone is one hop from the worker: no network call to any
 * external git service. Per-repo isolation is the architecture's load-bearing
 * property: SQLite writes for repo A never contend with repo B, and the
 * worker never parses a single byte of git protocol.
 */
import type { Env } from '../env';
import { DoStore } from './dostore';
import { handleReceivePack, handleUploadPack, smartAdvertisement } from './gitprotocol';

/** Push bodies are buffered whole before pack parsing; this caps what a single request may carry. */
const MAX_BODY_BYTES = 64 * 1024 * 1024;

async function readBodyLimited(request: Request, limit: number): Promise<Uint8Array | null> {
  const cl = request.headers.get('Content-Length');
  if (cl !== null) {
    const n = Number(cl);
    if (Number.isFinite(n) && n > limit) return null;
  }
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

export class KernRepo {
  private store: DoStore;

  constructor(private state: DurableObjectState, private env: Env) {
    this.store = new DoStore(state.storage);
    this.store.ensureSchema();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/init') {
      // existence marker: forces instantiation so the registry and the DO
      // agree that the repo exists
      return new Response('ok');
    }

    if (path.endsWith('/info/refs')) {
      const service = url.searchParams.get('service');
      if (service !== 'git-upload-pack' && service !== 'git-receive-pack') {
        return new Response('unsupported git service', { status: 400 });
      }
      const body = await smartAdvertisement(this.store, service);
      return new Response(body, { headers: { 'Content-Type': `application/x-${service}-advertisement` } });
    }

    if (path.endsWith('/git-upload-pack') || path.endsWith('/git-receive-pack')) {
      const service = path.endsWith('/git-upload-pack') ? 'upload' : 'receive';
      const buf = await readBodyLimited(request, MAX_BODY_BYTES);
      if (!buf) {
        return new Response('pack too large for this server', { status: 413 });
      }
      try {
        if (service === 'upload') {
          const out = await handleUploadPack(this.store, buf);
          return new Response(out, { headers: { 'Content-Type': 'application/x-git-upload-pack-result' } });
        }
        const { response, commands } = await handleReceivePack(this.store, buf);
        // commands land in the response only via report-status; the worker
        // layer audits the push from here through the return value? It cannot
        // see it, so the DO records nothing: the worker's audit log entry
        // (written before this call) is the push record.
        return new Response(response, { headers: { 'Content-Type': 'application/x-git-receive-pack-result' } });
      } catch (err) {
        return new Response(`git engine error: ${(err as Error).message}`, { status: 500 });
      }
    }

    return new Response('not found', { status: 404 });
  }
}
