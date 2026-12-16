/* ============================== ACTIONS ============================== */
function say(t) {
  message = t;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { message = ''; renderScreen(); }, 1800);
  renderScreen();
}
// LP MINI hides the top pad row, so on the CLIPS page the clip slots move up one row:
// visible rows show slots 1–5, then MUTE and SOLO
const isMini = () => prefs.layout === 'mini';
// STOP ROW off (grid settings, the default): the 4 slot rows sit right above the scenes (rows 2–5; the top row is empty)
const clipRow = r => !page2 && !prefs.stopRow ? (r === 0 ? -1 : r <= 4 ? r - 1 : r)
  : !page2 && PAGES[2].geo().slotShift ? (r <= 3 ? r - PAGES[2].geo().slotShift : r) : r;
// LP MINI has 7 tracks: track 8 is hidden and silent
const trackOff = i => false; // (LP MINI had 7 tracks before v2.29)
// SND little keyboard's ALL button: where the high C was; LP MINI hides that column, so it sits in the gap above the low C
// SND page 1: top row = tabs (LP MINI: its top visible row; its 7th pad switches SNARES \u2194 FX), then sound slots in
// reading order. KITS tab: kits, then the audio loop slots on its last slot row. Keyboard / slices stay at the bottom.
let sndTab = null; // null = the tab of the current sound
function curSndTab() {
  if (sndTab !== null) return sndTab;
  const tr = S.tracks[curTrack];
  if (tr.loop >= 0) return 7; // LOOPS
  if (tr.split && tr.kitName) return 0;
  const p = soundFor(tr, tr.kitSel).preset, t = SND_TABS.findIndex(x => x && x.includes(p));
  return t < 0 ? 1 : t;
}
function sndSlot(r, c) {
  const g = PAGES[1].geo(), tr = S.tracks[curTrack], tabRow = g.tabRow, cols = 8;
  if (r === tabRow) return { kind: 'tab', t: c };
  const r0 = tabRow + 1, last = g.lastSlotRow(tr);
  if (r < r0 || r > last || c >= cols) return null;
  const t = curSndTab(), k = (r - r0) * cols + c;
  if (t === 0) return k < KITS.length ? { kind: 'kit', k } : { kind: 'none' };
  if (t === 7) return k < loopSlots.length ? { kind: 'loop', slot: k } : { kind: 'none' }; // your audio loops: record / drop a file
  return k < SND_TABS[t].length ? { kind: 'preset', i: SND_TABS[t][k] } : { kind: 'none' };
}
const isAllPad = (r, c) => r === 7 && c === 7;
// step editor on a drum kit: the black-key gap between D# and F# = ONE NOTE (show and edit only the note you picked last)
const oneNotePad = (tr, L, r, c) => tr.split && !isLoopTrack(tr) && L.kbStart === 6 && r === 6 && c === 3;
const oneNoteOn = tr => !!(tr.split && tr.seqOne);
const sameNote = (tr, n) => ((n % 12) + 12) % 12 === ((tr.last % 12) + 12) % 12;
// LP MINI (no arrow buttons): the empty spots above the low and high C of a keyboard change the octave (\u2193 / \u2191)
function octKey(r, c) {
  if (!PAGES[3].geo().octKeys || r !== 6 || (c !== 0 && c !== 7) || onOverlay() || xyPad) return 0;
  const tr = S.tracks[curTrack];
  let kb = false;
  if (activeMode === 3) kb = !page2 && !isLoopTrack(tr);             // KEYS (piano or the kit layout; loops: slice pads)
  else if (activeMode === 2 && !page2) kb = !isLoopTrack(tr);          // CLIPS keyboard (loops: slice pads)
  else if (activeMode === 2 && page2) kb = !isLoopTrack(tr) && stepLayout(tr.clips[tr.active]).kbStart === 6; // step editor
  else if (activeMode === 1 && !page2) kb = !isLoopTrack(tr);          // SND keyboard
  return kb ? (c === 0 ? -1 : 1) : 0;
}
// TRACK PAGES (grid settings): a track tap opens the lowest of the four page buttons on the right (KEYS); tapping the
// same track again climbs that column \u2014 KEYS \u2192 CLIPS \u2192 SND \u2192 FX \u2014 then starts at the bottom again.
// The order is read from where the buttons sit, so it follows the right column if a layout moves them.
function trackPageOrder() {
  const y = i => { const b = modeButtons[i], rc = b && b.getBoundingClientRect(); return rc && rc.height ? rc.top : (b && b._row) || 0; };
  return [0, 1, 2, 3].sort((a, b) => y(b) - y(a)); // bottom first
}
function trackPage(same) {
  const onPage = !(onOverlay() || xyPad), order = trackPageOrder(), at = order.indexOf(activeMode);
  const next = same && onPage && at >= 0 ? order[(at + 1) % order.length] : order[0];
  closeOverlays(true);
  activeMode = next; page2 = mainPage2(next);
  releaseAll(); render(); say(`${labelOf(trackButtons[curTrack]).replace(/\n/g, ' ')} \u00b7 ${MODES[next]}`);
}
function trackSubpage(i) {
  if (i !== curTrack) selectTrack(i);
  if (onOverlay() || xyPad) { closeOverlays(true); page2 = mainPage2(activeMode); }
  page2 = !page2;
  releaseAll(); render(); say(`${labelOf(trackButtons[curTrack]).replace(/\n/g, ' ')} \u00b7 ${MODES[activeMode]} \u00b7 ${PAGE_NAMES[activeMode][page2 ? 1 : 0]}`);
}
function selectTrack(i) { if (trackOff(i)) return say('Track 8 is not available on LP MINI'); curTrack = i; sndTab = null; /* SND opens on the tab of this track's sound */ releaseAll(); render(); }
// ← → transpose the KEYS page by semitones (±12)
function shiftTrans(d) {
  // on CLIPS: ← → shorten / lengthen the selected track's clip by one step
  if (activeMode === 2 && !onOverlay()) {
    const tr = S.tracks[curTrack], cl = tr.clips[tr.active];
    if (!cl) return say('No clip on this track yet');
    commit();
    cl.len = Math.max(1, Math.min(MAX_CLIP, clipLen(cl) + d));
    if (tr.sel >= cl.len) tr.sel = -1;
    render();
    return say(`Clip ${tr.active + 1} length · ${cl.len} steps`);
  }
  if (activeMode !== 3 || onOverlay()) return say('← → transpose on KEYS and change clip length on CLIPS');
  S.transpose = Math.max(-12, Math.min(12, S.transpose + d));
  render();
  say(`Transpose ${S.transpose > 0 ? '+' : ''}${S.transpose}`);
}
function shiftOct(d) {
  if (projPage) { // projects page: \u2191 next page of slots, \u2193 previous
    projBank = Math.max(0, Math.min(projPages() - 1, projBank + (d > 0 ? 1 : -1))); render();
    const n = projPerPage();
    return say(`Projects ${projBank * n + 1}\u2013${Math.min(PROJ_SLOTS, projBank * n + n)}`);
  }
  S.oct = Math.max(0, Math.min(5, S.oct + d)); render(); say(`Octave ${S.oct}`); }
function setRec(on) {
  if (on && !S.rec) commit(); // one UNDO step for the whole take: taken before REC goes on
  const grown = !on && S.rec ? growEnd() : null; // a new clip gets its length from where you ended the take
  S.rec = on;
  S.recStop = false;
  // REC WAITS (grid settings): REC while stopped arms it, and your first note starts playback + recording
  S.recArm = on && !playing && !!prefs.recWait;
  if (on) { ensureClip(S.tracks[curTrack]); growClip(S.tracks[curTrack].clips[S.tracks[curTrack].active]); if (!playing && !S.recArm) startPlay(); }
  else document.documentElement.classList.remove('recflash');
  freeBlink();
  syncFnKeys(); render(); say(on ? `Recording on track ${labelOf(trackButtons[curTrack])}` : grown || 'Recording off');
}
function ensureClipCommit(tr) { if (!(tr.active >= 0 && tr.clips[tr.active]) || tr.stopped) { commit(); ensureClip(tr); } }

/* ---------- pad layouts ---------- */
const BLACK = { 1: 1, 2: 3, 4: 6, 5: 8, 6: 10 };  // column → semitone on black-key rows
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12];
// Piano rows: pairs of (black, white) rows; bottom pair is the lowest octave
function pianoNote(r, c, pairs, baseOct) {
  const pair = Math.floor(r / 2), oct = baseOct + (pairs - 1 - pair);
  const base = 12 * (oct + 1);
  if (r % 2 === 0) return c in BLACK ? base + BLACK[c] : null;
  return base + WHITE[c];
}
// One-octave keyboard on INST/SND rows 7–8: semitone 0–12, or null for a gap / the ALL key
const miniKey = (r, c) => r === 6 ? (c in BLACK ? BLACK[c] : null) : WHITE[c];
const fretNote = (r, c) => 12 * (S.oct + 1) + 5 * (7 - r) + c;
// KEYS page for a drum kit: REPEAT rates · 4\u00d73 drum pads (C bottom-left \u2192 B top-right)
// with LATCH and FULL VEL beside them · rows 7\u20138 = one-octave keyboard
// the same layout for an audio loop: the 12 pads play its slices (CHOP), pads past the last slice are dark
const kitKeys = () => { const tr = S.tracks[curTrack]; return activeMode === 3 && !page2 && ((tr.split && !!tr.kitName) || isLoopTrack(tr)); };
// how a slice plays: two switches left of the slice pads (rows 3 and 4). Both off = from the slice to the end of the loop.
// GATE: only while you hold the pad (on through the loop) · SLICE ONLY: just its own chopped part (default on)
const SLICE_SW = [
  { k: 'gate', label: 'GATE', on: tr => !!tr.gate, set: (tr, v) => { tr.gate = v; } },
  { k: 'sliceOnly', label: 'SLICE\nONLY', on: tr => tr.sliceOnly !== false, set: (tr, v) => { tr.sliceOnly = v; } },
];
const sliceSay = tr => `Slices play ${tr.sliceOnly !== false ? 'their own chopped part' : 'on to the end of the loop'}${tr.gate ? ' while you hold the pad' : ', even if you let go'}`;
const drumPadNote = k => { const tr = S.tracks[curTrack]; return isLoopTrack(tr) ? (k < sliceCount(tr) ? sliceNote(k) : null) : kitBase() + k; };
const kitBase = () => 12 * (S.oct + 2);
// sections with an empty row between them: REPEAT (top) \u00b7 drum pads in the middle, LATCH / FULL VEL on the right
// \u00b7 keyboard. LP MINI (7\u00d77 visible): REPEAT on row 2 and everything shifted to its columns.
const KIT = () => PAGES[3].geo().kit; // drum rows 3\u20135, keyboard 7\u20138 (see the KEYS page's geo)
function kitKeysNote(r, c) {
  const K = KIT();
  if (r >= 6 && isLoopTrack(S.tracks[curTrack])) return sliceKeyNote(S.tracks[curTrack], r, c); // loop: slice pads
  if (r === 6) return c in BLACK ? kitBase() + BLACK[c] : null;
  if (r === 7) return kitBase() + WHITE[c];
  if (r >= 2 && r <= 4 && c >= K.d0 && c < K.d0 + 4) return drumPadNote((4 - r) * 4 + c - K.d0);
  return null;
}
// KEYS page note under a pad, including the KEYS transpose (← → buttons)
function keysNote(r, c) {
  if (kitKeys()) return kitKeysNote(r, c);
  const n = page2 ? fretNote(r, c) : pianoNote(r, c, 4, S.oct);
  return n === null ? null : n + S.transpose;
}
// transpose applies only while the KEYS page is showing
const keysTranspose = () => (activeMode === 3 && !onOverlay() ? S.transpose : 0);

