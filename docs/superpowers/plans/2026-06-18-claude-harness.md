# claude-harness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge three Claude Code plugins (claude-awareness, claude-banner, claude-notify) into a single plugin repo called `claude-harness`.

**Architecture:** One repo, one `plugin.json` with three hook events (SessionStart, Stop, Notification). `session-start.js` merges banner + awareness output in a single node process. Notification scripts (`stop.js`, `notification.js`) and shared `notify.js` are copied unchanged from `claude-notify`.

**Tech Stack:** Node.js ESM (>=18), GitHub CLI (`gh`), Claude Code plugin system

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `package.json` | ESM module metadata |
| Create | `.gitignore` | ignore node_modules |
| Create | `.claude-plugin/plugin.json` | hook declarations for all 3 events |
| Create | `.claude-plugin/marketplace.json` | single-plugin marketplace for osmargm1202 |
| Create | `src/session-start.js` | merged banner + awareness, reads stdin cwd |
| Create | `src/platforms/linux.js` | bash awareness script for Linux/distrobox |
| Create | `src/platforms/macos.js` | bash awareness script for macOS |
| Create | `src/platforms/windows.js` | PowerShell awareness script for Windows/WSL |
| Create | `src/notify.js` | shared cross-platform notification logic |
| Create | `src/stop.js` | Stop hook — sends done notification |
| Create | `src/notification.js` | Notification hook — pass-through + desktop alert |

Working directory for all tasks: `~/Code/claude-harness/`

---

### Task 1: package.json and .gitignore

**Files:**
- Create: `package.json`
- Create: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "claude-harness",
  "version": "0.1.0",
  "description": "Claude Code plugin: session awareness, banner, and desktop notifications in one.",
  "type": "module",
  "license": "MIT",
  "author": "osmar",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/osmargm1202/claude-harness.git"
  },
  "keywords": ["claude-code", "claude", "anthropic", "awareness", "notify", "banner", "hook", "plugin", "cross-platform"],
  "files": ["src", "README.md"],
  "engines": { "node": ">=18" }
}
```

- [ ] **Step 2: Create .gitignore**

```
node_modules/
```

- [ ] **Step 3: Commit**

```bash
cd ~/Code/claude-harness
git add package.json .gitignore
git commit -m "chore: init package.json and .gitignore"
```

---

### Task 2: plugin.json

**Files:**
- Create: `.claude-plugin/plugin.json`

- [ ] **Step 1: Create .claude-plugin/plugin.json**

```json
{
  "name": "claude-harness",
  "description": "Session awareness, banner, and desktop notifications for Claude Code. Injects OS/git/container context at startup and sends desktop alerts when done or awaiting input.",
  "version": "0.1.0",
  "author": {
    "name": "osmar",
    "url": "https://github.com/osmargm1202"
  },
  "homepage": "https://github.com/osmargm1202/claude-harness",
  "repository": "https://github.com/osmargm1202/claude-harness",
  "license": "MIT",
  "keywords": ["awareness", "banner", "notify", "session", "system", "wsl", "linux", "macos", "windows", "cross-platform"],
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/src/session-start.js\"",
            "timeout": 15,
            "statusMessage": "Loading session context..."
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/src/stop.js\"",
            "timeout": 5,
            "statusMessage": "Sending done notification..."
          }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PLUGIN_ROOT}/src/notification.js\"",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add .claude-plugin/plugin.json
