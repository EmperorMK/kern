import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { createRepo, getRepo, listRepos, lookupToken, REPO_NAME_RE } from './db';
import { engineFor } from './engine';
import { audit } from './db';

/**
 * Server-rendered MVP UI. Deliberately framework-free: the forge has one
 * admin, so a few server-rendered pages ship weeks earlier than a Vite build
 * would. If Kern grows into a multi-surface product, this layer is where a
 * React front-end replaces it; routes and auth do not change.
 */

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Kern</title>
<style>
  :root { color-scheme: dark; }
  body { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; background: #101418; color: #d8dee6; margin: 0; padding: 2rem; }
  main { max-width: 44rem; margin: 0 auto; }
  h1 { font-size: 1.4rem; letter-spacing: 0.08em; }
  a { color: #6cc7b7; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #232a33; }
  th { color: #8a97a6; font-weight: 500; }
  input, button { font: inherit; background: #1a212a; color: inherit; border: 1px solid #2c3641; border-radius: 4px; padding: 0.45rem 0.7rem; }
  button { cursor: pointer; background: #24483f; border-color: #2f5f54; }
  code { color: #e0b56a; }
  .muted { color: #8a97a6; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;
}

function escapeHtml(s: string): string {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function loginPage(): Response {
  return new Response(
    layout(
      'Sign in',
      `<h1>kern</h1>
<form method="post" action="/ui/login">
  <p><input type="password" name="token" placeholder="kern token" autofocus style="width: 24rem"></p>
  <p><button>Sign in</button></p>
</form>
<p class="muted">Tokens are minted with <code>POST /kern/tokens</code>.</p>`
    ),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

export async function dashboard(c: Context<AppEnv>): Promise<Response> {
  const repos = await listRepos(c.env);
  const isAdmin = c.get('token').scope === 'admin';
  const rows = repos
    .map(
      (r) =>
        `<tr><td><code>${escapeHtml(r.name)}</code></td><td>${r.is_private ? 'private' : 'public'}</td><td class="muted">${new Date(r.created_at * 1000).toISOString().slice(0, 10)}</td><td class="muted">${escapeHtml(r.description || '')}</td></tr>`
    )
    .join('\n');
  // Repo creation is an admin act; a write-scoped token has no business
  // minting repositories, so the form only renders for admin.
  const form = isAdmin
    ? `<form method="post" action="/ui/repos">
  <p><input name="name" placeholder="repo name" style="width: 14rem" required>
     <input name="description" placeholder="description (optional)" style="width: 20rem">
     <button>Create repo</button></p>
</form>`
    : '';
  return new Response(
    layout(
      'Repos',
      `<h1>kern</h1>
<p class="muted">Clone with <code>git clone https://kern:&lt;token&gt;@&lt;host&gt;/&lt;repo&gt;</code></p>
${form}
<table><tr><th>repo</th><th>visibility</th><th>created</th><th>description</th></tr>
${rows || '<tr><td colspan="4" class="muted">no repos yet</td></tr>'}
</table>`
    ),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

/** Handles the create form. A single admin means errors render as plain text; no validation UI is warranted yet. */
export async function createRepoForm(c: Context<AppEnv>): Promise<Response> {
  const form = await c.req.parseBody();
  const name = String(form.name ?? '').trim();
  const description = String(form.description ?? '').slice(0, 200);
  if (!REPO_NAME_RE.test(name)) {
    return c.text(`invalid repo name "${name}": use letters, digits, dot, dash, underscore`, 400);
  }
  if (await getRepo(c.env, name)) {
    return c.text(`repo "${name}" already exists`, 409);
  }
  try {
    // Engine first, registry second: the registry row is only written once
    // the storage exists, so the registry never claims a repo with none behind it.
    await engineFor(c.env).create(name);
    await createRepo(c.env, name, description);
    await audit(c.env, 'repo:create', `${name} by ${c.get('token').name}`);
  } catch (err) {
    return c.text(`engine refused: ${(err as Error).message}`, 502);
  }
  return c.redirect('/ui', 303);
}

/** Sets the UI session cookie after proving the token is live. */
export async function login(c: Context<AppEnv>): Promise<Response> {
  const form = await c.req.parseBody();
  const token = String(form.token ?? '');
  const row = await lookupToken(c.env, token);
  if (!row) return loginPage();
  // The cookie carries the raw token until real sessions land; acceptable
  // for a single-owner forge because the token already grants everything the
  // browser could touch. HttpOnly + Secure + Strict keep it off scripts and
  // cross-site requests.
  c.header('Set-Cookie', `kern_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/`);
  return c.redirect('/ui', 303);
}
