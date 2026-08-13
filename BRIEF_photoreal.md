# BRIEF: photoreal — photo-real woman characters for Dancy via codex image generation

Language rule: report/converse in Korean; all work products (code, filenames, commit messages, comments) in English.

## Background

This worktree is a checkout of the Dancy desktop pet app (Electron). Read these first:
- `README.md` — what the app is
- `src/renderer/character.js` — the character engine. A `Character` renders one of several `body` types (`blob`, `human`, `adult`, `robot`, `cat`, `forest`, `soot`) on a 96x96 design grid, driven by a smoothed pose object (`armL`/`armR` angles where 0=down and PI=up, `footLX/footLY/footRX/footRY` offsets, `lean`, `headTilt` head rotation, `bend` waist rotation, `y` jump lift, `blink`, `mouth`, etc.). `draw()` mirrors the canvas horizontally for `facing = -1`, so bodies are authored facing +x.
- `src/renderer/app.js` — how settings/behaviors drive the character.
- `src/main.js` — `CHARACTERS` array + `CHARACTER_LABELS` feed the tray/context menu.

The owner rejected the previous canvas-drawn "realistic" models as still too cartoonish. The goal now: **photo-realistic adult woman characters built from AI-generated image parts**, assembled and animated by the existing pose system. Style target: realistic photographic look (soft studio light), tasteful and fully clothed (office wear / casual wear). Not based on any real person.

## Tasks (in order)

1. **Probe codex image generation.** Run `codex exec -m gpt-5.6-sol --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check` with a short prompt asking it to generate a test image (it may have an image tool, or use any available OpenAI image API/key in the environment) and save a PNG into this worktree under `probe/`. If codex cannot produce images at all, STOP and write the marker with `BLOCKED: no image generation path` plus a Korean explanation of what you tried.

2. **Generate body-part sprites for TWO characters** (`hana`: long dark hair, white blouse + black skirt + heels, office look; `jina`: tied-back brown hair, knit top + jeans + sneakers, casual look). For each character generate transparent-background PNG parts, consistent lighting and identical style within a character, all facing slightly right of frontal (the app mirrors for the other direction):
   - `head.png` (head + neck + hair)
   - `torso.png` (torso only, no arms, no head)
   - `armL.png`, `armR.png` (full arm with hand, authored hanging straight DOWN, shoulder at the top)
   - `legL.png`, `legR.png` (full leg with shoe, authored straight, hip at the top)
   Roughly 512px on the long side per part. If per-part generation proves unreliable, an acceptable fallback: generate one full-body image per character and cut it into those parts (document which route you took).

3. **Install assets** at `src/renderer/assets/photo/<name>/` with a `meta.json` per character:
   ```json
   { "scale": <px-per-96grid-unit>,
     "head":  { "anchorX":, "anchorY":, "gridX": 48, "gridY":, "pivotGridY": },
     "torso": { ... }, "armL": { "shoulderGridX":, "shoulderGridY":, ... }, ... }
   ```
   Anchors = pixel point inside the PNG that maps to the given 96-grid coordinate; arms/legs pivot at their top anchor. Design the schema as you see fit — it just has to be what your renderer reads.

4. **Implement a `photo` body type** in `src/renderer/character.js`:
   - async-load the parts once per preset (Image objects; render nothing but the existing blob until loaded)
   - draw order: legs (footX/footY offsets swing them), torso (waist `bend` rotation), arms rotated by `armL`/`armR` about their shoulder anchors, head last with `headTilt` about the neck
   - reuse the existing shadow/facing/lean/squash transform in `draw()` — dispatch `case 'photo'` like other bodies
   - register presets `hana`, `jina` in `PRESETS` (with `body: 'photo'`, `dir` = asset folder) and add both to `CHARACTERS`/`CHARACTER_LABELS` in `src/main.js`; tray icon: draw the head PNG scaled into the 32px canvas
   - graceful fallback: if assets are missing at runtime, fall back to the `adult` renderer so the app never breaks
5. **Verify:** `npm install` is NOT needed (node_modules exists in the main checkout — run `npm install --no-audit --no-fund` here if the worktree lacks it). Launch with:
   `DANCY_FORCE_SOURCE=off DANCY_SHOT_PATH=<worktree>\shot.png npx electron . --dancy-debug`
   Change character via `%APPDATA%\dancy\settings.json` BUT restore the user's original value afterward (read it first, remember it). Capture `shot.png` for both hana and jina, save copies as `VERIFY_hana.png`, `VERIFY_jina.png` in the worktree root. Kill only electron processes you started.

6. **Commit** everything on this worktree's branch (`spadle/photoreal`) with a clear message. Do NOT push. Do NOT merge.

## Marker protocol

Append ONE line to `photoreal-status.txt` in the worktree root only when a milestone is genuinely done (commit included where applicable):
- `PROBE-OK <route used>` or `BLOCKED: <reason>`
- `ASSETS-DONE <n> parts`
- `RENDERER-DONE`
- `VERIFIED commit=<sha>`
Then write a short Korean report `REPORT_photoreal.md` (what was generated, which route, how assembly works, known limitations).

## Hard stops

- Do NOT touch the main checkout at `C:\Users\po\Documents\my_project\dancy\dancy` in any way.
- Do NOT push, do NOT merge to main.
- Do NOT kill electron.exe processes you did not start (the owner's own Dancy may be running from the main checkout).
- Image content: adult, fully clothed, tasteful, no real-person likeness, no logos.
- If codex has no image path (task 1 fails), stop after writing the marker — do not fake assets with canvas drawings.