git commit -m "feat: add plugin.json with SessionStart, Stop, Notification hooks"
```

---

### Task 3: marketplace.json

**Files:**
- Create: `.claude-plugin/marketplace.json`

- [ ] **Step 1: Create .claude-plugin/marketplace.json**

```json
{
  "$schema": "https://anthropic.com/claude-code/marketplace.schema.json",
  "name": "osmargm1202",
  "description": "Claude Code harness plugin — session awareness, banner, and desktop notifications.",
  "owner": {
    "name": "osmar",
    "url": "https://github.com/osmargm1202"
  },
  "plugins": [
    {
      "name": "claude-harness",
      "description": "Session awareness (OS/git/container), banner (project/time), and desktop notifications (done/input) in one plugin.",
      "source": "./",
      "category": "productivity"
    }
  ]
}
```

- [ ] **Step 2: Commit**

```bash
git add .claude-plugin/marketplace.json
git commit -m "feat: add marketplace.json"
```

---

### Task 4: Platform scripts (copy from claude-awareness)

**Files:**
- Create: `src/platforms/linux.js`
- Create: `src/platforms/macos.js`
- Create: `src/platforms/windows.js`

- [ ] **Step 1: Create src/platforms/linux.js**

```javascript
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SCRIPT = String.raw`
section() { printf '\n===== %s =====\n' "$1"; }
cmd_path() { command -v "$1" 2>/dev/null || true; }
has_cmd() { command -v "$1" >/dev/null 2>&1; }
os_pretty() { . /etc/os-release 2>/dev/null && printf '%s' "${PRETTY_NAME:-$NAME}" || uname -s; }
virt_container() { systemd-detect-virt --container 2>/dev/null || printf 'none'; }
is_toolbox() {
  [ -n "${TOOLBOX_PATH:-}" ] && return 0
  [ -f /run/.containerenv ] && grep -qi 'toolbox\|com.github.containers.toolbox' /run/.containerenv && return 0
  return 1
}
is_distrobox() {
  [ -n "${DISTROBOX_ENTER_PATH:-}" ] && return 0
  [ -f /run/.containerenv ] && grep -qi 'distrobox' /run/.containerenv && return 0
  return 1
}
host_exec() {
  if has_cmd distrobox-host-exec; then distrobox-host-exec "$@" 2>/dev/null
  elif has_cmd flatpak-spawn; then flatpak-spawn --host "$@" 2>/dev/null
  else return 127; fi
}
host_exec_available() { has_cmd distrobox-host-exec || has_cmd flatpak-spawn; }
host_os_pretty() { host_exec sh -lc '. /etc/os-release 2>/dev/null && printf "%s" "${PRETTY_NAME:-$NAME}" || uname -s'; }
host_virt_any() {
  out="$(host_exec systemd-detect-virt 2>/dev/null || true)"
  [ -n "$out" ] && printf '%s' "$out" || printf 'none'
}

section 'SYSTEM'
printf 'Date: %s\n' "$(date)"
printf 'User: %s\n' "$(whoami)"
printf 'Host: %s\n' "$(hostname)"
printf 'PWD: %s\n' "$(pwd)"
printf 'Shell: %s\n' "${SHELL:-N/A}"
printf 'Tmux: %s\n' "${TMUX:+yes}${TMUX:-no}"
printf 'OS: %s\n' "$(os_pretty)"
printf 'Kernel: %s\n' "$(uname -srmo)"

if host_exec_available && { is_distrobox || is_toolbox || [ "$(virt_container)" != "none" ]; }; then
  section 'CONTAINER HOST'
  printf 'Host OS: %s\n' "$(host_os_pretty || echo N/A)"
  printf 'Host kernel: %s\n' "$(host_exec uname -srmo || echo N/A)"
  printf 'Host virt: %s\n' "$(host_virt_any || echo N/A)"
  printf 'Host exec: %s\n' "$(has_cmd distrobox-host-exec && cmd_path distrobox-host-exec || printf 'flatpak-spawn --host')"
fi

section 'WORKSPACE'
printf 'Folder: %s\n' "$(basename "$PWD")"
printf 'Path: %s\n' "$(pwd)"
[ -f package.json ] && printf 'Node: %s\n' "$(node -p "require('./package.json').name||'unnamed'" 2>/dev/null)"
[ -f pyproject.toml ] && printf 'Python: pyproject.toml\n'
[ -f go.mod ] && printf 'Go: %s\n' "$(head -n1 go.mod)"
[ -f Cargo.toml ] && printf 'Rust: Cargo.toml\n'
{ [ -f deno.json ] || [ -f deno.jsonc ]; } && printf 'Deno: deno.json\n'
{ [ -f bun.lockb ] || [ -f bun.lock ]; } && printf 'Bun: bun.lock\n'

section 'GIT'
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  printf 'Root: %s\n' "$(git rev-parse --show-toplevel)"
  printf 'Branch: %s\n' "$(git branch --show-current)"
  printf 'Commit: %s\n' "$(git rev-parse --short HEAD)"
  status="$(git status --short)"
  [ -n "$status" ] && printf 'Changed:\n%s\n' "$status" || printf 'Status: clean\n'
  git remote -v
else
  printf 'Not a git repository\n'
fi
`.replaceAll("\\${", "${");

