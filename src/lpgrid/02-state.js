/* ============================== STATE ============================== */
const STEPS = 16;      // a bar of 16ths (clip launches, click)
const MAX_CLIP = 64;   // clips can be 1–64 steps long (← → on the CLIPS page)
const clipLen = cl => (cl && cl.len) || STEPS;
const wrap = (q, n) => ((q % n) + n) % n;
// Step edit layout: the steps take 2, 4 or 6 rows (below the 2 preview rows)
// clips longer than 32 steps are shown zoomed out: each pad = z steps, so they always fit 32 pads (64 steps = 32 pads of 2)
function stepLayout(cl) {
  const len = clipLen(cl), z = Math.ceil(len / 32), pads = Math.ceil(len / z), rows = pads <= 16 ? 2 : 4;
  return { len, z, pads, stepEnd: 2 + rows, kbStart: 6, pairs: 1, base: S.oct + 1 };
}
// Effects are combined: fxOn[i] switches effect i on, fxP[i] holds its settings, fxFocus is the one being edited
function newTrack(preset, fxs = []) {
  const fxOn = FX.map((f, i) => fxs.includes(i));
  return { preset, L: [...PRESETS[preset].L], fxOn, fxP: FX.map(f => [...f.d]), fxFocus: fxs[0] || 1, clips: Array(8).fill(null),
           active: -1, stopped: false, queued: null, sel: -1, last: 48,
           split: false, kit: {}, kitSel: 0, mute: false, solo: false, vol: 3,
           input: 'kbd', inMute: false, clipMute: false, autoArm: true, loop: -1, midiOut: null }; // midiOut = output device name // loop = audio loop slot or -1 // which input plays this track when it's selected: 'kbd', 'none' or a MIDI input id // split: separate sound per note (kit[pitch class])
}
const S = {
  bpm: 120, click: false, rec: false, recStop: false, oct: 2, transpose: 0, // recStop: recording ends at the next bar
  clickSnd: 0, clickVel: 5, swing: 0, // click settings: sound, velocity 0–7, swing 0–7
  tracks: [newTrack(0), newTrack(3), newTrack(9, [1]), newTrack(17, [2]),
           newTrack(1), newTrack(2), newTrack(16), newTrack(19)],
};
// Example clips so PLAY does something straight away
S.tracks[0].clips[0] = { notes: [0, 4, 8, 12].map(s => ({ s, n: 48, len: 1 })) };
S.tracks[1].clips[0] = { notes: [2, 6, 10, 14].map(s => ({ s, n: 48, len: 1 })) };
S.tracks[2].clips[0] = { notes: [[0, 36], [3, 36], [6, 39], [8, 36], [11, 43], [14, 41]].map(([s, n]) => ({ s, n, len: 1 })) };
S.tracks.forEach((t, i) => { if (i < 3) t.active = 0; });
S.tracks[7].loop = 4; // track 8 plays the WEIRD PERC audio loop by default
S.tracks[7].clips[0] = { notes: [{ s: 0, n: 48, len: 1 }] }; // one launch step: restart its first bar every bar
S.tracks[7].active = 0;
S.tracks[7].lp = { v: 2, speed: 3, start: 0, frac: 3, pitch: 3 };

/* ---------- built-in projects (projects page slots 1\u20138) ----------
   Slot 1 (EMPTY) is the project the app starts with; slot 2 START has a few example clips; slots 3\u20138 are demos. They are never written to your storage:
   saving into one of these slots puts your project there instead, and deleting your save brings the demo back. */
