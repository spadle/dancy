# Agent Office architecture

The Electron main process owns settings, window geometry and a provider registry. Each detector discovers local session metadata, caches project mappings and uses stat observations for activity. Changed Claude/Codex files additionally receive a bounded tail scan for pending input. A shared configuration defines all thresholds and session caps. Provider failures are isolated.

An allowlisted, sandboxed preload sends display records to a procedural canvas. Each session owns a desk and a character with working, break, attention and departure animations. Furniture is drawn directly on transparency, with no room or platform. Any visible object moves the whole group; transparent pixels pass clicks through. Departing desks remain until their exit completes, and arrivals wait when all six slots are occupied.

The default renderer uses one physical pixel per logical pixel and a compact 82-pixel window height. Larger integer scales retain nearest-neighbor rendering. Window growth and shrinkage preserve the bottom edge. Nameplates are fitted to available desk width.

Verification uses local fake-session JSON, a looping demo, provider/attention tests, an isolated native shell harness and window captures. Test overrides are never settings. Packaging retains the Dancy portable executable name. Logs, fixtures, screenshots and milestone journals remain untracked.
