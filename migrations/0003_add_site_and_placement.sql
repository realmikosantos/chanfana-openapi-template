-- Migration number: 0003 	 2026-12-03T00:00:00.000Z
-- Which website (and where on it) a voice message came from.
ALTER TABLE voice_messages ADD COLUMN site TEXT;
ALTER TABLE voice_messages ADD COLUMN placement TEXT;

CREATE INDEX IF NOT EXISTS idx_voice_messages_site_created
    ON voice_messages (site, created_at DESC);