const FXI = n => FX.findIndex(f => f.n === n);
// spec: { bpm, swing, tracks: [{ p: preset, fx: { DELAY: [mix, time, fb, tone] \u2026 }, notes: [[step, note, len]], len, vol, loop, lp }] }
// project format: each step upgrades projects saved before it (in order; add new steps at the end)
const PROJECT_UPGRADES = [
  [2, 'volume on the 0\u20133 scale (was 0\u20135)', p => p.tracks.forEach(d => {
    if (d.vol !== undefined) d.vol = volFromOld(d.vol);
    (d.clips || []).forEach(cl => cl && (cl.auto || []).forEach(a => { if (a.k === 'vol') a.v = volFromOld(a.v); }));
  })],
  [3, 'v2.85: time sliders run shortest \u2192 longest from the bottom', p => flipOldRates(p)],
  [4, 'v3.31: MIDI input slots are M1\u2013M4 (were LP, TRIG IO, 8PAD, EXT KEYS)', p => p.tracks.forEach(d => {
    const m = { lp: 'm1', trig: 'm2', pad8: 'm3', keys: 'm4' }; if (d && m[d.input]) d.input = m[d.input]; })],
  [5, 'v3.50: slice play is two switches, GATE and SLICE ONLY (was one of TO END / GATE / SLICE ONLY)', p => p.tracks.forEach(d => {
    if (!d || d.sliceMode === undefined) return;
    if (d.sliceMode === 'gate') { d.gate = true; d.sliceOnly = false; } else if (d.sliceMode === 'end') d.sliceOnly = false;
    delete d.sliceMode; })],
];
const PROJECT_VERSION = PROJECT_UPGRADES[PROJECT_UPGRADES.length - 1][0];
function makeProject(spec) {
  const st = { v: PROJECT_VERSION, bpm: spec.bpm, swing: spec.swing || 0, clickSnd: 0, clickVel: 5, oct: 2, transpose: 0, tracks: [] };
  spec.tracks.forEach(d => {
    const fx = Object.keys(d.fx || {}).map(FXI), t = newTrack(d.p, fx);
    Object.entries(d.fx || {}).forEach(([n, v]) => { if (v) { const a = [...v, ...FX[FXI(n)].d.slice(v.length)]; if (FLIPPED[n] !== undefined && FLIPPED[n] < v.length) a[FLIPPED[n]] = 7 - a[FLIPPED[n]]; t.fxP[FXI(n)] = a; } });
    if (d.notes) { t.clips[0] = { notes: d.notes.map(([s, n, len = 1]) => ({ s, n, len })) }; if (d.len) t.clips[0].len = d.len; t.active = 0; }
    if (d.vol !== undefined) t.vol = [0, 0, 1, 2, 2, 3][d.vol]; // demo levels are written on the old 0–5 scale (5 = 100 %)
    if (d.loop !== undefined) { t.loop = d.loop; t.lp = { v: 2, speed: 3, start: 0, frac: 6, pitch: 3, ...d.lp }; }
    st.tracks.push({ preset: t.preset, L: t.L, fxOn: t.fxOn, fxP: t.fxP, fxFocus: t.fxFocus, lp: t.lp, clips: t.clips, active: t.active,
      stopped: false, split: false, kit: {}, kitName: undefined, kitSel: 0, mute: false, solo: false, vol: t.vol, last: 48, loop: t.loop });
  });
  return st;
}
const D = 48, every = (step, from = 0, n = 48, len = 1, to = 16) => { const a = []; for (let s = from; s < to; s += step) a.push([s, n, len]); return a; };
const chord = (s, notes, len) => notes.map(n => [s, n, len]);
const DEMO_SPECS = {
  2: { name: 'HOUSE', bpm: 124, swing: 2, tracks: [
    { p: 0, notes: every(4) },
    { p: 4, notes: every(4, 2), vol: 4 },
    { p: 11, notes: [[2, 36], [6, 36], [10, 39], [14, 41], [15, 43]], fx: { FILTER: [5, 3, 2, 2] } },
    { p: 21, notes: [...chord(0, [60, 63, 67], 2), ...chord(6, [60, 63, 67], 2), ...chord(10, [58, 62, 65], 2)], fx: { REVERB: [3, 4, 3] }, vol: 4 },
    { p: 2, notes: [[4, D], [12, D]] },
    { p: 3, notes: every(2, 1), vol: 3 },
    { p: 18, notes: [[0, 72], [3, 75], [7, 79], [11, 77]], fx: { DELAY: [3, 4, 4, 4] }, vol: 3 },
    { p: 7, notes: [[7, D], [15, D]], vol: 2 } ] },
  3: { name: 'TECHNO', bpm: 130, tracks: [
    { p: 0, notes: every(4), fx: { DRIVE: [3, 2, 4, 4] } },
    { p: 3, notes: every(2, 2) },
    { p: 9, notes: [[0, 36], [2, 36], [3, 48], [6, 36], [8, 39], [10, 36], [11, 46], [14, 36]], fx: { DELAY: [2, 4, 4, 3], FILTER: [3, 5, 4, 3] } },
    { p: 23, notes: [[0, 48, 16]], fx: { REVERB: [4, 6, 3] }, vol: 3 },
    { p: 2, notes: [[4, D], [12, D]], fx: { REVERB: [2, 3, 3] } },
    { p: 6, notes: [[3, D], [7, D], [13, D]], vol: 3 },
    { p: 4, notes: every(4, 2), vol: 3 },
    { p: 5, notes: [[14, D], [15, D]], vol: 3 } ] },
  4: { name: 'DRUM & BASS', bpm: 172, tracks: [
    { p: 0, notes: [[0, D], [10, D]] },
    { p: 3, notes: every(2), vol: 3 },
    { p: 10, notes: [[0, 31, 6], [8, 34, 2], [10, 29, 6]], fx: { FILTER: [4, 3, 2, 3] } },
    { p: 17, notes: [[0, 60, 16], [0, 63, 16], [0, 67, 16]], fx: { REVERB: [4, 6, 2] }, vol: 3 },
    { p: 1, notes: [[4, D], [12, D]] },
    { p: 6, notes: [[7, D], [9, D], [15, D]], vol: 2 },
    { p: 19, notes: [[0, 79], [6, 75], [12, 72]], fx: { DELAY: [3, 4, 4, 5], REVERB: [3, 5, 3] }, vol: 3 },
    { p: 19, loop: 1, lp: { frac: 4 }, notes: [[0, D]], vol: 4 } ] },
  5: { name: 'HIP HOP', bpm: 88, swing: 4, tracks: [
    { p: 0, notes: [[0, D], [7, D], [10, D]] },
    { p: 3, notes: every(2), vol: 3 },
    { p: 8, notes: [[0, 36, 3], [7, 36, 2], [10, 43, 3], [14, 41, 2]] },
    { p: 21, notes: [...chord(0, [57, 60, 64], 6), ...chord(8, [53, 57, 60], 6)], fx: { CHORUS: [3, 2, 3], REVERB: [2, 4, 4] }, vol: 4 },
    { p: 1, notes: [[4, D], [12, D]] },
    { p: 6, notes: [[15, D]], vol: 3 },
    { p: 19, notes: [[3, 76], [11, 72]], fx: { DELAY: [3, 5, 3, 3] }, vol: 3 },
    { p: 5, notes: [[13, D], [14, D]], vol: 2 } ] },
  6: { name: 'ACID', bpm: 128, tracks: [
    { p: 0, notes: every(4) },
    { p: 4, notes: every(4, 2), vol: 4 },
    { p: 9, notes: [[0, 36], [1, 36], [3, 48], [4, 36], [6, 39], [7, 36], [9, 46], [10, 36], [12, 43], [13, 36], [15, 51]], fx: { DELAY: [3, 4, 5, 4], DRIVE: [4, 3, 4, 4] } },
    { p: 15, notes: [[0, 48, 2], [8, 46, 2]], fx: { REVERB: [3, 5, 3] }, vol: 3 },
    { p: 2, notes: [[4, D], [12, D]] },
    { p: 3, notes: every(2, 1), vol: 3 },
    { p: 9, notes: [[2, 60], [5, 63], [11, 58]], fx: { DELAY: [4, 5, 5, 3] }, vol: 2 },
    { p: 7, notes: [[3, D], [11, D]], vol: 2 } ] },
  7: { name: 'AMBIENT', bpm: 90, tracks: [
    { p: 0, notes: [[0, D]], vol: 3 },
    { p: 3, notes: every(4, 2), vol: 2, fx: { REVERB: [4, 5, 3] } },
    { p: 8, notes: [[0, 36, 8], [8, 31, 8]] },
    { p: 17, notes: [...chord(0, [60, 64, 67, 71], 16)], fx: { REVERB: [6, 7, 2], CHORUS: [4, 1, 4] }, vol: 4 },
    { p: 6, notes: [[6, D], [14, D]], vol: 2, fx: { REVERB: [5, 6, 3] } },
    { p: 19, notes: [[0, 76], [3, 79], [6, 83], [10, 72], [13, 74]], fx: { DELAY: [4, 5, 5, 3], REVERB: [5, 7, 2] }, vol: 3 },
    { p: 18, notes: [[4, 67], [12, 64]], fx: { DELAY: [3, 6, 4, 4] }, vol: 2 },
    { p: 23, notes: [[8, 48, 8]], fx: { REVERB: [6, 7, 3] }, vol: 2 } ] },
};
const DEMOS = { 1: { name: 'START', data: '' } }; // slot 2 = the project the app starts with (filled in below)
Object.entries(DEMO_SPECS).forEach(([slot, spec]) => { DEMOS[slot] = { name: spec.name, data: JSON.stringify(makeProject(spec)) }; });

