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

Deploy happens in the owner's Cloudflare account via the API: upload the
service-worker bundle (scripts/build-sw.sh, dist/index.sw.js), set the
ADMIN_TOKEN secret, attach the custom domain. The SW bundle is the deployable
artifact: the upload path available here sends JS parts with a Content-Type
the Cloudflare API parses as CommonJS, which rejects the ES-module bundle, and
the SW format needs no module content type. `npm run typecheck` gates every
change; `npm run test` runs the engine end-to-end against real git.
