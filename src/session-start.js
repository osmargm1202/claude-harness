#!/usr/bin/env node
import { runLinux } from "./platforms/linux.js";
import { runMacos } from "./platforms/macos.js";
import { runWindows } from "./platforms/windows.js";
import { execSync } from "node:child_process";

function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (chunk) => { data += chunk; });
		process.stdin.on("end", () => resolve(data));
		process.stdin.on("error", () => resolve(""));
	});
}

function run(cmd, opts = {}) {
	try {
		return execSync(cmd, { encoding: "utf8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"], ...opts }).trim();
	} catch {
		return "";
	}
}

function gitBanner(cwd) {
	const branch = run("git rev-parse --abbrev-ref HEAD", { cwd }) || run("git branch --show-current", { cwd });
	if (!branch) return null;
	const status = run("git status --porcelain", { cwd });
	const lines = status ? status.split("\n").filter(Boolean) : [];
	const dirty = lines.length > 0;
	const staged = lines.filter((l) => !/^\?/.test(l)).length;
	const untracked = lines.filter((l) => l.startsWith("?")).length;
	const parts = [branch];
	if (dirty) {
		const tags = [];
		if (staged > 0) tags.push(`${staged} staged`);
		if (untracked > 0) tags.push(`${untracked} untracked`);
		parts.push(tags.length ? `dirty (${tags.join(", ")})` : "dirty");
	} else {
		parts.push("clean");
	}
	return parts.join(" · ");
}

function folderName(cwd) {
	if (!cwd) return ".";
	return cwd.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || cwd;
}

function now() {
	return new Date().toLocaleString("en-US", {
		weekday: "short", month: "short", day: "numeric",
		hour: "2-digit", minute: "2-digit", timeZoneName: "short",
	});
}

async function runAwareness(cwd) {
	switch (process.platform) {
		case "darwin": return runMacos(cwd);
		case "win32": return runWindows(cwd);
		default: return runLinux(cwd);
	}
}

async function main() {
	const raw = await readStdin();
	let input = {};
	try { input = JSON.parse(raw); } catch {}
	const cwd = input.cwd ?? process.cwd();

	const folder = folderName(cwd);
	const git = gitBanner(cwd);
	const time = now();

	const banner = [
		`===== SESSION =====`,
		`Project: ${folder}`,
		`Path:    ${cwd}`,
		git ? `Git:     ${git}` : null,
		`Time:    ${time}`,
	].filter(Boolean).join("\n");

	const awareness = await runAwareness(cwd);

	process.stdout.write(banner + "\n\n" + awareness + "\n");
}

main().catch(() => {}).finally(() => process.exit(0));
