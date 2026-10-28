/**
 * Kern's worker environment. Every runtime capability is a binding here so the
 * worker itself stays stateless: swap the binding, not the code. ADMIN_TOKEN
 * is set with `wrangler secret put ADMIN_TOKEN` and is never committed.
 */
export interface Env {
  /** Forge bookkeeping: repos, tokens, audit log. Git content never lands here. */
  DB: D1Database;
  /**
   * Cloudflare Artifacts binding. Undefined until Artifacts beta access is
   * enabled on the account. Every consumer must treat absence as a readable
   * error; a bare `env.ARTIFACTS.foo` TypeError on first deploy is exactly
   * the failure mode we do not want to debug from a chat window.
   */
  ARTIFACTS?: ArtifactsBinding;
  /** The single admin credential that mints tokens and creates repos. */
  ADMIN_TOKEN: string;
}

/**
 * Minimal structural types for the Artifacts binding. Cloudflare ships a real
 * SDK type; these pin Kern to the documented surface (create / get /
 * repo.createToken with scoped, expiring tokens) so the code typechecks
 * standalone. Verify against developers.cloudflare.com/artifacts before first
 * deploy and adjust here if the beta renamed anything.
 */
export interface ArtifactsRepoHandle {
  /** Scope and TTL in seconds; Artifacts enforces expiry server-side. */
  createToken(scope: 'read' | 'write', ttlSeconds: number): Promise<{ plaintext: string }>;
}

export interface ArtifactsBinding {
  /** Creates the repo and returns its HTTPS git remote plus initial token. */
  create(name: string): Promise<{ remote: string; repo: ArtifactsRepoHandle }>;
  /** Returns null for a repo this namespace does not hold. */
  get(name: string): Promise<{ remote: string; repo: ArtifactsRepoHandle } | null>;
}
