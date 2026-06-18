import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SCRIPT = String.raw`
section() { printf '\n===== %s =====\n' "$1"; }
cmd_path() { command -v "$1" 2>/dev/null || true; }
has_cmd() { command -v "$1" >/dev/null 2>&1; }
os_pretty() { . /etc/os-release 2>/dev/null && printf '%s' "\${PRETTY_NAME:-$NAME}" || uname -s; }
virt_container() { systemd-detect-virt --container 2>/dev/null || printf 'none'; }
is_toolbox() {
  [ -n "\${TOOLBOX_PATH:-}" ] && return 0
  [ -f /run/.containerenv ] && grep -qi 'toolbox\|com.github.containers.toolbox' /run/.containerenv && return 0
  return 1
}
is_distrobox() {
  [ -n "\${DISTROBOX_ENTER_PATH:-}" ] && return 0
  [ -f /run/.containerenv ] && grep -qi 'distrobox' /run/.containerenv && return 0
  return 1
}
host_exec() {
  if has_cmd distrobox-host-exec; then distrobox-host-exec "$@" 2>/dev/null
  elif has_cmd flatpak-spawn; then flatpak-spawn --host "$@" 2>/dev/null
  else return 127; fi
}
host_exec_available() { has_cmd distrobox-host-exec || has_cmd flatpak-spawn; }
host_os_pretty() { host_exec sh -lc '. /etc/os-release 2>/dev/null && printf "%s" "\${PRETTY_NAME:-$NAME}" || uname -s'; }
host_virt_any() {
  out="$(host_exec systemd-detect-virt 2>/dev/null || true)"
  [ -n "$out" ] && printf '%s' "$out" || printf 'none'
}

section 'SYSTEM'
printf 'Date: %s\n' "$(date)"
printf 'User: %s\n' "$(whoami)"
printf 'Host: %s\n' "$(hostname)"
printf 'PWD: %s\n' "$(pwd)"
printf 'Shell: %s\n' "\${SHELL:-N/A}"
printf 'Tmux: %s\n' "\${TMUX:+yes}\${TMUX:-no}"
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
