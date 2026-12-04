// Runs during `wrangler deploy` (see "build" in wrangler.jsonc).
// If ADMIN_TOKEN is set as a *build* variable (Cloudflare dashboard →
// Settings → Build → Variables and secrets), store its SHA-256 hash in the
// bundle so the inbox password works without a separate runtime secret.
// Only the hash is stored, never the password. A runtime ADMIN_TOKEN secret,
// if set, still takes precedence.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const token = (process.env.ADMIN_TOKEN || "").trim();
if (token) {
	const hash = createHash("sha256").update(token).digest("hex");
	writeFileSync(
		new URL("../src/generated/adminTokenHash.ts", import.meta.url),
		`// Generated at build time by scripts/bake-admin-token.mjs. Do not edit.\nexport const BAKED_ADMIN_TOKEN_HASH = "${hash}";\n`,
	);
	console.log("bake-admin-token: inbox password taken from the ADMIN_TOKEN build variable");
} else {
	console.log("bake-admin-token: no ADMIN_TOKEN build variable; using the runtime secret only");
}
