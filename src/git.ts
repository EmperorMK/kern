import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { engineFor } from './engine';
import { getRepo, audit, scopeCovers } from './db';
import type { EngineScope } from './engine/types';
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
 * A push body is the whole packfile, so nothing here may buffer a request or
 * response in memory: Workers cap isolate memory far below the sizes Kern
 * must carry. Every hop streams the client body upstream and the upstream
 * response back verbatim. Kern parses no git protocol; it is an
 * authenticated reverse proxy plus a web app.
 */

/** The wire path's repo component may carry a .git suffix; D1 stores bare names. */
export function repoNameFromParam(repo: string): string {
  return repo.replace(/\.git$/, '');
}

function noCacheHeaders(contentType: string): Headers {
  // Git's own http backend sets these; without them an intermediary cache
  // between client and edge can serve a stale advertisement and clients see
  // refs that no longer exist.
  return new Headers({
    'Content-Type': contentType,
    'Cache-Control': 'no-cache, max-age=0, must-revalidate',
    Pragma: 'no-cache',
    Expires: 'Fri, 01 Jan 1980 00:00:00 GMT',
  });
}

/**
 * Isolate-local cache for engine credentials, keyed repo:scope. Safe on three
 * counts: the TTL is minutes, the cache dies with the isolate, and the
 * credential only ever speaks to the engine for this one repo. The 30-second
 * slack keeps a cached token from being presented moments after expiry.
 */
const engineTokenCache = new Map<string, { token: string; expiresAt: number }>();

async function engineCredential(c: Context<AppEnv>, repoName: string, scope: EngineScope): Promise<string> {
  const key = `${repoName}:${scope}`;
  const hit = engineTokenCache.get(key);
  if (hit && hit.expiresAt > Date.now() / 1000 + 30) return hit.token;
  const token = await engineFor(c.env).issueToken(repoName, scope, 300);
  engineTokenCache.set(key, { token, expiresAt: Date.now() / 1000 + 300 });
  return token;
}

/**
 * Streams one git exchange to the engine remote and back. `suffix` is the
 * part of the wire path after the repo component. The remote URL stored in
 * D1 points at the repo root in the engine, so the suffix carries over
 * unchanged.
 */
async function proxyGit(c: Context<AppEnv>, remote: string, suffix: string, repoName: string, scope: EngineScope): Promise<Response> {
  const engineToken = await engineCredential(c, repoName, scope);
  // The Git-Protocol header carries protocol v2 negotiation; dropping it
  // makes git silently fall back to v0, so it is forwarded when present.
  const upstreamHeaders: Record<string, string> = { Authorization: `Bearer ${engineToken}` };
  const gitProtocol = c.req.header('Git-Protocol');
  if (gitProtocol) upstreamHeaders['Git-Protocol'] = gitProtocol;
  if (c.req.method === 'POST') upstreamHeaders['Content-Type'] = c.req.header('Content-Type') ?? 'application/octet-stream';

  const upstream = await fetch(remote + suffix, {
    method: c.req.method,
    headers: upstreamHeaders,
    // request.body streams; a push is the full packfile and must never be
    // buffered whole in isolate memory.
    body: c.req.method === 'POST' ? c.req.raw.body : undefined,
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: noCacheHeaders(upstream.headers.get('Content-Type') ?? 'application/octet-stream'),
  });
}

/**
 * Resolves the repo for a git request after authentication, keeping the
 * 401-vs-404 split: an anonymous caller gets 401 even for a missing repo, so
 * existence is never disclosed before credentials check out.
 */
async function resolveGitRepo(c: Context<AppEnv>, scope: EngineScope): Promise<{ name: string; remote: string } | Response> {
  const name = repoNameFromParam(c.req.param('repo') ?? '');
  const token = c.get('token');
  const repo = await getRepo(c.env, name);
  if (!repo || !repo.artifacts_remote) {
    return token ? c.text('repository not found', 404) : unauthorized('authentication required');
  }
  // A write token may read; a read token may not write. receive-pack is the
  // only wire path that mutates the repo, so it alone demands write.
  if (!scopeCovers(token.scope, scope)) {
    return c.text(`this token is not allowed to ${scope === 'write' ? 'push' : 'read'} ${name}`, 403);
  }
  return { name, remote: repo.artifacts_remote };
}

export async function handleInfoRefs(c: Context<AppEnv>): Promise<Response> {
  const service = c.req.query('service');
  if (service !== 'git-upload-pack' && service !== 'git-receive-pack') {
    return c.text('unsupported git service', 400);
  }
  const scope: EngineScope = service === 'git-receive-pack' ? 'write' : 'read';
  const resolved = await resolveGitRepo(c, scope);
  if (resolved instanceof Response) return resolved;
  await audit(c.env, 'git:info-refs', `${resolved.name} ${service} by ${c.get('token').name}`);
  return proxyGit(c, resolved.remote, `/info/refs?service=${service}`, resolved.name, scope);
}

export async function handlePack(c: Context<AppEnv>): Promise<Response> {
  const service = c.req.path.endsWith('/git-receive-pack') ? 'git-receive-pack' : 'git-upload-pack';
  const scope: EngineScope = service === 'git-receive-pack' ? 'write' : 'read';
  const resolved = await resolveGitRepo(c, scope);
  if (resolved instanceof Response) return resolved;
  // Pushes are the events worth a permanent record; fetches are not.
  if (scope === 'write') {
    await audit(c.env, 'git:push', `${resolved.name} by ${c.get('token').name}`);
  }
  return proxyGit(c, resolved.remote, `/${service}`, resolved.name, scope);
}
