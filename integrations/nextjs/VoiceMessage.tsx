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
 */

import Script from "next/script";
import { useEffect } from "react";

declare global {
	interface Window {
		VoiceWidget?: { mount: () => void };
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
