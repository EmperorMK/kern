# AGENTS.md — Kern

Kern is a single-owner git forge that runs entirely on Cloudflare's developer
platform. It exists because GitHub suspended two of Trey's accounts in two
days; its reason for being is that no third party can switch it off. The owner
is the only user; everything is private by default.

## Ground rules

- **Never push Kern anywhere on GitHub.** Kern hosts git itself; it is
  GitHub-independent by design. It lives in `/workspace/development/kern` and
  deploys straight to Cloudflare with wrangler.
- **Language is TypeScript**, strict mode. Kern runs where Cloudflare's native
  bindings (Artifacts, Durable Objects, D1) are TypeScript-first.
- **Comments explain why, never restate what.** A comment earns its line by
  carrying a constraint, a protocol detail, or a trade-off the code cannot
  say. No narration comments ("increment counter"), no section decorations.
- **Gitflare is a reference, not a source.** Design and file-splitting follow
  gitflare (mdhruvil/gitflare, MIT, archived 2026-10-09); no code is copied
  from it. The architecture page is the design record.

## Architecture in one line

An edge Worker (auth + UI + an authenticated git gateway) in front of a
swappable storage engine. The engine interface is the seam; today the engine
is Cloudflare Artifacts (Plan A), and the fallback is a Durable-Object git
engine written from the same blueprint Gitflare proved (Plan B). D1 holds
bookkeeping only: repos, tokens, audit log.

## Layout

- `src/index.ts` — worker entry; route wiring only, no logic
- `src/git.ts` — Git Smart HTTP gateway; streams bytes, parses no protocol
- `src/auth.ts` — token resolution (Bearer, git Basic, UI cookie)
- `src/db.ts` — D1 access: repos, tokens, audit
- `src/engine/` — `types.ts` is the seam; `artifacts.ts` is Plan A
- `schema.sql` — D1 schema, applied with `npm run d1:schema`
- `wrangler.jsonc` — deploy config; deploy lives in Trey's Cloudflare account

## Pending before first deploy

1. Artifacts beta access enabled on the Cloudflare account (dashboard).
2. `wrangler d1 create kern` → paste `database_id` into `wrangler.jsonc`.
3. `npm run d1:schema`, then `wrangler secret put ADMIN_TOKEN`.
4. Confirm the Artifacts binding surface (create/get/createToken) against the
   live docs and adjust `src/env.ts` if the beta renamed anything.
