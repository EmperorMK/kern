import type { Context } from 'hono';
import type { AppEnv } from './env_app';
import { createRepo, getRepo, listRepos, lookupToken, REPO_NAME_RE } from './db';
import { engineFor } from './engine';
import { resolveToken } from './auth';
import { audit } from './db';

/**
 * Server-rendered app surfaces, framework-free on purpose: the forge has one
 * admin, so a few server-rendered pages ship weeks earlier than a Vite build.
 * The visual language is the landing page's, kept as literals here because
 * these are app screens, not marketing: a light ground, Inter with Geist Mono
 * for anything git-shaped, hairline rules instead of shadows, and the
 * marigold accent spent only where it means something (the one primary
 * action, the public tag). If Kern grows a front-end build, routes and auth
 * do not change.
 */

const FONT_FACE = `
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/a440747434783fbe-s.3ykghqjb5ppsz.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/3aa4d934eba90e8b-s.0lmgotk6waklk.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/1ce0dcbf49a4d2fc-s.0ec3e76flwb9j.woff2")format("woff2");unicode-range:U+1F??}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/2edaebbda2e96a79-s.3l17ub4npw-5z.woff2")format("woff2");unicode-range:U+370-377,U+37A-37F,U+384-38A,U+38C,U+38E-3A1,U+3A3-3FF}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/704a14dc8309e245-s.2_16a3jj3m9yb.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/c88e89b5552bf96c-s.3xt4epvyjlv6l.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/234d9015b631dab9-s.p.10f31zp4gc5wb.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/5ce348bf30bf5439-s.27spqqad3wyeo.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/4fa387ec64143e14-s.3f4zuumv8svu0.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/6306c77e7c8268e4-s.34r5yzckw0h2s.woff2")format("woff2");unicode-range:U+2000-2001,U+2004-2008,U+200A,U+23B8-23BD,U+2500-259F}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/7d817b4c03b0c5f1-s.2jyz_zw3a8jit.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/bbc41e54d2fcbd21-s.30bdpjkrtcces.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/797e433ab948586e-s.p.1v5bejj26fx9h.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`;

const CSS = `
:root { color-scheme: light; }
:root {
  --ink: #202020; --muted: #646464; --faint: #7a7a7a;
  --line: #e8e8e8; --line-strong: #c4c4c4;
  --wash: #fafafa; --accent: #ffd84d; --accent-deep: #f5b800;
  --marigold-ink: #8a6500; --marigold-wash: #fffdf0;
  --mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
a { color: inherit; }
body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; background: #fff; color: var(--ink); font-family: Inter, system-ui, -apple-system, sans-serif; font-size: 15px; line-height: 24px; -webkit-font-smoothing: antialiased; }
header { display: flex; align-items: center; gap: 24px; height: 64px; padding: 0 24px; border-bottom: 1px solid var(--line); }
.mark { font-weight: 600; font-size: 17px; letter-spacing: -0.02em; text-decoration: none; }
header nav { display: flex; gap: 20px; }
header nav a { font-size: 13px; text-decoration: none; color: var(--muted); }
header nav a.on { color: var(--ink); }
header nav a:hover { color: var(--ink); }
.grow { flex: 1; }
.btn { display: inline-flex; align-items: center; background: var(--accent); border: 1px solid var(--accent-deep); color: var(--ink); font: 500 13px/20px Inter, system-ui, sans-serif; padding: 7px 14px; border-radius: 8px; text-decoration: none; cursor: pointer; }
.btn:hover { background: #ffe36b; }
main { flex: 1; width: 100%; max-width: 1088px; margin: 0 auto; padding: 40px 24px 72px; }
main.narrow { max-width: 760px; }
h1 { font-size: 24px; line-height: 1.3; font-weight: 500; letter-spacing: -0.01em; margin: 0; }
.lede { color: var(--muted); font-size: 13px; margin: 6px 0 0; }
.meta { font-size: 12px; line-height: 16px; color: var(--faint); }
.panel { border: 1px solid var(--line); border-radius: 10px; background: #fff; }
.inline { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
input { font: 400 14px/20px Inter, system-ui, sans-serif; color: var(--ink); background: #fff; border: 1px solid var(--line-strong); border-radius: 8px; padding: 8px 12px; }
input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th { font-size: 12px; font-weight: 500; color: var(--faint); text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--line); }
td { padding: 12px 14px; border-bottom: 1px solid var(--line); vertical-align: top; }
tr:last-child td { border-bottom: none; }
td.c-name a { font-family: var(--mono); font-size: 13px; color: var(--ink); text-decoration: none; }
td.c-name a:hover { color: var(--accent-deep); }
.tag { display: inline-block; font-size: 12px; line-height: 18px; padding: 0 8px; border-radius: 99px; }
.tag.public { background: var(--marigold-wash); color: var(--marigold-ink); }
.tag.private { background: var(--wash); color: var(--faint); }
.copy { font-family: var(--mono); font-size: 13px; line-height: 20px; background: var(--wash); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; overflow-x: auto; white-space: pre-wrap; word-break: break-all; }
.empty { padding: 40px 14px; }
.empty p { margin: 0; font-weight: 500; }
footer { margin-top: auto; display: flex; gap: 20px; border-top: 1px solid var(--line); padding: 20px 24px; font-size: 13px; color: var(--muted); }
footer a { color: var(--muted); text-decoration: none; }
footer a:hover { color: var(--ink); }
.login-wrap { display: flex; justify-content: center; padding-top: 10vh; }
.card { width: 380px; padding: 28px; display: flex; flex-direction: column; gap: 12px; }
.card h1 { margin: 0; }
.docs h2 { font-size: 20px; font-weight: 500; letter-spacing: -0.01em; margin: 36px 0 8px; }
.docs h2:first-child { margin-top: 0; }
.docs p { margin: 8px 0; }
.docs ul { margin: 8px 0; padding-left: 20px; }
.docs li { margin: 4px 0; }
.docs pre { font-family: var(--mono); font-size: 13px; line-height: 20px; background: var(--wash); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; overflow-x: auto; margin: 12px 0; }
.docs code { font-family: var(--mono); font-size: 13px; }
.docs p code, .docs li code { background: var(--wash); border: 1px solid var(--line); border-radius: 5px; padding: 1px 5px; }
@media (max-width: 640px) {
  header { padding: 0 16px; gap: 16px; }
  main { padding: 24px 16px 48px; }
  footer { flex-wrap: wrap; padding: 16px; }
}
`;

