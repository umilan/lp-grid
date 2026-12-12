/* ============================== DATA ============================== */
const APP_VERSION = 'v3.54';
// browser storage was named after the app's first name (groovebox-*): moved once to lpgrid-* (v3.08)
try {
  [['groovebox-prefs', 'lpgrid-prefs'], ['groovebox-labels-v3', 'lpgrid-labels'], ['groovebox-template', 'lpgrid-template'],
   ['groovebox-projects', 'lpgrid-projects'], ['groovebox-project-names', 'lpgrid-project-names']].forEach(([from, to]) => {
    const v = localStorage.getItem(from);
    if (v !== null && localStorage.getItem(to) === null) localStorage.setItem(to, v);
    if (v !== null) localStorage.removeItem(from);
  });
  ['groovebox-labels', 'groovebox-labels-v2'].forEach(k => localStorage.removeItem(k)); // (older button names, reset long ago)
} catch (e) { /* storage unavailable */ }
// if anything fails while the app starts, say so on the page (instead of a half-working grid) with a way out
// ERROR LOG: the last 40 errors (this page, and keytones around it), kept in this browser;
// Settings > Diagnostics copies them with the version and device, for bug reports
const ERR_KEY = 'lpgrid-errors';
let errLog = []; try { errLog = JSON.parse(localStorage.getItem(ERR_KEY) || '[]'); } catch (e) {}
function logError(msg, stack = '', from = 'lp grid') {
  const m = String(msg || 'unknown error').slice(0, 300), last = errLog[errLog.length - 1];
  if (last && last.m === m && Date.now() - last.t < 2000) { last.n = (last.n || 1) + 1; } // (the same error in a burst: counted once)
  else errLog.push({ t: Date.now(), v: APP_VERSION, from, m, s: String(stack || '').split('\n').slice(0, 4).join(' | ').slice(0, 400) });
  if (errLog.length > 40) errLog = errLog.slice(-40);
  try { localStorage.setItem(ERR_KEY, JSON.stringify(errLog)); } catch (e) {}
  if (typeof ioDiag === 'function') try { ioDiag(); } catch (e) {}
}
addEventListener('error', e => logError(e.message, e.error && e.error.stack));
addEventListener('unhandledrejection', e => logError('unhandled promise: ' + (e.reason && e.reason.message || e.reason), e.reason && e.reason.stack));
addEventListener('error', e => {
  if (document.getElementById('bootErr')) return;
  const d = document.createElement('div'); d.id = 'bootErr';
  d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;background:#5a1410;color:#fff;padding:10px 12px;border-radius:8px;font:13px/1.4 system-ui,sans-serif';
  d.textContent = `Something went wrong (${APP_VERSION}): ${e.message}. `;
  const b = document.createElement('button'); b.textContent = 'Reset app settings and reload'; b.style.cssText = 'margin-left:6px;padding:4px 8px';
  b.onclick = () => { try { localStorage.removeItem('lpgrid-prefs'); } catch (_) {} location.reload(); }; // projects and loops are kept
  d.append(b); document.body.append(d);
}); // shown in the grid's top-left corner; bumped with every change

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = n => NAMES[n % 12] + (Math.floor(n / 12) - 1);
const midiHz = n => 440 * Math.pow(2, (n - 69) / 12);

// Sound parameters, each stored as a level 0–7 (one vertical slider each on INST/SND page 2)
// SND page 2 sliders: ATTACK, DECAY (hyperbolic, top = hold), CUTOFF, RESONANCE, GAIN (drive), VOLUME.
// Column \u2192 index in a sound's L array. L[8] = new decay, L[9] = gain; L[2], L[3], L[6] (old sustain, release,
// punch) stay as the preset's hidden character, so saved projects keep sounding the same.
const SND_COLS = [0, 8, 4, 10, 5, 9, 7, 11];
// a picked preset's levels; with KEEP SND SETTINGS (grid settings) the SND page sliders keep the values of the sound before
function presetL(i, oldL) {
  const u = userSnd(i), L = [...(u ? u.L : PRESETS[i].L)]; // a sound you saved into this slot replaces the built-in one
  if (prefs.keepSnd && oldL) SND_COLS.forEach(k => { L[k] = sndVal(oldL, k); });
  return L;
} // + L[10] = HIGH PASS (v2.25), L[11] = GLIDE (v2.26)
const SND_NAMES = { 0: 'ATTACK', 8: 'DECAY', 4: 'CUTOFF', 10: 'HIGH\nPASS', 5: 'RESO-\nNANCE', 9: 'GAIN', 7: 'VOLUME', 11: 'GLIDE' };
const SND_PARAMS = [...Array(12)].map((_, i) => SND_NAMES[i] || ''); // by L index
// value of a slider: sounds made before v2.23 have no L[8] / L[9]: decay from the old decay + sustain, gain off
const sndVal = (L, i) => L[i] !== undefined ? L[i] : i === 8 ? (L[2] >= 4 ? 7 : Math.min(6, L[1])) : i === 9 || i === 10 || i === 11 ? 0 : 0;
const MAP = {
  a: l => [0, .005, .01, .03, .08, .2, .5, 1.2][l],
  d: l => [.03, .06, .1, .18, .3, .5, .9, 1.6][l],
  s: l => l / 7,
  r: l => [.02, .05, .1, .2, .4, .8, 1.5, 3][l],
  cut: l => 200 * Math.pow(80, l / 7),
  res: l => [.5, 1, 2, 4, 6, 9, 13, 18][l],
  punch: l => [0, 2, 5, 9, 14, 20, 28, 36][l],
  dec: l => [.06, .12, .22, .4, .7, 1.2, 2.2][Math.max(0, Math.min(6, Math.round(+l) || 0))], // 7 = hold while the note is held
  gain: l => [0, 1.5, 2.5, 4, 6, 9, 14, 22][l],
  hp: l => [0, 40, 80, 150, 300, 600, 1200, 2400][l], // 0 = off
  glide: l => [0, .02, .04, .08, .15, .25, .4, .7][l], // seconds, 0 = off
  vol: l => (l + 1) / 8,
};

