import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("short recorder links", () => {
	it("redirects /fr to the recorder with site and brand colour", async () => {
		const res = await SELF.fetch("http://local.test/fr?placement=instagram-bio", { redirect: "manual" });
		expect(res.status).toBe(302);
		const loc = new URL(res.headers.get("location")!);
		expect(loc.pathname).toBe("/record");
		expect(loc.searchParams.get("site")).toBe("financialregister");
		expect(loc.searchParams.get("color")).toBe("#0F6E56");
		expect(loc.searchParams.get("placement")).toBe("instagram-bio");
	});

	it("does not let the query override the site", async () => {
		const res = await SELF.fetch("http://local.test/podwires?site=evil", { redirect: "manual" });
		const loc = new URL(res.headers.get("location")!);
		expect(loc.searchParams.get("site")).toBe("podwires");
	});
});
