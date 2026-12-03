/*!
 * Voice message widget
 *
 * Floating button (default):
 *   <script src="https://YOUR-WORKER/widget.js" defer
 *           data-label="Send us a voice message"
 *           data-color="#d9462b"
 *           data-position="right"></script>
 *
 * Inline recorder (renders inside any element you choose):
 *   <div data-voice-recorder style="height:620px"></div>
 *   <script src="https://YOUR-WORKER/widget.js" defer data-mode="inline"></script>
 *
 * Optional attributes: data-title, data-subtitle, data-theme ("light" | "dark"),
 * data-max (max seconds, default 300).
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

	function recorderUrl() {
		var q = new URLSearchParams({ embed: "1", page: location.href });
		if (d.title) q.set("title", d.title);
		if (d.subtitle) q.set("subtitle", d.subtitle);
		if (d.theme) q.set("theme", d.theme);
		if (d.max) q.set("max", d.max);
		q.set("color", color);
		return base + "/record?" + q.toString();
	}

	function makeFrame() {
		var f = document.createElement("iframe");
		f.src = recorderUrl();
		f.title = label;
		f.allow = "microphone";
		f.setAttribute("allowtransparency", "true");
		f.style.cssText = "border:0;width:100%;height:100%;display:block;background:transparent;color-scheme:normal;";
		return f;
	}

	// Inline mode
	if (d.mode === "inline") {
		var mount = function () {
			var targets = document.querySelectorAll("[data-voice-recorder]");
			for (var i = 0; i < targets.length; i++) {
				if (!targets[i].style.height) targets[i].style.height = "620px";
				targets[i].appendChild(makeFrame());
			}
		};
		if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
		else mount();
		return;
	}

	// Floating button + modal
	var style = document.createElement("style");
	style.textContent =
		".vw-btn{position:fixed;bottom:20px;" + position + ":20px;z-index:2147483000;display:flex;align-items:center;gap:10px;" +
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

	var btn = document.createElement("button");
	btn.type = "button";
	btn.className = "vw-btn";
	btn.setAttribute("aria-label", label);
	btn.innerHTML =
		'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
		'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4"/></svg>';
	var span = document.createElement("span");
	span.textContent = label;
	btn.appendChild(span);

	var overlay = document.createElement("div");
	overlay.className = "vw-overlay";
	overlay.setAttribute("role", "dialog");
	overlay.setAttribute("aria-modal", "true");
	overlay.setAttribute("aria-label", label);
	var modal = document.createElement("div");
	modal.className = "vw-modal";
	overlay.appendChild(modal);

	var frame = null;
	function open() {
		if (!frame) {
			frame = makeFrame();
			modal.appendChild(frame);
		}
		overlay.classList.add("open");
		document.documentElement.style.overflow = "hidden";
		setTimeout(function () { frame.focus(); }, 50);
	}
	function close() {
		overlay.classList.remove("open");
		document.documentElement.style.overflow = "";
		// Reset so the next open starts fresh (and the mic is released).
		if (frame) { frame.remove(); frame = null; }
		btn.focus();
	}

	btn.addEventListener("click", open);
	overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
	document.addEventListener("keydown", function (e) {
		if (e.key === "Escape" && overlay.classList.contains("open")) close();
	});
	window.addEventListener("message", function (e) {
		if (e.origin !== base || !e.data) return;
		if (e.data.type === "voice-widget:close") close();
	});

	function mount() {
		document.body.appendChild(btn);
		document.body.appendChild(overlay);
	}
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
	else mount();
})();
