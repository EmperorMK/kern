import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { createRepo, getRepo, listRepos, lookupToken, REPO_NAME_RE } from './db';
import { engineFor } from './engine';
import { resolveToken } from './auth';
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
        `<tr><td><a href="/${escapeHtml(r.name)}"><code>${escapeHtml(r.name)}</code></a></td><td>${r.is_private ? 'private' : 'public'}</td><td class="muted">${new Date(r.created_at * 1000).toISOString().slice(0, 10)}</td><td class="muted">${escapeHtml(r.description || '')}</td></tr>`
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

/**
 * The documentation, in one place. Markdown is the source of truth; docsPage
 * renders the small subset this file uses (headings, paragraphs, fenced code,
 * bullet lists, inline code) into the same dark layout as the rest of the UI,
 * so humans and agents always read the same words.
 */
export function docsMarkdown(): string {
  return `# Kern

Kern is a single-owner git forge running on Cloudflare Workers. Every
repository is private from birth; publishing is an explicit act, and nothing
here is pushed to any external git host.

Base URL: https://kern.auxlo.xyz

## Quickstart

\`\`\`
# is the forge up?
curl https://kern.auxlo.xyz/kern/health

# create a repo (admin credential required)
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \\
  -d '{"name":"myrepo"}' https://kern.auxlo.xyz/kern/repos

# mint a token for git and API use; the plaintext is returned exactly once
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \\
  -d '{"name":"me","scope":"write"}' https://kern.auxlo.xyz/kern/tokens

# use it
git clone https://me:<token>@kern.auxlo.xyz/myrepo.git
\`\`\`

## Authentication

Every credential resolves through one path in src/auth.ts. Three shapes are
accepted: a Bearer token on API routes, HTTP Basic where the token is the
password and the username is ignored (this is what git sends, and what the
admin credential requires), and the UI session cookie set by /ui/login.

The admin credential is the deployment-time ADMIN_TOKEN secret. It matches
only as a Basic password; a Bearer header carrying it does not authenticate.
Scopes nest strictly: admin includes write, write includes read.

## Machine API

- GET /kern/health, no auth. Liveness, and which storage engine is live.
- POST /kern/repos, admin. Body {name, description}; 409 when the name is
  taken. Storage is created before the registry row, so the registry never
  claims a repo with nothing behind it.
- POST /kern/tokens, admin. Body {name, scope: read|write|admin, ttl seconds
  optional}. The plaintext appears exactly once in this response; there is no
  "show it again" endpoint by design.
- GET /kern/tokens, admin. Live tokens, hashes and metadata only.
- DELETE /kern/tokens/:id, admin. Revoke.
- PATCH /kern/repos/:name, admin. Body {is_private: boolean}. The only
  mutable repo property; see Visibility below.

## Git transport

Standard git Smart HTTP over HTTPS:

\`\`\`
git clone https://<user>:<token>@kern.auxlo.xyz/<repo>.git
\`\`\`

Routes: GET /<repo>.git/info/refs, POST /<repo>.git/git-upload-pack, and
POST /<repo>.git/git-receive-pack. Protocol v0 only: no side-band, no
multi_ack, no shallow, no ofs-delta. Fetches are full-closure, and a push is
buffered up to 64 MiB. An empty repository advertises no symref, so push your
first branch before cloning it elsewhere.

## Visibility

A repo is private from birth. PATCH /kern/repos/:name with
{"is_private":false} makes it public: anyone can then clone and fetch it with
no credential at all. Pushing stays a write-token act regardless of
visibility, and flips back to private are admin-only and audited.

## Web UI

/ui signs in with any live token. Admin tokens also see the repo creation
form.

## Storage model

One Durable Object (KernRepo) per repository holds that repo's object database
and refs in DO SQLite. A second Durable Object (KernRegistry) holds the
registry: repos, token hashes, and the audit log. The engine seam in
src/engine/index.ts is the swap point for storage.

## For agents

This page is served as markdown at /llms.txt, and at /docs when the request
prefers text/markdown or asks for ?format=md. Admin actions (repo create,
token mint, token revoke) are recorded in the registry's audit log.
`;
}

/** Renders the subset of markdown docsMarkdown() uses. Deliberately small: new constructs get added here when the doc needs them, not before. */
function mdToHtml(md: string): string {
  const out: string[] = [];
  let list = false;
  const flushList = () => {
    if (list) { out.push('</ul>'); list = false; }
  };
  let inCode = false;
  const inline = (s: string) =>
    escapeHtml(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const raw of md.split('\n')) {
    if (raw.startsWith('```')) {
      flushList();
      out.push(inCode ? '</pre>' : '<pre>');
      inCode = !inCode;
      continue;
    }
    if (inCode) { out.push(escapeHtml(raw)); continue; }
    if (raw.startsWith('## ')) { flushList(); out.push(`<h2>${inline(raw.slice(3))}</h2>`); continue; }
    if (raw.startsWith('# ')) { flushList(); out.push(`<h1>${inline(raw.slice(2))}</h1>`); continue; }
    if (raw.startsWith('- ')) {
      if (!list) { out.push('<ul>'); list = true; }
      out.push(`<li>${inline(raw.slice(2))}</li>`);
      continue;
    }
    flushList();
    if (raw.trim()) out.push(`<p>${inline(raw)}</p>`);
  }
  flushList();
  if (inCode) out.push('</pre>');
  return out.join('\n');
}

export function docsPage(): Response {
  return new Response(
    layout('Docs', mdToHtml(docsMarkdown())),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

export function docsText(): Response {
  return new Response(docsMarkdown(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}

/**
 * A repo's own page: metadata and the clone command. Anonymous callers see it
 * only for public repos; a private repo answers the same not-found page for
 * them, so browsing the site never discloses which names exist.
 */
export async function repoPage(c: Context<AppEnv>): Promise<Response> {
  const name = (c.req.param('repo') ?? '').replace(/\.git$/, '');
  const token = await resolveToken(c);
  const repo = await getRepo(c.env, name);
  if (!repo || (repo.is_private && !token)) return notFoundPage();
  const clone = `git clone https://kern.auxlo.xyz/${repo.name}.git`;
  const vis = repo.is_private
    ? '<p class="muted">Reads need a Kern token.</p>'
    : '<p class="muted">Anyone can clone or fetch this repo; pushes still need a write token.</p>';
  return new Response(
    layout(
      repo.name,
      `<h1>${escapeHtml(repo.name)}</h1>
<p class="muted">${repo.is_private ? 'private' : 'public'} repo, created ${new Date(repo.created_at * 1000).toISOString().slice(0, 10)}</p>
<p>${escapeHtml(repo.description)}</p>
<p>Clone with <code>${escapeHtml(clone)}</code></p>
${vis}`
    ),
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

function notFoundPage(): Response {
  return new Response(
    layout('Not found', '<h1>kern</h1>\n<p class="muted">404: no repo by that name, or it is private.</p>'),
    { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}
