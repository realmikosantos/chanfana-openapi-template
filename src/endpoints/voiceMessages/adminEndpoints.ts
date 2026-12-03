import { ApiException, NotFoundException, OpenAPIRoute } from "chanfana";
import { z } from "zod";
import type { AppContext } from "../../types";
import { deleteAudio, getAudio } from "./audioStore";
import {
	serializeVoiceMessage,
	voiceMessage,
	voiceMessageStatus,
	VOICE_MESSAGE_STATUSES,
	type VoiceMessageRow,
} from "./base";

class UnauthorizedException extends ApiException {
	status = 401;
	code = 7401;
	default_message = "Unauthorized";
}

const security = [{ adminToken: [] }];
const tags = ["Voice Messages (admin)"];
const idParam = z.object({ id: z.string().uuid() });

async function findMessage(c: AppContext, id: string): Promise<VoiceMessageRow> {
	const row = await c.env.DB.prepare("SELECT * FROM voice_messages WHERE id = ?")
		.bind(id)
		.first<VoiceMessageRow>();
	if (!row) throw new NotFoundException();
	return row;
}

export class AdminVoiceMessageList extends OpenAPIRoute {
	schema = {
		tags,
		security,
		summary: "List voice messages",
		request: {
			query: z.object({
				status: z
					.enum(["inbox", "all", ...VOICE_MESSAGE_STATUSES])
					.default("inbox")
					.describe('"inbox" = new + read (everything not archived)'),
				search: z.string().max(200).optional(),
				site: z.string().max(64).optional().describe("Only messages from this site"),
				page: z.number().int().min(1).default(1),
				per_page: z.number().int().min(1).max(100).default(25),
			}),
		},
		responses: {
			"200": {
				description: "Voice messages, newest first",
				content: {
					"application/json": {
						schema: z.object({
							success: z.boolean(),
							result: voiceMessage.array(),
							counts: z.record(z.number()),
							sites: z
								.object({ site: z.string().nullable(), total: z.number(), new: z.number() })
								.array(),
							total: z.number(),
						}),
					},
				},
			},
			...UnauthorizedException.schema(),
		},
	};

