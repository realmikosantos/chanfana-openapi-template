import type { Context } from "hono";

export type AppContext = Context<{ Bindings: Env }>;
export type HandleArgs = [AppContext];

declare global {
	namespace Cloudflare {
		interface Env {
			/** Secret: bearer token for the admin inbox (`wrangler secret put ADMIN_TOKEN`). */
			ADMIN_TOKEN?: string;
		}
	}
}
