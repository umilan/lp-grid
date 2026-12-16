// Per-page tests: what each page shows and does, on every controller layout.
//   node tests/pages.test.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const server = http.createServer((q, s) => { const f = path.join(ROOT, q.url.split('?')[0]); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
let fails = 0;
const ok = (name, cond, info = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!cond) fails++; };
(async () => {
  await new Promise(r => server.listen(0, r));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 1000 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${server.address().port}/lpgrid.html`); await p.waitForTimeout(1000);
  // helpers inside the page
  await p.evaluate(() => {
    window.T = {
      go(layout, mode, p2, track = 1) { setLayout(layout, 'test'); applyProject(JSON.parse(DEMOS[track === 0 || track === 7 ? 0 : 2].data)); closeOverlays(true); activeMode = mode; page2 = p2; curTrack = track; selBlink = false; render(); },
      d: (r, c) => padDesc(r, c),
      lab: (r, c) => (padDesc(r, c).label || '').replace(/\n/g, ' '),
      tap(r, c) { padDown(r, c); const h = held.get(r * 8 + c); padUp(r, c); if (h && h.hold) clearTimeout(h.hold); },
    };
    window.say = () => {};
  });
  for (const lay of ['pro', 'mini']) {
    const top = lay === 'mini' ? 1 : 0;
    // FX (page 1 = effect settings)
    ok(`${lay} FX: effect sliders reach the top row on show`, await p.evaluate(([l, top]) => { T.go(l, 0, true); const tr = S.tracks[1]; const fx = tr.fxFocus; T.tap(top, 0); return tr.fxP[fx][0] === 7; }, [lay, top]));
    ok(`${lay} FX: the right column lists the effects`, await p.evaluate(l => { T.go(l, 0, true); return [...Array(8)].some((_, r) => /DELAY|REVERB/.test(T.lab(r, 7))); }, lay));
    // SND
    ok(`${lay} SND: tabs on row ${top + 1}`, await p.evaluate(([l, top]) => { T.go(l, 1, false); return T.lab(top, 0) === 'KITS' && T.lab(top, 1) === 'BASS'; }, [lay, top]));
    ok(`${lay} SND: a tab tap opens that tab`, await p.evaluate(([l, top]) => { T.go(l, 1, false); T.tap(top, 2); return curSndTab() === 2; }, [lay, top]));
    ok(`${lay} SND: loop track: CHOP on row 6, 16 slice pads on the two bottom rows`, await p.evaluate(l => { T.go(l, 1, false, 7); return /CHOP/.test(T.lab(5, 0)) && T.lab(7, 0) === 'SLICE 1' && T.lab(7, 7) === 'SLICE 8' && T.lab(6, 0) === 'SLICE 9' && T.lab(6, 7) === 'SLICE 16'; }, lay));
    ok(`${lay} SND: SAVE, SAVE saves the sound + effects into its slot; picking it brings them back; CLEAR + tap = built-in`, await p.evaluate(l => {
      T.go(l, 1, false, 1); const tr = S.tracks[1], i = tr.preset, built = JSON.stringify(PRESETS[i].L);
      tr.L = [...tr.L]; tr.L[4] = 1; tr.fxOn = tr.fxOn.map(() => false); tr.fxOn[2] = true;
      toggleSavePick(); toggleSavePick(); clearInterval(saveConfirmT); saveConfirmT = null;
      const saved = !!userSnd(i) && userSnd(i).L[4] === 1 && userSnd(i).fxOn[2];
      tr.L[4] = 6; tr.fxOn[2] = false;
      let pad = null; for (let r = 0; r < 8 && !pad; r++) for (let c = 0; c < 8; c++) { const sl = sndSlot(r, c); if (sl && sl.kind === 'preset' && sl.i === i) { pad = [r, c]; break; } }
      if (!pad) return 'no pad';
      T.tap(pad[0], pad[1]); const back = tr.L[4] === 1 && tr.fxOn[2] && /\u2605/.test(T.lab(pad[0], pad[1]));
      mods.clear = true; T.tap(pad[0], pad[1]); mods.clear = false;
      const gone = !userSnd(i) && JSON.stringify(presetL(i)) === built;
      return saved && back && gone;
    }, lay));
    ok(`${lay} SND edit: DECAY reaches HOLD on the top row on show`, await p.evaluate(([l, top]) => { T.go(l, 1, true); return [...Array(8)].some((_, c) => T.lab(top, c) === 'HOLD'); }, [lay, top]));
    // CLIPS
    ok(`${lay} CLIPS: slot 1 on row 2 (STOP ROW off)`, await p.evaluate(l => { prefs.stopRow = false; T.go(l, 2, false); return clipRow(1) === 0 && /KICK|1/.test(T.lab(1, 0)); }, lay));
    ok(`${lay} CLIPS: STOP ROW on shows STOP pads`, await p.evaluate(l => { prefs.stopRow = true; T.go(l, 2, false); const ok = T.lab(4, 0) === 'STOP'; prefs.stopRow = false; return ok; }, lay));
    ok(`${lay} CLIPS: the playing clip's pad is found for its flash`, await p.evaluate(l => { T.go(l, 2, false); const e = clipPadFor(0); return !!e && clipRow(pads.findIndex(row => row.includes(e))) === S.tracks[0].active; }, lay));
    ok(`${lay} CLIPS: tapping an empty slot starts recording a new clip`, await p.evaluate(l => { T.go(l, 2, false, 3); const st = window.startPlay; window.startPlay = () => {}; prefs.recWait = true; T.tap(4, 3); const r = S.rec && !!S.tracks[3].clips[3]; setRec(false); window.startPlay = st; return r; }, lay));
    ok(`${lay} step edit: while playing without REC a key never adds to the selected step, but removes its note`, await p.evaluate(l => { T.go(l, 2, true, 2); const tr = S.tracks[2]; ensureClip(tr); const cl = tr.clips[tr.active]; tr.sel = 1; const L = stepLayout(cl); const before = cl.notes.length;
      const r = 7, c = [...Array(8)].findIndex((_, c) => pianoNote(r - L.kbStart, c, L.pairs, L.base) !== null);
      playing = true; S.rec = false; T.tap(r, c); const kept = cl.notes.length === before; playing = false; T.tap(r, c); const added = cl.notes.length === before + 1; playing = true; T.tap(r, c); const removed = cl.notes.length === before; playing = false; tr.sel = -1; return kept && added && removed; }, lay));
    ok(`${lay} step edit: CLEAR + first and last step pad held 3 s cuts those steps out`, await p.evaluate(async l => {
      T.go(l, 2, true, 2); const tr = S.tracks[2]; ensureClip(tr); const cl = tr.clips[tr.active];
      cl.len = 32; cl.notes = [...Array(32)].map((_, s) => ({ s, n: 60 + (s % 12), len: 1 })); cl.auto = [];
      const z = stepLayout(cl).z; if (z !== 1) return 'zoomed ' + z;
      mods.clear = true; padDown(2, 2); padDown(3, 1); // steps 3 … 10
      const early = clipLen(cl) === 32;
      await new Promise(res => setTimeout(res, 3200));
      padUp(2, 2); padUp(3, 1); mods.clear = false;
      const one = cl.notes.find(n => n.s === 2);
      return early && clipLen(cl) === 24 && cl.notes.length === 24 && !!one && one.n === 60 + 10 % 12 && !cl.notes.some(n => n.s >= 24);
    }, lay));
    ok(`${lay} step edit: DUP held 3 s copies the filled half into the empty half (a tap only switches DUP on)`, await p.evaluate(async l => {
      T.go(l, 2, true, 2); const tr = S.tracks[2]; ensureClip(tr); const cl = tr.clips[tr.active];
      cl.len = 32; cl.notes = [{ s: 16, n: 69, len: 1 }, { s: 20, n: 72, len: 1 }]; cl.auto = [];
      const b = fnKeys.DUP, dn = () => b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), up = () => b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      dn(); up(); const tap = cl.notes.length === 2 && b.getAttribute('aria-pressed') === 'true';
      dn(); up(); // off again
      dn(); const seen = new Set(); for (let k = 0; k < 16; k++) { await new Promise(res => setTimeout(res, 200)); blinkKeys(); seen.add(b.classList.contains('down')); }
      const flashed = seen.size === 2; await new Promise(res => setTimeout(res, 200)); up();
      const ok = cl.notes.length === 4 && cl.notes.some(n => n.s === 0 && n.n === 69) && cl.notes.some(n => n.s === 4 && n.n === 72) && !mods.dup && b.getAttribute('aria-pressed') === 'false';
      return tap && ok && flashed;
    }, lay));
    ok(`${lay} CLIPS: ↑ / ↓ beside STOP ALL scroll the slots and scenes`, await p.evaluate(l => { prefs.stopRow = false; T.go(l, 2, false); clipOff = 0; T.tap(5, 6); const ok1 = clipOff === 1 && T.lab(5, 0) === 'SCENE 2'; S.tracks[0].clips[4] = { notes: [] }; render(); const ok2 = /5/.test(T.lab(4, 0)); T.tap(5, 5); const ok3 = clipOff === 0; S.tracks[0].clips[4] = null; return ok1 && ok2 && ok3; }, lay));
    // KEYS
    ok(`${lay} KEYS: kit layout REPEAT on row ${top + 1}`, await p.evaluate(([l, top]) => { T.go(l, 3, false, 0); return /REPEAT/.test(T.lab(top, 0)); }, [lay, top]));
    ok(`${lay} KEYS: octave keys ${lay === 'mini' ? 'beside the keyboard' : 'not needed (arrow buttons)'}`, await p.evaluate(([l]) => { T.go(l, 3, false, 0); return (T.d(6, 0).tone === 'octkey') === (l === 'mini'); }, [lay]));
    ok(`${lay} KEYS: a key plays its note`, await p.evaluate(l => { T.go(l, 3, false, 1); audio(); let n = null; const o = window.voice; window.voice = (ti, note, ...a) => { n = note; return o(ti, note, ...a); }; T.tap(7, 0); window.voice = o; return n === keysNote(7, 0); }, lay));
    // MIX
    ok(`${lay} MIX: SOLO on row ${top + 1}, MUTE at the bottom`, await p.evaluate(([l, top]) => { T.go(l, 4, false); return T.lab(top, 0) === 'SOLO' && T.lab(7, 0) === 'MUTE' && /^VOL/.test(T.lab(6, 0)); }, [lay, top]));
    ok(`${lay} MIX: a fader tap sets the volume`, await p.evaluate(([l, top]) => { T.go(l, 4, false); T.tap(6, 2); const lo = S.tracks[2].vol === 0; T.tap(top + 1, 2); return lo && S.tracks[2].vol === 5; }, [lay, top]));
    ok(`${lay} MIX: SOLO tap solos the track`, await p.evaluate(([l, top]) => { T.go(l, 4, false); T.tap(top, 3); const ok = S.tracks[3].solo && !S.tracks[0].solo; T.tap(top, 3); return ok && !S.tracks[3].solo; }, [lay, top]));
    ok(`${lay} MIX: hold SOLO = mute all other tracks (again = unmute)`, await p.evaluate(async ([l, top]) => { T.go(l, 4, false); S.tracks.forEach(x => { x.mute = false; x.solo = false; });
      const hold = async () => { padDown(top, 2); await new Promise(r => setTimeout(r, 550)); padUp(top, 2); };
      await hold(); const m = S.tracks.every((x, j) => j === 2 ? !x.mute && !x.solo : x.mute); await hold(); const u = S.tracks.every(x => !x.mute && !x.solo); return m && u; }, [lay, top]));
    ok(`${lay} MIX: hold several SOLOs = mute all but those; hold one + tap another = solo both`, await p.evaluate(async ([l, top]) => { T.go(l, 4, false); S.tracks.forEach(x => { x.mute = false; x.solo = false; });
      padDown(top, 2); padDown(top, 5); await new Promise(r => setTimeout(r, 550)); padUp(top, 2); padUp(top, 5);
      const m = S.tracks.every((x, j) => (j === 2 || j === 5) ? !x.mute : x.mute);
      S.tracks.forEach(x => { x.mute = false; x.solo = false; });
      padDown(top, 1); await new Promise(r => setTimeout(r, 100)); T.tap(top, 4); await new Promise(r => setTimeout(r, 500)); padUp(top, 1);
      const sol = S.tracks.every((x, j) => x.solo === (j === 1 || j === 4)) && S.tracks.every(x => !x.mute); S.tracks.forEach(x => { x.solo = false; }); applyMix(); return m && sol; }, [lay, top]));
    ok(`${lay} MIX meters: a tap is an invisible fader (bottom = lowest, top = highest)`, await p.evaluate(([l, top]) => { T.go(l, 4, true); T.tap(7, 4); const lo = S.tracks[4].vol === 0; T.tap(top, 4); const hi = S.tracks[4].vol === 5; return lo && hi && !S.tracks[4].mute && !S.tracks[4].solo; }, [lay, top]));
    ok(`${lay} MIX meters: 8 levels over the rows on show`, await p.evaluate(([l, top]) => { T.go(l, 4, true); meterLvl.fill(0); meterLvl[0] = 8; render(); const n = pads.filter((row, r) => r >= top && /meter/.test(row[0].className)).length; meterLvl.fill(0); return n === 8 - top; }, [lay, top]));
    // PROJECTS / SETTINGS / CLICK
    ok(`${lay} PROJECTS: slot 1 top-left of what's on show`, await p.evaluate(([l, top]) => { T.go(l, 3, false); openProjects('load'); projBank = 0; const r = projSlotAt(top, 0) === 0 && projSlotAt(top - 1, 0) === (top ? -1 : projSlotAt(top - 1, 0)); closeOverlays(true); return r; }, [lay, top]));
    ok(`${lay} SETTINGS: detection row next to the bottom`, await p.evaluate(l => { T.go(l, 3, false); openSettings(); render(); const r = /DETECT/.test(T.lab(6, 0)); closeOverlays(true); return r; }, lay));
    ok(`${lay} CLICK settings: every click sound has a pad`, await p.evaluate(l => { T.go(l, 3, false); const seen = new Set(); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const i = clickIdx(r, c); if (i >= 0) seen.add(i); } return seen.size >= CLICKS.length; }, lay));
  }
  // a controller that doesn't exist yet: the pages adapt from its layout entry alone
  ok('a new layout entry is enough for every page to draw', await p.evaluate(() => {
    LAYOUTS.test = { name: 'TEST', topRow: 2, rows: 6, arrows: false }; prefs.layout = 'test';
    try { for (const [m, p2] of [[0, false], [0, true], [1, false], [1, true], [2, false], [2, true], [3, false], [3, true], [4, false], [4, true]]) { activeMode = m; page2 = p2; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) padDesc(r, c); }
      return PAGES[1].geo().tabRow === 2 && PAGES[3].geo().kit.rpt === 2 && PAGES[3].geo().octKeys && projPerPage() === 48;
    } finally { delete LAYOUTS.test; prefs.layout = 'pro'; }
  }));
  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close(); server.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails);
})();
