import type { Context } from 'hono';
import type { Env } from './env';
import type { TokenRow } from './db';

/** The env/variables shape Hono handlers see in this worker: the platform bindings plus what handlers read from the context. */
export type AppEnv = { Bindings: Env; Variables: { token: TokenRow; repo: { name: string } } };

export type Ctx = Context<AppEnv>;
