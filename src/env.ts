/**
 * Kern's worker environment: the bindings this deployment is wired with.
 * REPOS holds one Durable Object per repository (the git object stores) and
 * REGISTRY holds the bookkeeping DO; ADMIN_TOKEN is the bootstrap credential
 * minted outside both.
 */
export interface Env {
  REPOS: DurableObjectNamespace;
  REGISTRY: DurableObjectNamespace;
  ADMIN_TOKEN: string;
  /** Static files from public/, served under /assets/: the landing page's fonts and images. */
  ASSETS: Fetcher;
}
