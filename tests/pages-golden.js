// Golden-master check for the pages: draws every pad of every page and presses / releases every pad,
// for a synth, a drum-kit and a loop track, on PRO and LP MINI, and prints one fingerprint of everything
// that happened (pad labels + tones, project state, messages). A refactor that changes nothing keeps it.
//   node tests/pages-golden.js [page.html]      (default lpgrid.html; serves the repo root)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), FILE = process.argv[2] || 'lpgrid.html';
const server = http.createServer((q, s) => { const f = path.join(ROOT, q.url.split('?')[0]); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
(async () => {
  await new Promise(r => server.listen(0, r));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 1000 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${server.address().port}/${FILE}`); await p.waitForTimeout(1000);
  const out = await p.evaluate(() => {
    const log = []; window.say = m => log.push('say:' + m);
    const realStart = startPlay; window.startPlay = () => log.push('startPlay'); // (no clock: keep it deterministic)
    const base = JSON.parse(DEMOS[2].data); // HOUSE: clips on every track
    const PAGES_TO_TRY = [[0, false], [0, true], [1, false], [1, true], [2, false], [2, true], [3, false], [3, true], [4, false]];
    const snap = () => JSON.stringify([activeMode, page2, curTrack, xyPad, settings, appSettings, projPage, midiPage, S.bpm, S.oct, S.transpose,
      S.tracks.map(t => [t.preset, t.L, t.fxOn, t.fxP, t.fxFocus, t.clips, t.active, t.stopped, t.queued, t.sel, t.split, t.kitSel, t.mute, t.solo, t.vol, t.loop, t.lp, t.arp, t.latch, t.rpt, t.chop, t.slices, t.gate, t.sliceOnly, t.fullVel, t.seqOne, t.last])]);
    const descAll = () => { const o = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const d = padDesc(r, c); o.push((d.label || '') + '|' + d.tone + (d.faded ? 'f' : '') + (d.hl ? 'h' : '') + (d.multi ? 'm' : '')); } return o.join(','); };
    const res = [];
    for (const lay of ['pro', 'mini']) {
      setLayout(lay, 'golden');
      for (const ti of [1, 0, 7]) for (const [m, p2] of PAGES_TO_TRY) {
        applyProject(JSON.parse(JSON.stringify(base))); hist.length = 0;
        closeOverlays(true); activeMode = m; page2 = p2; curTrack = ti; S.tracks.forEach(t => { t.sel = -1; }); S.oct = 2; S.transpose = 0;
        mods.clear = false; mods.dup = false; clipboard = null; S.rec = false; selBlink = false;
        res.push(`${lay}/${ti}/${m}/${p2} D:` + descAll());
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          const before = activeMode + '/' + page2;
          padDown(r, c); const h = held.get(r * 8 + c); padUp(r, c); if (h && h.hold) clearTimeout(h.hold);
          selBlink = false; res.push(`${r},${c}:` + snap() + log.splice(0).join(';'));
          if (activeMode + '/' + page2 !== before || onOverlay() || xyPad) { closeOverlays(true); activeMode = m; page2 = p2; curTrack = ti; } // stay on the page under test
        }
        res.push('after D:' + descAll());
      }
    }
    window.startPlay = realStart;
    return res.join('\n');
  });
  const hash = crypto.createHash('sha256').update(out).digest('hex').slice(0, 16);
  if (process.env.GOLDEN_DUMP) fs.writeFileSync(process.env.GOLDEN_DUMP, out);
  console.log(`pages fingerprint ${hash}  (${out.length} chars${errs.length ? ', errors: ' + errs.slice(0, 2).join(' | ') : ''})`);
  await b.close(); server.close(); process.exit(errs.length ? 1 : 0);
})();
