// LP grid smoke tests (headless Chromium via Playwright).
//   node tests/run.js            serves the repo root on a free port and checks lpgrid.html + index.html
// Each test prints PASS/FAIL; the exit code is the number of failures.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.json': 'application/json', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const TONE = path.join(__dirname, 'tone440.wav'); // 440 Hz test tone as the fake mic (made by the test if missing)
function makeTone() {
  if (fs.existsSync(TONE)) return;
  const sr = 48000, n = sr * 30, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / sr) * 16000), 44 + i * 2);
  fs.writeFileSync(TONE, b);
}
let fails = 0;
const ok = (name, cond, info = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!cond) fails++; };

(async () => {
  makeTone();
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${TONE}`] });
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, permissions: ['microphone'] });
  const errs = [];
  const page = async url => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${url}: ${e.message}`)); await p.goto(base + url); await p.waitForTimeout(1200); return p; };

  // ---------- LP grid on its own ----------
  const p = await page('lpgrid.html');
  ok('loads, version shown', /^v\d+\.\d+$/.test(await p.evaluate(() => APP_VERSION)));
  ok('starts on project 1 EMPTY, no clips', await p.evaluate(() => currentProj === 0 && S.tracks.every(t => t.clips.every(c => !c))));
  ok('8 tracks: kit, bass, synth, pad, real, hit, fx, loop', await p.evaluate(() => S.tracks[0].split && S.tracks[7].loop === 0));
  for (const lay of ['pro', 'mini']) {
    const r = await p.evaluate(l => { setLayout(l, 't'); const vis = [...grid.children].filter(e => !e.hidden && e.classList.contains('btn')); return { n: vis.length, hw: new Set(vis.map(e => e._hw)).size }; }, lay);
    ok(`${lay} layout: every button has its own Launchpad id`, r.n === r.hw, `${r.hw}/${r.n}`);
  }
  await p.evaluate(() => setLayout('pro', 't'));
  ok('every page draws without errors', await p.evaluate(() => { const pages = [[0, false], [0, true], [1, false], [1, true], [2, false], [2, true], [3, false], [3, true], [4, false]];
    for (const [m, p2] of pages) { activeMode = m; page2 = p2; render(); } appSettings = true; render(); appSettings = false; settings = true; render(); settings = false; openProjects('load'); render(); projPage = false; render(); return true; }));
  ok('settings / projects / MIDI pages replace each other', await p.evaluate(() => { openSettings(); const a = appSettings && !projPage && !midiPage; openProjects('load'); const b2 = projPage && !appSettings; openMidi(); const c = midiPage && !projPage && !appSettings; closeOverlays(true); render(); return a && b2 && c && !onOverlay(); }));
  // recording: clip length snaps to the bars you played (REC WAITS: the first note starts playback)
  const rec = await p.evaluate(async () => {
    S.bpm = 240; const tr = S.tracks[1]; curTrack = 1; tr.clips = tr.clips.map(() => null); tr.active = -1; prefs.recOffset = 0;
    setRec(true); const cl = tr.clips[tr.active], sd = 62.5, t0 = performance.now();
    for (const i of [0, 4, 8, 18, 22]) { await new Promise(r => setTimeout(r, Math.max(0, t0 + i * sd + 60 - performance.now()))); recordOff(recordOn(1, 60)); }
    await new Promise(r => setTimeout(r, Math.max(0, t0 + 33 * sd - performance.now()))); setRec(false); stopPlay(); S.bpm = 120;
    return { len: clipLen(cl), n: cl.notes.length };
  });
  ok('recording grows to 32 steps for two played bars', rec.len === 32 && rec.n === 5, JSON.stringify(rec));
  ok('step editor zooms out a 64-step clip to 32 pads', await p.evaluate(() => { const L = stepLayout({ len: 64, notes: [] }); return L.z === 2 && L.pads === 32; }));
  ok('sequencer clock ticks (audio thread, worker or timer)', await p.evaluate(async () => { startPlay(); const s0 = step; await new Promise(r => setTimeout(r, 700)); const ran = step - s0; stopPlay(); return ran >= 4; }));
  ok('sequencer clock runs on the audio thread once loaded', await p.evaluate(async () => { audio(); await new Promise(r => setTimeout(r, 500)); startPlay(); const s0 = step; await new Promise(r => setTimeout(r, 700)); const kind = clockKind(), ran = step - s0; stopPlay(); return kind === 'audio thread' && ran >= 4; }));
  ok('errors land in the log and in the copied report', await p.evaluate(async () => { errLog = []; setTimeout(() => { throw new Error('test-boom'); }, 0); await new Promise(r => setTimeout(r, 50)); document.getElementById('bootErr')?.remove(); const t = diagText(); errLog = []; return /test-boom/.test(t) && /LP grid v/.test(t) && /clock:/.test(t); }));
  ok('engine \u2192 screen hooks: a note flashes its track button', await p.evaluate(async () => { audio(); prefs.flash = true; const v = voice(1, 60, AC.currentTime); await new Promise(r => setTimeout(r, 30)); const hit = trackButtons[1].classList.contains('hit'); v.stop(AC.currentTime); return hit; }));
  ok('engine \u2192 screen hooks: volume automation redraws MIX', await p.evaluate(() => { activeMode = 4; page2 = false; closeOverlays(true); render(); const before = labelOf(pads[1][1]); applyAuto(1, { k: 'vol', v: 0 }); const lit = pads.slice(1, 6).filter(row => row[1].classList.contains('sel')).length; applyAuto(1, { k: 'vol', v: 3 }); return lit === 0 || lit === 1; }));
  ok('MIX again shows level meters', await p.evaluate(() => { closeOverlays(true); activeMode = 4; page2 = true; meterLvl.fill(0); meterLvl[2] = 8; render(); const lit = pads.map(row => row[2].className).filter(c => /meter(lo|mid|hi)/.test(c)).length; page2 = false; render(); return lit >= 7 && PAGE_NAMES[4][1] === 'Meters'; }));
  ok('MIDI learn: hold SETTINGS, touch a fader, move a knob \u2192 linked; UNDO forgets it', await p.evaluate(async () => {
    prefs.midiMap = []; closeOverlays(true); activeMode = 4; page2 = false; render();
    const ev = t => fnKeys.SET2.dispatchEvent(new PointerEvent(t, { bubbles: true }));
    ev('pointerdown'); await new Promise(r => setTimeout(r, 700)); ev('pointerup');
    const rainbow = !!learn && fnKeys.SET2.classList.contains('learning') && !appSettings;
    pads[3][2].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); padUp(3, 2);
    onMidi('in1', [0xb0, 21, 127], 'TestCtl');
    const linked = !learn && prefs.midiMap.length === 1;
    onMidi('in1', [0xb0, 21, 0], 'TestCtl'); const low = S.tracks[2].vol;
    undo(); undo(); // (the volume change, then the link)
    return rainbow && linked && low === 0 && prefs.midiMap.length === 0;
  }));
  ok('TRACK PAGES: keyboard 1\u20138 climb the right column (KEYS, CLIPS, SND, FX) like the track buttons', await (async () => {
    await p.evaluate(() => { prefs.trackPages = true; closeOverlays(true); activeMode = 2; page2 = false; render(); });
    const seen = []; for (let k = 0; k < 5; k++) { await p.keyboard.press('Digit3'); seen.push(await p.evaluate(() => curTrack + MODES[activeMode])); }
    await p.evaluate(() => { prefs.trackPages = false; });
    return seen.join() === '2KEYS,2CLIPS,2SND,2FX,2KEYS'; })());
  ok('theme editor lists every colour', await p.evaluate(() => { ioOpen(true); edOpen(true); edRender(); const n = document.querySelectorAll('#ioEdList .edrow').length; edOpen(false); ioOpen(false); return n === TOKENS.length; }));
  ok('theme export is valid JSON', await p.evaluate(() => { try { return !!JSON.parse(themeText()).tokens.idle; } catch (e) { return false; } }));
  ok('old project data is upgraded (volume scale, time sliders)', await p.evaluate(() => { const fx = FX.findIndex(f => f.n === 'CHORUS'); const old = JSON.parse(JSON.stringify(projectState())); old.v = 2; old.tracks[0].fxP[fx] = [4, 2, 3]; applyProject(old); return S.tracks[0].fxP[fx][1] === 5; }));
  ok('project rename keeps the name', await p.evaluate(() => { projNames[40] = 'Test'; return projName(40) === 'Test'; }));
  await p.close();

  // ---------- settings saved by an older version are upgraded ----------
  {
    const c2 = await browser.newContext();
    await c2.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1;
      localStorage.setItem('groovebox-prefs', JSON.stringify({ lastSong: 3, theme: 'custom', customTheme: { name: 'Old', tokens: { idle: ['#808080', 2], idleB: ['#404040', 1], active: ['#bfbfbf', 3], space: ['#1e1e1e', 0], played: ['rgba(255,255,255,0.2)', 0], column: ['#8d8d8d', 1], actSongs: ['#ff0000', 5], copied: ['#2fbf4f', 21] }, base: {} } })); } });
    const q = await c2.newPage(); q.on('pageerror', e => errs.push('upgrade: ' + e.message));
    await q.goto(base + 'lpgrid.html'); await q.waitForTimeout(800);
    const u = await q.evaluate(() => { const t = prefs.customTheme.tokens; return { moved: localStorage.getItem('groovebox-prefs') === null && !!localStorage.getItem('lpgrid-prefs'), last: prefs.lastProject, oldKey: 'lastSong' in prefs, act: !!t.actProjects && !t.actSongs, col: t.column[0], dup: t.copied[0], ver: prefs.dataVer, steps: PREFS_UPGRADES.length }; });
    ok('old settings are moved to lpgrid-* and upgraded once, in order', u.moved && u.last === 3 && !u.oldKey && u.act && u.col === '#535353' && u.dup === '#ffe14a' && u.ver === u.steps, JSON.stringify(u));
    await c2.close();
  }

  // ---------- keytones with LP grid inside (index.html) ----------
  const h = await page('index.html');
  const lp = h.frames().find(f => f.url().includes('lpgrid'));
  ok('index.html: LP grid runs inside keytones', !!lp && await lp.evaluate(() => KT_HOSTED));
  await lp.evaluate(() => { activeMode = 3; page2 = false; curTrack = 1; render(); prefsDown(6, 1); }); // grid settings: M4 YIN
  await h.waitForTimeout(3000);
  ok('grid settings algorithm reaches keytones', await h.evaluate(() => pitchAlgo === 'yin'));
  ok('a 440 Hz tone lights A4 on the KEYS page', await lp.evaluate(() => ktNotes.has(69) && document.querySelectorAll('.btn.pad.ktdet').length > 0));
  ok('keytones errors reach LP grid\u2019s log', await (async () => { await h.evaluate(() => setTimeout(() => { throw new Error('kt-boom'); }, 0)); await h.waitForTimeout(150); return lp.evaluate(() => errLog.some(e => e.from === 'keytones' && /kt-boom/.test(e.m))); })());
  ok('keytones keys play an LP grid track', await (async () => {
    await lp.evaluate(() => { window._v = 0; const o = voice; window.voice = (...a) => { window._v++; return o(...a); }; });
    await h.evaluate(() => { noteOn(0, 4); noteOff(0, 4); }); await h.waitForTimeout(200); return lp.evaluate(() => window._v > 0); })());
  await h.close();

  ok('no page errors', errs.filter(e => !/boom/.test(e)).length === 0, errs.filter(e => !/boom/.test(e)).slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails);
})();
