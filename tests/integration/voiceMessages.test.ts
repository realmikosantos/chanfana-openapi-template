import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const BASE = "http://local.test";
const AUTH = { Authorization: "Bearer test-admin-token" };

function fakeAudio(bytes = 4096, type = "audio/webm;codecs=opus") {
	return new File([new Uint8Array(bytes).fill(7)], "message.webm", { type });
}

async function submit(fields: Record<string, string | File> = {}) {
	const fd = new FormData();
	fd.append("audio", fakeAudio());
	fd.append("duration", "12.3");
	for (const [k, v] of Object.entries(fields)) fd.set(k, v);
	return SELF.fetch(`${BASE}/api/voice-messages`, { method: "POST", body: fd });
}

async function createMessage(fields: Record<string, string | File> = {}) {
	const res = await submit(fields);
	const body = await res.json<{ result: { id: string } }>();
	return body.result.id;
}

describe("Voice messages: public submission", () => {
	it("stores a recording with optional details", async () => {
		const res = await submit({
			name: "Ada",
			email: "ada@example.com",
			note: "Love the show",
			page_url: "https://example.com/episode-1",
		});
		const body = await res.json<any>();
		expect(res.status).toBe(201);
		expect(body.success).toBe(true);
		expect(body.result.id).toMatch(/^[0-9a-f-]{36}$/);

		const read = await SELF.fetch(`${BASE}/api/admin/voice-messages/${body.result.id}`, { headers: AUTH });
		const msg = (await read.json<any>()).result;
		expect(msg).toMatchObject({
			name: "Ada",
			email: "ada@example.com",
			note: "Love the show",
			page_url: "https://example.com/episode-1",
			duration_seconds: 12.3,
			mime_type: "audio/webm",
			size_bytes: 4096,
			status: "new",
		});
		expect(msg).not.toHaveProperty("audio_key");
	});

	it("accepts an anonymous recording", async () => {
		const res = await submit();
		expect(res.status).toBe(201);
	});

	it("rejects a request without audio", async () => {
		const fd = new FormData();
		fd.append("name", "No audio");
		const res = await SELF.fetch(`${BASE}/api/voice-messages`, { method: "POST", body: fd });
		expect(res.status).toBe(400);
	});

	it("rejects non-audio files", async () => {
		const res = await submit({ audio: fakeAudio(100, "application/pdf") });
		expect(res.status).toBe(400);
	});

	it("rejects an invalid email", async () => {
		const res = await submit({ email: "not-an-email" });
		expect(res.status).toBe(400);
	});

	it("rejects recordings longer than the limit", async () => {
		const res = await submit({ duration: "9999" });
		expect(res.status).toBe(400);
	});

	it("silently drops honeypot submissions", async () => {
		const res = await submit({ website: "http://spam.example" });
		expect(res.status).toBe(201);
		const list = await SELF.fetch(`${BASE}/api/admin/voice-messages?status=all`, { headers: AUTH });
		expect((await list.json<any>()).total).toBe(0);
	});

	it("allows CORS from our websites only", async () => {
		const preflight = (origin: string) =>
			SELF.fetch(`${BASE}/api/voice-messages`, {
				method: "OPTIONS",
				headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
			});
		const ours = await preflight("https://financialregister.com.au");
		expect(ours.status).toBe(204);
		expect(ours.headers.get("Access-Control-Allow-Origin")).toBe("https://financialregister.com.au");
		const other = await preflight("https://elsewhere.example");
		expect(other.headers.get("Access-Control-Allow-Origin")).toBeNull();
	});
});

