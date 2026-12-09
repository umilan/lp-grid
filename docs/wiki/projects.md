---
title: Projects
summary: Project slots, built-in projects, saving, names, template, storage.
sources: [src/lpgrid/07-actions.js, src/lpgrid/01-data.js, src/lpgrid/02-state.js]
updated: v3.50
---

# Projects

- **128 slots**, pages of 64 (LP Mini: 56). Slot 1 **EMPTY** (8 tracks: kit, bass, synth, pad, real, hit,
  FX sound, loop; no clips) is the default; 2 START, 3–8 demos (HOUSE, TECHNO, DRUM & BASS, HIP HOP, ACID, AMBIENT).
  Built-ins are never stored; saving over one puts yours there.
- **Saving**: SAVE then a slot (or SAVE again = in place). Saved to your claude.ai account when signed in to
  the artifact, else this browser (`lpgrid-projects`). Names: double-tap a slot; saved projects keep the name
  in their record, others in `lpgrid-project-names`.
- **Template**: grid settings SAVE AS TEMPLATE — new projects (tap an empty slot) start with this setup, no clips.
- **Format**: `projectState()` with `v` = `PROJECT_VERSION`; older ones are upgraded by `PROJECT_UPGRADES` (v4: track inputs LP / TRIG IO / 8PAD / EXT KEYS → `m1`–`m4`; v5: `sliceMode` → `gate` + `sliceOnly`).
- Loop recordings live in IndexedDB `groovebox` (kept under its first name).
