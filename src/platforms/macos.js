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
printf 'Shell: %s\n' "\${SHELL:-N/A}"
printf 'Tmux: %s\n' "\${TMUX:+yes}\${TMUX:-no}"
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
