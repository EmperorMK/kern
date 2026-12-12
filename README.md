![Kern](public/assets/kern-wordmark.jpg)

# Kern

Single-owner git forge running on Cloudflare Workers and Durable Objects.
Repositories are born private, Smart HTTP v0 runs in per-repo Durable Objects, and nothing leaves for an external host.

## Contents

- [Deploy & Build](#deploy--build)
- [Authentication & Scopes](#authentication--scopes)
- [HTTP & Git Endpoints](#http--git-endpoints)
- [Git Protocol & Storage](#git-protocol--storage)
- [Error Responses](#error-responses)
- [Architecture](#architecture)
- [Testing](#testing)

---

## Deploy & Build

You need a Cloudflare account, Wrangler, and Node.js.

```sh
npm install
npm run build

export ADMIN_TOKEN=$(openssl rand -hex 32)
printf '%s' "$ADMIN_TOKEN" | wrangler secret put ADMIN_TOKEN

wrangler deploy
```

<br>

The Worker deploys to `https://<worker>.<account>.workers.dev` by default (`workers_dev: true` in `wrangler.jsonc`). To bind a custom domain, add a route in `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "git.example.com", "custom_domain": true }]
```

<br>

### Scripts & Worker Bindings

| Command | Script | Purpose |
| :--- | :--- | :--- |
| `npm run build` | `esbuild src/index.ts ... --format=esm` | Bundles ESM worker to `dist/index.mjs` |
| `npm run build:sw` | `bash scripts/build-sw.sh` | Bundles IIFE service-worker artifact to `dist/index.sw.js` |
| `npm run deploy` | `wrangler deploy` | Deploys Worker, assets, and DO SQLite migrations (`v1`) |
| `npm run typecheck` | `tsc --noEmit` | Strict TypeScript check against `@cloudflare/workers-types` |
| `npm run test` | `bash test/run.sh` | Runs end-to-end `git` suite against `MemStore` harness |

<br>

| Binding | Type | Role |
| :--- | :--- | :--- |
| `REPOS` | Durable Object (`KernRepo`) | One SQLite-backed DO instance per repository |
| `REGISTRY` | Durable Object (`KernRegistry`) | Singleton DO storing repos, token hashes, and audit log |
| `ADMIN_TOKEN` | Worker Secret | Bootstrap admin credential matched as HTTP Basic password |
| `ASSETS` | Static Assets (`./public`) | Serves static fonts and images under `/assets/*` |

---

## Authentication & Scopes

All routes resolve credentials through `resolveToken` in `src/auth.ts`. Tokens are generated as `kern_` followed by 64 hex characters and stored only as SHA-256 hashes in `KernRegistry`.

### Credential Surfaces

| Surface | Header / Cookie | Accepted Credentials | Notes |
| :--- | :--- | :--- | :--- |
| API Bearer | `Authorization: Bearer <token>` | Minted registry tokens only | `ADMIN_TOKEN` does not authenticate via Bearer |
| HTTP Basic | `Authorization: Basic ...` | `ADMIN_TOKEN` or minted token as password | Username is accepted and ignored (`admin`, `me`, etc.) |
| Web UI Session | `kern_session` cookie | Minted registry tokens via `POST /ui/login` | `HttpOnly; Secure; SameSite=Strict; Path=/` |

<br>

### Scopes & Defaults

| Setting | Value / Behavior | Source |
| :--- | :--- | :--- |
| Scope hierarchy | `admin` covers `write`; `write` covers `read` | `src/db.ts` (`scopeCovers`) |
| Default token scope | `write` (used when omitted or not `read` / `admin`) | `src/index.ts` (`POST /kern/tokens`) |
| Default token TTL | `null` (no expiry; pass `ttl` in seconds to expire) | `src/index.ts`, `src/db.ts` |
| Default repo visibility | Private (`is_private = 1`) at creation | `src/registry.ts` (`createRepo`) |
| Public repo read-through | Anonymous `info/refs`, `git-upload-pack`, and `/:repo` page | `src/auth.ts` (`requireGitRead`), `src/ui.ts` |

<br>

> **Note:** `/ui/login` validates against `lookupToken` in `KernRegistry` and does not accept the raw `ADMIN_TOKEN` secret. Mint an `admin`-scoped token first with `ADMIN_TOKEN` to sign in via the browser UI.

---

## HTTP & Git Endpoints

### Machine API (`/kern/*`)

| Method & Path | Scope | Request Body | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET /kern/health` | None | — | `200` `{ ok: true, engine: "durable-objects" \| "unconfigured" }` |
| `POST /kern/repos` | `admin` | `{ name, description? }` (`description` max 200 chars) | `201` `{ name, clone_url: "/<name>.git" }` |
| `PATCH /kern/repos/:name` | `admin` | `{ is_private: boolean }` | `200` updated `RepoRow` |
| `POST /kern/tokens` | `admin` | `{ name?, scope?, ttl? }` (`name` max 100 chars, `ttl` sec) | `201` `{ id, scope, expires_at, token }` (plaintext shown once) |
| `GET /kern/tokens` | `admin` | — | `200` `TokenRow[]` ordered by `created_at DESC` |
| `DELETE /kern/tokens/:id` | `admin` | — | `200` `{ revoked: "<id>" }` |

<br>

Repository names must match `/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/`.

<br>

### Git Smart HTTP

| Method & Path | Scope | Purpose | Audited Action |
| :--- | :--- | :--- | :--- |
| `GET /:repo/info/refs?service=git-upload-pack` | `read` or public repo | Ref & capability advertisement | `git:info-refs` |
| `GET /:repo/info/refs?service=git-receive-pack` | `write` | Push ref & capability advertisement | `git:info-refs` |
| `POST /:repo/git-upload-pack` | `read` or public repo | Stateless fetch / clone pack negotiation | — |
| `POST /:repo/git-receive-pack` | `write` | Packfile ingest & ref update | `git:push` |

<br>

An optional `.git` suffix on `:repo` is stripped on Git Smart HTTP routes and `GET /:repo`.

<br>

### Web UI & Documentation

| Method & Path | Scope | Purpose |
| :--- | :--- | :--- |
| `GET /` | None | Static landing page (`src/landing.html`) |
| `GET /ui` | Any live token | Repo list dashboard (`admin` also sees create-repo form); login form if unauthenticated |
| `POST /ui/login` | None | Validates form `token` in registry, sets `kern_session`, redirects `303` to `/ui` |
| `POST /ui/repos` | `admin` | Form handler (`name`, `description`), creates DO then registry row, redirects `303` to `/ui` |
| `GET /docs` | None | HTML documentation; returns Markdown if `?format=md` or `Accept: text/markdown` |
| `GET /llms.txt` | None | Raw Markdown documentation (`text/markdown; charset=utf-8`) |
| `GET /:repo` | Public or any live token | Repository metadata & clone command; `404` for missing or unauthenticated private repos |
| `GET /assets/*` | None | Static files from `public/assets/` via `ASSETS` binding |

<br>

### Day-to-Day Examples

Create a private repository and mint a write token using `ADMIN_TOKEN`:

```sh
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \
  -d '{"name":"myrepo","description":"private project"}' \
  https://<host>/kern/repos

curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \
  -d '{"name":"me","scope":"write"}' \
  https://<host>/kern/tokens
```

<br>

Clone, push, or publish a repository:

```sh
git clone https://me:<token>@<host>/myrepo.git

# make a repository public for anonymous clones (pushes still require a write token)
curl -X PATCH -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \
  -d '{"is_private":false}' \
  https://<host>/kern/repos/myrepo
```

---

## Git Protocol & Storage

Kern implements Git Smart HTTP protocol v0 directly in `src/engine/`. The `Git-Protocol` header is stripped in `src/engine/index.ts` so v2 clients fall back to v0 cleanly.

### Protocol & Engine Limits

| Property | Value / Behavior | Source |
| :--- | :--- | :--- |
| Wire protocol | Smart HTTP v0 stateless RPC (`Git-Protocol` header dropped) | `src/engine/index.ts`, `src/engine/gitprotocol.ts` |
| Advertised capabilities (`upload-pack`) | `agent=kern/1` (`symref=HEAD:<head>` when HEAD resolves or unborn) | `src/engine/gitprotocol.ts` |
| Advertised capabilities (`receive-pack`) | `report-status delete-refs agent=kern/1` | `src/engine/gitprotocol.ts` |
| Packfile version | Reads v2 & v3 (`OFS_DELTA`, `REF_DELTA`, thin-pack bases); writes v2 | `src/engine/packio.ts` |
| Outgoing compression | Whole objects deflated with `pako` (level 6), no delta compression | `src/engine/packio.ts` |
| Push request cap | `64 MiB` (`67108864` bytes) buffered per request | `src/engine/do.ts` |
| SQLite blob chunk size | `512 KiB` (`524288` bytes) per chunk row | `src/engine/dostore.ts` |
| Default `HEAD` target | `refs/heads/main` (empty repos advertise `0000... capabilities^{}`) | `src/engine/dostore.ts`, `src/engine/gitprotocol.ts` |
| Submodule entries | Mode `160000` (gitlink) skipped during `objectClosure` traversal | `src/engine/gitprotocol.ts` |
| Unsupported protocol features | `side-band`, `multi_ack`, `shallow` / `deepen`, outgoing `ofs-delta` | `src/engine/gitprotocol.ts` |

<br>

### Durable Object SQLite Schema

| Durable Object | Table | Columns |
| :--- | :--- | :--- |
| `KernRegistry` | `repos` | `name` (PK), `description`, `is_private`, `created_at` |
| `KernRegistry` | `tokens` | `id` (PK), `token_hash` (indexed), `name`, `scope`, `created_at`, `expires_at`, `revoked_at` |
| `KernRegistry` | `audit_log` | `id` (PK), `at` (indexed), `action`, `detail` |
| `KernRepo` (per repo) | `objects` | `sha` (PK), `type`, `size` |
| `KernRepo` (per repo) | `chunks` | `sha`, `seq`, `data` (`BLOB`, PK `(sha, seq)`) |
| `KernRepo` (per repo) | `refs` | `name` (PK), `sha` |
| `KernRepo` (per repo) | `meta` | `key` (PK), `value` |

---

## Error Responses

| Status | Condition | Surface |
| :--- | :--- | :--- |
| `400` | Invalid repo name, non-boolean `is_private`, or unsupported `service` query param | API, UI form, Git `info/refs` |
| `401` | Missing/invalid token or anonymous access to private or nonexistent repo (`WWW-Authenticate: Basic realm="Kern"`) | API, Git Smart HTTP |
| `403` | Token authenticated but lacks `write` scope for `git-receive-pack` | Git Smart HTTP |
| `404` | Missing repo (authenticated git), nonexistent/revoked repo or token (`PATCH`/`DELETE`), missing or unauthenticated private `/:repo` page | API, Git Smart HTTP, UI |
| `405` | Non-`POST` request sent directly to `KernRegistry` DO | `KernRegistry` DO |
| `409` | Repository name already exists | `POST /kern/repos`, `POST /ui/repos` |
| `413` | Push packfile body exceeds `64 MiB` (`pack too large for this server`) | `KernRepo` DO |
| `500` | Unhandled pack parse, checksum, delta, or pkt-line framing error | `KernRepo` DO |
| `502` | Engine creation failed (`REPOS` binding missing or DO `/init` error) | `POST /kern/repos`, `POST /ui/repos` |

---

## Architecture

### Worker Gateway & Auth

- `src/index.ts` and `src/git.ts` route machine API, Git Smart HTTP, and UI traffic while keeping `401` vs `404` uniform for anonymous callers so private repo names stay undisclosed.
- `src/auth.ts` normalizes Bearer headers, Basic passwords, and `kern_session` cookies into one `TokenRow` principal and enforces nested `read`/`write`/`admin` scopes.

<br>

### Registry (`KernRegistry` DO)

- `src/registry.ts` persists repository metadata, SHA-256 token hashes, and best-effort audit events (`repo:create`, `repo:visibility`, `token:mint`, `git:info-refs`, `git:push`) in DO SQLite.
- `src/db.ts` provides the typed RPC client (`POST { op, args }`) and ensures storage creation precedes registry writes on repo creation.

<br>

### Git Engine & Storage (`KernRepo` DO)

- `src/engine/index.ts` exposes the `Engine` seam and routes per-repo requests to `KernRepo` (`src/engine/do.ts`), isolating each repo's SQLite writes and dropping `Git-Protocol` v2 negotiation.
- `src/engine/gitprotocol.ts`, `packio.ts`, and `packline.ts` implement pkt-line framing, v0 ref/pack exchange, delta resolution, and whole-object zlib packing over the `GitStore` seam (`DoStore` in prod, `MemStore` in tests).

<br>

### Server-Rendered UI & Docs

- `src/ui.ts` renders the token login page, admin repo creation dashboard, public/authenticated repo pages, and single-source Markdown documentation (`/docs` HTML/Markdown and `/llms.txt`).
- `src/landing.ts` serves `src/landing.html` at `/` while static fonts and images in `public/assets/` are served via the `ASSETS` binding.

<br>

### File Layout

| Path | Responsibility |
| :--- | :--- |
| `src/index.ts` | Hono router, API endpoints, DO exports (`KernRepo`, `KernRegistry`) |
| `src/auth.ts` | Token resolution (`Bearer`, `Basic`, cookie) and scope/read-through middleware |
| `src/db.ts` | `KernRegistry` client, SHA-256 hashing, token mint/lookup/revoke, best-effort audit |
| `src/registry.ts` | `KernRegistry` Durable Object and SQLite schema |
| `src/git.ts` | Git Smart HTTP handler and `.git` suffix normalization |
| `src/ui.ts` | Server-rendered UI pages, `docsMarkdown()` source, and `mdToHtml` renderer |
| `src/landing.ts`, `src/landing.html` | Landing page response and markup |
| `src/env.ts`, `src/env_app.ts`, `src/types.d.ts` | Worker `Env` bindings, Hono context types, `.html` module declaration |
| `src/engine/index.ts`, `src/engine/store.ts` | `Engine` and `GitStore` seams, SHA-1 helper |
| `src/engine/do.ts`, `src/engine/dostore.ts` | `KernRepo` DO (`64 MiB` cap) and `512 KiB` chunked SQLite object store |
| `src/engine/memstore.ts` | In-memory `GitStore` for local testing |
| `src/engine/gitprotocol.ts` | Smart HTTP v0 advertisement, `upload-pack`, `receive-pack`, `objectClosure` |
| `src/engine/packio.ts`, `src/engine/packline.ts` | Packfile v2/v3 parser, delta applier, packfile writer, pkt-line codec |
| `public/assets/` | Static fonts and images served at `/assets/*` |
| `scripts/build-sw.sh` | IIFE service-worker bundle build script |
| `test/standalone.ts`, `test/run.sh` | Local Node HTTP harness (`127.0.0.1:18231`) and `git` CLI end-to-end test |

---

## Testing

`npm run typecheck` validates strict TypeScript compilation against `@cloudflare/workers-types`.

`npm run test` executes `test/run.sh`, which bundles `test/standalone.ts` (a plain Node HTTP server wrapping `MemStore` on `127.0.0.1:18231` without auth) and drives the real `git` CLI through:

1. Cloning an empty repository (verifies unborn `HEAD` and `capabilities^{}` advertisement).
2. Pushing `main` containing text, compressible bulk (`seq 1 4000`), and `300 KB` random binary data.
3. Cloning back to a fresh directory and running `diff -r --exclude=.git`.
4. Pushing a second commit and running `git pull` in the clone (incremental fetch negotiation).
5. Pushing a `side` branch and deleting it via `git push ... :side`.
