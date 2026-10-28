import type { ArtifactsBinding } from '../env';
import type { EngineRepo, EngineScope, GitEngine } from './types';

/**
 * Plan A engine: Cloudflare Artifacts.
 *
 * Kern deliberately implements no git protocol here. Artifacts speaks Smart
 * HTTP natively, so this engine's whole job is to hold the remote URL and
 * mint short-lived credentials. Kern keeps no long-lived engine token in D1:
 * `create()`'s initial token is used transiently, and every later git hop
 * calls issueToken, so a database dump never carries a working credential.
 */
export const ENGINE_TOKEN_TTL_SECONDS = 300;

export class ArtifactsEngine implements GitEngine {
  constructor(private readonly binding: ArtifactsBinding) {}

  async create(name: string): Promise<EngineRepo> {
    const { remote } = await this.binding.create(name);
    return { name, remote };
  }

  async get(name: string): Promise<EngineRepo | null> {
    const handle = await this.binding.get(name);
    return handle ? { name, remote: handle.remote } : null;
  }

  async issueToken(name: string, scope: EngineScope, ttlSeconds = ENGINE_TOKEN_TTL_SECONDS): Promise<string> {
    const handle = await this.binding.get(name);
    if (!handle) {
      throw new Error(`engine has no repo named ${name}`);
    }
    const { plaintext } = await handle.repo.createToken(scope, ttlSeconds);
    return plaintext;
  }
}
