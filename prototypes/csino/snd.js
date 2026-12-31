// PROTOTYPE - NOT FOR PRODUCTION
// Sound of the duel: recorded effects and two music themes from assets/sound.js. Loads before the game;
// `audio`, `muted`, `tune`, `controls`, `fxr` and `simFast` are the game's own and are read when a sound plays.
const SND = { buf: {}, last: {}, prev: {}, log: [] };

/** Decode every effect once, right after the first touch (browsers give no sound before it). Music waits for its phase. */
function loadSounds() {
  for (const k of Object.keys(window.SOUND || {})) if (!k.startsWith('music_')) decodeSound(k);
}
/** Decode one sound; again a no-op once it is decoded or on its way. */
function decodeSound(k) {
  if (SND.buf[k] || !window.SOUND || !SOUND[k]) return; const list = SND.buf[k] = [];
  SOUND[k].forEach((s, i) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j);
    audio.ac.decodeAudioData(u.buffer, b => { list[i] = b; }, () => console.error('sound: cannot decode ' + k)); });
}
/** How a place on the map sounds from here: quieter with the distance from the middle of the view, and to its side. */
function hearAt(at, reach, floor) {
  if (!at) return { vol: 1, pan: 0 };
  const dx = at.x - controls.target.x, dz = at.z - controls.target.z, a = Math.atan2(cam.position.x - controls.target.x, cam.position.z - controls.target.z);
  return { vol: Math.max(floor, 1 - Math.hypot(dx, dz) / reach), pan: Math.max(-0.7, Math.min(0.7, (dx * Math.cos(a) - dz * Math.sin(a)) / 30)) };
}
/**
 * Play one take of a sound. at: place on the map; rate: pitch; wait: delay in seconds;
 * jitter: how much the pitch may differ each time; gap: the same sound is not started again sooner than this; reach/floor: see hearAt.
 */
function playSound(k, vol, { at = null, rate = 1, wait = 0, gap = 0.03, reach = 60, floor = 0, jitter = 0.04 } = {}) {
  if (!audio || muted || simFast()) return false;
  const takes = (SND.buf[k] || []).filter(Boolean), ac = audio.ac, t = ac.currentTime; if (!takes.length || t - (SND.last[k] || -9) < gap) return false;
  const h = hearAt(at, reach, floor), v = vol * h.vol; if (v < 0.01) return false;
  let i = Math.floor(fxr() * takes.length); if (takes.length > 1 && i === SND.prev[k]) i = (i + 1) % takes.length; // never the same take twice in a row
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = takes[i]; s.playbackRate.value = rate * (1 + (fxr() * 2 - 1) * jitter); g.gain.value = v;
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = h.pan; s.connect(g).connect(p).connect(audio.out); } else s.connect(g).connect(audio.out);
  s.start(t + wait); SND.last[k] = t; SND.prev[k] = i; SND.log.push(k); if (SND.log.length > 400) SND.log.shift();
  return true;
}

// ---- What the game calls ----
const SHOTS = { p_std: ['pistol', 0.45, 1], p_heavy: ['pistol', 0.55, 0.85], smg: ['smg', 0.4, 1], shotgun: ['shotgun', 0.7, 1], rifle_a: ['rifle', 0.5, 0.94], rifle_b: ['rifle', 0.45, 1.08], sniper: ['sniper', 0.85, 1] };
/** A shot of weapon w fired by u. */
function shotSound(w, u) { const [k, v, r] = SHOTS[w.id] || SHOTS.rifle_a; playSound(k, v, { at: u, rate: r, reach: 75, floor: 0.2 }); }
/** A hit in the head: a helmet ring that is heard from anywhere on the map. */
function headSound(e) { playSound('head', 0.8, { at: e, reach: 80, floor: 0.55, gap: 0.08 }); }
/** A death: a groan or a wheeze in the voice of the side, then the body falls. */
function deathSound(e) {
  playSound(e.side === 'atk' ? 'die_atk' : 'die_def', 0.95, { at: e, wait: 0.07, reach: 80, floor: 0.5, gap: 0.05 });
  playSound('body', 0.6, { at: e, wait: 0.38, reach: 60, floor: 0.15 });
}
/** A man on fire: his clothes flare up, then sizzle and crackle while he burns; heard from anywhere on the map. first: he has only just caught fire. */
function burnSound(u, first) {
  if (first) playSound('ignite', 0.95, { at: u, reach: 90, floor: 0.55, gap: 0.2 });
  playSound('burn', 0.9, { at: u, wait: first ? 0.35 : 0, reach: 90, floor: 0.5, gap: 0.4 });
}
/** The announcer, the same for both sides: 'plant20' at the start of the fight, 'planted' when the bomb is down. */
function announce(k) { playSound(k, 1, { wait: k === 'plant20' ? 0.4 : 0.15, gap: 1, jitter: 0 }); }
/** A magazine out, a new one in, the bolt. */
function reloadSound(u) { playSound('reload', 0.45, { at: u, reach: 45, floor: 0.1, gap: 0.1 }); }
/** One footstep; running is louder and carries farther than walking. */
function stepSound(u) { const run = u.gait === 'run'; playSound(run ? 'run' : 'walk', run ? 0.34 : 0.16, { at: u, reach: run ? 40 : 26, gap: 0.02 }); }
/** A grenade or the bomb: k is 'he', 'bomb', 'flash', 'smoke', 'fire' or 'throw'. */
function blastSound(k, at) { playSound(k, { he: 0.9, bomb: 1, flash: 0.7, smoke: 0.5, fire: 0.6, throw: 0.4 }[k], { at, reach: 90, floor: k === 'bomb' ? 1 : 0.25 }); }