/** Shared shell: top bar naming the product, one centred column, quiet footer. */
function chrome(title: string, body: string, opts: { active?: 'repos' | 'docs'; cta?: boolean } = {}): string {
  const reposLink = opts.active === 'repos' ? '<a class="on" href="/ui">Repos</a>' : '<a href="/ui">Repos</a>';
  const docsLink = opts.active === 'docs' ? '<a class="on" href="/docs">Docs</a>' : '<a href="/docs">Docs</a>';
  // The signed-in dashboard renders its own actions; the button would be noise there.
  const cta = opts.cta === false ? '' : '<span class="btn">Sign in</span>';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Kern</title>
<style>${FONT_FACE}${CSS}</style>
</head>
<body>
<header>
  <a class="mark" href="/">Kern</a>
  <nav>${reposLink}${docsLink}</nav>
  <span class="grow"></span>
  ${cta}
</header>
${body}
<footer>
  <span>&copy; 2026 Kern</span>
  <a href="/docs">Docs</a>
  <a href="/llms.txt">llms.txt</a>
  <a href="/kern/health">status</a>
</footer>
</body>
</html>`;
}

function htmlResponse(page: string, status = 200): Response {
  return new Response(page, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function escapeHtml(s: string): string {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function loginPage(): Response {
  return htmlResponse(chrome('Sign in', `
<main class="narrow">
  <div class="login-wrap">
    <form method="post" action="/ui/login" class="panel card">
      <h1>Sign in</h1>
      <p class="lede" style="margin:0">Paste a Kern token. Admins mint them with <code style="font-family:var(--mono);font-size:13px">POST /kern/tokens</code>; the plaintext is shown once at mint time.</p>
      <input type="password" name="token" placeholder="kern token" autofocus required>
      <button class="btn">Sign in</button>
      <p class="meta" style="margin:0">New here? The <a href="/docs">docs</a> cover minting and scopes.</p>
    </form>
  </div>
</main>`, { cta: false }));
}

export async function dashboard(c: Context<AppEnv>): Promise<Response> {
  const repos = await listRepos(c.env);
  const isAdmin = c.get('token').scope === 'admin';
  const rows = repos
    .map(
      (r) =>
        `<tr><td class="c-name"><a href="/${escapeHtml(r.name)}">${escapeHtml(r.name)}</a></td><td>${r.is_private ? '<span class="tag private">private</span>' : '<span class="tag public">public</span>'}</td><td class="meta">${new Date(r.created_at * 1000).toISOString().slice(0, 10)}</td><td class="meta">${escapeHtml(r.description || '')}</td></tr>`
    )
    .join('\n');
  // Repo creation is an admin act; a write-scoped token has no business
  // minting repositories, so the form only renders for admin.
  const form = isAdmin
    ? `<form method="post" action="/ui/repos" class="inline">
  <input name="name" placeholder="repo name" style="width: 200px" required>
  <input name="description" placeholder="description (optional)" style="width: 320px">
  <button class="btn">Create repo</button>
</form>`
    : '';
  const pubCount = repos.filter((r) => !r.is_private).length;
  const summary = repos.length
    ? `${repos.length} repo${repos.length === 1 ? '' : 's'}, ${pubCount} public`
    : isAdmin
      ? 'Create your first repo below.'
      : 'No repos visible yet.';
  const table = repos.length
    ? `<div class="panel" style="overflow-x:auto"><table>
<tr><th>repo</th><th>visibility</th><th>created</th><th>description</th></tr>
${rows}
</table></div>`
    : `<div class="panel empty"><p>No repos yet</p><p class="lede" style="font-weight:400">${isAdmin ? 'Name it above; storage is created first, the registry entry second.' : 'Public repos are readable by anyone; private ones need a Kern token.'}</p></div>`;
  return htmlResponse(chrome('Repos', `
<main>
  <h1>Repos</h1>
  <p class="lede">${summary}</p>
  ${form ? `<div class="panel" style="padding:16px;margin:20px 0 24px">${form}</div>` : ''}
  ${table}
</main>`, { active: 'repos', cta: false }));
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
  const buf: string[] = [];
  const flushProse = () => {
    if (buf.length) { out.push(`<p>${inline(buf.join(' '))}</p>`); buf.length = 0; }
  };
  let list = false;
  const flushList = () => {
    if (list) { out.push('</ul>'); list = false; }
  };
  let inCode = false;
  const inline = (s: string) =>
    escapeHtml(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const raw of md.split('\n')) {
    if (raw.startsWith('```')) {
      flushProse();
      flushList();
      out.push(inCode ? '</pre>' : '<pre>');
      inCode = !inCode;
      continue;
    }
    if (inCode) { out.push(escapeHtml(raw)); continue; }
    if (raw.startsWith('## ')) { flushProse(); flushList(); out.push(`<h2>${inline(raw.slice(3))}</h2>`); continue; }
    if (raw.startsWith('# ')) { flushProse(); flushList(); out.push(`<h1>${inline(raw.slice(2))}</h1>`); continue; }
    if (raw.startsWith('- ')) {
      flushProse();
      if (!list) { out.push('<ul>'); list = true; }
      out.push(`<li>${inline(raw.slice(2))}</li>`);
      continue;
    }
    if (raw.trim()) buf.push(raw.trim());
    else { flushProse(); flushList(); }
  }
  flushProse();
  flushList();
  if (inCode) out.push('</pre>');
  return out.join('\n');
}



