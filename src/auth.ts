import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { lookupToken, scopeCovers } from './db';
import type { TokenRow, TokenScope } from './db';

/**
 * Parses an RFC 7617 Basic header. Git sends its token as the password; the
 * username is accepted and ignored so `git clone https://kern:<token>@...`
 * and `git clone https://anything:token@...` both read naturally.
 */
export function parseBasic(header: string | undefined): { user: string; pass: string } | null {
  if (!header?.startsWith('Basic ')) return null;
  try {
    const decoded = atob(header.slice('Basic '.length));
    const sep = decoded.indexOf(':');
    if (sep < 0) return null;
    return { user: decoded.slice(0, sep), pass: decoded.slice(sep + 1) };
  } catch {
    return null;
  }
}

/**
 * One resolver for every surface: API Bearer headers, git Basic passwords and
 * UI cookies all land here, so "what counts as a credential" is defined once.
 * Scope enforcement stays per-route; this only answers "is this a live token".
 */
export async function resolveToken(c: Context<AppEnv>): Promise<TokenRow | null> {
  const env = c.env;
  const auth = c.req.header('Authorization');
  if (auth?.startsWith('Bearer ')) {
    const row = await lookupToken(env, auth.slice('Bearer '.length).trim());
    if (row) return row;
  }
  const basic = parseBasic(auth);
  if (basic) {
    // The admin credential is minted outside the registry (a deployment secret), so it is
    // matched directly here rather than through the token table.
    if (basic.pass === env.ADMIN_TOKEN) {
      return { id: 'admin', token_hash: '', name: 'admin', scope: 'admin', created_at: 0, expires_at: null, revoked_at: null };
    }
    const row = await lookupToken(env, basic.pass);
    if (row) return row;
  }
  const cookie = c.req.header('Cookie');
  if (cookie) {
    const match = /(?:^|;\s*)kern_session=([^;]+)/.exec(cookie);
    if (match) {
      const row = await lookupToken(env, decodeURIComponent(match[1]));
      if (row) return row;
    }
  }
  return null;
}

/**
 * 401 helper shared by git and API routes. For git this exact shape is
 * load-bearing: git only sends credentials after a 401 with
 * WWW-Authenticate: Basic, so a plain 403 would turn a first clone into a
 * dead end instead of a credential prompt.
 */
export function unauthorized(message: string): Response {
  return new Response(message + '\n', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Kern"' } });
}

export function requireScope(need: TokenScope) {
  return async (c: Context<AppEnv>, next: () => Promise<void>) => {
    const token = await resolveToken(c);
    if (!token || !scopeCovers(token.scope, need)) {
      return unauthorized('authentication required');
    }
    c.set('token', token);
    await next();
  };
}
