/**
 * The engine seam. Everything above this line (auth, UI, git gateway, mirror
 * rules) must stay engine-agnostic so that falling back from managed
 * Artifacts to a self-hosted Durable-Object engine is a constructor change,
 * not a refactor.
 */
export interface EngineRepo {
  name: string;
  /** HTTPS git remote the edge proxies Smart HTTP traffic to. */
  remote: string;
}

export type EngineScope = 'read' | 'write';

export interface GitEngine {
  create(name: string): Promise<EngineRepo>;
  get(name: string): Promise<EngineRepo | null>;
  /**
   * Mints a short-lived credential the edge presents to the engine for one
   * git exchange. Lifetimes belong to the engine's threat model, not the
   * caller's, which is why the TTL is passed in and defaulted inside.
   */
  issueToken(name: string, scope: EngineScope, ttlSeconds: number): Promise<string>;
}
