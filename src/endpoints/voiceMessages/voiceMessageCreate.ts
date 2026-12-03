import { ApiException, InputValidationException, OpenAPIRoute } from "chanfana";
import { z } from "zod";
import type { AppContext } from "../../types";
import {
	MAX_AUDIO_BYTES,
	extensionForMime,
	normalizeKey,
	normalizeMimeType,
	serializeVoiceMessage,
	siteFromPageUrl,
	voiceMessage,
	type VoiceMessageRow,
} from "./base";

class PayloadTooLargeException extends ApiException {
	status = 413;
	code = 7413;
	default_message = "Recording is too large";
}

const emailSchema = z.string().trim().email().max(254);

function textField(form: FormData, key: string, max: number): string | null {
	const value = form.get(key);
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (trimmed.length > max) {
		throw new InputValidationException(
			`"${key}" must be at most ${max} characters`,
			[key],
		);
	}
	return trimmed;
}

export class VoiceMessageCreate extends OpenAPIRoute {
	schema = {
		tags: ["Voice Messages (public)"],
		summary: "Leave a voice message",
		description:
			"Public endpoint used by the recorder page and widget. Accepts the recording as multipart/form-data.",
		request: {
			body: {
				content: {
					"multipart/form-data": {
						schema: z.object({
							audio: z
								.any()
								.openapi({ type: "string", format: "binary" })
								.describe("The recording (audio/webm, audio/mp4, audio/ogg, ...)"),
							duration: z.number().optional().describe("Length in seconds"),
							name: z.string().max(100).optional(),
							email: z.string().email().optional(),
							note: z.string().max(1000).optional(),
							page_url: z.string().max(2000).optional(),
							site: z
								.string()
								.max(64)
								.optional()
								.describe("Site key, e.g. podwires. Defaults to the page_url hostname."),
							placement: z
								.string()
								.max(64)
								.optional()
								.describe("Where on the site, e.g. post-footer, floating"),
							anonymous: z
								.enum(["1", "0"])
								.optional()
								.describe('"1" = do not store browser or country'),
						}),
					},
				},
			},
		},
		responses: {
			"201": {
				description: "Voice message received",
				content: {
					"application/json": {
						schema: z.object({
							success: z.boolean(),
							result: voiceMessage.pick({ id: true, created_at: true }),
						}),
					},
				},
			},
			...InputValidationException.schema(),
			...PayloadTooLargeException.schema(),
		},
	};

	async handle(c: AppContext) {
		// Reject oversized uploads before buffering the body.
		const contentLength = Number(c.req.header("Content-Length") ?? 0);
		if (contentLength > MAX_AUDIO_BYTES + 64 * 1024) {
			throw new PayloadTooLargeException();
		}

		let form: FormData;
		try {
			form = await c.req.formData();
		} catch {
			throw new InputValidationException(
				"Expected multipart/form-data body",
				["body"],
			);
		}

		// Honeypot: real users never see or fill the "website" field.
		// Pretend success so bots don't learn they were caught.
		const honeypot = form.get("website");
		if (typeof honeypot === "string" && honeypot.trim() !== "") {
			return c.json(
				{
					success: true,
					result: { id: crypto.randomUUID(), created_at: new Date().toISOString() },
				},
				201,
			);
		}

		const audio = form.get("audio");
		if (!(audio instanceof File) || audio.size === 0) {
			throw new InputValidationException("A recording is required", ["audio"]);
		}
		if (audio.size > MAX_AUDIO_BYTES) {
			throw new PayloadTooLargeException();
		}
		const mimeType = normalizeMimeType(audio.type || "audio/webm");
		if (!mimeType) {
			throw new InputValidationException("Unsupported audio format", ["audio"]);
		}

		const maxDuration = Number(c.env.MAX_DURATION_SECONDS || 300);
		let duration: number | null = null;
		const rawDuration = form.get("duration");
		if (typeof rawDuration === "string" && rawDuration.trim() !== "") {
			duration = Number(rawDuration);
			if (!Number.isFinite(duration) || duration < 0) {
				throw new InputValidationException("Invalid duration", ["duration"]);
			}
			// Allow a little slack for timer drift between browser and server.
			if (duration > maxDuration + 5) {
				throw new InputValidationException(
					`Recordings can be at most ${maxDuration} seconds`,
					["duration"],
				);
			}
			duration = Math.round(duration * 10) / 10;
		}

		const name = textField(form, "name", 100);
		const note = textField(form, "note", 1000);
		const pageUrl = textField(form, "page_url", 2000);
		let email = textField(form, "email", 254);
		if (email !== null) {
			const parsed = emailSchema.safeParse(email);
			if (!parsed.success) {
				throw new InputValidationException("Invalid email address", ["email"]);
			}
			email = parsed.data;
		}

		const site = normalizeKey(textField(form, "site", 64)) ?? siteFromPageUrl(pageUrl);
		const placement = normalizeKey(textField(form, "placement", 64));
		const anonymous = form.get("anonymous") === "1";

		const id = crypto.randomUUID();
		const createdAt = new Date().toISOString();
		const audioKey = `voice-messages/${createdAt.slice(0, 7)}/${id}.${extensionForMime(mimeType)}`;

		await c.env.VOICE_BUCKET.put(audioKey, audio.stream(), {
			httpMetadata: { contentType: mimeType },
			customMetadata: { messageId: id },
		});

		const row: VoiceMessageRow = {
			id,
			created_at: createdAt,
			name,
			email,
			note,
			page_url: pageUrl,
			duration_seconds: duration,
			mime_type: mimeType,
			size_bytes: audio.size,
			audio_key: audioKey,
			status: "new",
			user_agent: anonymous
				? null
				: (c.req.header("User-Agent")?.slice(0, 500) ?? null),
			country: anonymous
				? null
				: ((c.req.raw as Request & { cf?: { country?: string } }).cf
						?.country ?? null),
			site,
			placement,
		};

		try {
			await c.env.DB.prepare(
				`INSERT INTO voice_messages
				 (id, created_at, name, email, note, page_url, duration_seconds,
				  mime_type, size_bytes, audio_key, status, user_agent, country,
				  site, placement)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			)
				.bind(
					row.id,
					row.created_at,
					row.name,
					row.email,
					row.note,
					row.page_url,
					row.duration_seconds,
					row.mime_type,
					row.size_bytes,
					row.audio_key,
					row.status,
					row.user_agent,
					row.country,
					row.site,
					row.placement,
				)
				.run();
		} catch (err) {
			// Don't leave orphaned audio behind if the DB write fails.
			await c.env.VOICE_BUCKET.delete(audioKey);
			throw err;
		}

		const result = serializeVoiceMessage(row);
		return c.json(
			{ success: true, result: { id: result.id, created_at: result.created_at } },
			201,
		);
	}
}
