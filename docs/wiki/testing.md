---
title: Testing
summary: The three test scripts and what they cover.
sources: [tests/]
updated: v3.38
---

# Testing

All use Playwright's Chromium and serve the repo root themselves.

| script | covers |
|---|---|
| `node tests/run.js` | smoke: start-up, layouts, every page draws, recording lengths, zoom, clock (audio thread), hooks, themes, upgrades, error log, keytones host (algorithm sync, 440 Hz tone → A4, keys play a track, errors forwarded) |
| `node tests/pages.test.js` | each page's rows and presses on PRO and LP Mini, plus a made-up layout |
| `node tests/pages-golden.js` | fingerprint of every pad's look and every press on every page (3 track kinds × 2 layouts). Unchanged fingerprint = a refactor changed nothing. Current: `d2fe1fe27eaee5a1` (v3.38, CLIPS ↑ / ↓) |

A real mic, Launchpad and speakers can't be tested here — note such checks for the user.
