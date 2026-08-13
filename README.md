# Dancy

A tiny desktop buddy — about the size of a fingernail — that lives on your screen
with no window frame, listens to whatever your computer is playing (or your mic),
and dances to it.

![what it does](docs/preview.png)

## What it does

- **Twelve characters** to pick from in the menu: Dancy and Kiwi (blobs), Momo
  and Dex (chibi humans), Bolt (robot), Mochi (cat), two Ghibli-inspired
  spirits — Moku (a leaf-hatted forest spirit) and Susu (a fluffy soot sprite) —
  plus grown-up women Yuna and Ara, and photo-real Hana and Jina. Heads tilt and upper bodies bend
  independently of the body, so characters move in parts instead of like a
  sticker. All share the same dance and behavior engine; the tray icon follows
  your pick. Hana and Jina are assembled from generated photographic body-part sprites.
- **Basketball!** Summon a hoop from the Stuff menu — it comes with two balls.
  Dancy shoots hoops on its own (grabs a ball, dribbles over, jumps, shoots —
  makes are random), and you can play too: drag Dancy over a ball to pick it
  up, then fling Dancy at the hoop. Get the angle right and the ball drops
  through the net, the backboard flashes **GOAL!**, and a fanfare plays.
- **A big pool of random actions, picked to fit the moment**: reading on the
  park bench, chasing a stray cat that trots across your screen, sitting on
  the ground watching the sky, turning its back to you (with a sneaky glance
  over the shoulder), lying down for a roll-around, scrolling a tiny phone,
  morning jumping jacks, humming, dusting itself off, wiping its brow after a
  dance, and admiring the plant once it blooms. Morning favors exercise;
  late night favors lying down and dozing.
- **Made to grab your attention.** Dancy watches your cursor and its eyes follow
  it around the screen — and sometimes it gets up and physically follows the
  mouse, trotting after it. Click it for a surprised/giggly/wavy reaction, rub
  it back and forth to pet it (hearts!), double-click for a celebration, and
  fling it with a fast drag-release — it tumbles across the screen flailing,
  bounces, and stands up dizzy. While you hold it, it dangles from your cursor
  and swings with your hand. Come back after being away and it waves hello;
  leave it bored and it knocks on the inside of your screen. The beach ball can
  be flung the same way.
- **Knows the edges of your screen.** Sometimes it climbs the side of the
  screen paw-over-paw, hangs at the top, then drops off flailing. Or it walks
  off the edge to hide, waits, peeks back out, and pops back in (peekaboo).
  With a boombox around it hops on top and sits with its legs swinging.
- **Listens to system audio** (Windows WASAPI loopback — no cables, no stereo mix
  needed) or the **microphone**, switchable from the menu.
- **Finds the beat.** When music starts, Dancy first bounces reactively to the raw
  sound energy ("feeling it out"), and after a few seconds of repetitive beats the
  tempo tracker locks phase and every move lands **on** the beat.
- **Matches the genre.** A rough classifier (tempo, bass/treble balance, beat
  regularity) picks a dance that fits: EDM → rave, hip-hop → groove, rock →
  headbang, classical → sway, funk → shuffle, pop → bounce. You can also pin any
  style manually (including Robot).
- **Reacts to talking.** Speech (voice-band energy, syllabic rhythm, no beat) makes
  Dancy listen: head tilts, nods, and the occasional "?" bubble.
- **Lives on your screen.** Frameless, transparent, always-on-top, click-through
  everywhere except the character itself. Drag it anywhere with the left mouse
  button. When nothing is happening it blinks, looks around, stretches, wanders
  along the screen, and eventually falls asleep (Zzz).
- **Owns stuff.** Enable things under **Stuff** in the menu and Dancy walks
  offscreen and carries them back in. Every object is its own tiny frameless
  window you can grab and move anywhere, and Dancy walks over to whatever it
  needs before using it:
  - **Plant pot** — grows very slowly (hours) while the app runs, faster when
    it's quiet and Dancy is idle. Dancy wanders over, pulls out a watering can,
    and waters it (watering and lamplight speed up growth). Five stages from
    sprout to bloom; right-click the pot for "water it" and a growth report.
  - **Light stand** — placed beside the plant so it can shine on it. If you
    drag the pot somewhere else, Dancy notices and pushes the lamp over to the
    plant's new spot. Auto-on in the evening, off in the morning, or toggle it
    from its right-click menu.
  - **Beach ball** — Dancy plays with it: walks up, winds up, and kicks it
    across the screen with real bounce-and-roll physics.
  - **Boombox** — plays an actual synthesized groove through your speakers,
    which Dancy then hears via the loopback and dances to. Right-click for
    play/stop; Dancy sometimes presses play itself when bored.
  - **Cookie jar** — Dancy lifts the lid, takes a cookie, and munches it with
    crumbs everywhere. Cookies respawn.
- **Solo moments.** When it's quiet, the character also reads a book, juggles,
  blinks, stretches, wanders, and eventually falls asleep (Zzz).
- **Right-click the character** (or the tray icon) for the menu: character,
  audio source, dance style, stuff, size (Tiny / Nail / Small / Big), wander
  on/off, always-on-top, start at login, hide, quit. Double-click for a little
  celebration.

## Run it

```bash
npm install
npm start
```

Debug mode (logs BPM / mode / genre to the console):

```bash
npm run debug
```

## Build a standalone portable .exe

```bash
npm run dist
```

The portable executable lands in `dist/`.

## How the beat tracking works

1. An `AnalyserNode` produces a spectrum every frame; the positive **spectral
   flux** (bass-weighted) forms an onset-strength envelope.
2. Every 0.5 s the envelope (resampled to a uniform 100 Hz grid, detrended) is
   **autocorrelated** over lags for 60–180 BPM, with harmonic support at the
   double period and a mild log-normal prior around 120 BPM.
3. The best beat **phase** is found with a comb search over one period, then
   nudged PLL-style on later updates so the visual beat never jumps.
4. Confidence comes from autocorrelation peakiness plus BPM stability over time;
   below the lock threshold the character stays in reactive mode, and after a
   dropout it coasts on the old tempo for a few seconds before giving up.

Verify the estimator offline against a generated reference track:

```bash
node scripts/make-test-beat.js beat.wav 120   # kick/snare/hat pattern at 120 BPM
node scripts/test-tempo.js beat.wav           # -> estimated BPM: 120.0
```

## Project layout

```
src/
├── main.js               # window, tray, menus, drag, wander, loopback handler
├── preload.js            # contextBridge IPC allowlist
└── renderer/
    ├── index.html
    ├── audio-engine.js   # capture, onset envelope, tempo/phase lock, speech, genre
    ├── character.js      # procedural character: poses, dances, particles, drawing
    └── app.js            # glue: modes -> behaviors, pointer interaction, tray icon
scripts/
├── make-test-beat.js     # reference WAV generator
└── test-tempo.js         # offline tempo estimator check
```

## Roadmap (later versions)

- More characters / skins
- Playlist-aware genre hints, better classifier
- macOS / Linux system-audio capture
- Multiple buddies dancing in sync
