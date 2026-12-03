import { fromHono } from "chanfana";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { adminAuth } from "../../middleware/adminAuth";
import {
	AdminVoiceMessageAudio,
	AdminVoiceMessageDelete,
	AdminVoiceMessageList,
	AdminVoiceMessageRead,
	AdminVoiceMessageUpdate,
} from "./adminEndpoints";
import { ensureVoiceSchema } from "./schema";
import { VoiceMessageCreate } from "./voiceMessageCreate";

// Public: audience leaves a message (CORS-enabled so your own site can post directly)
export const publicVoiceRouter = fromHono(new Hono<{ Bindings: Env }>());
publicVoiceRouter.use(
	"*",
	cors({
		origin: (origin, c) => {
			const allowed = (c.env.ALLOWED_ORIGINS || "*")
				.split(",")
				.map((o: string) => o.trim())
				.filter(Boolean);
			if (allowed.includes("*")) return origin || "*";
			return allowed.includes(origin) ? origin : null;
		},
		allowMethods: ["POST", "OPTIONS"],
		maxAge: 86400,
	}),
);
publicVoiceRouter.use("*", ensureVoiceSchema);
publicVoiceRouter.post("/", VoiceMessageCreate);

// Admin: token-protected inbox
export const adminVoiceRouter = fromHono(new Hono<{ Bindings: Env }>());
adminVoiceRouter.use("*", adminAuth);
adminVoiceRouter.use("*", ensureVoiceSchema);
adminVoiceRouter.get("/", AdminVoiceMessageList);
adminVoiceRouter.get("/:id", AdminVoiceMessageRead);
adminVoiceRouter.patch("/:id", AdminVoiceMessageUpdate);
adminVoiceRouter.delete("/:id", AdminVoiceMessageDelete);
adminVoiceRouter.get("/:id/audio", AdminVoiceMessageAudio);
