/* ============================== SEQUENCER ============================== */
let playing = false, step = 0, nextT = 0, timer = null, curStep = -1, lastPlayed = null;
const visQ = [];
// sequencer clock: ticks every 25 ms from a worker, so a busy screen or a background tab can't delay the
// scheduling (falls back to a timer where workers aren't allowed)
let tickWorker = null;
// best: an AudioWorklet ticks from the audio thread itself (keeps time when the page is busy or in the background);
// it loads with the audio, and takes over even mid-play. Until then (or where it's blocked): the worker, then a timer.
let tickNode = null, tickNodeLoading = false;
function loadTickWorklet() {
  if (tickNode || tickNodeLoading || !AC || !AC.audioWorklet || typeof AudioWorkletNode === 'undefined') return;
  tickNodeLoading = true;
  const code = "class T extends AudioWorkletProcessor{constructor(){super();this.on=false;this.n=0;this.port.onmessage=e=>{this.on=!!e.data;this.n=0}}process(){if(this.on&&++this.n>=8){this.n=0;this.port.postMessage(0)}return true}}registerProcessor('lpgrid-tick',T)";
  AC.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))).then(() => {
    const node = new AudioWorkletNode(AC, 'lpgrid-tick'), mute = AC.createGain(); mute.gain.value = 0;
    node.connect(mute).connect(AC.destination); // (it has to be connected to run; it makes no sound)
    node.port.onmessage = () => { if (playing && timer === 'worklet') schedule(); }; // every 8 \u00d7 128 samples (~21 ms)
    tickNode = node;
    if (playing && timer !== 'worklet') { tickStop(timer); node.port.postMessage(1); timer = 'worklet'; }
  }).catch(() => { /* blocked here: the worker / timer keep the time */ }).finally(() => { tickNodeLoading = false; });
}
const clockKind = () => timer === 'worklet' || (!playing && tickNode) ? 'audio thread' : timer === 'worker' || (!playing && tickWorker) ? 'worker' : playing ? 'timer' : 'starts with PLAY';
function tickStart() {
  if (tickNode) { tickNode.port.postMessage(1); return 'worklet'; }
  loadTickWorklet();
  try {
    if (!tickWorker) tickWorker = new Worker(URL.createObjectURL(new Blob(['let t=null;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),25)}'], { type: 'text/javascript' })));
    let ticked = false;
    const fallback = () => { if (tickWorker) { tickWorker.terminate(); tickWorker = null; } if (playing && timer === 'worker') timer = setInterval(schedule, 25); };
    tickWorker.onmessage = () => { ticked = true; if (playing) schedule(); };
    tickWorker.onerror = fallback; // (a page that blocks workers: back to the timer)
    setTimeout(() => { if (!ticked) fallback(); }, 300);
    tickWorker.postMessage(1); return 'worker';
  } catch (e) { tickWorker = null; return setInterval(schedule, 25); }
}
function tickStop(t) { if (t === 'worklet') { if (tickNode) tickNode.port.postMessage(0); } else if (t === 'worker') { if (tickWorker) tickWorker.postMessage(0); } else clearInterval(t); }
function startPlay() {
  audio();
  S.tracks.forEach(t => { if (t.loop >= 0) ensureLoopBuf(t.loop); }); // fetch loop audio as playback starts
  playing = true; step = 0; nextT = AC.currentTime + .06; nudge = 0; nudgeSteps = 0; visQ.length = 0; lastPlayed = null;
  if (prefs.clockOut) sendAll([0xfa], nextT);
  timer = tickStart();
  schedule();
  UI.transport(true);
}
function stopPlay() {
  if (prefs.clockOut && playing) sendAll([0xfc]);
  playing = false; tickStop(timer); curStep = -1; visQ.length = 0;
  S.tracks.forEach(stopLoop);
  S.tracks.forEach(t => { if (t.queued !== null && t.queued !== 'stop') { t.active = t.queued; t.stopped = false; } t.queued = null; });
  S.tracks.forEach(t => { // STOP also lets go of latched notes (arp, repeat, sustained); keys still held keep playing
    const a = t._ap;
    if (!a) return;
    a.nextT = 0;
    if (t.latch) { a.held = []; a.down = 0; a.sus.forEach(v => v.stop(AC.currentTime)); a.sus = []; }
  });
  arpTimer();
  UI.transport(false);
}
function schedule() {
  while (nextT < AC.currentTime + .12) {
    playStep(step, nextT);
    arpStep(step, nextT);
    visQ.push({ s: step, t: nextT });
    nextT += stepDur() + takeNudge();
    step++;
  }
}
const swingPct = () => Math.round(50 + 25 * S.swing / 7);
function playStep(st, t) {
  const s16 = st % STEPS;
  const ts = t + (st % 2 ? (S.swing / 7) * .5 * stepDur() : 0); // swing delays every second 16th
  if (s16 === 0 && S.recStop) {
    S.recStop = false;
    setTimeout(() => { if (S.rec) setRec(false); }, Math.max(0, (t - AC.currentTime) * 1000));
  }
  if (s16 === 0) S.tracks.forEach(tr => {
    if (tr.queued === null) return;
    if (tr.queued === 'stop') tr.stopped = true; else { tr.active = tr.queued; tr.stopped = false; }
    tr.queued = null;
  });
  S.tracks.forEach((tr, i) => {
    if (trackOff(i)) { stopLoop(tr); return; }
    const cl = tr.clips[tr.active];
    if (cl && !tr.stopped) (cl.auto || []).forEach(a => { if (a.k === 'lp' && a.s === st % clipLen(cl)) applyAuto(i, a); });
    playLoopStep(tr, i, st, t);
    if (tr.stopped || !cl) return;
    const ps = st % clipLen(cl); // position inside this clip (clips can be longer or shorter than a bar)
    // sound changes apply right away so this step's notes already use the new sound
    (cl.auto || []).forEach(a => { if (a.s === ps && SOUND_AUTO.has(a.k)) applyAuto(i, a); });
    if (!tr.clipMute) cl.notes.forEach(n => { // CLIPS muted on the MIDI page: clip notes are silent
      if (n.s !== ps) return;
      if (n.skip === st) { delete n.skip; return; }
      seqVoice = true; try { voice(i, n.n, ts, n.v || 1).stop(ts + n.len * stepDur() - .005); } finally { seqVoice = false; }
    });
    (cl.auto || []).forEach(a => { if (a.s === ps && !SOUND_AUTO.has(a.k)) scheduleAuto(i, a, ts + (a.f || 0) * stepDur()); }); // at its exact moment
  });
  if (s16 % 4 === 0 && S.click) playClick(t, s16 === 0);
  if (prefs.clockOut) for (let k = 0; k < 6; k++) sendAll([0xf8], t + k * stepDur() / 6); // 24 ticks per beat
}

