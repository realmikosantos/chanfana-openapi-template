import type { MiddlewareHandler } from "hono";

async function sha256(value: string): Promise<ArrayBuffer> {
	return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}

/** Constant-time string comparison (hashing first makes lengths equal). */
export async function tokensMatch(a: string, b: string): Promise<boolean> {
	const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
	return crypto.subtle.timingSafeEqual(ha, hb);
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
	if (!expected) {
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
	if (!match || !(await tokensMatch(match[1].trim(), expected))) {
		return c.json(
			{ success: false, errors: [{ code: 7401, message: "Unauthorized" }] },
			401,
		);
	}

	await next();
};
