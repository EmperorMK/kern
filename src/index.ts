import { Hono } from 'hono';
import type { AppEnv } from './env_app';
import { requireScope, resolveToken, unauthorized } from './auth';
import { handleInfoRefs, handlePack } from './git';
import { getRepo, createRepo, mintToken, revokeToken, listTokens, audit, REPO_NAME_RE } from './db';
import { engineFor } from './engine';
import { loginPage, dashboard, createRepoForm, login } from './ui';

const app = new Hono<AppEnv>();

/**
 * Routing only. Logic lives in the module that owns the concern: git wire
 * handling in git.ts, credentials in auth.ts, bookkeeping in db.ts, pages in
 * ui.ts. A reader should be able to answer "where does X happen" from this
 * file in one look.
 */

// ---- machine API (Bearer token) --------------------------------------------

app.get('/kern/health', (c) =>
  c.json({
    ok: true,
    // Naming the engine state here is deliberate: the first deploy should
    // answer "is storage reachable" from curl, not from reading logs.
    engine: c.env.ARTIFACTS ? 'artifacts' : 'unconfigured',
  })
);

app.post('/kern/repos', requireScope('admin'), async (c) => {
  const body: { name?: string; description?: string } = await c.req.json<{ name?: string; description?: string }>().catch(() => ({}));
  const name = (body.name ?? '').trim();
  if (!REPO_NAME_RE.test(name)) {
    return c.json({ error: `invalid repo name "${name}"` }, 400);
  }
  if (await getRepo(c.env, name)) {
    return c.json({ error: `repo "${name}" already exists` }, 409);
  }
  try {
    const engineRepo = await engineFor(c.env).create(name);
    // D1 row only after the engine accepted the create, so the registry
    // never claims a repo the engine does not hold.
    await createRepo(c.env, name, body.description?.slice(0, 200) ?? '', engineRepo.remote);
    await audit(c.env, 'repo:create', `${name} by ${c.get('token').name}`);
    return c.json({ name, clone_url: `/${name}.git` }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.post('/kern/tokens', requireScope('admin'), async (c) => {
  const body: { name?: string; scope?: string; ttl?: number } = await c.req.json<{ name?: string; scope?: string; ttl?: number }>().catch(() => ({}));
  const scope = body.scope === 'read' || body.scope === 'admin' ? body.scope : 'write';
  const { row, plaintext } = await mintToken(c.env, body.name?.slice(0, 100) ?? '', scope, body.ttl ?? null);
  await audit(c.env, 'token:mint', `id=${row.id} scope=${scope} by ${c.get('token').name}`);
  // The plaintext rides this response exactly once; there is no "show token
  // again" endpoint by design.
  return c.json({ id: row.id, scope: row.scope, expires_at: row.expires_at, token: plaintext }, 201);
});

app.get('/kern/tokens', requireScope('admin'), (c) => c.json(listTokens(c.env)));

app.delete('/kern/tokens/:id', requireScope('admin'), async (c) => {
  const ok = await revokeToken(c.env, (c.req.param('id') ?? ''));
  return ok ? c.json({ revoked: (c.req.param('id') ?? '') }) : c.json({ error: 'no such live token' }, 404);
});

// ---- git Smart HTTP ---------------------------------------------------------
// Middleware establishes the credential; the handlers re-check scope per
// service and keep the 401-vs-404 split for anonymous callers.

app.get('/:repo{[^/]+}/info/refs', requireScope('read'), handleInfoRefs);
app.post('/:repo{[^/]+}/git-upload-pack', requireScope('read'), handlePack);
app.post('/:repo{[^/]+}/git-receive-pack', requireScope('read'), handlePack);

// ---- web UI -----------------------------------------------------------------

app.get('/ui', async (c) => {
  const token = await resolveToken(c);
  if (!token) return loginPage();
  c.set('token', token);
  return dashboard(c);
});
app.post('/ui/login', login);
app.post('/ui/repos', requireScope('write'), createRepoForm);

app.get('/', (c) => c.redirect('/ui', 302));

export default app;
