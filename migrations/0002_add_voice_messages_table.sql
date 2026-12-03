-- Migration number: 0002 	 2026-12-03T00:00:00.000Z
-- Keep in sync with src/endpoints/voiceMessages/schema.ts (the Worker also
-- creates this table itself on first use, so deploys need no manual step).
CREATE TABLE IF NOT EXISTS voice_messages (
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
);

CREATE INDEX IF NOT EXISTS idx_voice_messages_status_created
    ON voice_messages (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_voice_messages_site_created
    ON voice_messages (site, created_at DESC);