// 24 presets: row 1 drums, row 2 basses, row 3 keys & leads
const PRESETS = [
  { n: 'KICK', w: 'sine', fixed: 52, pd: .08, L: [0, 4, 0, 1, 2, 1, 6, 7] },
  { n: 'SNARE', w: 'triangle', fixed: 185, nz: .75, pd: .03, L: [0, 2, 0, 1, 6, 1, 3, 6] },
  { n: 'CLAP', w: 'noise', ft: 'bandpass', L: [0, 2, 0, 2, 3, 3, 0, 7] },
  { n: 'HAT', w: 'noise', ft: 'highpass', L: [0, 0, 0, 0, 6, 1, 0, 4] },
  { n: 'OPEN\nHAT', w: 'noise', ft: 'highpass', L: [0, 4, 0, 2, 6, 1, 0, 4] },
  { n: 'TOM', w: 'sine', fixed: 120, pd: .1, L: [0, 4, 0, 1, 4, 0, 3, 7] },
  { n: 'RIM', w: 'triangle', fixed: 820, nz: .2, L: [0, 0, 0, 0, 6, 1, 1, 5] },
  { n: 'COW\nBELL', w: 'square', fixed: 560, uni: 350, ft: 'bandpass', L: [0, 2, 0, 1, 5, 2, 0, 5] },
  { n: 'SUB', w: 'sine', L: [0, 4, 6, 2, 3, 0, 1, 7] },
  { n: 'ACID', w: 'sawtooth', fe: 3, L: [0, 2, 1, 1, 2, 6, 0, 6] },
  { n: 'REESE', w: 'sawtooth', uni: 14, L: [0, 5, 6, 3, 3, 2, 0, 6] },
  { n: 'PLUCK\nBASS', w: 'square', fe: 2, L: [0, 2, 0, 1, 2, 2, 0, 6] },
  { n: 'FM\nBASS', w: 'triangle', pd: .03, L: [0, 3, 3, 1, 4, 1, 3, 7] },
  { n: 'DIST\nBASS', w: 'sawtooth', nz: .1, L: [0, 3, 5, 1, 4, 1, 0, 6] },
  { n: 'SQR\nBASS', w: 'square', uni: 6, fe: 1, L: [0, 3, 4, 1, 3, 3, 0, 6] },
  { n: 'HOOVER', w: 'sawtooth', uni: 28, pd: .2, L: [1, 4, 6, 3, 5, 2, 2, 5] },
  { n: 'LEAD', w: 'sawtooth', uni: 8, L: [0, 4, 5, 2, 5, 2, 0, 5] },
  { n: 'PAD', w: 'sawtooth', uni: 14, L: [5, 6, 6, 6, 3, 1, 0, 5] },
  { n: 'PLUCK', w: 'triangle', fe: 2, L: [0, 2, 0, 2, 5, 1, 0, 6] },
  { n: 'BELL', w: 'sine', uni: 4, L: [0, 6, 0, 6, 7, 0, 0, 6] },
  { n: 'ORGAN', w: 'square', L: [1, 2, 7, 1, 4, 0, 0, 4] },
  { n: 'KEYS', w: 'triangle', L: [0, 5, 2, 3, 4, 1, 0, 6] },
  { n: 'BRASS', w: 'sawtooth', fe: 2, L: [2, 4, 5, 2, 3, 2, 0, 5] },
  { n: 'SWEEP', w: 'sawtooth', uni: 20, fe: 3, L: [4, 7, 4, 6, 2, 5, 0, 5] },
  // ---- added in v2.24 (L: attack, (old decay, sustain, release), cutoff, resonance, (punch), volume, DECAY, GAIN) ----
  // bass
  { n: 'DEEP\nSUB', w: 'sine', L: [0, 4, 7, 2, 2, 0, 0, 7, 7, 0] },
  { n: 'MOOG', w: 'sawtooth', fe: 2, L: [0, 3, 4, 2, 2, 4, 0, 6, 7, 1] },
  { n: 'DUB', w: 'triangle', fe: 1, L: [0, 3, 4, 2, 2, 3, 0, 7, 5, 1] },
  { n: 'GROWL', w: 'sawtooth', uni: 9, L: [0, 4, 6, 2, 3, 4, 0, 5, 7, 5] },
  { n: 'FUNK', w: 'square', fe: 2, L: [0, 2, 0, 1, 3, 4, 0, 6, 2, 1] },
  { n: 'FAT\nSAW', w: 'sawtooth', uni: 18, L: [0, 4, 6, 2, 4, 1, 0, 6, 7, 2] },
  { n: 'ROUND', w: 'triangle', L: [0, 3, 5, 2, 3, 0, 0, 7, 7, 0] },
  { n: 'PICK', w: 'triangle', fe: 3, pd: .02, L: [0, 2, 0, 1, 4, 1, 2, 6, 2, 0] },
  { n: '303', w: 'sawtooth', fe: 4, L: [0, 2, 0, 1, 1, 7, 0, 5, 3, 1] },
  { n: 'WARM\nBASS', w: 'square', uni: 4, L: [1, 4, 6, 2, 2, 1, 0, 6, 7, 0] },
  { n: 'DIRTY', w: 'square', L: [0, 3, 5, 1, 3, 2, 0, 5, 6, 7] },
  // synths
  { n: 'SUPER\nSAW', w: 'sawtooth', uni: 24, L: [0, 4, 6, 3, 5, 1, 0, 5, 7, 0] },
  { n: 'SQR\nLEAD', w: 'square', uni: 5, L: [0, 4, 6, 2, 5, 2, 0, 5, 7, 0] },
  { n: 'CHIP', w: 'square', L: [0, 1, 6, 0, 7, 0, 0, 4, 7, 0] },
  { n: 'STAB', w: 'sawtooth', uni: 12, fe: 2, L: [0, 2, 0, 1, 4, 3, 0, 6, 1, 1] },
  { n: 'RAVE\nSTAB', w: 'square', uni: 22, fe: 3, L: [0, 3, 0, 2, 3, 4, 0, 5, 2, 3] },
  { n: 'TRANCE\nPLUCK', w: 'sawtooth', uni: 16, fe: 3, L: [0, 2, 0, 3, 3, 3, 0, 5, 1, 0] },
  { n: 'BLIP', w: 'sine', pd: .02, L: [0, 1, 0, 1, 6, 0, 4, 6, 0, 0] },
  { n: 'WHISTLE', w: 'sine', L: [2, 4, 6, 2, 7, 0, 0, 5, 7, 0] },
  { n: 'ZAP\nLEAD', w: 'sawtooth', pd: .15, L: [0, 4, 6, 2, 5, 3, 5, 5, 7, 2] },
  { n: 'ACID\nLEAD', w: 'sawtooth', fe: 3, L: [0, 3, 4, 2, 3, 6, 0, 5, 7, 3] },
  { n: 'BUZZ', w: 'sawtooth', L: [0, 4, 6, 2, 4, 2, 0, 4, 7, 6] },
  // pads
  { n: 'WARM\nPAD', w: 'triangle', uni: 10, L: [5, 6, 6, 6, 3, 0, 0, 6, 7, 0] },
  { n: 'STRING\nPAD', w: 'sawtooth', uni: 16, L: [6, 6, 7, 6, 4, 1, 0, 5, 7, 0] },
  { n: 'GLASS', w: 'sine', uni: 6, L: [4, 6, 6, 6, 7, 0, 0, 5, 7, 0] },
  { n: 'DARK\nPAD', w: 'sawtooth', uni: 20, L: [6, 6, 7, 7, 1, 2, 0, 6, 7, 0] },
  { n: 'AIR', w: 'noise', ft: 'bandpass', L: [6, 6, 7, 6, 5, 4, 0, 5, 7, 0] },
  { n: 'CHOIR', w: 'triangle', uni: 14, L: [5, 6, 7, 6, 4, 2, 0, 5, 7, 0] },
  { n: 'SWELL', w: 'sawtooth', uni: 10, L: [7, 6, 7, 6, 3, 3, 0, 5, 7, 0] },
  { n: 'DRONE', w: 'square', uni: 8, L: [4, 7, 7, 7, 2, 3, 0, 5, 7, 1] },
  { n: 'SOFT\nPAD', w: 'sine', uni: 8, L: [5, 6, 7, 6, 4, 0, 0, 6, 7, 0] },
  // real instruments
  { n: 'PIANO', w: 'triangle', fe: 1, L: [0, 5, 2, 3, 5, 0, 0, 6, 5, 0] },
  { n: 'E-PIANO', w: 'sine', uni: 3, L: [0, 5, 2, 3, 6, 0, 1, 6, 4, 1] },
  { n: 'MARIMBA', w: 'sine', pd: .01, L: [0, 2, 0, 1, 6, 0, 1, 7, 1, 0] },
  { n: 'VIBES', w: 'sine', uni: 5, L: [0, 5, 0, 4, 6, 0, 0, 6, 5, 0] },
  { n: 'GUITAR', w: 'sawtooth', fe: 2, L: [0, 3, 0, 2, 3, 1, 0, 6, 3, 1] },
  { n: 'HARP', w: 'triangle', fe: 1, L: [0, 4, 0, 4, 5, 0, 0, 6, 4, 0] },
  { n: 'FLUTE', w: 'sine', nz: .08, L: [2, 4, 6, 2, 6, 0, 0, 5, 7, 0] },
  { n: 'STRINGS', w: 'sawtooth', uni: 10, L: [4, 5, 7, 4, 4, 0, 0, 5, 7, 0] },
  { n: 'CELLO', w: 'sawtooth', uni: 4, L: [3, 5, 7, 3, 3, 1, 0, 6, 7, 0] },
  { n: 'KALIMBA', w: 'sine', L: [0, 3, 0, 2, 6, 0, 2, 6, 2, 0] },
  { n: 'MUSIC\nBOX', w: 'sine', L: [0, 4, 0, 4, 7, 0, 0, 5, 3, 0] },
  { n: 'CLAV', w: 'square', fe: 2, L: [0, 2, 0, 1, 4, 3, 0, 5, 1, 1] },
  { n: 'SAX', w: 'sawtooth', ft: 'bandpass', L: [1, 4, 6, 2, 4, 3, 0, 5, 7, 2] },
  // kicks
  { n: '808\nKICK', w: 'sine', fixed: 48, pd: .12, L: [0, 6, 0, 2, 2, 0, 6, 7, 5, 0] },
  { n: '909\nKICK', w: 'sine', fixed: 55, pd: .05, nz: .05, L: [0, 4, 0, 1, 3, 0, 7, 7, 2, 1] },
  { n: 'HARD\nKICK', w: 'sine', fixed: 56, pd: .04, L: [0, 3, 0, 1, 4, 0, 7, 7, 2, 5] },
  { n: 'SOFT\nKICK', w: 'sine', fixed: 50, pd: .06, L: [0, 3, 0, 1, 1, 0, 4, 6, 2, 0] },
  { n: 'SUB\nKICK', w: 'sine', fixed: 42, pd: .15, L: [0, 6, 0, 2, 1, 0, 5, 7, 6, 0] },
  { n: 'CLICK\nKICK', w: 'triangle', fixed: 60, pd: .02, nz: .1, L: [0, 2, 0, 1, 6, 0, 7, 7, 1, 0] },
  { n: 'DIST\nKICK', w: 'sine', fixed: 52, pd: .07, L: [0, 4, 0, 1, 4, 0, 6, 6, 3, 7] },
  { n: 'LOFI\nKICK', w: 'triangle', fixed: 50, pd: .08, L: [0, 3, 0, 1, 2, 1, 5, 6, 2, 2] },
  { n: 'BOOM', w: 'sine', fixed: 38, pd: .2, L: [0, 7, 0, 3, 1, 0, 6, 7, 6, 1] },
  // snares & claps
  { n: '808\nSNARE', w: 'triangle', fixed: 175, nz: .6, pd: .02, L: [0, 3, 0, 1, 5, 1, 2, 6, 2, 0] },
  { n: '909\nSNARE', w: 'triangle', fixed: 200, nz: .85, pd: .02, L: [0, 2, 0, 1, 7, 1, 3, 6, 2, 1] },
  { n: 'TIGHT\nSNARE', w: 'triangle', fixed: 230, nz: .7, pd: .02, L: [0, 1, 0, 0, 6, 2, 2, 6, 0, 1] },
  { n: 'FAT\nSNARE', w: 'triangle', fixed: 160, nz: .8, pd: .03, L: [0, 4, 0, 2, 4, 1, 3, 7, 3, 3] },
  { n: 'NOISE\nSNARE', w: 'noise', ft: 'bandpass', L: [0, 3, 0, 1, 5, 2, 0, 7, 2, 0] },
  { n: 'CLAP 2', w: 'noise', ft: 'bandpass', L: [0, 3, 0, 2, 4, 4, 0, 7, 3, 1] },
  { n: 'SNAP', w: 'noise', ft: 'highpass', L: [0, 1, 0, 0, 5, 3, 0, 6, 0, 0] },
  { n: 'LOFI\nSNARE', w: 'triangle', fixed: 190, nz: .6, pd: .02, L: [0, 2, 0, 1, 3, 2, 2, 6, 2, 4] },
  // percussion & fx
  { n: 'SHAKER', w: 'noise', ft: 'highpass', L: [1, 1, 0, 1, 7, 0, 0, 4, 1, 0] },
  { n: 'TAMB', w: 'noise', ft: 'highpass', L: [0, 2, 0, 1, 7, 5, 0, 4, 2, 0] },
  { n: 'CONGA', w: 'sine', fixed: 200, pd: .03, L: [0, 3, 0, 1, 5, 0, 3, 6, 2, 0] },
  { n: 'BONGO', w: 'sine', fixed: 300, pd: .02, L: [0, 2, 0, 1, 5, 0, 3, 6, 1, 0] },
  { n: 'CLAVES', w: 'sine', fixed: 2200, L: [0, 1, 0, 0, 7, 0, 0, 5, 0, 0] },
  { n: 'WOOD', w: 'triangle', fixed: 900, L: [0, 1, 0, 0, 6, 2, 1, 6, 0, 0] },
  { n: 'LASER', w: 'sawtooth', fixed: 900, pd: .3, L: [0, 4, 0, 2, 6, 3, 7, 4, 3, 2] },
  { n: 'ZAP', w: 'sine', fixed: 600, pd: .15, L: [0, 3, 0, 1, 7, 0, 7, 5, 2, 0] },
  { n: 'NOISE\nHIT', w: 'noise', L: [0, 3, 0, 2, 4, 3, 0, 6, 2, 3] },
  { n: 'CRASH', w: 'noise', ft: 'highpass', L: [0, 6, 0, 5, 6, 1, 0, 4, 5, 0] },
  { n: 'RIDE', w: 'square', fixed: 700, uni: 400, ft: 'highpass', L: [0, 5, 0, 4, 6, 2, 0, 3, 4, 0] },
  { n: 'METAL', w: 'square', fixed: 500, uni: 300, ft: 'bandpass', L: [0, 3, 0, 2, 6, 5, 0, 4, 2, 2] },
  { n: 'RISER', w: 'noise', ft: 'bandpass', L: [7, 6, 0, 1, 5, 5, 0, 5, 7, 0] },
  // ---- added in v2.53: every tab filled to 32 ----
  // bass
  { n: 'RUBBER', w: 'triangle', fe: 2, L: [0, 3, 0, 1, 2, 3, 0, 6, 2, 2] },
  { n: 'WOBBLE', w: 'sawtooth', uni: 6, fe: 1, L: [0, 4, 6, 2, 2, 6, 0, 6, 7, 3] },
  { n: 'TECHNO\nBASS', w: 'square', fe: 3, L: [0, 2, 0, 1, 2, 5, 0, 6, 2, 2] },
  { n: 'FM\nPLUCK', w: 'triangle', pd: .02, L: [0, 2, 0, 1, 4, 1, 2, 6, 1, 1] },
  { n: 'SAW\nBASS', w: 'sawtooth', L: [0, 3, 5, 2, 3, 2, 0, 6, 7, 1] },
  { n: 'SINE\nPLUCK', w: 'sine', L: [0, 2, 0, 1, 4, 0, 1, 7, 2, 0] },
  { n: 'DEEP\nSAW', w: 'sawtooth', uni: 8, L: [0, 4, 6, 2, 1, 1, 0, 6, 7, 0] },
  { n: 'NEURO', w: 'sawtooth', uni: 20, L: [0, 4, 6, 2, 3, 5, 0, 5, 7, 6] },
  { n: 'HOLLOW', w: 'square', L: [0, 3, 5, 2, 2, 3, 0, 6, 7, 0, 2] },
  { n: 'BOUNCE', w: 'triangle', fe: 3, L: [0, 2, 0, 1, 3, 4, 0, 6, 1, 1] },
  { n: 'GRIT', w: 'square', nz: .1, L: [0, 3, 5, 1, 3, 2, 0, 5, 6, 5] },
  { n: 'MOOG LO', w: 'sawtooth', fe: 1, L: [0, 4, 6, 2, 1, 3, 0, 7, 7, 1] },
  { n: 'SLIDE\n303', w: 'sawtooth', fe: 3, L: [0, 2, 0, 1, 1, 6, 0, 5, 3, 2, 0, 4, 1] },
  { n: 'KICK\nBASS', w: 'sine', pd: .06, L: [0, 4, 0, 1, 2, 0, 5, 7, 3, 1] },
  // synths
  { n: 'POLY\nSAW', w: 'sawtooth', uni: 10, L: [0, 4, 6, 3, 4, 1, 0, 5, 7, 0] },
  { n: 'BRIGHT\nLEAD', w: 'sawtooth', L: [0, 4, 6, 2, 6, 2, 0, 5, 7, 1] },
  { n: 'SOFT\nLEAD', w: 'triangle', L: [1, 4, 6, 2, 4, 0, 0, 5, 7, 0] },
  { n: 'MONO\nLEAD', w: 'sawtooth', L: [0, 4, 6, 2, 5, 2, 0, 5, 7, 1, 0, 3, 1] },
  { n: 'SYNC\nLEAD', w: 'square', uni: 3, L: [0, 4, 6, 2, 6, 3, 0, 5, 7, 3] },
  { n: 'PORTA\nLEAD', w: 'sine', L: [0, 4, 6, 2, 7, 0, 0, 5, 7, 0, 0, 5, 1] },
  { n: 'ARP\nPLUCK', w: 'square', fe: 2, L: [0, 2, 0, 1, 4, 2, 0, 5, 1, 0] },
  { n: 'DIGI', w: 'square', uni: 2, fe: 1, L: [0, 3, 3, 1, 5, 4, 0, 5, 3, 2] },
  { n: 'HOUSE\nSTAB', w: 'sawtooth', uni: 8, fe: 2, L: [0, 2, 0, 1, 3, 3, 0, 6, 1, 0] },
  { n: 'CHORD\nSTAB', w: 'square', uni: 12, L: [0, 2, 0, 1, 4, 2, 0, 5, 2, 0] },
  { n: 'LASER\nLEAD', w: 'sawtooth', pd: .2, L: [0, 4, 6, 2, 6, 3, 6, 4, 7, 2] },
  { n: 'SCREAM', w: 'sawtooth', uni: 10, L: [0, 4, 6, 2, 6, 6, 0, 4, 7, 6] },
  { n: '8BIT', w: 'square', L: [0, 1, 6, 0, 7, 0, 0, 4, 4, 0] },
  { n: 'FLUTE\nLEAD', w: 'sine', nz: .05, L: [1, 4, 6, 2, 6, 0, 0, 5, 7, 0] },
  { n: 'SQUELCH', w: 'sawtooth', fe: 4, L: [0, 2, 2, 1, 2, 7, 0, 5, 3, 3] },
  { n: 'TRANCE\nLEAD', w: 'sawtooth', uni: 20, L: [0, 4, 6, 3, 5, 2, 0, 5, 7, 1] },
  { n: 'GLASS\nPLUCK', w: 'sine', uni: 4, L: [0, 3, 0, 3, 7, 0, 0, 5, 2, 0] },
  // pads
  { n: 'WARM\nSTR', w: 'sawtooth', uni: 8, L: [5, 6, 7, 6, 3, 1, 0, 5, 7, 0] },
  { n: 'AIRY', w: 'triangle', uni: 12, nz: .2, L: [6, 6, 7, 7, 5, 1, 0, 5, 7, 0] },
  { n: 'NIGHT', w: 'sawtooth', uni: 24, L: [7, 6, 7, 7, 1, 3, 0, 5, 7, 0] },
  { n: 'HALO', w: 'sine', uni: 12, L: [6, 6, 7, 7, 7, 0, 0, 5, 7, 0] },
  { n: 'FROST', w: 'square', uni: 10, L: [5, 6, 7, 6, 4, 2, 0, 4, 7, 0, 3] },
  { n: 'DREAM', w: 'triangle', uni: 16, L: [6, 6, 7, 7, 4, 1, 0, 5, 7, 0] },
  { n: 'SPACE', w: 'sawtooth', uni: 30, L: [7, 7, 7, 7, 3, 4, 0, 5, 7, 0] },
  { n: 'ORGAN\nPAD', w: 'square', uni: 4, L: [4, 6, 7, 5, 3, 0, 0, 5, 7, 0] },
  { n: 'VOX\nPAD', w: 'triangle', uni: 8, ft: 'bandpass', L: [5, 6, 7, 6, 4, 3, 0, 6, 7, 0] },
  { n: 'BRASS\nPAD', w: 'sawtooth', uni: 6, L: [4, 6, 7, 5, 4, 2, 0, 5, 7, 1] },
  { n: 'SWEEP\nPAD', w: 'sawtooth', uni: 14, fe: 2, L: [6, 7, 7, 7, 2, 4, 0, 5, 7, 0] },
  { n: 'NOISE\nPAD', w: 'noise', L: [6, 6, 7, 7, 3, 5, 0, 5, 7, 0] },
  { n: 'MELLOW', w: 'sine', uni: 4, L: [5, 6, 7, 6, 3, 0, 0, 6, 7, 0] },
  { n: 'SHIMMER', w: 'sine', uni: 20, L: [6, 6, 7, 7, 7, 1, 0, 4, 7, 0, 4] },
  { n: 'DUST\nPAD', w: 'sawtooth', uni: 8, nz: .2, L: [5, 6, 7, 6, 3, 1, 0, 5, 7, 2] },
  { n: 'CLOUD', w: 'triangle', uni: 20, L: [7, 7, 7, 7, 4, 0, 0, 5, 7, 0] },
  { n: 'DARK\nSTR', w: 'sawtooth', uni: 10, L: [6, 6, 7, 6, 1, 1, 0, 6, 7, 0] },
  { n: 'PULSE\nPAD', w: 'square', uni: 16, L: [5, 6, 7, 6, 3, 3, 0, 4, 7, 1] },
  { n: 'ECHO\nPAD', w: 'sine', uni: 10, L: [4, 6, 7, 7, 5, 0, 0, 5, 7, 0] },
  { n: 'TAPE\nPAD', w: 'triangle', uni: 6, L: [5, 6, 7, 6, 2, 1, 0, 6, 7, 3] },
  { n: 'CRYSTAL', w: 'sine', uni: 8, fe: 1, L: [5, 6, 7, 7, 7, 2, 0, 5, 7, 0] },
  { n: 'DRIFT', w: 'sawtooth', uni: 40, L: [7, 7, 7, 7, 2, 2, 0, 5, 7, 0] },
  // real instruments
  { n: 'GRAND', w: 'triangle', uni: 2, fe: 1, L: [0, 5, 2, 4, 6, 0, 0, 6, 5, 0] },
  { n: 'UPRIGHT', w: 'triangle', L: [0, 4, 2, 3, 4, 0, 0, 6, 4, 0] },
  { n: 'RHODES', w: 'sine', uni: 4, L: [0, 5, 2, 4, 5, 0, 1, 6, 5, 2] },
  { n: 'WURLI', w: 'triangle', uni: 3, L: [0, 4, 2, 3, 5, 1, 0, 6, 4, 3] },
  { n: 'CELESTA', w: 'sine', L: [0, 3, 0, 3, 7, 0, 0, 5, 3, 0] },
  { n: 'GLOCK', w: 'sine', pd: .005, L: [0, 3, 0, 3, 7, 0, 1, 5, 3, 0] },
  { n: 'XYLO', w: 'triangle', pd: .005, L: [0, 2, 0, 1, 7, 0, 1, 6, 1, 0] },
  { n: 'STEEL\nDRUM', w: 'sine', uni: 6, L: [0, 3, 0, 2, 6, 2, 1, 6, 2, 0] },
  { n: 'NYLON', w: 'triangle', fe: 2, L: [0, 3, 0, 2, 4, 0, 0, 6, 3, 0] },
  { n: 'BANJO', w: 'square', fe: 2, L: [0, 2, 0, 1, 5, 2, 0, 5, 1, 1] },
  { n: 'VIOLIN', w: 'sawtooth', uni: 4, L: [3, 5, 7, 3, 5, 1, 0, 5, 7, 0] },
  { n: 'TRUMPET', w: 'sawtooth', fe: 1, L: [1, 4, 6, 2, 5, 2, 0, 5, 7, 1] },
  { n: 'CLARINET', w: 'square', L: [1, 4, 6, 2, 4, 1, 0, 5, 7, 0] },
  { n: 'OBOE', w: 'sawtooth', ft: 'bandpass', L: [1, 4, 6, 2, 5, 3, 0, 5, 7, 0] },
  { n: 'BASS\nGTR', w: 'triangle', fe: 1, L: [0, 3, 2, 2, 2, 1, 0, 7, 4, 1] },
  // hits
  { n: '707\nKICK', w: 'sine', fixed: 58, pd: .05, L: [0, 3, 0, 1, 3, 0, 6, 7, 2, 1] },
  { n: 'DEEP\nKICK', w: 'sine', fixed: 45, pd: .1, L: [0, 5, 0, 2, 1, 0, 6, 7, 4, 0] },
  { n: 'PUNCH\nKICK', w: 'sine', fixed: 60, pd: .03, L: [0, 3, 0, 1, 4, 0, 7, 7, 1, 3] },
  { n: 'TECHNO\nKICK', w: 'sine', fixed: 50, pd: .06, L: [0, 4, 0, 1, 3, 0, 7, 7, 3, 4] },
  { n: '707\nSNARE', w: 'triangle', fixed: 210, nz: .75, pd: .02, L: [0, 2, 0, 1, 6, 1, 2, 6, 1, 0] },
  { n: 'RIM\nSHOT', w: 'triangle', fixed: 900, nz: .3, L: [0, 0, 0, 0, 7, 2, 1, 6, 0, 1] },
  { n: 'BIG\nCLAP', w: 'noise', ft: 'bandpass', L: [0, 4, 0, 3, 4, 4, 0, 7, 4, 2] },
  { n: 'TRAP\nSNARE', w: 'triangle', fixed: 240, nz: .8, pd: .02, L: [0, 2, 0, 1, 7, 1, 2, 6, 1, 2] },
  { n: 'SIDE\nSTICK', w: 'triangle', fixed: 1200, nz: .2, L: [0, 0, 0, 0, 7, 1, 0, 5, 0, 0] },
  { n: 'ROOM\nSNARE', w: 'triangle', fixed: 180, nz: .7, pd: .02, L: [0, 5, 0, 3, 5, 1, 2, 6, 4, 1] },
  { n: 'FINGER\nSNAP', w: 'noise', ft: 'highpass', L: [0, 0, 0, 0, 6, 4, 0, 6, 0, 0] },
  // percussion & fx
  { n: 'CLOSED\nHAT 2', w: 'noise', ft: 'highpass', L: [0, 0, 0, 0, 7, 2, 0, 4, 0, 0] },
  { n: 'OPEN\nHAT 2', w: 'noise', ft: 'highpass', L: [0, 5, 0, 3, 7, 2, 0, 4, 4, 0] },
  { n: 'PEDAL\nHAT', w: 'noise', ft: 'highpass', L: [0, 1, 0, 0, 6, 1, 0, 4, 1, 0] },
  { n: 'CHINA', w: 'noise', ft: 'bandpass', L: [0, 6, 0, 5, 7, 4, 0, 4, 5, 2] },
  { n: 'SPLASH', w: 'noise', ft: 'highpass', L: [0, 4, 0, 3, 7, 1, 0, 4, 3, 0] },
  { n: 'COWBELL\n2', w: 'square', fixed: 800, uni: 250, ft: 'bandpass', L: [0, 2, 0, 1, 6, 2, 0, 5, 2, 0] },
  { n: 'AGOGO', w: 'sine', fixed: 1100, L: [0, 2, 0, 1, 7, 0, 0, 5, 1, 0] },
  { n: 'TIMBALE', w: 'triangle', fixed: 450, pd: .02, L: [0, 3, 0, 1, 6, 1, 2, 6, 2, 0] },
  { n: 'LOW\nTOM', w: 'sine', fixed: 90, pd: .1, L: [0, 4, 0, 1, 4, 0, 3, 7, 3, 0] },
  { n: 'HIGH\nTOM', w: 'sine', fixed: 180, pd: .08, L: [0, 3, 0, 1, 5, 0, 3, 7, 2, 0] },
  { n: 'CABASA', w: 'noise', ft: 'highpass', L: [1, 2, 0, 1, 7, 2, 0, 4, 1, 0] },
  { n: 'TRIANGLE', w: 'sine', fixed: 2600, L: [0, 5, 0, 4, 7, 0, 0, 4, 5, 0] },
  { n: 'SWEEP\nDOWN', w: 'sawtooth', fixed: 1500, pd: .5, L: [0, 5, 0, 2, 6, 4, 7, 4, 4, 2] },
  { n: 'GLITCH', w: 'square', fixed: 1300, pd: .01, L: [0, 0, 0, 0, 7, 3, 5, 4, 0, 4] },
  { n: 'IMPACT', w: 'noise', L: [0, 6, 0, 4, 2, 5, 0, 7, 5, 4] },
];
// your own samples on sound slots (drag a WAV / MP3 onto a slot; CLEAR + tap = back to the original)
const userSmp = {}; // preset index → { name, blob, buf }
// sounds you saved into a SND slot (SND page: SAVE, SAVE): its levels, plus the track's effects then
// kept apart from the settings (lpgrid-sounds), so resetting the settings keeps them
const userSnds = (() => { try { return JSON.parse(localStorage.getItem('lpgrid-sounds')) || {}; } catch (e) { return {}; } })();
const saveUserSnds = () => { try { localStorage.setItem('lpgrid-sounds', JSON.stringify(userSnds)); } catch (e) {} };
const userSnd = i => userSnds[i] || null;
const pName = i => userSmp[i] ? userSmp[i].name : PRESETS[i].n.replace('\n', ' ');
const PI = name => { const i = PRESETS.findIndex(p => p.n.replace('\n', ' ') === name); if (i < 0) throw new Error('preset ' + name); return i; };
// SND page tabs (top row): KITS, sounds by kind, LOOPS (your audio loops) last
const SND_TAB_NAMES = ['KITS', 'BASS', 'SYNTH', 'PADS', 'REAL', 'HITS', 'FX', 'LOOPS'];
const SND_TABS = [null, ...[
  ['SUB', 'DEEP SUB', 'ACID', '303', 'REESE', 'PLUCK BASS', 'FM BASS', 'DIST BASS', 'SQR BASS', 'MOOG', 'DUB', 'GROWL', 'FUNK', 'FAT SAW', 'ROUND', 'PICK', 'WARM BASS', 'DIRTY',
    'RUBBER', 'WOBBLE', 'TECHNO BASS', 'FM PLUCK', 'SAW BASS', 'SINE PLUCK', 'DEEP SAW', 'NEURO', 'HOLLOW', 'BOUNCE', 'GRIT', 'MOOG LO', 'SLIDE 303', 'KICK BASS'],
  ['LEAD', 'SUPER SAW', 'SQR LEAD', 'ACID LEAD', 'PLUCK', 'TRANCE PLUCK', 'STAB', 'RAVE STAB', 'HOOVER', 'SWEEP', 'CHIP', 'BLIP', 'WHISTLE', 'ZAP LEAD', 'BUZZ',
    'POLY SAW', 'BRIGHT LEAD', 'SOFT LEAD', 'MONO LEAD', 'SYNC LEAD', 'PORTA LEAD', 'ARP PLUCK', 'DIGI', 'HOUSE STAB', 'CHORD STAB', 'LASER LEAD', 'SCREAM', '8BIT', 'FLUTE LEAD', 'SQUELCH', 'TRANCE LEAD', 'GLASS PLUCK'],
  ['PAD', 'WARM PAD', 'STRING PAD', 'SOFT PAD', 'DARK PAD', 'GLASS', 'CHOIR', 'AIR', 'SWELL', 'DRONE',
    'WARM STR', 'AIRY', 'NIGHT', 'HALO', 'FROST', 'DREAM', 'SPACE', 'ORGAN PAD', 'VOX PAD', 'BRASS PAD', 'SWEEP PAD', 'NOISE PAD', 'MELLOW', 'SHIMMER', 'DUST PAD', 'CLOUD', 'DARK STR', 'PULSE PAD', 'ECHO PAD', 'TAPE PAD', 'CRYSTAL', 'DRIFT'],
  ['PIANO', 'GRAND', 'UPRIGHT', 'E-PIANO', 'RHODES', 'WURLI', 'KEYS', 'ORGAN', 'CLAV', 'BELL', 'CELESTA', 'GLOCK', 'VIBES', 'MARIMBA', 'XYLO', 'KALIMBA', 'STEEL DRUM', 'MUSIC BOX',
    'GUITAR', 'NYLON', 'BANJO', 'BASS GTR', 'HARP', 'STRINGS', 'VIOLIN', 'CELLO', 'FLUTE', 'CLARINET', 'OBOE', 'BRASS', 'TRUMPET', 'SAX'],
  ['KICK', '808 KICK', '909 KICK', '707 KICK', 'HARD KICK', 'PUNCH KICK', 'TECHNO KICK', 'SOFT KICK', 'SUB KICK', 'DEEP KICK', 'CLICK KICK', 'DIST KICK', 'LOFI KICK', 'BOOM', // HITS: kicks, then snares & claps
    'SNARE', '808 SNARE', '909 SNARE', '707 SNARE', 'TIGHT SNARE', 'FAT SNARE', 'TRAP SNARE', 'ROOM SNARE', 'NOISE SNARE', 'LOFI SNARE', 'CLAP', 'CLAP 2', 'BIG CLAP', 'SNAP', 'FINGER SNAP', 'RIM', 'RIM SHOT', 'SIDE STICK'],
  ['HAT', 'CLOSED HAT 2', 'PEDAL HAT', 'OPEN HAT', 'OPEN HAT 2', 'SHAKER', 'CABASA', 'TAMB', 'RIDE', 'CRASH', 'SPLASH', 'CHINA', 'COW BELL', 'COWBELL 2', 'AGOGO', 'TRIANGLE',
    'TOM', 'LOW TOM', 'HIGH TOM', 'CONGA', 'BONGO', 'TIMBALE', 'CLAVES', 'WOOD', 'METAL', 'LASER', 'ZAP', 'SWEEP DOWN', 'GLITCH', 'NOISE HIT', 'IMPACT', 'RISER'],
].map(list => list.map(PI)), null]; // last tab: LOOPS

