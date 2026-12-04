# Adding voice messages to our websites

All five properties send to **one inbox** (`https://voice-messages.mico-santos.workers.dev/admin`). Each message is tagged with the **site** it came from and the **placement** (the spot on the page), so the inbox can filter by website and show which spots get messages.

| Website | Platform (checked Dec 2026) | Install with | Site key |
| --- | --- | --- | --- |
| podwires.com | WordPress (`aktor-theme`) | WordPress plugin | `podwires` |
| podwires.com/podtoolbox | WordPress, separate install (`podwires-podtoolbox` plugin) | WordPress plugin | `podtoolbox` |
| podwires.com/trailermixtape | WordPress, separate install | WordPress plugin | `trailermixtape` |
| financialregister.com.au | Next.js | `integrations/nextjs/VoiceMessage.tsx` | `financialregister` |
| joinpodwires.com | Next.js | `integrations/nextjs/VoiceMessage.tsx` | `joinpodwires` |

## Where to put it (and why)

**General rule: put the recorder inline at the end of the content, not in a floating button.** A reader who has finished an article or episode has an opinion and is already at the "respond" part of the page, next to comments. A recorder in the middle of an article interrupts reading. A floating button competes with each site's main call to action, and three of these sites already have something fixed at the bottom of the screen.

### podwires.com (marketplace + blog)

0. **Optional: top of every blog post**: tick *Top of post* in Settings → Voice Messages for the same slim "tip or feedback?" bar under the title (opens a popup).
1. **End of every blog post, directly above "Leave a Comment"** (main placement). The plugin's auto-insert puts it after the article body, before the share/tags footer and comments. Suggested copy: *"Got a question or a take on this story? Leave us a voice message."* Placement key: `post-footer`.
2. **/post-a-job**: *"Prefer to talk? Describe your podcast project in a voice note."* Clients who don't want to write a brief can say it instead. `[voice_message placement="post-a-job" title="Prefer to talk?" subtitle="Describe your podcast project in a voice note and we'll help you match with a producer."]`
3. **/contact**: `[voice_message placement="contact"]`
4. **Floating button: off.** The site already shows a sticky "Find My Producer / Post a Job" bar, an app-install banner and a cookie bar. A fourth element would pull attention from the paid actions. If you turn it on, set *Distance from bottom* to at least 90.

### podwires.com/podtoolbox

1. **/suggest/ ("Suggest a Tool")**: `[voice_message placement="suggest-tool" title="Suggest a tool by voice" subtitle="Tell us what it is and why producers should know about it."]`
2. **End of each tool page** (`/resource/...`): voice reviews from producers. In plugin settings set *Post types* to `post,resource` (confirm the post type name in WP admin; the URLs suggest `resource`) and heading *"Used this tool? Tell other producers what you think."*
3. Floating button: off.

### podwires.com/trailermixtape

1. **Promote / submit page**: *"Pitch your show in 60 seconds"*. This matches the site's "in 60 seconds" promise. `[voice_message placement="pitch" max="60" title="Pitch your show in 60 seconds" subtitle="Tell listeners why they should press play. Add your show name in the note."]`
2. Auto-insert: **off** (no articles; it's an app-style feed).
3. Floating button: **off** (app-style UI with its own install prompts).

### financialregister.com.au

1. **/tips: voice tip line, anonymous mode** (main placement). `anonymous` means the browser and country are not stored. Be honest with sources: Cloudflare still sees the connection's IP address in transit (it isn't saved), and **a voice can identify a person**. Keep the existing safer channels on that page and add this as one more option.
   ```tsx
   <VoiceMessageRecorder placement="tips" anonymous
     title="Leave a tip by voice"
     subtitle="Tell us what happened. No name needed. Your voice can identify you; if that matters, use the other options on this page." />
   ```
2. **/episodes, above the newsletter box**: *"Got a money question? Ask it out loud. We may answer it on Market at 7."* Listener questions become episode material. `placement="episodes"`.
3. **Top of every news and case article**: a slim bar under the headline, *"Got a tip, a correction or feedback on this story? [Send a voice message]"*. The button opens the recorder in a popup, so it takes one line and doesn't push the story down. `<VoiceTipCta placement="article-top" />`. Messages show in the inbox as *article-top*.
4. **End of news and case articles**: `placement="article-footer"`, e.g. *"Has this happened to you? Tell us in a voice message."*
5. **/contact**: `placement="contact"`.
6. **Don't add it to /check, /factcheck or /check-request.** People there may be in the middle of a scam. The site says it can't recover money, and a voice-message box there could suggest someone will act on their case.
7. Floating button: optional. If you use it, set `bottom={84}` so it sits above the docked audio player.

### joinpodwires.com (newsletter landing page)

1. **One inline section after "This week in podcasting", before the final subscribe block**: *"Ask the newsletter. Send a voice question; we answer the best ones in next week's issue."* `placement="ask-the-newsletter"`.
2. Floating button: **off.** The page has one goal (subscribe), and a floating button would distract from it.

## Install: WordPress (podwires, podtoolbox, trailermixtape)

1. Zip `integrations/wordpress/voice-messages/` and upload it under **Plugins → Add New → Upload Plugin** on **each** of the three WordPress installs. Activate it.
2. **Settings → Voice Messages**: set *Worker URL*, *Site key* (table above) and the accent colour, then the options from the placement notes above.
3. Add shortcodes to the pages listed above.

## Install: Next.js (financialregister, joinpodwires)

1. Copy `integrations/nextjs/VoiceMessage.tsx` into the project (e.g. `components/VoiceMessage.tsx`).
2. Add `NEXT_PUBLIC_VOICE_WORKER_URL=https://voice-messages.mico-santos.workers.dev` to the environment.
3. In the root layout, load the script once:
   ```tsx
   <VoiceWidgetScript site="financialregister" color="#0F6E56" />   // add floating bottom={84} for the corner button
   ```
4. Place `<VoiceMessageRecorder placement="…" />` where listed above.
5. If the site sends a `Content-Security-Policy` header, allow the Worker in `script-src` and `frame-src`.

## After launch

- In the inbox, use the website filter and the **Website · placement** line on each message to see which spots get messages. After 2–4 weeks, drop placements that get none and copy what works.
- `ALLOWED_ORIGINS` in `wrangler.jsonc` lists these domains for direct API posts. The embedded recorder doesn't depend on it.
