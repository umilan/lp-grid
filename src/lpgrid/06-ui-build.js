/* ============================== UI BUILD ============================== */
const grid = document.getElementById('grid');
const pads = [];         // pads[r][c], r 0–7 top→bottom
const held = new Map();  // pad id → held note info
const modeButtons = [], trackButtons = [];
const fnKeys = {};
const MODES = ['FX', 'SND', 'CLIPS', 'KEYS', 'MIX'];
const MODE_NAMES = MODES;
// Order: top row right→left (TAP TEMPO … REC), then right column bottom→top (X, X, REDO, UNDO); X = placeholders
// Top row cols 5–8 read right→left from index 0; right column rows 1–4 read bottom→top from index 4.
// Result: top row … → UNDO REDO REC PLAY/STOP; right column TAP TEMPO, CLICK, MIDI, X
const TOP = ['PLAY/STOP', 'REC', 'REDO', 'UNDO', 'X', 'MIDI', 'CLICK', 'TAP TEMPO'];

function pressable(b, onDown, onUp) {
  b.addEventListener('pointerdown', e => { try { b.setPointerCapture?.(e.pointerId); } catch (_) {} onDown(); lpPaintEl(b); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, () => { onUp(); lpPaintEl(b); }));
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); onDown(); } });
  b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') onUp(); });
  b.addEventListener('blur', onUp);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