DEMOS[1].data = JSON.stringify(projectState());
// slot 1 = EMPTY, the project the app starts with: no clips; one track per SND tab — 1 drum kit, 2 bass, 3 synth,
// 4 pad, 5 real instrument, 6 hit, 7 FX sound, 8 the first audio loop
function emptyProject() {
  const st = { v: PROJECT_VERSION, bpm: 120, swing: 0, clickSnd: 0, clickVel: 5, oct: 2, transpose: 0, tracks: [] };
  for (let i = 0; i < 8; i++) {
    const t = newTrack(i >= 1 && i <= 6 ? SND_TABS[i][0] : 0);
    if (i === 0) { t.kit = buildKit(KITS[0]); t.kitName = KITS[0].n; t.split = true; }
    if (i === 7) { t.loop = 0; t.lp = { v: 2, speed: 3, start: 0, frac: 6, pitch: 3 }; }
    st.tracks.push({ preset: t.preset, L: t.L, fxOn: t.fxOn, fxP: t.fxP, fxFocus: t.fxFocus, lp: t.lp, clips: t.clips, active: -1,
      stopped: false, split: t.split, kit: t.kit, kitName: t.kitName, kitSel: 0, mute: false, solo: false, vol: t.vol, last: 48, loop: t.loop });
  }
  return st;
}
DEMOS[0] = { name: 'EMPTY', data: JSON.stringify(emptyProject()) };
S.tracks = JSON.parse(DEMOS[0].data).tracks.map(d => Object.assign(newTrack(d.preset), d)); // start with it

