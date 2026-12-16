---
title: Pages
summary: The five sections (FX, SND, CLIPS, KEYS, MIX), their second pages and the pages laid over them.
sources: [src/lpgrid/07-pages.js, src/lpgrid/07-actions.js, src/lpgrid/08-render.js]
updated: v3.58
---

# Pages

A section key picks a section; the same key again flips to its **second page** (`page2`). FX and CLIPS open on their
second page (`mainPage2`; the table lists pages in the order they open). In code every section is one object in `PAGES` (`src/lpgrid/07-pages.js`) with
`desc(r, c)` (how a pad looks) and `down(r, c)` (what a press does), plus `geo()` for layout-dependent rows.

| section | first page | second page (key again) |
|---|---|---|
| **FX** | effect settings: 4 sliders of the focused effect, effects listed on the right, X / Y / XY PAD shortcuts on the top row | pick effects: tap = on/off per track, hold = its settings |
| **SND** | pick sound: tabs on the top row (KITS, BASS, SYNTH, PADS, REAL, HITS, FX, LOOPS), 32 slots per tab (all tabs, KITS included, use the same pad colour), a small keyboard with ALL (loop tracks: CHOP on row 6, slices instead of the keyboard) | edit sound: ATTACK, DECAY (top = HOLD), CUTOFF, HIGH PASS, RESONANCE, GAIN, VOLUME, GLIDE (+ MONO/POLY above) |
| **CLIPS** | step editor: 2 preview rows, steps (16/32 pads; 2 steps per pad past 32), keyboard; kit tracks: ONE NOTE | clip slots (rows 2–5), 4 scenes + ↑ / ↓ + STOP ALL, keyboard; optional STOP row. ↑ / ↓ (columns 6–7 of the scene row) scroll the slot rows and the scenes together through 16 slots (`clipOff`, `MAX_SLOTS`); the step editor's preview rows follow |
| **KEYS** | piano keyboard (4 octaves); kit / loop tracks: REPEAT row, 12 drum or slice pads, LATCH / FULL VEL, one-octave keyboard (loop tracks: slice pads instead) | fret layout (fourths) |
| **MIX** | SOLO on the top pad row (dim yellow, bright when on; exclusive — hold one + tap others for several; hold one or several SOLOs together, each ≥ 0.5 s = mute every other track, again = unmute them; `soloGesture`), faders below it (`mixLvl`), MUTE at the bottom. MUTE / SOLO silence the sequencer only (`bus[i].seq` gate); what you play live — pads, MIDI keys, ARP / REPEAT — always sounds | live level meters per track (−48…0 dB, peak hold); each column is also an invisible volume fader (bottom row = lowest, top = highest; CLEAR + tap clears its volume automation); no MUTE / SOLO here |

## Pages laid over the sections
In order (first match wins, `OVERLAY_PAGES`): **MIDI** (opens on ARP & LATCH per track; MIDI again = input routing: per track, rows M1–M4 = MIDI input slots (● = a device is connected; the slot's source picked in Settings > MIDI shows on a second line), then CLIPS, AUTO KBD, MUTE),
**XY pad** (part of FX page 2), **PROJECTS**, **SETTINGS** (grid settings), **CLICK SETTINGS** (hold CLICK).
`onOverlay()` tells whether one is showing; `closeOverlays()` closes them.

## Notes on the pages
- Detected notes (keytones) blink on every on-screen keyboard: the KEYS piano (exact note), and the one-octave keyboards — SND, CLIPS, the step editor with one octave, kit / loop keyboard rows — by note name in any octave (`ktDetected`). FX and MIX never show them.
- Played notes flash (own track pink, other tracks blue) on KEYS and the step editor's keyboard.
- Step editor keyboard: with a step selected, a key adds / removes its note on that step. While playing without REC a key never adds (free play isn't stored) but still removes a note the step has; with REC on the keys record live.
- Step editor keyboard: the current note (the one an empty-step tap writes, `tr.last`; ONE NOTE: the note shown) is shown active and flashes like the edited effect on FX (`sel` ↔ `selpage`; never the plain key colour). Indicator blinking (`blinkLoop`) runs at 8 flips per beat: on and off for a 1/32 each.
- Step editor playhead: shown while playing on clips with notes that are playing, and on empty clips / empty slots too (so you can see where you are before writing).
- Step editor, cut: hold CLEAR + the first and last step pad of a region (or one pad) for 3 s (`STEP_CUT_MS`) to cut those steps out of the clip — notes and automation in it go, everything after moves left, the clip is that many steps shorter; a note running into the cut is shortened. A quick CLEAR + tap still just clears a step.
- Step editor, DUP: holding DUP for 3 s (without tapping a pad) when one half of the clip is empty and the other is filled copies the filled half into the empty one (`dupHalf`, one UNDO); a tap, or both halves empty or filled, works as usual.
- Step pads are silent: tapping a step to add or remove a note makes no sound (the keyboard plays).
- CLIPS: the active scene (every track with a clip in that row is playing it) flashes like the current note (`sel` ↔ `selpage`).
- Loop tracks: the two bottom rows are slice pads instead of a piano keyboard on SND, CLIPS and KEYS — 8 per row, counted from the bottom left: slices 1–8 on the bottom row, 9–16 on the row above (so holding CHOP and tapping a pad sets that many slices the same way) (`slicePad`, `sliceKeyDesc`); up to 16 slices (`MAX_SLICES`), 16 by default (`sliceCount`; was 8 before v3.51); pads past the last slice are dark (SND: hold CHOP + tap one to chop into that many).
- KEYS, loop tracks: left of the 12 slice pads two switches set how a slice plays (`SLICE_SW`): **GATE** (row 3, only while you hold the pad) and **SLICE ONLY** (row 4, just its own chopped part; on by default). Both off = from the slice to the end of the loop; GATE without SLICE ONLY runs on through the loop, wrapping round. (Before v3.50: one of TO END / GATE / SLICE ONLY.)
- SND, saving sounds: SAVE, SAVE (or armed SAVE + tap the lit slot) saves the selected instrument's sound into its own slot — its levels (SND sliders) and the track's effects (on/off + settings) (`saveSound`). The slot shows ★; picking it gives that sound and, unless it's one note of a kit, its effects (`applySavedFx`); `presetL` uses it, so automated sound changes do too. CLEAR + tap the slot = the built-in sound again (`removeSound`). Stored in `localStorage` `lpgrid-sounds` (`userSnds`), apart from the settings, on this browser only (not in projects).
- Track buttons 1–8: a track without clips shows the theme's *Tracks without clips* colour ([Themes](themes.md)).
- LP Mini differences come from [Layouts](layouts.md) (`geo()`), not from the pages' own code.