/* ---------- rename by double-click / double-tap ---------- */
// v3 key: a one-time reset of all custom names after buttons moved (older keys are removed)
const LABEL_KEY = 'lpgrid-labels';
let customLabels = {};
try { customLabels = JSON.parse(localStorage.getItem(LABEL_KEY) || '{}') || {}; } catch (e) { customLabels = {}; }
// Layout v2 swapped the top row and the side column: move saved names to the new button ids
if (!customLabels._v2) {
  const moved = { _v2: 1 };
  Object.entries(customLabels).forEach(([id, v]) => {
    const m = id.match(/^btn-(\d)-(\d)$/);
    if (!m) return;
    const r = +m[1], c = +m[2];
    if (r === 0) moved[`btn-${c + 1}-8`] = v;
    else if (c === 8) moved[`btn-0-${r - 1}`] = v;
  });
  customLabels = moved;
  try { localStorage.setItem(LABEL_KEY, JSON.stringify(customLabels)); } catch (e) {}
}
// Layout v4 moved T1–T4 from the top row to the new bottom row
if (!customLabels._v4) {
  [0, 1, 2, 3].forEach(c => {
    if (customLabels[`btn-0-${c}`] !== undefined) { customLabels[`btn-9-${c}`] = customLabels[`btn-0-${c}`]; delete customLabels[`btn-0-${c}`]; }
  });
  customLabels._v4 = 1;
  try { localStorage.setItem(LABEL_KEY, JSON.stringify(customLabels)); } catch (e) {}
}
// Layout v5 swapped the section keys (top row) with the bottom four function keys (right column)
if (!customLabels._v5) {
  [4, 5, 6, 7].forEach(c => {
    const a = `btn-0-${c}`, b2 = `btn-${c + 1}-8`, va = customLabels[a], vb = customLabels[b2];
    delete customLabels[a]; delete customLabels[b2];
    if (va !== undefined) customLabels[b2] = va;
    if (vb !== undefined) customLabels[a] = vb;
  });
  customLabels._v5 = 1;
  try { localStorage.setItem(LABEL_KEY, JSON.stringify(customLabels)); } catch (e) {}
}
// Layout v3 reversed the side column: flip saved names to match
if (!customLabels._v3) {
  const moved = { _v3: 1 };
  Object.entries(customLabels).forEach(([id, v]) => {
    const m = id.match(/^btn-(\d)-8$/);
    moved[m ? `btn-${9 - +m[1]}-8` : id] = v;
  });
  customLabels = moved;
  try { localStorage.setItem(LABEL_KEY, JSON.stringify(customLabels)); } catch (e) {}
}
let hwPress = false; // true while a Launchpad press is being passed to a button
function secondTap(b) {
  if (!prefs.rename || hwPress) return false; // renaming is off unless switched on in SETTINGS; never from the Launchpad
  const now = performance.now(), dbl = b._lastPress !== undefined && now - b._lastPress < 400;
  b._lastPress = dbl ? undefined : now;
  return dbl;
}
const labelOf = b => (b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild.nodeValue : b.textContent);
function setLabel(b, text) {
  if (b.firstChild && b.firstChild.nodeType === 3) b.firstChild.nodeValue = text; else b.textContent = text;
  if (b.getAttribute('role') === 'radio') b.setAttribute('aria-label', text.replace(/\n/g, ' '));
}
function openRename(b) {
  document.querySelector('.rename')?.remove();
  const rect = b.getBoundingClientRect();
  const inp = document.createElement('input');
  inp.className = 'rename';
  inp.id = 'rename-input';
  inp.setAttribute('aria-label', 'Button name');
  inp.maxLength = 20;
  inp.value = labelOf(b).replace(/\n/g, ' ');
  Object.assign(inp.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  let done = false;
  const finish = save => {
    if (done) return; done = true;
    if (save) {
      const v = inp.value.trim();
      if (v) customLabels[b.id] = v; else delete customLabels[b.id];
      setLabel(b, v || b.dataset.default);
      try { localStorage.setItem(LABEL_KEY, JSON.stringify(customLabels)); } catch (e) {}
      renderScreen();
    }
    inp.remove();
    b.focus({ preventScroll: true });
  };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
  document.body.appendChild(inp);
  inp.focus(); inp.select();
}
const renameLater = b => setTimeout(() => openRename(b), 0);

function momentaryKey(b, action) {
  let isDown = false, rename = false;
  pressable(b, () => {
    isDown = true; b.classList.add('down');
    rename = secondTap(b);
    if (!rename) { audio(); action(); }
  }, () => {
    if (!isDown) return;
    isDown = false; b.classList.remove('down');
    if (rename) { rename = false; renameLater(b); }
  });
}
// Key with tap and hold actions (double-tap renames)
/* ---------- CLEAR / DUP: hold them and tap a pad ---------- */
const mods = { clear: false, dup: false };
let clipboard = null; // { clip, from: [track, slot] } after DUP + tap on a clip
// the slot a copy was placed in shows the success colour for a moment
// DUP in the step editor: tap a step to copy its notes (and automation), then tap or swipe over steps to paste
// the steps one step-editor pad stands for: [s0, s1)
function padSteps(L, r, c) { const k = (r - 2) * 8 + c, s0 = k * L.z; return { k, s0, s1: Math.min(L.len, s0 + L.z) }; }
function stepDup(tr, s, info, z = 1) {
  const cl0 = tr.clips[tr.active];
  if (s >= clipLen(cl0)) return say('Past the clip end');
  if (!clipboard) {
    fnKeys.DUP._markUsed?.(false);
    const inR = x => x.s >= s && x.s < s + z;
    const notes = cl0 ? cl0.notes.filter(inR) : [], auto = cl0 ? (cl0.auto || []).filter(inR) : [];
    if (!notes.length && !auto.length) return say('Nothing to copy in that step');
    clipboard = { kind: 'step', z, notes: notes.map(n => ({ ...n, s: n.s - s })), auto: auto.map(a => ({ ...a, s: a.s - s })), from: [curTrack, tr.active, s] };
    return say(`Step ${s + 1} copied · tap or swipe over steps to paste it`);
  }
  const [ft, fa, fs] = clipboard.from;
  if (ft === curTrack && fa === tr.active && fs === s) { if (!pasting) { clipboard = null; say('Copy cancelled'); } return; }
  if (!pasting) commit();
  ensureClip(tr);
  const cl = tr.clips[tr.active];
  const w = Math.max(z, clipboard.z || 1), len = clipLen(cl), out = x => !(x.s >= s && x.s < s + w);
  cl.notes = cl.notes.filter(out).concat(clipboard.notes.map(n => ({ ...n, s: s + n.s })).filter(n => n.s < len));
  cl.auto = (cl.auto || []).filter(out).concat(clipboard.auto.map(a => ({ ...a, s: s + a.s })).filter(a => a.s < len));
  pasting = true; fnKeys.DUP._markUsed?.(false);
  flashPasted(pads[info.r][info.c]);
}
// STEP EDITOR: DUP held 3 s (without tapping a pad) when one half of the clip is empty and the other has notes / automation copies the filled
// half into the empty one (one UNDO). Otherwise DUP works as usual (copy a step, paste it).
const DUP_HALF_MS = 3000;
function dupHalf(check) { // check = true: only say whether it would copy
  const tr = S.tracks[curTrack], cl = tr.clips[tr.active];
  if (activeMode !== 2 || !page2 || (tr.loop >= 0 && loopSlots[tr.loop]) || !cl) return false;
  const len = clipLen(cl), h = len / 2;
  if (len < 2 || len % 2) return false;
  const inA = x => x.s < h, inB = x => x.s >= h && x.s < len, all = [...cl.notes, ...(cl.auto || [])];
  const a = all.some(inA), b = all.some(inB);
  if (a === b) return false; // both empty or both filled
  if (check) return true;
  const from = a ? inA : inB, d = a ? h : -h;
  commit();
  cl.notes = cl.notes.concat(cl.notes.filter(from).map(n => ({ ...n, s: n.s + d })));
  cl.auto = (cl.auto || []).concat((cl.auto || []).filter(from).map(x => ({ ...x, s: x.s + d })));
  say(`Steps ${a ? 1 : h + 1}\u2013${a ? h : len} copied to steps ${a ? h + 1 : 1}\u2013${a ? len : h}`);
  return true;
}
// a paste gesture (tap or swipe) is under way; when it ends the copy is used up and a latched DUP turns off
let pasting = false;
function pasteGestureEnd() {
  if (!pasting) return;
  pasting = false; clipboard = null;
  if (mods.dup && fnKeys.DUP._unlatch) fnKeys.DUP._unlatch(); else render();
}
function flashPasted(el) {
  if (!el) return;
  el.classList.add('pasted'); clearTimeout(el._pasteT);
  el._pasteT = setTimeout(() => el.classList.remove('pasted'), 600);
}
// a latched CLEAR turns off after one use: padUp runs this once the cleared pad is released
let pendingUnlatch = null;
function modifierKey(b, key, label) {
  b.textContent = `${b.textContent}\n${label}`; // keep the row letter above the name
  fnKeys[label] = b;
  // CLEAR and DUP latch: a quick tap switches it on (blinking) and another tap switches it off;
  // holding it keeps it on only while held. A latched CLEAR turns off after one clear;
  // a latched DUP waits for a copy, then for the place to paste, then turns off.
  const latch = key === 'clear' || key === 'dup';
  if (key === 'clear') b.classList.add('warn'); // CLEAR on = warning colour (red)
  if (key === 'dup') b.classList.add('dupkey'); // DUP on = blinks in the DUP colour (yellow)
  let isDown = false, used = false, rename = false, latched = false, wasLatched = false, t0 = 0;
  const unlatch = () => { latched = false; mods[key] = false; b.setAttribute('aria-pressed', 'false'); render(); };
  b._unlatch = unlatch;
  if (latch) b.setAttribute('aria-pressed', 'false');
  pressable(b, () => {
    isDown = true; b.classList.add('down');
    rename = secondTap(b);
    if (rename) return;
    t0 = performance.now(); wasLatched = latched;
    mods[key] = true; used = false;
    b._markUsed = (done = true) => { used = true; if (b._halfCount) { b._halfCount = false; clearTimeout(b._halfT); b.classList.toggle('down', isDown); } if (latch && latched && !isDown && done) pendingUnlatch = unlatch; }; // done = false: copied, still waiting to paste
    clearTimeout(b._halfT); // DUP held 3 s alone in the step editor: one half empty = fill it from the other
    b._halfCount = key === 'dup' && !wasLatched && !clipboard && dupHalf(true); // it flashes while counting (blinkKeys)
    if (b._halfCount) b._halfT = setTimeout(() => { b._halfCount = false; b.classList.toggle('down', isDown); if (isDown && !used && !clipboard && dupHalf()) { used = true; mods.dup = false; render(); } }, DUP_HALF_MS);
    renderScreen();
  }, () => {
    if (!isDown) return;
    isDown = false; b.classList.remove('down'); clearTimeout(b._halfT); b._halfCount = false;
    if (rename) { rename = false; renameLater(b); return; }
    if (latch) {
      const quickTap = performance.now() - t0 < 300 && !used;
      latched = quickTap ? !wasLatched : false;
      b.setAttribute('aria-pressed', String(latched));
      if (quickTap) say(latched ? `${label} on · tap ${label} again to turn it off` : `${label} off`);
    }
    mods[key] = latch && latched;
    // DUP pressed and released without copying anything cancels a waiting paste
    if (key === 'dup' && !used && clipboard) { clipboard = null; say('Copy cancelled'); }
    render();
  });
}
const activeAuto = ti => { const t = S.tracks[ti], cl = t.clips[t.active]; return cl ? (cl.auto || []) : []; };
function clearAuto(ti, pred, what) {
  const t = S.tracks[ti], cl = t.clips[t.active];
  if (!cl || !(cl.auto || []).some(pred)) return say(`No ${what} automation in track ${labelOf(trackButtons[ti])}'s clip`);
  commit();
  cl.auto = cl.auto.filter(a => !pred(a));
  say(`${what} automation cleared`);
}
function holdKey(b, onTap, onHold) {
  let isDown = false, holdT = null, heldDown = false, rename = false;
  pressable(b, () => {
    isDown = true; heldDown = false;
    b.classList.add('down');
    audio();
    rename = secondTap(b);
    if (rename) return;
    holdT = setTimeout(() => { heldDown = true; onHold(); }, 600);
  }, () => {
    if (!isDown) return;
    isDown = false;
    b.classList.remove('down');
    clearTimeout(holdT);
    if (rename) { rename = false; renameLater(b); return; }
    if (heldDown) return;
    onTap();
  });
}
// PLAY/STOP: acts on press (key down): play or stop; keep holding = record on/off as well
function playKey(b) {
  let isDown = false, holdT = null, rename = false;
  pressable(b, () => {
    isDown = true; b.classList.add('down'); audio();
    rename = secondTap(b);
    if (rename) return;
    if (playing) { stopPlay(); if (S.rec) setRec(false); } else startPlay();
    holdT = setTimeout(() => setRec(!S.rec), 600);
  }, () => {
    if (!isDown) return;
    isDown = false; b.classList.remove('down'); clearTimeout(holdT);
    if (rename) { rename = false; renameLater(b); }
  });
}
function toggleKey(b, action) {
  b.setAttribute('aria-pressed', 'false');
  onPress(b, () => { if (secondTap(b)) return renameLater(b); audio(); action(); });
}
// page / toggle keys act on press (key down), not on release; Enter / Space from the keyboard too
function onPress(b, fn) {
  b.addEventListener('pointerdown', e => { if (e.button > 0) return; fn(); });
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); fn(); } });
}