// Vertical faders: the bottom pad = 0, the top pad = the highest level. LP MINI hides the top pad row, so its faders
// spread the same range over the pads it shows (both ends stay reachable, e.g. DECAY's HOLD). -1 = not a fader pad.
function fadeLvl(r, bottom = 7, max = 7, topRow = 0) {
  const top = Math.max(topRow, LY().topRow);
  if (r < top || r > bottom) return -1;
  return Math.round((bottom - r) * max / (bottom - top));
}
// MIX: SOLO on the top pad row, the volume fader from the row below it down to row 6, MUTE on row 7
const soloRow = () => LY().topRow;
const mixLvl = r => fadeLvl(r, 6, 5, soloRow() + 1);
// the pad row that shows a value (for markers such as the XY point)
function fadeRow(v, bottom = 7, max = 7) {
  let best = bottom, bd = Infinity;
  for (let r = LY().topRow; r <= bottom; r++) { const d = Math.abs(fadeLvl(r, bottom, max) - v); if (d < bd) { bd = d; best = r; } }
  return best;
}
// click sounds: a column on the right (LP MINI: two columns of four, rows 5\u20138)
const clickIdx = (r, c) => LY().rows < 8 ? (c === 6 && r >= 4 ? r - 4 : c === 7 && r >= 4 ? r : -1) : c === 7 ? r : -1;
// Click settings: sliders VEL and SWING (8 levels) on the left, click sounds as a column on the right
function settingsDesc(r, c) {
  const ci = clickIdx(r, c);
  if (ci >= 0) return { label: CLICKS[ci], tone: S.clickSnd === ci ? 'sel' : 'white' };
  if (c > 1 || fadeLvl(r) < 0) return { tone: 'off' };
  const v = c === 0 ? S.clickVel : S.swing;
  return { label: r === 7 ? (c === 0 ? 'VEL' : 'SWING') : '', tone: fadeLvl(r) <= v ? 'sel' : 'white' };
}
function settingsDown(r, c) {
  const ci = clickIdx(r, c);
  if (ci >= 0) { S.clickSnd = ci; playClick(AC.currentTime, true); say(`Click sound · ${CLICKS[ci].replace('\n', ' ')}`); }
  else if (c > 1 || fadeLvl(r) < 0) return;
  else if (c === 0) { S.clickVel = fadeLvl(r); playClick(AC.currentTime, true); say(`Click velocity ${S.clickVel + 1}/8`); }
  else { S.swing = fadeLvl(r); say(`Swing ${swingPct()}%`); }
}
// FX rows follow the signal chain from the bottom up: dynamics / drive on the bottom row, then filter,
// modulation, and DELAY / REVERB on top — the order the effects are wired in (FX_ORDER). Top row: XY shortcuts.
const fxAt = r => FX_ORDER[7 - r];
// SETTINGS page: one toggle pad per setting, in reading order (white = on)
const TPL_KEY = 'lpgrid-template';
function projectTemplate() { try { const t = localStorage.getItem(TPL_KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
const prefAt = (r, c) => PREFS[(LY().topRow ? r - LY().topRow : r === 5 ? 6 : r === 6 ? 5 : r) * 8 + c]; // LP MINI: one row down (its top pad row is hidden); PRO: the detection row sits next to the bottom too
function prefsDesc(r, c) {
  const p = prefAt(r, c);
  if (!p) return { tone: 'off' };
  if (p.action) { // one-shot actions (a pressed pad flashes)
    const has = !!projectTemplate();
    if (p.action === 'tplSave') return { label: p.label, tone: has ? 'sel' : 'white' }; // lit = a template is saved
    return { label: p.label, tone: has ? 'white' : 'empty' };
  }
  if (p.value !== undefined) // one-of-four choice: only the chosen one is lit
    return { label: p.label, tone: prefs[p.key] === p.value ? 'sel' : 'white' };
  return { label: p.label, tone: prefs[p.key] ? 'sel' : 'white' };
}
function prefsDown(r, c) {
  const p = prefAt(r, c);
  if (!p) return;
  if (p.action === 'tplSave') {
    const t = projectState();
    t.tracks.forEach(tr => { tr.clips = Array(8).fill(null); tr.active = -1; tr.stopped = false; }); // the setup, not the music
    try { localStorage.setItem(TPL_KEY, JSON.stringify(t)); say('Template saved \u00b7 new projects (tap an empty project slot) start with this setup'); }
    catch (e) { say('Couldn\u2019t save the template (browser storage full?)'); }
    return;
  }
  if (p.action === 'tplReset') {
    try { localStorage.removeItem(TPL_KEY); } catch (e) {}
    return say('Template cleared \u00b7 new projects use the built-in setup');
  }
  if (p.value !== undefined) { prefs[p.key] = p.value; savePrefs(); say(p.name); if (p.key === 'ktAlgo') { toHost({ lp: 'algo', id: p.value }); ktSync(); } return; }
  prefs[p.key] = !prefs[p.key];
  savePrefs();
  if (p.key === 'splitViews') { syncSplit(); const cb = document.getElementById('ioSplit'); if (cb) cb.checked = !!prefs.splitViews; }
  say(`${p.name} ${prefs[p.key] ? 'on' : 'off'}`);
}
/* ---------- PROJECTS (A): 128 slots, saved to your claude.ai account when signed in, else this browser ---------- */
const PROJ_SLOTS = 128, LOCAL_PROJ = 'lpgrid-projects';
let projects = {};      // slot → { savedAt, data }
let currentProj = -1;   // slot last saved or loaded
let projStore = {
  where: 'this browser',
  async load() { try { return JSON.parse(localStorage.getItem(LOCAL_PROJ) || '{}'); } catch (e) { return {}; } },
  async put(slot, rec) { const all = await this.load(); all[slot] = rec; localStorage.setItem(LOCAL_PROJ, JSON.stringify(all)); },
  async del(slot) { const all = await this.load(); delete all[slot]; localStorage.setItem(LOCAL_PROJ, JSON.stringify(all)); },
};
(async () => {
  try {
    const cl = window.claude || (() => { try { return window.parent !== window ? window.parent.claude : null; } catch (e) { return null; } })(); // inside keytones: the page's runtime
    const [db, user] = await Promise.all([cl?.use?.('db'), cl?.use?.('user')]);
    const uid = db && user ? await user.id() : null;
    if (uid) {
      const col = db.collection(`data/users/${uid}`); // private to the signed-in person
      projStore = {
        where: 'your account',
        async load() {
          const snap = await col.get(), out = {};
          snap.docs.forEach(d => { const m = /^proj-(\d+)$/.exec(d.id); if (m && d.exists) out[m[1]] = d.data(); });
          return out;
        },
        put: (slot, rec) => col.doc(`proj-${slot}`).set(rec),
        del: slot => col.doc(`proj-${slot}`).delete(),
      };
    }
  } catch (e) { /* keep browser storage */ }
  try { projects = await projStore.load(); } catch (e) { projects = {}; }
  // reopen the project you had last (loaded or saved), so the projects page shows it as the current one
  const last = prefs.lastProject;
  if (last >= 0 && currentProj < 0 && (projects[last] || DEMOS[last])) { loadProject(last); hist.length = 0; } // nothing to undo at start
  else if (currentProj < 0) { // first start: project 1 (EMPTY, or your own save in that slot)
    if (projects[0]) { loadProject(0); hist.length = 0; } else currentProj = 0;
  }
  if (projPage) render();
})();
function projectState() {
  return {
    v: PROJECT_VERSION, bpm: S.bpm, swing: S.swing, clickSnd: S.clickSnd, clickVel: S.clickVel, oct: S.oct, transpose: S.transpose,
    tracks: S.tracks.map(t => ({ preset: t.preset, L: t.L, fxOn: t.fxOn, fxP: t.fxP, fxFocus: t.fxFocus, lp: t.lp, clips: t.clips,
      active: t.active, stopped: t.stopped, arp: t.arp, latch: t.latch, rpt: t.rpt, gate: t.gate, sliceOnly: t.sliceOnly, fullVel: t.fullVel, chop: t.chop, slices: t.slices, split: t.split, kit: t.kit, kitName: t.kitName, kitSel: t.kitSel, mute: t.mute, solo: t.solo, vol: t.vol, last: t.last, loop: t.loop })),
  };
}
function applyProject(p) {
  PROJECT_UPGRADES.forEach(([to, , up]) => { if ((p.v || 0) < to) up(p); }); p.v = PROJECT_VERSION; // (saved by an older version)
  ['bpm', 'swing', 'clickSnd', 'clickVel', 'oct', 'transpose'].forEach(k => { if (p[k] !== undefined) S[k] = p[k]; });
  S.tracks.forEach(stopLoop); // a loop from the project before must not keep playing
  p.tracks.forEach((d, i) => { if (S.tracks[i]) Object.assign(S.tracks[i], d, { queued: null, sel: -1 }); });
  S.tracks.forEach(t => FX.forEach((f, i) => { const a = t.fxP[i] || (t.fxP[i] = [...f.d]); f.d.forEach((v, k) => { if (a[k] === undefined) a[k] = v; }); })); // sliders added later get their defaults
  S.tracks.forEach(t => { if (t.loop >= 0) ensureLoopBuf(t.loop); });
  if (AC) { S.tracks.forEach((t, i) => buildFx(i)); applyMix(); }
  freeBlink();
}
async function saveProject(slot, overwrite) {
  const rec = { savedAt: Date.now(), data: JSON.stringify(projectState()) };
  const nm = (projects[slot] && projects[slot].name) || projNames[slot]; if (nm) rec.name = nm; // (its name stays)
  try {
    await projStore.put(slot, rec);
    projects[slot] = rec; currentProj = slot; rememberProject();
    say(`Project ${slot + 1} ${overwrite ? 'overwritten' : 'saved'} (${projStore.where})`);
  } catch (e) { say(`Couldn't save project ${slot + 1}: ${e?.code === 'quota_exceeded' ? 'storage is full' : 'try again'}`); }
  render();
}
/* ---------- AUDIO LOOPS (SND row 5) ----------
   Slots 1–5 start with the default set published beside the page; tap an empty slot to load your own
   audio file (kept in this browser). Tap a loaded slot to play it on the selected track: it is stretched
   to fill its bars at the current tempo and restarts on the bar. Audio is fetched and decoded on first use. */
const LOOP_DEFAULTS = [
  { name: 'AMEN', bars: 2, src: 'loops/amen.mp3' }, // the first 2 bars of the break
  { name: 'JUNGLE 170', bars: 4, src: 'loops/jungle-170.mp3' },
  { name: 'PANSPOTS', bars: 1, src: 'loops/panspots-160.mp3' },
  { name: 'BEAT', bars: 1, src: 'loops/beat.mp3' },
  { name: 'WEIRD PERC', bars: 8, src: 'loops/weird-perc-150.mp3' },
];
const loopSlots = Array(32).fill(null).map((_, i) => (LOOP_DEFAULTS[i] ? { ...LOOP_DEFAULTS[i], buf: null } : null));
let loopTarget = -1;
// your own loop files live in this browser's IndexedDB (slot → { name, bars, blob } or { removed: true })
const loopDB = (() => {
  let dbp = null;
  const open = () => (dbp ||= new Promise((res, rej) => {
    try { const r = indexedDB.open('groovebox', 1) /* (the loops' database keeps its first name: renaming it would mean copying every recording) */; r.onupgradeneeded = () => r.result.createObjectStore('loops'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
    catch (e) { rej(e); }
  }));
  const write = fn => open().then(db => new Promise((res, rej) => { const t = db.transaction('loops', 'readwrite'); fn(t.objectStore('loops')); t.oncomplete = res; t.onerror = () => rej(t.error); }));
  return {
    put: (k, v) => write(st => st.put(v, k)),
    all: () => open().then(db => new Promise((res, rej) => {
      const out = {}, r = db.transaction('loops').objectStore('loops').openCursor();
      r.onsuccess = () => { const c = r.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
      r.onerror = () => rej(r.error);
    })),
  };
})();
loopDB.all().then(all => Object.entries(all).forEach(([k, v]) => {
  const sm = /^smp-(\d+)$/.exec(k);
  if (sm) { if (v && !v.removed && PRESETS[+sm[1]]) userSmp[+sm[1]] = { name: v.name, blob: v.blob, buf: null }; return; }
  if (/^\d+$/.test(k) && +k < loopSlots.length) loopSlots[+k] = v && !v.removed ? { name: v.name, bars: v.bars, blob: v.blob, buf: null } : null;
})).then(() => render()).catch(() => {});
// a sound slot's own sample: decoded the first time it's needed
function smpFor(i) {
  const s = userSmp[i];
  if (!s) return null;
  if (!s.buf && !s.loading && AC) s.loading = s.blob.arrayBuffer().then(ab => AC.decodeAudioData(ab)).then(b => { s.buf = b; }).catch(() => { s.loading = null; });
  return s.buf ? s : null;
}
async function loadSmpFile(i, file) {
  audio();
  say(`Loading ${file.name}\u2026`);
  try {
    const buf = await AC.decodeAudioData(await file.arrayBuffer());
    const name = file.name.replace(/\.[^.]+$/, '').toUpperCase().replace(/[_-]+/g, ' ').trim().slice(0, 16);
    userSmp[i] = { name, blob: file, buf };
    let kept = true;
    try { await loopDB.put(`smp-${i}`, { name, blob: file }); } catch (e) { kept = false; }
    say(`${PRESETS[i].n.replace('\n', ' ')} \u2192 ${name}${kept ? '' : ' \u00b7 kept for this session only'} \u00b7 CLEAR + tap = the original sound`);
  } catch (e) { say(`Couldn't read ${file.name} as audio`); }
  render();
}
function removeSmp(i) {
  const n = userSmp[i] && userSmp[i].name;
  delete userSmp[i];
  loopDB.put(`smp-${i}`, { removed: true }).catch(() => {});
  say(`${PRESETS[i].n.replace('\n', ' ')} \u00b7 back to the original sound${n ? ` (${n} removed)` : ''}`);
}
const loopFile = document.createElement('input');
loopFile.type = 'file'; loopFile.accept = 'audio/*'; loopFile.id = 'loop-file'; loopFile.hidden = true;
document.body.appendChild(loopFile);
loopFile.addEventListener('change', () => { const f = loopFile.files[0]; loopFile.value = ''; if (f && loopTarget >= 0) loadLoopFile(loopTarget, f); });
// bars: from a tempo in the file name ("150_BPM", "jungle170") if there is one, else the count of
// 1/2/4/8/16 bars whose tempo is closest to the current tempo
function guessBars(dur, name) {
  const m = /(\d{2,3})\s*_?\s*bpm/i.exec(name) || /(?:^|\D)(\d{2,3})(?=\D|$)/.exec(name);
  const named = m && +m[1] >= 60 && +m[1] <= 200 ? +m[1] : 0;
  if (named) return Math.max(1, Math.round(dur * named / 240));
  let best = 1, bestD = Infinity;
  [1, 2, 4, 8, 16].forEach(b => { const bpm = b * 240 / dur, d = Math.abs(bpm - S.bpm); if (bpm >= 50 && bpm <= 220 && d < bestD) { bestD = d; best = b; } });
  return best;
}
async function loadLoopFile(slot, file) {
  audio();
  say(`Loading ${file.name}\u2026`);
  try {
    const buf = await AC.decodeAudioData(await file.arrayBuffer());
    const name = file.name.replace(/\.[^.]+$/, '');
    const rec = { name: name.toUpperCase().replace(/[_-]+/g, ' ').trim(), bars: guessBars(buf.duration, name), buf, blob: file };
    loopSlots[slot] = rec;
    let kept = true;
    try { await loopDB.put(slot, { name: rec.name, bars: rec.bars, blob: file }); } catch (e) { kept = false; }
    say(`Loop ${slot + 1} \u00b7 ${rec.name} \u00b7 ${rec.bars} bar${rec.bars > 1 ? 's' : ''}${kept ? ' \u00b7 kept in this browser' : ' \u00b7 kept for this session only'} \u00b7 tap it to play`);
  } catch (e) { say(`Couldn't read ${file.name} as audio`); }
  render();
}
// Drag & drop an audio file onto a loop slot (SND page, loop row): the pad under the pointer lights up
const loopSlotAt = el => {
  const pad = el && el.closest && el.closest('.btn.pad');
  if (!pad || activeMode !== 1 || page2 || onOverlay() || xyPad) return -1;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (pads[r][c] === pad) { const sl = sndSlot(r, c); return sl && sl.kind === 'loop' ? sl.slot : sl && sl.kind === 'preset' ? 1000 + sl.i : -1; }
  return -1; // a loop slot, or 1000 + a sound slot's preset
};
let dropPad = null;
const setDropPad = p => { if (dropPad === p) return; if (dropPad) dropPad.classList.remove('droptarget'); dropPad = p; if (p) p.classList.add('droptarget'); };
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragover', e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); // never let the browser open the file
  const c = loopSlotAt(e.target);
  e.dataTransfer.dropEffect = c >= 0 ? 'copy' : 'none';
  setDropPad(c >= 0 ? e.target.closest('.btn.pad') : null);
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) setDropPad(null); });
document.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  setDropPad(null);
  const c = loopSlotAt(e.target), f = e.dataTransfer.files[0];
  if (c < 0) return say(activeMode === 1 && !page2 ? 'Drop the file on a sound or loop pad' : 'Open SND, then drop the file on a sound or loop pad');
  if (!f || !(/^audio\//.test(f.type) || /\.(wav|aiff?|mp3|ogg|flac|m4a)$/i.test(f.name))) return say('That isn\u2019t an audio file');
  if (c >= 1000) loadSmpFile(c - 1000, f); else loadLoopFile(c, f);
});
/* ---------- record a loop from the audio input: tap an empty loop pad = record, tap it again = stop ----------
   While playing, recording starts and stops on bar lines, so the loop is a whole number of bars. */
let audioRec = null; // { slot, phase: 'wait' | 'rec' | 'stopping', startT, stopT, chunks, stream, node }
const REC_WORKLET = `registerProcessor('grab', class extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0]; if (ch && ch[0]) this.port.postMessage({ f: currentFrame, d: ch.map(x => x.slice()) }); return true; }
});`;
const barDur = () => stepDur() * STEPS;
const nextBarT = () => nextT + ((STEPS - step % STEPS) % STEPS) * stepDur(); // the next bar line the sequencer will play
async function loopRecTap(slot) {
  if (audioRec && audioRec.slot !== slot) return say(`Recording loop ${audioRec.slot + 1} \u00b7 tap it to stop first`);
  if (audioRec) { // stop: at the next bar line while playing, else now
    if (audioRec.phase === 'wait') { loopRecEnd(true); return say('Recording cancelled'); }
    if (audioRec.phase !== 'rec') return;
    audioRec.phase = 'stopping';
    audioRec.stopT = playing ? Math.max(nextBarT(), audioRec.startT + barDur() * .5) : AC.currentTime;
    if (playing) say('Recording stops at the next bar');
    setTimeout(() => loopRecFinish(), Math.max(0, (audioRec.stopT - AC.currentTime) * 1000) + 150);
    render();
    return;
  }
  audio();
  const rec = audioRec = { slot, phase: 'wait', chunks: [], startT: 0, stopT: 0 };
  render();
  const resample = prefs.audioIn === '__out'; // "what I hear": the app's own output, without the click
  if (!resample) {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('none');
      const want = prefs.audioIn ? { exact: prefs.audioIn } : undefined;
      const opts = id => ({ audio: { deviceId: id, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      rec.stream = await navigator.mediaDevices.getUserMedia(opts(want)).catch(e => {
        if (want && e && e.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia(opts(undefined)); // picked input gone: default
        throw e;
      });
    } catch (e) {
      loopRecEnd(true);
      const blocked = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      return say(blocked ? 'Microphone blocked here \u00b7 allow it in the browser, or open the GitHub Pages version \u00b7 \u201cWhat I hear\u201d (Audio settings) works without it'
        : `Couldn\u2019t open the audio input (${(e && e.name) || 'no input'}) \u00b7 pick another in Audio settings`);
    }
  }
  if (audioRec !== rec) { if (rec.stream) rec.stream.getTracks().forEach(t => t.stop()); return; } // cancelled meanwhile
  rec.resample = resample;
  const src = resample ? masterOut : AC.createMediaStreamSource(rec.stream), mute = AC.createGain();
  mute.gain.value = 0;
  // capture: an AudioWorklet where allowed, else the older ScriptProcessor (some pages block worklet code)
  let node = null;
  try {
    if (!AC.__grab) AC.__grab = AC.audioWorklet.addModule(URL.createObjectURL(new Blob([REC_WORKLET], { type: 'text/javascript' })));
    await AC.__grab;
    node = new AudioWorkletNode(AC, 'grab');
    node.port.onmessage = e => rec.chunks.push(e.data);
  } catch (e) {
    AC.__grab = Promise.reject(e); AC.__grab.catch(() => {});
    node = AC.createScriptProcessor(4096, 2, 2);
    node.onaudioprocess = e => {
      const ib = e.inputBuffer, d = [...Array(ib.numberOfChannels)].map((_, c) => ib.getChannelData(c).slice());
      rec.chunks.push({ f: Math.round(e.playbackTime * AC.sampleRate) - ib.length, d }); // playbackTime = when this block ends up out: input started one block earlier
    };
  }
  if (audioRec !== rec) { if (rec.stream) rec.stream.getTracks().forEach(t => t.stop()); return; }
  src.connect(node); node.connect(mute); mute.connect(AC.destination);
  rec.node = node; rec.src = src; rec.mute = mute;
  rec.startT = playing ? nextBarT() : AC.currentTime;
  const go = () => { if (audioRec === rec && rec.phase === 'wait') { rec.phase = 'rec'; say(`${resample ? 'Resampling' : 'Recording'} loop ${slot + 1} \u00b7 tap the pad again to stop`); render(); } };
  if (playing) { say('Recording starts at the next bar'); setTimeout(go, Math.max(0, (rec.startT - AC.currentTime) * 1000)); } else go();
}
function loopRecEnd(cancel) {
  const rec = audioRec;
  if (!rec) return;
  audioRec = null;
  try { rec.src && rec.node && rec.src.disconnect(rec.node); rec.node && rec.node.disconnect(); rec.mute && rec.mute.disconnect(); } catch (e) {}
  if (rec.stream) rec.stream.getTracks().forEach(t => t.stop());
  render();
  return rec;
}
async function loopRecFinish() {
  const rec = loopRecEnd();
  if (!rec || !rec.chunks.length) return say('Nothing was recorded');
  const sr = AC.sampleRate, nch = Math.max(...rec.chunks.map(c => c.d.length));
  const a = Math.round(rec.startT * sr), b = Math.round(rec.stopT * sr), len = Math.max(1, b - a);
  const buf = AC.createBuffer(nch, len, sr);
  for (let ch = 0; ch < nch; ch++) {
    const out = buf.getChannelData(ch);
    rec.chunks.forEach(c => {
      const d = c.d[ch] || c.d[0];
      for (let i = 0; i < d.length; i++) { const k = c.f + i - a; if (k >= 0 && k < len) out[k] = d[i]; }
    });
  }
  const bars = playing ? Math.max(1, Math.round(buf.duration / barDur())) : guessBars(buf.duration, '');
  const name = `${rec.resample ? 'RESAMPLE' : 'REC'} ${rec.slot + 1}`;
  const blob = new Blob([wavOf(buf)], { type: 'audio/wav' });
  loopSlots[rec.slot] = { name, bars, buf, blob };
  let kept = true;
  try { await loopDB.put(rec.slot, { name, bars, blob }); } catch (e) { kept = false; }
  say(`Loop ${rec.slot + 1} recorded \u00b7 ${bars} bar${bars > 1 ? 's' : ''}${kept ? '' : ' \u00b7 kept for this session only'} \u00b7 tap it to play`);
  render();
}
function wavOf(buf) { // 16-bit PCM WAV
  const nch = buf.numberOfChannels, n = buf.length, ab = new ArrayBuffer(44 + n * nch * 2), v = new DataView(ab);
  const w = (o, str) => [...str].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * nch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, nch, true); v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * nch * 2, true); v.setUint16(32, nch * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * nch * 2, true);
  const chs = [...Array(nch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nch; c++) { const x = Math.max(-1, Math.min(1, chs[c][i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
  return ab;
}
// fetch + decode a slot's audio the first time it's needed
function ensureLoopBuf(i) {
  const L = loopSlots[i];
  if (!L || L.buf || L.loading) return;
  L.loading = (L.blob ? L.blob.arrayBuffer() : fetch(L.src).then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); }))
    .then(ab => { audio(); return AC.decodeAudioData(ab); })
    .then(buf => { L.buf = buf; })
    .catch(() => { L.loading = null; say(`Couldn't load loop ${L.name}`); });
}
function removeLoop(c) {
  S.tracks.forEach(t => { if (t.loop === c) { t.loop = -1; stopLoop(t); } });
  say(`Loop ${c + 1} (${loopSlots[c].name}) removed`);
  loopSlots[c] = null;
  loopDB.put(c, { removed: true }).catch(() => {});
}
function stopLoop(t) { if (t._loopSrc) { try { t._loopSrc.stop(); } catch (e) {} t._loopSrc = null; } }
// Loop edit settings per track (CLIPS page 2 when the track plays an audio loop): each is an index into
// LP_OPTS, slider rows 7\u21922 = index 0\u21925 (bottom = lowest)
const LP_OPTS = { // 8 choices each: a horizontal fader across the row, lowest on the left
  speed: { name: 'SPEED', v: [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8], lab: ['\u00f716', '\u00f78', '\u00f74', '\u00f72', '\u00d71', '\u00d72', '\u00d74', '\u00d78'], def: 4 },
  start: { name: 'START', v: [0, 1 / 8, 1 / 4, 3 / 8, 1 / 2, 5 / 8, 3 / 4, 7 / 8], lab: ['0', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'], def: 0 },
  frac: { name: 'LENGTH', v: [1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 3 / 4, 1], lab: ['1/64', '1/32', '1/16', '1/8', '1/4', '1/2', '3/4', 'ALL'], def: 7 },
  pitch: { name: 'PITCH', v: [-12, -9, -6, -3, 0, 3, 6, 9], lab: ['-12', '-9', '-6', '-3', '0', '+3', '+6', '+9'], def: 4 },
};
const LP_KEYS = ['speed', 'start', 'frac', 'pitch'];
// settings saved with the 7-choice sliders (v2): same values, new positions
const lpV2to3 = (k, i) => k === 'speed' || k === 'pitch' ? i + 1 : k === 'frac' && i === 6 ? 7 : i;
function lpOf(tr) {
  if (tr.lp && !tr.lp.v) tr.lp = { v: 2, speed: tr.lp.speed, start: tr.lp.start, frac: tr.lp.frac + 1, pitch: 3 }; // older 6-step settings
  if (tr.lp && tr.lp.v === 2) tr.lp = { v: 3, ...Object.fromEntries(LP_KEYS.map(k => [k, lpV2to3(k, tr.lp[k])])) };
  return tr.lp || (tr.lp = { v: 3, ...Object.fromEntries(LP_KEYS.map(k => [k, LP_OPTS[k].def])) });
}
const isLoopTrack = tr => tr.loop >= 0 && !!loopSlots[tr.loop];
const lpVal = (tr, k) => LP_OPTS[k].v[lpOf(tr)[k]];
function playLoopStep(tr, i, st, t) {
  // the loop only runs from launch steps you can see in the sequencer: no clip, stopped, muted or no steps = silent
  const L = tr.loop >= 0 && loopSlots[tr.loop];
  if (!L) return;
  if (!L.buf) ensureLoopBuf(tr.loop); // load early so the first launch step can play it
  const cl = tr.clips[tr.active];
  if (tr._loopSrc && (tr.stopped || tr.clipMute || !cl || !cl.notes.length)) {
    try { tr._loopSrc.stop(t); } catch (e) {}
    tr._loopSrc = null;
  }
}
// steps one pass of the loop region takes: its share of the loop's bars, divided by the speed
function loopSpan(tr, L) {
  const start = lpVal(tr, 'start'), frac = Math.min(lpVal(tr, 'frac'), 1 - start);
  return Math.max(1, Math.round(16 * L.bars * frac / lpVal(tr, 'speed')));
}
// start the loop region now (or at time t), cutting the previous pass
function startLoop(tr, i, t) {
  const L = tr.loop >= 0 && loopSlots[tr.loop];
  if (!L) return;
  if (!L.buf) { ensureLoopBuf(tr.loop); return; }
  const start = lpVal(tr, 'start'), frac = Math.min(lpVal(tr, 'frac'), 1 - start), span = loopSpan(tr, L);
  if (tr._loopSrc) { try { tr._loopSrc.stop(t); } catch (e) {} }
  // pitch without changing speed: play a copy time-stretched by the pitch ratio, sped up by the same ratio,
  // so its length still fits the steps and only the pitch moves
  const semis = lpVal(tr, 'pitch'), ratio = Math.pow(2, semis / 12);
  const buf = semis ? shiftedBuf(L, semis) : L.buf;
  const src = AC.createBufferSource(), region = L.buf.duration * frac * ratio;
  src.buffer = buf;
  src.playbackRate.value = region / (span * stepDur()); // fit the region to its steps at this tempo
  src.connect(busIn(i));
  const off = L.buf.duration * start * ratio;
  if (playing) { // from the sequencer: keep looping the region in time until the next launch step or stop
    src.loop = true; src.loopStart = off; src.loopEnd = off + region;
    src.start(t, off);
  } else src.start(t, off, region); // played from the keys while stopped: one pass

  tr._loopSrc = src;
  flashTrack(i, t, !seqVoice);
}
// CHOP: the loop cut into 8 equal slices. White keys from C3 play slices 1–8 (C4 = 8, D4 wraps to 1)
// CHOP: 1\u201316 slices (8 by default); hold CHOP + tap a slice pad to set how many
let chopHeld = null; // CHOP pad being held (to set the slice count)
const MAX_SLICES = 16, WHITE7 = [0, 2, 4, 5, 7, 9, 11], WHITE_IDX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const sliceCount = tr => tr.slices || 16; // default: every slice pad (2 rows × 8)
const sliceNote = k => 48 + 12 * Math.floor(k / 7) + WHITE7[k % 7]; // slice k = k-th white key from C3
const sliceOf = (n, N = 8) => ((Math.floor(n / 12) * 7 + WHITE_IDX[((n % 12) + 12) % 12] - 28) % N + N) % N;
// Loop tracks: the two bottom rows are slice pads instead of a piano keyboard (SND, CLIPS and KEYS pages):
// 8 per row in reading order (slices 1\u20138, 9\u201316). SND: CHOP sits above them (row 6, first column).
const sliceRow0 = () => 6;
const isChopPad = (r, c) => r === 5 && c === 0;
const slicePad = (r, c) => r >= 6 && r <= 7 && c >= 0 && c < 8 ? (7 - r) * 8 + c : null;
const sliceKeyNote = (tr, r, c) => { const k = slicePad(r, c); return k !== null && k < sliceCount(tr) ? sliceNote(k) : null; };
function sliceKeyDesc(tr, r, c) {
  const k = slicePad(r, c);
  if (k === null) return { tone: 'off' };
  if (k >= sliceCount(tr)) return { label: '', tone: 'stepout' }; // past the last slice (SND: hold CHOP + tap to chop into more)
  return { label: `SLICE\n${k + 1}`, tone: tr.chop ? 'white' : 'dim' };
}
function startSlice(tr, i, t, k) {
  const L = loopSlots[tr.loop];
  if (!L.buf) { ensureLoopBuf(tr.loop); return null; }
  const semis = lpVal(tr, 'pitch'), ratio = Math.pow(2, semis / 12), buf = semis ? shiftedBuf(L, semis) : L.buf;
  const N = sliceCount(tr), region = L.buf.duration / N * ratio, steps = L.bars * 16 / N / lpVal(tr, 'speed'); // a slice = 1/N of the loop's steps
  if (tr._loopSrc) { try { tr._loopSrc.stop(t); } catch (e) {} } // one slice at a time, like a chopped break
  const src = AC.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = region / (steps * stepDur()); // stays in time with the tempo
  src.connect(busIn(i));
  // slice play switches (KEYS page, loop tracks): SLICE ONLY = just this slice (default) · off = on to the end of the loop
  // GATE = only while held (with SLICE ONLY off it runs on through the loop, wrapping round)
  if (tr.sliceOnly !== false) src.start(t, region * k, region);
  else if (tr.gate) { src.loop = true; src.loopStart = 0; src.loopEnd = region * N; src.start(t, region * k); }
  else src.start(t, region * k);
  tr._loopSrc = src;
  flashTrack(i, t, !seqVoice);
  flashNote(i, sliceNote(k), t);
  return src;
}
// Granular time-stretch (overlap-add of windowed grains): same pitch, length \u00d7 factor. Cached per pitch.
function stretchBuf(buf, factor) {
  const G = 2048, hop = G / 4, n = buf.length, outLen = Math.floor(n * factor);
  const out = AC.createBuffer(buf.numberOfChannels, outLen, buf.sampleRate);
  const win = new Float32Array(G).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / G));
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const x = buf.getChannelData(ch), y = out.getChannelData(ch), norm = new Float32Array(outLen);
    for (let o = 0; o < outLen; o += hop) {
      const src = Math.floor(o / factor);
      for (let k = 0; k < G && o + k < outLen; k++) {
        const v = src + k < n ? x[src + k] : 0;
        y[o + k] += v * win[k]; norm[o + k] += win[k];
      }
    }
    for (let k = 0; k < outLen; k++) if (norm[k] > 1e-3) y[k] /= norm[k];
  }
  return out;
}
function shiftedBuf(L, semis) {
  L.shifted ||= {};
  return (L.shifted[semis] ||= stretchBuf(L.buf, Math.pow(2, semis / 12)));
}
// Loop edit page: row 1 = clip preview, rows 2\u20134 = the clip's steps (any note launches the loop),
// rows 5\u20138 = the four loop sliders lying flat (name on the left, 7 choices to the right, low \u2192 high)
const LOOP_STEP_ROWS = 2; // rows 3–4 (rows 1–2 preview the clips)
function loopEditDesc(tr, r, c) {
  if (r < 2) return { tone: 'off' };
  if (r < 2 + LOOP_STEP_ROWS) { // steps
    const cl = tr.clips[tr.active], len = clipLen(cl), s = (r - 2) * 8 + c;
    if (s >= len) return { label: '', tone: 'stepout' };
    const on = cl && cl.notes.some(n => n.s === s);
    const auto = cl && (cl.auto || []).some(a => a.s === s);
    const lab = `${s + 1}${auto ? ' \u2022' : ''}`;
    const state = playing && cl && !tr.stopped && curStep >= 0 && curStep % len === s && !tokOff('playhead') ? 'seqhead' : on ? 'stepon' : 'step';
    return { label: lab, tone: tr.sel === s && selBlink ? 'stepsel' : state }; // selected step blinks
  }
  // faders like MIX / FX: lit up to the chosen value; the first pad carries the name
  const key = LP_KEYS[r - 2 - LOOP_STEP_ROWS], o = LP_OPTS[key], cur = lpOf(tr)[key];
  const dot = activeAuto(curTrack).some(a => a.k === 'lp' && a.i === key) ? ' \u2022' : '';
  return { label: c === 0 ? `${o.name}${dot}\n${o.lab[0]}` : o.lab[c], tone: c <= cur ? 'sel' : 'white' };
}
function loopEditDown(tr, r, c, info) {
  if (r < 2) return;
  if (r < 2 + LOOP_STEP_ROWS) { // steps: tap = launch step on/off, hold = clip length ends here
    const s = (r - 2) * 8 + c;
    info.hold = setTimeout(() => {
      info.held = true; commit(); ensureClip(tr);
      tr.clips[tr.active].len = s + 1;
      say(`Clip ${tr.active + 1} length \u00b7 ${s + 1} steps`); render();
    }, 600);
    info.onTap = () => {
      if (s >= clipLen(tr.clips[tr.active])) return say('Past the clip end \u00b7 hold a pad to set the length there');
      commit(); ensureClip(tr);
      const cl = tr.clips[tr.active], has = cl.notes.some(n => n.s === s);
      if (has) { cl.notes = cl.notes.filter(n => n.s !== s); say(`Step ${s + 1} \u00b7 no launch`); }
      else { cl.notes.push({ s, n: tr.last, len: 1 }); say(`Step ${s + 1} \u00b7 launches the loop from its start`); }
    };
    return;
  }
  const key = LP_KEYS[r - 2 - LOOP_STEP_ROWS];
  if (mods.clear) { fnKeys.CLEAR._markUsed?.(); return clearAuto(curTrack, a => a.k === 'lp' && a.i === key, LP_OPTS[key].name); }
  const idx = c;
  commit();
  lpOf(tr)[key] = idx;
  recordAuto(curTrack, { k: 'lp', i: key, v: idx, lv: 3 });
  const L = loopSlots[tr.loop];
  if (key === 'pitch' && L.buf && lpVal(tr, 'pitch')) shiftedBuf(L, lpVal(tr, 'pitch')); // prepare now, not on the beat
  say(`${L.name} \u00b7 ${LP_OPTS[key].name} ${LP_OPTS[key].lab[idx]} \u00b7 from the next loop start`);
}
// B / SAVE: tap saves over the current project (the one last saved or loaded), or into the first
// free slot if there is none; hold saves into the first free slot as a new project
// SAVE: tap = arm it (blinks green, you stay where you are); tap again = save the project into its slot
// (the current project's, or the first free one), confirmed by fast flashing for one bar. Hold SAVE = cancel.
// While SAVE is armed you can also tap a slot on the projects page (A) to save there instead.
let saveArmed = false, saveConfirmT = null;
function toggleSavePick() {
  if (saveConfirmT) return; // still confirming the last save
  if (!saveArmed) { saveArmed = true; return say('SAVE armed \u00b7 tap SAVE again to save (hold = cancel)'); }
  saveArmed = false;
  if (activeMode === 1) { if (saveSound()) confirmSave(); return; } // SND page: the sound goes into its slot
  quickSave(false);
  confirmSave();
}
// SND page: SAVE, SAVE (or armed SAVE + tap its lit slot) = save the selected instrument's sound into its slot:
// its levels (SND sliders) and the track's effects (which are on, their settings). CLEAR + tap that slot = the built-in sound.
function saveSound() {
  const tr = S.tracks[curTrack];
  if (isLoopTrack(tr) || tr.loop >= 0) { say('Loops have no sound slot to save into \u00b7 SAVE saves sounds on instrument tracks'); return false; }
  const snd = soundFor(tr, tr.kitSel), i = snd.preset;
  userSnds[i] = { L: [...snd.L], fxOn: [...tr.fxOn], fxP: tr.fxP.map(p => [...p]), fxFocus: tr.fxFocus };
  saveUserSnds(); render();
  say(`${pName(i)} saved into its slot \u00b7 sound + effects \u00b7 CLEAR + tap the slot = the original`);
  return true;
}
function removeSound(i) {
  if (!userSnds[i]) return false;
  delete userSnds[i]; saveUserSnds();
  say(`${pName(i)} \u00b7 back to the built-in sound`);
  return true;
}
// picking a slot with a saved sound also brings back the effects saved with it (not for one note of a kit)
function applySavedFx(ti, i) {
  const u = userSnd(i), tr = S.tracks[ti];
  if (!u || !u.fxOn || tr.split) return;
  tr.fxOn = [...u.fxOn]; tr.fxP = u.fxP.map(p => [...p]); tr.fxFocus = u.fxFocus; buildFx(ti);
}
function cancelSave() { if (saveArmed) { saveArmed = false; say('Save cancelled'); } }
// waiting SAVE / DUP / CLEAR: any other round button cancels them, and each of the three cancels the other two
// (a held DUP / CLEAR stays: it's a modifier then)
grid.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.btn');
  if (!b || b.classList.contains('pad')) return;
  const out = [], dup = fnKeys.DUP, clr = fnKeys.CLEAR;
  if (b !== fnKeys.SAVE && saveArmed && !saveConfirmT) { saveArmed = false; out.push('SAVE'); }
  if (b !== dup && dup && !dup.classList.contains('down') && (dup.getAttribute('aria-pressed') === 'true' || clipboard || mods.dup)) { clipboard = null; dup._unlatch && dup._unlatch(); mods.dup = false; out.push('DUP'); }
  if (b !== clr && clr && !clr.classList.contains('down') && (clr.getAttribute('aria-pressed') === 'true' || mods.clear)) { clr._unlatch && clr._unlatch(); mods.clear = false; out.push('CLEAR'); }
  if (out.length) { pendingUnlatch = null; document.documentElement.classList.remove('clearing', 'duping'); say(`${out.join(' / ')} cancelled`); render(); }
}, true);
// confirmation: SAVE flashes at four times the tempo for one bar, then goes back to idle
function confirmSave() {
  const b = fnKeys.SAVE, step = 60000 / S.bpm / 8, end = performance.now() + 4 * 60000 / S.bpm;
  clearInterval(saveConfirmT);
  let on = false;
  saveConfirmT = setInterval(() => {
    on = !on; b.setAttribute('aria-pressed', String(on));
    if (performance.now() >= end) { clearInterval(saveConfirmT); saveConfirmT = null; b.setAttribute('aria-pressed', 'false'); }
  }, step);
}
function blinkKeys() { // SAVE blinks while armed; CLEAR blinks the same way while it's on
  const dk = fnKeys.DUP; // DUP held in the step editor, counting to the half copy: flashes (pressed / not)
  if (dk && dk._halfCount) {
    dk.classList.toggle('down', selBlink); lpPaintEl(dk);
  }
  [[fnKeys.SAVE, saveArmed && !saveConfirmT, !!saveConfirmT], [fnKeys.CLEAR, mods.clear, false], [fnKeys.DUP, mods.dup || !!clipboard, false]].forEach(([b, on, busy]) => {
    if (busy) return; // the confirmation flashing drives it
    if (on) b.setAttribute('aria-pressed', String(selBlink));
    else if (b.getAttribute('aria-pressed') === 'true') b.setAttribute('aria-pressed', 'false');
  });
}
function quickSave(asNew) {
  let slot = projTarget >= 0 && !projects[projTarget] ? projTarget : !asNew && currentProj >= 0 ? currentProj : -1;
  projTarget = -1;
  if (slot < 0) for (let i = 0; i < PROJ_SLOTS; i++) if (!projects[i]) { slot = i; break; }
  if (slot < 0) return say('All 128 project slots are full · delete one on the PROJECTS page (CLEAR + tap)');
  saveProject(slot, !!projects[slot]);
}
// a new project: the start project's instruments and settings, with every clip removed
function blankProject() {
  const tpl = projectTemplate(); // your template (SETTINGS \u2192 SAVE AS TEMPLATE), else the built-in setup
  if (tpl) return tpl;
  const p = JSON.parse(DEMOS[0].data); // the EMPTY project's instruments
  p.tracks.forEach(t => { t.clips = Array(8).fill(null); t.active = -1; t.stopped = false; });
  return p;
}
function rememberProject() { prefs.lastProject = currentProj; savePrefs(); }
function loadProject(slot) {
  try {
    commit(); // UNDO brings back what you had before loading
    const demo = !projects[slot] && DEMOS[slot];
    applyProject(JSON.parse(demo ? demo.data : projects[slot].data));
    currentProj = slot; rememberProject();
    say(demo ? `Project ${slot + 1} \u00b7 ${demo.name} loaded (built-in)` : `Project ${slot + 1} loaded`);
  } catch (e) { say(`Couldn't load project ${slot + 1}`); }
  render();
}
async function deleteProject(slot) {
  try {
    await projStore.del(slot);
    delete projects[slot];
    if (currentProj === slot) { currentProj = -1; rememberProject(); }
    say(`Project ${slot + 1} deleted`);
  } catch (e) { say(`Couldn't delete project ${slot + 1}`); }
  render();
}
// 128 project slots on two pages of 64; \u2191 / \u2193 switch pages while the projects page is open
let projBank = 0;
// projects page grid: LP PRO = 8 per row (64 a page); LP MINI = 7 per row in its visible 7\u00d77 (49 a page), so
// nothing is hidden and slot 1 is always top-left. Returns -1 for a pad outside the visible area.
const projPerPage = () => LY().rows * 8;
const projPages = () => Math.ceil(PROJ_SLOTS / projPerPage());
function projSlotAt(r, c) {
  const vr = r - padTop(); // (slot 1 is always top-left of what's on show)
  return vr < 0 || vr >= LY().rows ? -1 : projBank * projPerPage() + vr * 8 + c;
}
let projTarget = -1; // an empty slot you tapped: SAVE saves there
// project names: a saved project keeps its name in its record (so it travels with your account);
// built-in and unsaved slots keep theirs in this browser. Double-tap a slot on the PROJECTS page (on screen) to rename it.
const PROJ_NAMES_KEY = 'lpgrid-project-names';
let projNames = {}; try { projNames = JSON.parse(localStorage.getItem(PROJ_NAMES_KEY) || '{}'); } catch (e) {}
const projName = slot => (projects[slot] && projects[slot].name) || projNames[slot] || (!projects[slot] && DEMOS[slot] ? DEMOS[slot].name : '');
function renameProject(slot, b) {
  document.querySelector('.rename')?.remove();
  const rect = b.getBoundingClientRect(), inp = document.createElement('input');
  inp.className = 'rename'; inp.maxLength = 24; inp.value = projName(slot); inp.setAttribute('aria-label', `Project ${slot + 1} name`);
  Object.assign(inp.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  let done = false;
  const finish = async save => {
    if (done) return; done = true; inp.remove();
    if (!save) return;
    const v = inp.value.trim().slice(0, 24);
    if (projects[slot]) { // saved: into its record
      const rec = { ...projects[slot] }; if (v) rec.name = v; else delete rec.name;
      try { await projStore.put(slot, rec); projects[slot] = rec; } catch (e) { return say(`Couldn't rename project ${slot + 1}`); }
    } else { if (v) projNames[slot] = v; else delete projNames[slot]; try { localStorage.setItem(PROJ_NAMES_KEY, JSON.stringify(projNames)); } catch (e) {} }
    say(v ? `Project ${slot + 1} \u00b7 ${v}` : `Project ${slot + 1} \u00b7 name removed`); render();
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
  inp.addEventListener('blur', () => finish(true));
  document.body.appendChild(inp); inp.focus(); inp.select();
}
function projDesc(r, c) {
  const slot = projSlotAt(r, c);
  if (slot < 0 || slot >= PROJ_SLOTS) return { tone: 'off' };
  if ((slot === projTarget || slot === currentProj) && !projects[slot] && !DEMOS[slot]) return { label: `${slot + 1}\nNEW`, tone: 'sel' }; // the new (unsaved) project
  if (!projects[slot] && DEMOS[slot]) return { label: `${slot + 1}\n${projName(slot)}`, tone: slot === currentProj ? 'sel' : 'light' }; // built-in
  if (!projects[slot]) return { label: projNames[slot] ? `${slot + 1}\n${projNames[slot]}` : `${slot + 1}`, tone: 'dim' };       // empty slot
  return { label: projName(slot) ? `${slot + 1}\n${projName(slot)}` : `P${slot + 1}`, tone: slot === currentProj ? 'sel' : 'light' }; // the current project uses the active colour
}
// LOAD page: tap a saved slot to load it. SAVE page: tap any slot to save there (replaces what was in it).
// CLEAR + tap deletes a save on either page.
function projDown(r, c) {
  const slot = projSlotAt(r, c);
  if (slot < 0 || slot >= PROJ_SLOTS) return;
  if (mods.clear) { fnKeys.CLEAR._markUsed?.(); if (projects[slot]) deleteProject(slot); else say(DEMOS[slot] ? 'Built-in project \u00b7 save over it to replace it' : 'That slot is empty'); return; }
  if (projPage === 'save') { saveProject(slot, !!projects[slot]); projPage = 'load'; render(); return; }
  if (saveArmed) { saveArmed = false; saveProject(slot, !!projects[slot]); confirmSave(); return; } // armed SAVE + tap a slot = save there
  if (!projects[slot] && !DEMOS[slot]) { // empty slot: start a new, empty project here (SAVE saves it into this slot)
    if (slot === currentProj) return say(`Slot ${slot + 1} \u00b7 new project (not saved yet)`);
    commit(); // UNDO brings back the project you had
    applyProject(blankProject());
    currentProj = slot; projTarget = -1; rememberProject();
    say(`Slot ${slot + 1} \u00b7 new project${projectTemplate() ? ' from your template' : ''} \u00b7 SAVE to keep it`);
    render();
    return;
  }
  projTarget = -1;
  loadProject(slot);
}
/* ---------- XY pad (FX page 2): the whole 8×8 sets two effect settings at once ---------- */
function xyOf(tr) {
  if (tr.xy) return tr.xy;
  const n = FX[tr.fxFocus].p.length;
  return { x: { fx: tr.fxFocus, i: 0 }, y: { fx: tr.fxFocus, i: Math.min(1, n - 1) } };
}
const xyName = a => FX[a.fx].p[a.i].replace('-\n', ''); // one-line name for the XY labels
// With smoothing on, XY moves glide the sound to the new value instead of jumping
// (time constant per amount: low / mid / high)
const SMOOTH_TAU = [0, .08, .2, .5]; // by smoothing level 0–3
const glides = new Map(); // "track:fx:slider" → { ti, fx, i, cur, target }
function setFxParam(ti, fx, i, v, smooth) {
  const tr = S.tracks[ti], key = `${ti}:${fx}:${i}`, g = glides.get(key);
  const from = g ? g.cur : tr.fxP[fx][i];
  tr.fxP[fx][i] = v;
  recordAuto(ti, { k: 'p', fx, i, v });
  if (smooth && prefs.smoothLvl > 0 && AC) { glides.set(key, { ti, fx, i, cur: from, target: v }); return; }
  glides.delete(key);
  applyFxLevels(ti, fx);
}
function applyFxLevels(ti, fx) {
  const item = bus[ti] && bus[ti].chain.find(x => x.type === fx);
  if (!item) return;
  const L = [...S.tracks[ti].fxP[fx]];
  glides.forEach(g => { if (g.ti === ti && g.fx === fx) L[g.i] = g.cur; });
  item.fx.set(L);
}
let lastGlide = 0;
function glideFrame(now) {
  const dt = Math.min(.1, (now - lastGlide) / 1000);
  lastGlide = now;
  if (glides.size && dt > 0) {
    const tau = SMOOTH_TAU[prefs.smoothLvl] || .001;
    const k = 1 - Math.exp(-dt / tau);
    const touched = new Set();
    glides.forEach((g, key) => {
      g.cur += (g.target - g.cur) * k;
      if (Math.abs(g.target - g.cur) < .01) glides.delete(key);
      touched.add(`${g.ti}:${g.fx}`);
    });
    touched.forEach(s => { const [ti, fx] = s.split(':').map(Number); applyFxLevels(ti, fx); });
  }
  requestAnimationFrame(glideFrame);
}
requestAnimationFrame(glideFrame);
function xyDesc(r, c) {
  const tr = S.tracks[curTrack], xy = xyOf(tr);
  const yv = tr.fxP[xy.y.fx][xy.y.i], col = tr.fxP[xy.x.fx][xy.x.i], row = fadeRow(yv);
  // axis names on the edges: X along the bottom-right corner, Y at the top-left corner
  const axis = r === 7 && c === 7 ? `${xyName(xy.x)} →\nX ${FX[xy.x.fx].n}`
             : r === LY().topRow && c === 0 ? `↑ ${xyName(xy.y)}\nY ${FX[xy.y.fx].n}` : '';
  // the point = white; its row and column (target axes) use the kaoss-pad button colour
  const tone = r === row && c === col ? 'sel' : (r === row || c === col ? 'xy' : 'empty');
  const value = r === row && c === col ? `${col + 1}·${yv + 1}` : '';
  return { label: [axis, value].filter(Boolean).join('\n'), tone };
}
// blink phase for anything that is both selected and has a state of its own (edited effect, selected step,
// edited clip, picked note): it alternates between white and its state colour
let selBlink = false;
// indicator blinking runs at four times the tempo: four flashes per beat (on for a 1/32, off for a 1/32)
function blinkLoop() {
  selBlink = !selBlink;
  document.documentElement.classList.toggle('blinkon', selBlink); // queued clips and clips waiting to record blink on the same clock
  if (!(xyPad || onOverlay())) renderPads();
  blinkKeys();
  setTimeout(blinkLoop, 60000 / S.bpm / 8);
}
setTimeout(blinkLoop, 0); // starts once the page has loaded
/* ---------- CLIPS bottom rows, as in Ableton's session view ----------
   row 7: STOP per track · row 8: SCENE 1–6 (launch that row of clips on every track; an empty slot stops
   its track) and STOP ALL. While playing, changes happen at the next bar like any clip launch. */
const trackPlaying = t => t.active >= 0 && !t.stopped && !!t.clips[t.active];
function stopTrack(i, quiet) {
  const t = S.tracks[i];
  if (playing) { if (trackPlaying(t)) t.queued = 'stop'; else t.queued = null; }
  else t.stopped = true;
  if (!quiet) say(`${labelOf(trackButtons[i])} \u00b7 stop${playing ? ' at the next bar' : ''}`);
}
function stopAll() {
  S.tracks.forEach((t, i) => stopTrack(i, true));
  say(playing ? 'All clips stop at the next bar' : 'All clips stopped');
}
function launchScene(slot) {
  S.tracks.forEach((t, i) => {
    if (!t.clips[slot]) return stopTrack(i, true);       // an empty slot stops its track
    if (playing) { if (!(t.active === slot && trackPlaying(t))) t.queued = slot; else t.queued = null; }
    else { t.active = slot; t.stopped = false; t.queued = null; }
  });
  say(`Scene ${slot + 1}${playing ? ' \u00b7 starts at the next bar' : ' \u00b7 press PLAY'}`);
}
function stopDesc(c) {
  const t = S.tracks[c];
  if (t.queued === 'stop') return { label: 'STOP', tone: 'queued' };
  return { label: 'STOP', tone: trackPlaying(t) ? 'light' : 'dim' }; // lit while the track has a clip playing
}
// the CLIPS page keyboard (bottom two rows): one octave from the KEYS octave, black keys above white
const clipsKeyNote = (r, c) => pianoNote(r - 6, c, 1, S.oct + 1);
function clipsKeyDesc(r, c) {
  const n = clipsKeyNote(r, c);
  if (n === null) return { tone: 'gap' };
  return { label: noteName(n), tone: r === 6 ? 'dark' : 'keywhite' };
}
function scrollClips(d) {
  const o = Math.max(0, Math.min(MAX_SLOTS - CLIP_SLOTS, clipOff + d));
  if (o === clipOff) return say(d < 0 ? 'Already at slot 1' : `Slots go up to ${MAX_SLOTS}`);
  clipOff = o; render(); say(`Clip slots ${o + 1}\u2013${o + CLIP_SLOTS} \u00b7 scenes ${o + 1}\u2013${o + CLIP_SLOTS}`);
}
function sceneDesc(c) {
  if (c === 7) return { label: 'STOP\nALL', tone: S.tracks.some(trackPlaying) ? 'light' : 'dim' };
  if (c === 5) return { label: '\u2191', tone: clipOff > 0 ? 'octkey' : 'gap' };                          // scroll up a slot row
  if (c === 6) return { label: '\u2193', tone: clipOff < MAX_SLOTS - CLIP_SLOTS ? 'octkey' : 'gap' };  // scroll down
  if (c >= CLIP_SLOTS) return { tone: 'off' };
  c += clipOff; // the scene of this column (follows the slot rows)
  const used = S.tracks.some(t => t.clips[c]);
  if (S.tracks.some(t => t.queued === c)) return { label: `SCENE ${c + 1}`, tone: 'queued' };
  const on = used && S.tracks.every(t => t.clips[c] ? t.active === c && trackPlaying(t) : !trackPlaying(t));
  return { label: `SCENE ${c + 1}`, tone: on ? (selBlink ? 'selpage' : 'sel') : used ? 'white' : 'dim' }; // the active scene flashes like the current note / edited effect
}
// one clip slot on the CLIPS page (or the step editor's preview rows)
function clipSlotDesc(r, c) {
  const t = S.tracks[c], cl = t.clips[r], clab = `${instName(t)} ${r + 1}`; // e.g. KICK 1
  if (clipboard && clipboard.kind === 'clip' && clipboard.from[0] === c && clipboard.from[1] === r) return { label: cl ? clab : '', tone: selBlink ? 'copied' : 'clipoff' }; // copied: blinks green
  if (!cl) return { label: '', tone: 'clipempty' };
  const isActive = t.active === r;
  if (t.queued === r || (isActive && t.queued === 'stop')) return { label: clab, tone: 'queued' };
  if (isActive && S.rec && c === curTrack) return { label: 'REC', tone: S.recStop ? 'recwait' : 'rec' };
  if (page2 && c === curTrack && isActive) // the clip being edited: blinks white \u2194 its state
    return { label: clab, tone: blinkTone(!t.stopped && playing ? 'sel' : 'clipoff') };
  if (isActive && !t.stopped) return { label: clab, tone: 'sel' }; // active clip: white, playing or not (no extra colour)
  return { label: clab, tone: 'clipoff' }; // a clip that isn't playing
}
function padDesc(r, c) {
  if (activeMode !== 0 || !page2 || onOverlay()) { xyPad = false; xyPick = null; }
  const ov = OVERLAY_PAGES.find(o => o.on());
  if (ov) return ov.desc(r, c);
  const ok = octKey(r, c);
  if (ok) return { label: ok < 0 ? '\u2193\nOCT' : '\u2191\nOCT', tone: 'octkey' };
  const tr = S.tracks[curTrack];
  return PAGES[activeMode].desc(r, c, tr);
}

function padDown(r, c) {
  audio();
  const id = r * 8 + c, d = padDesc(r, c);
  if (d.tone === 'off' || d.tone === 'gap') return;
  if (mods.clear) fnKeys.CLEAR._markUsed?.(); // any pad tapped with CLEAR on counts as using it
  const tr = S.tracks[curTrack];
  const info = { r, c };
  held.set(id, info);
  document.documentElement.classList.toggle('clearing', !!mods.clear); // pressed pads turn red while CLEAR is on
  document.documentElement.classList.toggle('duping', !mods.clear && (!!mods.dup || !!clipboard)); // … and green while DUP is on
  pads[r][c].classList.add('down'); pads[r][c]._downAt = performance.now(); clearTimeout(pads[r][c]._upT); lpPaintEl(pads[r][c]);
  const ov = OVERLAY_PAGES.find(o => o.on() && o.down);
  if (ov) { ov.down(r, c); render(); return; }
  if (octKey(r, c)) { shiftOct(octKey(r, c)); return; }
  PAGES[activeMode].down(r, c, tr, info, id, d);
  render();
}

// STEP EDITOR, CUT: hold CLEAR + the first and last step pad of a region (or one pad) for 3 s = those steps are cut out
// of the clip: their notes and automation go, the steps after them move left, and the clip gets that much shorter.
let stepCutT = null;
const STEP_CUT_MS = 3000;
function stepCutPads() { // the step pads held now (step editor, not a loop track)
  const tr = S.tracks[curTrack];
  if (activeMode !== 2 || !page2 || (tr.loop >= 0 && loopSlots[tr.loop])) return [];
  const L = stepLayout(tr.clips[tr.active]);
  return [...held.values()].filter(i => i.r >= 2 && i.r < L.kbStart).map(i => padSteps(L, i.r, i.c)).filter(p => p.s0 < L.len);
}
function armStepCut() {
  clearTimeout(stepCutT);
  stepCutT = setTimeout(() => {
    stepCutT = null;
    const clr = fnKeys.CLEAR, ps = stepCutPads();
    if (!ps.length || !clr || !(clr.classList.contains('down') || mods.clear)) return;
    cutSteps(S.tracks[curTrack], Math.min(...ps.map(p => p.s0)), Math.max(...ps.map(p => p.s1)));
  }, STEP_CUT_MS);
}
function cutSteps(tr, a, b) {
  const cl = tr.clips[tr.active];
  if (!cl) return;
  const len = clipLen(cl), n = Math.min(b, len) - a;
  if (n <= 0) return;
  if (n >= len) return say('That is the whole clip \u00b7 CLEAR + tap the clip on the CLIPS page to delete it');
  commit();
  const move = x => { if (x.s >= b) x.s -= n; return x; };
  cl.notes = cl.notes.filter(x => x.s < a || x.s >= b).map(x => { if (x.s < a && x.s + (x.len || 1) > a) x.len = Math.max(1, a - x.s); return move(x); });
  cl.auto = (cl.auto || []).filter(x => x.s < a || x.s >= b).map(move);
  cl.len = len - n; tr.sel = -1;
  say(`Cut step${n > 1 ? `s ${a + 1}\u2013${a + n}` : ` ${a + 1}`} \u00b7 clip ${tr.active + 1} is now ${cl.len} steps`);
  render();
}
function padUp(r, c) {
  const id = r * 8 + c, info = held.get(id);
  held.delete(id);
  // a latched CLEAR turns off when the whole gesture ends: the last finger / mouse button leaves the grid
  // (a swipe across several clips counts as one use), or every Launchpad pad is released
  if (pendingUnlatch && !held.size && !drag.size) { const f = pendingUnlatch; pendingUnlatch = null; setTimeout(f, 0); }
  if (pasting && !held.size && !drag.size) setTimeout(pasteGestureEnd, 0);
  if (!info) return;
  { // keep the pressed colour visible for at least 150 ms, so a quick tap still shows
    const el = pads[r][c], left = 150 - (performance.now() - (el._downAt || 0));
    if (left > 0) el._upT = setTimeout(() => { if (!held.has(id)) { el.classList.remove('down'); lpPaintEl(el); } }, left);
    else { el.classList.remove('down'); lpPaintEl(el); }
  }
  if (info.v) info.v.stop(AC.currentTime);
  if (info.rec) recordOff(info.rec);
  if (info.hold !== undefined) {
    clearTimeout(info.hold);
    if (!info.held && info.onTap) info.onTap();
  }
  render();
}
/* ---------- swipe across pads ("draw") ----------
   Each finger remembers the pad it is on; sliding onto another pad releases the old one and presses
   the new one, on pages where that makes sense: keys and frets, sliders and faders. */
const drag = new Map(); // pointerId → [r, c]
// Swiping works on every page: each pad the finger enters is pressed as if tapped.
// Only the PROJECTS page is left out, so a swipe can't load project after project.
function slideOK(r, c) {
  return !projPage;
}
// On/off state of a pad for painting swipes; null for pads that aren't simple switches (keys, sliders…)
function onState(r, c) {
  if (projPage || settings) return null;
  if (mods.dup || clipboard) return null; // DUP: every pad a swipe touches gets pasted
  if (appSettings) { const p = prefAt(r, c); return p ? (p.value !== undefined ? prefs[p.key] === p.value : !!prefs[p.key]) : null; }
  if (midiPage) {
    if (midiOutPage) { const t = S.tracks[c], v = arpRow(r); return v === 'latch' ? !!t.latch : v === 0 ? !t.arp : t.arp === v; }
    const v = midiValueAt(r), t = S.tracks[c];
    if (v === null) return null;
    return v === 'mute' ? t.inMute : v === 'arm' ? t.autoArm : v === 'clips' ? !t.clipMute : t.input === v;
  }
  const t = S.tracks[c];
  if (activeMode === 0 && !page2 && r > 0) return !!t.fxOn[fxAt(r)];
  if (activeMode === 4 && !page2 && (r === 7 || r === soloRow())) return r === 7 ? t.mute : t.solo;
  if (activeMode === 2 && !page2 && r >= 4) return null; // STOP / scenes / keyboard: no painting
  if (activeMode === 2 && page2 && r >= 2) {
    const tr = S.tracks[curTrack], cl = tr.clips[tr.active], L = stepLayout(cl);
    if (tr.loop >= 0 && loopSlots[tr.loop]) return null;
    const { s0, s1 } = padSteps(L, r, c);
    if (r >= L.kbStart || s0 >= L.len) return null;
    return !!cl && cl.notes.some(n => n.s >= s0 && n.s < s1);
  }
  return null;
}
function padPointer(b, pr, pc) {
  b.addEventListener('pointerdown', e => {
    try { b.setPointerCapture?.(e.pointerId); } catch (_) {}
    drag.set(e.pointerId, [pr, pc]);
    if (projPage && e.isTrusted && !hwPress) { // PROJECTS page, on screen: double-tap a slot = rename it
      const slot = projSlotAt(pr, pc), now = performance.now(), last = b._projTap;
      b._projTap = { t: now, slot };
      if (last && last.slot === slot && now - last.t < 400 && slot >= 0 && slot < PROJ_SLOTS) { b._projTap = null; drag.delete(e.pointerId); setTimeout(() => renameProject(slot, b), 0); return; }
    }
    padDown(pr, pc);
  });
  b.addEventListener('pointermove', e => {
    const cur = drag.get(e.pointerId);
    if (!cur) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const m = el && /^btn-([1-8])-([0-7])$/.exec(el.id);
    if (!m) return;
    const nr = +m[1] - 1, nc = +m[2];
    if ((nr === cur[0] && nc === cur[1]) || !slideOK(cur[0], cur[1]) || !slideOK(nr, nc)) return;
    padUp(cur[0], cur[1]);
    // painting: the first on/off pad of a swipe sets the state, the rest are only switched to match it
    if (cur.paint === undefined) cur.paint = onState(cur[0], cur[1]);
    const next = [nr, nc];
    next.paint = cur.paint;
    drag.set(e.pointerId, next);
    const st = onState(nr, nc);
    if (st !== null && cur.paint !== null && st === cur.paint) return; // already as painted
    padDown(nr, nc);
  });
  const end = e => {
    const cur = drag.get(e.pointerId);
    if (!cur) return;
    drag.delete(e.pointerId);
    padUp(cur[0], cur[1]);
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, end));
  b.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); padDown(pr, pc); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter') padUp(pr, pc); });
  b.addEventListener('blur', () => padUp(pr, pc));
  b.addEventListener('contextmenu', e => e.preventDefault());
}
function releaseAll() { [...held.values()].forEach(i => padUp(i.r, i.c)); }

/* ---------- computer keyboard as piano (every section; plays the selected track) ---------- */
// White keys A S D F G H J K L ; '  → C D E F G A B C D E F
// Black keys W E  T Y U  O P        → C# D#  F# G# A#  C# D#
// Z / X = octave down / up   (§ = tap tempo, ] = click, \ = record, Space = play/stop)
const KEYMAP = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
  KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17,
};
const keysDown = new Map();
// Pads that show note n on the current page (to light them while the key is held)
function padsForNote(n) {
  const out = [];
  if (onOverlay()) return out; // these pages show no keys
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    let m = null;
    if (activeMode === 3) m = keysNote(r, c);
    else if (activeMode === 2 && !page2 && r >= 6) m = isLoopTrack(S.tracks[curTrack]) ? sliceKeyNote(S.tracks[curTrack], r, c) : clipsKeyNote(r, c);
    else if (activeMode === 2 && page2 && !(S.tracks[curTrack].loop >= 0 && loopSlots[S.tracks[curTrack].loop])) {
      const L = stepLayout(S.tracks[curTrack].clips[S.tracks[curTrack].active]);
      if (r >= L.kbStart) m = pianoNote(r - L.kbStart, c, L.pairs, L.base);
    }
    else if (activeMode === 1 && !page2 && isLoopTrack(S.tracks[curTrack])) {
      const k = slicePad(r, c);
      if (k !== null && S.tracks[curTrack].chop && k === sliceOf(n, sliceCount(S.tracks[curTrack]))) out.push(pads[r][c]);
      continue;
    }
    else if (activeMode === 1 && !page2 && r >= 6 && !isAllPad(r, c)) {
      const k = miniKey(r, c);
      if (k !== null && k % 12 === ((n % 12) + 12) % 12) { out.push(pads[r][c]); continue; }
    }
    if (m === n) out.push(pads[r][c]);
  }
  return out;
}
function keyNoteUp(code) {
  const k = keysDown.get(code);
  if (!k) return;
  keysDown.delete(code);
  k.vs.forEach(v => v.stop(AC.currentTime));
  k.recs.forEach(recordOff);
  k.lit.forEach(p => p.classList.remove('down'));
}
// typing in a text field or using the Audio & MIDI window doesn't play or trigger shortcuts
const inDialog = e => e.target instanceof HTMLInputElement || !!(e.target.closest && e.target.closest('dialog'));
// Cmd+S / Ctrl+S: save the project (like SAVE twice: in place, or a new slot for a new project), not the web page
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'KeyS') { e.preventDefault(); if (!e.repeat) quickSave(false); }
  // Cmd+, / Ctrl+, : the settings side panel open / closed (like the gear)
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'Comma') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) toggleSettingsPanel(); }
}, true);
document.addEventListener('keydown', e => {
  if (settings || e.ctrlKey || e.metaKey || e.altKey) return;
  if (inDialog(e)) return;
  if (e.code === 'KeyZ' || e.code === 'KeyX') { if (!e.repeat) shiftOct(e.code === 'KeyZ' ? -1 : 1); e.preventDefault(); return; }
  if (!(e.code in KEYMAP)) return;
  const targets = inputTargets('kbd'); // tracks listening to the computer keyboard right now (see MIDI)
  if (!targets.length) return;
  e.preventDefault();
  if (e.repeat || keysDown.has(e.code)) return;
  audio();
  const n = 12 * (S.oct + 2) + KEYMAP[e.code] + keysTranspose();
  const tr = S.tracks[curTrack];
  tr.last = n;
  const ownTrack = targets.includes(curTrack);
  if (ownTrack && activeMode === 1 && tr.split) {
    // INST/SND with a sound per note: the key also picks which note's sound you pick or edit
    tr.kitSel = ((n % 12) + 12) % 12;
    render();
  }
  // REC off: the computer keyboard only plays live. REC on + a selected step: the key adds or removes that note in the step
  const stepEdit = S.rec && !playing && !S.recArm && ownTrack && activeMode === 2 && page2 && tr.sel >= 0; // while recording, keys record live
  if (stepEdit) {
    commit();
    ensureClip(tr);
    const cl = tr.clips[tr.active];
    const i = cl.notes.findIndex(x => x.s === tr.sel && x.n === n);
    if (i >= 0) cl.notes.splice(i, 1); else cl.notes.push({ s: tr.sel, n, len: 1 });
    render();
  }
  const recs = targets.map(ti => (stepEdit && ti === curTrack ? null : recordOn(ti, n)));
  const lit = ownTrack ? padsForNote(n) : [];
  lit.forEach(p => p.classList.add('down'));
  keysDown.set(e.code, { vs: targets.map(ti => liveVoice(ti, n, AC.currentTime)), recs, lit });
});
document.addEventListener('keyup', e => keyNoteUp(e.code));
// Shortcut keys: 1–8 = track, § = TAP TEMPO (hold to stop the blink), ] = CLICK on/off, \ = REC on/off
const isTapKey = e => e.key === '§' || e.code === 'IntlBackslash' || e.code === 'Backquote';
window.addEventListener('keydown', e => {
  if (inDialog(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  // Bottom letter row, from / leftwards (same order as the right column, bottom up):
  // / KEYS · . CLIPS · , SND · M MIX · N FX · B MIDI
  const SECTION_KEYS = { Slash: 3, Period: 2, Comma: 1, KeyM: 4, KeyN: 0, KeyB: 'midi' };
  if (e.code in SECTION_KEYS) {
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) { const s = SECTION_KEYS[e.code]; s === 'midi' ? openMidi() : pickSection(s); }
    return;
  }
  const digit = /^Digit([1-8])$/.exec(e.code);
  if (digit) { // 1–8 = the track buttons: select track 1–8 (TRACK PAGES: tap = next page, hold = other subpage, as on screen)
    e.preventDefault(); e.stopPropagation();
    if (e.repeat) return;
    const i = +digit[1] - 1;
    if (!prefs.trackPages) { selectTrack(i); say(`Track ${labelOf(trackButtons[curTrack])}`); return; }
    clearTimeout(digitHold.get(e.code));
    digitHold.set(e.code, setTimeout(() => { digitHold.set(e.code, 'held'); trackSubpage(i); }, 600));
    return;
  }
  const tapKey = isTapKey(e);
  if (!tapKey && e.code !== 'BracketRight' && e.code !== 'Backslash') return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat) return;
  audio();
  if (tapKey) fnKeys.TAP._press();
  else if (e.code === 'BracketRight') { S.click = !S.click; syncFnKeys(); say(S.click ? 'Click on' : 'Click off'); }
  else setRec(!S.rec);
}, true);
window.addEventListener('keyup', e => {
  if (isTapKey(e)) fnKeys.TAP._release();
  const h = digitHold.get(e.code); // a 1–8 key let go: a tap unless it was held (TRACK PAGES)
  if (h !== undefined) {
    digitHold.delete(e.code);
    if (h !== 'held') { clearTimeout(h); const i = +e.code.slice(5) - 1, same = i === curTrack; selectTrack(i); trackPage(same); }
  }
}, true);
const digitHold = new Map(); // 'DigitN' \u2192 hold timer, or 'held'
// Space = PLAY/STOP everywhere (captured before focused buttons see it; Enter still presses a focused button)
window.addEventListener('keydown', e => {
  if (e.code !== 'Space' || inDialog(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat) return;
  audio();
  if (playing) { stopPlay(); if (S.rec) setRec(false); } else startPlay();
}, true);
window.addEventListener('keyup', e => { if (e.code === 'Space' && !(inDialog(e))) { e.preventDefault(); e.stopPropagation(); } }, true);
window.addEventListener('blur', () => [...keysDown.keys()].forEach(keyNoteUp));

// step edit: tap a clip in the preview rows = edit it. The editor shows a track's current clip, so a different
// clip becomes the current one (it plays from the next step if the track is playing); nothing is stopped.
function selectClipToEdit(ti, slot) {
  const t = S.tracks[ti];
  if (!t.clips[slot]) { commit(); t.clips[slot] = { notes: [] }; } // empty slot: a new empty clip (no recording)
  if (t.queued === slot) t.queued = null;
  if (t.active !== slot) { // a playing track keeps playing (now this clip); a silent track stays silent
    const wasPlaying = t.active >= 0 && !t.stopped && !!t.clips[t.active];
    t.active = slot; t.stopped = !wasPlaying;
  }
  curTrack = ti; t.sel = -1;
  say(`${instName(t)} ${slot + 1} · editing`);
  render();
}
function clipTap(r, c) {
  const t = S.tracks[r];
  if (!t.clips[c]) { // empty slot: new clip, start recording into it
    commit();
    t.clips[c] = { notes: [] };
    t.active = c; t.stopped = false; t.queued = null;
    curTrack = r;
    setRec(true); growClip(t.clips[c]);
    return;
  }
  // tapping the clip that is recording: stop recording at the start of the next bar (tap again to cancel)
  if (S.rec && r === curTrack && t.active === c && !t.stopped) {
    if (!playing) { setRec(false); return; }
    S.recStop = !S.recStop;
    say(S.recStop ? 'Recording stops at the next bar' : 'Recording continues');
    return;
  }
  if (!playing) {
    if (t.active === c) t.stopped = !t.stopped; else { t.active = c; t.stopped = false; }
  } else if (t.queued === c || (t.active === c && t.queued === 'stop')) t.queued = null;
  else if (t.active === c && !t.stopped) t.queued = 'stop';
  else t.queued = c;
}