	async handle(c: AppContext) {
		const { query } = await this.getValidatedData<typeof this.schema>();
		const where: string[] = [];
		const binds: unknown[] = [];

		if (query.status === "inbox") where.push("status IN ('new', 'read')");
		else if (query.status !== "all") {
			where.push("status = ?");
			binds.push(query.status);
		}
		if (query.site) {
			where.push("site = ?");
			binds.push(query.site);
		}
		if (query.search) {
			const cols = ["name", "email", "note", "page_url", "site"];
			where.push(`(${cols.map((col) => `${col} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
			const like = `%${query.search.replace(/[%_]/g, "\\$&")}%`;
			binds.push(...cols.map(() => like));
		}
		const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
		const offset = (query.page - 1) * query.per_page;

		const [rows, total, counts, sites] = await c.env.DB.batch([
			c.env.DB.prepare(
				`SELECT * FROM voice_messages ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
			).bind(...binds, query.per_page, offset),
			c.env.DB.prepare(`SELECT COUNT(*) AS n FROM voice_messages ${whereSql}`).bind(
				...binds,
			),
			c.env.DB.prepare(
				"SELECT status, COUNT(*) AS n FROM voice_messages GROUP BY status",
			),
			c.env.DB.prepare(
				`SELECT site, COUNT(*) AS total, SUM(status = 'new') AS new
				 FROM voice_messages GROUP BY site ORDER BY total DESC`,
			),
		]);

		const countMap: Record<string, number> = { new: 0, read: 0, archived: 0 };
		for (const r of counts.results as { status: string; n: number }[]) {
			countMap[r.status] = r.n;
		}

		return {
			success: true,
			result: (rows.results as VoiceMessageRow[]).map(serializeVoiceMessage),
			counts: countMap,
			sites: (sites.results as { site: string | null; total: number; new: number | null }[]).map(
				(r) => ({ site: r.site, total: r.total, new: r.new ?? 0 }),
			),
			total: (total.results[0] as { n: number }).n,
		};
	}
}

export class AdminVoiceMessageRead extends OpenAPIRoute {
	schema = {
		tags,
		security,
		summary: "Get a voice message",
		request: { params: idParam },
		responses: {
			"200": {
				description: "The voice message",
				content: {
					"application/json": {
						schema: z.object({ success: z.boolean(), result: voiceMessage }),
					},
				},
			},
			...NotFoundException.schema(),
			...UnauthorizedException.schema(),
		},
	};

	async handle(c: AppContext) {
		const { params } = await this.getValidatedData<typeof this.schema>();
		return { success: true, result: serializeVoiceMessage(await findMessage(c, params.id)) };
	}
}

export class AdminVoiceMessageUpdate extends OpenAPIRoute {
	schema = {
		tags,
		security,
		summary: "Change a voice message's status",
		request: {
			params: idParam,
			body: {
				content: {
					"application/json": {
						schema: z.object({ status: voiceMessageStatus }),
					},
				},
			},
		},
		responses: {
			"200": {
				description: "Updated voice message",
				content: {
					"application/json": {
						schema: z.object({ success: z.boolean(), result: voiceMessage }),
					},
				},
			},
			...NotFoundException.schema(),
			...UnauthorizedException.schema(),
		},
	};

	async handle(c: AppContext) {
		const { params, body } = await this.getValidatedData<typeof this.schema>();
		const row = await c.env.DB.prepare(
			"UPDATE voice_messages SET status = ? WHERE id = ? RETURNING *",
		)
			.bind(body.status, params.id)
			.first<VoiceMessageRow>();
		if (!row) throw new NotFoundException();
		return { success: true, result: serializeVoiceMessage(row) };
	}
}

export class AdminVoiceMessageDelete extends OpenAPIRoute {
	schema = {
		tags,
		security,
		summary: "Permanently delete a voice message and its audio",
		request: { params: idParam },
		responses: {
			"200": {
				description: "Deleted",
				content: {
					"application/json": {
						schema: z.object({
							success: z.boolean(),
							result: z.object({ id: z.string() }),
						}),
					},
				},
			},
			...NotFoundException.schema(),
			...UnauthorizedException.schema(),
		},
	};

	async handle(c: AppContext) {
		const { params } = await this.getValidatedData<typeof this.schema>();
		const row = await findMessage(c, params.id);
		await deleteAudio(c.env, row.audio_key);
		await c.env.DB.prepare("DELETE FROM voice_messages WHERE id = ?")
			.bind(params.id)
			.run();
		return { success: true, result: { id: params.id } };
	}
}

export class AdminVoiceMessageAudio extends OpenAPIRoute {
	schema = {
		tags,
		security,
		summary: "Download the recording",
		request: {
			params: idParam,
			query: z.object({
				download: z.boolean().default(false).describe("Send as attachment"),
			}),
		},
		responses: {
			"200": {
				description: "The audio file",
				content: { "audio/*": { schema: z.any().openapi({ type: "string", format: "binary" }) } },
			},
			...NotFoundException.schema(),
			...UnauthorizedException.schema(),
		},
	};

	async handle(c: AppContext) {
		const { params, query } = await this.getValidatedData<typeof this.schema>();
		const row = await findMessage(c, params.id);
		const object = await getAudio(c.env, row.audio_key);
		if (!object) throw new NotFoundException("Audio file missing");

		const ext = row.audio_key.split(".").pop();
		const headers = new Headers({
			"Content-Type": row.mime_type,
			...(object.size != null ? { "Content-Length": String(object.size) } : {}),
			"Cache-Control": "private, no-store",
		});
		if (query.download) {
			headers.set(
				"Content-Disposition",
				`attachment; filename="voice-message-${row.created_at.slice(0, 10)}-${row.id.slice(0, 8)}.${ext}"`,
			);
		}
		return new Response(object.body, { headers });
	}
}
