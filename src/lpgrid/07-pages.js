/* ---------- CONTROLLER LAYOUTS: what the pages need to know about the grid they draw on ----------
   topRow: the first pad row on show (LP MINI hides row 0) \u00b7 rows: pad rows on show \u00b7 arrows: has \u2191\u2193\u2190\u2192 buttons
   (without them, octave keys sit beside the keyboards and PROJECTS pages through its slots).
   Where each physical button sits (placeOf, hwId) is in 08-render.js. A new controller (e.g. Launchpad X) = a new
   entry here + its placement there; the pages adapt through geo(). */
const LAYOUTS = {
  pro:  { name: 'LP PRO',  topRow: 0, rows: 8, arrows: true },
  mini: { name: 'LP MINI', topRow: 1, rows: 7, arrows: false },
};
const LY = () => LAYOUTS[prefs.layout] || LAYOUTS.pro;
const padTop = () => (LY().topRow && !miniView.up ? LY().topRow : 0); // first pad row on show right now (VIEW \u2191 shows row 0)
// a selected / edited pad blinks: something that is on (active colour) pulses up to the pressed colour (75 % \u2194 100 %),
// something off blinks between its colour and the active colour
const ON_TONES = new Set(['sel', 'stepon', 'light', 'playhead', 'hot']);
const blinkTone = state => selBlink ? (ON_TONES.has(state) ? 'hilite' : 'sel') : state;
// MIX SOLO pads, as one gesture (first SOLO down → last SOLO up):
//   tap one = solo it alone (again = solo off) · hold one or tap several while holding = several solos (as before)
//   hold one or more, every pad ≥ 0.5 s = mute every other track (again = unmute them)
let soloGest = null;
function soloGesture(g) {
  const ids = [...g.set], names = ids.map(j => labelOf(trackButtons[j]).replace(/\n/g, ' ')).join(', ');
  if (!g.quick) { // all held: mute the rest
    const others = S.tracks.filter((x, j) => !g.set.has(j)), all = others.length && others.every(x => x.mute);
    others.forEach(x => { x.mute = !all; }); ids.forEach(j => { S.tracks[j].mute = false; }); S.tracks.forEach(x => { x.solo = false; });
    say(all ? 'Other tracks unmuted' : `All tracks muted except ${names}`);
  } else if (ids.length === 1) { // a tap: this track alone, or off if it was the only solo
    const c = ids[0], t = S.tracks[c];
    if (t.solo && !S.tracks.some((x, j) => j !== c && x.solo)) t.solo = false; else S.tracks.forEach((x, j) => { x.solo = j === c; });
    say(t.solo ? `Solo · ${names}` : 'Solo off');
  } else { S.tracks.forEach((x, j) => { x.solo = g.set.has(j); }); say(`Solo · ${names}`); } // held + tapped: those solo
  applyMix(); render();
}
/* ---------- PAGES: the five sections, each with how its pads look (desc) and what a press does (down) ----------
   desc(r, c, tr) returns { label, tone, … } for pad r, c; down(r, c, tr, info, id, d) handles a press (info: the
   held pad, for padUp: v = voice, rec = recording, hold / onTap). tr = the selected track. Pages laid over these
   (settings, projects, MIDI, XY pad) and the LP MINI octave keys are handled before them, in padDesc / padDown. */