/* ---------- tap tempo ---------- */
let blinkOn = true, tapAnchor = 0, freeT = null; // blinks at 120 BPM from the start
function flashTap() {
  const b = fnKeys.TAP; b.classList.add('beat');
  setTimeout(() => b.classList.remove('beat'), Math.min(110, 15000 / S.bpm));
}
// Each beat at the tap-tempo rate: blink TAP TEMPO (if on) and flash the record state red
function beat() {
  if (blinkOn) flashTap();
  // waiting clips flash on every beat (first half of the beat)
  const rootEl = document.documentElement;
  rootEl.classList.add('beatflash');
  setTimeout(() => rootEl.classList.remove('beatflash'), 30000 / S.bpm);
  if (S.rec) {
    const root = document.documentElement;
    root.classList.add('recflash');
    setTimeout(() => root.classList.remove('recflash'), 30000 / S.bpm);
  }
}
function freeBlink() {
  clearTimeout(freeT);
  if (playing || !(blinkOn || S.rec)) return;
  const iv = 60000 / S.bpm, now = performance.now();
  let next = tapAnchor + Math.ceil((now - tapAnchor) / iv) * iv;
  if (next - now < 5) next += iv;
  freeT = setTimeout(() => { beat(); freeBlink(); }, next - now);
}
// Live tap sync: measure how far the tap is from the nearest beat and glide the playback onto it
// over the next beat (spread across 4 sixteenths), so it follows the tapping without jumps
let nudge = 0, nudgeSteps = 0;
function syncBeatTo(tapPerf) {
  if (!playing || !AC) return;
  const sd = stepDur();
  const tapA = AC.currentTime - (performance.now() - tapPerf) / 1000;
  const pos = step - (nextT + nudge - tapA) / sd; // where the tap fell, in 16ths
  const beat = Math.round(pos / 4) * 4;            // nearest quarter note
  nudge += (pos - beat) * sd;                      // seconds the grid must move (+ = later)
  nudgeSteps = 4;
}
function takeNudge() {
  if (nudgeSteps <= 0) return 0;
  const share = nudge / nudgeSteps;
  nudge -= share; nudgeSteps--;
  return share;
}
function tapTempoKey(b) {
  const HOLD_MS = 700, RESET_MS = 2000;
  let taps = [], holdTimer = null, isDown = false;
  const press = () => {
    isDown = true;
    audio();
    const t = performance.now();
    b.classList.add('down');
    clearTimeout(holdTimer);
    // hold = round the tempo to the nearest 5 BPM; keep holding (2 s) = beat blink off
    holdTimer = setTimeout(() => {
      taps = [];
      const r5 = Math.max(40, Math.min(240, Math.round(S.bpm / 5) * 5));
      if (r5 !== S.bpm) { S.bpm = r5; refreshTimedFx(); freeBlink(); syncFnKeys(); renderScreen(); }
      say(`Tempo ${S.bpm} BPM (rounded) \u00b7 keep holding to switch the beat blink off`);
      holdTimer = setTimeout(() => { blinkOn = false; freeBlink(); say('Beat blink off'); }, 2000 - HOLD_MS);
    }, HOLD_MS);
    if (taps.length && t - taps[taps.length - 1] > RESET_MS) taps = [];
    taps.push(t);
    if (taps.length > 5) taps.shift();
    if (taps.length >= 2) {
      const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      S.bpm = Math.max(40, Math.min(240, Math.round(60000 / iv)));
      syncBeatTo(t); // follow the live taps: the beat glides onto each tap
      blinkOn = true; tapAnchor = t;
      refreshTimedFx(); freeBlink(); syncFnKeys(); renderScreen();
    }
  };
  const release = () => { if (!isDown) return; isDown = false; b.classList.remove('down'); clearTimeout(holdTimer); };
  pressable(b, press, release);
  b._press = press; b._release = release; // also driven by the § key
}

