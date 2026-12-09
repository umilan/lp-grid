/* ============================== AUDIO ============================== */
// The engine (audio, sequencer, recording) never draws: it tells the screen what happened through UI.
// The screen code (08-render.js) fills these in; until then they do nothing.
const UI = {
  played(ti, note, t) {},       // a note of track ti starts sounding at audio time t
  transport(isPlaying) {},      // PLAY / STOP
  stepShown() {},               // the playhead moved to a new step on screen
  autoChanged(ti, kind) {},     // automation changed a track: 'loop' slider, 'sound', 'vol' or 'fx'
  message(text) {},             // a short status message
};
const recTrack = () => curTrack; // the track REC records into: the selected one
let AC = null, master, masterOut, clickOut, NOISE; // masterOut = what you hear (resampling taps it) · the click skips it
const bus = [];
let seqVoice = false; // true while the sequencer starts a note (it goes through the track's MUTE / SOLO gate)
const busIn = ti => seqVoice ? bus[ti].seq : bus[ti].input;
function audio() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    startMidi(); // MIDI comes on with the first tap, so a connected Launchpad works without opening the MIDI page
    if (prefs.audioOut && AC.setSinkId) AC.setSinkId(prefs.audioOut).catch(() => {});
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = AC.createGain(); master.gain.value = .8;
    master.connect(comp).connect(AC.destination);
    masterOut = comp;
    clickOut = AC.createGain(); clickOut.connect(AC.destination); // the metronome isn't resampled
    NOISE = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = NOISE.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    S.tracks.forEach((t, i) => {
      const input = AC.createGain(), output = AC.createGain(), seq = AC.createGain();
      seq.connect(input); // the sequencer's notes come in here: MUTE / SOLO close it, live playing skips it
      output.connect(master);
      const meter = AC.createAnalyser(); meter.fftSize = 512; output.connect(meter); // MIX page 2: the track's level (after its fader)
      bus[i] = { input, output, seq, chain: [], meter };
      buildFx(i);
    });
    applyMix();
    loadTickWorklet(); // the sequencer's clock on the audio thread
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}

// MIDI out: a track with an output sends its notes on channel = track number (1\u20138)
const midiTime = t => performance.now() + Math.max(0, (t - AC.currentTime) * 1000); // audio time \u2192 MIDI timestamp
const outPort = name => { const o = midiOutputs.find(m => m.name === name); return o && o.port; };
function sendNote(ti, note, t, t2) {
  const tr = S.tracks[ti], port = tr.midiOut && outPort(tr.midiOut);
  if (!port) return;
  const anySolo = S.tracks.some(x => x.solo);
  if (anySolo ? !tr.solo : tr.mute) return;
  const n = Math.max(0, Math.min(127, note)), ch = ti & 15;
  try { port.send([0x90 | ch, n, 100], midiTime(t)); if (t2 !== undefined) port.send([0x80 | ch, n, 0], midiTime(t2)); } catch (e) {}
  return (t3) => { try { port.send([0x80 | ch, n, 0], midiTime(t3)); } catch (e) {} };
}
function sendAll(bytes, t) { // clock / start / stop to every output used by a track
  const names = new Set(S.tracks.map(x => x.midiOut).filter(Boolean));
  names.forEach(nm => { const port = outPort(nm); if (port) try { port.send(bytes, t === undefined ? undefined : midiTime(t)); } catch (e) {} });
}
const SILENT = { stop() {} };
let pressVel = 1; // velocity of the press being handled (hardware pads / MIDI keys); screen taps are full
const velGain = v => !(v < 1) ? 1 : .15 + .85 * Math.max(0, v); // (no / bad velocity = full)
/* ---------- ARP + LATCH (per track, MIDI page 2) ----------
   Live notes (pads, keys, MIDI) go through liveVoice. ARP plays the held notes upwards at its rate, in time with
   the sequencer while playing and on its own clock while stopped. LATCH keeps notes after you let go; the next
   fresh chord replaces them. Clip notes are never arpeggiated. */
