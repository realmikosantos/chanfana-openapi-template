# OpenAPI Template

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/realmikosantos/chanfana-openapi-template/tree/ccr-d78385f9-f9urqg)

One click deploys the voice-message system to your Cloudflare account: it creates the D1 database and KV namespace, runs the migrations, and asks you for `ADMIN_TOKEN` (the password for `/admin`).

![OpenAPI Template Preview](https://imagedelivery.net/wSMYJvS3Xw-n339CbDyDIA/91076b39-1f5b-46f6-7f14-536a6f183000/public)

<!-- dash-content-start -->

This is a Cloudflare Worker with OpenAPI 3.1 Auto Generation and Validation using [chanfana](https://github.com/cloudflare/chanfana) and [Hono](https://github.com/honojs/hono).

This is an example project made to be used as a quick start into building OpenAPI compliant Workers that generates the
`openapi.json` schema automatically from code and validates the incoming request to the defined parameters or request body.

This template includes various endpoints, a D1 database, and integration tests using [Vitest](https://vitest.dev/) as examples. In endpoints, you will find [chanfana D1 AutoEndpoints](https://chanfana.com/endpoints/auto/d1) and a [normal endpoint](https://chanfana.com/endpoints/defining-endpoints) to serve as examples for your projects.

Besides being able to see the OpenAPI schema (openapi.json) in the browser, you can also extract the schema locally no hassle by running this command `npm run schema`.

<!-- dash-content-end -->

> [!IMPORTANT]
> When using C3 to create this project, select "no" when it asks if you want to deploy. You need to follow this project's [setup steps](https://github.com/cloudflare/templates/tree/main/openapi-template#setup-steps) before deploying.

## Getting Started

Outside of this repo, you can start a new project with this template using [C3](https://developers.cloudflare.com/pages/get-started/c3/) (the `create-cloudflare` CLI):

```bash
npm create cloudflare@latest -- --template=cloudflare/templates/openapi-template
```

A live public deployment of this template is available at [https://openapi-template.templates.workers.dev](https://openapi-template.templates.workers.dev)

## Setup Steps

1. Install the project dependencies with a package manager of your choice:
   ```bash
   npm install
   ```
2. Create a [D1 database](https://developers.cloudflare.com/d1/get-started/) with the name "openapi-template-db":
   ```bash
   npx wrangler d1 create openapi-template-db
   ```
   ...and update the `database_id` field in `wrangler.json` with the new database ID.
3. Run the following db migration to initialize the database (notice the `migrations` directory in this project):
   ```bash
   npx wrangler d1 migrations apply DB --remote
   ```
4. Deploy the project!
   ```bash
   npx wrangler deploy
   ```
5. Monitor your worker
   ```bash
   npx wrangler tail
   ```

## Voice messages (SpeakPipe-style recorder)

Visitors can record a voice message in the browser and send it. You listen, reply, archive or delete messages in a private admin inbox.

| URL | Who | What |
| --- | --- | --- |
| `/record` | Audience | Standalone recorder page (share the link anywhere) |
| `/widget.js` | Your website | Embed script: floating button + popup recorder, or inline |
| `/admin` | You | Inbox: play, download, reply by email, archive, delete |
| `/api/voice-messages` | Public API | `POST` multipart upload (used by the recorder) |
| `/api/admin/voice-messages` | Admin API | List / read / update / delete / download audio (Bearer token) |

Audio is stored in **Workers KV** (`VOICE_KV`: free plan, no setup, up to 20 MB per recording) and message details in **D1** (`voice_messages` table). To use R2 instead, swap the `kv_namespaces` block in `wrangler.jsonc` for an `r2_buckets` binding named `VOICE_BUCKET`.

### Setup

Easiest: in the Cloudflare dashboard go to **Workers & Pages → Create → Import a repository**, pick this repository and deploy. The D1 database and KV namespace are created automatically on the first deploy, and the Worker creates its own table on first use. Then add the secret **ADMIN_TOKEN** under the Worker's **Settings → Variables and Secrets**.

From a terminal instead:

```bash
npx wrangler deploy                    # creates the D1 database and KV namespace if missing
npx wrangler secret put ADMIN_TOKEN    # a long random string, used to sign in to /admin
```

For local development, copy `.dev.vars.example` to `.dev.vars` and run `npm run dev`. Then open http://localhost:8787/record and http://localhost:8787/admin.

### Add it to your website

Floating button in the corner of every page:

```html
<script src="https://YOUR-WORKER.workers.dev/widget.js" defer
        data-label="Send us a voice message"
        data-color="#d9462b"
        data-position="right"></script>
```

Inline recorder inside your page (height fits the content automatically):

```html
<div data-voice-recorder data-placement="post-footer"></div>
<script src="https://YOUR-WORKER.workers.dev/widget.js" defer data-site="podwires" data-mode="inline"></script>
```

Optional attributes: `data-site` (which website, shown in the inbox), `data-placement` (spot on the page), `data-title`, `data-subtitle`, `data-theme` (`light`/`dark`), `data-max` (max seconds, default 300), `data-anonymous="1"` (don't store browser/country), `data-bottom` (floating button offset in px).

### Multiple websites

One Worker serves every site. Messages are tagged with `site` and `placement`, and the inbox can filter by website. Ready-made integrations:

- **WordPress plugin**: `integrations/wordpress/voice-messages/`. Auto-inserts the recorder at the end of posts, adds a `[voice_message]` shortcode and an optional floating button.
- **Next.js component**: `integrations/nextjs/VoiceMessage.tsx`.

Where to place it on each of our sites: [docs/INTEGRATION.md](docs/INTEGRATION.md).

### Configuration (`wrangler.jsonc` → `vars`)

- `ALLOWED_ORIGINS`: origins allowed to call `POST /api/voice-messages` directly (`*` allows any). The widget doesn't need this because it runs in an iframe on the Worker's own origin.
- `MAX_DURATION_SECONDS`: longest allowed recording (default 300). Uploads are capped at 20 MB.

Spam protection is a hidden honeypot field. For heavier abuse, add [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) or a [rate limiting rule](https://developers.cloudflare.com/waf/rate-limiting-rules/) on `/api/voice-messages`.

## Testing

This template includes integration tests using [Vitest](https://vitest.dev/). To run the tests locally:

```bash
npm run test
```

Test files are located in the `tests/` directory, with examples demonstrating how to test your endpoints and database interactions.

## Project structure

1. Your main router is defined in `src/index.ts`.
2. Each endpoint has its own file in `src/endpoints/`.
3. Integration tests are located in the `tests/` directory.
4. For more information read the [chanfana documentation](https://chanfana.com/), [Hono documentation](https://hono.dev/docs), and [Vitest documentation](https://vitest.dev/guide/).
