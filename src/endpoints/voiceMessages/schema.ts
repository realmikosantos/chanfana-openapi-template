import type { MiddlewareHandler } from "hono";

// Same statements as migrations/0002_add_voice_messages_table.sql. Running
// them at startup means a fresh deploy (dashboard import, Deploy button) works
// without anyone applying migrations by hand. All are idempotent.
const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS voice_messages (
		id TEXT PRIMARY KEY NOT NULL,
		created_at TEXT NOT NULL,
		name TEXT,
		email TEXT,
		note TEXT,
		page_url TEXT,
		duration_seconds REAL,
		mime_type TEXT NOT NULL,
		size_bytes INTEGER NOT NULL,
		audio_key TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'new',
		user_agent TEXT,
		country TEXT,
		site TEXT,
		placement TEXT
	)`,
	"CREATE INDEX IF NOT EXISTS idx_voice_messages_status_created ON voice_messages (status, created_at DESC)",
	"CREATE INDEX IF NOT EXISTS idx_voice_messages_site_created ON voice_messages (site, created_at DESC)",
];

let ready: Promise<void> | null = null;

/** Ensures the voice_messages table exists (once per Worker instance). */
export const ensureVoiceSchema: MiddlewareHandler<{ Bindings: Env }> = async (
	c,
	next,
) => {
	if (!ready) {
		ready = c.env.DB.batch(SCHEMA.map((sql) => c.env.DB.prepare(sql)))
			.then(() => undefined)
			.catch((err) => {
				ready = null; // retry on the next request
				throw err;
			});
	}
	await ready;
	await next();
};
