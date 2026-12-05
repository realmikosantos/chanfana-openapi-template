import { ApiException, fromHono } from "chanfana";
import { Hono } from "hono";
import { tasksRouter } from "./endpoints/tasks/router";
import { ContentfulStatusCode } from "hono/utils/http-status";
import { DummyEndpoint } from "./endpoints/dummyEndpoint";
import {
	adminVoiceRouter,
	publicVoiceRouter,
} from "./endpoints/voiceMessages/router";

// Start a Hono app
const app = new Hono<{ Bindings: Env }>();

app.onError((err, c) => {
	if (err instanceof ApiException) {
		// If it's a Chanfana ApiException, let Chanfana handle the response
		return c.json(
			{ success: false, errors: err.buildResponse() },
			err.status as ContentfulStatusCode,
		);
	}

	console.error("Global error handler caught:", err); // Log the error if it's not known

	// For other errors, return a generic 500 response
	return c.json(
		{
			success: false,
			errors: [{ code: 7000, message: "Internal Server Error" }],
		},
		500,
	);
});

// Setup OpenAPI registry
const openapi = fromHono(app, {
	docs_url: "/",
	schema: {
		info: {
			title: "My Awesome API",
			version: "2.0.0",
			description: "This is the documentation for my awesome API.",
		},
	},
});

openapi.registry.registerComponent("securitySchemes", "adminToken", {
	type: "http",
	scheme: "bearer",
	description: "The ADMIN_TOKEN secret",
});

// Voice messages: public submission + admin inbox API
openapi.route("/api/voice-messages", publicVoiceRouter);
openapi.route("/api/admin/voice-messages", adminVoiceRouter);

// Short recorder links on this domain, e.g. /fr?placement=instagram.
// They exist because a site's own app can claim every link on that site's
// domain (the Financial Register Android app does), which stops a
// financialregister.com.au/voice redirect from ever reaching the browser.
const SHORT_LINKS: Record<string, { site: string; color?: string }> = {
	fr: { site: "financialregister", color: "#0F6E56" },
	podwires: { site: "podwires" },
	toolbox: { site: "podtoolbox" },
	mixtape: { site: "trailermixtape" },
	join: { site: "joinpodwires", color: "#00154F" },
};
for (const [path, cfg] of Object.entries(SHORT_LINKS)) {
	app.get(`/${path}`, (c) => {
		const incoming = new URL(c.req.url);
		const target = new URL("/record", incoming.origin);
		target.searchParams.set("site", cfg.site);
		if (cfg.color && !incoming.searchParams.has("color")) {
			target.searchParams.set("color", cfg.color);
		}
		for (const [k, v] of incoming.searchParams) {
			if (k !== "site") target.searchParams.set(k, v);
		}
		return c.redirect(target.toString(), 302);
	});
}

// Register Tasks Sub router
openapi.route("/tasks", tasksRouter);

// Register other endpoints
openapi.post("/dummy/:slug", DummyEndpoint);

// Export the Hono app
export default app;
