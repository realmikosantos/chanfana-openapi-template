/*!
 * Voice message widget
 *
 * Floating button (default):
 *   <script src="https://YOUR-WORKER/widget.js" defer
 *           data-label="Send us a voice message"
 *           data-color="#d9462b"
 *           data-position="right"></script>
 *
 * Inline recorder (renders inside any element you choose; height adjusts
 * to the content automatically):
 *   <div data-voice-recorder data-placement="post-footer"></div>
 *   <script src="https://YOUR-WORKER/widget.js" defer data-mode="inline"></script>
 *
 * Optional attributes: data-site (which website, e.g. "podwires"),
 * data-placement (where on the page, e.g. "post-footer"), data-title,
 * data-subtitle, data-theme ("light" | "dark"), data-max (max seconds,
 * default 300), data-anonymous="1" (don't store browser/country),
 * data-bottom (floating button offset in px, to clear sticky bars).
 *
 * Popup button (e.g. a tip/feedback call to action at the top of an article):
 *   <button data-voice-open data-placement="article-top"
 *           data-title="Got a tip about this story?">Send a voice tip</button>
 * Clicking any [data-voice-open] element opens the recorder in a popup.
 * window.VoiceWidget.open({ placement: "..." }) does the same from code.
 * In inline mode, any of these can also be set on the
 * [data-voice-recorder] element to override the script's values.
 */
