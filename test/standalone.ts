/**
 * Standalone test harness: runs the engine's protocol code behind a plain
 * Node HTTP server so the real git binary can clone from and push to it
 * before anything deploys to Cloudflare. Storage is MemStore; only the
 * transport differs from production (DO fetch instead of node http).
 *
 * This file is NOT part of the worker bundle. Build it with:
 *   esbuild test/standalone.ts --bundle --format=esm --platform=node --outfile=/tmp/kern-e2e/server.mjs
 */
import { createServer } from 'node:http';
import { MemStore } from '../src/engine/memstore';
import { handleReceivePack, handleUploadPack, smartAdvertisement } from '../src/engine/gitprotocol';

// One store per repo path; auth is out of scope here (the worker owns it).
const repos = new Map<string, MemStore>();
function repoFor(name: string): MemStore {
  let s = repos.get(name);
  if (!s) { s = new MemStore(); repos.set(name, s); }
  return s;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url!, `http://127.0.0.1`);
    const parts = url.pathname.split('/').filter(Boolean);
    const name = parts[0].replace(/\.git$/, '');
    const tail = parts.slice(1).join('/');
    const store = repoFor(name);

    if (req.method === 'GET' && tail === 'info/refs') {
      const service = url.searchParams.get('service');
      if (service !== 'git-upload-pack' && service !== 'git-receive-pack') {
        res.writeHead(400).end('bad service'); return;
      }
      const body = await smartAdvertisement(store, service);
      res.writeHead(200, { 'Content-Type': `application/x-${service}-advertisement` }).end(body);
      return;
    }
    if (req.method === 'POST' && (tail === 'git-upload-pack' || tail === 'git-receive-pack')) {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = new Uint8Array(Buffer.concat(chunks));
      const out = tail === 'git-upload-pack' ? await handleUploadPack(store, body) : (await handleReceivePack(store, body)).response;
      res.writeHead(200, { 'Content-Type': `application/x-${tail}-result` }).end(out);
      return;
    }
    res.writeHead(404).end('not found');
  } catch (err) {
    console.error('HARNESS_ERROR:', (err as Error).stack ?? (err as Error).message);
    res.writeHead(500).end(`harness error: ${(err as Error).message}\n${(err as Error).stack}`);
  }
});

server.listen(18231, '127.0.0.1', () => console.log('harness on 18231'));
