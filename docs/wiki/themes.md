---
title: Themes
summary: Theme colours, the editor, LED colours, sections, export.
sources: [src/lpgrid/08-render.js (THEME_COLOURS, TOKEN_ROLES), src/lpgrid/09-settings.js]
updated: v3.53
---

# Themes

Every button state uses one **theme colour** (a screen colour + a Launchpad palette LED number). The list is
`THEME_COLOURS` (one entry per colour: label, `base` it follows until set, own default, section, optional,
LP Mini top-row button); everything else (`TOKENS`, `TOKEN_BASE`…) is made from it. Button roles map to
colours in `TOKEN_ROLES`.

Editor (Settings > Colours > Edit; ← back, a tab tap or typing a filter leaves it): PALETTE (the Launchpad's own colours; colours outside the 60-colour sheet
mark the nearest) or RGB; ↺ = follow its base again; **Export** copies the theme as JSON. Sections:
the main colours, followers, **Sequencer**, **Flashing states** (DUP yellow, queued, REC waiting, detected
notes), **LP Mini top row** (one colour per action button).

**Tracks without clips (1–8)** (`trackEmpty`, follows Dimmed until set): track buttons 1–8 of a track with no clip
holding notes or automation (`trackHasClips`) get this colour (class `noclips`, CSS `--track-empty`; the LED too);
the selected track keeps Side buttons active.

**Default theme: LP grid** (`THEMES.lpgrid`, `DEFAULT_THEME`): made in the editor from Mono · LP contrast — blue idle, grey idle B,
dark white keys with white black keys, purple side buttons with yellow when active, dark per-action LP Mini top-row colours,
the track column switched off. New installs start with it, and a saved theme id that no longer exists falls back to it;
a theme you already picked stays.

Optional colours (played note, playhead, column) can be switched off. Custom themes are stored in
`lpgrid-prefs` (`customTheme`).
