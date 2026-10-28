# Kern

Kern is a single-owner git forge running on Cloudflare Workers. Every repo is
born private; publishing is an explicit act. Nothing here ever goes to GitHub
or any external git host.

## Ground rules

- TypeScript, strict. Comments explain why, never what; if a comment restates
  the code, delete it.
- Gitflare (github.com/mdhruvil/gitflare, MIT) was studied as architectural
  reference only. No code was copied from it, and none should be.
- The engine seam (`Engine` in src/engine/index.ts) is the swap point for
  storage. The current engine is KernRepo Durable Objects, one per repository,
  with the git Smart HTTP protocol (v0) implemented in src/engine/. The
  Artifacts-based Plan A was shelved before deploy; if storage ever needs to
  move again, it moves behind that seam.
- No new runtime dependency lands without a stated reason in its own right.

## Layout

- src/index.ts routing; src/auth.ts credentials; src/db.ts registry client
  (the bookkeeping lives in the KernRegistry Durable Object, src/registry.ts);
  src/git.ts Smart HTTP gateway; src/ui.ts server-rendered pages.
- src/engine/ is the git brain: store (seam), packline (pkt-line codec),
  packio (packfile read/write), gitprotocol (v0 advertisement, upload-pack,
  receive-pack), dostore/do (Durable Object storage). memstore.ts backs the
  standalone test harness (test/standalone.ts), which runs real git against
  the engine on a plain Node HTTP server before anything deploys.

## Deploy

Deploy runs wrangler from the machine holding the forge's Cloudflare identity,
authenticating with the OAuth device flow (`wrangler login --device`); the
owner approves the device code in a browser and the token is cached in the
wrangler config. `npm run build` emits dist/index.mjs (ES modules; wrangler
stamps the module part correctly, which the raw Cloudflare API path could not:
every available non-wrangler upload route sends application/javascript, which
Cloudflare parses as CommonJS, so module bundles must go through wrangler or
curl). `npm run deploy` uploads dist/index.mjs, applies the Durable Object
migrations from wrangler.jsonc and attaches kern.auxlo.xyz. The admin token is
a secret, not a var: `wrangler secret put ADMIN_TOKEN`. Nothing is ever pushed
to a remote; the repository has none. `npm run typecheck` gates every change;
`npm run test` runs the engine end-to-end against real git.

## Docs

`docsMarkdown()` in src/ui.ts is the single source for the documentation:
GET /docs renders it as HTML for people, GET /llms.txt and
GET /docs?format=md serve the same text as markdown for agents. Edit the
markdown string, never the rendered output.
