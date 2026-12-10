/* ============================== RENDER ============================== */
const TONES = ['selpage', 'tab', 'tabon', 'octkey', 'hilite', 'white', 'light', 'keywhite', 'kit', 'xy', 'step', 'stepon', 'stepout', 'playhead', 'seqhead', 'stepsel', 'clipempty', 'clipoff', 'dark', 'dim', 'alldim', 'allkey', 'armon', 'armoff', 'copied', 'meterlo', 'metermid', 'meterhi', 'muteoff', 'muteon', 'solooff', 'soloon', 'empty', 'emptycur', 'sel', 'hot', 'rec', 'recwait', 'queued', 'gap', 'off'];
function renderPads() {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const b = pads[r][c], d = padDesc(r, c);
    TONES.forEach(t => b.classList.remove(t));
    const tone = d.tone === 'emptycur' && tokOff('column') ? 'empty' : d.tone; // theme: track column colour switched off
    if (tone !== 'white') b.classList.add(tone);
    b.classList.toggle('faded', !!d.faded);
    b.classList.toggle('multi', !!d.multi); // several lines (a step's notes): smaller text
    b.classList.toggle('ktdet', ktDetected(r, c)); // detected by keytones
    b.classList.toggle('colhl', !!d.hl && !tokOff('column'));
    if (b.textContent !== (d.label || '')) b.textContent = d.label || '';
    const inactive = d.tone === 'off' || d.tone === 'gap';
    b.tabIndex = inactive ? -1 : 0;
    b.setAttribute('aria-hidden', inactive ? 'true' : 'false');
    if (lpView && lpDown.has(b)) b.classList.toggle('down', inLpView); // SPLIT VIEWS: Launchpad presses stay on the Launchpad
  }
}
const trackHasClips = tr => !!tr && tr.clips.some(cl => cl && (cl.notes.length || (cl.auto || []).length));
function renderTracks() {
  trackButtons.forEach((t, j) => {
    t.setAttribute('aria-checked', String(j === curTrack));
    t.tabIndex = j === curTrack ? 0 : -1;
    const name = instName(S.tracks[j]);
    t.classList.toggle('noclips', !trackHasClips(S.tracks[j])); // no clip with notes: dimmed (theme: Tracks without clips)
    const el = t.querySelector('.inst');
    if (el && el.textContent !== name) el.textContent = name;
  });
  if (typeof KT_HOSTED !== 'undefined' && KT_HOSTED) { // keytones' Sound menu lists the tracks
    const k = curTrack + '|' + S.tracks.map(instName).join('|');
    if (k !== renderTracks._last) { renderTracks._last = k; toHost({ lp: 'tracks', cur: curTrack, names: S.tracks.map(instName) }); }
  }
}
// what a track plays: its audio loop, drum kit or sound
function instName(tr) {
  const lp = tr.loop >= 0 && loopSlots[tr.loop];
  return lp ? lp.name : tr.split && tr.kitName ? tr.kitName : pName(tr.preset);
}
// SETTINGS is part of the section group: while it's open no section is lit
function openSettings() { closeOverlays(); appSettings = true; releaseAll(); render(); }
function openProjects(mode) {
  if (projPage === mode && !LY().arrows) { // no arrow keys (LP MINI): PROJECTS again = next page of project slots
    projBank = (projBank + 1) % projPages(); render();
    const n = projPerPage();
    return say(`Projects ${projBank * n + 1}\u2013${Math.min(PROJ_SLOTS, projBank * n + n)} \u00b7 PROJECTS again for the next page`);
  }
  if (!projPage) projBank = currentProj >= 0 ? Math.floor(currentProj / projPerPage()) : 0; closeOverlays(); projPage = mode; releaseAll(); render(); }
// Section buttons (and their keys): pick a section; the selected one again flips to its page 2
function pickSection(i) {
  // a page with no exit button of its own (settings, projects, MIDI, XY pad): the lit section key is BACK,
  // returning to the page you came from; another section key goes to that section
  if (onOverlay()) {
    closeOverlays();
    if (i !== activeMode) { activeMode = i; page2 = mainPage2(i); }
    releaseAll(); render(); say(`${MODES[activeMode]} · ${PAGE_NAMES[activeMode][page2 ? 1 : 0]}`); return;
  }
  if (xyPad && i === activeMode) { xyPad = false; xyPick = null; releaseAll(); render(); say('XY pad off · back to effect settings'); return; }
  if (i === activeMode) page2 = !page2; else { activeMode = i; page2 = mainPage2(i); }
  releaseAll(); render();
}
// computer keyboard: ↑ ↓ = the section keys in their order on the right (MIDI, MIX, FX, SND, CLIPS, KEYS), ← → = tracks
const SECTION_ORDER = ['midi', 4, 0, 1, 2, 3];
document.addEventListener('keydown', e => {
  const st = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!st || e.metaKey || e.ctrlKey || e.altKey || (typeof ioDlg !== 'undefined' && ioDlg.open)) return;
  const tg = e.target;
  if (tg && (tg.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(tg.tagName))) return;
  e.preventDefault();
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { selectTrack((curTrack + st + 8) % 8); return; }
  const cur = SECTION_ORDER.indexOf(midiPage ? 'midi' : activeMode);
  const nx = SECTION_ORDER[(Math.max(0, cur) + st + SECTION_ORDER.length) % SECTION_ORDER.length];
  if (nx === 'midi') { openMidi(); return; }
  closeOverlays(true);
  activeMode = nx; page2 = mainPage2(nx); releaseAll(); render(); say(`${MODES[nx]} \u00b7 ${PAGE_NAMES[nx][page2 ? 1 : 0]}`);
});
function openMidi() { midiOutPage = midiPage ? !midiOutPage : true; /* MIDI opens on ARP & LATCH; tap again for input routing */ closeOverlays(); midiPage = true; releaseAll(); startMidi(); render(); }
function renderModes() {
  modeButtons.forEach((m, j) => {
    m.setAttribute('aria-checked', String(j === activeMode && !appSettings && !projPage && !midiPage));
    m.classList.toggle('bright', page2 !== mainPage2(j) && j === activeMode && !appSettings && !projPage && !midiPage);
    m.tabIndex = j === activeMode ? 0 : -1;
  });
}
function syncFnKeys() {
  fnKeys.PLAY.setAttribute('aria-pressed', String(playing));
  fnKeys.PLAY.classList.remove('recplay');
  fnKeys.CLICK.setAttribute('aria-pressed', String(S.click));
  fnKeys.REC.setAttribute('aria-pressed', String(S.rec));
  fnKeys.REC.classList.toggle('recarm', !!(S.rec && S.recArm && !playing)); // armed, waiting for the first note: blinks
  fnKeys.CLICK.classList.toggle('settings', settings);
  fnKeys.SET2.setAttribute('aria-pressed', String(appSettings));
  fnKeys.MIDI.setAttribute('aria-pressed', String(midiPage));
  fnKeys.MIDI.classList.toggle('bright', midiPage && !midiOutPage); // second page (routing) = bright
  fnKeys.LOAD.setAttribute('aria-pressed', String(projPage === 'load'));
  fnKeys.TAP.querySelector('.small').textContent = `${S.bpm} BPM`;
}
const PAGE_NAMES = [['Pick effect', 'Effect settings'], ['Pick sound', 'Edit sound'], ['Clips', 'Step edit'], ['Keys', 'Fret'], ['Faders', 'Meters']];
function renderScreen() {
  const tr = S.tracks[curTrack];
  const snd = soundFor(tr, tr.kitSel);
  let main = `${labelOf(trackButtons[curTrack])} · ${tr.split ? NAMES[tr.kitSel] + ': ' : ''}${pName(snd.preset)}`;
  const fxNames = FX.filter((f, i) => tr.fxOn[i]).map(f => f.n);
  if (fxNames.length) main += ` · ${fxNames.join('+')}`;
  document.getElementById('scrMain').textContent = main;
  const right = document.getElementById('scrRight');
  right.innerHTML = '';
  if (S.rec) { const s = document.createElement('span'); s.className = 'rec'; s.textContent = '● REC  '; right.append(s); }
  right.append(`${playing ? '▶' : '■'} ${S.bpm} BPM`);
  let sub = `${labelOf(modeButtons[activeMode]).replace(/\n/g, '')} · ${PAGE_NAMES[activeMode][page2 ? 1 : 0]}`;
  if (activeMode === 0 && page2) sub += ` · ${FX[tr.fxFocus].n}${tr.fxOn[tr.fxFocus] ? '' : ' (off)'}`;
  if (activeMode === 0 && !page2) sub += ' · tap = on/off, hold = settings';
  if (activeMode === 2 && page2 && tr.loop >= 0 && loopSlots[tr.loop]) sub = `CLIPS \u00b7 Loop edit \u00b7 ${loopSlots[tr.loop].name} \u00b7 SPEED \u00b7 START \u00b7 LENGTH \u00b7 PITCH`;
  else if (activeMode === 2 && page2) sub += tr.active >= 0 && tr.clips[tr.active] ? ` · clip ${tr.active + 1} · ${clipLen(tr.clips[tr.active])} steps` + (tr.sel >= 0 ? ` · step ${tr.sel + 1}` : '') : ' · tap a step to start a clip';
  if (appSettings) sub = 'Settings · pick a section to leave';
  if (xyPick) sub = `Hold ${xyPick.axis.toUpperCase()} and tap a slider column to control it (or an effect on the right first)`;
  if (xyPad && activeMode === 0 && page2) {
    const xy = xyOf(tr);
    sub = `XY pad · X ${FX[xy.x.fx].n} ${xyName(xy.x)} · Y ${FX[xy.y.fx].n} ${xyName(xy.y)} · change page to leave`;
  }
  if (midiPage && midiOutPage) sub = 'ARP & LATCH per track \u00b7 bottom up: LATCH, ARP OFF, 1/1 \u2026 1/32 \u00b7 tap MIDI again for inputs';
  else if (midiPage) sub = midiStatus === 'ok'
    ? (midiOutPage ? 'ARP & LATCH per track \u00b7 bottom up: LATCH, ARP OFF, 1/1 \u2026 1/32 \u00b7 tap MIDI again for inputs'
                   : `MIDI in · pick each track's input · ${midiInputs.length ? midiInputs.length + ' device(s) found' : 'no MIDI devices connected'} · tap MIDI again for ARP & LATCH`)
    : midiStatus === 'asking' ? 'MIDI · asking for access…' : 'MIDI · MIDI devices are not available in this browser view (KBD still works)';
  const bank = `${projBank * projPerPage() + 1}\u2013${Math.min(PROJ_SLOTS, projBank * projPerPage() + projPerPage())} (\u2191\u2193)`;
  if (projPage === 'load') sub = `Projects ${bank} (${projStore.where}) · tap a saved project to load it · CLEAR+tap = delete`;
  if (projPage === 'save') sub = `Save project ${bank} (${projStore.where}) · tap a slot (replaces it) · CLEAR+tap = delete`;
  if (clipboard) sub = clipboard.kind === 'step' ? 'Step copied · tap or swipe over steps to paste · DUP cancels' : 'Clip copied · tap or swipe over slots to place it · DUP cancels';
  if (mods.dup && !clipboard) sub = 'DUP · tap a clip (or a step in the editor) to copy it';
  if (mods.clear) sub = 'CLEAR · tap a clip to delete it, or an automated fader / effect (•)';
  if (settings) sub = `Click settings · swing ${swingPct()}% · hold CLICK or pick a section to leave`;
  document.getElementById('scrSub').textContent = message || sub;
  document.getElementById('scrRight2').textContent = `Oct ${S.oct}` + (S.transpose ? ` · ${S.transpose > 0 ? '+' : ''}${S.transpose}` : '') + '';
}
function render() {
  renderPads(); renderTracks(); renderModes(); renderScreen(); syncFnKeys();
  // SPLIT VIEWS: buttons held on the Launchpad show pressed only on the Launchpad, and nothing stays pressed after
  if (lpView) lpDown.forEach(el => el.classList.toggle('down', inLpView));
  if (lpView && !inLpView) document.querySelectorAll('#grid .down').forEach(el => { if (!lpDown.has(el) && !el._webDown && !held.size) el.classList.remove('down'); });
}

