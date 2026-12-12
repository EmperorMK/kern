# Kern

A single-owner git forge that runs on Cloudflare Workers. Every repository is
private from birth; publishing is an explicit act. Kern implements git's Smart
HTTP protocol itself, so clones and pushes are one hop from the Worker to the
Durable Object that stores that repository - no external git host involved.

## Deploy your own

You need a Cloudflare account and Node.js.

```sh
npm install
npm run build

# one admin credential per deployment; it is the only bootstrap secret
export ADMIN_TOKEN=$(openssl rand -hex 32)
printf '%s' "$ADMIN_TOKEN" | wrangler secret put ADMIN_TOKEN

wrangler deploy
```

That is the whole install. The Worker lands on
`https://<worker>.<account>.workers.dev`; open `/` for the landing page,
`/ui` to sign in with the admin token, and `/docs` (or `/llms.txt`) for the
full documentation.

To use your own domain, add a route in `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "git.example.com", "custom_domain": true }],
```

### Day to day

- Create a repository: `/ui` after signing in, or
  `curl -u admin:$ADMIN_TOKEN -d '{"name":"myrepo"}' https://<host>/kern/repos`
- Mint a git token: `curl -u admin:$ADMIN_TOKEN -d '{"name":"me","scope":"write"}' https://<host>/kern/tokens`
- Clone: `git clone https://me:<token>@<host>/myrepo.git`
- Health: `curl https://<host>/kern/health`

Each deployment is independent: its own Durable Objects, its own tokens,
its own data. There is no signup and no multitenancy - one owner per instance.

## Layout

- `src/index.ts` - routing
- `src/auth.ts` - credentials and scopes
- `src/db.ts` / `src/registry.ts` - bookkeeping (KernRegistry Durable Object)
- `src/git.ts` - Smart HTTP gateway
- `src/engine/` - git protocol, pack handling, storage seam (KernRepo DO per repo)
- `src/ui.ts` - server-rendered pages and the documentation source
- `public/assets/` - static files served at `/assets/*`

`npm run typecheck` and `npm run test` before anything ships.
