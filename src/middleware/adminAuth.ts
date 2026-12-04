import type { MiddlewareHandler } from "hono";
import { BAKED_ADMIN_TOKEN_HASH } from "../generated/adminTokenHash";

async function sha256(value: string): Promise<ArrayBuffer> {
	return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}

/** Constant-time string comparison (hashing first makes lengths equal). */
export async function tokensMatch(a: string, b: string): Promise<boolean> {
	const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
	return crypto.subtle.timingSafeEqual(ha, hb);
}

function hexToBytes(hex: string): ArrayBuffer {
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return out.buffer;
}

/** Compare against the password hash baked in at build time. */
async function matchesBakedHash(token: string, hexHash: string): Promise<boolean> {
	const h = await sha256(token);
	return crypto.subtle.timingSafeEqual(h, hexToBytes(hexHash));
}

/**
 * Protects admin routes with a shared secret sent as
 * `Authorization: Bearer <ADMIN_TOKEN>`.
 */
export const adminAuth: MiddlewareHandler<{ Bindings: Env }> = async (
	c,
	next,
) => {
	const expected = c.env.ADMIN_TOKEN;
	const baked = /^[0-9a-f]{64}$/.test(BAKED_ADMIN_TOKEN_HASH) ? BAKED_ADMIN_TOKEN_HASH : "";
	if (!expected && !baked) {
		return c.json(
			{
				success: false,
				errors: [
					{
						code: 7503,
						message:
							"Admin access is not configured. Set the ADMIN_TOKEN secret.",
					},
				],
			},
			503,
		);
	}

	const header = c.req.header("Authorization") ?? "";
	const match = /^Bearer\s+(.+)$/i.exec(header);
	const provided = match ? match[1].trim() : "";
	const ok =
		!!match &&
		(expected ? await tokensMatch(provided, expected) : await matchesBakedHash(provided, baked));
	if (!ok) {
		return c.json(
			{ success: false, errors: [{ code: 7401, message: "Unauthorized" }] },
			401,
		);
	}

	await next();
};