const ARP_DIVS = [0, 16, 8, 4, 2, 1, .5]; // tr.arp: 0 off, 1 = 1/1 \u2026 6 = 1/32 (length in 16th steps)
const ARP_LABELS = ['OFF', '1/1', '1/2', '1/4', '1/8', '1/16', '1/32'];
const arpOf = tr => tr._ap || (tr._ap = { held: [], down: 0, idx: 0, nextT: 0, sus: [] });
// note REPEAT (kit KEYS page): held pads retrigger at the rate, on the sequencer's grid while playing
const RPT_DIVS = [0, .5, 2 / 3, 1, 4 / 3, 2, 4, 8], RPT_LABELS = ['OFF', '1/32', '1/24', '1/16', '1/12', '1/8', '1/4', '1/2']; // in 16th steps
function rptNextT(tr, t) {
  const d = RPT_DIVS[tr.rpt] * stepDur();
  if (!playing) return t + d;
  const g0 = nextT - step * stepDur(); // where step 0 was
  return g0 + (Math.floor((t - g0) / d + 1e-6) + 1) * d;
}
function rptFire(ti, n, t) {
  const tr = S.tracks[ti], a = arpOf(tr);
  voice(ti, n, t, a.vel || 1).stop(t + RPT_DIVS[tr.rpt] * stepDur() * .85);
  if (S.rec && playing && lastPlayed && ti === recTrack()) { // REC: every repeat is recorded
    ensureClip(tr);
    const cl = tr.clips[tr.active], q = Math.round(lastPlayed.s + (t - lastPlayed.t) / stepDur()); growFit(cl, q);
    const s16 = wrap(q, clipLen(cl));
    cl.notes = cl.notes.filter(x => !(x.s === s16 && x.n === n));
    const note = { s: s16, n, len: 1, q };
    if ((a.vel || 1) < 1) note.v = +a.vel.toFixed(2);
    if (q >= step) note.skip = q;
    cl.notes.push(note);
  }
}
function liveVoice(ti, n, t) {
  const tr = S.tracks[ti], a = arpOf(tr), vel = tr.fullVel ? 1 : pressVel;
  if (!tr.arp && !tr.rpt && !tr.latch) return voice(ti, n, t, vel);
  if (tr.latch && a.down === 0) { a.held = []; a.sus.forEach(v => v.stop(t)); a.sus = []; a.idx = 0; } // a fresh chord replaces the latched one
  a.down++;
  let done = false;
  const up = () => { if (done) return false; done = true; a.down = Math.max(0, a.down - 1); return true; };
  if (!tr.arp && !tr.rpt) { // LATCH only: the note rings on until the next fresh chord
    const v = voice(ti, n, t, vel); a.sus.push(v);
    return { stop() { up(); } };
  }
  a.vel = vel;
  const first = !a.held.length;
  if (!a.held.includes(n)) a.held.push(n);
  if (!tr.arp) { // REPEAT: hit now, then again at the rate while held (or latched)
    voice(ti, n, t, vel).stop(t + RPT_DIVS[tr.rpt] * stepDur() * .85);
    if (first) a.rNext = rptNextT(tr, t);
    arpTimer();
  } else if (first) { a.idx = 0; a.nextT = AC.currentTime + .005; arpTimer(); }
  return { stop() { if (up() && !tr.latch) a.held = a.held.filter(x => x !== n); } };
}
function setArp(tr, v) {
  const a = arpOf(tr);
  if (!v) a.held = [];
  else if (!tr.arp) { a.held = []; a.sus.forEach(x => x.stop(AC ? AC.currentTime : 0)); a.sus = []; }
  tr.arp = v; a.idx = 0;
  if (v) arpTimer();
}
function setRpt(tr, v) {
  const a = arpOf(tr);
  if (!tr.arp && !tr.latch) a.held = [];
  tr.rpt = v; a.rNext = 0;
  if (!v && !tr.arp) a.held = [];
  arpTimer();
}
function setLatch(tr, on) {
  const a = arpOf(tr);
  tr.latch = on;
  if (!on) { // let go of what was latched (keys still held keep playing)
    if (a.down === 0) a.held = [];
    a.sus.forEach(x => x.stop(AC ? AC.currentTime : 0)); a.sus = [];
  }
}
function arpFire(ti, t, div, st) {
  const tr = S.tracks[ti], a = arpOf(tr);
  if (!a.held.length) return;
  const notes = [...a.held].sort((x, y) => x - y), n = notes[a.idx++ % notes.length];
  voice(ti, n, t).stop(t + div * stepDur() * .85);
  if (st !== undefined && S.rec && playing && ti === recTrack()) { // REC: the arpeggio is what gets recorded
    ensureClip(tr);
    const cl = tr.clips[tr.active]; growFit(cl, st);
    const s16 = wrap(st, clipLen(cl));
    cl.notes = cl.notes.filter(x => !(x.s === s16 && x.n === n));
    cl.notes.push({ s: s16, n, len: Math.max(1, Math.round(div)), skip: st, q: st });
  }
}
function arpStep(st, t) { // playing: every 16th as the sequencer schedules it
  S.tracks.forEach((tr, i) => {
    if (!tr.arp || !tr._ap || !tr._ap.held.length || trackOff(i)) return;
    const div = ARP_DIVS[tr.arp];
    if (div < 1) { arpFire(i, t, div, st); arpFire(i, t + stepDur() / 2, div); }
    else if (st % div === 0) arpFire(i, t, div, st);
  });
}
let arpTimerId = null;
function arpTimer() { // stopped: the arp runs on its own clock at the tempo
  if (arpTimerId || !AC) return;
  arpTimerId = setInterval(() => {
    let any = false;
    S.tracks.forEach((tr, i) => {
      const a = tr._ap;
      if (!tr.arp && tr.rpt && a && a.held.length) { // note repeat (its own grid-aligned clock, playing or not)
        any = true;
        if (!(a.rNext > AC.currentTime - .02)) a.rNext = rptNextT(tr, AC.currentTime);
        while (a.rNext < AC.currentTime + .1) { const at = a.rNext; a.held.forEach(n => rptFire(i, n, at)); a.rNext += RPT_DIVS[tr.rpt] * stepDur(); }
        return;
      }
      if (!tr.arp || !a || !a.held.length) return;
      any = true;
      if (playing) return;
      const div = ARP_DIVS[tr.arp];
      if (a.nextT < AC.currentTime) a.nextT = AC.currentTime + .005;
      while (a.nextT < AC.currentTime + .1) { arpFire(i, a.nextT, div); a.nextT += div * stepDur(); }
    });
    if (!any) { clearInterval(arpTimerId); arpTimerId = null; }
  }, 25);
}
function voice(ti, note, t, vel = 1) {
  const v = voiceSynth(ti, note, t, vel), off = sendNote(ti, note, t);
  if (!off) return v;
  return { stop(t2) { v.stop(t2); off(Math.max(t2, t)); } };
}
function voiceSynth(ti, note, t, vel = 1) {
  const lt = S.tracks[ti];
  if (lt.loop >= 0 && loopSlots[lt.loop]) { if (lt.chop) { // a slice loops for as long as its note is held
      const src = startSlice(lt, ti, t, sliceOf(note, sliceCount(lt)));
      if ((lt.sliceMode || 'slice') !== 'gate') return SILENT; // TO END / SLICE ONLY play out whatever you do; only GATE stops on release
      return { stop(t2) { if (src && lt._loopSrc === src) { try { src.stop(Math.max(t2, t)); } catch (e) {} lt._loopSrc = null; } } };
    }
    startLoop(lt, ti, t); return SILENT; } // any note launches the loop from its start
  UI.played(ti, note, t, !seqVoice); // (the screen flashes the track and the note)
  const tr = S.tracks[ti], snd = soundFor(tr, note), P = PRESETS[snd.preset], L = snd.L, c = AC;
  const a = MAP.a(L[0]), d = MAP.d(L[1]), r = MAP.r(L[3]), decI = sndVal(L, 8), gainK = MAP.gain(sndVal(L, 9));
  const cut = MAP.cut(L[4]), q = MAP.res(L[5]), pu = MAP.punch(L[6]), vol = MAP.vol(L[7]) * .55 * velGain(vel);
  // sound per note (ALL off): every octave plays the same sound at the same pitch (C2 and C7 = the same kick)
  const pn = tr.split ? 48 + (((note % 12) + 12) % 12) : note;
  const f = P.fixed ? P.fixed * Math.pow(2, (pn - 48) / 24) : midiHz(pn);
  const glideT = P.fixed || tr.split ? 0 : MAP.glide(sndVal(L, 11)), glideFrom = glideT && tr._lastF && tr._lastF !== f ? tr._lastF : 0;
  if (!P.fixed && !tr.split) tr._lastF = f;
  const filt = c.createBiquadFilter();
  filt.type = P.ft || 'lowpass';
  filt.Q.value = q;
  if (P.fe) {
    filt.frequency.setValueAtTime(Math.min(cut * Math.pow(2, P.fe), 18000), t);
    filt.frequency.setTargetAtTime(cut, t + a, d / 2 + .01);
  } else filt.frequency.setValueAtTime(cut, t);
  const amp = c.createGain();
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(vol, t + a + .002);
  if (decI < 7 && isFinite(vol) && isFinite(t + a)) amp.gain.setValueCurveAtTime(decayCurve(vol), t + a + .003, MAP.dec(decI)); // hyperbolic: fast drop, long tail (plucks)
  // GAIN: soft saturation before the filter (off at the bottom)
  let into = filt;
  if (gainK) { const sh = c.createWaveShaper(); sh.curve = driveCurve(gainK); sh.oversample = '2x'; sh.connect(filt); into = sh; }
  // HIGH PASS after the main filter (off at the bottom)
  const hpF = MAP.hp(sndVal(L, 10));
  if (hpF) { const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = hpF; hp.Q.value = .7; filt.connect(hp).connect(amp); }
  else filt.connect(amp);
  amp.connect(busIn(ti));
  const srcs = [];
  const smp = smpFor(snd.preset);
  if (smp) { // your sample instead of the oscillators: pitched from C3 (drum slots: half-speed steps like their synth)
    const b = c.createBufferSource(); b.buffer = smp.buf;
    b.playbackRate.value = P.fixed ? Math.pow(2, (pn - 48) / 24) : Math.pow(2, (pn - 48) / 12);
    b.connect(into); b.start(t); srcs.push(b);
  } else if (P.w !== 'noise') {
    const g = c.createGain();
    g.gain.value = (1 - (P.nz || 0) * .6) * (P.uni ? .6 : 1);
    g.connect(into);
    (P.uni ? [-P.uni, P.uni] : [0]).forEach(det => {
      const o = c.createOscillator();
      o.type = P.w;
      o.detune.value = det;
      if (glideFrom) { // GLIDE: slide from the track's last note
        o.frequency.setValueAtTime(glideFrom, t);
        o.frequency.exponentialRampToValueAtTime(f, t + glideT);
      } else {
        o.frequency.setValueAtTime(f * Math.pow(2, pu / 12), t);
        o.frequency.exponentialRampToValueAtTime(f, t + (P.pd || .04));
      }
      o.connect(g); o.start(t); srcs.push(o);
    });
  }
  if (!smp && (P.w === 'noise' || P.nz)) {
    const n = c.createBufferSource();
    n.buffer = NOISE; n.loop = true;
    const g = c.createGain();
    g.gain.value = P.w === 'noise' ? 1 : P.nz;
    n.connect(g).connect(into);
    n.start(t, Math.random() * 1.5); srcs.push(n);
  }
  const handle = {
    stop(t2) {
      if (handle.done && t2 >= handle.done) return;
      handle.done = t2;
      t2 = Math.max(t2, t + a + .004);
      if (amp.gain.cancelAndHoldAtTime) amp.gain.cancelAndHoldAtTime(t2); else amp.gain.cancelScheduledValues(t2);
      try { amp.gain.setTargetAtTime(0, t2, r / 4 + .002); }
      catch (e) { // released right as the decay curve starts (some browsers keep the curve): drop it and release from the peak
        amp.gain.cancelScheduledValues(t + a + .0025); amp.gain.setTargetAtTime(0, t2, r / 4 + .002);
      }
      srcs.forEach(x => x.stop(t2 + r * 2 + .05));
    },
  };
  if (L[12] && !tr.split) { // MONO: this note cuts the one before
    if (tr._monoV && tr._monoV !== handle) { const old = tr._monoV; old.cut = true; const at = Math.max(t, AC.currentTime); old.stop(at); }
    tr._monoV = handle;
  }
  return handle;
}
const decayCurves = new Map(), driveCurves = new Map();
function decayCurve(vol) { // 1 / (1 + k\u00b7x), shifted to end at 0
  const k = 24, n = 128, lo = 1 / (1 + k), key = vol.toFixed(4);
  if (!decayCurves.has(key)) decayCurves.set(key, Float32Array.from({ length: n }, (_, i) => vol * (1 / (1 + k * i / (n - 1)) - lo) / (1 - lo)));
  return decayCurves.get(key);
}
function driveCurve(k) { // tanh, same peak level at every amount
  if (!driveCurves.has(k)) driveCurves.set(k, Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(k * (i / 511.5 - 1)) / Math.tanh(k)));
  return driveCurves.get(k);
}
// Sound for a note: its own sound in per-note mode, otherwise the track's sound
function soundFor(tr, note) {
  return (tr.split && tr.kit[((note % 12) + 12) % 12]) || { preset: tr.preset, L: tr.L };
}
function audition(ti, note = 48, len = .25) {
  audio();
  voice(ti, note, AC.currentTime).stop(AC.currentTime + len);
}