let curTrack = 0;     // T1–T4
let activeMode = 3;   // 0 FX/EDIT, 1 INST/SND, 2 CLIP/SEQ, 3 KEY/FRET
let page2 = false;    // pressing the active section key again
const mainPage2 = i => i === 0 || i === 2; // FX opens on its effect settings, CLIPS on the step editor (the button again = the other page)
// which page is showing: one of the 5 sections (activeMode + page2), or a page laid over them
// (grid / app settings, projects, MIDI). The XY pad is part of FX page 2.
const onOverlay = () => !!(settings || appSettings || projPage || midiPage);
function closeOverlays(xyToo = false) { settings = false; appSettings = false; projPage = false; midiPage = false; if (xyToo) { xyPad = false; xyPick = null; } } // FX opens on its effect settings (EDIT); FX again = pick effects
let settings = false; // click settings page (hold CLICK)
let appSettings = false; // SETTINGS page (top-right corner button)
let projPage = false;    // projects page: 'load' (A) or 'save' (B)
let xyPad = false;       // XY pad on FX page 2; switches off when you go to another page
let midiPage = false;    // MIDI input page (MIDI button)

/* ---------- MIDI inputs ----------
   Each track picks its input on the MIDI page: NONE (bottom row), KBD = computer keyboard (row above),
   or a connected MIDI device (rows above that). The selected track plays from its own input only. */
