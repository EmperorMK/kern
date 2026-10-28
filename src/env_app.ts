import type { Env } from './env';
import type { RepoRow, TokenRow } from './db';

/** Hono generics: what routes read from the environment and what middleware sets. */
export type AppEnv = { Bindings: Env; Variables: { token: TokenRow; repo: RepoRow } };