// One-octave drum kits (INST/SND row 4): each kit gives every note C…B its own drum sound.
// Layout: C kick · C# rim · D snare · D# clap · E snare 2 · F low tom · F# hat · G mid tom ·
//         G# short hat · A high tom · A# open hat · B cowbell. Kits differ by tweaked sound levels.
const KIT_ROLES = ['kick', 'rim', 'snare', 'clap', 'snare2', 'tom', 'hat', 'tom', 'hat2', 'tom', 'ohat', 'cow'];
const ROLE_PRESET = { kick: 0, rim: 6, snare: 1, snare2: 1, clap: 2, tom: 5, hat: 3, hat2: 3, ohat: 4, cow: 7 };
const ROLE_BASE = { snare2: { 1: 3, 4: 7 }, hat2: { 1: 0, 7: 3 } };
const KITS = [
  { n: '808', kick: { 1: 6, 6: 5, 4: 2 }, snare: { 4: 5 }, hat: { 1: 0 }, tom: { 1: 5 } },
  { n: '909', kick: { 1: 4, 6: 6, 4: 3 }, snare: { 4: 6 }, hat: { 4: 7 } },
  { n: 'TECHNO', kick: { 1: 5, 6: 7, 4: 2 }, snare: { 4: 4, 1: 1 }, hat: { 1: 1, 4: 6 } },
  { n: 'LOFI', all: { 4: 3 }, kick: { 1: 3 } },
  { n: 'TRAP', kick: { 1: 7, 6: 4, 4: 2, 3: 4 }, snare: { 1: 1 }, hat: { 1: 0, 4: 7 } },
  { n: 'ELECTRO', kick: { 1: 3, 6: 7 }, snare: { 4: 7 }, hat: { 4: 5 } },
  { n: 'MINIMAL', kick: { 1: 2, 6: 5 }, snare: { 7: 4 }, hat: { 7: 3 } },
  { n: 'HEAVY', kick: { 1: 5, 6: 7, 7: 7 }, snare: { 1: 4, 7: 7 }, tom: { 1: 6 } },
  // v2.24: kits can swap in other sounds per role (p: role \u2192 preset name)
  { n: 'HOUSE', p: { kick: '909 KICK', snare: 'CLAP 2', clap: 'CLAP', hat: 'HAT', rim: 'SHAKER', cow: 'TAMB' } },
  { n: 'DNB', p: { kick: 'HARD KICK', snare: 'TIGHT SNARE', snare2: '909 SNARE', rim: 'SNAP', cow: 'RIDE' } },
  { n: 'DUSTY', p: { kick: 'LOFI KICK', snare: 'LOFI SNARE', snare2: 'SNARE', rim: 'RIM', cow: 'SHAKER' }, all: { 4: 3 } },
  { n: 'INDUST', p: { kick: 'DIST KICK', snare: 'FAT SNARE', snare2: 'NOISE SNARE', clap: 'NOISE HIT', cow: 'METAL' } },
  { n: 'LATIN', p: { kick: 'SOFT KICK', rim: 'CLAVES', tom: 'CONGA', hat: 'SHAKER', hat2: 'TAMB', cow: 'COW BELL' } },
  { n: 'ACOUSTIC', p: { kick: 'SOFT KICK', snare: 'FAT SNARE', snare2: 'SNARE', rim: 'WOOD', ohat: 'RIDE', cow: 'CRASH' } },
  // v2.53
  { n: 'GARAGE', p: { kick: '909 KICK', snare: 'RIM SHOT', snare2: 'CLAP 2', clap: 'SNAP', hat: 'CLOSED HAT 2', hat2: 'SHAKER', ohat: 'OPEN HAT 2', cow: 'TAMB' } },
  { n: 'BREAKS', p: { kick: 'PUNCH KICK', snare: 'ROOM SNARE', snare2: 'SNARE', clap: 'CLAP', hat: 'HAT', ohat: 'OPEN HAT', cow: 'RIDE' } },
  { n: 'HIPHOP', p: { kick: 'DEEP KICK', snare: 'LOFI SNARE', snare2: 'SNAP', clap: 'BIG CLAP', rim: 'SIDE STICK', hat: 'PEDAL HAT', cow: 'SHAKER' } },
  { n: 'BOOM BAP', p: { kick: 'LOFI KICK', snare: 'FAT SNARE', snare2: 'RIM SHOT', clap: 'CLAP', hat: 'HAT', ohat: 'OPEN HAT', cow: 'TAMB' }, all: { 9: 2 } },
  { n: 'DUB', p: { kick: 'BOOM', snare: 'ROOM SNARE', snare2: 'RIM SHOT', rim: 'SIDE STICK', hat: 'SHAKER', ohat: 'SPLASH', cow: 'IMPACT' } },
  { n: 'MICRO', p: { kick: 'CLICK KICK', snare: 'TIGHT SNARE', snare2: 'SNAP', clap: 'FINGER SNAP', rim: 'GLITCH', hat: 'PEDAL HAT', ohat: 'CLOSED HAT 2', cow: 'CLAVES' } },
  { n: 'GABBER', p: { kick: 'DIST KICK', snare: 'TRAP SNARE', snare2: 'NOISE SNARE', clap: 'BIG CLAP', hat: 'CLOSED HAT 2', ohat: 'CHINA', cow: 'IMPACT' }, all: { 9: 4 } },
  { n: 'DISCO', p: { kick: '707 KICK', snare: '707 SNARE', snare2: 'CLAP', clap: 'CLAP 2', hat: 'HAT', ohat: 'OPEN HAT 2', cow: 'COWBELL 2' } },
  { n: 'FUNK', p: { kick: 'SOFT KICK', snare: 'ROOM SNARE', snare2: 'RIM SHOT', clap: 'CLAP', rim: 'SIDE STICK', hat: 'PEDAL HAT', ohat: 'OPEN HAT', cow: 'AGOGO' } },
  { n: '808 DEEP', p: { kick: 'SUB KICK', snare: '808 SNARE', snare2: 'CLAP', clap: 'CLAP 2', tom: 'LOW TOM', hat: 'HAT', ohat: 'OPEN HAT', cow: 'COW BELL' } },
  { n: '909 CLUB', p: { kick: '909 KICK', snare: '909 SNARE', snare2: 'CLAP 2', clap: 'BIG CLAP', tom: 'HIGH TOM', hat: 'CLOSED HAT 2', ohat: 'OPEN HAT 2', cow: 'RIDE' } },
  { n: 'ROOM', p: { kick: 'SOFT KICK', snare: 'ROOM SNARE', snare2: 'SNARE', rim: 'SIDE STICK', tom: 'LOW TOM', ohat: 'RIDE', cow: 'SPLASH' } },
  { n: 'METAL', p: { kick: 'HARD KICK', snare: 'FAT SNARE', snare2: 'METAL', clap: 'NOISE HIT', rim: 'GLITCH', ohat: 'CHINA', cow: 'COWBELL 2' } },
  { n: 'GLITCH', p: { kick: 'CLICK KICK', snare: 'NOISE SNARE', snare2: 'GLITCH', clap: 'ZAP', rim: 'LASER', hat: 'CLOSED HAT 2', ohat: 'SWEEP DOWN', cow: 'GLITCH' } },
  { n: 'DEEP', p: { kick: 'DEEP KICK', snare: 'NOISE SNARE', snare2: 'SNAP', clap: 'CLAP 2', hat: 'PEDAL HAT', ohat: 'OPEN HAT', cow: 'IMPACT' } },
  { n: 'TRIBAL', p: { kick: 'BOOM', snare: 'TIMBALE', snare2: 'BONGO', rim: 'CLAVES', tom: 'CONGA', hat: 'SHAKER', hat2: 'CABASA', cow: 'AGOGO' } },
  { n: 'RAVE', p: { kick: 'TECHNO KICK', snare: '909 SNARE', snare2: 'BIG CLAP', clap: 'CLAP', hat: 'CLOSED HAT 2', ohat: 'OPEN HAT 2', cow: 'RISER' } },
  { n: 'LOFI 2', p: { kick: 'LOFI KICK', snare: 'LOFI SNARE', snare2: 'SNAP', clap: 'CLAP', rim: 'WOOD', hat: 'PEDAL HAT', ohat: 'SPLASH', cow: 'TRIANGLE' }, all: { 4: 3, 9: 2 } },
];
function buildKit(k) {
  const kit = {};
  KIT_ROLES.forEach((role, pc) => {
    const group = role.replace(/2$/, '');
    const own = k.p && (k.p[role] || k.p[group]), preset = own ? PI(own) : ROLE_PRESET[role], L = [...PRESETS[preset].L];
    [k.all, own ? null : ROLE_BASE[role], k[group]].forEach(o => o && Object.entries(o).forEach(([i, v]) => { L[i] = v; }));
    kit[pc] = { preset, L };
  });
  return kit;
}

