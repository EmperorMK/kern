/**
 * Kern's worker environment: the bindings this deployment is wired with.
 * DB holds the registry and audit log; REPOS holds one Durable Object per
 * repository (the actual git object stores); ADMIN_TOKEN is the bootstrap
 * credential minted outside D1.
 */
export interface Env {
  DB: D1Database;
  REPOS: DurableObjectNamespace;
  ADMIN_TOKEN: string;
}
