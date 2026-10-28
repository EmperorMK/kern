import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { engineFor } from './engine';
import { getRepo, audit, scopeCovers } from './db';
import type { TokenScope } from './db';
import { unauthorized } from './auth';

/**
 * Git Smart HTTP gateway.
 *
 * Git's HTTP transport uses exactly two wire paths per service:
 *
 *   GET  <repo>/info/refs?service=<service>   capability advertisement
 *   POST <repo>/<service>                     request/response bodies
 *
 * where <service> is git-upload-pack (clone/fetch) or git-receive-pack (push).
 * A push body is the whole packfile, so this layer never buffers or parses
 * it; it authenticates, checks scope, and hands the raw exchange to the
 * repo's Durable Object. Kern's protocol logic lives in src/engine/, not here.
 */

/** The wire path's repo component may carry a .git suffix; the registry stores bare names. */
export function repoNameFromParam(repo: string): string {
  return repo.replace(/\.git$/, '');
}

/**
 * Resolves the repo for a git request after authentication, keeping the
 * 401-vs-404 split: an anonymous caller gets 401 even for a missing repo, so
 * existence is never disclosed before credentials check out.
 */
async function resolveGitRepo(c: Context<AppEnv>, scope: TokenScope): Promise<{ name: string } | Response> {
  const name = repoNameFromParam(c.req.param('repo') ?? '');
  const token = c.get('token');
  const repo = await getRepo(c.env, name);
  if (!repo) {
    return token ? c.text('repository not found', 404) : unauthorized('authentication required');
  }
  // A write token may read; a read token may not write. receive-pack is the
  // only wire path that mutates the repo, so it alone demands write.
  if (!scopeCovers(token.scope, scope)) {
    return c.text(`this token is not allowed to ${scope === 'write' ? 'push' : 'read'} ${name}`, 403);
  }
  return { name };
}

export async function handleInfoRefs(c: Context<AppEnv>): Promise<Response> {
  const service = c.req.query('service');
  if (service !== 'git-upload-pack' && service !== 'git-receive-pack') {
    return c.text('unsupported git service', 400);
  }
  const resolved = await resolveGitRepo(c, service === 'git-receive-pack' ? 'write' : 'read');
  if (resolved instanceof Response) return resolved;
  await audit(c.env, 'git:info-refs', `${resolved.name} ${service} by ${c.get('token').name}`);
  return engineFor(c.env).handleGitRequest(resolved.name, c.req.raw);
}

export async function handlePack(c: Context<AppEnv>): Promise<Response> {
  const service = c.req.path.endsWith('/git-receive-pack') ? 'git-receive-pack' : 'git-upload-pack';
  const resolved = await resolveGitRepo(c, service === 'git-receive-pack' ? 'write' : 'read');
  if (resolved instanceof Response) return resolved;
  // Pushes are the events worth a permanent record; fetches are not.
  if (service === 'git-receive-pack') {
    await audit(c.env, 'git:push', `${resolved.name} by ${c.get('token').name}`);
  }
  return engineFor(c.env).handleGitRequest(resolved.name, c.req.raw);
}