// One effect per track; parameters are levels 0–7 (vertical sliders on FX/EDIT page 2)
const FX = [
  { n: 'OFF', p: [], d: [] },
  { n: 'DELAY', p: ['MIX', 'TIME', 'FEEDBACK', 'TONE'], d: [3, 2, 3, 4] }, // TIME default 1/16.
  { n: 'REVERB', p: ['MIX', 'SIZE', 'DAMPING', 'DENSITY'], d: [3, 4, 3, 2] }, // DENSITY 2 = the reverb as it was before (v2.84)
  { n: 'DRIVE', p: ['MIX', 'AMOUNT', 'TONE', 'LEVEL'], d: [7, 3, 5, 4] },
  { n: 'FILTER', p: ['CUTOFF', 'RESO-\nNANCE', 'RATE', 'DEPTH'], d: [4, 3, 5, 0] },
  { n: 'CHORUS', p: ['MIX', 'RATE', 'DEPTH'], d: [4, 5, 3] },
  { n: 'TREM', p: ['RATE', 'DEPTH'], d: [4, 4] },
  { n: 'CRUSH', p: ['MIX', 'BITS'], d: [7, 3] },
];
// sliders whose direction changed in v2.85 (project format 3): fx name \u2192 slider index; older projects get 7 \u2212 value
const FLIPPED = { FILTER: 2, CHORUS: 1, TREM: 0 };

