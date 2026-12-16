/* ---------- Audio & MIDI settings (I/O button in the top bar): a normal dialog, not on the grid ---------- */
// ioDoc: the document the Settings panel lives in (inside keytones it moves into keytones' own sidebar, see the end)
let ioDoc = document, ioMoved = false, ioKeepPanel = false;
const ioDlg = document.getElementById('ioDlg'), $io = id => ioDoc.getElementById(id) || document.getElementById(id);
function ioSelect(sel, opts, value) { // opts: [[value, label]]
  sel.replaceChildren(...opts.map(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; return o; }));
  sel.value = opts.some(([v]) => v === value) ? value : opts[0][0];
}
async function ioAudio() {
  const sel = $io('ioAudioOut'), note = $io('ioAudioNote');
  const canPick = 'setSinkId' in AudioContext.prototype;
  let outs = [];
  try { outs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); } catch (e) {}
  const opts = [['', 'System default'], ...outs.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => [d.deviceId, d.label || `Output ${i + 1}`])];
  ioSelect(sel, opts, prefs.audioOut || '');
  let ins = [];
  try { ins = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch (e) {}
  ioSelect($io('ioAudioIn'), [['__out', 'What I hear (resample the app\u2019s output)'], ['', 'System default input'], ...ins.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => [d.deviceId, d.label || `Input ${i + 1}`])], prefs.audioIn || '');
  sel.disabled = !canPick;
  const unnamed = outs.some(d => d.deviceId && !d.label);
  $io('ioNames').hidden = !canPick || !unnamed;
  note.textContent = !canPick ? 'This browser can only play through the system output (Chrome and Edge can pick one).'
    : unnamed ? 'Device names are hidden until you allow the microphone once (nothing is recorded).' : '';
}
function ioLat() {
  const v = prefs.recOffset || 0, out = AC ? Math.round(((AC.outputLatency || AC.baseLatency) || 0) * 1000) : null;
  $io('ioRecOff').value = v; $io('ioRecOffV').textContent = `${v > 0 ? '+' : ''}${v} ms`;
  $io('ioLatNote').textContent = `Notes you record are moved back by the time the sound takes to reach you${out !== null ? ` (now ${out} ms)` : ''}, plus this offset. Raise it if they still land late, lower it if early.`;
}
$io('ioRecOff').addEventListener('input', e => { prefs.recOffset = +e.target.value; savePrefs(); ioLat(); });
function ioRefresh() {
  ioLat(); ioDiag(); ioLearn();
  if (!ioDlg.open) return;
  const st = { idle: 'MIDI is off.', asking: 'Waiting for permission\u2026', ok: 'MIDI is on.', unavailable: 'MIDI isn\u2019t available here (try Chrome or Edge, or the GitHub Pages version).' }[midiStatus];
  $io('ioMidiState').textContent = st;
  $io('ioMidiOn').hidden = midiStatus === 'ok' || midiStatus === 'asking';
  const roles = [['lp', 'Launchpad (grid)'], ['midi', 'MIDI (M1\u2013M4)'], ['off', 'Ignore']];
  const ins = [];
  if (midiAccess) midiAccess.inputs.forEach(inp => { if (inp.state !== 'disconnected') ins.push(inp.name || 'MIDI in'); });
  $io('ioIns').replaceChildren(...ins.map(name => {
    const row = document.createElement('label'); row.className = 'row';
    const t = document.createElement('span'); t.textContent = name; t.title = name;
    const sel = document.createElement('select');
    const auto = !(prefs.midiRoles || {})[name] && lpSkip(name) ? 'off' : roleFor(name);
    ioSelect(sel, roles, auto);
    sel.addEventListener('change', () => {
      prefs.midiRoles = { ...(prefs.midiRoles || {}), [name]: sel.value }; savePrefs();
      if (midiAccess) refreshMidiInputs(midiAccess);
    });
    row.append(t, sel); return row;
  }));
  // M1\u2013M4: each slot's source (any input not used as the Launchpad grid); a pick shows under M# on the MIDI page
  const srcs = ins.filter(n => roleFor(n) === 'midi');
  $io('ioSlots').replaceChildren(...MIDI_SLOTS.map((sl, i) => {
    const row = document.createElement('label'); row.className = 'row';
    const t = document.createElement('span'); t.textContent = sl.label;
    const sel = document.createElement('select'), cur = midiSlotSrc(i);
    const opts = [['', sl.re ? 'Auto (by name)' : 'None'], ...srcs.map(n => [n, n])];
    if (cur && !srcs.includes(cur)) opts.push([cur, `${cur} (not connected)`]);
    ioSelect(sel, opts, cur);
    sel.addEventListener('change', () => {
      const s = [0, 1, 2, 3].map(k => midiSlotSrc(k)); s[i] = sel.value; prefs.midiSlots = s; savePrefs();
      if (midiAccess) refreshMidiInputs(midiAccess); else if (midiPage) render();
    });
    row.append(t, sel); return row;
  }));
  const outs = midiOutputs.map(o => o.name);
  ioSelect($io('ioLpOut'), [['', 'Automatic'], ...outs.map(n => [n, n]), ['off', 'Off']], prefs.lpOut || '');
  $io('ioOuts').replaceChildren(...S.tracks.map((t, i) => {
    const row = document.createElement('label'); row.className = 'row';
    const name = document.createElement('span'); name.textContent = `${labelOf(trackButtons[i])} \u00b7 ${instName(t)}`;
    const sel = document.createElement('select');
    ioSelect(sel, [['', 'No MIDI out'], ...outs.map(n => [n, n])], t.midiOut || '');
    sel.addEventListener('change', () => { t.midiOut = sel.value || null; if (midiPage) render(); });
    row.append(name, sel); return row;
  }));
  ioLpDiag();
  $io('ioClockOut').checked = !!prefs.clockOut;
  $io('ioClockIn').checked = !!prefs.clockIn;
  $io('ioOtherNotes').checked = !!prefs.otherNotes;
}
// the Launchpad status lines only (updated on every press without rebuilding the lists)
function ioLpDiag() {
  if (!ioDlg.open) return;
  const sysex = !!(midiAccess && midiAccess.sysexEnabled);
  $io('ioLpDiag').innerText = !lpOut ? 'No Launchpad output found.' : [
    `Sending to: ${lpOut.name} (${lpMk3 ? 'MK3 numbering' : 'Pro 2015 numbering'})`,
    `Programmer mode: ${lpDiag.prog === 'sent' ? 'switched on by the app' : sysex ? 'not sent' : 'set it on the Launchpad (this browser didn\u2019t allow SysEx)'}`,
    `LED messages sent: ${lpDiag.sent}${lpDiag.err ? ' \u00b7 error: ' + lpDiag.err : ''}`,
    `Last Launchpad press: ${lpDiag.last || 'none yet'}`,
    ...(lpDiag.log.length ? ['Recent messages (newest first):', ...lpDiag.log] : []),
  ].join('\n');
  $io('ioLpTest').disabled = !lpOut;
  $io('ioLpProg').disabled = !lpOut || !sysex;
}
startMidi(); // MIDI is on from the start (Chrome may ask once for permission)
['appVer', 'appVer2'].forEach(id => { const e = document.getElementById(id); if (e) e.textContent = APP_VERSION; });
/* ---------- KEYTONES (umilan/keytones, embedded as keytones.html) ----------
   Tap the version number = show / hide the keytones screen. Grid settings pick its detection algorithm;
   the notes it detects light up on the KEYS page. It only runs (and only opens the mic) while its screen
   is open or an algorithm is picked. Inside LP grid it leaves MIDI alone. */
