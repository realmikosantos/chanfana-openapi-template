"use client";

/**
 * Voice message recorder for Next.js sites (App Router or Pages Router).
 *
 * 1. Optional: set NEXT_PUBLIC_VOICE_WORKER_URL (defaults to https://voice-messages.mico-santos.workers.dev)
 * 2. Load the script once, in the root layout:
 *      <VoiceWidgetScript site="financialregister" color="#0F6E56" />
 *    Add `floating` to also show the corner button on every page.
 * 3. Drop the recorder wherever you want it:
 *      <VoiceMessageRecorder placement="tips" title="Tell us by voice" anonymous />
 * 4. Optional: a slim call-to-action at the top of articles that opens the
 *    recorder in a popup (doesn't interrupt reading):
 *      <VoiceTipCta placement="article-top" />
 */

import Script from "next/script";
import { useEffect } from "react";

declare global {
	interface Window {
		VoiceWidget?: { mount: () => void; open?: (o?: Record<string, string>) => void };
	}
}

const WORKER_URL = (process.env.NEXT_PUBLIC_VOICE_WORKER_URL || "https://voice-messages.mico-santos.workers.dev").replace(/\/$/, "");

type ScriptProps = {
	/** Inbox label for this website, e.g. "financialregister" or "joinpodwires". */
	site: string;
	/** Accent colour (hex). */
	color?: string;
	/** Show the floating corner button on every page. Default false. */
	floating?: boolean;
	label?: string;
	/** Floating button distance from the bottom, in px (clear sticky players/bars). */
	bottom?: number;
	position?: "left" | "right";
};

export function VoiceWidgetScript({
	site,
	color,
	floating = false,
	label,
	bottom,
	position,
}: ScriptProps) {
	if (!WORKER_URL) return null;
	return (
		<Script
			src={`${WORKER_URL}/widget.js`}
			strategy="afterInteractive"
			data-site={site}
			data-color={color}
			data-label={label}
			data-bottom={bottom != null ? String(bottom) : undefined}
			data-position={position}
			data-mode={floating ? undefined : "inline"}
			onReady={() => window.VoiceWidget?.mount()}
		/>
	);
}

type RecorderProps = {
	/** Where on the site this is; shown in the inbox so you can compare spots. */
	placement: string;
	/** Overrides the site set on <VoiceWidgetScript>. */
	site?: string;
	title?: string;
	subtitle?: string;
	/** Don't store the sender's browser or country (for tip lines). */
	anonymous?: boolean;
	/** Max recording length in seconds (default 300). */
	maxSeconds?: number;
	color?: string;
	theme?: "light" | "dark";
	className?: string;
};

export function VoiceMessageRecorder({
	placement,
	site,
	title,
	subtitle,
	anonymous,
	maxSeconds,
	color,
	theme,
	className,
}: RecorderProps) {
	// The script mounts recorders present at load; this catches ones rendered
	// later by client-side navigation.
	useEffect(() => {
		window.VoiceWidget?.mount();
	}, []);

	if (!WORKER_URL) return null;
	return (
		<div
			className={className}
			data-voice-recorder=""
			data-placement={placement}
			data-site={site}
			data-title={title}
			data-subtitle={subtitle}
			data-anonymous={anonymous ? "1" : undefined}
			data-max={maxSeconds != null ? String(maxSeconds) : undefined}
			data-color={color}
			data-theme={theme}
		/>
	);
}

type CtaProps = {
	/** Shown in the inbox, e.g. "article-top". */
	placement?: string;
	/** Line shown on the bar. */
	text?: string;
	/** Button label. */
	button?: string;
	/** Heading inside the popup recorder. */
	title?: string;
	subtitle?: string;
	site?: string;
	anonymous?: boolean;
	color?: string;
	className?: string;
};

/**
 * Slim bar for the top of an article: "Got a tip or feedback on this story?
 * [Send a voice message]". The button opens the recorder in a popup, so it
 * takes almost no space and doesn't push the story down.
 */
export function VoiceTipCta({
	placement = "article-top",
	text = "Got a tip, a correction or feedback on this story?",
	button = "Send a voice message",
	title = "Tip, correction or feedback?",
	subtitle = "Tell us in a voice message. Add your email if you'd like a reply.",
	site,
	anonymous,
	color = "#0F6E56",
	className,
}: CtaProps) {
	if (!WORKER_URL) return null;
	return (
		<div
			className={className}
			style={{
				display: "flex",
				flexWrap: "wrap",
				alignItems: "center",
				gap: "8px 12px",
				padding: "10px 14px",
				margin: "0 0 20px",
				border: `1px solid ${color}33`,
				borderLeft: `4px solid ${color}`,
				borderRadius: 8,
				background: `${color}0D`,
				fontSize: 15,
				lineHeight: 1.4,
			}}
		>
			<span style={{ flex: "1 1 220px" }}>{text}</span>
			<button
				type="button"
				data-voice-open=""
				data-placement={placement}
				data-site={site}
				data-title={title}
				data-subtitle={subtitle}
				data-anonymous={anonymous ? "1" : undefined}
				data-color={color}
				style={{
					display: "inline-flex",
					alignItems: "center",
					gap: 6,
					padding: "7px 14px",
					border: 0,
					borderRadius: 999,
					background: color,
					color: "#fff",
					font: "inherit",
					fontWeight: 600,
					cursor: "pointer",
					whiteSpace: "nowrap",
				}}
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
					<rect x="9" y="2" width="6" height="12" rx="3" />
					<path d="M5 10v1a7 7 0 0 0 14 0v-1" />
					<path d="M12 18v4" />
				</svg>
				{button}
			</button>
		</div>
	);
}