/* ---------- controller layouts: LP PRO (10\u00d710) and LP MINI (9\u00d79) ----------
   Every grid cell was created in order (row 0\u20139, column -1\u20138), so its logical spot is known from its index.
   LP MINI is the PRO layout trimmed at the bottom and left: the top row and A\u2013H keep their places,
   the pad area shows the bottom-left 7\u00d77 of the usual 8\u00d78, the right column keeps TAP\u2026CLIPS
   (KEYS in the bottom-right corner), and tracks 1\u20137 sit on the bottom row
   (no track 8: it is hidden and silent). On CLIPS the slots move up a row so slot 1 stays visible. */
[...grid.children].forEach((el, i) => { el.dataset.r = Math.floor(i / 10); el.dataset.c = (i % 10) - 1; });
// LP MINI view of the pads: normally the bottom-left 7\u00d77; E = show the top row, F = show the right column
const miniView = { up: false, right: false }; // (VIEW shifts were removed in v2.31: always the bottom 7 rows)
function toggleMiniView(which) {
  if (!isMini()) return say('VIEW shifts only exist in the LP MINI layout');
  if (projPage) { // projects page: VIEW \u2191 pages through the project slots (the arrows are gone on LP MINI)
    projBank = (projBank + 1) % projPages(); render();
    const n = projPerPage();
    return say(`Projects ${projBank * n + 1}\u2013${Math.min(PROJ_SLOTS, projBank * n + n)}`);
  }
  miniView[which] = !miniView[which];
  releaseAll(); applyLayout(); render();
  say(`View \u00b7 ${miniView.up ? 'top 7 rows' : 'bottom 7 rows'}`);
}
// LP MINI: no left column. The top row is PLAY, REC, DUP, CLEAR, UNDO (hold = REDO), SAVE, CLICK, TAP (v3.00: SETTINGS + PROJECTS top of the right column); before: the two
// right-hand buttons; the arrows and REDO are gone. Pads: all 8 columns, the bottom 7 of the 8 rows; tracks 1\u20138 on the bottom row.
const MINI_TOP = { '-1,1': 1, '-1,2': 2, '-1,3': 3, '-1,4': 4, '4,0': 5, '-1,8': 6, '6,0': 7, '7,0': 8 }; // UNDO in spot 5, SETTINGS in 6 // "column,row" \u2192 top-row spot
function placeOf(r, c) {
  if (prefs.layout !== 'mini') return [r + 1, c + 2];
  if (r === 0 && c === 8) return [1, 9];                         // settings gear (with the version under it)
  if (r === 0 || c === -1) { const top = MINI_TOP[`${c},${r}`]; return top ? [1, top] : null; } // top row + A\u2013H
  if (r === 9) return c >= 0 && c <= 7 ? [9, c + 1] : null;     // tracks 1\u20138
  if (c === 8) return r >= 1 && r <= 7 ? [r + 1, 9] : r === 8 ? [9, 9] : null;     // TAP \u2026 CLIPS, KEYS in the bottom-right corner
  if (c < 0) return null;
  // pads: 8 columns \u00d7 7 of the 8 rows; VIEW \u2191 shows the top row instead of the bottom one
  const rowOff = miniView.up ? 0 : 1, pr = r - 1;
  return pr >= rowOff && pr <= rowOff + 6 ? [r - rowOff + 1, c + 1] : null;
}
function applyLayout() {
  const n = prefs.layout === 'mini' ? 9 : 10;
  grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${n}, 1fr)`;
  [...grid.children].forEach(el => {
    const pos = placeOf(+el.dataset.r, +el.dataset.c);
    el.hidden = !pos || (el.classList.contains('corner') && !el.classList.contains('cornerui'));
    if (pos) { el.style.gridRow = pos[0]; el.style.gridColumn = pos[1]; }
    el._hw = pos && !el.hidden && el.classList.contains('btn') ? hwId(pos[0], pos[1]) : null;
  });
  document.documentElement.classList.toggle('lp-mini', prefs.layout === 'mini');
  // E / F carry the view shifts on LP MINI (plain letters otherwise)
  [['E', 'up', '\u2191'], ['F', 'right', '\u2192']].forEach(([L, k, arrow], j) => {
    const b = document.getElementById(`btn-${5 + j}-left`); if (!b) return;
    const lab = L;
    if (labelOf(b) !== lab) setLabel(b, lab);
    b.setAttribute('aria-pressed', String(prefs.layout === 'mini' && miniView[k]));
  });
  // swapped spots: PLAY/STOP \u2194 TAP TEMPO and REC \u2194 CLICK (PLAY and REC sit in the right column, TAP and CLICK in the top row)
  [[fnKeys.PLAY, fnKeys.TAP], [fnKeys.REC, fnKeys.CLICK], [modeButtons[0], modeButtons[4]]].forEach(([a, b]) => { // (and FX ↔ MIX: MIDI, MIX, FX, SND)
    if (!a || !b) return;
    [a.style.gridRow, b.style.gridRow] = [b.style.gridRow, a.style.gridRow];
    [a.style.gridColumn, b.style.gridColumn] = [b.style.gridColumn, a.style.gridColumn];
    [a._hw, b._hw] = [b._hw, a._hw];
  });
  if (prefs.layout === 'mini') { // LP MINI: PLAY and REC first in the top row; SETTINGS and PROJECTS in the right column; SAVE where SETTINGS was
    const at = el => el && { r: el.style.gridRow, c: el.style.gridColumn, hw: el._hw };
    const put = (el, p) => { if (el && p) { el.style.gridRow = p.r; el.style.gridColumn = p.c; el._hw = p.hw; } };
    const P = at(fnKeys.PLAY), R = at(fnKeys.REC), SO = at(fnKeys.LOAD), SA = at(fnKeys.SAVE), SE = at(fnKeys.SET2);
    put(fnKeys.PLAY, SO); put(fnKeys.REC, SA); put(fnKeys.SET2, P); put(fnKeys.LOAD, R); put(fnKeys.SAVE, SE);
    const D = at(fnKeys.DUP), U = at(fnKeys.UNDO); put(fnKeys.DUP, U); put(fnKeys.UNDO, D); // v3.02: UNDO third, DUP fifth
  }
  lpByHw = new Map([...grid.children].filter(el => el._hw).map(el => [el._hw, el]));
  lpLeds.clear(); // repaint every LED in the new layout
  syncHwPick();
}
// AUTO (default): the layout follows the connected Launchpad: Mini / X = 9\u00d79, Pro = 10\u00d710
let lpDetected = '';
const hwOfName = n => /mini|lpx|launchpad x/i.test(n) ? 'mini' : 'pro';
function autoLayout() {
  if (prefs.layoutAuto !== false && lpDetected) setLayout(hwOfName(lpDetected), `${lpDetected} detected`);
  syncHwPick();
}
function pickLayout(hw) { // a choice in Settings
  if (hw === 'auto') {
    prefs.layoutAuto = true; savePrefs();
    if (!lpDetected) say('AUTO \u00b7 no Launchpad found yet \u00b7 the layout changes when one connects');
    autoLayout();
    return;
  }
  prefs.layoutAuto = false; savePrefs();
  setLayout(hw); syncHwPick();
}
function syncHwPick() {
  const auto = prefs.layoutAuto !== false;
  document.querySelectorAll('#hwPick button').forEach(b => {
    const on = b.dataset.hw === 'auto' ? auto : !auto && b.dataset.hw === (prefs.layout || 'pro');
    const cur = auto && b.dataset.hw === (prefs.layout || 'pro'); // AUTO: the layout in use is marked too
    b.setAttribute('aria-checked', String(on));
    b.classList.toggle('hwcur', cur);
  });
  const a = document.getElementById('hw-auto');
  if (a) a.textContent = auto && lpDetected ? `AUTO \u00b7 ${hwOfName(lpDetected) === 'mini' ? 'MINI' : 'PRO'}` : 'AUTO';
  if (a) a.title = lpDetected ? `Detected: ${lpDetected}` : 'Follow the connected Launchpad (none found yet)';
}
function setLayout(hw, why) {
  if ((prefs.layout || 'pro') === hw) return;
  prefs.layout = hw; savePrefs(); applyLayout();
  if (trackOff(curTrack)) curTrack = 0;
  render();
  say(`Layout \u00b7 ${hw === 'mini' ? 'LP MINI (9\u00d79)' : 'LP PRO (10\u00d710)'}${why ? ' \u00b7 ' + why : ''}`);
}
/* ---------- Launchpad as the controller (Programmer mode) ----------
   In Programmer mode every Launchpad button has an id = row * 10 + column, counted from the bottom-left:
   pads 11\u201388, top row 91\u201398, right column 19\u201389, and on the Pro the left column 10\u201380 and the
   bottom row 101\u2013108 (Pro MK3) or 1\u20138 (Pro 2015). Pads send notes, the round buttons send CC.
   A press on the hardware presses the button in the same spot on screen, and the LEDs copy the screen. */
const LP_PORT_SKIP = /\bDAW\b|\bDIN\b|MIDIIN\d|MIDIOUT\d|live port|midi port/i; // Pro 2015: buttons and LEDs use the Standalone port
const lpSkip = name => LP_RE.test(name || '') && LP_PORT_SKIP.test(name || '');
let lpOut = null, lpMk3 = false, lpByHw = new Map();
const lpLeds = new Map();
// screen cell (grid row / column, 1-based from the top-left) \u2192 hardware id
function hwId(gr, gc) {
  if (prefs.layout === 'mini') return (10 - gr) * 10 + gc;       // 9\u00d79: pads 8\u00d78 + top row + right column
  const R = 10 - gr, C = gc - 1;                                  // 10\u00d710: rows 0\u20139, columns 0\u20139
  if (R === 0) return C >= 1 && C <= 8 ? (lpMk3 ? 100 + C : C) : null;
  return R * 10 + C;
}
const lpIsPad = id => id >= 11 && id <= 88 && id % 10 >= 1 && id % 10 <= 8;
/* ---------- SPLIT VIEWS: the Launchpad keeps its own page (section, page 2, overlays) apart from the screen ----------
   Both surfaces share the same grid buttons: for the Launchpad the app switches to its page, renders, reads the LEDs
   or handles the press, then switches back and renders the screen's page again, all in one go (nothing flickers). */
let lpView = null; // the Launchpad's page while SPLIT VIEWS is on
const lpDown = new Set(); // pads held on the Launchpad (not shown pressed on screen)
const getView = () => ({ activeMode, page2, settings, appSettings, projPage, xyPad, midiPage, midiOutPage, xyPick, sndTab, projBank, projTarget });
function setView(v) { ({ activeMode, page2, settings, appSettings, projPage, xyPad, midiPage, midiOutPage, xyPick, sndTab, projBank, projTarget } = v); }
function syncSplit() { lpView = prefs.splitViews ? getView() : null; render(); }
let inLpView = false;
function inLP(fn) {
  if (!lpView || inLpView) return fn();
  const web = getView(), st = window.setTimeout;
  setView(lpView); inLpView = true;
  // timers started on the Launchpad's page (holds, flashes) also run on it
  window.setTimeout = (f, ms, ...a) => st(() => { inLP(() => typeof f === 'function' ? f(...a) : 0); render(); }, ms);
  try { return fn(); } finally { window.setTimeout = st; inLpView = false; lpView = getView(); setView(web); }
}
function lpPress(id, down) {
  if (!lpView) return lpPressRaw(id, down);
  inLP(() => { render(); lpPressRaw(id, down); });
  render(); // back to the screen's page
}
function lpPressRaw(id, down) {
  if (!lpByHw.size) applyLayout();
  if (down) audio();
  const el = lpByHw.get(id) || (id >= 1 && id <= 8 && lpByHw.get(100 + id)) || (id >= 101 && id <= 108 && lpByHw.get(id - 100));
  if (!el) { if (down) say(`Launchpad button ${id} has nothing on screen here`); return; }
  const r = +el.dataset.r, c = +el.dataset.c;
  if (r >= 1 && r <= 8 && c >= 0 && c <= 7) {
    if (lpView) { if (down) lpDown.add(pads[r - 1][c]); else lpDown.delete(pads[r - 1][c]); } // SPLIT VIEWS: pressed only on the Launchpad
    return down ? padDown(r - 1, c) : padUp(r - 1, c);
  }
  const o = { bubbles: true, pointerId: 1000 + id, isPrimary: false };
  if (lpView) { if (down) lpDown.add(el); else lpDown.delete(el); } // SPLIT VIEWS: side buttons too
  hwPress = true; // quick repeated presses on the hardware are presses, never a rename double-tap
  try {
    if (down) el.dispatchEvent(new PointerEvent('pointerdown', o));
    else { el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  } finally { hwPress = false; }
}
// the Launchpad's main port (not DAW / DIN); with SysEx allowed, switch it to Programmer mode
function lpConnect(access) {
  let port = null;
  if (prefs.lpOut === 'off') access = { outputs: new Map(), sysexEnabled: false };
  else if (prefs.lpOut) access.outputs.forEach(o => { if (!port && o.state !== 'disconnected' && o.name === prefs.lpOut) port = o; });
  if (!port) { // best-scoring Launchpad port: Standalone (Pro 2015) or "... MIDI" (MK3), never Live / DAW / DIN
    let best = -1;
    access.outputs.forEach(o => {
      const n = o.name || '';
      if (o.state === 'disconnected' || !LP_RE.test(n) || LP_PORT_SKIP.test(n)) return;
      const sc = /standalone/i.test(n) ? 3 : /live port/i.test(n) ? 0 : /\bMIDI\b/i.test(n) ? 2 : 1;
      if (sc > best) { best = sc; port = o; }
    });
  }
  if (!port && lpOut) { try { lpByHw.forEach((el, id) => lpOut.send([lpIsPad(id) ? 0x90 : 0xb0, id, 0])); } catch (e) {} }
  if (port === lpOut) return;
  lpOut = port; lpLeds.clear();
  if (!port) return;
  lpMk3 = /mk3|lppro|lpmini|lpx/i.test(port.name);
  applyLayout();
  lpProgrammer();
  // start from dark: switch off every LED the Launchpad might still show from its own modes
  try { for (let id = 1; id <= 108; id++) { port.send([0x90, id, 0]); port.send([0xb0, id, 0]); } } catch (e) {}
  say(`${port.name} \u00b7 Launchpad LEDs on${lpDiag.prog === 'sent' ? '' : ' \u00b7 set it to Programmer mode'}`);
  ioRefresh();
}
// diagnostics shown in Audio & MIDI settings
const lpDiag = { prog: '', last: '', err: '', sent: 0, log: [] };
// switch the Launchpad to Programmer mode (needs SysEx permission)
function lpProgrammer() {
  if (!lpOut) return;
  if (!midiAccess || !midiAccess.sysexEnabled) { lpDiag.prog = 'nosysex'; return; }
  const n = lpOut.name, dev = /mini/i.test(n) ? 0x0d : /lpx|launchpad x/i.test(n) ? 0x0c : lpMk3 ? 0x0e : null;
  try {
    if (dev !== null) lpOut.send([0xf0, 0x00, 0x20, 0x29, 0x02, dev, 0x0e, 0x01, 0xf7]); // MK3 family: Programmer mode
    else { lpOut.send([0xf0, 0x00, 0x20, 0x29, 0x02, 0x10, 0x21, 0x01, 0xf7]); lpOut.send([0xf0, 0x00, 0x20, 0x29, 0x02, 0x10, 0x2c, 0x03, 0xf7]); } // Pro 2015
    lpDiag.prog = 'sent';
  } catch (e) { lpDiag.prog = 'failed'; lpDiag.err = e.message; }
  lpBrightness();
  lpLeds.clear(); // repaint after the mode change
}
/* ---------- Launchpad brightness (Settings slider, 100 % = the device's own maximum) ----------
   MK3 family (Pro / Mini / X): the device's global LED brightness, set by SysEx (0–127).
   Without SysEx, or on the Pro 2015: colours are stepped down instead (full \u2192 dim \u2192 faint, white \u2192 grey). */
const lpBrightPct = () => Math.max(5, Math.min(100, prefs.lpBright ?? 100));
function lpHwBrightness() { // SysEx device id when the hardware can set its own brightness, else null
  if (!lpOut || !midiAccess || !midiAccess.sysexEnabled) return null;
  const n = lpOut.name;
  return /mini/i.test(n) ? 0x0d : /lpx|launchpad x/i.test(n) ? 0x0c : lpMk3 ? 0x0e : null;
}
function lpBrightness() {
  const dev = lpHwBrightness();
  if (dev !== null) { try { lpOut.send([0xf0, 0x00, 0x20, 0x29, 0x02, dev, 0x08, Math.round(lpBrightPct() * 127 / 100), 0xf7]); } catch (e) {} }
  lpLeds.clear();
}
// software dimming for devices without a brightness setting: one or two steps darker in the same hue
function lpDimmed(i) {
  if (lpHwBrightness() !== null || i <= 0) return i;
  const pct = lpBrightPct(), steps = pct > 66 ? 0 : pct > 33 ? 1 : 2;
  if (!steps) return i;
  if (i <= 3) return Math.max(1, i - steps);                 // greys: white \u2192 mid \u2192 dim
  if (i >= 4 && i <= 59) { const base = i - ((i - 4) % 4), lvl = (i - 4) % 4; return base + Math.min(3, Math.max(lvl, 1) + steps); }
  return i;
}
// LED test: every mapped button cycles through red, green, blue, white, then the screen colours come back
let lpTesting = false;
function lpTest() {
  if (!lpOut) return say('No Launchpad output');
  lpTesting = true;
  [5, 21, 45, 3].forEach((col, k) => setTimeout(() => {
    try { lpByHw.forEach((el, id) => lpOut.send([lpIsPad(id) ? 0x90 : 0xb0, id, col])); lpDiag.err = ''; }
    catch (e) { lpDiag.err = e.message; }
    ioLpDiag();
  }, k * 500));
  setTimeout(() => { lpTesting = false; lpLeds.clear(); }, 2000);
}
/* ---------- colour themes: one semantic role = one screen colour + one Launchpad LED colour ----------
   LED values are Launchpad palette indices (velocity). Each hue has four steps: n = pastel, n+1 = full,
   n+2 = dim, n+3 = faint (red 4, orange 8, yellow 12, lime 16, green 20, teal 28, cyan 32, sky 36,
   blue 40/44, violet 48, magenta 52, pink 56); greys are 1 dim, 2 mid, 3 white; 0 = off. */
const SHARED_ROLES = { // same meaning in every theme, as on Novation hardware: red = recording, yellow = mute and solo (dim = off)
  rec: ['#e8221b', 5], recDim: ['#4a0f0d', 6], queued: ['#f6b3d1', 56], queuedDim: [null, 59],
  mute: ['#f7ecb5', 15], muteOn: ['#f2c200', 13], solo: ['#595900', 14], soloOn: ['#ffe600', 13],
  success: ['#2fbf4f', 21], arm: ['#f4b9b5', 6], copied: ['#ffe14a', 13], detected: ['#e8221b', 5], meterLo: ['#2fbf4f', 21], meterMid: ['#f2c200', 13], meterHi: ['#e8221b', 5], allDim: ['#34466e', 46], allKey: ['#34466e', 46], press: ['#f9e58d', 13],
  noteOwn: [null, 52], noteOther: [null, 41],
};
// Every theme uses the same brightness ladder so states read the same on the hardware:
// empty step = faint, step with notes / sharp key = dim, natural key = full, selected = its own accent.
const THEMES = {
  classic: { name: 'Classic', css: false, // the original look on screen; LEDs in greys + magenta
    pad: [, 1], keyL: [, 3], keyD: [, 2], empty: [, 0], emptyCur: [, 1], dim: [, 1], sel: [, 53], hot: [, 57],
    fn: [, 55], fnDown: [, 54], fnOn: [, 53], bright: [, 52] },
  neon: { name: 'Neon',
    pad: ['#141a2e', 47], keyL: ['#3d5cff', 45], keyD: ['#232f80', 46], empty: ['#0b0e18', 0], emptyCur: ['#141a2e', 47], dim: ['#10142a', 47],
    sel: ['#00e5ff', 37], hot: ['#ff2bd6', 53], fn: ['#160d2b', 51], fnDown: ['#3d2a80', 50], fnOn: ['#8a5cff', 49], bright: ['#cbb8ff', 48] },
  sunset: { name: 'Sunset',
    pad: ['#2a1608', 11], keyL: ['#ff7a1a', 9], keyD: ['#7a3410', 10], empty: ['#140b06', 0], emptyCur: ['#2a1608', 11], dim: ['#1e1108', 11],
    sel: ['#fff1d6', 3], hot: ['#ff3d6e', 57], fn: ['#22100a', 11], fnDown: ['#5e2810', 10], fnOn: ['#ffb36b', 8], bright: ['#ffe0b0', 12] },
  ocean: { name: 'Ocean',
    pad: ['#061c26', 39], keyL: ['#00a9ff', 37], keyD: ['#0a4a66', 38], empty: ['#040e14', 0], emptyCur: ['#061c26', 39], dim: ['#05161e', 39],
    sel: ['#e8fbff', 3], hot: ['#00e0a0', 33], fn: ['#071426', 43], fnDown: ['#123c66', 42], fnOn: ['#4c88ff', 40], bright: ['#a8d4ff', 36] },
  forest: { name: 'Forest',
    pad: ['#0e1f0a', 23], keyL: ['#3ddc3d', 21], keyD: ['#1c5a14', 22], empty: ['#070f05', 0], emptyCur: ['#0e1f0a', 23], dim: ['#0b180a', 23],
    sel: ['#f3ffe6', 3], hot: ['#ff8a1f', 9], fn: ['#0c1d0c', 23], fnDown: ['#285a20', 22], fnOn: ['#88ff4c', 16], bright: ['#d8ffb8', 20] },
  contrast: { name: 'High contrast',
    pad: ['#1c1c1c', 1], keyL: ['#ffffff', 3], keyD: ['#6a6a6a', 2], empty: ['#000000', 0], emptyCur: ['#121212', 0], dim: ['#141414', 0],
    sel: ['#ffe600', 13], hot: ['#00e05a', 21], fn: ['#1c1c1c', 1], fnDown: ['#5a5a5a', 2], fnOn: ['#ffffff', 3], bright: ['#ffe600', 13] },
  night: { name: 'Night (dim)',
    pad: ['#160a04', 11], keyL: ['#7a3a12', 10], keyD: ['#3a1a08', 11], empty: ['#0a0604', 0], emptyCur: ['#160a04', 11], dim: ['#100804', 0],
    sel: ['#b0604a', 4], hot: ['#a05a20', 9], fn: ['#140a06', 11], fnDown: ['#3a1a10', 10], fnOn: ['#8a3a1a', 9], bright: ['#b06a40', 8] },
  // \u2014 based on Novation's own conventions \u2014
  // Ableton Live session on Launchpad: playing = green, triggered = blinking green, recording = red
  session: { name: 'Novation \u00b7 Live session',
    pad: ['#262626', 1], keyL: ['#e6e6e6', 3], keyD: ['#e07b1a', 9], empty: ['#000000', 0], emptyCur: ['#141414', 0], dim: ['#1a1a1a', 1],
    sel: ['#34d3ff', 37], hot: ['#20e050', 21], fn: ['#1a1a1a', 1], fnDown: ['#555555', 2], fnOn: ['#e6e6e6', 3], bright: ['#ffe14a', 12],
    queued: ['#7dffa0', 20], queuedDim: [null, 23] },
  // Launchpad Pro MK3 sequencer: white playhead, filled steps green, root notes purple
  sequencer: { name: 'Novation \u00b7 Pro sequencer',
    pad: ['#222222', 1], keyL: ['#8a8a8a', 2], keyD: ['#19c34a', 21], empty: ['#0c0c0c', 0], emptyCur: ['#1c1c1c', 1], dim: ['#161616', 0],
    sel: ['#b44cff', 49], hot: ['#ffffff', 3], fn: ['#1a1a1a', 1], fnDown: ['#4a4a4a', 2], fnOn: ['#b44cff', 49], bright: ['#e0b0ff', 48] },
  // Circuit: white playhead, drum hits bright blue, a picked step pink, purple synth track
  circuit: { name: 'Novation \u00b7 Circuit',
    pad: ['#0c1330', 47], keyL: ['#7aa0ff', 40], keyD: ['#2f6dff', 45], empty: ['#05070f', 0], emptyCur: ['#0c1330', 47], dim: ['#0a0f22', 47],
    sel: ['#ff4cb0', 56], hot: ['#ffffff', 3], fn: ['#140a24', 51], fnDown: ['#3a1a66', 50], fnOn: ['#9b4cff', 49], bright: ['#d2b0ff', 48] },
  // Mono: built from your seven colours (see TOKEN_THEME below)
  mono: null,
  monoLP: null, // Mono with LED colours that stay apart on the hardware (filled in below)
  // the look before themes: LEDs copy the nearest colour of each button on screen
  original: { name: 'Original (LEDs copy the screen)', css: false, match: true },
};
/* ---------- token themes: a few named colours, every button role uses one of them ----------
   idle = interactive, off · idleB = second idle (round side buttons, black keys, drum kits, MUTE, empty steps, XY)
   active = on / selected / filled · space = non-interactive space · pressed = being pressed
   played = overlay on a note while it sounds · column = the selected track's column */
// the Launchpad's full 128-colour palette (velocity \u2192 colour), for the theme editor's palette picker
const LP_PAL_FULL = '000000 1E1E1E 7F7F7F FFFFFF FF4C4C FF0000 590000 190000 FFBD6C FF5400 591D00 271B00 FFFF4C FFFF00 595900 191900 88FF4C 54FF00 1D5900 142B00 4CFF4C 00FF00 005900 001900 4CFF5E 00FF19 00590D 001902 4CFF88 00FF55 00591D 001F12 4CFFB7 00FF99 005935 001912 4CC3FF 00A9FF 004152 001019 4C88FF 0055FF 001D59 000819 4C4CFF 0000FF 000059 000019 874CFF 5400FF 190064 0F0030 FF4CFF FF00FF 590059 190019 FF4C87 FF0054 59001D 220013 FF1500 993500 795100 436400 033900 005735 00547F 0000FF 00454F 2500CC 7F7F7F 202020 FF0000 BDFF2D AFED06 64FF09 108B00 00FF87 00A9FF 002AFF 3F00FF 7A00FF B21A7D 402100 FF4A00 88E106 72FF15 00FF00 3BFF26 59FF71 38FFCC 5B8AFF 3151C6 877FE9 D31DFF FF005D FF7F00 B9B000 90FF00 835D07 392B00 144C10 0D5038 15152A 16205A 693C1C A8000A DE513D D86A1C FFE126 9EE12F 67B50F 1E1E30 DCFF6B 80FFBD 9A99FF 8E66FF 404040 757575 E0FFFF A00000 350000 1AD000 074200 B9B000 3F3100 B35F00 4B1502'.split(' ').map(h => '#' + h.toLowerCase());
const LP_PAL = [[0, 0, 0, 0], [1, 28, 28, 28], [2, 124, 124, 124], [3, 255, 255, 255], [4, 255, 76, 76], [5, 255, 0, 0],
  [6, 89, 0, 0], [9, 255, 84, 0], [8, 255, 189, 108], [12, 255, 255, 76], [13, 255, 255, 0], [14, 89, 89, 0], [15, 25, 25, 0],
  [21, 0, 255, 0], [22, 0, 89, 0], [37, 0, 169, 255], [41, 76, 136, 255], [45, 0, 0, 255], [46, 0, 0, 89], [47, 0, 0, 25],
  [49, 135, 76, 255], [52, 255, 76, 255], [53, 255, 0, 255], [54, 89, 0, 89], [55, 25, 0, 25], [56, 255, 76, 135], [57, 255, 0, 84], [58, 89, 0, 29]];
/* THEME COLOURS: one entry per colour of the theme editor, in its order. Fields:
   k: key (stored in themes) · label · base: follows that colour until set · def: its own default [css, LED]
   optional: a checkbox switches it off · overlay: laid over other colours (keeps its opacity)
   divider: a line after it · section: [heading, note] above it · act: the LP MINI top-row button it colours */
const THEME_COLOURS = [
  { k: 'idle', label: 'Idle (off)' }, { k: 'idleB', label: 'Idle B' }, { k: 'keys', label: 'White keys' }, { k: 'keysB', label: 'Black keys', base: 'idleB' },
  { k: 'active', label: 'Active' }, { k: 'space', label: 'Non-interactive space' }, { k: 'pressed', label: 'Pressed' },
  { k: 'warning', label: 'Warning (REC, CLEAR)' }, { k: 'success', label: 'Success (SAVE, PLAY)' }, { k: 'playOff', label: 'PLAY passive' }, { k: 'recOff', label: 'REC passive' },
  { k: 'side', label: 'Side buttons' }, { k: 'sideOn', label: 'Side buttons active' },
  { k: 'played', label: 'Currently played note (overlay)', optional: true, overlay: true },
  { k: 'playhead', label: 'Playhead', optional: true, overlay: true },
  { k: 'column', label: 'Highlighted track column', optional: true, overlay: true, divider: true },
  // below the divider: colours that follow one of the above until you change them
  { k: 'xy', label: 'XY pad', base: 'idleB' }, { k: 'clipempty', label: 'Empty clip slots', base: 'idleB' }, { k: 'clipoff', label: 'Stopped clips', base: 'idle' },
  { k: 'tab', label: 'Tabs (SND)', base: 'keysB' }, { k: 'tabOn', label: 'Active tab', base: 'active' },
  { k: 'mute', label: 'MUTE off', base: 'idleB' }, { k: 'muteOn', label: 'MUTE on', base: 'active' }, { k: 'solo', label: 'SOLO off', base: 'idle' }, { k: 'soloOn', label: 'SOLO on', base: 'active' },
  { k: 'dim', label: 'Dimmed', base: 'idleB' }, { k: 'allKey', label: 'ALL key (SND)', base: 'dim' },
  { k: 'trackEmpty', label: 'Tracks without clips (1–8)', base: 'dim' },
  { k: 'step', label: 'Empty steps', base: 'idleB', section: ['Sequencer', 'The step editor. Until set, each follows a colour above (selected step: Active, playhead: Playhead, past the end: Non-interactive space).'] },
  { k: 'stepon', label: 'Filled steps', base: 'active' }, { k: 'stepSel', label: 'Selected step (blink)', base: 'active' },
  { k: 'seqHead', label: 'Playhead', base: 'playhead' }, { k: 'stepOut', label: 'Past the clip end', base: 'space' },
  { k: 'copied', label: 'DUP on, copied items', def: ['#ffe14a', 13], section: ['Flashing states', 'Colours that blink. SAVE blinks in Success, CLEAR in Warning, REC armed between Warning and REC passive.'] },
  { k: 'queued', label: 'Queued clips', base: 'active' }, { k: 'recDim', label: 'REC waiting (dim phase)', base: 'idleB' }, { k: 'detected', label: 'Detected notes (keytones)', def: ['#e8221b', 5] },
  { k: 'actProjects', label: 'PROJECTS', base: 'side', act: 'LOAD', section: ['LP Mini top row', 'Each action button’s own colour while it is off (on, it shows its state colour). Until set, each follows Side buttons.'] },
  { k: 'actSave', label: 'SAVE', base: 'side', act: 'SAVE' }, { k: 'actDup', label: 'DUP', base: 'side', act: 'DUP' }, { k: 'actClear', label: 'CLEAR', base: 'side', act: 'CLEAR' },
  { k: 'actUndo', label: 'UNDO', base: 'side', act: 'UNDO' }, { k: 'actSettings', label: 'SETTINGS', base: 'side', act: 'SET2' }, { k: 'actClick', label: 'CLICK', base: 'side', act: 'CLICK' }, { k: 'actTap', label: 'TAP TEMPO', base: 'side', act: 'TAP' },
];
// the lists the rest of the code reads, all made from THEME_COLOURS
const TOKENS = THEME_COLOURS.map(t => [t.k, t.label]);
const TOKEN_DIVIDER = THEME_COLOURS.find(t => t.divider).k; // a line after this one
const OPTIONAL_TOKENS = THEME_COLOURS.filter(t => t.optional).map(t => t.k); // can be switched off (tokens.offs)
const OVERLAY_TOKENS = new Set(THEME_COLOURS.filter(t => t.overlay).map(t => t.k));
const TOKEN_BASE = Object.fromEntries(THEME_COLOURS.filter(t => t.base).map(t => [t.k, t.base])); // follows another until set (also: themes saved before it existed)
const TOKEN_DEFAULT = Object.fromEntries(THEME_COLOURS.filter(t => t.def).map(t => [t.k, t.def]));
const TOKEN_SECTIONS = Object.fromEntries(THEME_COLOURS.filter(t => t.section).map(t => [t.k, t.section]));
const ACT_TOKENS = Object.fromEntries(THEME_COLOURS.filter(t => t.act).map(t => [t.k, () => fnKeys[t.act]]));
const tokOff = k => !!(theme && theme.tokens && theme.tokens.offs && theme.tokens.offs.includes(k));
const tokOf = (tokens, k) => tokens[k] || (TOKEN_BASE[k] && tokOf(tokens, TOKEN_BASE[k])) || TOKEN_DEFAULT[k] || ['#000000', 0];
const TOKEN_ROLES = { // role -> token
  pad: 'idle', keyL: 'idle', keyW: 'keys', empty: 'idle', solo: 'solo', arm: 'idle', clipoff: 'clipoff',
  clipempty: 'clipempty', // empty clip slots
  fn: 'side', fnOn: 'sideOn', // round side buttons
  keyD: 'keysB', kit: 'idleB', xy: 'xy', step: 'step', dim: 'dim', recDim: 'recDim', queuedDim: 'idleB', mute: 'mute', allDim: 'dim', allKey: 'allKey',
  sel: 'active', hot: 'active', stepon: 'stepon', fnDown: 'active', queued: 'queued',
  rec: 'warning', warning: 'warning', // REC on, recording clips, CLEAR on
  success: 'success', // SAVE waiting for a slot
  tab: 'tab', tabOn: 'tabOn', trackEmpty: 'trackEmpty', muteOn: 'muteOn', soloOn: 'soloOn', copied: 'copied', detected: 'detected', playOff: 'playOff', recOff: 'recOff',
  bright: 'pressed', press: 'pressed', stepout: 'stepOut', seqHead: 'seqHead', stepSel: 'stepSel', emptyCur: 'column', playhead: 'playhead',
};
const MONO_TOKENS = {
  idle: ['#808080', 2], idleB: ['#404040', 1], keys: ['#808080', 2], active: ['#bfbfbf', 3], space: ['#1e1e1e', 0],
  pressed: ['#ffffff', 3], played: ['rgba(255, 255, 255, 0.2)', 0], playhead: ['rgba(255, 255, 255, 0.75)', 3], column: ['rgba(255, 255, 255, 0.1)', 1], warning: ['#e8221b', 5], success: ['#2fbf4f', 21], tint: ['rgba(255, 0, 255, 0.5)', 0],
};
const ledDimHue = i => i <= 3 ? 1 : i >= 4 && i <= 59 ? i - ((i - 4) % 4) + 2 : i;
function tokenTheme(name, tokens) {
  if (!tokens.playhead) { // themes saved before the playhead colour: the played-note colour at 75 %
    const m = /rgba?\(([^)]+)\)/.exec(tokens.played[0]), v = m ? m[1].split(',').map(Number) : [255, 255, 255];
    tokens.playhead = [`rgba(${v[0]}, ${v[1]}, ${v[2]}, 0.75)`, 3];
  }
  if (!tokens.warning) tokens.warning = ['#e8221b', 5]; // themes saved before the warning colour: red
  if (!tokens.success) tokens.success = ['#2fbf4f', 21]; // … and before the success colour: green
  if (!tokens.keys) tokens.keys = [...tokens.idle]; // … and before the white-keys colour: same as idle
  const dimOf = (col, i) => { const m = /^#?([0-9a-f]{6})/i.exec(col), n = m ? parseInt(m[1], 16) : 0; // 32 % of the colour over black
    return ['#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * .32).toString(16).padStart(2, '0')).join(''), ledDimHue(i)]; };
  if (!tokens.playOff) tokens.playOff = dimOf(tokens.success[0], tokens.success[1]); // … and before PLAY / REC passive: dimmed green / red
  if (!tokens.recOff) tokens.recOff = dimOf(tokens.warning[0], tokens.warning[1]);
  // side buttons got their own colours in v2.36 (before: idle B / active with a tint laid over them)
  const mixTint = base => {
    const tint = tokens.tint ? rgbaOf(tokens.tint[0]) : null, bm = /^#?([0-9a-f]{6})/i.exec(base[0]);
    if (!tint || !bm || tint[3] < .02) return [...base];
    const n = parseInt(bm[1], 16), mix = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (tint[i] - v) * tint[3]));
    const hex = '#' + mix.map(v => v.toString(16).padStart(2, '0')).join('');
    let best = 0, bd = Infinity; // nearest of the whole LED palette
    LP_PAL_FULL.forEach((h, i) => { const q = parseInt(h.slice(1), 16), d = ((q >> 16) - mix[0]) ** 2 + (((q >> 8) & 255) - mix[1]) ** 2 + ((q & 255) - mix[2]) ** 2; if (d < bd) { bd = d; best = i; } });
    return [hex, best];
  };
  if (!tokens.side) tokens.side = mixTint(tokens.idleB.length ? tokens.idleB : ['#404040', 1]);
  if (!tokens.sideOn) tokens.sideOn = mixTint(tokens.active);
  const t = { name, tokens, noteBoost: true };
  Object.entries(TOKEN_ROLES).forEach(([role, tk]) => { t[role] = [...tokOf(tokens, tk)]; });
  t.queuedDim = [null, tokens.idleB[1]];
  const offs = tokens.offs || [], pl = offs.includes('played') ? 'transparent' : tokens.played[0];
  t.vars = { '--note-own': pl, '--note-other': pl, '--pulse': pl, '--pulse-sel': pl, '--off-edge': 'transparent', '--rec-dim-ink': '#f2f2f2',
    '--colhl': offs.includes('column') ? 'transparent' : tokens.column[0], // laid over the cells of the selected track's column
    '--roundtint': 'transparent', // (side buttons have their own colours now)
    '--page': tokens.space[0] }; // non-interactive space = the page behind the grid
  return t;
}
THEMES.mono = tokenTheme('Mono (white levels)', MONO_TOKENS);
// Mono · LP contrast: the Launchpad only has off / dim / bright greys (its mid grey
// looks almost white), so the states get LED colours that stay apart: idle B dim white, idle dim blue,
// active white, pressed yellow, playhead and played notes magenta, the track column faint blue.
// The screen shows the same colours as the LEDs (lifted a little where the LED looks brighter than its RGB value).
THEMES.monoLP = tokenTheme('Mono \u00b7 LP contrast', {
  idle: ['#2b3a8f', 46], idleB: ['#4a4a4a', 1], keys: ['#7a7a7a', 2], active: ['#ececec', 3], space: ['#1e1e1e', 0], pressed: ['#ffe600', 13],
  played: ['rgba(255, 76, 255, 0.4)', 52], playhead: ['rgba(255, 0, 255, 0.8)', 53], column: ['rgba(80, 110, 255, 0.18)', 47],
  warning: ['#e8221b', 5], success: ['#2fbf4f', 21], tint: ['rgba(255, 0, 255, 0.5)', 0],
});
// LP grid: the default theme (made in the theme editor from Mono · LP contrast)
THEMES.lpgrid = tokenTheme('LP grid (default)', {
  idle: ['#2b3a8f', 46], idleB: ['#4a4a4a', 1], keys: ['#1e1e1e', 1], keysB: ['#ffffff', 3], active: ['#ececec', 3], space: ['#1e1e1e', 0], pressed: ['#ffe600', 13],
  warning: ['#ff0000', 5], success: ['#54ff00', 17], playOff: ['#001900', 23], recOff: ['#190000', 7], side: ['#a525a5', 82], sideOn: ['#ffff00', 13],
  played: ['rgba(255, 76, 255, 0.4)', 52], playhead: ['rgba(255, 0, 255, 0.8)', 53], column: ['rgba(80, 110, 255, 0.18)', 47],
  xy: ['#4a4a4a', 1], clipempty: ['#4a4a4a', 1], clipoff: ['#2b3a8f', 46], tab: ['#ffffff', 3], tabOn: ['#ffff00', 13],
  mute: ['#000019', 47], muteOn: ['#ececec', 3], solo: ['#191900', 15], soloOn: ['#ffff00', 13], dim: ['#4a4a4a', 1], allKey: ['#4a4a4a', 1], trackEmpty: ['#4a4a4a', 1],
  step: ['#000019', 47], stepon: ['#ffffff', 3], stepSel: ['#ececec', 3], seqHead: ['rgba(255, 0, 255, 0.8)', 53], stepOut: ['#1e1e1e', 0],
  copied: ['#ffe14a', 13], queued: ['#ececec', 3], recDim: ['#4a4a4a', 1], detected: ['#e8221b', 5],
  actProjects: ['#590059', 54], actSave: ['#142b00', 19], actDup: ['#591d00', 10], actClear: ['#190000', 7], actUndo: ['#190019', 55], actSettings: ['#004152', 38], actClick: ['#1e1e1e', 1], actTap: ['#1e1e1e', 1],
  offs: ['column'],
});
const DEFAULT_THEME = 'lpgrid'; // new installs, and a saved theme that no longer exists
// which CSS variables each role paints (inks are worked out from the colour's lightness)
const ROLE_VARS = {
  pad: ['--pad'], keyL: ['--key-light'], keyW: ['--keywhite'], kit: ['--kit'], xy: ['--xy'], step: ['--step'], stepon: ['--stepon'], stepout: ['--stepout'], seqHead: ['--seq-head'], stepSel: ['--step-sel'], playhead: ['--playhead'], warning: ['--warning'], success: ['--success'], playOff: ['--play-off'], recOff: ['--rec-off'], tab: ['--tab'], tabOn: ['--tab-on'], clipempty: ['--clipempty'], clipoff: ['--clipoff'], keyD: ['--key-dark'], empty: ['--empty'], emptyCur: ['--empty-cur'], dim: ['--dim'],
  sel: ['--sel'], hot: ['--hot'], fn: ['--fn', '--nav', '--track', '--mode'], fnDown: ['--fn-down', '--nav-down'],
  fnOn: ['--fn-on', '--track-on', '--mode-on'], bright: ['--mode-bright'], trackEmpty: ['--track-empty'],
  // shared roles, only when a theme sets its own
  rec: ['--rec'], recDim: ['--rec-dim'], queued: ['--queued'], mute: ['--mute-off'], muteOn: ['--mute-on'],
  solo: ['--solo-off'], soloOn: ['--solo-on'], arm: ['--arm-off'], copied: ['--copied'], detected: ['--kt-det'], allDim: ['--all-dim'], allKey: ['--all-key'], press: ['--press', '--pad-down'],
};
const INK_OF = { '--pad': '--pad-ink', '--key-light': '--key-light-ink', '--keywhite': '--keywhite-ink', '--kit': '--kit-ink', '--xy': '--xy-ink', '--step': '--step-ink', '--stepon': '--stepon-ink', '--playhead': '--playhead-ink', '--seq-head': '--seq-head-ink', '--step-sel': '--step-sel-ink', '--warning': '--warning-ink', '--success': '--success-ink', '--play-off': '--play-off-ink', '--rec-off': '--rec-off-ink', '--tab': '--tab-ink', '--tab-on': '--tab-on-ink', '--clipoff': '--clipoff-ink', '--key-dark': '--key-dark-ink', '--dim': '--dim-ink', '--sel': '--sel-ink',
  '--hot': '--hot-ink', '--fn': '--fn-ink', '--nav': '--nav-ink', '--track': '--track-ink', '--track-empty': '--track-empty-ink', '--mode': '--mode-ink',
  '--fn-on': '--fn-on-ink', '--track-on': '--track-on-ink', '--mode-on': '--mode-on-ink', '--mode-bright': '--mode-bright-ink',
  '--rec': '--rec-ink', '--rec-dim': '--rec-dim-ink', '--mute-off': '--mute-off-ink', '--mute-on': '--mute-on-ink',
  '--solo-off': '--solo-off-ink', '--solo-on': '--solo-on-ink', '--arm-off': '--arm-off-ink', '--copied': '--copied-ink', '--kt-det': '--kt-det-ink',
  '--all-dim': '--all-dim-ink', '--all-key': '--all-key-ink', '--press': '--press-ink', '--pad-down': '--pad-down-ink' };
const themeVars = new Set();
function inkFor(col) {
  const m = /^rgba?\(([^)]+)\)/.exec(col), n = m ? 0 : parseInt(col.slice(1, 7), 16);
  const [r, g, b] = m ? m[1].split(',').map(Number) : [n >> 16, (n >> 8) & 255, n & 255];
  return (.2126 * r + .7152 * g + .0722 * b) / 255 > .55 ? '#141414' : '#f2f2f2';
}
if (prefs.customTheme && prefs.customTheme.tokens) {
  try {
    THEMES.custom = tokenTheme(prefs.customTheme.name, prefs.customTheme.tokens); // your edited theme
    const b = prefs.customTheme.base; // colours added later: their reset value = what they started as (if they have one)
    if (b) TOKENS.forEach(([k]) => { const v = prefs.customTheme.tokens[k]; if (!b[k] && Array.isArray(v)) b[k] = [...v]; });
  } catch (e) { // a theme that can't be read must never stop the app from starting
    console.error('Custom theme ignored:', e);
    delete THEMES.custom; if (prefs.theme === 'custom') prefs.theme = 'mono';
  }
}
let theme = THEMES[prefs.theme] || THEMES[DEFAULT_THEME];
function applyTheme(id) {
  theme = THEMES[id] || THEMES[DEFAULT_THEME];
  const st = document.documentElement.style;
  themeVars.forEach(v => st.removeProperty(v)); themeVars.clear();
  if (theme.css !== false) Object.entries(ROLE_VARS).forEach(([role, vars]) => {
    const col = theme[role] && theme[role][0];
    if (!col) return;
    vars.forEach(v => {
      st.setProperty(v, col); themeVars.add(v);
      if (INK_OF[v]) { st.setProperty(INK_OF[v], inkFor(col)); themeVars.add(INK_OF[v]); }
    });
  });
  Object.entries(theme.vars || {}).forEach(([v, val]) => { st.setProperty(v, val); themeVars.add(v); }); // overlays etc.
  actColors();
  lpLeds.clear(); // repaint the Launchpad
}
// LP MINI top-row action colours (only those you set; the rest keep the side-button colour)
function actColors() {
  Object.entries(ACT_TOKENS).forEach(([k, get]) => {
    const b = get(); if (!b) return;
    const v = theme.tokens && theme.tokens[k];
    b.classList.toggle('actc', !!v); b._act = v ? v[1] : null;
    if (v) { b.style.setProperty('--actbg', v[0]); b.style.setProperty('--actink', inkFor(v[0])); }
    else { b.style.removeProperty('--actbg'); b.style.removeProperty('--actink'); }
  });
}
const ROLE_FALLBACK = { trackEmpty: 'dim', seqHead: 'playhead', stepSel: 'sel', tab: 'keyD', tabOn: 'sel', keyW: 'keyL', kit: 'keyL', xy: 'pad', step: 'pad', stepon: 'keyD', playhead: 'sel', warning: 'rec', clipempty: 'empty', clipoff: 'keyD' }; // stepout has none: off // roles a theme may leave out
const led = role => { for (let r = role, k = 0; r && k < 4; r = ROLE_FALLBACK[r], k++) { const v = theme[r] || SHARED_ROLES[r]; if (v && v[1] !== undefined) return v[1]; } return 0; };
const ledFaint = i => i <= 0 ? 0 : i <= 3 ? 1 : i - ((i - 4) % 4) + 3; // the same hue's faint step
const PAD_ROLE = { selpage: 'bright', tab: 'tab', tabon: 'tabOn', hilite: 'press', light: 'keyL', keywhite: 'keyW', kit: 'kit', xy: 'xy', stepon: 'stepon', stepout: 'stepout', step: 'step', playhead: 'playhead', seqhead: 'seqHead', stepsel: 'stepSel', clipempty: 'clipempty', clipoff: 'clipoff', dark: 'keyD', muteoff: 'mute', muteon: 'muteOn', solooff: 'solo', soloon: 'soloOn', copied: 'copied', meterlo: 'meterLo', metermid: 'meterMid', meterhi: 'meterHi',
  armon: 'rec', armoff: 'arm', alldim: 'allDim', allkey: 'allKey', dim: 'dim', empty: 'empty', emptycur: 'emptyCur', sel: 'sel', hot: 'hot', rec: 'rec' };
// the LED colour of one on-screen button, from what it means (not from its pixels)
// Original theme: nearest Launchpad palette colour to the button's screen colour
function lpNearest(el) {
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || +cs.opacity < .3) return 0;
  const m = cs.backgroundColor.match(/[\d.]+/g);
  if (!m) return 0;
  const [r, g, b, a = 1] = m.map(Number);
  if (+a < .2) return 0;
  let best = 0, bd = Infinity;
  LP_PAL.forEach(([i, pr, pg, pb]) => { const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}
function lpColor(el) {
  if (el._learnLed !== undefined) return el._learnLed; // MIDI learn: rainbow / confirmation flash
  const cl = el.classList, root = document.documentElement.classList;
  if (theme.match) return (cl.contains('gap') || cl.contains('off') || (cl.contains('spare') && labelOf(el).trim().length <= 1)) ? 0 : lpNearest(el);
  if (cl.contains('pad')) {
    if (cl.contains('gap') || cl.contains('off') || cl.contains('octkey')) return 0;
    if (cl.contains('pasted')) return led('copied');
    if (cl.contains('colhl') && cl.contains('clipempty')) return led('emptyCur');
    if (cl.contains('ktdet')) return root.contains('blinkon') ? led('detected') : ledDimHue(led('detected')); // a note keytones hears: blinks (over a pressed note too)
    if (cl.contains('down')) return root.contains('clearing') ? led('warning') : root.contains('duping') ? led('copied') : led('press');
    if (theme.tokens && theme.tokens.played && theme.tokens.played[1] && (cl.contains('nhit') || cl.contains('ohit') || cl.contains('hit')))
      return theme.tokens.played[1]; // a theme with its own LED colour for played notes
    if (theme.noteBoost && (cl.contains('nhit') || cl.contains('ohit') || cl.contains('hit'))) { // played note: one grey step brighter than its state
      const base = lpColor(Object.assign(document.createElement('div'), { className: el.className.replace(/\b[no]?hit\b/g, '') }));
      return [1, 2, 3, 3][base] ?? base;
    }
    if (cl.contains('nhit')) return led('noteOwn');
    if (cl.contains('ohit')) return led('noteOther');
    let v;
    if (cl.contains('recwait')) v = root.contains('blinkon') ? led('rec') : led('recDim');
    else if (cl.contains('queued')) v = root.contains('blinkon') ? led('queued') : led('queuedDim');
    else v = led(Object.keys(PAD_ROLE).find(k => cl.contains(k)) ? PAD_ROLE[Object.keys(PAD_ROLE).find(k => cl.contains(k))] : 'pad');
    return cl.contains('faded') ? ledFaint(v) : v;
  }
  if (cl.contains('spare') && labelOf(el).trim().length <= 1) return 0; // E, F, G: no function
  const on = el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true';
  if (cl.contains('recarm')) return root.contains('blinkon') ? led('rec') : theme.recOff ? led('recOff') : ledDimHue(led('rec')); // armed: blinks
  if (cl.contains('rec') && on) return led('rec');
  if (cl.contains('warn') && on) return led('warning');
  if (cl.contains('recplay')) return root.contains('recflash') ? led('rec') : led('recDim');
  if (cl.contains('dupkey') && on) return led('copied');
  if (cl.contains('ok') && on) return led('success');
  if (cl.contains('playkey')) return theme.playOff ? led('playOff') : ledDimHue(led('success')); // PLAY stopped: dim green
  if (cl.contains('rec')) return theme.recOff ? led('recOff') : ledDimHue(led('rec'));          // REC off: dim red
  if (cl.contains('actc') && !on && !cl.contains('down') && !cl.contains('beat') && !cl.contains('hit') && el._act != null) return el._act; // LP MINI top row: its own colour
  if (cl.contains('noclips') && !on && !cl.contains('down') && !cl.contains('hit')) return led('trackEmpty'); // a track without clips: dimmed
  // the button's state (by meaning, not by its pixels, so short flashes like the TAP beat always show)
  const role = cl.contains('down') ? 'press' : on ? (cl.contains('bright') ? 'bright' : 'fnOn')
    : cl.contains('beat') || cl.contains('hit') ? 'fnDown' : cl.contains('settings') ? 'bright' : 'fn';
  // side-buttons tint: the LED shows the state colour with the tint mixed in (nearest palette colour)
  const tint = roundTint();
  if (tint) {
    const css = theme[role] && theme[role][0];
    const [r, g, b] = css ? cssRGBA(css) : rgbaOf(getComputedStyle(el).backgroundColor), a = tint[3];
    const mix = [r + (tint[0] - r) * a, g + (tint[1] - g) * a, b + (tint[2] - b) * a];
    let best = 0, bd = Infinity;
    LP_PAL.forEach(([i, pr, pg, pb]) => { const d = (mix[0] - pr) ** 2 + (mix[1] - pg) ** 2 + (mix[2] - pb) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  }
  return led(role);
}
// a palette colour's dim step in the same hue (greys: dim grey)
// '#rrggbb' or 'rgba(...)' -> [r, g, b, a]
function cssRGBA(v) {
  if (v[0] === '#') { const n = parseInt(v.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  return rgbaOf(v);
}
// the side-buttons tint as [r, g, b, a] (0–255, alpha 0–1), or null when there is none
let tintCache; // read once per LED update: reading styles while the Launchpad's page is drawn would start colour fades on screen
function roundTint() {
  if (tintCache !== undefined) return tintCache;
  const v = getComputedStyle(document.documentElement).getPropertyValue('--roundtint').trim();
  if (!v) return null;
  let c;
  if (v[0] === '#') { const n = parseInt(v.slice(1, 7), 16); c = [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  else c = rgbaOf(v);
  return c[3] > .02 ? c : null;
}
function lpPaint() {
  if (!lpOut || lpTesting) return;
  try {
    let cols = null;
    if (lpView) { // SPLIT VIEWS: read the LEDs from the Launchpad's own page
      cols = new Map();
      tintCache = roundTint(); // (no style reads while the Launchpad's page is in the grid)
      try { inLP(() => { render(); lpByHw.forEach((el, id) => cols.set(id, lpColor(el))); }); } finally { tintCache = undefined; }
      render();
    }
    lpByHw.forEach((el, id) => {
      const col = cols ? cols.get(id) : lpColor(el);
      if (lpLeds.get(id) === col) return;
      lpLeds.set(id, col);
      lpOut.send([lpIsPad(id) ? 0x90 : 0xb0, id, lpDimmed(col)]);
      lpDiag.sent++;
    });
  } catch (e) { if (lpDiag.err !== e.message) { lpDiag.err = e.message; ioLpDiag(); } lpLeds.clear(); } // keep trying
}
setInterval(lpPaint, 50);
// a pressed / released button's LED goes out at once (the 50 ms repaint does the rest)
function lpPaintEl(el) {
  if (!lpOut || lpTesting || lpView || !el || !el._hw) return;
  try { const col = lpColor(el); if (lpLeds.get(el._hw) === col) return; lpLeds.set(el._hw, col); lpOut.send([lpIsPad(el._hw) ? 0x90 : 0xb0, el._hw, lpDimmed(col)]); lpDiag.sent++; } catch (e) {}
}
setTimeout(() => { if (prefs.splitViews) syncSplit(); }, 0);
addEventListener('pagehide', () => { if (lpOut) try { lpByHw.forEach((el, id) => lpOut.send([lpIsPad(id) ? 0x90 : 0xb0, id, 0])); } catch (e) {} });

/* ---------- the screen's side of the engine's UI hooks (see UI in 04-audio.js) ---------- */
// Short flash on the track button whenever one of its notes sounds
function flashTrack(ti, t, live) {
  if (!prefs.flash) return;
  const anySolo = S.tracks.some(x => x.solo), tr = S.tracks[ti];
  if (!live && (anySolo ? !tr.solo : tr.mute)) return; // solo wins over mute; live playing always shows
  setTimeout(() => {
    // the track button and, on CLIPS, the pad of the clip that is playing pulse together
    [trackButtons[ti], clipPadFor(ti)].forEach(b => {
      if (!b) return;
      b.classList.add('hit');
      clearTimeout(b._hitT);
      b._hitT = setTimeout(() => b.classList.remove('hit'), 80);
    });
  }, Math.max(0, (t - AC.currentTime) * 1000));
}
// the pad showing track ti's active clip on the CLIPS page (or its step-edit preview rows), if it is on screen
function clipPadFor(ti) {
  if (activeMode !== 2 || onOverlay()) return null;
  const tr = S.tracks[ti], slot = tr.active;
  if (slot < 0 || tr.stopped || !tr.clips[slot]) return null;
  // the pad row that shows this slot (CLIPS: wherever clipRow puts it; step edit: the two preview rows)
  for (let r = LY().topRow; r < (page2 ? 2 : 8); r++) { const k = clipRow(r); if (k >= 0 && k < CLIP_SLOTS && k + clipOff === slot) return pads[r] && pads[r][ti]; }
  return null;
}
// KEYS page: pulse the pads of each note that sounds — the selected track in pink, other tracks in blue
function flashNote(ti, note, t, live) {
  if (tokOff('played')) return; // theme: played-note colour switched off
  if (lpView && inLpView) return; // SPLIT VIEWS: note flashes follow the screen's page only
  const own = ti === curTrack;
  if (own ? !prefs.keyFlash : !prefs.otherNotes) return;
  const anySolo = S.tracks.some(x => x.solo), tr = S.tracks[ti];
  if (!live && (anySolo ? !tr.solo : tr.mute)) return; // solo wins over mute; live playing always shows
  setTimeout(() => {
    // KEYS page and the step editor's keyboard show the notes as they sound
    if (!(activeMode === 3 || activeMode === 2) || onOverlay()) return;
    const cls = ti === curTrack ? 'nhit' : 'ohit';
    padsForNote(note).forEach(p => {
      p.classList.add(cls);
      clearTimeout(p['_' + cls]);
      p['_' + cls] = setTimeout(() => p.classList.remove(cls), 90);
    });
  }, Math.max(0, (t - AC.currentTime) * 1000));
}
Object.assign(UI, {
  played(ti, note, t, live) { flashTrack(ti, t, live); flashNote(ti, note, t, live); },
  transport(isPlaying) { if (!isPlaying) freeBlink(); syncFnKeys(); render(); },
  stepShown() { if (activeMode === 2) renderPads(); },
  autoChanged(ti, kind) {
    if (kind === 'loop') { if (ti === curTrack && activeMode === 2 && page2) setTimeout(renderPads, 0); }
    else if (kind === 'sound') { if (ti === curTrack && activeMode === 1 && !onOverlay()) setTimeout(() => { renderPads(); renderScreen(); }, 0); }
    else if (kind === 'vol') { if (activeMode === 4 && !settings && !appSettings) renderPads(); }
    else if (activeMode === 0 && !settings && !appSettings) renderPads();
  },
  message(text) { say(text); },
});

/* ---------- MIX page 2: live level meters, one column per track ----------
   Each track's level after its fader (peak, in dB): 8 pads = -48 … 0 dB, green / yellow / red from the bottom,
   with a peak-hold pad for 1.2 s. Redrawn about 30 times a second while the page shows (the Launchpad follows). */
const meterLvl = new Array(8).fill(0), meterPeak = new Array(8).fill(0), meterPeakT = new Array(8).fill(0);
let meterBuf = null, meterLastT = 0;
function meterFrame(now) {
  requestAnimationFrame(meterFrame);
  if (!(activeMode === 4 && page2 && !onOverlay()) || now - meterLastT < 33) return;
  const dt = meterLastT ? Math.min(.2, (now - meterLastT) / 1000) : 0; meterLastT = now;
  for (let i = 0; i < 8; i++) {
    let pk = 0;
    const m = AC && bus[i] && bus[i].meter;
    if (m) { meterBuf ||= new Float32Array(m.fftSize); m.getFloatTimeDomainData(meterBuf); for (let k = 0; k < meterBuf.length; k++) { const v = Math.abs(meterBuf[k]); if (v > pk) pk = v; } }
    const db = pk > 0 ? 20 * Math.log10(pk) : -99, lv = Math.max(0, Math.min(8, (db + 48) / 6)); // 0 = silent, 8 = 0 dB
    meterLvl[i] = lv >= meterLvl[i] ? lv : Math.max(lv, meterLvl[i] - 20 / 6 * dt); // falls 20 dB a second
    if (lv >= meterPeak[i] || now - meterPeakT[i] > 1200) { meterPeak[i] = lv; meterPeakT[i] = now; }
  }
  renderPads();
}
requestAnimationFrame(meterFrame);
function meterDesc(r, c) {
  const lv = fadeLvl(r, 7, 7); // 0 = bottom pad
  if (lv < 0) return { tone: 'off' };
  const t = S.tracks[c], silent = anySoloed() ? !t.solo : t.mute;
  const pos = lv + 1; // 1 (bottom, -48 dB) \u2026 8 (top, 0 dB); fadeLvl spreads them over LP MINI's 7 rows too
  const tone = pos > 7 ? 'meterhi' : pos > 5 ? 'metermid' : 'meterlo';
  const on = meterLvl[c] >= pos - .5, peak = !on && Math.round(meterPeak[c]) === Math.round(pos) && meterPeak[c] > .5;
  const label = lv === 0 ? `${c + 1}` : '';
  return { label, tone: on || peak ? tone : 'empty', faded: silent || peak };
}

/* detected notes (keytones) on the keys on show. A full keyboard (KEYS piano, fret) marks the exact note; a one-octave
   keyboard (SND, CLIPS, the step editor, KEYS on kit / loop tracks) marks the note in whatever octave it is heard.
   Drum, slice and other pads are never marked. */
function ktDetected(r, c) {
  if (!ktNotes.size || onOverlay() || xyPad) return false;
  const tr = S.tracks[curTrack];
  if (isLoopTrack(tr)) return false; // loops: slice pads, no keyboard
  let n = null, oneOct = false;
  if (activeMode === 3) { if (kitKeys()) { if (r < 6) return false; oneOct = true; } n = keysNote(r, c); }
  else if (activeMode === 2 && !page2) { if (r < 6) return false; n = clipsKeyNote(r, c); oneOct = true; }
  else if (activeMode === 2 && page2) {
    if (tr.loop >= 0 && loopSlots[tr.loop]) return false;
    const L = stepLayout(tr.clips[tr.active]);
    if (r < L.kbStart || oneNotePad(tr, L, r, c)) return false;
    n = pianoNote(r - L.kbStart, c, L.pairs, L.base); oneOct = L.pairs === 1;
  }
  else if (activeMode === 1 && !page2) { if (r < 6 || isAllPad(r, c) || isLoopTrack(tr) || octKey(r, c)) return false; n = miniKey(r, c); oneOct = true; }
  if (n === null || n === undefined) return false;
  if (!oneOct) return ktNotes.has(n);
  const pc = ((n % 12) + 12) % 12;
  for (const m of ktNotes) if (((m % 12) + 12) % 12 === pc) return true;
  return false;
}
