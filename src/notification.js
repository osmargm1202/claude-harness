#!/usr/bin/env node
/**
 * Claude Code Notification hook — sends a desktop notification when Claude
 * needs user attention (input required, permission request, etc.).
 *
 * Passes the notification through unchanged (exits 0, no stdout mutation).
 */

import { sendNotification, folderName, readStdin } from "./notify.js";

const MAX_MSG_LEN = 180;

function truncate(text, max = MAX_MSG_LEN) {
	const clean = text.replace(/\s+/g, " ").trim();
	return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

async function main() {
	const raw = await readStdin();
	let input = {};
	try { input = JSON.parse(raw); } catch {}

	const folder = folderName(input.cwd ?? process.cwd());
	const message = typeof input.message === "string" ? truncate(input.message) : "Claude needs your input.";
	const title = `Claude · ${folder}`;

	sendNotification(title, message);

	// Pass notification through unmodified.
	if (raw.trim()) process.stdout.write(raw);
}

main().catch(() => {}).finally(() => process.exit(0));