/* ---------- metronome ---------- */
const CLICKS = ['BEEP', 'BLIP', 'WOOD', 'TICK', 'COW\nBELL', 'RIM', 'CLAVE', 'SHAKER'];
function playClick(t, accent) {
  const c = AC, out = c.createGain();
  out.gain.value = (S.clickVel + 1) / 8 * .45 * (accent ? 1 : .6) * .8;
  out.connect(clickOut);
  const env = (g, dec) => { g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(.001, t + dec); };
  const tone = (type, f, dec, lvl = 1) => {
    const o = c.createOscillator(), g = c.createGain(), l = c.createGain();
    o.type = type; o.frequency.value = f; l.gain.value = lvl; env(g, dec);
    o.connect(g).connect(l).connect(out); o.start(t); o.stop(t + dec + .02);
  };
  const noise = (type, f, dec, q = 1) => {
    const n = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    n.buffer = NOISE; fl.type = type; fl.frequency.value = f; fl.Q.value = q; env(g, dec);
    n.connect(fl).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + dec + .02);
  };
  const hi = accent ? 1.5 : 1;
  switch (S.clickSnd) {
    case 0: tone('sine', 1175 * hi, .04); break;
    case 1: tone('square', 800 * hi, .025, .5); break;
    case 2: tone('triangle', 700 * hi, .05); break;
    case 3: noise('highpass', 7000, .015); break;
    case 4: tone('square', 540 * hi, .08, .35); tone('square', 800 * hi, .08, .35); break;
    case 5: tone('triangle', 1700 * hi, .02); noise('bandpass', 3000, .02, 2); break;
    case 6: tone('sine', 2500 * hi, .03); break;
    case 7: noise('bandpass', 5000 * hi, .05, 3); break;
  }
}
function frame() {
  if (AC && playing) {
    let changed = false;
    while (visQ.length && visQ[0].t <= AC.currentTime) {
      const e = visQ.shift();
      lastPlayed = e; curStep = e.s; changed = true;
      if (e.s % 4 === 0) beat();
    }
    if (changed) UI.stepShown();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const CLIP_SLOTS = 4; // CLIPS page: rows 1–4 clip slots, 5 STOP, 6 scenes, 7–8 a keyboard
const MAX_SLOTS = 16; // clip slots per track; the ↑ / ↓ pads beside STOP ALL scroll the 4 rows (and the scenes) through them
let clipOff = 0;      // first slot on show
/* ---------- FX automation in clips ----------
   While recording, effect on/off and effect slider changes on the recording track are stored in its clip
   as { s: step, k: 'on' | 'p', fx, i: slider, v: value } and replayed at that step on every loop. */
function recordAuto(ti, ev) {
  if (!(S.rec && playing && lastPlayed) || ti !== recTrack()) return;
  const tr = S.tracks[ti];
  ensureClip(tr);
  // the exact moment, not just the 16th: a swipe across a fader is kept as a movement (f = position inside the step)
  const pos = lastPlayed.s + (AC.currentTime - recLat() - lastPlayed.t) / stepDur(); // (where you heard it)
  const cl = tr.clips[tr.active];
  growFit(cl, Math.floor(pos));
  const s = wrap(Math.floor(pos), clipLen(cl)), f = Math.round((pos - Math.floor(pos)) * 100) / 100;
  const same = a => a.k === ev.k && a.fx === ev.fx && a.i === ev.i && a.pc === ev.pc;
  cl.auto = (cl.auto || []).filter(a => !(a.s === s && same(a) && Math.abs((a.f || 0) - f) < .06));
  cl.auto.push(f ? { s, f, ...ev, q: Math.floor(pos) } : { s, ...ev, q: Math.floor(pos) });
}
// Sound automation kinds: 'pre' = preset picked, 'sp' = sound slider, 'kit' = drum kit loaded.
// pc ≥ 0 means one note's own sound (sound-per-note mode), -1 the whole track's sound.
// 'lp' = a loop edit slider (SPEED / START / LENGTH / PITCH): applied before the loop restarts on that step
const SOUND_AUTO = new Set(['pre', 'sp', 'kit', 'lp']);
function applyAuto(ti, a) {
  const tr = S.tracks[ti];
  if (a.k === 'lp') {
    lpOf(tr)[a.i] = a.lv === 3 ? a.v : lpV2to3(a.i, a.v); // automation recorded with the 7-choice sliders is converted
    const L = loopSlots[tr.loop];
    if (a.i === 'pitch' && L && L.buf && lpVal(tr, 'pitch')) shiftedBuf(L, lpVal(tr, 'pitch'));
    UI.autoChanged(ti, 'loop');
    return;
  }
  if (SOUND_AUTO.has(a.k)) {
    if (a.k === 'kit') { tr.kit = buildKit(KITS[a.v]); tr.kitName = KITS[a.v].n; tr.split = true; }
    else if (a.k === 'pre') {
      const snd = { preset: a.v, L: presetL(a.v, a.pc >= 0 ? (tr.kit[a.pc] || tr).L : tr.L) };
      if (a.pc >= 0) tr.kit[a.pc] = snd; else { tr.preset = snd.preset; tr.L = snd.L; }
    } else {
      const snd = a.pc >= 0 ? (tr.kit[a.pc] ||= { preset: tr.preset, L: [...tr.L] }) : tr;
      snd.L[a.i] = a.v;
    }
    UI.autoChanged(ti, 'sound');
    return;
  }
  if (a.k === 'on') {
    if (tr.fxOn[a.fx] === a.v) return;
    tr.fxOn[a.fx] = a.v;
    buildFx(ti);
  } else if (a.k === 'vol') {
    tr.vol = a.v;
    applyMix();
    UI.autoChanged(ti, 'vol');
    return;
  } else {
    tr.fxP[a.fx][a.i] = a.v;
    const item = bus[ti].chain.find(x => x.type === a.fx);
    if (item) item.fx.set(tr.fxP[a.fx]);
  }
  UI.autoChanged(ti, 'fx');
}
function scheduleAuto(ti, a, t) {
  setTimeout(() => applyAuto(ti, a), Math.max(0, (t - AC.currentTime) * 1000));
}
// the clip that recording / editing goes into: the track's current clip, or a new one in the first empty slot.
// While recording, a stopped clip doesn't count (as in Ableton: REC with nothing playing = a new clip)
function ensureClip(tr) {
  if (tr.active >= 0 && tr.clips[tr.active] && !(S.rec && tr.stopped)) return;
  const free = k => k < MAX_SLOTS && !tr.clips[k];
  let slot = [0, 1, 2, 3].map(k => k + clipOff).find(free); // a slot on show first, then any empty one
  if (slot === undefined) slot = [...Array(MAX_SLOTS).keys()].find(free) ?? clipOff;
  tr.clips[slot] = { notes: [] };
  tr.active = slot; tr.stopped = false; tr.queued = null;
  if (S.rec) growClip(tr.clips[slot]);
}
/* A new clip recorded from empty starts at 16 steps and grows a bar at a time while you record (up to MAX_CLIP); when REC ends, its length
   snaps to the nearest whole multiple of 16 steps (16 / 32 / 48) and anything past that end is dropped. */
const playQ = () => lastPlayed ? lastPlayed.s + (AC.currentTime - lastPlayed.t) / stepDur() : 0; // position in 16ths since PLAY
function growClip(cl) {
  if (!cl || cl.grow || cl.len || cl.notes.length || (cl.auto && cl.auto.length)) return; // only a new, empty clip
  cl.len = STEPS; cl.grow = { q0: playing && lastPlayed ? Math.round(playQ()) : 0 };
}
// while recording: the clip only gets longer when something is recorded past its end (empty bars don't extend it)
function growFit(cl, q) {
  if (!cl || !cl.grow) return;
  const need = Math.min(MAX_CLIP, (Math.floor((q - cl.grow.q0) / STEPS) + 1) * STEPS);
  if (need <= clipLen(cl)) return;
  cl.len = need;
  cl.notes.concat(cl.auto || []).forEach(x => { if (x.q !== undefined) x.s = wrap(x.q, need); });
}
function growEnd() {
  const endQ = playQ(); let msg = null;
  S.tracks.forEach(tr => tr.clips.forEach(cl => {
    if (!cl || !cl.grow) return;
    const q0 = cl.grow.q0, took = endQ - q0, all = cl.notes.concat(cl.auto || []).filter(x => x.q !== undefined);
    const Lend = Math.max(STEPS, Math.min(MAX_CLIP, Math.round(took / STEPS) * STEPS)); // where you ended the take
    let L = MAX_CLIP;
    if (!all.some(x => x.q - q0 >= MAX_CLIP)) { // (a take that wrapped round MAX_CLIP keeps all of it)
      const keep = x => x.q === undefined || (x.q >= q0 - 1 && x.q - q0 < Lend);
      cl.notes = cl.notes.filter(keep); if (cl.auto) cl.auto = cl.auto.filter(keep);
      // bars with nothing recorded at the start or the end are left out
      const bars = cl.notes.concat(cl.auto || []).filter(x => x.q !== undefined).map(x => Math.max(0, Math.floor((x.q - q0) / STEPS)));
      const f = bars.length ? Math.min(...bars) : 0, l = bars.length ? Math.max(...bars) : 0;
      L = (l - f + 1) * STEPS;
      cl.notes.concat(cl.auto || []).forEach(x => { if (x.q !== undefined) x.q -= f * STEPS; });
    }
    cl.notes.concat(cl.auto || []).forEach(x => { if (x.q !== undefined) x.s = wrap(x.q, L); });
    cl.len = L; delete cl.grow;
    msg = `Recording off \u00b7 clip length ${L} steps (${L / STEPS} bar${L > STEPS ? 's' : ''})`;
  }));
  S.tracks.forEach(tr => tr.clips.forEach(cl => { if (!cl) return; cl.notes.forEach(x => delete x.q); (cl.auto || []).forEach(x => delete x.q); }));
  return msg;
}
// Live recording: quantize to the nearest 16th
// LATENCY: you play to what you hear, which comes out outputLatency after the audio clock schedules it;
// recorded notes are placed where you heard the beat (+ Settings > Audio > Record offset). MIDI notes use
// their own timestamps (recAt), so a busy screen doesn't push them late.
let recAt = null; // audio-clock time of the MIDI message being handled (null = now)
const recLat = () => ((AC && (AC.outputLatency || AC.baseLatency)) || 0) + (prefs.recOffset || 0) / 1000;
function recordOn(ti, n) {
  if (S.tracks[ti].arp) { // ARP on: the arpeggiated notes are recorded instead (REC WAITS still starts on the first note)
    if (S.rec && S.recArm && !playing) { S.recArm = false; startPlay(); }
    return null;
  }
  if (S.rec && S.recArm && !playing) { // armed: this note starts the project, recorded on step 1
    S.recArm = false;
    startPlay();
    const tr = S.tracks[ti];
    ensureClip(tr);
    const cl = tr.clips[tr.active];
    cl.notes = cl.notes.filter(x => !(x.s === 0 && x.n === n));
    const note = { s: 0, n, len: 1, q: 0 }; // step 1 was already scheduled when playback started: no double note
    cl.notes.push(note);
    UI.message('Recording');
    return { note, t0: AC.currentTime };
  }
  if (!(S.rec && playing && lastPlayed)) return null;
  const tr = S.tracks[ti];
  ensureClip(tr); // no UNDO step per note: the whole recording is one UNDO step (taken when REC goes on)
  const now = (recAt ?? AC.currentTime) - recLat(); // when what you heard was played
  const q = Math.round(lastPlayed.s + (now - lastPlayed.t) / stepDur());
  const cl = tr.clips[tr.active];
  growFit(cl, q);
  const s16 = wrap(q, clipLen(cl));
  cl.notes = cl.notes.filter(x => !(x.s === s16 && x.n === n));
  const note = { s: s16, n, len: 1, q };
  if (pressVel < 1 && !tr.fullVel) note.v = +pressVel.toFixed(2); // played softer than full
  if (q >= step) note.skip = q; // not scheduled yet: don't double the live note
  cl.notes.push(note);
  return { note, t0: AC.currentTime };
}
function recordOff(r) {
  if (!r) return;
  r.note.len = Math.min(MAX_CLIP, Math.max(1, Math.round((AC.currentTime - r.t0) / stepDur())));
}

