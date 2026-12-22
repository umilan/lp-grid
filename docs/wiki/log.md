---
title: Log
summary: Append-only history of wiki changes.
sources: []
updated: v3.15
---

# Log

## [2026-12-02] ingest | wiki created (v3.15)
Created every page from the code at v3.15 and `raw/git-history-v3.15.md`: overview, pages, gestures, settings,
recording, projects, themes, layouts, keytones, architecture, testing, versioning-and-deploy.

## [2026-12-02] ingest | Settings filter (v3.15)
settings.md: the filter box at the top of both Settings panels (LP grid's also lists matching grid settings
on the pads; it filters keytones' panel too). keytones.md: `lp: filter` / `kt: filter` messages.

## [2026-12-02] ingest | MIDI learn (v3.16)
New page midi-learn.md; gestures.md (hold SETTINGS), settings.md (MIDI learn row), architecture.md (undo
snapshots include prefs.midiMap); index.md lists the new page.

## [2026-12-02] ingest | Settings panel follows keytones' UI tint (v3.17)
settings.md: LP grid's Settings panel colours come from keytones' UI hue / tint (was a fixed navy).

## [2026-12-02] ingest | instant Settings tabs (v3.18)
keytones.md: on the host page keytones' settings panel opens / closes without its width animation.

## [2026-12-02] ingest | one full-height sidebar for both apps' settings (v3.19)
keytones.md: LP grid's Settings panel moves into keytones' sidebar on the host page (lpgAcceptSettings, ioDoc,
class lpg, panel / closeLpSettings messages).

## [2026-12-02] ingest | one version in the UI (v3.20)
versioning-and-deploy.md: keytones' top bar shows LP grid's version on the host page; the grid corner hides its copy.

## [2026-12-02] ingest | Settings spacing matches keytones (v3.21)
No page change (layout detail): LP grid's panel uses keytones' spacing under the header, tabs and filter; no divider above its first section.

## [2026-12-03] ingest | keyboard 1–8 follow TRACK PAGES (v3.22)
gestures.md: the 1–8 keys tap / hold like the track buttons when TRACK PAGES is on.

## [2026-12-03] ingest | faster MIDI learn rainbow (v3.23)
midi-learn.md: the rainbow cycles 8 colours a beat (4× faster).

## [2026-12-03] ingest | MIDI learn rainbow faster again (v3.24)
midi-learn.md: 16 colours a beat.

## [2026-12-03] ingest | held Launchpad pads don't retrigger (v3.25)
layouts.md: repeated note-ons / aftertouch from a held pad are ignored (lpHeldHw).

## [2026-12-03] ingest | Audio & MIDI settings merged (v3.26)
settings.md: on the host page keytones' audio controls join LP grid's Audio section; keytones' AUDIO / MIDI sections go;
its audio in / out follow LP grid's (by device name).

## [2026-12-03] ingest | AUDIO and MIDI tabs (v3.27)
settings.md: four tabs (LP GRID, KEYTONES, AUDIO, MIDI) in both panels; the filter searches all tabs.

## [2026-12-03] ingest | Detected notes on one-octave keyboards (v3.28)
pages.md, overview.md: detected notes also show on SND, CLIPS and step-editor keyboards; one-octave keyboards match by note name (any octave), the KEYS piano by exact note.

## [2026-12-03] ingest | KITS tab colour (v3.29)
pages.md: SND KITS slots use the same pad colour as the other sound tabs (tone white, not kit).

## [2026-12-03] ingest | Tabs leave the theme editor (v3.30)
themes.md: a Settings tab tap or a filter text closes the theme editor (before, the tab changed behind it).

## [2026-12-03] ingest | MIDI input slots M1–M4 (v3.31)
pages.md, settings.md, projects.md: MIDI page device rows are M1–M4; Settings > MIDI picks a source per slot (shown under M#); device roles are Launchpad / MIDI / Ignore; project v4 and a prefs step move the old slots over.

## [2026-12-09] ingest | MIX: SOLO on top, yellow (v3.32)
pages.md: SOLO row on top (dim yellow, bright yellow on), faders below, MUTE at the bottom; SHARED_ROLES and CSS defaults changed; a prefs step turns unchanged blue SOLO colours in custom themes yellow. testing.md: new golden fingerprint 03a3af1f05c2ab14.

## [2026-12-09] ingest | Live playing through MUTE / SOLO (v3.33)
pages.md: MUTE and SOLO gate only sequenced notes (bus[i].seq, seqVoice in the sequencer); live notes from pads and MIDI keys always sound and flash.

## [2026-12-09] ingest | Invisible faders on the meters page (v3.34)
pages.md: MIX page 2 (meters): a tap sets that track's volume (fadeLvl over the column); it no longer selects the track.

## [2026-12-09] ingest | TRACK PAGES climb the right column (v3.35)
settings.md, gestures.md: a repeated track tap goes KEYS → CLIPS → SND → FX → KEYS, the four page buttons from the bottom up (trackPageOrder reads their on-screen position).

## [2026-12-09] ingest | Step editor keys while playing (v3.36)
pages.md: while playing without REC, the step editor keyboard only plays; a selected step takes notes only when stopped.

## [2026-12-09] ingest | CLIPS opens on the step editor (v3.37)
pages.md: mainPage2 includes CLIPS; CLIPS again = clip slots.

## [2026-12-09] ingest | CLIPS: 16 slots with ↑ / ↓ (v3.38)
pages.md: ↑ / ↓ beside STOP ALL scroll the 4 slot rows and the scene labels through 16 slots; a new clip goes to the first empty slot on show. testing.md: golden d2fe1fe27eaee5a1.

## [2026-12-09] ingest | Step editor: keys remove while playing (v3.39)
pages.md: while playing without REC, a key removes its note from the selected step (never adds). testing.md: golden 8f050efc86ce37de.

## [2026-12-09] ingest | Current step note blinks; blinking 2x faster (v3.40)
pages.md: the step editor keyboard blinks the current note; blinkLoop runs at bpm × 8 flips per minute (was × 4).

## [2026-12-09] ingest | Playhead on empty clips (v3.41)
pages.md: the step editor shows the playhead on empty clips and empty slots while playing.

## [2026-12-09] ingest | Silent step taps (v3.42)
pages.md: a step pad tap no longer previews the note.

## [2026-12-09] ingest | Current note flashes like FX edit (v3.43)
pages.md: the step editor's current note flashes selpage (as the edited effect on FX) instead of blinkTone, which was invisible where Active ≈ the white keys.

## [2026-12-09] ingest | Current note: active + flash (v3.44)
pages.md: the step editor's current note alternates Active and selpage (it is the active note). testing.md: golden abf3d46d638bc15a.

## [2026-12-09] ingest | Active scene flashes (v3.45)
pages.md: sceneDesc flashes sel ↔ selpage for the active scene.

## [2026-12-09] ingest | Cmd+S / Ctrl+S saves the project (v3.46)
gestures.md: Cmd+S / Ctrl+S = quickSave. keytones.md: the host forwards it as kt: save.

## [2026-12-09] ingest | Hold SOLO = mute others (v3.47)
pages.md: holding a SOLO pad alone (≥ 0.5 s) mutes every other track (again = unmute) and clears solos.

## [2026-12-09] ingest | Hold several SOLOs (v3.48)
pages.md: SOLO presses form one gesture; all held ≥ 0.5 s = mute all but the held tracks; any quick tap in it = solo those tracks.

## [2026-12-09] ingest | Loop slice pads on the bottom rows (v3.49)
pages.md: loop tracks show 16 slice pads (2 bottom rows × 8) instead of the piano keyboard on SND, CLIPS and KEYS; CHOP moves to row 6 on SND; up to 16 slices. testing.md: golden b35692d878500317.

## [2026-12-09] ingest | Dim tracks without clips · GATE / SLICE ONLY switches (v3.50)
themes.md: new colour *Tracks without clips (1–8)* (`trackEmpty`, follows Dimmed) for track buttons of tracks with no clips. pages.md: loop slice play is two switches, GATE and SLICE ONLY (TO END removed = both off). projects.md: PROJECT_UPGRADES v5 (`sliceMode` → `gate` + `sliceOnly`). testing.md: golden c7599145b89a4654.

## [2026-12-09] ingest | Loops chop into 16 slices by default (v3.51)
pages.md: `sliceCount` default 16 (was 8), so every slice pad of the two bottom rows plays. testing.md: golden 26a27da74a9cd6ff.

## [2026-12-10] ingest | Slice pads counted from the bottom left (v3.52)
pages.md: `slicePad` numbers slices from the bottom-left pad (bottom row 1–8, row above 9–16); hold CHOP + tap counts the same way. testing.md: golden 76a3ee2633af1b30.

## [2026-12-10] ingest | LP grid default theme (v3.53)
themes.md: new built-in theme *LP grid (default)* (`THEMES.lpgrid`, `DEFAULT_THEME`) from the user's custom theme; new installs and unknown theme ids use it (was Classic).

## [2026-12-12] ingest | Save sounds into SND slots (v3.54)
pages.md: on SND, SAVE, SAVE (or SAVE + tap the lit slot) saves the instrument's sound + the track's effects into its slot (★); picking restores them; CLEAR + tap = built-in. gestures.md: SAVE on SND. Stored in `lpgrid-sounds`.

## [2026-12-16] ingest | Cmd+, opens settings (v3.55)
gestures.md: Cmd+, / Ctrl+, toggles the settings side panel (in LP grid and from the keytones page).

## [2026-12-16] ingest | Cut steps out of a clip (v3.56)
gestures.md, pages.md: hold CLEAR + the first and last step pad (or one) for 3 s cuts those steps out; later steps move left, the clip gets shorter.

## [2026-12-16] ingest | DUP fills the empty half of a clip (v3.57)
gestures.md, pages.md: in the step editor a DUP tap copies the filled half of the clip into the empty half (`dupHalf`).

## [2026-12-16] ingest | Fill the empty half: hold DUP 3 s (v3.58)
gestures.md, pages.md: the half copy now needs DUP held 3 s (a tap switches DUP on as before).

## [2026-12-16] ingest | DUP flashes while counting to the half copy (v3.59)
gestures.md: held DUP flashes during the 3 s count when a half copy is possible.

## [2026-12-22] ingest | TRACK PAGES on by default (v3.60)
settings.md: TRACK PAGES defaults to on, so tapping a track again climbs KEYS → CLIPS → SND → FX on a fresh browser / device too (an explicit off stays off).