const PAGES = [
  { // 0: FX · FX/EDIT
    name: 'FX',
    desc(r, c, tr) {
      if (!page2) {
        // column = track (lines up with T1–T8), rows are the effects
        if (r === 0) { // top row: X, Y and XY PAD shortcuts for the selected track (open page 2)
          if (c < 5) return { tone: 'off' }; // shortcuts sit on the right: X, Y, XY PAD in columns 6–8
          const xy = xyOf(tr);
          if (c === 5) return { label: `X · ${xyName(xy.x)}\n${FX[xy.x.fx].n}`, tone: 'xy' };
          if (c === 6) return { label: `Y · ${xyName(xy.y)}\n${FX[xy.y.fx].n}`, tone: 'xy' };
          return { label: 'XY PAD', tone: 'xy' };
        }
        const t = S.tracks[c], fx = fxAt(r);
        const dot = activeAuto(c).some(a => a.k === 'on' && a.fx === fx) ? ' •' : '';
        return { label: FX[fx].n + dot, tone: t.fxOn[fx] ? 'sel' : (c === curTrack ? 'white' : 'empty') };
      }
      if (c === 6 && r >= 5) { // XY pad buttons: pick X, pick Y, switch the pad on
        const xy = xyOf(tr);
        const picking = a => xyPick && xyPick.axis === a ? 'sel' : 'xy';
        if (r === 5) return { label: `X · ${xyName(xy.x)}\n${FX[xy.x.fx].n}`, tone: picking('x') };
        if (r === 6) return { label: `Y · ${xyName(xy.y)}\n${FX[xy.y.fx].n}`, tone: picking('y') };
        return { label: 'XY PAD', tone: 'xy' };
      }
      if (c === 7) { // right column: pick which effect these sliders edit (same order as page 1)
        if (r === 0) return { tone: 'off' };
        const fx = fxAt(r);
        // active colour = on, idle = off (same as page 1); the edited effect blinks between its state and idle B
        const state = tr.fxOn[fx] ? 'sel' : 'empty';
        // the edited effect flashes between its state (active / no colour) and the selected-page colour (like the FX key)
        if (fx === tr.fxFocus) return { label: FX[fx].n + (tr.fxOn[fx] ? '' : '\nOFF'), tone: selBlink ? 'selpage' : state };
        return { label: FX[fx].n, tone: state };
      }
      const p = FX[tr.fxFocus].p, P = tr.fxP[tr.fxFocus];
      if (c >= p.length) return { tone: 'off' };
      const lvl = fadeLvl(r);
      if (lvl < 0) return { tone: 'off' };
      const dot = activeAuto(curTrack).some(a => a.k === 'p' && a.fx === tr.fxFocus && a.i === c) ? ' •' : '';
      const sy = syncOf(tr.fxFocus, c); // time sliders show note lengths (1/16, 1/8 …), the others a percentage
      const val = v => sy ? noteLab(sy[v]) : sliderPct(v);
      return { label: lvl === 0 ? `${p[c]}${dot}\n${val(0)}` : `${val(lvl)}`, tone: lvl <= P[c] ? 'sel' : 'white' };
    },
    down(r, c, tr, info, id, d) {
      if (!page2 && r === 0) { // X / Y / XY PAD shortcuts: jump to page 2 ready to pick or play
        if (c < 5) return;
        page2 = true;
        if (c === 7) { xyPad = true; say('XY pad on · go to another page to leave'); }
        else {
          const axis = c === 5 ? 'x' : 'y';
          xyPick = { axis, used: false, latched: true };
          say(`Tap a slider column for ${axis.toUpperCase()} (or an effect on the right first)`);
        }
        releaseAll();
        return;
      }
      if (mods.clear && !xyPad && !(page2 && c === 6)) { // CLEAR + tap: remove that automation from the track's clip
        fnKeys.CLEAR._markUsed?.();
        if (!page2) { const fx = fxAt(r); clearAuto(c, a => a.k === 'on' && a.fx === fx, `${FX[fx].n} on/off`); }
        else if (c === 7) { const fx = fxAt(r); clearAuto(curTrack, a => a.fx === fx, `All ${FX[fx].n}`); }
        else { const fx = tr.fxFocus; clearAuto(curTrack, a => a.k === 'p' && a.fx === fx && a.i === c, `${FX[fx].n} ${FX[fx].p[c]}`); }
        return;
      }
      if (!page2) {
        // tap = effect on/off, hold = open its settings
        const t = S.tracks[c], fx = fxAt(r);
        curTrack = c;
        renderTracks();
        info.onTap = () => {
          commit();
          t.fxOn[fx] = !t.fxOn[fx];
          t.fxFocus = fx;
          buildFx(c);
          recordAuto(c, { k: 'on', fx, v: t.fxOn[fx] });
          say(`${labelOf(trackButtons[c])} · ${FX[fx].n} ${t.fxOn[fx] ? 'on' : 'off'}`);
        };
        info.hold = setTimeout(() => {
          info.held = true;
          t.fxFocus = fx;
          page2 = true;
          releaseAll();
          render();
          say(`${labelOf(trackButtons[c])} · ${FX[fx].n} settings`);
        }, 600);
      } else if (xyPad) {
        const xy = xyOf(tr);
        setFxParam(curTrack, xy.x.fx, xy.x.i, c, true);
        const yv = Math.max(0, fadeLvl(r));
        setFxParam(curTrack, xy.y.fx, xy.y.i, yv, true);
        say(`X ${xyName(xy.x)} ${c + 1}/8 · Y ${xyName(xy.y)} ${yv + 1}/8`);
      } else if (xyPick && c < FX[tr.fxFocus].p.length) { // X/Y held + tap a slider column = assign it
        const xy = tr.xy = xyOf(tr);
        xy[xyPick.axis] = { fx: tr.fxFocus, i: c };
        xyPick.used = true;
        say(`${xyPick.axis.toUpperCase()} = ${FX[tr.fxFocus].n} ${xyName(xy[xyPick.axis])}`);
        if (xyPick.latched) xyPick = null; // a tapped-on X/Y switches off after one pick
      } else if (c === 6 && r >= 5) {
        const xy = tr.xy = xyOf(tr), n = FX[tr.fxFocus].p.length;
        if (r === 7) { xyPad = true; say('XY pad on · go to another page to leave'); }
        else {
          // X / Y: hold it and tap a slider column, or tap it once (it lights) and then tap a column.
          // Tapping a lit X / Y again cancels.
          const axis = r === 5 ? 'x' : 'y';
          const wasOn = !!(xyPick && xyPick.latched && xyPick.axis === axis);
          const pick = xyPick = { axis, used: false };
          info.hold = 0;
          info.onTap = () => {
            if (pick.used) { if (xyPick === pick) xyPick = null; return; }
            if (wasOn) { xyPick = null; say(`${axis.toUpperCase()} pick cancelled`); return; }
            xyPick = { axis, used: false, latched: true };
            say(`Tap a slider column for ${axis.toUpperCase()} (or an effect on the right first)`);
          };
        }
      } else if (c === 7) { // tap an effect = edit it; tap the one being edited again = switch it on / off
        const fx = fxAt(r);
        if (tr.fxFocus !== fx) {
          tr.fxFocus = fx;
          say(`Editing ${FX[fx].n}${tr.fxOn[fx] ? '' : ' (off) · tap again to switch it on'}`);
        } else {
          commit();
          tr.fxOn[fx] = !tr.fxOn[fx];
          buildFx(curTrack);
          recordAuto(curTrack, { k: 'on', fx, v: tr.fxOn[fx] });
          say(`${labelOf(trackButtons[curTrack])} · ${FX[fx].n} ${tr.fxOn[fx] ? 'on' : 'off'}`);
        }
      } else {
        commit();
        const fx = tr.fxFocus, v = fadeLvl(r);
        if (v < 0) return;
        tr.fxP[fx][c] = v;
        const item = bus[curTrack].chain.find(x => x.type === fx);
        if (item) item.fx.set(tr.fxP[fx]);
        recordAuto(curTrack, { k: 'p', fx, i: c, v });
        const sy = syncOf(fx, c);
        say(`${FX[fx].n} · ${FX[fx].p[c]} ${sy ? noteLab(sy[v]) : sliderPct(v)}`);
      }
      return;
    },
  },
  { // 1: SND · INST/SND
    name: 'SND',
    // tabs on the top row on show; CHOP / slices one row higher where the top row is hidden (all 8 stay visible);
    // a loop track's slot rows end a row earlier there (the slices need the room)
    geo: () => { const t = LY().topRow; return { tabRow: t, faderTop: t, sliceRow: 6, lastSlotRow: tr => isLoopTrack(tr) ? 4 : 5 }; },
    desc(r, c, tr) {
      if (!page2) {
        const sl = sndSlot(r, c);
        if (sl && sl.kind === 'tab') {
          const name = SND_TAB_NAMES[sl.t];
          return { label: name, tone: curSndTab() === sl.t ? 'tabon' : 'tab' };
        }
        if (sl && sl.kind === 'none') return { tone: 'off' };
        if (sl && sl.kind === 'preset') {
          const i = sl.i;
          const nm = userSmp[i] ? `${userSmp[i].name.slice(0, 10)}\n\u266a WAV` : PRESETS[i].n;
          return { label: userSnd(i) ? `${nm} \u2605` : nm, tone: tr.loop < 0 && soundFor(tr, tr.kitSel).preset === i ? 'sel' : 'white' };
        }
        if (sl && sl.kind === 'kit') return { label: `KIT\n${KITS[sl.k].n}`, tone: tr.loop < 0 && tr.split && tr.kitName === KITS[sl.k].n ? 'sel' : 'white' } // same colour as the other sound tabs;
        if (sl && sl.kind === 'loop') { // audio loop slots: your own files
          const c = sl.slot, L = loopSlots[c];
          if (audioRec && audioRec.slot === c) // recording from the audio input: blinks while waiting for a bar line
            return { label: audioRec.phase === 'rec' ? 'REC\nTAP = STOP' : audioRec.phase === 'stopping' ? 'REC\nSTOPPING' : 'REC\nWAIT', tone: audioRec.phase === 'rec' ? 'rec' : 'recwait' };
          if (!L) return { label: 'REC /\nDROP WAV', tone: 'empty' }; // tap = record from the audio input · or drag an audio file onto it
          return { label: `${L.name.slice(0, 10)}\n${L.bars} BAR`, tone: tr.loop === c ? 'sel' : 'white' };
        }
        if (isLoopTrack(tr)) { // a loop: CHOP switch + up to 16 slice pads (the two bottom rows) instead of the keyboard
          if (isChopPad(r, c)) return { label: `CHOP\n${sliceCount(tr)}`, tone: tr.chop ? 'sel' : 'alldim' };
          if (r < sliceRow0()) return { tone: 'off' };
          const k = slicePad(r, c);
          if (k === null) return { tone: 'off' };
          if (k >= sliceCount(tr)) return { label: '', tone: 'stepout' }; // past the last slice: hold CHOP + tap to add slices up to here
          return { label: `SLICE\n${k + 1}`, tone: tr.chop ? 'white' : 'dim' };
        }
        if (r < 6) return { tone: 'off' };
        // little keyboard: ALL on = one sound for every note; off = pick a note, then its sound
        if (isAllPad(r, c)) return { label: 'ALL', tone: tr.split ? 'allkey' : blinkTone('allkey') }; // its own colour; on = blinks with Active (like a picked note)
        const k = miniKey(r, c);
        if (k === null) return { tone: 'gap' };
        const pc = k % 12;
        if (!tr.split) return { label: NAMES[pc], tone: r === 6 ? 'dark' : 'keywhite' }; // black / white keys as on KEYS
        const own = tr.kit[pc];
        return { label: own ? PRESETS[own.preset].n : NAMES[pc], tone: pc === tr.kitSel ? blinkTone(r === 6 ? 'dark' : 'keywhite') : (r === 6 ? 'dark' : 'keywhite') }; // picked note blinks
      }
      const L = soundFor(tr, tr.kitSel).L, li = SND_COLS[c], topR = PAGES[1].geo().faderTop;
      if (li === 11 && r === topR) return { label: L[12] ? 'MONO' : 'POLY', tone: L[12] ? 'sel' : 'white' }; // above GLIDE
      const lvl = fadeLvl(r, 7, 7, li === 11 ? topR + 1 : 0);
      if (li === undefined || lvl < 0) return { tone: 'off' };
      const dot = activeAuto(curTrack).some(a => a.k === 'sp' && a.i === li) ? ' •' : '';
      const val = v => li === 8 && v === 7 ? 'HOLD' : (li === 9 || li === 10 || li === 11) && v === 0 ? 'OFF' : li === 11 ? `${Math.round(MAP.glide(v) * 1000)}ms` : li === 10 ? (MAP.hp(v) >= 1000 ? `${MAP.hp(v) / 1000}k` : `${MAP.hp(v)}`) : sliderPct(v);
      // every pad shows the value it sets; the name sits on the bottom (lowest) pad
      return { label: lvl === 0 ? `${SND_PARAMS[li]}${dot}\n${val(0)}` : `${val(lvl)}`, tone: lvl <= sndVal(L, li) ? 'sel' : 'white' };
    },
    down(r, c, tr, info, id, d) {
      const kitNote = 12 * (S.oct + 2) + tr.kitSel;
      const sl = !page2 ? sndSlot(r, c) : null;
      if (mods.clear && sl && sl.kind === 'preset' && userSnd(sl.i)) { fnKeys.CLEAR._markUsed?.(); removeSound(sl.i); return; } // your saved sound first
      if (mods.clear && sl && sl.kind === 'preset' && userSmp[sl.i]) { fnKeys.CLEAR._markUsed?.(); removeSmp(sl.i); return; }
      if (saveArmed && sl && sl.kind === 'preset') { // armed SAVE + tap a slot: only the selected instrument's own slot
        saveArmed = false;
        if (tr.loop < 0 && soundFor(tr, tr.kitSel).preset === sl.i) { if (saveSound()) confirmSave(); }
        else say('SAVE + tap saves into the lit slot (the sound you are playing) \u00b7 pick a sound first');
        return;
      }
      if (mods.clear && sl && sl.kind === 'loop') { // CLEAR + tap a loop slot: remove that audio file
        fnKeys.CLEAR._markUsed?.();
        if (loopSlots[sl.slot]) removeLoop(sl.slot); else say('That loop slot is empty');
        return;
      }
      if (mods.clear) { // CLEAR + tap: page 1 removes preset / kit automation, page 2 that slider's automation
        fnKeys.CLEAR._markUsed?.();
        if (!page2) clearAuto(curTrack, a => a.k === 'pre' || a.k === 'kit', 'Sound change');
        else if (SND_COLS[c] !== undefined) clearAuto(curTrack, a => a.k === 'sp' && a.i === SND_COLS[c], SND_PARAMS[SND_COLS[c]].replace('-\n', ''));
        return;
      }
      if (!page2) {
        if (sl && sl.kind === 'tab') {
          sndTab = sl.t;
          say(`Sounds \u00b7 ${SND_TAB_NAMES[sndTab]}`);
        } else if (sl && sl.kind === 'none') {
          // empty slot
        } else if (sl && sl.kind === 'preset') {
          commit();
          if (tr.loop >= 0) { tr.loop = -1; stopLoop(tr); } // a sound and a loop are exclusive
          const i = sl.i;
          if (tr.split) {
            tr.kit[tr.kitSel] = { preset: i, L: presetL(i, soundFor(tr, tr.kitSel).L) };
            recordAuto(curTrack, { k: 'pre', v: i, pc: tr.kitSel });
            say(`${NAMES[tr.kitSel]} · ${pName(i)}`);
          } else {
            tr.preset = i; tr.L = presetL(i, tr.L); applySavedFx(curTrack, i);
            recordAuto(curTrack, { k: 'pre', v: i, pc: -1 });
            say(`${labelOf(trackButtons[curTrack])} · ${pName(i)}`);
          }
          info.v = voice(curTrack, tr.split ? kitNote : tr.last, AC.currentTime);
        } else if (sl && sl.kind === 'kit') { // load a one-octave drum kit: a sound per note
          const kk = sl.k;
          commit();
          if (tr.loop >= 0) { tr.loop = -1; stopLoop(tr); }
          tr.kit = buildKit(KITS[kk]); tr.kitName = KITS[kk].n; tr.split = true; tr.kitSel = 0;
          recordAuto(curTrack, { k: 'kit', v: kk });
          say(`${labelOf(trackButtons[curTrack])} · ${KITS[kk].n} kit (C kick, D snare, F# hat…)`);
          info.v = voice(curTrack, 48, AC.currentTime);
        } else if (sl && sl.kind === 'loop') { // audio loops: empty = record / drop a file · loaded = play it on this track (tap again = off)
          const c = sl.slot;
          if (!loopSlots[c] || (audioRec && audioRec.slot === c)) { loopRecTap(c); return; } // empty: record from the audio input
          tr.loop = tr.loop === c ? -1 : c;
          if (tr.loop < 0) stopLoop(tr); else { ensureLoopBuf(c); tr.chop = true; } // picked loops come chopped into 16 slices
          const L = loopSlots[c], name = labelOf(trackButtons[curTrack]);
          say(tr.loop === c ? `${name} plays ${L.name} (${L.bars} bar${L.bars > 1 ? 's' : ''}) · starts on the next bar${playing ? '' : ' after PLAY'}` : `${name} loop off`);
        } else if (isLoopTrack(tr) && (r >= sliceRow0() || isChopPad(r, c))) { // loop: CHOP on/off, or play a slice
          if (isChopPad(r, c)) { // tap = CHOP on/off · hold + tap a slice pad = that many slices
            chopHeld = { used: false };
            const me = chopHeld;
            info.hold = 0;
            info.onTap = () => {
              if (chopHeld === me) chopHeld = null;
              if (me.used) return;
              commit(); tr.chop = !tr.chop;
              say(tr.chop ? `CHOP · ${sliceCount(tr)} slices · hold CHOP + tap a pad to change` : 'Whole loop · any note launches it');
            };
            return;
          }
          const k = slicePad(r, c);
          if (k === null) return;
          if (chopHeld) { // CHOP held: this pad sets the number of slices (past the last one too)
            chopHeld.used = true;
            commit(); tr.chop = true; tr.slices = k + 1;
            say(`CHOP · ${k + 1} slice${k ? 's' : ''}`);
            return;
          }
          if (k >= sliceCount(tr)) { say('Past the last slice · hold CHOP + tap here to chop into more'); return; }
          if (!tr.chop) { commit(); tr.chop = true; }
          const n = sliceNote(k);
          info.v = liveVoice(curTrack, n, AC.currentTime); info.rec = recordOn(curTrack, n); tr.last = n;
        } else if (isAllPad(r, c)) { // ALL sits where the high C was
          commit();
          tr.split = !tr.split; tr.kitSel = 0;
          say(tr.split ? 'Sound per note · pick a note, then a sound' : 'One sound for all notes');
        } else {
          const k = miniKey(r, c);
          if (tr.split) tr.kitSel = k % 12;
          info.v = liveVoice(curTrack, 12 * (S.oct + 2) + k, AC.currentTime); // follows ↓ ↑ (octave 2 = C3)
          info.rec = recordOn(curTrack, 12 * (S.oct + 2) + k); // REC records these too
        }
      } else {
        const li = SND_COLS[c], topR = PAGES[1].geo().faderTop;
        if (li === 11 && r === topR) { // MONO / POLY
          commit();
          const snd = tr.split ? (tr.kit[tr.kitSel] ||= { preset: tr.preset, L: [...tr.L] }) : tr;
          snd.L[12] = snd.L[12] ? 0 : 1;
          say(snd.L[12] ? 'MONO \u00b7 one note at a time (a new note cuts the last; with GLIDE it slides)' : 'POLY \u00b7 notes overlap');
          return;
        }
        const v = fadeLvl(r, 7, 7, li === 11 ? topR + 1 : 0);
        if (li === undefined || v < 0) return;
        commit();
        const snd = tr.split ? (tr.kit[tr.kitSel] ||= { preset: tr.preset, L: [...tr.L] }) : tr;
        snd.L[li] = v;
        recordAuto(curTrack, { k: 'sp', i: li, v, pc: tr.split ? tr.kitSel : -1 });
        say(`${tr.split ? NAMES[tr.kitSel] + ' · ' : ''}${SND_PARAMS[li].replace('-\n', '').replace('\n', ' ')} ${li === 8 && v === 7 ? 'HOLD' : (li === 9 || li === 10 || li === 11) && v === 0 ? 'OFF' : li === 11 ? `${Math.round(MAP.glide(v) * 1000)} ms` : li === 10 ? `${MAP.hp(v)} Hz` : `${v + 1}/8`}`); // sliders only change the sound, no preview note
      }
      return;
    },
  },
  { // 2: CLIPS · CLIP/SEQ
    name: 'CLIPS',
    // with the STOP row on, the slots move up a row where the top row is hidden (slots 1\u20133 stay visible)
    geo: () => ({ slotShift: padTop() }),
    desc(r, c, tr) {
      if (!page2 || r < 2) { // step edit and loop edit preview clip slots 1–2
        r = clipRow(r);
        if (r < 0) return { tone: 'off' };
        // column = track (lines up with 1–8): rows 1–4 clip slots, 5 STOP per track, 6 scenes, 7–8 a keyboard
        if (!page2 && r >= 6) return isLoopTrack(tr) ? sliceKeyDesc(tr, r, c) : clipsKeyDesc(r, c); // loops: slice pads
        if (!page2 && r === 4) return stopDesc(c);
        if (!page2 && r === 5) return sceneDesc(c);
        r += clipOff; // the slot on this row (↑ / ↓ beside STOP ALL scroll)
        const d = clipSlotDesc(r, c);
        return c === curTrack && !page2 ? { ...d, hl: true } : d; // the selected track's column: highlight on top
      }
      if (tr.loop >= 0 && loopSlots[tr.loop]) return loopEditDesc(tr, r, c); // audio loop track: loop edit
      const cl = tr.clips[tr.active], L = stepLayout(cl);
      if (r < L.kbStart) { // steps, 8 per row from row 3; pads past the clip's end are dark (hold one to extend)
        const { s0: s, s1 } = padSteps(L, r, c), inR = x => x.s >= s && x.s < s1; // (zoomed out: a pad = several steps)
        if (s >= L.len) return { label: '', tone: 'stepout' };
        const notes = cl ? cl.notes.filter(n => inR(n) && (!oneNoteOn(tr) || sameNote(tr, n.n))) : [];
        const auto = cl && (cl.auto || []).some(inR); // • = FX automation on this step
        const ns = [...new Set(notes.map(n => n.n))].sort((a, b) => b - a), shown = ns.length > 4 ? [...ns.slice(0, 3).map(noteName), `+${ns.length - 3}`] : ns.map(noteName); // every note, highest on top
        const lab = (ns.length ? shown.join('\n') : `${s + 1}`) + (auto ? ' •' : ''); // step numbers run through the whole clip (1 … 32)
        const empty = !cl || (!cl.notes.length && !(cl.auto || []).length); // an empty clip shows the playhead too, so you can see where you are
        const state = playing && (empty || !tr.stopped) && curStep >= 0 && inR({ s: curStep % L.len }) && !tokOff('playhead') ? 'seqhead' : notes.length || auto ? 'stepon' : 'step';
        if (clipboard && clipboard.kind === 'step' && clipboard.from[0] === curTrack && clipboard.from[1] === tr.active && inR({ s: clipboard.from[2] }))
          return { label: lab, tone: selBlink ? 'copied' : state, multi: ns.length > 2 }; // the copied step blinks green
        return { label: lab, tone: tr.sel >= 0 && inR({ s: tr.sel }) && selBlink ? 'stepsel' : state, multi: ns.length > 2 }; // selected step blinks
      }
      if (oneNotePad(tr, L, r, c)) return { label: tr.seqOne ? 'ONE NOTE\nON' : 'ONE\nNOTE', tone: 'octkey' }; // black, like the OCT keys
      const n = pianoNote(r - L.kbStart, c, L.pairs, L.base); // one-octave keyboard at the bottom
      if (n === null) return { tone: 'gap' };
      const base = (r - L.kbStart) % 2 === 0 ? 'dark' : 'keywhite';
      if (oneNoteOn(tr)) return { label: noteName(n), tone: sameNote(tr, n) ? (selBlink ? 'selpage' : 'sel') : base }; // the note being shown flashes (as the edited effect on FX)
      const inStep = cl && tr.sel >= 0 && cl.notes.some(x => x.s === tr.sel && x.n === n);
      return { label: noteName(n), tone: n === tr.last ? (selBlink ? 'selpage' : 'sel') : inStep ? 'sel' : base }; // the note a step tap writes: active, flashing like the edited effect on FX
    },
    down(r, c, tr, info, id, d) {
      if (!page2 || r < 2) {
        r = clipRow(r);
        if (r < 0) return;
        if (r >= 6) { // keyboard: plays (and records into) the selected track
          const n = isLoopTrack(tr) ? sliceKeyNote(tr, r, c) : clipsKeyNote(r, c); if (n === null) return;
          if (isLoopTrack(tr) && !tr.chop) { commit(); tr.chop = true; } // a slice pad switches the loop to CHOP
          info.v = liveVoice(curTrack, n, AC.currentTime); info.rec = recordOn(curTrack, n); tr.last = n; return;
        }
        if (r === 4) { stopTrack(c); return; }                // STOP: this track's clip stops (at the next bar while playing)
        if (r === 5) { // SCENES on show / ↑ ↓ / STOP ALL
          if (c === 7) stopAll();
          else if (c === 5 || c === 6) scrollClips(c === 5 ? -1 : 1);
          else if (c < CLIP_SLOTS) launchScene(c + clipOff);
          return;
        }
        r += clipOff; // the slot on this row
        const tt = S.tracks[c];
        if (mods.clear) { // CLEAR + tap a clip: delete it
          if (!tt.clips[r]) { say('That slot is already empty'); return; }
          commit();
          tt.clips[r] = null;
          if (tt.active === r) { tt.active = -1; tt.stopped = false; }
          if (tt.queued === r) tt.queued = null;
          say(`Clip ${r + 1} cleared from track ${labelOf(trackButtons[c])}`);
          return;
        }
        if (mods.dup && !clipboard) { // DUP + tap a clip: copy it (it blinks green until you place it)
          fnKeys.DUP._markUsed?.(false);
          if (!tt.clips[r]) { say('Nothing to copy in that slot'); return; }
          clipboard = { kind: 'clip', clip: JSON.parse(JSON.stringify(tt.clips[r])), from: [c, r] };
          say('Clip copied · tap or swipe over slots to place it');
          return;
        }
        if (clipboard && clipboard.kind === 'clip') { // waiting paste: tap (or swipe over) slots to place copies
          const [fc, fr] = clipboard.from;
          if (fc === c && fr === r) { if (!pasting) { clipboard = null; say('Copy cancelled'); } return; }
          if (!pasting) commit(); // one UNDO for the whole swipe
          tt.clips[r] = JSON.parse(JSON.stringify(clipboard.clip));
          pasting = true; fnKeys.DUP._markUsed?.(false);
          flashPasted(pads[info.r][info.c]);
          say(`Clip placed in track ${labelOf(trackButtons[c])}, slot ${r + 1}`);
          return;
        }
        curTrack = c;
        renderTracks();
        // in step edit a tap only picks the clip to edit (never stops or launches it); on the CLIPS page it launches / stops
        info.onTap = () => page2 ? selectClipToEdit(c, r) : clipTap(c, r); // (track, slot)
        info.hold = setTimeout(() => { // hold a clip: open it in the step editor (CLEAR + tap deletes)
          info.held = true;
          const t = S.tracks[c];
          if (!t.clips[r]) { commit(); t.clips[r] = { notes: [] }; }
          if (t.queued === r) t.queued = null;
          t.active = r; t.stopped = false; // the editor shows the track's current clip
          curTrack = c; t.sel = -1; page2 = true;
          releaseAll();
          say(`${instName(t)} ${r + 1} \u00b7 editing`);
          render();
        }, 500);
      } else if (tr.loop >= 0 && loopSlots[tr.loop]) {
        loopEditDown(tr, r, c, info);
      } else if (r < stepLayout(tr.clips[tr.active]).kbStart) {
        const SL = stepLayout(tr.clips[tr.active]), { s0: s, s1 } = padSteps(SL, r, c), z = SL.z, inR = x => x.s >= s && x.s < s + z;
        if (mods.dup || (clipboard && clipboard.kind === 'step')) { stepDup(tr, s, info, z); return; } // DUP: copy a step, paint it onto others
        if (mods.clear) { // CLEAR + tap (or swipe over) steps: every note and automation on that step goes
          fnKeys.CLEAR._markUsed?.();
          armStepCut(); // CLEAR + first and last pad held 3 s: cut those steps out of the clip
          const cl = tr.clips[tr.active];
          const one = oneNoteOn(tr), hit = n => inR(n) && (!one || sameNote(tr, n.n)); // ONE NOTE: only that note goes
          if (!cl || !(cl.notes.some(hit) || (!one && (cl.auto || []).some(inR)))) { say(`Step ${s + 1} is already empty`); return; }
          commit();
          cl.notes = cl.notes.filter(n => !hit(n)); if (!one) cl.auto = (cl.auto || []).filter(a => !inR(a));
          if (tr.sel >= 0 && inR({ s: tr.sel })) tr.sel = -1;
          say(`Step ${s + 1} cleared`); return;
        }
        // hold a step pad = the clip ends there (works past the current end too)
        info.hold = setTimeout(() => {
          info.held = true;
          commit();
          ensureClip(tr);
          const nl = Math.min(MAX_CLIP, s + z);
          tr.clips[tr.active].len = nl;
          if (tr.sel >= nl) tr.sel = -1;
          say(`Clip ${tr.active + 1} length \u00b7 ${nl} steps`);
          render();
        }, 600);
        // tap: empty step = add the last note \u00b7 a step with notes = select it \u00b7 the selected step = clear it
        info.onTap = () => {
          if (s >= clipLen(tr.clips[tr.active])) return say('Past the clip end \u00b7 hold a pad to set the length there');
          commit();
          ensureClip(tr);
          const cl = tr.clips[tr.active];
          if (oneNoteOn(tr)) { // ONE NOTE: a tap adds or removes just that note on the step
            const hit = n => inR(n) && sameNote(tr, n.n);
            if (cl.notes.some(hit)) cl.notes = cl.notes.filter(n => !hit(n));
            else { cl.notes.push({ s, n: tr.last, len: 1 }); }
            return;
          }
          const first = cl.notes.filter(inR).sort((a, b) => a.s - b.s)[0];
          if (!first) { cl.notes.push({ s, n: tr.last, len: 1 }); tr.sel = s; }
          else if (!(tr.sel >= 0 && inR({ s: tr.sel }))) tr.sel = first.s; // zoomed out: the pad's first step with notes
          else { cl.notes = cl.notes.filter(n => !inR(n)); cl.auto = (cl.auto || []).filter(a => !inR(a)); tr.sel = -1; say(`Step ${s + 1} cleared`); }
        };
      } else {
        const L = stepLayout(tr.clips[tr.active]);
        if (oneNotePad(tr, L, r, c)) { tr.seqOne = !tr.seqOne; tr.sel = -1; say(tr.seqOne ? `ONE NOTE \u00b7 only ${noteName(tr.last)}: pick another key to switch, tap steps to add / remove it` : 'ONE NOTE off \u00b7 all notes'); return; }
        const n = pianoNote(r - L.kbStart, c, L.pairs, L.base);
        if (n === null) return;
        if (oneNoteOn(tr)) { info.v = liveVoice(curTrack, n, AC.currentTime); tr.last = n; if (S.rec && (playing || S.recArm)) info.rec = recordOn(curTrack, n); return; }
        info.v = liveVoice(curTrack, n, AC.currentTime);
        tr.last = n;
        if (S.rec && (playing || S.recArm)) info.rec = recordOn(curTrack, n); // recording: the keys record live (even with a step selected)
        else if (tr.sel >= 0) { // a selected step: a key adds / removes its note (while playing without REC it only removes: free play isn't stored)
          const cl0 = tr.clips[tr.active], has = !!cl0 && cl0.notes.some(x => x.s === tr.sel && x.n === n);
          if (playing && !has) return;
          commit();
          ensureClip(tr);
          const cl = tr.clips[tr.active];
          const i = cl.notes.findIndex(x => x.s === tr.sel && x.n === n);
          if (i >= 0) { cl.notes.splice(i, 1); say(`${noteName(n)} removed from step ${tr.sel + 1}`); } else cl.notes.push({ s: tr.sel, n, len: 1 });
        }
      }
      return;
    },
  },
  { // 3: KEYS · KEY/FRET
    name: 'KEYS',
    // kit / loop layout: REPEAT on the top row on show, drum pads rows 3\u20135 from column 3, LATCH / FULL VEL on the right;
    // without arrow keys the gaps beside the keyboard change the octave
    geo: () => ({ kit: { rpt: LY().topRow, d0: 2, side: 7 }, octKeys: !LY().arrows }),
    desc(r, c, tr) {
      if (kitKeys()) {
        const K = KIT();
        if (r === K.rpt) return { label: RPT_LABELS[c] === 'OFF' ? 'REPEAT\nOFF' : RPT_LABELS[c], tone: (tr.rpt || 0) === c ? (c ? 'sel' : 'alldim') : 'white' };
        if (r === 4 && c === K.side) return { label: 'LATCH', tone: tr.latch ? 'sel' : 'white' };
        if (isLoopTrack(tr) && c === 0 && r >= 2 && r <= 4) { // how a slice plays: GATE, SLICE ONLY (two switches)
          const m = SLICE_SW[r - 3];
          return m ? { label: m.label, tone: m.on(tr) ? 'sel' : 'white' } : { tone: 'off' };
        }
        if (r === 3 && c === K.side) return { label: 'FULL\nVEL', tone: tr.fullVel ? 'sel' : 'white' };
        if (r >= 6 && isLoopTrack(tr)) return sliceKeyDesc(tr, r, c); // loop: slice pads instead of the keyboard
        const n = kitKeysNote(r, c);
        if (n === null) return { tone: r >= 2 && r <= 4 && c >= K.d0 && c < K.d0 + 4 ? 'stepout' : 'off' }; // a slice pad past the last slice
        if (r >= 6) return { label: noteName(n), tone: r === 6 ? 'dark' : 'keywhite' };
        if (isLoopTrack(tr)) return { label: `SLICE\n${(4 - r) * 4 + c - K.d0 + 1}`, tone: tr.chop ? 'kit' : 'dim' };
        const own = tr.kit[n % 12];
        return { label: own ? PRESETS[own.preset].n : noteName(n), tone: 'kit' };
      }
      const n = keysNote(r, c);
      if (n === null) return { tone: 'gap' };
      const black = !page2 && r % 2 === 0;
      return { label: noteName(n), tone: page2 ? (n % 12 === 0 ? 'dark' : 'keywhite') : (black ? 'dark' : 'keywhite') };
    },
    down(r, c, tr, info, id, d) {
      if (kitKeys()) {
        const K = KIT();
        if (r === K.rpt) { setRpt(tr, c); say(c ? `REPEAT ${RPT_LABELS[c]} \u00b7 hold a pad to repeat it` : 'REPEAT off'); return; }
        if (isLoopTrack(tr) && c === 0 && r >= 2 && r <= 4) {
          const m = SLICE_SW[r - 3]; if (!m) return;
          commit(); m.set(tr, !m.on(tr)); tr.chop = true;
          say(`${m.label.replace('\n', ' ')} ${m.on(tr) ? 'on' : 'off'} \u00b7 ${sliceSay(tr)}`);
          return;
        }
        if (r === 4 && c === K.side) { setLatch(tr, !tr.latch); say(`LATCH ${tr.latch ? 'on' : 'off'}`); return; }
        if (r === 3 && c === K.side) { tr.fullVel = !tr.fullVel; say(`FULL VELOCITY ${tr.fullVel ? 'on \u00b7 every hit at full level' : 'off \u00b7 pads follow how hard you hit'}`); return; }
        if (kitKeysNote(r, c) === null) return;
        if (isLoopTrack(tr) && !tr.chop) { commit(); tr.chop = true; } // a slice pad switches the loop to CHOP
      }
      const n = keysNote(r, c);
      info.v = liveVoice(curTrack, n, AC.currentTime);
      info.rec = recordOn(curTrack, n);
      tr.last = n;
      return;
    },
  },
  { // 4: MIX · MIX: column = track; SOLO on the top pad row, the fader below it, MUTE at the bottom
    name: 'MIX',
    desc(r, c, tr) {
      if (page2) return meterDesc(r, c); // MIX again: live meters
      const t = S.tracks[c];
      if (r === soloRow()) return { label: 'SOLO', tone: t.solo ? 'soloon' : 'solooff' }; // SOLO on top, MUTE at the bottom
      if (r === 7) return { label: 'MUTE', tone: t.mute ? 'muteon' : 'muteoff', faded: anySoloed() };
      // the value sits on the fader's top lit cell
      const dot = activeAuto(c).some(a => a.k === 'vol') ? ' •' : '';
      // faders of silent tracks are dimmed: not soloed while anything is soloed, otherwise muted
      const lv = mixLvl(r);
      if (lv < 0) return { tone: 'off' };
      return { label: r === 6 ? `VOL${dot}\n${Math.round(VOL[0] * 100)}` : `${Math.round(VOL[lv] * 100)}`, tone: lv <= t.vol ? 'sel' : 'white', faded: anySoloed() ? !t.solo : t.mute };
    },
    down(r, c, tr, info, id, d) {
      if (page2) { // meters: invisible faders over the whole column (bottom row = lowest volume); no MUTE / SOLO here
        const t = S.tracks[c], lv = fadeLvl(r, 7, 5);
        if (lv < 0) return;
        if (mods.clear) { clearAuto(c, a => a.k === 'vol', 'Volume'); return; }
        commit(); t.vol = lv; recordAuto(c, { k: 'vol', v: t.vol }); applyMix();
        say(`${labelOf(trackButtons[c]).replace(/\n/g, ' ')} volume ${volPct(t)}% (MIX again: faders)`); return;
      }
      const t = S.tracks[c], name = labelOf(trackButtons[c]);
      if (r === 7) { t.mute = !t.mute; say(`${name} ${t.mute ? 'muted' : 'unmuted'}${anySoloed() ? ' · takes effect when solo is off' : ''}`); }
      else if (r === soloRow()) { // SOLO: one gesture from the first SOLO pressed until the last is let go (soloGesture)
        const g = soloGest ||= { set: new Set(), quick: false };
        g.set.add(c); info.hold = 0; const t0 = performance.now();
        info.onTap = () => { // on release
          if (performance.now() - t0 < 500) g.quick = true;
          if ([...held.keys()].some(k => Math.floor(k / 8) === r)) return; // other SOLO pads still held: the gesture goes on
          soloGest = null; soloGesture(g);
        };
        return;
      }
      else if (mods.clear) { clearAuto(c, a => a.k === 'vol', 'Volume'); return; }
      else if (mixLvl(r) < 0) return;
      else { commit(); t.vol = mixLvl(r); recordAuto(c, { k: 'vol', v: t.vol }); say(`${name} volume ${volPct(t)}%`); }
      applyMix();
      return;
    },
  },
];

// pages laid over the five sections, first match wins (in this order). The XY pad has no down():
// its presses belong to FX page 2.
const OVERLAY_PAGES = [
  { name: 'MIDI', on: () => midiPage, desc: midiDesc, down: midiDown },
  { name: 'XY PAD', on: () => xyPad, desc: xyDesc },
  { name: 'PROJECTS', on: () => projPage, desc: projDesc, down: projDown },
  { name: 'SETTINGS', on: () => appSettings, desc: prefsDesc, down: prefsDown },
  { name: 'CLICK SETTINGS', on: () => settings, desc: settingsDesc, down: settingsDown },
];