/* ---------- effects ---------- */
const stepDur = () => 60 / S.bpm / 4;
function impulse(sec, shape = 2.5) { // shape: how fast the tail thins out (lower = denser, fuller tail)
  const len = Math.floor(AC.sampleRate * sec), buf = AC.createBuffer(2, len, AC.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, shape);
  }
  return buf;
}
// Read a value table at a fractional level (0–7), blending neighbours, so effects can glide smoothly
function ix(arr, l) {
  const i = Math.max(0, Math.min(arr.length - 1, l)), a = Math.floor(i), b = Math.min(arr.length - 1, a + 1);
  return arr[a] + (arr[b] - arr[a]) * (i - a);
}
function curve(fn) { const n = 2048, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / (n - 1) * 2 - 1); return a; }
// Tempo-synced time sliders: the 8 steps are note lengths in 16ths (1 = 1/16, 4 = 1/4 = one beat, 16 = one bar).
// DELAY TIME = echo spacing; the RATE sliders = one LFO cycle.
const SYNC = {
  DELAY: { 1: [.25, .5, 1, 2, 3, 4, 8, 16] }, // 1/64 … 1 BAR
  FILTER: { 2: [.5, 1, 2, 4, 8, 16, 32, 64] }, // every time slider: shortest at the bottom (v2.85; projects saved before are flipped on load)
  CHORUS: { 1: [.5, 1, 2, 4, 8, 16, 32, 64] },
  TREM: { 0: [.5, 2 / 3, 1, 4 / 3, 2, 3, 4, 8] },
};
function flipOldRates(p) {
  p.tracks.forEach(d => {
    (d.fxP || []).forEach((a, fi) => { const k = FX[fi] && FLIPPED[FX[fi].n]; if (a && k !== undefined && a[k] !== undefined) a[k] = 7 - a[k]; });
    (d.clips || []).forEach(cl => cl && (cl.auto || []).forEach(a => { if (a.k === 'p' && FX[a.fx] && FLIPPED[FX[a.fx].n] === a.i) a.v = 7 - a.v; }));
  });
}
const NOTE_LAB = [[64, '4 BAR'], [32, '2 BAR'], [16, '1 BAR'], [12, '1/2.'], [8, '1/2'], [6, '1/4.'], [4, '1/4'], [3, '1/8.'],
  [2, '1/8'], [4 / 3, '1/8T'], [1, '1/16'], [2 / 3, '1/16T'], [.5, '1/32'], [.25, '1/64']];
