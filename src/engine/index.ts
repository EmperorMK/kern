import type { Env } from '../env';
import type { GitEngine } from './types';
import { ArtifactsEngine } from './artifacts';

/**
 * Plan A until it isn't. Artifacts is the only implemented engine; the Plan B
 * Durable-Object engine plugs in here without any caller changing, which is
 * the entire reason GitEngine exists. Missing beta access is an explicit,
 * readable error: whoever hits it should know the fix is a dashboard toggle,
 * not a bug report.
 */
export function engineFor(env: Env): GitEngine {
  if (!env.ARTIFACTS) {
    throw new Error(
      'Kern storage engine unavailable: Artifacts beta access is not enabled on this Cloudflare account yet. Enable it in the dashboard, then redeploy.'
    );
  }
  return new ArtifactsEngine(env.ARTIFACTS);
}
