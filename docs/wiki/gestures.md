---
title: Gestures
summary: Every tap / hold / double-tap / swipe, on screen, on the Launchpad and on the computer keyboard.
sources: [src/lpgrid/06-ui-build.js, src/lpgrid/07-actions.js, src/lpgrid/07-pages.js, src/lpgrid/09-settings.js]
updated: v3.59
---

# Gestures

Round keys act **on press** (key down), except where a hold does something else (then the tap acts on release).
Holds are 600 ms unless noted. Renaming by double-tap needs RENAME BTNS (grid settings) and never fires from the Launchpad.

## Round keys
| key | tap | hold / other |
|---|---|---|
| PLAY/STOP | start / stop (on press) | keep holding = REC on/off as well |
| REC | REC on/off (REC WAITS: armed until your first note) | — |
| section keys | open section; again = its second page | — |
| PROJECTS (A) | projects page | LP Mini: again = next page of slots |
| SAVE (B) | arm (blinks), then tap a slot; again = save in place. On the SND page (both pages) it saves the selected instrument's sound into its own slot instead of the project (Cmd/Ctrl+S still saves the project) | hold = cancel |
| DUP / CLEAR | latch on (blinks) until used; tap again = off | hold = on while held; SAVE / DUP / CLEAR cancel each other; any other round key cancels them |
| SETTINGS (round) | open grid settings | hold = MIDI learn on / off ([MIDI learn](midi-learn.md)) |
| UNDO | undo | hold = REDO |
| CLICK | click on/off | hold = click settings |
| TAP TEMPO | tap the tempo | hold 0.7 s = round to 5 BPM; 2 s = beat blink off |
| track 1–8 | select track (TRACK PAGES: KEYS → CLIPS → SND → FX, bottom up) | TRACK PAGES: hold = other subpage |

## Pads (selected cases)
| where | gesture | does |
|---|---|---|
| CLIPS slot | tap | launch / queue / stop; empty slot = new clip + REC; recording clip = stop at next bar |
| step | tap | empty: add last note · filled: select · selected: clear |
| step | hold | clip ends there (up to 64) |
| step | CLEAR + tap / swipe | clear every note on it (ONE NOTE: only that note) |
| DUP (step editor) | hold 3 s (no pad) when one half of the clip is empty and the other has notes / automation | copies the filled half into the empty half (`dupHalf`, `DUP_HALF_MS`); DUP flashes while it counts (only when the copy is possible; tapping a pad stops it); a tap still switches DUP on as usual |
| steps | hold CLEAR + the first and last step pad of a region (or one pad) for 3 s | cut those steps out: their notes / automation go, later steps move left, the clip gets shorter (`armStepCut`, `cutSteps`; one UNDO undoes the cut) |
| step | DUP + tap, then tap / swipe | copy, then paste |
| FX pick | tap / hold | effect on/off / open its settings |
| PROJECTS slot | double-tap (screen) | rename |
| PROJECTS slot | CLEAR + tap | delete a save |
| loop pad (SND) | drop a WAV/MP3 | replace that slot's sound |
| any | swipe | draws across pads (faders, steps, paste) |

## Computer keyboard
| keys | does |
|---|---|
| A W S E D F T G Y H U J K O L P ; ' | piano (C upwards) on the selected track |
| Z / X | octave down / up |
| 1–8 | select track; with TRACK PAGES like the track buttons: tap = next page (KEYS → CLIPS → SND → FX), hold = other subpage |
| Cmd+S / Ctrl+S | save the project: in place, or into the first empty slot for a new one (`quickSave`); on the keytones page it is passed to LP grid (`kt: save`) |
| Cmd+, / Ctrl+, | settings side panel open / closed, like the gear (`toggleSettingsPanel`); on the keytones page it is passed to LP grid (`kt: settings`) |
| N , . / M | FX, SND, CLIPS, KEYS, MIX · B = MIDI |
| ↑ / ↓ | previous / next section (MIDI, MIX, FX, SND, CLIPS, KEYS) |
| ← / → | previous / next track |
| Space | PLAY/STOP · `]` CLICK · `\` REC · `§` / `` ` `` TAP TEMPO |
