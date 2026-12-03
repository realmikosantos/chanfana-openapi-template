import { z } from "zod";

export const VOICE_MESSAGE_STATUSES = ["new", "read", "archived"] as const;
export const voiceMessageStatus = z.enum(VOICE_MESSAGE_STATUSES);

/** Hard cap on uploaded audio size (bytes). ~20 MB is ~10 min of Opus audio. */
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export const voiceMessage = z.object({
	id: z.string(),
	created_at: z.string().datetime(),
	name: z.string().nullable(),
	email: z.string().nullable(),
	note: z.string().nullable(),
	page_url: z.string().nullable(),
	duration_seconds: z.number().nullable(),
	mime_type: z.string(),
	size_bytes: z.number().int(),
	status: voiceMessageStatus,
	user_agent: z.string().nullable(),
	country: z.string().nullable(),
	site: z.string().nullable().describe("Website the message came from, e.g. podwires"),
	placement: z.string().nullable().describe("Where on the site, e.g. post-footer"),
});

export type VoiceMessage = z.infer<typeof voiceMessage>;

export type VoiceMessageRow = VoiceMessage & { audio_key: string };

/** Strip internal-only columns before returning a row from the API. */
export function serializeVoiceMessage(row: VoiceMessageRow): VoiceMessage {
	const { audio_key: _audioKey, ...rest } = row;
	return rest;
}

/** Audio container types the recorder can produce across browsers. */
const ALLOWED_MIME_PREFIXES = ["audio/", "video/webm", "video/mp4"];

export function normalizeMimeType(raw: string): string | null {
	const mime = raw.split(";")[0].trim().toLowerCase();
	if (!mime) return null;
	return ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p)) ? mime : null;
}

export function extensionForMime(mime: string): string {
	if (mime.includes("webm")) return "webm";
	if (mime.includes("ogg")) return "ogg";
	if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac"))
		return "m4a";
	if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
	if (mime.includes("wav")) return "wav";
	return "bin";
}

const KEY_PATTERN = /^[a-z0-9][a-z0-9._/-]{0,63}$/;

/** Normalise a site/placement key: lowercase, limited charset, max 64 chars. */
export function normalizeKey(raw: string | null): string | null {
	if (!raw) return null;
	const key = raw.trim().toLowerCase().replace(/\s+/g, "-");
	return KEY_PATTERN.test(key) ? key : null;
}

/** Fallback site key from the page URL: hostname without "www.". */
export function siteFromPageUrl(pageUrl: string | null): string | null {
	if (!pageUrl) return null;
	try {
		return normalizeKey(new URL(pageUrl).hostname.replace(/^www\./, ""));
	} catch {
		return null;
	}
}
