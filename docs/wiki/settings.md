---
title: Settings
summary: Grid settings (pads) and the Settings panel, with defaults.
sources: [src/lpgrid/02-state.js (PREFS), src/lpgrid/markup.html, src/lpgrid/09-settings.js]
updated: v3.60
---

# Settings

Two places: **grid settings** (SETTINGS key, on the pads — `PREFS`) and the **Settings panel** (⚙, a side
panel with LP GRID / KEYTONES / AUDIO / MIDI tabs and a filter box at the top). Both are saved in `lpgrid-prefs`. The panel uses keytones' look and follows keytones' **UI hue / tint**
(keytones Settings > COLORS > UI; read from `keytones-ui-hue-v1` / `keytones-ui-tint-v1`, live via the `storage` event).

## Grid settings (pads)
| pad | default | does |
|---|---|---|
| FLASH 1–8 | on | track buttons flash with their notes |
| FLASH KEYS | on | notes flash on the KEYS page |
| OTHER NOTES | on | other tracks' notes on the keys |
| REC WAITS | on | REC while stopped waits for your first note |
| CLOCK OUT / CLOCK IN | off | MIDI clock |
| STOP ROW | off | CLIPS: a STOP pad per track |
| TRACK PAGES | on (since v3.60; was off) | track tap climbs the right column from the bottom: KEYS → CLIPS → SND → FX (`trackPageOrder`, by button position); hold = other subpage |
| SMOOTH OFF / LOW / MID / HIGH | MID | XY pad smoothing |
| SAVE AS TEMPLATE / DEFAULT TEMPLATE | — | new-project template |
| KEEP SND SETTINGS | off | keep SND sliders when picking another sound |
| SPLIT VIEWS | off | Launchpad and screen show their own pages |
| detection row (next to bottom) | OFF | DETECT OFF, M4 YIN, M5 MPM, P1 HPCP, P2 NNLS, P3 CQT, P4 MULTI-F0, P5 ENSEMBLE |
| RENAME BTNS | off | rename edge buttons by double-tap |

## Filter box
Under the tabs (and at the top of keytones' panel): type to hide every row that doesn't match; a matching
section heading keeps its whole section. LP grid's box also lists matching **grid settings** (they live on the
pads) and filters keytones' panel with the same text.

## Settings panel tabs
LP GRID = Screen, Controller & theme, Diagnostics · KEYTONES = keytones' settings · AUDIO and MIDI = those sections
(both apps' audio merged). A section's tab is its `data-tab` (none = LP GRID); a filter text searches every tab.

## Settings panel sections
| section | items |
|---|---|
| Screen | LP GRID / KEYTONES (only when LP grid runs on its own) |
| Controller & theme | Layout (AUTO / LP PRO / LP MINI), Colours + Edit ([Themes](themes.md)), other tracks' notes, split views |
| MIDI | Turn on MIDI, inputs (each device: Launchpad (grid) / MIDI (M1–M4) / Ignore), **Input slots** M1–M4 (a source per slot, `prefs.midiSlots`; empty M2–M4 = auto by name: Trigger → M2, sample pad → M3, anything else → M4), Launchpad LEDs (send to, brightness, test, Programmer mode), track outputs, MIDI learn (links, Forget all), clock |
| Audio | output, input (loop recording and keytones' detection mic), **Record offset** (−50…+150 ms, see [Recording](recording.md)); on the host page also *Keytones · detection & keys*: Mic, Phone call mode, Sound (which track keytones' keys play), Sound octave |
| Diagnostics | error count, clock in use, **Copy error log**, Clear |

The KEYTONES tab shows keytones' own settings (see [Keytones](keytones.md)); on the host page its AUDIO and MIDI
sections are merged into LP grid's (above): keytones' audio in / out follow LP grid's Input / Output (matched by
device name), and its MIDI is LP grid's.