export function docsPage(): Response {
  return htmlResponse(chrome('Docs', `
<main class="narrow">
  <div class="docs">${mdToHtml(docsMarkdown())}</div>
</main>`, { active: 'docs' }));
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
    ? '<p class="lede" style="font-weight:400">Reads need a Kern token.</p>'
    : '<p class="lede" style="font-weight:400">Anyone can clone or fetch this repo; pushes still need a write token.</p>';
  return htmlResponse(chrome(repo.name, `
<main class="narrow">
  <h1 style="font-family:var(--mono);font-size:20px">${escapeHtml(repo.name)}</h1>
  <p class="lede">${repo.is_private ? '<span class="tag private">private</span>' : '<span class="tag public">public</span>'} &middot; created ${new Date(repo.created_at * 1000).toISOString().slice(0, 10)}</p>
  ${repo.description ? `<p style="margin:16px 0 0">${escapeHtml(repo.description)}</p>` : ''}
  <div class="panel" style="padding:16px;margin:24px 0">
    <p class="meta" style="margin:0 0 8px">Clone</p>
    <div class="copy">${escapeHtml(clone)}</div>
  </div>
  ${vis}
</main>`, { cta: !token }));
}

function notFoundPage(): Response {
  return htmlResponse(chrome('Not found', `
<main class="narrow">
  <div class="panel empty"><p>No repo by that name</p><p class="lede" style="font-weight:400">It does not exist, or it is private. Private repos answer this same page to anonymous visitors.</p></div>
</main>`), 404);
}