/* ---------- build grid ---------- */
// Rows: 0 = sections (cols 5–8), 1–8 = pads + function column, 9 = tracks T1–T8
for (let r = 0; r < 10; r++) {
  for (let c = -1; c < 9; c++) {
    if (c === -1) { // left column: spare buttons, no function yet
      if (r === 0) { // top-left corner: app version
        const e = document.createElement('div'); e.className = 'corner cornerui';
        e.innerHTML = `<span class="ver" id="appVer">${APP_VERSION}</span>`; grid.appendChild(e); continue;
      }
      if (r === 9) { const e = document.createElement('div'); e.className = 'corner'; grid.appendChild(e); continue; }
      const b = document.createElement('button');
      b.type = 'button';
      b.id = `btn-${r}-left`;
      b.className = 'btn fn spare';
      b.textContent = 'ABCDEFGH'[r - 1];
      if (r === 1) { b.textContent = 'A\nPROJECTS'; fnKeys.LOAD = b; b.setAttribute('aria-pressed', 'false'); holdKey(b, () => openProjects('load'), openSettings); } // hold = SETTINGS (LP MINI has no H)
      else if (r === 2) { // SAVE: tap = arm (blinks), tap again = save + fast flashing for a bar; hold = cancel
        b.textContent = 'B\nSAVE'; fnKeys.SAVE = b; b.classList.add('ok'); // SAVE on = success colour (green)
        holdKey(b, toggleSavePick, cancelSave);
      }
      else if (r === 3) modifierKey(b, 'dup', 'DUP');
      else if (r === 4) modifierKey(b, 'clear', 'CLEAR');
      else if (r === 8) { // purple SETTINGS (same page as the grey corner button)
        b.textContent = 'H\nSETTINGS';
        b.classList.add('setbtn');
        fnKeys.SET2 = b;
        toggleKey(b, openSettings);
      }
      else if (r === 5 || r === 6) { momentaryKey(b, () => toggleMiniView(r === 5 ? 'up' : 'right')); b.setAttribute('aria-pressed', 'false'); }
      else momentaryKey(b, () => {});
      grid.appendChild(b);
      continue;
    }
    if (r === 0 && c === 8) { // top-right corner: settings (gear); on LP MINI the version sits under it
      const e = document.createElement('div'); e.className = 'corner cornerui';
      e.innerHTML = '<button type="button" id="ioBtn" aria-label="Settings" aria-haspopup="dialog" title="Settings">'
        + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        + '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button>'
        + '<span class="ver mini-only" id="appVer2"></span>';
      grid.appendChild(e); continue;
    }
    if (r === 9 && c === 8) { const e = document.createElement('div'); e.className = 'corner'; grid.appendChild(e); continue; }
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `btn-${r}-${c}`;
    // Function keys: right column rows 1–4 (X, X, X, REDO) and top row cols 5–8 (UNDO, CLICK, PLAY/STOP, TAP TEMPO)
    if (r === 0 && c === 8) { // SETTINGS (top-right corner)
      b.className = 'btn fn setbtn setgrey';
      b.textContent = 'SETTINGS';
      fnKeys.SET = b;
      toggleKey(b, openSettings);
    } else if ((c === 8 && r <= 3) || (r === 0 && c >= 4)) {
      const label = c === 8 ? TOP[8 - r] : TOP[7 - c];
      b.className = 'btn fn';
      b.textContent = label;
      if (label === 'TAP TEMPO') { fnKeys.TAP = b; const s = document.createElement('span'); s.className = 'small'; b.append(s); tapTempoKey(b); }
      else if (label === 'PLAY/STOP') { fnKeys.PLAY = b; b.classList.add('ok', 'playkey'); /* playing = success colour (green) */ b.textContent = 'PLAY/\nSTOP'; b.setAttribute('aria-pressed', 'false'); playKey(b); }
      else if (label === 'CLICK') { // tap = click on/off; hold = click settings
        fnKeys.CLICK = b;
        b.setAttribute('aria-pressed', 'false');
        holdKey(b, () => { S.click = !S.click; syncFnKeys(); say(S.click ? 'Click on' : 'Click off'); },
                   () => { settings = !settings; appSettings = false; releaseAll(); render(); });
      }
      else if (label === 'REC') { fnKeys.REC = b; b.classList.add('rec'); toggleKey(b, () => setRec(!S.rec)); }
      else if (label === 'X') momentaryKey(b, () => {});
      else if (label === 'MIDI') { fnKeys.MIDI = b; toggleKey(b, openMidi); }
      else if (label === 'SETTINGS') { // purple duplicate of the corner SETTINGS button
        b.classList.add('setbtn');
        fnKeys.SET2 = b;
        toggleKey(b, openSettings);
      }
      else if (label === 'UNDO') { fnKeys.UNDO = b; holdKey(b, undo, redo); } // hold = REDO (LP MINI has no REDO button)
      else if (label === 'REDO') momentaryKey(b, redo);
      else if (label === '←') momentaryKey(b, () => shiftOct(-1));
      else if (label === '→') momentaryKey(b, () => shiftOct(1));
    } else if (r === 0 && c <= 3) { // arrows: ↓ ↑ change octave, ← → transpose the KEYS page
      b.className = 'btn nav';
      b.textContent = ['↑', '↓', '←', '→'][c]; // ↑ first, then ↓
      b.setAttribute('aria-label', ['Octave up', 'Octave down', 'Transpose down', 'Transpose up'][c]);
      momentaryKey(b, [() => shiftOct(1), () => shiftOct(-1), () => shiftTrans(-1), () => shiftTrans(1)][c]);
    } else if (r === 9) {
      const i = c;
      b.className = 'btn track';
      b.textContent = `${i + 1}`;
      const inst = document.createElement('span'); // instrument name under the number
      inst.className = 'small inst';
      b.append(inst);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', `Track ${i + 1}`);
      b.addEventListener('click', () => { if (b._held) { b._held = false; return; } if (secondTap(b)) return renameLater(b); const same = i === curTrack; selectTrack(i); if (prefs.trackPages) trackPage(same); });
      // TRACK PAGES: hold a track = this track + the current page's other subpage (e.g. pick sound \u2194 edit sound)
      let holdT = null;
      b.addEventListener('pointerdown', e => { if (e.button > 0 || !prefs.trackPages) return; b._held = false; clearTimeout(holdT); holdT = setTimeout(() => { b._held = true; trackSubpage(i); }, 600); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, () => clearTimeout(holdT)));
      trackButtons.push(b);
    } else if (c === 8) { // section keys: right column row 4 = MIX, rows 5–8 = FX … KEY/FRET
      const i = r === 4 ? 0 : r === 5 ? 4 : r - 5; // rows 4–8: FX, MIX, SND, CLIPS, KEYS
      b.className = 'btn mode';
      b.textContent = MODES[i];
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', MODE_NAMES[i]);
      onPress(b, () => {
        if (secondTap(b)) return renameLater(b);
        pickSection(i);
      });
      modeButtons[i] = b; b._row = r;
    } else {
      const pr = r - 1, pc = c;
      b.className = 'btn pad';
      (pads[pr] ||= [])[pc] = b;
      padPointer(b, pr, pc);
    }
    grid.appendChild(b);
  }
}