describe("Voice messages: admin", () => {
	it("requires the admin token", async () => {
		const none = await SELF.fetch(`${BASE}/api/admin/voice-messages`);
		expect(none.status).toBe(401);
		const wrong = await SELF.fetch(`${BASE}/api/admin/voice-messages`, {
			headers: { Authorization: "Bearer nope" },
		});
		expect(wrong.status).toBe(401);
	});

	it("lists messages newest first with status counts", async () => {
		await createMessage({ name: "First" });
		await createMessage({ name: "Second" });
		const res = await SELF.fetch(`${BASE}/api/admin/voice-messages`, { headers: AUTH });
		const body = await res.json<any>();
		expect(res.status).toBe(200);
		expect(body.total).toBe(2);
		expect(body.counts).toEqual({ new: 2, read: 0, archived: 0 });
		expect(body.result.map((m: any) => m.name)).toEqual(["Second", "First"]);
	});

	it("searches by name, email and note", async () => {
		await createMessage({ name: "Grace", note: "question about pricing" });
		await createMessage({ name: "Linus" });
		const res = await SELF.fetch(`${BASE}/api/admin/voice-messages?search=pricing`, { headers: AUTH });
		const body = await res.json<any>();
		expect(body.result.map((m: any) => m.name)).toEqual(["Grace"]);
	});

	it("streams the audio back", async () => {
		const id = await createMessage();
		const res = await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}/audio?download=true`, { headers: AUTH });
		expect(res.status).toBe(200);
		expect(res.headers.get("Content-Type")).toBe("audio/webm");
		expect(res.headers.get("Content-Disposition")).toContain("attachment");
		expect((await res.arrayBuffer()).byteLength).toBe(4096);
	});

	it("updates status and filters by it", async () => {
		const id = await createMessage();
		const res = await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, {
			method: "PATCH",
			headers: { ...AUTH, "Content-Type": "application/json" },
			body: JSON.stringify({ status: "archived" }),
		});
		expect(res.status).toBe(200);
		expect((await res.json<any>()).result.status).toBe("archived");

		const inbox = await (await SELF.fetch(`${BASE}/api/admin/voice-messages`, { headers: AUTH })).json<any>();
		expect(inbox.total).toBe(0);
		const archived = await (
			await SELF.fetch(`${BASE}/api/admin/voice-messages?status=archived`, { headers: AUTH })
		).json<any>();
		expect(archived.total).toBe(1);
	});

	it("rejects an invalid status", async () => {
		const id = await createMessage();
		const res = await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, {
			method: "PATCH",
			headers: { ...AUTH, "Content-Type": "application/json" },
			body: JSON.stringify({ status: "deleted" }),
		});
		expect(res.status).toBe(400);
	});

	it("deletes the message and its audio", async () => {
		const id = await createMessage();
		const del = await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, { method: "DELETE", headers: AUTH });
		expect(del.status).toBe(200);
		const read = await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, { headers: AUTH });
		expect(read.status).toBe(404);
		const audio = await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}/audio`, { headers: AUTH });
		expect(audio.status).toBe(404);
	});

	it("returns 404 for unknown ids", async () => {
		const res = await SELF.fetch(`${BASE}/api/admin/voice-messages/00000000-0000-4000-8000-000000000000`, {
			headers: AUTH,
		});
		expect(res.status).toBe(404);
	});
});

describe("Voice messages: multiple websites", () => {
	it("records the site and placement", async () => {
		const id = await createMessage({ site: "Podwires", placement: "post-footer" });
		const msg = (
			await (await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, { headers: AUTH })).json<any>()
		).result;
		expect(msg.site).toBe("podwires");
		expect(msg.placement).toBe("post-footer");
	});

	it("falls back to the page hostname when no site is given", async () => {
		const id = await createMessage({ page_url: "https://www.financialregister.com.au/news/x" });
		const msg = (
			await (await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, { headers: AUTH })).json<any>()
		).result;
		expect(msg.site).toBe("financialregister.com.au");
	});

	it("ignores invalid site keys", async () => {
		const id = await createMessage({ site: "<script>" });
		const msg = (
			await (await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, { headers: AUTH })).json<any>()
		).result;
		expect(msg.site).toBeNull();
	});

	it("filters by site and reports per-site counts", async () => {
		await createMessage({ site: "podwires" });
		await createMessage({ site: "podwires" });
		await createMessage({ site: "financialregister" });
		const all = await (await SELF.fetch(`${BASE}/api/admin/voice-messages`, { headers: AUTH })).json<any>();
		expect(all.sites).toEqual([
			{ site: "podwires", total: 2, new: 2 },
			{ site: "financialregister", total: 1, new: 1 },
		]);
		const fr = await (
			await SELF.fetch(`${BASE}/api/admin/voice-messages?site=financialregister`, { headers: AUTH })
		).json<any>();
		expect(fr.total).toBe(1);
		expect(fr.result[0].site).toBe("financialregister");
	});

	it("does not store browser or country for anonymous messages", async () => {
		const fd = new FormData();
		fd.append("audio", fakeAudio());
		fd.append("anonymous", "1");
		const res = await SELF.fetch(`${BASE}/api/voice-messages`, {
			method: "POST",
			body: fd,
			headers: { "User-Agent": "TestBrowser/1.0" },
		});
		const { id } = (await res.json<any>()).result;
		const msg = (
			await (await SELF.fetch(`${BASE}/api/admin/voice-messages/${id}`, { headers: AUTH })).json<any>()
		).result;
		expect(msg.user_agent).toBeNull();
		expect(msg.country).toBeNull();
	});
});

describe("Static pages", () => {
	it("serves the recorder, admin page and widget", async () => {
		for (const path of ["/record", "/admin", "/widget.js"]) {
			const res = await SELF.fetch(`${BASE}${path}`);
			expect(res.status, path).toBe(200);
			await res.arrayBuffer();
		}
	});
});