// ---- Music: a light theme in the buy and the plan, a tense one in the fight ----
const MUSIC = { now: null, playing: {} };
/** Which theme the current screen needs. */
const themeFor = sc => sc === 'play' ? 'battle' : 'plan';
/** Called on every step: cross-fades to the theme of the screen, louder in the last ten seconds of the bomb. Only the playing theme is kept decoded. */
function musicStep(sc, hot) {
  if (!audio) return; const want = themeFor(sc), key = 'music_' + want, ac = audio.ac, t = ac.currentTime;
  if (!window.SOUND || !SOUND[key]) { synthMusic(want, hot); return; }
  if (MUSIC.now !== want) {
    decodeSound(key); const b = SND.buf[key][0]; if (!b) return; // the old theme plays on until this one is ready
    const old = MUSIC.playing[MUSIC.now]; if (old) { old.g.gain.setTargetAtTime(0, t, 0.35); old.s.stop(t + 2.5); delete MUSIC.playing[MUSIC.now]; delete SND.buf['music_' + MUSIC.now]; }
    const s = ac.createBufferSource(), g = ac.createGain(), { at, len } = THEMES[key]; s.buffer = b; s.loop = true; s.loopStart = at; s.loopEnd = at + len;
    g.gain.value = 0; s.connect(g).connect(audio.out); s.start(t); // the intro is heard once
    MUSIC.playing[want] = { s, g }; MUSIC.now = want; SND.log.push(key);
  }
  MUSIC.playing[want].g.gain.setTargetAtTime(tune.music_volume * (hot ? 1.35 : 1), t, 0.4);
}
/** Without the recorded themes: a small synthesised one, D minor and tense for the fight, D major and sparse for the plan. */
const SYN = { next: 0, step: 0, bus: null, theme: null };
const CHORDS = { battle: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], plan: [[50, 54, 57], [47, 50, 54], [43, 47, 50], [45, 49, 52]] }; // MIDI
function synthNote(t, n, dur, type, vol, cut) {
  const ac = audio.ac, o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = type; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12); o.detune.value = (fxr() - 0.5) * 10; f.type = 'lowpass'; f.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(SYN.bus); o.start(t); o.stop(t + dur + 0.05);
}
function synthMusic(theme, hot) {
  const ac = audio.ac, fight = theme === 'battle', spb = 60 / (fight ? 96 : 76) / 4; // sixteenth notes
  if (!SYN.bus) { SYN.bus = ac.createGain(); SYN.bus.connect(audio.out); }
  if (SYN.theme !== theme) { SYN.theme = theme; SYN.step = 0; SYN.next = ac.currentTime + 0.1; SND.log.push('synth_' + theme); }
  SYN.bus.gain.setTargetAtTime(tune.music_volume * (hot ? 1.5 : 1), ac.currentTime, 0.2);
  if (SYN.next < ac.currentTime) SYN.next = ac.currentTime + 0.05; // the page was asleep: do not catch up all at once
  while (SYN.next < ac.currentTime + 0.25) {
    const s = SYN.step, ch = CHORDS[theme][Math.floor(s / 16) % 4], t = SYN.next;
    if (s % 16 === 0) for (const n of ch) { if (fight) synthNote(t, n - 12, spb * 16, 'sawtooth', 0.035, 700); synthNote(t, n, spb * 16, 'triangle', fight ? 0.03 : 0.022, 1400); }
    if (s % 2 === 0 && (fight || s % 32 !== 14)) { const k = [0, 1, 2, 1, 2, 0, 1, 2][(s / 2) % 8]; synthNote(t, ch[k] + 12, spb * (fight ? 1.6 : 4), fight ? 'square' : 'triangle', fight ? 0.018 : 0.035, 2200); }
    if (fight && s % 4 === 0) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.connect(g).connect(SYN.bus); o.start(t); o.stop(t + 0.2); }
    SYN.next += spb; SYN.step++;
  }
}