let midiStatus = 'idle', midiInputs = [], midiOutputs = []; // inputs [{ id, name, slot }], outputs [{ id, name, port }]
let midiOutPage = false; // MIDI page 2: ARP & LATCH per track (tap MIDI again)
const midiHeld = new Map();
// MIDI input slots M1\u2013M4 on the MIDI page (rows 1\u20134, top to bottom). Settings > MIDI picks each slot's source
// (prefs.midiSlots[i] = input name). A device no slot names lands in its 'auto' slot when that slot is empty:
// a Trigger IO in M2, a sample pad in M3, anything else in M4.
const LP_RE = /launchpad|^lp(pro|mini|x)/i; // a Launchpad = the grid itself
const MIDI_SLOTS = [
  { id: 'm1', label: 'M1' },
  { id: 'm2', label: 'M2', re: /trigger/i },
  { id: 'm3', label: 'M3', re: /sample\s*pad/i },
  { id: 'm4', label: 'M4', re: /./ },
];
const midiSlotSrc = i => ((prefs.midiSlots || [])[i] || ''); // the source picked for slot i ('' = none picked)
// an input's role: 'lp' (the grid), 'midi' (plays through slots M1\u2013M4) or 'off'; a role picked in settings wins
const roleFor = name => (prefs.midiRoles || {})[name] || (LP_RE.test(name || '') ? 'lp' : 'midi');
function slotsFor(name) { // slot ids an input plays through
  const picked = MIDI_SLOTS.filter((sl, i) => midiSlotSrc(i) === name).map(sl => sl.id);
  if (picked.length) return picked;
  const i = MIDI_SLOTS.findIndex(sl => sl.re && sl.re.test(name || 'MIDI in'));
  return i >= 0 && !midiSlotSrc(i) ? [MIDI_SLOTS[i].id] : [];
}
let midiAccess = null;
function refreshMidiInputs(access) {
  midiInputs = [];
  access.inputs.forEach(inp => {
    if (inp.state === 'disconnected') return;
    // a Launchpad's DIN port is ignored; its DAW port is listened to as well: out of Programmer mode the
    // Mini MK3 / X send the side buttons there (a press arriving on both ports counts once)
    if (!(prefs.midiRoles || {})[inp.name] && LP_RE.test(inp.name || '') && /\bDIN\b|midi port/i.test(inp.name)) return;
    const role = roleFor(inp.name), slots = role === 'lp' ? ['lp'] : role === 'midi' ? slotsFor(inp.name || 'MIDI in') : [];
    if (!slots.length) { inp.onmidimessage = null; return; }
    midiInputs.push({ id: inp.id, name: inp.name || 'MIDI in', slot: slots[0], slots });
    inp.onmidimessage = e => { // the message's own time, on the audio clock (for recording)
      recAt = AC && e.timeStamp ? AC.currentTime - Math.max(0, Math.min(.2, (performance.now() - e.timeStamp) / 1000)) : null;
      try { onMidi(slots, e.data, inp.name); } finally { recAt = null; }
    };
  });
  const lp = midiInputs.find(m => m.slot === 'lp');
  lpDetected = lp ? lp.name : '';
  autoLayout();
  midiOutputs = [];
  access.outputs.forEach(o => { if (o.state !== 'disconnected') midiOutputs.push({ id: o.id, name: o.name || 'MIDI out', port: o }); });
  lpConnect(access);
  if (midiPage) render();
  ioRefresh();
}
function startMidi() {
  if (midiStatus === 'ok' || midiStatus === 'asking') return;
  if (!navigator.requestMIDIAccess) { midiStatus = 'unavailable'; return; }
  midiStatus = 'asking';
  // ask for SysEx too (it lets the app switch a Launchpad to Programmer mode); without it, plain MIDI
  const ok = access => {
    midiStatus = 'ok'; midiAccess = access;
    refreshMidiInputs(access);
    access.onstatechange = () => refreshMidiInputs(access);
  };
  // plain MIDI first, so MIDI is on straight away; SysEx (Programmer mode) is asked for only once a Launchpad shows up
  navigator.requestMIDIAccess({ sysex: false }).then(access => {
    ok(access);
    const wantSysex = () => midiInputs.some(m => m.slot === 'lp') && !access.sysexEnabled;
    if (wantSysex()) navigator.requestMIDIAccess({ sysex: true }).then(sx => { midiAccess = sx; refreshMidiInputs(sx); sx.onstatechange = () => refreshMidiInputs(sx); lpOut = null; lpConnect(sx); }).catch(() => {});
  }).catch(() => { midiStatus = 'unavailable'; if (midiPage) render(); ioRefresh(); });
}
// MIDI clock in (when CLOCK IN is on): follow the tempo from 24 ticks per beat, and Start / Stop
let clockTicks = [];
function onClock(b) {
  if (b === 0xfa || b === 0xfb) { if (!playing) startPlay(); return; }
  if (b === 0xfc) { if (playing) stopPlay(); return; }
  if (b !== 0xf8) return;
  const now = performance.now();
  clockTicks.push(now);
  if (clockTicks.length > 25) clockTicks.shift();
  if (clockTicks.length === 25) {
    const bpm = Math.round(60000 / (clockTicks[24] - clockTicks[0]));
    if (bpm >= 40 && bpm <= 240 && bpm !== S.bpm) { S.bpm = bpm; refreshTimedFx(); syncFnKeys(); renderScreen(); }
  }
}
const lpRecent = new Map(); // message → time, to count a press that arrives on two Launchpad ports once
const lpHeldHw = new Set(); // Launchpad pads / buttons held right now ('n<note>' / 'c<cc>')
function onMidi(ids, data, port = '') { // ids: the slots this input plays through (['lp'] = the Launchpad grid)
  if (!Array.isArray(ids)) ids = [ids];
  const id = ids[0];
  if (data[0] >= 0xf8) { if (prefs.clockIn) onClock(data[0]); return; }
  const cmd = data[0] & 0xf0, n = data[1], vel = data[2];
  if (id === 'lp') { // the Launchpad is the grid: its buttons press the buttons on screen
    if (cmd === 0xa0 || cmd === 0xd0) return; // pressure (aftertouch) while a pad is held: not a press
    const key = `${data[0]} ${n} ${vel > 0}`, now = performance.now();
    if (now - (lpRecent.get(key) || -1e9) < 25) return; // same message from the other port
    lpRecent.set(key, now);
    // a pad / button already held sends its press again (some Launchpads repeat note-on as the pressure changes):
    // ignore it, so a held note sounds once and repeats only with REPEAT / ARP
    const isDown = (cmd === 0x90 || cmd === 0xb0) && vel > 0, hk = `${cmd === 0xb0 ? 'c' : 'n'}${n}`;
    if (isDown && lpHeldHw.has(hk)) return;
    if (isDown) lpHeldHw.add(hk); else lpHeldHw.delete(hk);
    if (vel > 0) lpDiag.last = `${cmd === 0xb0 ? 'CC' : 'note'} ${n}`;
    const before = `${MODES[activeMode]}${page2 ? ' p2' : ''}`;
    pressVel = cmd === 0x90 && vel > 0 ? vel / 127 : 1; // velocity-sensitive pads (Launchpad Pro)
    if (cmd === 0x90 || cmd === 0x80 || cmd === 0xb0) lpPress(n, cmd !== 0x80 && vel > 0);
    pressVel = 1;
    // press log for the diagnostics: raw message, what it hit on screen, and the page before \u2192 after
    const el = lpByHw.get(n) || (n <= 8 && lpByHw.get(100 + n)) || (n >= 101 && lpByHw.get(n - 100));
    const what = el ? (labelOf(el) || '').replace(/\n/g, ' ').trim() || `pad ${el.dataset.r}/${el.dataset.c}` : 'nothing';
    lpDiag.log.unshift(`${/DAW|MIDIIN/i.test(port) ? 'DAW ' : ''}${[...data].map(x => x.toString(16).padStart(2, '0')).join(' ')} \u00b7 ${what} \u00b7 ${cmd !== 0x80 && vel > 0 ? 'down' : 'up'} \u00b7 ${before} \u2192 ${MODES[activeMode]}${page2 ? ' p2' : ''}`);
    lpDiag.log.length = Math.min(lpDiag.log.length, 8);
    ioLpDiag();
    return;
  }
  if (midiLearnIn(port, data)) return; // MIDI learn: listening, or a learned control
  if (cmd === 0x90 && vel > 0) { pressVel = vel / 127; ids.forEach(i => midiNoteOn(i, n)); pressVel = 1; }
  else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) ids.forEach(i => midiNoteOff(i, n));
}
function midiNoteOn(id, n) {
  const targets = inputTargets(id);
  if (!targets.length) return;
  audio();
  midiNoteOff(id, n);
  const pn = n + keysTranspose(); // played note (transposed on the KEYS page); held by the key number
  targets.forEach(ti => { S.tracks[ti].last = pn; });
  const lit = targets.includes(curTrack) ? padsForNote(pn) : [];
  lit.forEach(p => p.classList.add('down'));
  midiHeld.set(`${id}:${n}`, { vs: targets.map(ti => liveVoice(ti, pn, AC.currentTime)), recs: targets.map(ti => recordOn(ti, pn)), lit });
}
function midiNoteOff(id, n) {
  const k = midiHeld.get(`${id}:${n}`);
  if (!k) return;
  midiHeld.delete(`${id}:${n}`);
  k.vs.forEach(v => v.stop(AC.currentTime));
  k.recs.forEach(recordOff);
  k.lit.forEach(p => p.classList.remove('down'));
}
// Tracks that play from input src now: input matches, live input not muted, and either AUTO-ARM is
// off (always listening) or it's on and the track is the selected one
function inputTargets(src) {
  return S.tracks.map((t, i) => i).filter(i => {
    const t = S.tracks[i];
    return t.input === src && !t.inMute && (!t.autoArm || i === curTrack);
  });
}
const inputName = v => v === 'kbd' ? 'KBD' : v === 'none' ? 'NONE' : (MIDI_SLOTS.find(sl => sl.id === v) || { label: 'MIDI' }).label;
// Rows bottom→top: MUTE (live input muted) · AUTO-ARM · KBD · CLIPS (white = clips play) · MIDI devices
// Rows bottom\u2192top: MUTE \u00b7 KBD \u00b7 CLIPS \u00b7 M4 \u00b7 M3 \u00b7 M2 \u00b7 M1 (top row empty).
// An input pad cycles AUTO (plays while the track is selected) \u2192 FIXED (always plays) \u2192 off.
function midiValueAt(r) {
  if (r === 7) return 'mute';
  if (r === 6) return 'kbd';
  if (r === 5) return 'clips';
  return r >= 1 && MIDI_SLOTS[r - 1] ? MIDI_SLOTS[r - 1].id : null; // device slots: M1\u2013M4
}
// MIDI page 2 = ARP: a column per track; from the bottom pad up: LATCH, ARP OFF, 1/1, 1/2, 1/4, 1/8, 1/16, 1/32
// (MIDI outputs are picked in Audio & MIDI settings; MIDI clock in / out in grid settings)
const arpRow = r => r === 7 ? 'latch' : 6 - r; // 0 = ARP OFF, 1 = 1/1 \u2026 6 = 1/32
function midiOutDesc(r, c) {
  const t = S.tracks[c], v = arpRow(r);
  if (trackOff(c)) return { tone: 'off' };
  if (v === 'latch') return { label: 'LATCH', tone: t.latch ? 'sel' : (c === curTrack ? 'white' : 'empty') };
  if (v === 0) return { label: 'ARP\nOFF', tone: !t.arp ? 'alldim' : (c === curTrack ? 'white' : 'empty') };
  return { label: ARP_LABELS[v], tone: t.arp === v ? 'sel' : (c === curTrack ? 'white' : 'empty') };
}
function midiOutDown(r, c) {
  const t = S.tracks[c], name = labelOf(trackButtons[c]), v = arpRow(r);
  if (trackOff(c)) return;
  if (v === 'latch') { setLatch(t, !t.latch); return say(`Track ${name} \u00b7 LATCH ${t.latch ? 'on (notes keep playing after you let go)' : 'off'}`); }
  setArp(t, v);
  say(v ? `Track ${name} \u00b7 ARP ${ARP_LABELS[v]} \u00b7 hold notes to arpeggiate them (up)` : `Track ${name} \u00b7 ARP off`);
}
function midiDesc(r, c) {
  if (midiOutPage) return midiOutDesc(r, c);
  const v = midiValueAt(r), t = S.tracks[c];
  if (v === null) return { tone: 'off' };
  if (v === 'mute') return { label: 'MUTE', tone: t.inMute ? 'muteon' : 'muteoff' };
  if (v === 'clips') return { label: 'CLIPS', tone: t.clipMute ? 'empty' : 'sel' };
  if (v === 'arm') return { label: `AUTO-ARM\n${t.autoArm ? 'ON' : 'OFF'}`, tone: t.autoArm ? 'armoff' : 'armon' }; // ON = light red, OFF = bright red (always listening)
  const plugged = midiInputs.some(m => (m.slots || [m.slot]).includes(v)); // \u25cf = a device in this slot is connected
  const si = MIDI_SLOTS.findIndex(sl => sl.id === v), src = si >= 0 ? midiSlotSrc(si) : ''; // M#'s picked source: its 2nd line
  const name = v === 'kbd' ? 'KBD' : inputName(v) + (plugged ? ' \u25cf' : '');
  const sub = src ? `\n${src.length > 10 ? src.slice(0, 9) + '\u2026' : src}` : '';
  if (t.input !== v) return { label: name + sub, tone: c === curTrack ? 'white' : 'empty' };
  return t.autoArm ? { label: `AUTO ${name}${sub}`, tone: 'sel' } : { label: `FIXED ${name}${sub}`, tone: 'armon' };
}
function midiDown(r, c) {
  if (midiOutPage) return midiOutDown(r, c);
  const v = midiValueAt(r), t = S.tracks[c], name = labelOf(trackButtons[c]);
  if (v === 'mute') { t.inMute = !t.inMute; say(`Track ${name} live input ${t.inMute ? 'muted' : 'unmuted'} (${inputName(t.input)} kept)`); return; }
  if (v === 'clips') { t.clipMute = !t.clipMute; say(`Track ${name} clips ${t.clipMute ? 'muted · live input still plays' : 'unmuted'}`); return; }
  // input pad: off \u2192 AUTO \u2192 FIXED \u2192 off
  if (t.input !== v) { t.input = v; t.autoArm = true; }
  else if (t.autoArm) t.autoArm = false;
  else { t.input = 'none'; t.autoArm = true; }
  say(t.input === 'none' ? `Track ${name} \u00b7 no live input` : `Track ${name} input \u00b7 ${inputName(v)} \u00b7 ${t.autoArm ? 'AUTO (plays when selected)' : 'FIXED (always plays)'}`);
}
let xyPick = null;      // while X or Y is held: { axis, used } — tap a slider column to assign it
// App settings, remembered in this browser
const PREFS = [
  { key: 'flash', label: 'FLASH\n1–8', name: 'Activity flashes on 1–8' },
  { key: 'keyFlash', label: 'FLASH\nKEYS', name: 'Note flashes on the keys page' },
  { key: 'otherNotes', label: 'OTHER\nNOTES', name: "Other tracks' notes on the keys (KEYS page and step editor)" },
  { key: 'recWait', label: 'REC\nWAITS', name: 'REC while stopped waits for your first note' },
  { key: 'clockOut', label: 'CLOCK\nOUT', name: 'MIDI clock out' },
  { key: 'clockIn', label: 'CLOCK\nIN', name: 'MIDI clock in (follow an external tempo)' },
  { key: 'stopRow', label: 'STOP\nROW', name: 'CLIPS page: a STOP pad per track under the clip slots' },
  { key: 'trackPages', label: 'TRACK\nPAGES', name: 'Tapping a track opens KEYS, then climbs the right column: CLIPS, SND, FX; holding it switches the page to its other subpage' },
  // row 2: XY pad smoothing as a 4-step slider (0 = off)
  { key: 'smoothLvl', value: 0, label: 'SMOOTH\nOFF', name: 'XY smoothing off' },
  { key: 'smoothLvl', value: 1, label: 'LOW', name: 'XY smoothing low' },
  { key: 'smoothLvl', value: 2, label: 'MID', name: 'XY smoothing medium' },
  { key: 'smoothLvl', value: 3, label: 'HIGH', name: 'XY smoothing high' },
];
const PREFS_KEY = 'lpgrid-prefs';
// row 3: new-project template (sounds, kits, loops, FX, mix, ARP, tempo of the current project; clips left out)
PREFS[16] = { action: 'tplSave', label: 'SAVE AS\nTEMPLATE', name: 'Save the current setup as the new-project template' };
PREFS[17] = { action: 'tplReset', label: 'DEFAULT\nTEMPLATE', name: 'New projects use the built-in setup again' };
PREFS[19] = { key: 'splitViews', label: 'SPLIT\nVIEWS', name: 'Launchpad and screen show their own pages' };
PREFS[18] = { key: 'keepSnd', label: 'KEEP SND\nSETTINGS', name: 'Keep the SND sliders (attack, decay, filters, gain, volume, glide) when picking another sound' };
// note detection (keytones): OFF or one of its algorithms; detected notes show on the KEYS page
[['off', 'DETECT\nOFF', 'Note detection off'], ['yin', 'M4\nYIN', 'M4 YIN \u00b7 single notes (tuner method)'], ['mpm', 'M5\nMPM', 'M5 MPM \u00b7 fast single-note lines'],
 ['hpcp', 'P1\nHPCP', 'P1 HPCP \u00b7 chords, octave-blind'], ['nnls', 'P2\nNNLS', 'P2 NNLS \u00b7 chords'], ['cqtnmf', 'P3\nCQT', 'P3 CQT+NMF \u00b7 chords, quick changes'],
 ['multif0', 'P4\nMULTI-F0', 'P4 Multi-F0 \u00b7 chords'], ['ensemble', 'P5\nENSEMBLE', 'P5 Ensemble \u00b7 chords, fewest wrong notes']]
  .forEach(([id, label, name], i) => { PREFS[40 + i] = { key: 'ktAlgo', value: id, label, name: `Detection \u00b7 ${name}` }; });
