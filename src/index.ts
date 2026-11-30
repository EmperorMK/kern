import { Hono } from 'hono';
import type { AppEnv } from './env_app';
import { requireScope, requireGitRead, resolveToken, unauthorized } from './auth';
import { handleInfoRefs, handlePack } from './git';
import { getRepo, createRepo, setRepoVisibility, mintToken, revokeToken, listTokens, audit, REPO_NAME_RE } from './db';
import { engineFor } from './engine';
import { LANDING } from './landing';
import { loginPage, dashboard, createRepoForm, login, docsPage, docsText, repoPage } from './ui';

const app = new Hono<AppEnv>();

/**
 * Routing only. Logic lives in the module that owns the concern: git wire
 * handling in git.ts, credentials in auth.ts, bookkeeping in db.ts, pages in
 * ui.ts, the git protocol and object storage in src/engine/. A reader should
 * be able to answer "where does X happen" from this file in one look.
 */

// ---- machine API (Bearer token) --------------------------------------------

app.get('/kern/health', (c) =>
  c.json({
    ok: true,
    // Naming the engine state here is deliberate: the first deploy should
    // answer "is storage reachable" from curl, not from reading logs.
    engine: c.env.REPOS ? 'durable-objects' : 'unconfigured',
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
    // Engine first, registry second: the registry row is only written once
    // the DO exists, so the registry never claims a repo with no storage.
    await engineFor(c.env).create(name);
    await createRepo(c.env, name, body.description?.slice(0, 200) ?? '');
    await audit(c.env, 'repo:create', `${name} by ${c.get('token').name}`);
    return c.json({ name, clone_url: `/${name}.git` }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

// The one mutable repo property. Flips are admin-only and audited: making a
// repo public changes what anonymous strangers can read.
app.patch('/kern/repos/:name', requireScope('admin'), async (c) => {
  const body: { is_private?: boolean } = await c.req.json<{ is_private?: boolean }>().catch(() => ({}));
  if (typeof body.is_private !== 'boolean') {
    return c.json({ error: 'body must be {"is_private": <boolean>}' }, 400);
  }
  const name = c.req.param('name') ?? '';
  const row = await setRepoVisibility(c.env, name, body.is_private);
  if (!row) return c.json({ error: 'no such repo' }, 404);
  await audit(c.env, 'repo:visibility', `${name} -> ${body.is_private ? 'private' : 'public'} by ${c.get('token').name}`);
  return c.json(row);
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

app.get('/kern/tokens', requireScope('admin'), async (c) => c.json(await listTokens(c.env)));

app.delete('/kern/tokens/:id', requireScope('admin'), async (c) => {
  const ok = await revokeToken(c.env, (c.req.param('id') ?? ''));
  return ok ? c.json({ revoked: c.req.param('id') }) : c.json({ error: 'no such live token' }, 404);
});

// ---- git Smart HTTP ---------------------------------------------------------
// The read paths go through requireGitRead so public repos answer anonymous
// clones; receive-pack always demands a write token. Handlers re-check scope
// per service and keep the 401-vs-404 split for anonymous callers.

app.get('/:repo{[^/]+}/info/refs', requireGitRead(), handleInfoRefs);
app.post('/:repo{[^/]+}/git-upload-pack', requireGitRead(), handlePack);
app.post('/:repo{[^/]+}/git-receive-pack', requireScope('write'), handlePack);

// ---- web UI -----------------------------------------------------------------

app.get('/ui', async (c) => {
  const token = await resolveToken(c);
  if (!token) return loginPage();
  c.set('token', token);
  return dashboard(c);
});
app.post('/ui/login', login);
app.post('/ui/repos', requireScope('admin'), createRepoForm);

// Documentation for both audiences from one source: agents ask for
// markdown (explicitly, or via Accept), people get the rendered page.
app.get('/docs', (c) => {
  const wants = c.req.query('format') === 'md' ||
    (c.req.header('Accept') ?? '').includes('text/markdown');
  return wants ? docsText() : docsPage();
});
app.get('/llms.txt', () => docsText());

// A repo's own page, registered after the static routes above so /ui, /docs
// and /kern/* are never shadowed by the parameter.
app.get('/:repo{[^/]+}', repoPage);

// The landing page is the front door; the dashboard stays at /ui.
// Its fonts and images are static files in public/assets, served by the
// Workers Assets binding rather than bundled into the script.
app.get('/assets/*', (c) => c.env.ASSETS.fetch(c.req.raw));

app.get('/', (c) =>
  new Response(LANDING, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
);

export default app;

// The Durable Object class must be exported from the entry module for the
// runtime to wire it to the REPOS binding.
export { KernRepo } from './engine/do';
export { KernRegistry } from './registry';