(function () {
	"use strict";
	if (window.__voiceWidgetLoaded) return;
	window.__voiceWidgetLoaded = true;

	var script =
		document.currentScript ||
		document.querySelector('script[src*="widget.js"]');
	if (!script) return;

	var base = new URL(script.src).origin;
	var d = script.dataset;
	var color = /^#[0-9a-f]{3,8}$/i.test(d.color || "") ? d.color : "#d9462b";
	var label = d.label || "Send a voice message";
	var position = d.position === "left" ? "left" : "right";

	var bottom = /^\d{1,3}$/.test(d.bottom || "") ? d.bottom : "20";

	function recorderUrl(o) {
		var opt = function (k) { return (o && o[k]) || d[k]; };
		var q = new URLSearchParams({ embed: "1", page: location.href });
		["site", "placement", "title", "subtitle", "theme", "max", "anonymous", "layout"].forEach(function (k) {
			if (opt(k)) q.set(k, opt(k));
		});
		var c = opt("color");
		q.set("color", /^#[0-9a-f]{3,8}$/i.test(c || "") ? c : color);
		return base + "/record?" + q.toString();
	}

	function makeFrame(o) {
		var f = document.createElement("iframe");
		f.src = recorderUrl(o);
		f.title = label;
		f.allow = "microphone";
		f.setAttribute("allowtransparency", "true");
		f.style.cssText = "border:0;width:100%;height:100%;display:block;background:transparent;color-scheme:normal;";
		return f;
	}

	// Inline recorders: every [data-voice-recorder] element on the page.
	// window.VoiceWidget.mount() re-scans, for pages that add content later
	// (single-page apps such as Next.js).
	var inlineFrames = [];
	function mountInline() {
		var targets = document.querySelectorAll("[data-voice-recorder]");
		for (var i = 0; i < targets.length; i++) {
			if (targets[i].querySelector("iframe")) continue;
			var o = targets[i].dataset;
			var f = makeFrame({
				site: o.site, placement: o.placement || "inline", title: o.title, layout: "inline",
				subtitle: o.subtitle, theme: o.theme, max: o.max, anonymous: o.anonymous, color: o.color,
			});
			f.style.height = "430px"; // until the recorder reports its real height
			f.style.transition = "height .2s ease";
			f.setAttribute("scrolling", "no");
			targets[i].appendChild(f);
			inlineFrames.push(f);
		}
	}
	window.addEventListener("message", function (e) {
		if (e.origin !== base || !e.data || e.data.type !== "voice-widget:height") return;
		for (var i = 0; i < inlineFrames.length; i++) {
			if (inlineFrames[i].contentWindow === e.source) {
				var h = Math.max(200, Math.min(2000, Number(e.data.height) || 0));
				inlineFrames[i].style.height = h + "px";
			}
		}
	});
	window.VoiceWidget = { mount: mountInline };
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountInline);
	else mountInline();

	// Popup recorder (used by the floating button and by any element with
	// data-voice-open, e.g. a "Send us a tip" button at the top of an article).
	var overlay = null, modal = null, frame = null, lastFocus = null, btn = null;
	function ensureModal() {
		if (overlay) return;
		var style = document.createElement("style");
		style.textContent =
			".vw-btn{position:fixed;bottom:" + bottom + "px;" + position + ":20px;z-index:2147483000;display:flex;align-items:center;gap:10px;" +
			"padding:0 20px 0 16px;height:52px;border:0;border-radius:26px;background:" + color + ";color:#fff;" +
			"font:600 15px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;cursor:pointer;" +
			"box-shadow:0 6px 20px rgba(0,0,0,.18);transition:transform .15s ease}" +
			".vw-btn:hover{transform:translateY(-2px)}.vw-btn:focus-visible{outline:3px solid #111;outline-offset:3px}" +
			".vw-btn svg{width:22px;height:22px;flex:none}" +
			"@media (max-width:480px){.vw-btn{padding:0;width:56px;height:56px;justify-content:center;border-radius:50%}.vw-btn span{display:none}}" +
			".vw-overlay{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;padding:16px}" +
			".vw-overlay.open{display:flex}" +
			".vw-modal{width:100%;max-width:440px;height:min(680px,calc(100vh - 32px));border-radius:16px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)}" +
			"@media (max-width:480px){.vw-overlay{padding:0}.vw-modal{max-width:none;height:100%;border-radius:0}}";
		document.head.appendChild(style);
		overlay = document.createElement("div");
		overlay.className = "vw-overlay";
		overlay.setAttribute("role", "dialog");
		overlay.setAttribute("aria-modal", "true");
		overlay.setAttribute("aria-label", label);
		modal = document.createElement("div");
		modal.className = "vw-modal";
		overlay.appendChild(modal);
		overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
		document.body.appendChild(overlay);
	}
	function open(o) {
		ensureModal();
		lastFocus = document.activeElement;
		if (frame) frame.remove();
		frame = makeFrame(o || { placement: d.placement || "floating" });
		modal.appendChild(frame);
		overlay.classList.add("open");
		document.documentElement.style.overflow = "hidden";
		setTimeout(function () { frame.focus(); }, 50);
	}
	function close() {
		if (!overlay) return;
		overlay.classList.remove("open");
		document.documentElement.style.overflow = "";
		// Reset so the next open starts fresh (and the mic is released).
		if (frame) { frame.remove(); frame = null; }
		if (lastFocus && lastFocus.focus) lastFocus.focus();
	}
	document.addEventListener("keydown", function (e) {
		if (e.key === "Escape" && overlay && overlay.classList.contains("open")) close();
	});
	window.addEventListener("message", function (e) {
		if (e.origin !== base || !e.data) return;
		if (e.data.type === "voice-widget:close") close();
	});
	// <button data-voice-open data-placement="article-top" data-title="..."> opens the popup.
	document.addEventListener("click", function (e) {
		var t = e.target && e.target.closest ? e.target.closest("[data-voice-open]") : null;
		if (!t) return;
		e.preventDefault();
		var o = t.dataset;
		open({ site: o.site, placement: o.placement || "button", title: o.title, subtitle: o.subtitle,
			theme: o.theme, max: o.max, anonymous: o.anonymous, color: o.color });
	});
	window.VoiceWidget.open = open;
	window.VoiceWidget.close = close;

	// data-mode="inline" means no floating button.
	if (d.mode === "inline") return;

	btn = document.createElement("button");
	btn.type = "button";
	btn.className = "vw-btn";
	btn.setAttribute("aria-label", label);
	btn.innerHTML =
		'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
		'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4"/></svg>';
	var span = document.createElement("span");
	span.textContent = label;
	btn.appendChild(span);
	btn.addEventListener("click", function () { open(); });

	function mountButton() { ensureModal(); document.body.appendChild(btn); }
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountButton);
	else mountButton();
})();
