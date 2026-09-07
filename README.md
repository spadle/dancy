# Dancy — Agent Office

A tiny, transparent desktop office for the AI agents running on your machine. Each session gets an original pixel character, a desk and a project nameplate. Furniture sits directly on your desktop; there is no background panel or floor.

## Using Dancy

Run `release/Dancy-portable.exe` on Windows. Dancy appears near the bottom-right of your primary display. Drag any desk, character, couch or arcade cabinet to move the entire group. Empty space passes clicks through to the desktop. Right-click a visible object or use the tray icon for settings.

The default strip is only 82 pixels tall. Small / Medium / Large use crisp 1x / 2x / 3x pixels. Six desks fit in a 508-pixel-wide strip at Small. Window changes keep the bottom edge fixed, and larger scales compress to fit the display. New desks wait briefly for departing desks to clear.

The menu offers provider toggles, scale, opacity (100/85/70%), optional keyboard sounds (off by default), always on top, start at login, show/hide, rescue to the cursor's display and Quit. Settings live in Electron's user-data `settings.json`; environment overrides are never saved. Leave the portable executable in a stable location when enabling start at login.

## The characters

- Claude: an orange crab with clacking claws and sleepy bubbles.
- Codex: an off-white cube robot with a teal eye bar and a spinning head.
- Gemini: a floating blue-purple star spirit that twinkles.
- Grok: a dark cosmic critter with an antenna and little rocket hops.
- Ollama: a fluffy llama that chews between tasks.

All artwork is procedural and original. Multiple instances get scarf colors and small numbers. Duplicate project names have short suffixes; long names are shortened to fit their nameplates.

## Session behavior

Recent file activity means working: the character types at a glowing monitor, with occasional stretches or a sip. After about 20 seconds without activity it becomes idle; after another 10 seconds it walks to the couch or arcade. New activity sends it hurrying back. Sessions stale for 30 minutes depart with a stretch and wave, then their desks sink away.

A clear pending question or approval signal that remains unanswered for five seconds enters **needs-input**. The character stands beside its desk holding a bobbing wooden **!** picket sign in its hand or claw; the monitor pulses and the project name remains visible. The strip briefly widens to give the standing character space clear of the desk. New file activity clears the sign immediately and restores the compact spacing. Ended sessions always leave normally. This attention state takes priority when selecting up to six sessions, with at most two recent sessions per provider/project.

## Local detection and privacy

Dancy polls approximately every three seconds. It never starts an LLM CLI, reads credentials, captures audio, or sends session data to a remote service. The renderer cannot access Node or the network.

| Provider | Signal | Limits |
| --- | --- | --- |
| Claude Code | Recent `~/.claude/projects/*/*.jsonl`; cached cwd metadata and file size/mtime | Temporary internal projects are filtered. Unmatched tool uses in a bounded tail can signal input/approval after five quiet seconds. A slow tool can resemble an approval wait. Plain completed answers stay idle. |
| Codex CLI | Today's and yesterday's `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`; cached `payload.cwd` | Explicit user-input calls and approval-request events can signal attention. Ordinary exec calls never do. Approval-bypassing sessions may never emit a supported request. |
| Gemini CLI | Recent `tmp/*/chats/session-*.json` or session JSONL files; `.project_root` when available | Best effort; opaque hashes use a generic project label. History mappings alone never imply a live agent. No inferred needs-input state. |
| Grok CLI | `~/.grok/active_sessions.json`, checked for staleness and PID liveness when present | Unknown/malformed entries are ignored. No inferred needs-input state. |
| Ollama | Local `127.0.0.1:11434/api/ps`, every ten seconds with a 500 ms timeout | One desk for the first loaded model. Loaded means working here; it does not prove active token generation. No inferred needs-input state. |

Metadata is cached; unchanged files use stats only. Claude and Codex read at most the final 16 KiB on a change to look for explicit pending tools or requests. No transcript text is displayed or persisted. Debug mode logs provider, project name and state, so treat debug logs and screenshots as private. A stale process without a usable PID is inferred from file activity and can remain visible until the 30-minute timeout. Detectors fail silently when a provider is missing or unavailable.

## Development

Requires Node.js, npm and Windows for the portable build.

```powershell
npm ci
npm start
npm run debug
npm test
npm run test:shell
```

The shell test launches its own isolated Electron instance and stores all fixtures and settings under `.verification/`. It checks geometry, alpha hit testing, renderer isolation, menu callbacks and settings privacy. It never enables start at login.

For a looping demonstration, run this in one terminal:

```powershell
npm run demo
```

Then in another terminal:

```powershell
$env:DANCY_FAKE_SESSIONS = Join-Path (Get-Location) '.verification/demo-sessions.json'
$env:DANCY_SHOT_PATH = Join-Path (Get-Location) '.verification/office.png'
npm run debug
```

The demo changes every eight seconds: working, a picket-sign request, recovery, lounge breaks, new providers, duplicate projects and departures. Fake mode replaces all real detectors. Its JSON is an array of `{ "id": "a", "provider": "claude", "projectName": "example", "state": "working" }`; states are `working`, `idle`, `needs-input`, `ended`. The watcher retains the last valid snapshot during partial writes and also polls as a fallback. Remove the two environment variables or use a fresh terminal to restore real detection. `DANCY_SHOT_PATH` captures the office every three seconds, with or without debug mode.

```powershell
node scripts/debug-sessions.js --dancy-debug
node scripts/verify-real-sessions.js --dancy-debug
npm run dist
Copy-Item dist/Dancy-portable.exe release/Dancy-portable.exe
```

The read-only verification script checks the current worktree's Codex metadata and the reference Claude project, then replays timestamps to test thresholds without altering their files. Packaging uses electron-builder's Windows portable target, maximum compression and en-US resources. Product and executable names remain Dancy.

## Roadmap and known limits

Shipped: compact transparent stickers; five provider detectors; six bounded desks; original animated characters; lounge/arcade lifecycle; best-effort input signs; settings, tray, demo harness and portable Windows build.

Future work: richer provider-specific lifecycle events, stronger distinction between approvals and long-running Claude tools, better Gemini hash-to-project mapping, and native accessibility beyond the tray menu. The canvas is visual; it does not expose each individual character as a screen-reader control. Cross-platform packaging and session-control actions are not implemented. Dancy observes sessions; it never answers questions or approves tools for you.
