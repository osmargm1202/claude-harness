# claude-harness Design

**Date:** 2026-06-18  
**Status:** Approved

## Goal

Consolidate three Claude Code plugins (`claude-awareness`, `claude-banner`, `claude-notify`) into a single monorepo plugin called `claude-harness`. One GitHub repo, one marketplace entry, all hooks.

## Architecture

Single plugin, three hooks, six source files.

```
claude-harness/
├── .claude-plugin/
│   ├── plugin.json       # all hooks declared here
│   └── marketplace.json  # single-plugin marketplace for osmargm1202
├── src/
│   ├── session-start.js  # merged: banner header + awareness platform detection
│   ├── platforms/
│   │   ├── linux.js      # from claude-awareness
│   │   ├── macos.js      # from claude-awareness
│   │   └── windows.js    # from claude-awareness
│   ├── notify.js         # from claude-notify (shared notification logic)
│   ├── stop.js           # from claude-notify (Stop hook)
│   └── notification.js   # from claude-notify (Notification hook)
└── package.json
```

## Hooks

| Hook | Script | Timeout | Purpose |
|------|--------|---------|---------|
| `SessionStart` | `session-start.js` | 15s | System context + session header |
| `Stop` | `stop.js` | 5s | Desktop notification on done |
| `Notification` | `notification.js` | 5s | Pass-through + desktop notification |

## session-start.js (merged)

Outputs to stdout (injected as system context):

1. Banner section: `===== SESSION =====`, Project, Path, Git branch+status, Time
2. Awareness sections: SYSTEM, CONTAINER HOST (if applicable), WORKSPACE, GIT (via platform scripts)

Reads stdin for cwd (hook payload). Platform detection via `process.platform` → delegates to `src/platforms/`.

## Cleanup

Delete GitHub repos after creation and verification:
- `osmargm1202/claude-awareness`
- `osmargm1202/claude-banner`
- `osmargm1202/claude-notify`

Update `known_marketplaces.json` to point to new repo.
