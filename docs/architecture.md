# Agent Office architecture

The Electron main process owns settings, window geometry and a provider registry. Detectors discover local session metadata without reading conversation content beyond a bounded metadata prefix. Cached stat observations determine activity. Provider failures are isolated.

An allowlisted preload sends sanitized display records to a procedural canvas scene. Each session owns a desk and a character with working, break and departure animations. The scene retains departing desks until their exit completes, then requests a smaller window anchored at the bottom right.

Verification uses local fake-session JSON, a looping demo, detector tests and window captures. Test overrides are never settings. Packaging retains the Dancy portable executable name.
