# Prompt: install the voice-message recorder on our sites (run on the server)

Paste everything below the line into a Claude Code session running on the server that hosts our sites. Fill in the Worker URL first.

---

Install our voice-message recorder on our websites. All five sites send to one shared inbox, which is already built and deployed on Cloudflare.

**Worker URL:** `PASTE-YOUR-WORKER-URL-HERE` (e.g. `https://voice-messages.<name>.workers.dev`). If this still says PASTE, ask me for it before changing anything.

**Source and instructions:** clone https://github.com/realmikosantos/chanfana-openapi-template (public, branch `main`) and read `docs/INTEGRATION.md`. It says where the recorder goes on each site and why. The pieces are:
- WordPress plugin: `integrations/wordpress/voice-messages/` (settings are stored in the option `voice_messages_settings`)
- Next.js component: `integrations/nextjs/VoiceMessage.tsx`

**Rules**
- Back up every file before changing it, the same way earlier sessions did (e.g. under `/root/fr-backups`). Work on one site at a time, and check it before moving to the next.
- Use each project's normal build and deploy process. Don't invent a new one.
- Don't put the recorder on Financial Register's /check, /factcheck or /check-request pages.
- No floating button on any site, except as noted below.
- After each site, open the changed pages (expect HTTP 200) and confirm the recorder iframe loads from the Worker URL. Report what you changed, with file paths, and what you checked.

**1. WordPress: podwires.com, podwires.com/podtoolbox, podwires.com/trailermixtape**

These are three separate WordPress installs. Find each install's root on this server. For each one:
1. Copy `integrations/wordpress/voice-messages/` into `wp-content/plugins/voice-messages/` and activate it (`wp plugin activate voice-messages`, run with that install's `--path`).
2. Set the settings with `wp option update voice_messages_settings '<json>' --format=json`:

| Install | site_key | color | auto_insert | post_types | floating |
|---|---|---|---|---|---|
| podwires.com | `podwires` | `#4840B0` | 1 | `post` | 0 |
| podtoolbox | `podtoolbox` | `#4840B0` | 1 | `post,resource` (check the real post type name for /resource/ pages first) | 0 |
| trailermixtape | `trailermixtape` | `#4840B0` | 0 | `post` | 0 |

   Also set `worker_url` to the Worker URL. For podtoolbox, set `post_heading` to "Used this tool? Tell other producers what you think." and `post_subtitle` to "Leave a short voice review. You can listen back before you send it."
3. Add shortcodes to these pages, if they are editable WordPress pages. If a page is built by a theme template or plugin instead, tell me and suggest where it should go; don't force it in.
   - podwires.com **/post-a-job**: `[voice_message placement="post-a-job" title="Prefer to talk?" subtitle="Describe your podcast project in a voice note and we'll help you match with a producer."]`
   - podwires.com **/contact**: `[voice_message placement="contact"]`
   - podtoolbox **/suggest/**: `[voice_message placement="suggest-tool" title="Suggest a tool by voice" subtitle="Tell us what it is and why producers should know about it."]`
   - trailermixtape **promote/submit page**: `[voice_message placement="pitch" max="60" title="Pitch your show in 60 seconds" subtitle="Tell listeners why they should press play. Add your show name in the note."]`
4. Clear any page cache the site uses. Then open one blog post and check that the recorder sits after the article body, above "Leave a Comment".

**2. Next.js: financialregister.com.au and joinpodwires.com**

Find each project's source on this server (Financial Register is probably `mencari-web`). For each one:
1. Copy `integrations/nextjs/VoiceMessage.tsx` into the components folder.
2. Add `NEXT_PUBLIC_VOICE_WORKER_URL=<Worker URL>` wherever that project keeps its environment variables.
3. In the root layout, add `<VoiceWidgetScript site="financialregister" color="#0F6E56" />` (joinpodwires: `site="joinpodwires"` with its brand colour).
4. If the site sends a Content-Security-Policy, add the Worker URL to `script-src` and `frame-src`.
5. Place the recorders:
   - **Financial Register**
     - /tips: `<VoiceMessageRecorder placement="tips" anonymous title="Leave a tip by voice" subtitle="Tell us what happened. No name needed. Your voice can identify you; if that matters, use the other options on this page." />`. Keep the existing tip channels.
     - /episodes, above the newsletter box: `placement="episodes"`, title "Got a money question? Ask it out loud", subtitle "We may answer it on Market at 7."
     - End of news and case articles: `placement="article-footer"`, title "Has this happened to you?", subtitle "Tell us in a voice message."
     - /contact: `placement="contact"`
   - **joinpodwires.com**: one section after "This week in podcasting", before the final subscribe block. Use `placement="ask-the-newsletter"`, title "Ask the newsletter", subtitle "Send a voice question. We answer the best ones in next week's issue."
6. Build, deploy, and check the pages.

When you've finished, list every page that now has a recorder, so I can send a test message from each one.