export async function runLinux(cwd) {
	try {
		const { stdout, stderr } = await execFileAsync("bash", ["-lc", SCRIPT], {
			cwd,
			timeout: 30000,
			maxBuffer: 4 * 1024 * 1024,
		});
		const out = stdout.trim();
		const err = stderr.trim();
		return [out, err ? `[stderr]\n${err}` : ""].filter(Boolean).join("\n");
	} catch (error) {
		return [
			"[awareness/linux failed]",
			error.message ?? "unknown error",
			error.stdout ? String(error.stdout).trim() : "",
			error.stderr ? `[stderr]\n${String(error.stderr).trim()}` : "",
		]
			.filter(Boolean)
			.join("\n");
	}
}
```

- [ ] **Step 2: Create src/platforms/macos.js**

```javascript
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SCRIPT = String.raw`
section() { printf '\n===== %s =====\n' "$1"; }
has_cmd() { command -v "$1" >/dev/null 2>&1; }

section 'SYSTEM'
printf 'Date: %s\n' "$(date)"
printf 'User: %s\n' "$(whoami)"
printf 'Host: %s\n' "$(hostname)"
printf 'PWD: %s\n' "$(pwd)"
printf 'Shell: %s\n' "${SHELL:-N/A}"
printf 'Tmux: %s\n' "${TMUX:+yes}${TMUX:-no}"
printf 'OS: %s %s (%s)\n' "$(sw_vers -productName)" "$(sw_vers -productVersion)" "$(sw_vers -buildVersion)"
printf 'Kernel: %s\n' "$(uname -srmo)"
printf 'Chip: %s\n' "$(uname -m)"
if [ "$(uname -m)" = "x86_64" ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = "1" ]; then
  printf 'Rosetta: yes (ARM process running as x86_64)\n'
fi

section 'HOMEBREW'
if has_cmd brew; then
  printf 'Version: %s\n' "$(brew --version 2>/dev/null | head -1)"
  printf 'Prefix: %s\n' "$(brew --prefix 2>/dev/null)"
else
  printf 'Homebrew: not installed\n'
fi

section 'WORKSPACE'
printf 'Folder: %s\n' "$(basename "$PWD")"
printf 'Path: %s\n' "$(pwd)"
[ -f package.json ] && printf 'Node: %s\n' "$(node -p "require('./package.json').name||'unnamed'" 2>/dev/null)"
[ -f pyproject.toml ] && printf 'Python: pyproject.toml\n'
[ -f go.mod ] && printf 'Go: %s\n' "$(head -n1 go.mod)"
[ -f Cargo.toml ] && printf 'Rust: Cargo.toml\n'
{ [ -f deno.json ] || [ -f deno.jsonc ]; } && printf 'Deno: deno.json\n'
{ [ -f bun.lockb ] || [ -f bun.lock ]; } && printf 'Bun: bun.lock\n'

section 'GIT'
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  printf 'Root: %s\n' "$(git rev-parse --show-toplevel)"
  printf 'Branch: %s\n' "$(git branch --show-current)"
  printf 'Commit: %s\n' "$(git rev-parse --short HEAD)"
  status="$(git status --short)"
  [ -n "$status" ] && printf 'Changed:\n%s\n' "$status" || printf 'Status: clean\n'
  git remote -v
else
  printf 'Not a git repository\n'
fi
`.replaceAll("\\${", "${");