const noteLab = n => (NOTE_LAB.find(([v]) => Math.abs(v - n) < .01) || [, `${n}/16`])[1];
const syncOf = (fx, i) => (SYNC[FX[fx].n] || {})[i];
// one LFO cycle of n 16ths at the current tempo, in Hz
const syncHz = (steps, L) => 1 / (ix(steps, L) * stepDur());
function makeFx(type) {
  const c = AC, input = c.createGain(), output = c.createGain(), dry = c.createGain(), wet = c.createGain();
  input.connect(dry).connect(output);
  wet.connect(output);
  const lfos = [];
  const mix = l => { const m = l / 7; dry.gain.value = Math.cos(m * Math.PI / 2); wet.gain.value = Math.sin(m * Math.PI / 2); };
  const insert = () => { dry.gain.value = 0; wet.gain.value = 1; };
  const lfo = () => { const o = c.createOscillator(), g = c.createGain(); o.connect(g); o.start(); lfos.push(o); return [o, g]; };
  let set = () => {};
  switch (FX[type].n) {
    case 'OFF': dry.gain.value = 1; wet.gain.value = 0; break;
    case 'DELAY': {
      const dl = c.createDelay(4), fb = c.createGain(), tone = c.createBiquadFilter();
      input.connect(dl); dl.connect(tone); tone.connect(fb); fb.connect(dl); tone.connect(wet);
      set = L => {
        mix(L[0]);
        dl.delayTime.setTargetAtTime(ix(SYNC.DELAY[1], L[1]) * stepDur(), c.currentTime, .02);
        fb.gain.value = ix([0, .15, .3, .45, .55, .65, .75, .85], L[2]);
        tone.frequency.value = 500 * Math.pow(30, L[3] / 7);
      };
      break;
    }
    case 'REVERB': {
      const conv = c.createConvolver(), damp = c.createBiquadFilter(), body = c.createGain();
      input.connect(conv); conv.connect(damp); damp.connect(body); body.connect(wet);
      let size = -1, dens = -1;
      set = L => {
        mix(L[0]);
        // DENSITY: a fuller, longer-sustaining tail and a stronger wet level (2 = as before)
        const sz = Math.round(L[1]), dn = Math.round(L[3] ?? 2);
        if (sz !== size || dn !== dens) { size = sz; dens = dn; conv.buffer = impulse([.4, .7, 1, 1.5, 2.2, 3, 4.5, 6][size], [4, 3.2, 2.5, 2, 1.6, 1.3, 1.1, .9][dens]); }
        body.gain.setTargetAtTime(ix([.8, .9, 1, 1.15, 1.3, 1.5, 1.7, 1.9], L[3] ?? 2), c.currentTime, .03);
        damp.frequency.value = 16000 * Math.pow(1 / 40, L[2] / 7);
      };
      break;
    }
    case 'DRIVE': {
      const ws = c.createWaveShaper(), tone = c.createBiquadFilter(), lvl = c.createGain();
      ws.oversample = '2x';
      input.connect(ws); ws.connect(tone); tone.connect(lvl); lvl.connect(wet);
      set = L => {
        mix(L[0]);
        const k = 1 + L[1] * 10;
        ws.curve = curve(x => (1 + k) * x / (1 + k * Math.abs(x)));
        tone.frequency.value = 800 * Math.pow(20, L[2] / 7);
        lvl.gain.value = (L[3] + 1) / 8 * 1.2;
      };
      break;
    }
    case 'FILTER': {
      const f = c.createBiquadFilter(), [o, g] = lfo();
      input.connect(f); f.connect(wet); g.connect(f.frequency); insert();
      set = L => {
        const cut = MAP.cut(L[0]);
        f.frequency.value = cut; f.Q.value = ix([.5, 1, 2, 4, 6, 9, 13, 18], L[1]);
        o.frequency.value = syncHz(SYNC.FILTER[2], L[2]);
        g.gain.value = cut * .9 * L[3] / 7;
      };
      break;
    }
    case 'CHORUS': {
      const dl = c.createDelay(.1), [o, g] = lfo();
      dl.delayTime.value = .02;
      input.connect(dl); dl.connect(wet); g.connect(dl.delayTime);
      set = L => { mix(L[0]); o.frequency.value = syncHz(SYNC.CHORUS[1], L[1]); g.gain.value = .0008 * (L[2] + 1); };
      break;
    }
    case 'TREM': {
      const amp = c.createGain(), [o, g] = lfo();
      input.connect(amp); amp.connect(wet); g.connect(amp.gain); insert();
      set = L => { o.frequency.value = syncHz(SYNC.TREM[0], L[0]); const dp = L[1] / 7; amp.gain.value = 1 - dp / 2; g.gain.value = dp / 2; };
      break;
    }
    case 'CRUSH': {
      const ws = c.createWaveShaper();
      input.connect(ws); ws.connect(wet);
      set = L => { mix(L[0]); const st = Math.pow(2, ix([1, 2, 3, 4, 5, 6, 8, 10], L[1])) / 2; ws.curve = curve(x => Math.round(x * st) / st); };
      break;
    }
  }
  return { input, output, set, dispose() { lfos.forEach(o => o.stop()); input.disconnect(); output.disconnect(); } };
}
// Chain order for the effects that are on: DRIVE → CRUSH → FILTER → CHORUS → TREM → DELAY → REVERB
const FX_ORDER = [3, 7, 4, 5, 6, 1, 2];
// Mute / solo: a track sounds when it isn't muted and either nothing is soloed or it is soloed
const VOL = [.25, .5, .75, 1, 1.25, 1.5]; // MIX fader levels (6 rows): 100 % is the default, 150 % at the top
const VOL_DEFAULT = 3;
// projects saved before v1.40 used levels .1 .3 .5 .7 .85 1 (top = 100 %): map them to the nearest new level
const VOL_OLD = [.1, .3, .5, .7, .85, 1];
const volFromOld = i => { const g = VOL_OLD[i] ?? 1; let best = 0; VOL.forEach((v, j) => { if (Math.abs(v - g) < Math.abs(VOL[best] - g)) best = j; }); return best; };
const volPct = t => Math.round(VOL[t.vol] * 100);
// FX / SND sliders (8 steps, 0–7): the value as a percentage, shown with the name on the slider's top lit pad like VOL
const sliderPct = v => Math.round((v + 1) * 100 / 8);
const anySoloed = () => S.tracks.some(t => t.solo);
function applyMix() {
  if (!AC) return;
  const anySolo = S.tracks.some(t => t.solo);
  S.tracks.forEach((t, i) => {
    const on = anySolo ? t.solo : !t.mute; // when anything is soloed, soloed tracks play even if muted
    // MUTE / SOLO silence what the sequencer plays; what you play live (pads, MIDI keys) still sounds
    bus[i].seq.gain.setTargetAtTime(on ? 1 : 0, AC.currentTime, .01);
    bus[i].output.gain.setTargetAtTime(VOL[t.vol], AC.currentTime, .01);
  });
}
function buildFx(i) {
  const b = bus[i], t = S.tracks[i];
  b.input.disconnect();
  b.chain.forEach(x => x.fx.dispose());
  b.chain = [];
  let node = b.input;
  FX_ORDER.forEach(type => {
    if (!t.fxOn[type]) return;
    const fx = makeFx(type);
    node.connect(fx.input);
    fx.set(t.fxP[type]);
    node = fx.output;
    b.chain.push({ type, fx });
  });
  node.connect(b.output);
}
function refreshTimedFx() {
  if (AC) bus.forEach((b, i) => b.chain.forEach(x => { if (SYNC[FX[x.type].n]) x.fx.set(S.tracks[i].fxP[x.type]); })); // tempo-synced effects follow the BPM
}

