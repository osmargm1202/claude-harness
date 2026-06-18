#!/usr/bin/env node
/**
 * Shared notification logic — cross-platform: Linux (distrobox + native), macOS, WSL.
 */

import { spawn, spawnSync } from "node:child_process";

const AUTO_DISMISS_MS = 8_000;
const KITTY_DESKTOP_ENTRY = "kitty";
const FOCUS_PID_HINT = "pi-focus-pid";

let notifyFnCache;

// Allow _NOTIFY_PLATFORM env to override process.platform (used in tests).
function currentPlatform() {
	return process.env._NOTIFY_PLATFORM ?? process.platform;
}

function isMacOS() {
	return currentPlatform() === "darwin";
}

function isWSLRuntime() {
	return Boolean(process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP);
}

function isDistroboxRuntime() {
	return Boolean(
		process.env.DISTROBOX_ENTER_PATH ||
		process.env.DISTROBOX_HOST_HOME ||
		process.env.container === "distrobox" ||
		process.env.container === "podman" ||
		process.env.container === "docker",
	);
}

function getKittyPid() {
	const v = process.env.KITTY_PID?.trim();
	return v && /^[1-9]\d*$/.test(v) ? v : undefined;
}

function isKittyRuntime() {
	const includes = (s) => typeof s === "string" && s.toLowerCase().includes("kitty");
	return Boolean(
		process.env.KITTY_PID || process.env.KITTY_WINDOW_ID || process.env.KITTY_LISTEN_ON ||
		includes(process.env.TERM) || includes(process.env.TERM_PROGRAM) || includes(process.env.TERMINAL),
	);
}

function getKittyHints() {
	const hints = [];
	const pid = getKittyPid();
	if (pid) hints.push("-h", `int:${FOCUS_PID_HINT}:${pid}`);
	if (pid || isKittyRuntime()) hints.push("-h", `string:desktop-entry:${KITTY_DESKTOP_ENTRY}`);
	return hints;
}

function commandExists(cmd) {
	try {
		return spawnSync("sh", ["-lc", `command -v ${cmd} >/dev/null 2>&1`], { stdio: "ignore", timeout: 500 }).status === 0;
	} catch {
		return false;
	}
}

function hostNotifySendExists() {
	try {
		return spawnSync("distrobox-host-exec", ["sh", "-lc", "command -v notify-send >/dev/null 2>&1"], { stdio: "ignore", timeout: 1000 }).status === 0;
	} catch {
		return false;
	}
}

function spawnFire(cmd, args) {
	const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
	child.on("error", () => {});
	child.unref();
}

function makeNotifySendFn(cmd, prefix) {
	return (title, body) => {
		spawnFire(cmd, [
			...prefix,
			"-a", "Claude",
			"-u", "normal",
			"-e",
			"-t", String(AUTO_DISMISS_MS),
			...getKittyHints(),
			title, body,
		]);
	};
}

function makeOsascriptFn() {
	return (title, body) => {
		const safe = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
		spawnFire("osascript", ["-e", `display notification "${safe(body)}" with title "${safe(title)}"`]);
	};
}

function xmlEscape(s) {
	return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function psEscape(s) {
	return s.replace(/'/g, "''");
}

function makeWSLFn() {
	return (title, body) => {
		const safeTitle = psEscape(xmlEscape(title));
		const safeBody = psEscape(xmlEscape(body));
		const xml = `<toast><visual><binding template="ToastGeneric"><text>${safeTitle}</text><text>${safeBody}</text></binding></visual></toast>`;
		const script = [
			"$ErrorActionPreference = 'SilentlyContinue'",
			"[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null",
			"$t = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Claude Code')",
			"$x = New-Object Windows.Data.Xml.Dom.XmlDocument",
			`$x.LoadXml('${xml}')`,
			"$t.Show([Windows.UI.Notifications.ToastNotification]::new($x))",
		].join("; ");
		spawnFire("powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script]);
	};
}

export function resolveNotifyFn() {
	if (notifyFnCache !== undefined) return notifyFnCache;

	if (isMacOS()) {
		notifyFnCache = commandExists("osascript") ? makeOsascriptFn() : null;
		return notifyFnCache;
	}

	if (isWSLRuntime()) {
		notifyFnCache = commandExists("powershell.exe") ? makeWSLFn() : null;
		return notifyFnCache;
	}

	if (isDistroboxRuntime() && commandExists("distrobox-host-exec") && hostNotifySendExists()) {
		notifyFnCache = makeNotifySendFn("distrobox-host-exec", ["notify-send"]);
		return notifyFnCache;
	}

	if (commandExists("notify-send")) {
		notifyFnCache = makeNotifySendFn("notify-send", []);
		return notifyFnCache;
	}

	notifyFnCache = null;
	return notifyFnCache;
}

export function sendNotification(title, body) {
	try {
		const fn = resolveNotifyFn();
		if (fn) fn(title, body);
	} catch {
		// Notifications must never crash the hook.
	}
}

export function folderName(cwd) {
	if (!cwd) return ".";
	return cwd.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || cwd;
}

export async function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (chunk) => { data += chunk; });
		process.stdin.on("end", () => resolve(data));
		process.stdin.on("error", () => resolve(""));
	});
}