// HOSTED: LP grid running inside keytones (its LP view). Keytones does the detection and owns the settings
// panel's KEYTONES tab; LP grid gets the detected notes from it and sends it the algorithm picked in grid settings.
const KT_HOSTED = (() => { try { return window.parent !== window && !!window.parent.KT_HOST; } catch (e) { return false; } })();
const toHost = m => { if (KT_HOSTED) window.parent.postMessage(m, '*'); };
const ktVoices = new Map(); // notes keytones is playing here: 'track:note' \u2192 voice
let ktFrame = null, ktUI = false, ktReady = false, ktNotes = new Set(), ktSet = false; // ktSet: Settings > KEYTONES tab open
// Settings tabs: LP GRID (this app) \u00b7 KEYTONES (its settings, shown in the same place) \u00b7 AUDIO \u00b7 MIDI (both apps', merged).
// A section of LP grid's panel belongs to the tab in its data-tab (none = LP GRID); a filter text searches every tab.
let ioCurTab = 'lp';
function ioTabSections() {
  const q = $io('ioFind') && $io('ioFind').value.trim();
  ioDoc.querySelectorAll('#ioMain > section').forEach(sec => sec.classList.toggle('io-offtab', !q && (sec.dataset.tab || 'lp') !== ioCurTab));
  ioMarkFirst();
}
function ioMarkFirst() { let first = true; ioDoc.querySelectorAll('#ioMain > section').forEach(sec => { const on = !sec.classList.contains('io-offtab') && !sec.classList.contains('io-filtered'); sec.classList.toggle('io-first', on && first); if (on) first = false; }); }
function ioTab(t) {
  if (!$io('ioEd').hidden) edOpen(false); // a tab tap leaves the theme editor
  if (t === 'kt' && KT_HOSTED) { ioKeepPanel = true; ioDlg.close(); ioKeepPanel = false; toHost({ lp: 'ktSettings' }); return; } // keytones shows its own settings in the same sidebar
  if (t === 'kt' && ktUI) { ioOpen(false); if (ktFrame && ktReady) ktFrame.contentWindow.postMessage({ kt: 'openSettings' }, '*'); return; } // on the keytones screen: its own panel
  ioDoc.querySelectorAll('#ioTabs button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.t === t)));
  if (t !== 'kt') { ioCurTab = t; ioTabSections(); }
  $io('ioMain').hidden = t === 'kt'; $io('ioKt').hidden = t !== 'kt';
  ktSet = t === 'kt' && ioDlg.open; ktSync();
}
ioDoc.querySelectorAll('#ioTabs button').forEach(b => b.addEventListener('click', () => ioTab(b.dataset.t)));
ioDoc.querySelectorAll('#ioUi button').forEach(b => b.addEventListener('click', () => { // Settings > Screen: LP GRID / KEYTONES (like tapping the version)
  const kt = b.dataset.u === 'kt'; if (kt === ktUI) return;
  if (ktSet) ioTab('lp');
  ioDlg.classList.toggle('over', kt); ktToggle(kt);
}));
ioDlg.addEventListener('close', () => { if (ktSet) ioTab('lp'); ioDlg.classList.remove('over'); });
window.addEventListener('resize', () => { if (ktSet) ktSync(); });
function ktPost() { if (ktFrame && ktReady && (prefs.ktAlgo !== 'off' || !ktUI)) ktFrame.contentWindow.postMessage({ kt: 'algo', id: prefs.ktAlgo || 'off', hidden: !ktUI }, '*'); } // (with detection OFF here, the keytones screen keeps its own choice)
function ktSync() {
  if (KT_HOSTED) { const u = $io('ioUi'); if (u) u.closest('.row').hidden = true; return; } // (keytones' own view switch replaces the Screen switcher)
  const need = ktUI || ktSet || (prefs.ktAlgo && prefs.ktAlgo !== 'off');
  if (need && !ktFrame) {
    ktReady = false;
    ktFrame = Object.assign(document.createElement('iframe'), { src: 'keytones.html', className: 'ktframe', title: 'Keytones' });
    ktFrame.allow = 'microphone; autoplay';
    document.body.append(ktFrame);
  } else if (!need && ktFrame) { ktFrame.remove(); ktFrame = null; ktReady = false; if (ktNotes.size) { ktNotes = new Set(); render(); } }
  if (ktFrame) {
    ktFrame.classList.toggle('show', ktUI || ktSet);
    ktFrame.classList.toggle('inset', ktSet && !ktUI);
    if (ktSet && !ktUI) { const b = $io('ioKt').getBoundingClientRect(); Object.assign(ktFrame.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' }); }
    else Object.assign(ktFrame.style, { left: '', top: '', width: '', height: '' });
    if (ktReady) ktFrame.contentWindow.postMessage({ kt: 'settingsOnly', on: ktSet && !ktUI }, '*');
  }
  ktPost();
  ioDoc.querySelectorAll('#ioUi button').forEach(b => b.setAttribute('aria-checked', String((b.dataset.u === 'kt') === ktUI))); // Settings > Screen

}
function ktToggle(on = !ktUI) { ktUI = on; ktSync(); say(ktUI ? 'Keytones \u00b7 tap \u2190 LP grid to come back' : 'LP grid'); }
window.addEventListener('message', e => {
  if (KT_HOSTED && e.source === window.parent) { // from keytones (the page around LP grid)
    const d = e.data || {};
    if (d.kt === 'notes') { ktNotes = new Set(d.notes || []); if (activeMode >= 1 && activeMode <= 3 && !onOverlay()) renderPads(); } // KEYS, CLIPS and SND show keys
    else if (d.kt === 'algoNow') { prefs.ktAlgo = d.id; savePrefs(); if (appSettings) render(); }
    else if (d.kt === 'openLpSettings') { ioOpen(true); ioTab(d.tab || 'lp'); }
    else if (d.kt === 'closeLpSettings') { ioKeepPanel = true; ioOpen(false); ioKeepPanel = false; } // keytones closed its sidebar
    else if (d.kt === 'err') logError(d.msg, d.stack, 'keytones'); // keytones' own errors land in the same log
    else if (d.kt === 'save') quickSave(false); // Cmd+S / Ctrl+S pressed in keytones
    else if (d.kt === 'settings') toggleSettingsPanel(); // Cmd+, / Ctrl+, pressed in keytones
    else if (d.kt === 'play') { // keytones' keys (on screen / computer keyboard) play an LP grid track
      audio();
      const ti = d.track >= 1 && d.track <= 8 ? d.track - 1 : curTrack, k = `${ti}:${d.n}`;
      if (d.on) { if (!ktVoices.has(k)) { ktVoices.set(k, liveVoice(ti, d.n, AC.currentTime)); } }
      else { const v = ktVoices.get(k); ktVoices.delete(k); if (v) v.stop(AC.currentTime); }
    }
    return;
  }
  if (!ktFrame || e.source !== ktFrame.contentWindow) return;
  const d = e.data || {};
  if (d.kt === 'ready') { ktReady = true; ktFrame.contentWindow.postMessage({ kt: 'ver', v: APP_VERSION }, '*'); ktSync(); }
  else if (d.kt === 'lpSettings') { ioDlg.classList.toggle('over', ktUI); ioOpen(true); ioTab(d.tab || 'lp'); } // the LP GRID tab in the keytones panel
  else if (d.kt === 'back') ktToggle(false); // its \u2190 LP grid button (in the keytones top bar)
  else if (d.kt === 'algoNow') { prefs.ktAlgo = d.id; savePrefs(); if (appSettings) render(); } // picked on the keytones screen: grid settings follow
  else if (d.kt === 'notes') { ktNotes = new Set(d.notes || []); if (activeMode >= 1 && activeMode <= 3 && !onOverlay()) renderPads(); } // KEYS, CLIPS and SND show keys
});
if (KT_HOSTED) ['appVer', 'appVer2'].forEach(id => { const e = document.getElementById(id); if (e) e.hidden = true; }); // (keytones' top bar shows the version)
if (!KT_HOSTED) ['appVer', 'appVer2'].forEach(id => { const e = document.getElementById(id); if (e) { e.style.cursor = 'pointer'; e.title = 'Keytones (note detection)'; e.addEventListener('click', () => ktToggle()); } });
ktSync();
toHost({ lp: 'ready', ver: APP_VERSION });
renderTracks._last = ''; renderTracks();
// the gear opens / closes the settings sidebar (not modal: the grid keeps working while it's open)
function ioOpen(on) {
  if (on && !ioDlg.open) { if (ioMoved) ioSyncVars(); ioDlg.show(); ioAudio(); ioRefresh(); if (ioMoved) toHost({ lp: 'panel', on: true }); }
  else if (!on && ioDlg.open) ioDlg.close();
  if (!ioMoved) document.documentElement.classList.toggle('io-open', ioDlg.open);
}
$io('ioBtn').addEventListener('click', () => ioOpen(!ioDlg.open));
const toggleSettingsPanel = () => $io('ioBtn').click(); // Cmd+, / Ctrl+, (here or in keytones)
$io('ioBtn').setAttribute('aria-controls', 'ioDlg');
ioDlg.addEventListener('close', () => { document.documentElement.classList.remove('io-open'); if (ioMoved && !ioKeepPanel) toHost({ lp: 'panel', on: false }); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && ioDlg.open) ioOpen(false); });
ioSelect($io('ioTheme'), Object.entries(THEMES).map(([id, t]) => [id, t.name]), THEMES[prefs.theme] ? prefs.theme : DEFAULT_THEME);
$io('ioTheme').addEventListener('change', e => { prefs.theme = e.target.value; savePrefs(); applyTheme(prefs.theme); say(`Theme \u00b7 ${theme.name}`); });
applyTheme(prefs.theme);
/* ---------- theme editor: your seven colours (tokens) as hex + opacity ---------- */
const edProbeBox = Object.assign(document.createElement('div'), { className: 'grid' });
edProbeBox.style.display = 'none'; document.body.append(edProbeBox);
function rgbaOf(str) { // any CSS colour -> [r, g, b, a]
  const m = /rgba?\(([^)]+)\)/.exec(str || '');
  if (!m) return [0, 0, 0, 0];
  const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return [v[0], v[1], v[2], v[3] ?? 1];
}
function probe(cls, attr, prop = 'backgroundColor') {
  const e = document.createElement('button'); e.className = cls; if (attr) e.setAttribute(attr, 'true');
  edProbeBox.append(e); const c = getComputedStyle(e)[prop]; e.remove(); return rgbaOf(c);
}
const hex2 = n => Math.round(n).toString(16).padStart(2, '0');
const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
const cssOf = (hex, a) => { const n = parseInt(hex.slice(1), 16); return a >= 1 ? hex : `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${+a.toFixed(2)})`; };
function ledNearest(hex, a) { // LED palette colour closest to the colour over the dark page
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(v => v * a);
  let best = 0, bd = Infinity;
  LP_PAL.forEach(([i, pr, pg, pb]) => { const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}
// the seven colours of the current theme (a theme without tokens: read from what's on screen)
function currentTokens() {
  if (theme.tokens) return theme.tokens;
  const look = { idle: probe('btn pad'), idleB: probe('btn pad dark'), keys: probe('btn pad keywhite'), active: probe('btn pad sel'), space: rgbaOf(getComputedStyle(document.body).backgroundColor),
    pressed: probe('btn pad down'), played: (() => { const e = document.createElement('i'); e.style.color = 'var(--note-own)'; edProbeBox.append(e); const c = getComputedStyle(e).color; e.remove(); return rgbaOf(c); })(),
    column: (() => { const e = document.createElement('i'); e.style.color = 'var(--colhl)'; edProbeBox.append(e); const c = getComputedStyle(e).color; e.remove(); return rgbaOf(c); })(), playhead: probe('btn pad playhead'), warning: probe('btn pad rec'), success: probe('btn fn ok', 'aria-pressed'),
    tint: (() => { const e = document.createElement('i'); e.style.color = 'var(--roundtint, transparent)'; edProbeBox.append(e); const c = getComputedStyle(e).color; e.remove(); return rgbaOf(c); })() };
  const dim32 = c => [c[0] * .32, c[1] * .32, c[2] * .32, 1].map((v, i) => i < 3 ? Math.round(v) : v);
  look.playOff = dim32(look.success); look.recOff = dim32(look.warning);
  look.keysB = look.idleB; look.side = probe('btn fn'); look.sideOn = probe('btn fn', 'aria-pressed');
  const colOf = css => { const e = document.createElement('i'); e.style.color = css; edProbeBox.append(e); const c = getComputedStyle(e).color; e.remove(); return rgbaOf(c); };
  // the colours as they really show (some come from the shared Novation colours: yellow MUTE, blue SOLO \u2026)
  const SHOWN = { kit: 'btn pad kit', xy: 'btn pad xy', step: 'btn pad step', stepon: 'btn pad stepon', seqHead: 'btn pad seqhead', stepSel: 'btn pad stepsel', stepOut: 'btn pad stepout', clipempty: 'btn pad clipempty', clipoff: 'btn pad clipoff',
    tab: 'btn pad tab', tabOn: 'btn pad tabon', mute: 'btn pad muteoff', muteOn: 'btn pad muteon', solo: 'btn pad solooff', soloOn: 'btn pad soloon', dim: 'btn pad dim', allKey: 'btn pad allkey', trackEmpty: 'btn track noclips', copied: 'btn pad copied', recDim: 'btn pad recwait' };
  Object.entries(SHOWN).forEach(([k, cls]) => { look[k] = probe(cls); });
  look.queued = probe('btn pad queued', null, 'color'); // (its blink colour)
  look.detected = colOf('var(--kt-det, #e8221b)');
  const leds = { idle: led('pad'), idleB: led('keyD'), keys: led('keyW'), active: led('sel'), space: 0, pressed: led('press'), played: 0, column: led('emptyCur'), playhead: led('sel'), warning: led('rec'), success: led('success'), playOff: ledDimHue(led('success')), recOff: ledDimHue(led('rec')),
    keysB: led('keyD'), side: led('fn'), sideOn: led('fnOn') };
  Object.keys(TOKEN_BASE).concat(Object.keys(TOKEN_DEFAULT)).forEach(k => { if (k !== 'keysB') leds[k] = led(k); });
  leds.stepOut = led('stepout');
  return Object.fromEntries(TOKENS.filter(([k]) => !ACT_TOKENS[k]).map(([k]) => [k, [cssOf(toHex(look[k]), look[k][3]), leds[k]]]));
}
// first edit: a Custom theme made of the current seven colours
function ensureCustom() {
  if (prefs.theme === 'custom' && THEMES.custom) return THEMES.custom;
  const base = theme, tokens = JSON.parse(JSON.stringify(currentTokens()));
  THEMES.custom = tokenTheme(`Custom (from ${base.name})`, tokens);
  prefs.customTheme = { name: THEMES.custom.name, tokens, base: JSON.parse(JSON.stringify(tokens)) }; prefs.theme = 'custom'; savePrefs();
  ioSelect($io('ioTheme'), Object.entries(THEMES).map(([id, th]) => [id, th.name]), 'custom');
  applyTheme('custom');
  return THEMES.custom;
}
// hex input: '#' optional, 3 or 6 digits (fff = #ffffff); returns #rrggbb or null
function normHex(v) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((v || '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map(x => x + x).join('') : m[1];
  return '#' + h.toLowerCase();
}
// the colours a Custom theme started from (its defaults); older Custom themes fall back to Mono's
const edDefaults = () => (prefs.customTheme && prefs.customTheme.base) || MONO_TOKENS;
const RESET_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v5h5"/></svg>';
function edResetToken(tk) {
  if (prefs.theme !== 'custom') return;
  const def = edDefaults()[tk];
  if (def) prefs.customTheme.tokens[tk] = [...def]; else delete prefs.customTheme.tokens[tk]; // follows its base colour again
  THEMES.custom = tokenTheme(prefs.customTheme.name, prefs.customTheme.tokens); savePrefs(); applyTheme('custom'); edRender();
}
function edRender() {
  const pal = (prefs.edMode || 'palette') === 'palette';
  ioDoc.querySelectorAll('#edMode button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.m === (pal ? 'palette' : 'rgb'))));
  $io('edCols').className = `edrow note${pal ? ' pal' : ''}`;
  $io('edCols').innerHTML = pal ? '<span></span><span></span><span>LED</span><span></span>' : '<span></span><span></span><span>hex</span><span>opacity %</span><span></span>';
  $io('ioEdName').textContent = theme.name;
  $io('ioEdReset').disabled = prefs.theme !== 'custom'; // only your own edits can be reset
  const tokens = currentTokens();
  $io('ioEdList').replaceChildren(...TOKENS.map(([tk, label]) => {
    const tv = tokOf(tokens, tk);
    const c = rgbaOf((() => { const e = document.createElement('i'); e.style.color = tv[0]; edProbeBox.append(e); const v = getComputedStyle(e).color; e.remove(); return v; })());
    const row = document.createElement('div'); row.className = `edrow${pal ? ' pal' : ''}`;
    const name = document.createElement('span'); name.textContent = label; name.title = tk;
    if (OPTIONAL_TOKENS.includes(tk)) { // optional colours: a checkbox switches them off
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'tokon';
      cb.checked = !(tokens.offs || []).includes(tk); cb.setAttribute('aria-label', `Use ${label}`);
      cb.addEventListener('change', () => {
        ensureCustom();
        const tk2 = prefs.customTheme.tokens, set = new Set(tk2.offs || []);
        if (cb.checked) set.delete(tk); else set.add(tk);
        tk2.offs = [...set];
        THEMES.custom = tokenTheme(prefs.customTheme.name, tk2); savePrefs(); applyTheme('custom'); render(); edRender();
      });
      name.prepend(cb);
      if (!cb.checked) row.classList.add('tokoff');
    }
    // the swatch opens the Launchpad palette (RGB\u2026 in it opens the system colour picker)
    const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'sw'; sw.title = 'Pick a colour'; const fill = document.createElement('i');
    sw.setAttribute('aria-label', `${label}: pick colour`);
    const pick = document.createElement('input'); pick.type = 'color'; pick.tabIndex = -1; pick.className = 'rgbpick';
    sw.append(fill); row.append(pick);
    const hx = document.createElement('input'); hx.value = toHex(c); hx.setAttribute('aria-label', `${label} colour (hex)`); hx.spellcheck = false;
    const op = document.createElement('input'); op.type = 'number'; op.min = 0; op.max = 100; op.step = 5; op.value = Math.round(c[3] * 100);
    op.setAttribute('aria-label', `${label} opacity %`);
    const show = () => { const h = normHex(hx.value); if (h) fill.style.background = cssOf(h, (+op.value || 0) / 100); };
    const commit = ledIdx => {
      const h = normHex(hx.value), ok = !!h; hx.classList.toggle('bad', !ok);
      if (!ok) return;
      const a = Math.max(0, Math.min(100, +op.value || 0)) / 100;
      ensureCustom();
      const tk2 = prefs.customTheme.tokens;
      const led = typeof ledIdx === 'number' ? ledIdx : ledNearest(h, a); // a palette pick keeps its exact LED colour
      tk2[tk] = [cssOf(h, a), tk === 'played' ? (typeof ledIdx === 'number' ? ledIdx : (tk2[tk] && tk2[tk][1]) || 0) : tk === 'space' || tk === 'tint' ? 0 : led];
      THEMES.custom = tokenTheme(prefs.customTheme.name, tk2); savePrefs(); applyTheme('custom'); show();
      $io('ioEdName').textContent = theme.name; $io('ioEdReset').disabled = false; rs.disabled = false;
    };
    hx.addEventListener('input', () => { commit(); const h = normHex(hx.value); if (h) pick.value = h; });
    hx.addEventListener('blur', () => { const h = normHex(hx.value); if (h) hx.value = h; }); // tidy to #rrggbb when you leave the field
    pick.value = toHex(c);
    pick.addEventListener('input', () => { hx.value = pick.value; commit(); });
    sw.addEventListener('click', e => {
      e.stopPropagation();
      if (!pal) { try { pick.showPicker(); } catch (_) { pick.click(); } return; } // RGB mode: the system colour picker
      openPalette(sw, tokOf(currentTokens(), tk)[1], i => { hx.value = LP_PAL_FULL[i]; pick.value = LP_PAL_FULL[i]; if (!OVERLAY_TOKENS.has(tk)) op.value = 100; commit(i); led.textContent = i; }); // palette colours are solid
    });
    const led = document.createElement('span'); led.className = 'led'; led.textContent = tv[1] || 0; // palette mode: the LED colour number
    op.addEventListener('input', () => { commit(); scrubFill(op); }); show();
    scrubbable(op); scrubFill(op);
    const rs = document.createElement('button'); rs.type = 'button'; rs.className = 'rs'; rs.innerHTML = RESET_ICON;
    rs.title = rs.ariaLabel = `Reset ${label} to its default`;
    const def = edDefaults()[tk];
    rs.disabled = prefs.theme !== 'custom' || (def ? JSON.stringify(def[0]) === JSON.stringify(tv[0]) : !prefs.customTheme.tokens[tk]);
    rs.addEventListener('click', () => edResetToken(tk));
    if (pal) row.append(name, sw, led, rs); else row.append(name, sw, hx, op, rs);
    if (TOKEN_SECTIONS[tk]) { // a section heading above this row
      const frag = document.createDocumentFragment(), hr = document.createElement('hr'); hr.className = 'eddiv';
      const h = document.createElement('p'); h.className = 'edsec'; h.textContent = TOKEN_SECTIONS[tk][0];
      const note = document.createElement('p'); note.className = 'note'; note.textContent = TOKEN_SECTIONS[tk][1];
      frag.append(hr, h, note, row); return frag;
    }
    if (tk !== TOKEN_DIVIDER) return row;
    const frag = document.createDocumentFragment(), hr = document.createElement('hr'); hr.className = 'eddiv';
    const note = document.createElement('p'); note.className = 'note'; note.textContent = 'These follow a colour above until you change them (\u21ba makes one follow again).';
    frag.append(row, hr, note); return frag;
  }), Object.assign(document.createElement('hr'), { className: 'eddiv' }));
}
// Launchpad palette popover: 128 colours as on the hardware; RGB\u2026 switches to the system colour picker
let palPop = null;
function closePalette() { if (palPop) { palPop.remove(); palPop = null; } }
function openPalette(anchor, cur, onPick) {
  closePalette();
  const pop = palPop = document.createElement('div'); pop.className = 'lppal'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Launchpad palette');
  // grey + 14 colours \u00d7 4 intensities (velocities 0\u201359; the rest mostly repeat them): a row per colour,
  // brightest on the left; the grey row is white, grey, dark grey, off
  const grid = document.createElement('div'); grid.className = 'cells';
  // a colour outside the grid (velocities 60–127): the nearest shown one is marked as selected
  let mark = cur;
  if (typeof cur === 'number' && (cur < 0 || cur > 59) && LP_PAL_FULL[cur]) {
    const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, q = rgb(LP_PAL_FULL[cur]);
    let bd = Infinity;
    for (let i = 0; i < 60; i++) { const v = rgb(LP_PAL_FULL[i]), d = (v[0] - q[0]) ** 2 + (v[1] - q[1]) ** 2 + (v[2] - q[2]) ** 2; if (d < bd) { bd = d; mark = i; } }
  }
  ['LIGHT', 'FULL', 'DIM', 'DARK'].forEach(h => { const e = document.createElement('span'); e.className = 'colh'; e.textContent = h; grid.append(e); });
  for (let row = 0; row < 15; row++) {
    const idx = row === 0 ? [3, 2, 1, 0] : [row * 4, row * 4 + 1, row * 4 + 2, row * 4 + 3];
    idx.forEach(i => {
      const hex = LP_PAL_FULL[i], b = document.createElement('button'); b.type = 'button'; b.style.background = hex; b.title = `${i} \u00b7 ${hex}`;
      if (i === mark) b.classList.add('cur');
      b.addEventListener('click', () => { onPick(i); closePalette(); });
      grid.append(b);
    });
  }
  const note = document.createElement('span'); note.textContent = `Launchpad palette${cur !== undefined ? ` \u00b7 now ${cur}${mark !== cur ? ` (nearest ${mark})` : ''}` : ''}`;
  const foot = document.createElement('div'); foot.className = 'foot'; foot.append(note);
  pop.append(grid, foot);
  (anchor.closest('dialog') || document.body).append(pop);
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
  pop.style.top = `${r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
}
document.addEventListener('pointerdown', e => { if (palPop && !palPop.contains(e.target) && !e.target.closest('.sw')) closePalette(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && palPop) { closePalette(); e.stopPropagation(); } }, true);
// opacity fields work as sliders: drag left/right (or up/down) to change, a plain click still lets you type
function scrubFill(el) { el.style.setProperty('--fill', `${Math.max(0, Math.min(100, +el.value || 0))}%`); }
function scrubbable(el) {
  let x0 = 0, y0 = 0, v0 = 0, moved = false, id = null;
  el.addEventListener('pointerdown', e => {
    if (e.button) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; v0 = +el.value || 0; moved = false;
    try { el.setPointerCapture(id); } catch (_) {}
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const d = (e.clientX - x0) - (e.clientY - y0); // right or up = more
    if (!moved && Math.abs(d) < 3) return;
    if (!moved) { moved = true; el.blur(); }
    e.preventDefault();
    const v = Math.max(0, Math.min(100, Math.round(v0 + d / 2)));
    if (v !== +el.value) { el.value = v; el.dispatchEvent(new Event('input')); }
  });
  const end = e => { if (e.pointerId !== id) return; id = null; if (!moved) setTimeout(() => { el.focus(); el.select(); }, 0); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('mousedown', e => e.preventDefault()); // no text selection while dragging; focus happens on release
}
ioDoc.querySelectorAll('#edMode button').forEach(b => b.addEventListener('click', () => { prefs.edMode = b.dataset.m; savePrefs(); closePalette(); edRender(); }));
function edOpen(on) {
  $io('ioEd').hidden = !on; $io('ioMain').hidden = on;
  $io('ioEdInfo').hidden = !on; // the info text sits behind the (i) next to \u00d7
  if (!on) { $io('ioEdNote').hidden = true; $io('ioEdInfo').setAttribute('aria-expanded', 'false'); }
  $io('ioTitle').textContent = on ? 'Theme colours' : 'Settings';
  if (on) edRender();
}
$io('ioThemeEdit').addEventListener('click', () => edOpen(true));
$io('ioOtherNotes').checked = !!prefs.otherNotes;
$io('ioSplit').checked = !!prefs.splitViews;
$io('ioSplit').addEventListener('change', e => { prefs.splitViews = e.target.checked; savePrefs(); syncSplit(); say(prefs.splitViews ? 'Launchpad and screen now have their own pages' : 'Launchpad follows the screen again'); });
$io('ioOtherNotes').addEventListener('change', e => { prefs.otherNotes = e.target.checked; savePrefs(); if (appSettings) render(); });
$io('ioEdBack').addEventListener('click', () => edOpen(false));
$io('ioEdInfo').addEventListener('click', () => { const n = $io('ioEdNote'); n.hidden = !n.hidden; $io('ioEdInfo').setAttribute('aria-expanded', String(!n.hidden)); });
// EXPORT: the theme as text on the clipboard (name, every colour as [css, LED], the switched-off ones)
function themeText() {
  const tk = currentTokens(), lines = TOKENS.map(([k]) => `    "${k}": ${JSON.stringify(tokOf(tk, k))}`);
  return `{\n  "name": ${JSON.stringify(theme.name)},\n  "tokens": {\n${lines.join(',\n')}\n  },\n  "offs": ${JSON.stringify(tk.offs || [])}\n}`;
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {}
  const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
  (document.querySelector('dialog[open]') || document.body).append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); return ok;
}
$io('ioEdExport').addEventListener('click', async () => {
  const b = $io('ioEdExport'), ok = await copyText(themeText());
  b.textContent = ok ? 'Copied \u2713' : 'Copy failed'; say(ok ? `Theme \u201c${theme.name}\u201d copied to the clipboard` : 'Could not copy to the clipboard');
  setTimeout(() => { b.textContent = 'Export'; }, 1500);
});
$io('ioEdReset').addEventListener('click', () => { // forget the edits: back to the theme Custom was made from
  const from = Object.entries(THEMES).find(([id, t]) => id !== 'custom' && THEMES.custom && THEMES.custom.name === `Custom (from ${t.name})`);
  delete THEMES.custom; delete prefs.customTheme; prefs.theme = from ? from[0] : 'mono'; savePrefs();
  ioSelect($io('ioTheme'), Object.entries(THEMES).map(([id, th]) => [id, th.name]), prefs.theme);
  applyTheme(prefs.theme); edRender();
});
ioDlg.addEventListener('close', () => edOpen(false));
$io('ioAudioOut').addEventListener('change', e => {
  prefs.audioOut = e.target.value; savePrefs();
  if (AC && AC.setSinkId) AC.setSinkId(prefs.audioOut).then(() => say('Audio output changed'), () => say('Couldn\u2019t switch to that output'));
});
$io('ioAudioIn').addEventListener('change', e => { prefs.audioIn = e.target.value; savePrefs(); say('Audio input changed \u00b7 used for recording loops'); });
$io('ioNames').addEventListener('click', async () => {
  try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); } catch (e) {}
  ioAudio();
});
$io('ioMidiOn').addEventListener('click', () => { startMidi(); ioRefresh(); });
$io('ioLpTest').addEventListener('click', lpTest);
const brightUI = () => { $io('ioLpBright').value = lpBrightPct(); $io('ioLpBrightV').textContent = `${lpBrightPct()} %`; };
brightUI();
$io('ioLpBright').addEventListener('input', e => { prefs.lpBright = +e.target.value; savePrefs(); brightUI(); lpBrightness(); });
$io('ioLpProg').addEventListener('click', () => { lpProgrammer(); ioRefresh(); });
$io('ioLpOut').addEventListener('change', e => { prefs.lpOut = e.target.value; savePrefs(); if (midiAccess) lpConnect(midiAccess); });
$io('ioClockOut').addEventListener('change', e => { prefs.clockOut = e.target.checked; savePrefs(); if (midiPage) render(); });
$io('ioClockIn').addEventListener('change', e => { prefs.clockIn = e.target.checked; savePrefs(); if (midiPage) render(); });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (ioDlg.open) ioAudio(); });

document.querySelectorAll('#hwPick button').forEach(b => b.addEventListener('click', () => pickLayout(b.dataset.hw)));
applyLayout();

// Remember default names and apply saved custom names (not TAP TEMPO: fast taps would open rename)
freeBlink();
grid.querySelectorAll('.btn.fn, .btn.track, .btn.mode, .btn.nav').forEach(b => {
  b.dataset.default = labelOf(b);
  if (customLabels[b.id] && b !== fnKeys.TAP) setLabel(b, customLabels[b.id]);
});
render();

/* ---------- Settings > Diagnostics: the error log, the clock in use ---------- */
function diagText() {
  const lines = [`LP grid ${APP_VERSION} \u00b7 ${new Date().toISOString()}`, `browser: ${navigator.userAgent}`,
    `layout: ${prefs.layout}${prefs.layoutAuto !== false ? ' (auto)' : ''} \u00b7 MIDI: ${midiStatus} \u00b7 clock: ${clockKind()} \u00b7 audio: ${AC ? `${AC.sampleRate} Hz, out ${Math.round(((AC.outputLatency || AC.baseLatency) || 0) * 1000)} ms` : 'not started'}`,
    `keytones: ${typeof KT_HOSTED !== 'undefined' && KT_HOSTED ? 'host page' : 'embedded / off'} \u00b7 detection: ${prefs.ktAlgo}`, ''];
  if (!errLog.length) lines.push('no errors logged');
  errLog.forEach(e => lines.push(`${new Date(e.t).toISOString()} ${e.v} [${e.from}]${e.n > 1 ? ` \u00d7${e.n}` : ''} ${e.m}${e.s ? `\n    ${e.s}` : ''}`));
  return lines.join('\n');
}
function ioDiag() {
  const n = errLog.length, last = errLog[n - 1];
  $io('ioDiagNote').textContent = `${n ? `${n} error${n > 1 ? 's' : ''} logged (last: ${new Date(last.t).toLocaleString()} \u00b7 ${last.m.slice(0, 80)})` : 'No errors logged.'} Sequencer clock: ${clockKind()}.`;
  $io('ioErrClear').disabled = !n;
}
$io('ioErrCopy').addEventListener('click', async () => {
  const b = $io('ioErrCopy'), ok = await copyText(diagText());
  b.textContent = ok ? 'Copied \u2713' : 'Copy failed'; setTimeout(() => { b.textContent = 'Copy error log'; }, 1500);
});
$io('ioErrClear').addEventListener('click', () => { errLog = []; try { localStorage.removeItem(ERR_KEY); } catch (e) {} ioDiag(); });

/* ---------- Settings filter: the box under the tabs ----------
   LP GRID tab: hides the rows that don't match (a matching section heading keeps its section) and lists matching
   grid settings, which live on the pads (SETTINGS key). KEYTONES tab: keytones filters its own panel. */
function ioFilter() {
  if (!$io('ioEd').hidden) edOpen(false); // typing a filter leaves the theme editor
  ioTabSections();
  const q = $io('ioFind').value.trim().toLowerCase();
  ioDoc.querySelectorAll('#ioMain > section').forEach(sec => {
    const head = sec.querySelector('h3'), headHit = !!q && head && head.textContent.toLowerCase().includes(q);
    let any = false;
    [...sec.children].forEach(el => {
      if (el === head) return;
      const hit = !q || headHit || el.textContent.toLowerCase().includes(q);
      el.classList.toggle('io-filtered', !hit); if (hit) any = true;
    });
    sec.classList.toggle('io-filtered', !!q && !any);
  });
  const pads = q ? [...new Set(PREFS.filter(p => p && `${p.label} ${p.name}`.toLowerCase().includes(q)).map(p => `${p.label.replace(/\n/g, ' ')} (${p.name})`))] : [];
  ioMarkFirst();
  $io('ioFindPads').hidden = !pads.length;
  $io('ioFindPads').textContent = pads.length ? `On the pads (SETTINGS key): ${pads.slice(0, 6).join(' \u00b7 ')}${pads.length > 6 ? ' \u2026' : ''}` : '';
  if (ktFrame && ktReady) ktFrame.contentWindow.postMessage({ kt: 'filter', q }, '*');
  if (KT_HOSTED) toHost({ lp: 'filter', q });
}
$io('ioFind').addEventListener('input', ioFilter);
ioDlg.addEventListener('close', () => { if ($io('ioFind').value) { $io('ioFind').value = ''; ioFilter(); } });

/* ---------- MIDI LEARN ----------
   Hold SETTINGS = listen (it cycles the rainbow, 16 colours a beat of the tap tempo). Touch the pad, button or fader to
   control (it cycles too), then move a knob / press a key on your MIDI device: the two are linked, both flash and
   listening stops. Hold SETTINGS again = stop without linking. Each link is one UNDO step. Links are stored in
   prefs.midiMap as { port, type: 'cc' | 'note', ch, num, target }; a pad target remembers its page, and a fader
   column takes a knob's value (0–127) as its height. */
const RAINBOW = [[0, 5], [30, 9], [55, 13], [90, 17], [125, 21], [165, 33], [200, 37], [235, 45], [270, 49], [305, 53]]; // hue, LED
let learn = null, learnStep = 0, learnT = null, lastTweak = null, learnHoldT = null;
const learnEls = () => { const out = [fnKeys.SET2]; const t = learn && learn.target; if (t) { const e = targetEl(t); if (e) out.push(e); } return out.filter(Boolean); };
function targetEl(t) {
  if (t.kind === 'btn') return document.getElementById(t.id);
  return t.mode === activeMode && t.p2 === page2 && !!t.xy === !!xyPad && !onOverlay() ? pads[t.r][t.c] : null; // a pad, when its page shows
}
function paintLearn(els, css, led) {
  document.querySelectorAll('.grid .btn.learning').forEach(e => { if (!els.includes(e)) { e.classList.remove('learning'); delete e._learnLed; lpPaintEl(e); } });
  els.forEach(e => { if (css) { e.classList.add('learning'); e.style.setProperty('--learn-bg', css); e._learnLed = led; } else { e.classList.remove('learning'); delete e._learnLed; } lpPaintEl(e); });
}
function learnTick() {
  if (!learn) return;
  const [h, led] = RAINBOW[learnStep++ % RAINBOW.length];
  paintLearn(learnEls(), `hsl(${h} 90% 55%)`, led);
  learnT = setTimeout(learnTick, Math.max(16, 60000 / S.bpm / 16)); // 16 colours a beat (v3.24; at most one per screen frame)
}
function startLearn() {
  learn = { target: lastTweak }; learnStep = 0; clearTimeout(learnT); learnTick();
  say(lastTweak ? `MIDI learn · ${targetName(lastTweak)} · move a control on your MIDI device (or touch another target)` : 'MIDI learn · touch a pad, button or fader, then move a control on your MIDI device');
}
function stopLearn(confirmed) {
  const els = learnEls(); learn = null; clearTimeout(learnT);
  if (!confirmed) { paintLearn([], null); return say('MIDI learn off'); }
  let k = 0; // confirmation: a quick white flash
  const flash = () => { if (learn) return; paintLearn(k % 2 ? [] : els, k % 2 ? null : '#ffffff', 3); if (++k <= 7) learnT = setTimeout(flash, 110); else paintLearn([], null); };
  flash();
}
function targetName(t) {
  if (t.kind === 'btn') { const e = document.getElementById(t.id); return e ? labelOf(e).replace(/\n/g, ' ').trim() || t.id : t.id; }
  return `${MODES[t.mode]}${t.p2 ? ' p2' : ''}${t.xy ? ' XY' : ''} pad ${t.r + 1}/${t.c + 1}${t.fader ? ' (fader)' : ''}`;
}
// the last thing you touched (screen or Launchpad) is the learn target; a pad in a column of fader cells is a fader
grid.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.btn');
  if (!b || b === fnKeys.SET2 || b === fnKeys.SET) return;
  let t = null;
  if (b.classList.contains('pad')) {
    if (onOverlay()) return; // (settings / projects / MIDI pages aren't learnable)
    const r = pads.findIndex(row => row.includes(b)), c = pads[r].indexOf(b);
    const fadeCell = rr => ['sel', 'white'].includes(padDesc(rr, c).tone);
    let top = r, bottom = r;
    if (fadeCell(r)) { while (top > LY().topRow && fadeCell(top - 1)) top--; while (bottom < 7 && fadeCell(bottom + 1)) bottom++; }
    t = { kind: 'pad', mode: activeMode, p2: page2, xy: !!xyPad, r, c, fader: bottom - top >= 2 ? { top, bottom } : null };
  } else if (b.id) t = { kind: 'btn', id: b.id };
  if (!t) return;
  lastTweak = t;
  if (learn) { learn.target = t; say(`MIDI learn · ${targetName(t)} · now move a control on your MIDI device`); }
}, true);
// hold SETTINGS (600 ms) = learn on / off; its tap still opens SETTINGS
(() => {
  const b = fnKeys.SET2; if (!b) return;
  b.addEventListener('pointerdown', () => {
    clearTimeout(learnHoldT);
    learnHoldT = setTimeout(() => { learnHoldT = null; if (appSettings) { closeOverlays(); render(); } learn ? stopLearn(false) : startLearn(); }, 600);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, () => { clearTimeout(learnHoldT); learnHoldT = null; }));
})();
// MIDI from your devices (not the Launchpad): learn it, or play what it was linked to. true = handled
function midiLearnIn(port, data) {
  const cmd = data[0] & 0xf0, ch = data[0] & 15, num = data[1], val = data[2];
  const type = cmd === 0xb0 ? 'cc' : cmd === 0x90 || cmd === 0x80 ? 'note' : null;
  if (!type) return false;
  const on = cmd === 0x90 ? val > 0 : cmd === 0xb0 ? val >= 64 : false;
  if (learn) {
    if (cmd === 0x80 || (cmd === 0x90 && val === 0)) return true; // (a key's release while learning: ignored)
    if (!learn.target) { say('MIDI learn · first touch the pad, button or fader to control'); return true; }
    commit(); // UNDO forgets this link again
    const map = (prefs.midiMap || []).filter(m => !(m.port === port && m.type === type && m.ch === ch && m.num === num));
    map.push({ port, type, ch, num, target: learn.target }); prefs.midiMap = map; savePrefs(); ioLearn();
    say(`Learned · ${type === 'cc' ? 'CC' : 'note'} ${num} (ch ${ch + 1}) → ${targetName(learn.target)}`);
    stopLearn(true); return true;
  }
  const m = (prefs.midiMap || []).find(x => x.type === type && x.ch === ch && x.num === num && (x.port === port || !x.port));
  if (!m) return false;
  audio();
  const t = m.target;
  if (t.kind === 'btn') {
    const e = document.getElementById(t.id); if (!e) return true;
    if (on === !!m._down && !(type === 'cc' && t.fader)) return true; // (a knob sweeping above / below the middle: one press)
    m._down = on;
    const o = { bubbles: true, pointerId: 2000 + num, isPrimary: false };
    if (on) e.dispatchEvent(new PointerEvent('pointerdown', o)); else { e.dispatchEvent(new PointerEvent('pointerup', o)); e.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    return true;
  }
  // a pad: pressed on its own page (the page on show stays as it is)
  const keep = { activeMode, page2, xyPad, settings, appSettings, projPage, midiPage };
  activeMode = t.mode; page2 = t.p2; xyPad = t.xy; settings = appSettings = projPage = midiPage = false;
  try {
    if (type === 'cc' && t.fader) { const r = Math.round(t.fader.bottom - val / 127 * (t.fader.bottom - t.fader.top)); padDown(r, t.c); padUp(r, t.c); }
    else if (on !== !!m._down) { m._down = on; on ? padDown(t.r, t.c) : padUp(t.r, t.c); }
  } finally { ({ activeMode, page2, xyPad, settings, appSettings, projPage, midiPage } = keep); render(); }
  return true;
}
function ioLearn() {
  const n = (prefs.midiMap || []).length;
  $io('ioLearnNote').textContent = n ? `${n} learned control${n > 1 ? 's' : ''}: ${prefs.midiMap.slice(-4).map(m => `${m.type === 'cc' ? 'CC' : 'note'} ${m.num} → ${targetName(m.target)}`).join(' · ')}${n > 4 ? ' …' : ''}` : 'Hold SETTINGS to learn: touch a pad, button or fader, then move a control on your MIDI device.';
  $io('ioLearnClear').disabled = !n;
}
$io('ioLearnClear').addEventListener('click', () => { commit(); prefs.midiMap = []; savePrefs(); ioLearn(); say('MIDI learn · all links forgotten (UNDO brings them back)'); });
ioLearn();

/* ---------- Settings panel colours follow keytones' UI hue / tint (Settings > COLORS > UI, same browser storage) ---------- */
function ktUiColor() {
  let h = 240, t = 100;
  try { const hv = localStorage.getItem('keytones-ui-hue-v1'), tv = localStorage.getItem('keytones-ui-tint-v1'); if (hv !== null && isFinite(+hv)) h = +hv; if (tv !== null && isFinite(+tv)) t = +tv; } catch (e) {}
  const st = document.documentElement.style; st.setProperty('--kt-ui-h', h); st.setProperty('--kt-ui-sat', (t / 100).toFixed(2));
}
ktUiColor();
addEventListener('storage', e => { if (!e.key || /^keytones-ui-(hue|tint)-v1$/.test(e.key)) ktUiColor(); }); // changed in keytones (around LP grid, or its own tab)

/* ---------- inside keytones: the Settings panel moves into keytones' own sidebar ----------
   (same place, width and full height as keytones' settings; the tabs switch what that sidebar shows). Its
   styles go along, and the CSS variables it uses are copied from this page (they follow the LP grid theme). */
function ioSyncVars() {
  const cs = getComputedStyle(document.documentElement);
  (ioSyncVars.names ||= []).forEach(v => { const x = cs.getPropertyValue(v).trim(); if (x) ioDlg.style.setProperty(v, x); else ioDlg.style.removeProperty(v); });
}
if (KT_HOSTED) try {
  const P = window.parent;
  if (P.lpgAcceptSettings) {
    const rules = [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules]; } catch (e) { return []; } }).map(r => r.cssText)
      .filter(t => /#ioDlg|\.io[\s.:\[{>,]|lppal|iofind|io-filtered/.test(t));
    const css = rules.join('\n'), defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    ioSyncVars.names = [...new Set([...css.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]))].filter(v => !defined.has(v)).concat('--kt-ui-h', '--kt-ui-sat');
    ioDoc = P.lpgAcceptSettings(ioDlg, css); ioMoved = true;
    ioDoc.addEventListener('pointerdown', e => { if (palPop && !palPop.contains(e.target) && !e.target.closest('.sw')) closePalette(); }, true);
    ioDoc.addEventListener('keydown', e => { if (e.key === 'Escape' && palPop) { closePalette(); e.stopPropagation(); } }, true);
    ioSyncVars();
    addEventListener('storage', () => ioSyncVars()); // (keytones' UI tint)
  }
} catch (e) { logError('Settings panel could not move into keytones: ' + e.message, e.stack); }

ioTabSections();