export async function runMacos(cwd) {
	try {
		const { stdout, stderr } = await execFileAsync("bash", ["-lc", SCRIPT], {
			cwd,
			timeout: 30000,
			maxBuffer: 4 * 1024 * 1024,
		});
		const out = stdout.trim();
		const err = stderr.trim();
		return [out, err ? `[stderr]\n${err}` : ""].filter(Boolean).join("\n");
	} catch (error) {
		return [
			"[awareness/macos failed]",
			error.message ?? "unknown error",
			error.stdout ? String(error.stdout).trim() : "",
			error.stderr ? `[stderr]\n${String(error.stderr).trim()}` : "",
		]
			.filter(Boolean)
			.join("\n");
	}
}
```

- [ ] **Step 3: Create src/platforms/windows.js**

```javascript
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SCRIPT = `
function Section($title) { Write-Output ''; Write-Output "===== $title =====" }

Section 'SYSTEM'
Write-Output "Date: $(Get-Date)"
Write-Output "User: $env:USERNAME"
Write-Output "Host: $env:COMPUTERNAME"
Write-Output "PWD: $(Get-Location)"
Write-Output "Shell: PowerShell $($PSVersionTable.PSVersion)"
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
if ($os) {
  Write-Output "OS: $($os.Caption) (Build $($os.BuildNumber))"
  Write-Output "Version: $($os.Version)"
}
Write-Output "Arch: $env:PROCESSOR_ARCHITECTURE"
if ($env:WSL_DISTRO_NAME) { Write-Output "Running inside WSL: $env:WSL_DISTRO_NAME" }

Section 'WSL'
try {
  $wslOut = wsl --list --verbose 2>&1
  if ($LASTEXITCODE -eq 0) {
    Write-Output "WSL: available"
    $wslOut | ForEach-Object { Write-Output "  $_" }
    $wslVer = wsl --version 2>&1 | Select-Object -First 4
    $wslVer | ForEach-Object { if ($_) { Write-Output "  $_" } }
  } else {
    Write-Output "WSL: not available or no distros installed"
  }
} catch {
  Write-Output "WSL: not available"
}

Section 'WORKSPACE'
Write-Output "Folder: $(Split-Path -Leaf (Get-Location))"
Write-Output "Path: $(Get-Location)"
if (Test-Path 'package.json') {
  $pkg = Get-Content 'package.json' -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json -ErrorAction SilentlyContinue
  if ($pkg) { Write-Output "Node: $($pkg.name)" }
}
if (Test-Path 'pyproject.toml') { Write-Output "Python: pyproject.toml" }
if (Test-Path 'go.mod') { Write-Output "Go: $((Get-Content 'go.mod' -TotalCount 1))" }
if (Test-Path 'Cargo.toml') { Write-Output "Rust: Cargo.toml" }
if ((Test-Path 'deno.json') -or (Test-Path 'deno.jsonc')) { Write-Output "Deno: deno.json" }
if ((Test-Path 'bun.lockb') -or (Test-Path 'bun.lock')) { Write-Output "Bun: bun.lock" }

Section 'GIT'
try {
  $gitRoot = git rev-parse --show-toplevel 2>&1
  if ($LASTEXITCODE -eq 0) {
    Write-Output "Root: $gitRoot"
    Write-Output "Branch: $(git branch --show-current 2>&1)"
    Write-Output "Commit: $(git rev-parse --short HEAD 2>&1)"
    $status = git status --short 2>&1
    if ($status) {
      Write-Output "Changed:"
      $status | ForEach-Object { Write-Output "  $_" }
    } else {
      Write-Output "Status: clean"
    }
    Write-Output "Remotes:"
    git remote -v 2>&1 | ForEach-Object { Write-Output "  $_" }
  } else {
    Write-Output "Not a git repository"
  }
} catch {
  Write-Output "Not a git repository"
}
`;

async function findPowerShell() {
	for (const exe of ["pwsh", "powershell"]) {
		try {
			await promisify(execFile)("where", [exe], { timeout: 3000 });
			return exe;
		} catch {
			// try next
		}
	}
	return "powershell";
}

const promisifiedExecFile = promisify(execFile);

