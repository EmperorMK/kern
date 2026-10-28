/**
 * Engine selection. Plan B is the only engine: storage lives in KernRepo
 * Durable Objects (DO SQLite per repo). The Artifacts-based Plan A was
 * shelved before any deploy; its seam (this Engine interface) is what made
 * that a non-event, so the seam stays even with one implementation.
 */
import type { Env } from '../env';

export interface Engine {
  create(name: string): Promise<void>;
  handleGitRequest(name: string, req: Request): Promise<Response>;
}

export function engineFor(env: Env): Engine {
  if (!env.REPOS) {
    throw new Error('Kern engine unavailable: the REPOS durable-object binding is missing from this deployment');
  }
  return {
    // Fetching the /init path materializes the DO (and its SQLite schema)
    // so the D1 registry never claims a repo with no storage behind it.
    async create(name) {
      await repoStub(env, name).fetch('https://do/init');
    },
    // The Git-Protocol header is dropped on purpose: it requests protocol
    // v2, and Kern implements v0. Clients fall back to v0 cleanly when the
    // header never arrives.
    async handleGitRequest(name, req) {
      const headers = new Headers(req.headers);
      headers.delete('Git-Protocol');
      return repoStub(env, name).fetch(new Request(req.url, { method: req.method, headers, body: req.body }));
    },
  };
}

function repoStub(env: Env, name: string): DurableObjectStub {
  return env.REPOS.get(env.REPOS.idFromName(name));
}
