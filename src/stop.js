#!/usr/bin/env node
/**
 * Claude Code Stop hook — sends a desktop notification when Claude finishes.
 * Suppressed when running as a subagent.
 */

import { sendNotification, folderName, readStdin } from "./notify.js";

function isSubagentContext(input) {
	// Claude Code sets this env when running as a subagent task.
	if (process.env.CLAUDE_SUBAGENT === "1") return true;
	if (process.env.CLAUDE_SUBAGENT_ID?.trim()) return true;
	// Some versions pass it in the hook payload.
	if (input?.subagent === true) return true;
	return false;
}

async function main() {
	const raw = await readStdin();
	let input = {};
	try { input = JSON.parse(raw); } catch {}

	if (isSubagentContext(input)) process.exit(0);

	const folder = folderName(input.cwd ?? process.cwd());
	sendNotification(`Claude done · ${folder}`, "Work complete.");
}

main().catch(() => {}).finally(() => process.exit(0));