export async function runWindows(cwd) {
	const psExe = await findPowerShell();
	try {
		const { stdout, stderr } = await promisifiedExecFile(
			psExe,
			["-NoProfile", "-NonInteractive", "-Command", SCRIPT],
			{ cwd, timeout: 30000, maxBuffer: 4 * 1024 * 1024 },
		);
		const out = stdout.trim();
		const err = stderr.trim();
		return [out, err ? `[stderr]\n${err}` : ""].filter(Boolean).join("\n");
	} catch (error) {
		return [
			"[awareness/windows failed]",
			error.message ?? "unknown error",
			error.stdout ? String(error.stdout).trim() : "",
			error.stderr ? `[stderr]\n${String(error.stderr).trim()}` : "",
		]
			.filter(Boolean)
			.join("\n");
	}
}
```

- [ ] **Step 4: Commit**

```bash
git add src/platforms/
git commit -m "feat: add platform awareness scripts (linux/macos/windows)"
```

---

### Task 5: session-start.js (merged banner + awareness)

**Files:**
- Create: `src/session-start.js`

- [ ] **Step 1: Verify platforms exist**

```bash
ls src/platforms/
```
Expected: `linux.js  macos.js  windows.js`

- [ ] **Step 2: Create src/session-start.js**

```javascript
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
```

- [ ] **Step 3: Smoke test — run the script directly**

```bash
node src/session-start.js
```
Expected: output starts with `===== SESSION =====`, shows Project/Path/Git/Time, then followed by `===== SYSTEM =====` section.

- [ ] **Step 4: Commit**

```bash
git add src/session-start.js
git commit -m "feat: add merged session-start (banner + awareness)"
```

---

### Task 6: Notification scripts (copy from claude-notify)

**Files:**
- Create: `src/notify.js`
- Create: `src/stop.js`
- Create: `src/notification.js`

- [ ] **Step 1: Create src/notify.js**

```javascript
#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";

const AUTO_DISMISS_MS = 8_000;
const KITTY_DESKTOP_ENTRY = "kitty";
const FOCUS_PID_HINT = "pi-focus-pid";

let notifyFnCache;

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
```

- [ ] **Step 2: Create src/stop.js**

```javascript
#!/usr/bin/env node
import { sendNotification, folderName, readStdin } from "./notify.js";

function isSubagentContext(input) {
	if (process.env.CLAUDE_SUBAGENT === "1") return true;
	if (process.env.CLAUDE_SUBAGENT_ID?.trim()) return true;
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
```

- [ ] **Step 3: Create src/notification.js**

```javascript
#!/usr/bin/env node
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

	if (raw.trim()) process.stdout.write(raw);
}

main().catch(() => {}).finally(() => process.exit(0));
```

- [ ] **Step 4: Smoke test stop.js**

```bash
echo '{"cwd":"/home/osmarg/Code/claude-harness"}' | node src/stop.js
```
Expected: exits 0, no errors (notification fires if notify-send available)

- [ ] **Step 5: Commit**

```bash
git add src/notify.js src/stop.js src/notification.js
git commit -m "feat: add notification scripts (stop, notification, notify shared)"
```

---

### Task 7: Create GitHub repo and push

**Files:** none (git operations only)

- [ ] **Step 1: Create GitHub repo**

```bash
gh repo create osmargm1202/claude-harness --public --description "Claude Code plugin: session awareness, banner, and desktop notifications in one." --source . --remote origin --push
```
Expected: repo created, branch pushed, URL printed.

- [ ] **Step 2: Verify push**

```bash
git log --oneline origin/main
```
Expected: all commits visible.

---

### Task 8: Delete old repos and update marketplace

**Files:**
- Modify: `~/.claude/plugins/known_marketplaces.json`

- [ ] **Step 1: Delete the 3 old GitHub repos**

> **CAUTION:** This is irreversible. Confirm before running.

```bash
gh repo delete osmargm1202/claude-awareness --yes
gh repo delete osmargm1202/claude-banner --yes
gh repo delete osmargm1202/claude-notify --yes
```

- [ ] **Step 2: Remove old local clones**

```bash
rm -rf ~/Code/claude-awareness ~/Code/claude-banner ~/Code/claude-notify
```

- [ ] **Step 3: Update known_marketplaces.json**

Edit `~/.claude/plugins/known_marketplaces.json`. Find the `"osmargm1202"` entry and update `source.repo` to `osmargm1202/claude-harness`:

```json
"osmargm1202": {
  "source": {
    "source": "github",
    "repo": "osmargm1202/claude-harness"
  },
  "installLocation": "/home/osmarg/.claude/plugins/marketplaces/osmargm1202",
  "lastUpdated": "2026-06-18T05:20:16.654Z",
  "autoUpdate": true
}
```

- [ ] **Step 4: Reinstall plugin via Claude Code**

Run in a new terminal:
```
/plugin update osmargm1202
/plugin install claude-harness@osmargm1202
```
Expected: plugin installs from new repo, SessionStart/Stop/Notification hooks active.