PREFS[55] = { key: 'rename', label: 'RENAME\nBTNS', name: 'Rename edge buttons by double-tap' }; // bottom-right pad
const prefs = { ktAlgo: 'off', flash: true, keyFlash: true, otherNotes: true, recWait: true, smoothLvl: 2, rename: false, clockOut: false, clockIn: false, trackPages: true }; // TRACK PAGES on: tapping a track again climbs KEYS → CLIPS → SND → FX
try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch (e) {}
/* ---------- saved-data upgrades ----------
   Settings saved by an older version are brought up to date once, in order (prefs.dataVer = steps done).
   Add a step at the end when a stored format changes; never edit or reorder old steps. Projects have their
   own list (PROJECT_UPGRADES, by project format p.v). */
const PREFS_UPGRADES = [
  ['v1.67: Custom themes made from Mono had the highlighted column at #8d8d8d', P => {
    const t = P.customTheme && P.customTheme.tokens;
    if (t && /^#8d8d8d$/i.test((t.column || [])[0] || '')) t.column = ['#535353', 1]; }],
  ['v2.57: DUP blinks yellow (it was the green success colour)', P => {
    [P.customTheme?.tokens, P.customTheme?.base].forEach(t => { if (t && Array.isArray(t.copied) && /^#2fbf4f/i.test(t.copied[0] || '')) t.copied = ['#ffe14a', 13]; }); }],
  ['v3.01: songs are projects', P => {
    if (P.lastSong !== undefined) { if (P.lastProject === undefined) P.lastProject = P.lastSong; delete P.lastSong; }
    [P.customTheme?.tokens, P.customTheme?.base].forEach(t => { if (t && t.actSongs) { t.actProjects ||= t.actSongs; delete t.actSongs; } }); }],
  ['v3.31: inputs picked as TRIG IO / 8PAD / EXT KEYS become the sources of M2 / M3 / M4', P => {
    const R = P.midiRoles || {}, at = { trig: 1, pad8: 2, keys: 3 }, sl = P.midiSlots || ['', '', '', ''];
    Object.keys(R).forEach(n => { if (at[R[n]] !== undefined) { if (!sl[at[R[n]]]) sl[at[R[n]]] = n; R[n] = 'midi'; } });
    P.midiSlots = sl; }],
  ['v3.32: SOLO is yellow (dim off, bright on); it was blue', P => {
    const was = { solo: ['#b9d4f5', 47], soloOn: ['#1f6fe5', 45] }, now = { solo: ['#595900', 14], soloOn: ['#ffe600', 13] };
    [P.customTheme?.tokens, P.customTheme?.base].forEach(t => { if (t) Object.keys(was).forEach(k => {
      const v = t[k]; if (Array.isArray(v) && (String(v[0]).toLowerCase() === was[k][0] || v[1] === was[k][1])) t[k] = [...now[k]]; }); }); }],
];
{
  const done = prefs.dataVer ?? (prefs.dupFix ? 2 : prefs.colFix ? 1 : 0); // (older versions kept one flag per fix)
  if (done < PREFS_UPGRADES.length) {
    PREFS_UPGRADES.slice(done).forEach(([, up]) => { try { up(prefs); } catch (e) { console.warn('settings upgrade failed', e); } });
    prefs.dataVer = PREFS_UPGRADES.length; delete prefs.colFix; delete prefs.dupFix;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }
}
if (prefs.smoothAmt !== undefined) { // older on/off + amount settings
  prefs.smoothLvl = prefs.smooth === false ? 0 : prefs.smoothAmt + 1;
  delete prefs.smooth; delete prefs.smoothAmt;
}
const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {} };
let message = '', messageTimer = null;

