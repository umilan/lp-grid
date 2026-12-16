# LP grid inside keytones: builds the page around LP grid from umilan/keytones' index.html.
#   python3 build-host.py <keytones index.html> <out full page> [<out fragment for the claude.ai artifact>]
# Keytones stays as it is (bars, Pi-auto, settings, detection); its LP view shows LP grid (lpgrid.html)
# instead of its drawn Launchpad. LP grid drives the Launchpad (keytones' MIDI is switched off here).
import sys, re, os
src, out = sys.argv[1], sys.argv[2]
frag_out = sys.argv[3] if len(sys.argv) > 3 else None
s = open(src, encoding='utf-8').read()

def rep(a, b):
    global s
    assert s.count(a) == 1, a
    s = s.replace(a, b)

rep('<title>Keytones</title>', '<title>LP grid</title>')
rep('<head>', """<head>
<script>
/* LP grid host: keytones with LP grid in its LP view. LP grid owns MIDI (the Launchpad), so keytones leaves it alone. */
window.KT_HOST = true;
try { Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined, configurable: true }); } catch (e) {}
try { if (!localStorage.getItem('keytones-view-v1')) localStorage.setItem('keytones-view-v1', 'launchpad'); } catch (e) {} // LP grid first
</script>
<style>
  #lp-view #lp-grid { display: none !important; }        /* keytones' drawn Launchpad: LP grid takes its place */
  #lp-view .lpg-frame { width: 100%; height: 100%; border: 0; display: block; background: transparent; }
  #settings-panel { transition: none !important; } /* opens / closes at once: an animated width resized LP grid on every frame (and the Settings tabs switch instantly) */
  #lp-view[hidden] { display: flex !important; visibility: hidden; pointer-events: none; } /* (kept laid out, so LP grid keeps running) */
</style>""")
bridge = "<script>\n" + open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kt-filter.js'), encoding='utf-8').read() + "</script>\n" + """<script>
/* LP grid host bridge */
(() => {
  const view = document.getElementById('lp-view');
  const fr = document.createElement('iframe');
  fr.className = 'lpg-frame'; fr.src = 'lpgrid.html'; fr.title = 'LP grid'; fr.allow = 'midi; microphone; autoplay; clipboard-write';
  view.append(fr);
  const toLp = m => { try { fr.contentWindow.postMessage(m, '*'); } catch (_) {} };
  // Cmd+S / Ctrl+S here (keytones focused): LP grid saves its project instead of the browser saving the page
  // Cmd+, / Ctrl+, here: LP grid's settings side panel open / closed
  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    if (e.code === 'KeyS') { e.preventDefault(); if (!e.repeat) toLp({ kt: 'save' }); }
    else if (e.code === 'Comma') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) toLp({ kt: 'settings' }); }
  }, true);
  // keytones' own errors go to LP grid's error log (Settings > Diagnostics); kept until LP grid is ready
  const errQ = [];
  const sendErr = (msg, stack) => { const m = { kt: 'err', msg: String(msg).slice(0, 300), stack: String(stack || '').slice(0, 400) }; if (lpReady) toLp(m); else errQ.push(m); };
  let lpReady = false;
  window.addEventListener('error', e => sendErr(e.message, e.error && e.error.stack));
  window.addEventListener('unhandledrejection', e => sendErr('unhandled promise: ' + (e.reason && e.reason.message || e.reason), e.reason && e.reason.stack));
  const panel = document.getElementById('settings-panel'), sbtn = document.getElementById('settings-btn');
  const openKt = on => { if (panel && sbtn && on !== panel.classList.contains('open')) sbtn.click(); };
  // LP grid's Settings live in this sidebar too (class lpg = showing them instead of keytones' settings)
  window.lpgAcceptSettings = (dlg, css) => {
    const st = document.createElement('style');
    st.textContent = css + `
      #settings-panel #ioDlg { position: static !important; inset: auto !important; width: 100% !important; height: auto !important; max-height: none !important;
        flex: 1 1 auto; min-height: 0; margin: 0 !important; border: 0 !important; overflow-y: auto; z-index: auto; box-shadow: none; }
      #settings-panel:not(.lpg) #ioDlg { display: none !important; }
      #ioDlg [hidden] { display: none !important; }
      #settings-panel.lpg > .sp-header, #settings-panel.lpg > .sp-body { display: none !important; }`;
    document.head.append(st); panel.append(dlg); mergeAudioMidi(dlg); return document;
  };
  // one Audio and one MIDI section: keytones' audio controls join LP grid's Audio section; keytones' audio in / out
  // follow LP grid's Input / Output; keytones' own AUDIO and MIDI sections go (its MIDI is off here: LP grid owns MIDI)
  function mergeAudioMidi(dlg) {
    const st = document.createElement('style'); st.textContent = '.kt-merged-away { display: none !important; } #ioDlg .kt-merged { margin: 6px 0; }'; document.head.append(st);
    const body = panel.querySelector('.sp-body'), rowOf = id => { const e = document.getElementById(id); return e && e.closest('.sp-row'); };
    const sec = dlg.querySelector('#ioAudioOut') && dlg.querySelector('#ioAudioOut').closest('section');
    if (sec) {
      const h = document.createElement('h4'); h.textContent = 'Keytones \u00b7 detection & keys'; sec.append(h);
      ['mic-onoff-select', 'call-mode-select', 'wave-select', 'sound-oct-select'].forEach(id => { const r = rowOf(id); if (r) { r.classList.add('kt-merged'); sec.append(r); } });
    }
    [...body.querySelectorAll(':scope > .sp-section-label')].filter(l => /^(AUDIO|MIDI)$/.test(l.textContent.trim())).forEach(l => {
      l.classList.add('kt-merged-away');
      for (let e = l.nextElementSibling; e && !e.classList.contains('sp-section-label'); e = e.nextElementSibling) e.classList.add('kt-merged-away');
      const prev = l.previousElementSibling; if (prev && prev.classList.contains('sp-divider')) prev.classList.add('kt-merged-away');
    });
    const follow = (lpSel, ktId) => {
      const l = dlg.querySelector(lpSel), k = document.getElementById(ktId); if (!l || !k) return;
      const apply = () => { const v = l.value; if (v === '__out') return; // ('What I hear' is keytones' Listen to: App sound)
        const name = (l.selectedOptions[0] && l.selectedOptions[0].textContent || '').trim();
        const o = v === '' ? k.options[0] : [...k.options].find(x => x.value === v) || [...k.options].find(x => x.textContent.trim() === name); // (the two pages see different device ids: match by name)
        if (o && k.value !== o.value) { k.value = o.value; k.dispatchEvent(new Event('change', { bubbles: true })); } };
      l.addEventListener('change', apply);
    };
    follow('#ioAudioIn', 'audio-in-select'); follow('#ioAudioOut', 'audio-out-select');
  }
  const showLp = on => { panel.classList.toggle('lpg', on); if (on) openKt(true); };
  new MutationObserver(() => { // keytones closed its sidebar (⚙, swipe, ✕) while LP grid's settings showed: close those too
    if (!panel.classList.contains('open') && panel.classList.contains('lpg')) { panel.classList.remove('lpg'); toLp({ kt: 'closeLpSettings' }); }
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });
  let lastNotes = '', algoSeen = null;
  window.addEventListener('message', e => {
    if (e.source !== fr.contentWindow) return;
    const d = e.data || {};
    if (d.lp === 'ready') { // one version in the UI: the app's (LP grid's); keytones' own is in the tooltip
      const v = document.getElementById('app-version');
      if (v && d.ver) { if (!v.dataset.kt) v.dataset.kt = v.textContent; v.textContent = d.ver; v.title = `LP grid ${d.ver} \u00b7 keytones ${v.dataset.kt}`; }
      lastNotes = ''; lpReady = true; errQ.splice(0).forEach(toLp); toLp({ kt: 'algoNow', id: pitchAlgo }); }
    else if (d.lp === 'algo') {             // picked in LP grid's grid settings
      setPitchAlgo(d.id); algoSeen = d.id;
      if (d.id !== 'off' && mode !== 'outside') setMode('outside');
      try { getCtx().resume(); } catch (_) {}
    }
    else if (d.lp === 'ktSettings') { showLp(false); openKt(true); } // LP grid's Settings > KEYTONES tab: same sidebar, keytones' settings
    else if (d.lp === 'panel') { if (d.on) showLp(true); else if (panel.classList.contains('lpg')) { panel.classList.remove('lpg'); openKt(false); } }
    else if (d.lp === 'filter') { const f = document.querySelector('.lpgrid-find'); if (f) f.value = d.q || ''; ktFilter(d.q); } // LP grid's filter box
  });
  // Sound: keytones' own synth is replaced by LP grid's tracks (Settings > Audio > Sound = which track plays)
  const TRACK_KEY = 'lpgrid-kt-track';
  let ktTrack = 'cur'; try { ktTrack = localStorage.getItem(TRACK_KEY) || 'cur'; } catch (_) {}
  const held = new Set();
  noteOn = function (idx, octave = 4) {            // (replaces the synth)
    const n = (octave + 1) * 12 + idx, k = n + '';
    if (held.has(k)) return; held.add(k);
    toLp({ kt: 'play', on: true, n, track: ktTrack === 'cur' ? 0 : +ktTrack });
  };
  noteOff = function (idx, octave = 4) {
    const n = (octave + 1) * 12 + idx, k = n + '';
    if (!held.delete(k)) return;
    toLp({ kt: 'play', on: false, n, track: ktTrack === 'cur' ? 0 : +ktTrack });
  };
  const wave = document.getElementById('wave-select');
  let names = [], cur = 0;
  if (wave) {
    const fresh = wave.cloneNode(false); wave.replaceWith(fresh); // drop the waveform listener
    fresh.id = 'wave-select';
    fresh.addEventListener('change', e => { held.forEach(k => toLp({ kt: 'play', on: false, n: +k, track: ktTrack === 'cur' ? 0 : +ktTrack })); held.clear();
      ktTrack = e.target.value; try { localStorage.setItem(TRACK_KEY, ktTrack); } catch (_) {} });
  }
  const waveSel = () => document.getElementById('wave-select');
  const fill = () => { const w = waveSel(); if (!w) return; w.innerHTML = `<option value="cur">Selected track${names[cur] ? ` (${cur + 1} \u00b7 ${names[cur]})` : ''}</option>` +
    [...Array(8)].map((_, i) => `<option value="${i + 1}">Track ${i + 1}${names[i] ? ' \u00b7 ' + names[i] : ''}</option>`).join(''); w.value = ktTrack; };
  fill();
  window.addEventListener('message', e => { if (e.source === fr.contentWindow && (e.data || {}).lp === 'tracks') { names = e.data.names || []; cur = e.data.cur || 0; fill(); } });
  setWaveType = function () {}; // (no waveforms any more)
  setInterval(() => {
    if (algoSeen !== pitchAlgo) { algoSeen = pitchAlgo; toLp({ kt: 'algoNow', id: pitchAlgo }); }
    let notes = [];
    try { if (mode === 'outside' && pitchAlgo !== 'off') notes = [...paSoundingNow().keys()].sort((a, b) => a - b); } catch (_) {}
    const k = notes.join(',');
    if (k !== lastNotes) { lastNotes = k; toLp({ kt: 'notes', notes }); }
  }, 20); // (detected notes reach LP grid within 20 ms)
  // Settings tabs: LP GRID (LP grid's own Settings, shown in the LP view) / KEYTONES (this panel)
  const body = document.querySelector('#settings-panel .sp-body');
  if (body) {
    const tabs = document.createElement('div'); tabs.className = 'sp-seg lpgrid-tabs'; tabs.style.marginBottom = '8px';
    tabs.innerHTML = '<button type="button" data-t="lp">LP GRID</button><button type="button" class="active" data-t="kt">KEYTONES</button><button type="button" data-t="audio">AUDIO</button><button type="button" data-t="midi">MIDI</button>';
    tabs.querySelectorAll('button').forEach(b => { b.style.flex = '1'; b.style.paddingLeft = b.style.paddingRight = '4px'; });
    tabs.querySelectorAll('[data-t="lp"], [data-t="audio"], [data-t="midi"]').forEach(b => b.addEventListener('click', () => {
      if (currentView !== 'launchpad') setView('launchpad');
      toLp({ kt: 'openLpSettings', tab: b.dataset.t }); // (LP grid's settings take over this sidebar, on that tab)
    }));
    body.insertBefore(tabs, body.firstChild);
    const find = document.createElement('input'); find.type = 'search'; find.className = 'sp-select lpgrid-find'; find.placeholder = 'Filter settings\u2026';
    find.setAttribute('aria-label', 'Filter settings'); find.style.cssText = 'width:100%;margin-bottom:8px;background-image:none;padding-right:10px';
    find.addEventListener('input', () => ktFilter(find.value));
    body.insertBefore(find, tabs.nextSibling);
  }
})();
</script>
</body>"""
rep('</body>', bridge)
open(out, 'w', encoding='utf-8').write(s)
if frag_out:  # the claude.ai artifact page is a fragment (the service adds the document around it)
    f = s
    f = re.sub(r'^\s*<!DOCTYPE html>\s*', '', f, flags=re.I)
    f = re.sub(r'<html[^>]*>', '', f, count=1)
    f = f.replace('<head>', '', 1).replace('</head>', '', 1).replace('<body>', '', 1)
    f = re.sub(r'</body>\s*</html>\s*$', '', f)
    f = re.sub(r'<meta charset="UTF-8">\s*', '', f, count=1)
    open(frag_out, 'w', encoding='utf-8').write(f.lstrip())
print('ok', len(s))
