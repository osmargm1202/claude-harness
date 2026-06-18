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
