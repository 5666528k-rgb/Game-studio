// PROTOTYPE - NOT FOR PRODUCTION
// The round once more: a recording of what happened, played back on the map after the round, and the three
// moments that decided it ("Почему проиграли"). Loads before the game; everything of the game's own
// (units, state, tune, play, FX ...) is read when a function runs. The recording only looks: it takes no
// random numbers of the round and changes nothing in it, so a fight goes the same way with and without it.
'use strict';
const REPLAY = { rec: null, on: false, playing: false, t: 0, speed: 1, moment: -1, stopAt: Infinity, fly: null, marks: [], uiT: 0 };

// ---- Recording -------------------------------------------------------------------------------
/** A new round: forget the last recording and start with the fighters as they stand. */
function recStart() {
  replayOff(); REPLAY.rec = { units: [...units], frames: [], shots: [], nades: [], areas: [], drops: [], deaths: [], moments: null, next: 0, end: 0 }; recFrame();
}
/** Called on every step of the round; keeps one picture of it every replay_rate seconds. */
function recStep() { const r = REPLAY.rec; if (r && state.t >= r.next) recFrame(); }
/** One picture: every fighter, the bomb, and what is in the air, burning or lying about. */
function recFrame() {
  const r = REPLAY.rec, t = state.t; r.next = t + tune.replay_rate; r.end = t;
  r.frames.push({ t, b: [bomb.planted, bomb.exploded, bomb.progress, bomb.defuser ? r.units.indexOf(bomb.defuser) : -1],
    u: r.units.map(u => [u.x, u.y, u.z, u.face, u.clip || 'idle', u.hp, u.unarmed ? null : u.primary || u.pistol || null, u.blind > 0, !!u.defusing]) });
  for (const g of flying) if (!g.rec) r.nades.push(g.rec = { t: t - g.t, type: g.type, from: g.from, to: g.to, flight: g.flight, pop: g.pop, arc: g.arc });
  for (const [kind, list, r0, life] of [['smoke', smokes, tune.smoke_radius, tune.smoke_duration], ['fire', fires, tune.fire_radius, tune.fire_duration]]) for (const a of list) {
    if (!a.rec) r.areas.push(a.rec = { t: t - a.t, kind, x: a.x, y: a.y, z: a.z, r: r0, end: t - a.t + life });
    a.rec.last = t;
  }
  for (const d of drops) { if (!d.rec) r.drops.push(d.rec = { t, m: d.m, last: t }); d.rec.last = t; }
}
/** A shot from a to b (where it went), for the tracer and the sound. */
function recShot(u, a, b, hit) { const r = REPLAY.rec; if (r) r.shots.push({ t: state.t, u: r.units.indexOf(u), gun: weaponOf(u).id, a, b: { x: b.x, y: b.y, z: b.z }, hit }); }
/** A fighter has just fallen (his orders and his place are still as they were): what a player would want to know about it. */
function recDeath(e, by, what, head) {
  const r = REPLAY.rec; if (!r) return; const foe = by && by !== e && by.side !== e.side ? by : null, was = r.frames[Math.max(0, r.frames.length - 1 - Math.round(3 / tune.replay_rate))];
  const d = foe ? farFrom(e, foe) : 0, turn = foe ? Math.abs(Math.atan2(Math.sin(Math.atan2(foe.x - e.x, foe.z - e.z) - e.face), Math.cos(Math.atan2(foe.x - e.x, foe.z - e.z) - e.face))) : 0;
  r.deaths.push({ t: state.t, who: r.units.indexOf(e), by: foe ? r.units.indexOf(foe) : -1, side: e.side, what, head: !!head, at: { x: e.x, y: e.y, z: e.z }, from: foe && { x: foe.x, y: foe.y, z: foe.z }, dist: d,
    hp: was ? was.u[r.units.indexOf(e)][5] : 100, gun: e.unarmed ? null : weaponOf(e).id, foeGun: foe ? weaponOf(foe).id : null,
    blind: e.blind > 0, smoke: !!inSmoke(e), defusing: !!e.defusing, planting: !!e.planting, busy: e.busy > 0, ran: state.t - e.movedT < 0.25 && e.gait === 'run', foeStood: !!foe && state.t - foe.movedT > 0.6,
    back: turn > 1.9, shotBack: state.t - e.lastShot < 1.5, against: foe ? units.filter(q => q.alive && q.side === foe.side && farFrom(q, e) < tune.sight_range && los(eye(q), eye(e))).length : 0,
    left: units.filter(q => q.alive && q.side === e.side && q !== e).length, foes: units.filter(q => q.alive && q.side !== e.side).length });
}

// ---- The moments that decided the round ----------------------------------------------------------
const secs = n => (Math.round(n * 10) / 10).toLocaleString('ru-RU'), clockText = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const between = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
/** Why this fighter fell, in one or two short sentences: the most telling facts first. run: everyone the same enemy took in a row. */
function deathWhy(d, trade, run) {
  const r = REPLAY.rec, by = d.by >= 0 && r.units[d.by].name, out = [], place = `«${placeName(d.at)}»`;
  if (d.what === tr('Заряд')) return tr`Его накрыло взрывом бомбы у места ${place}.`;
  if (run.length > 1 && by) { const s = run[run.length - 1].t - d.t; return tr`${by}${d.foeGun ? tr(' с оружием ') + W(d.foeGun).name : ''} снял их по одному${s >= 0.5 ? tr` за ${secs(s)} с` : ''}, первого у места ${place}. ${trade ? tr('Потом его разменяли.') : tr('Размена не было.')}`; }
  if (d.what === tr('Огонь')) out.push(tr`Сгорел в огне у места ${place}`);
  else if (d.what === 'HE') out.push(tr`Погиб от осколочной гранаты у места ${place}`);
  else if (by) out.push(tr`${by} попал ${d.head ? tr('в голову ') : ''}с ${Math.max(1, Math.round(d.dist))} м${d.foeGun ? ', ' + W(d.foeGun).name : ''}. Место: ${place}`);
  const why = d.defusing ? tr('Он обезвреживал бомбу, и его никто не прикрыл') : d.planting ? tr('Он ставил бомбу, и его никто не прикрыл') : d.blind ? tr('Он был ослеплён') : d.what === tr('Огонь') || d.what === 'HE' ? (d.hp < 60 ? tr`Перед этим у него оставалось ${d.hp} здоровья` : '') :
    d.against > 1 ? tr`Он вышел один против ${d.against === 2 ? tr('двоих') : d.against === 3 ? tr('троих') : d.against === 4 ? tr('четверых') : tr('пятерых')}` : d.back ? tr('Стреляли сбоку или в спину, он не успел развернуться') : d.busy ? tr('У него были заняты руки') : d.hp < 50 ? tr`Он вышел раненым: ${d.hp} здоровья` :
    d.ran && d.foeStood ? tr('Он бежал, а враг стоял и ждал') : d.smoke ? tr('Он стоял в дыму и увидел врага позже') : d.gun && d.foeGun && W(d.foeGun).price - W(d.gun).price >= tune.replay_gun_gap ? tr`Его оружие слабее: ${W(d.gun).name}` : !d.shotBack ? tr('Враг выстрелил раньше') : tr('Он ответил, но проиграл перестрелку');
  if (why) out.push(why); if (by) out.push(trade ? tr`Разменяли через ${secs(trade.t - d.t)} с` : tr('Размена не было'));
  return out.join('. ') + '.';
}
/** Up to three moments that cost the losing side the round, in order of time: {t, t0, t1, at, sep, who, by, title, text}. own: the player at the screen lost. */
function findMoments(loser, own) {
  const r = REPLAY.rec, foe = own ? '' : tr(' врага'), name = k => r.units[k].name, res = state.result, all = [], lost = r.deaths.filter(d => d.side === loser), used = new Set();
  const tradeOf = d => r.deaths.find(k => k.who === d.by && k.t > d.t && k.t - d.t < tune.replay_trade);
  const one = (list, title, w) => { const d = list[0], z = list[list.length - 1], from = d.from || d.at, mid = { x: (d.at.x + from.x) / 2, y: (d.at.y + from.y) / 2, z: (d.at.z + from.z) / 2 };
    all.push({ t: d.t, t1: z.t, at: mid, sep: farFrom(d.at, from), who: list.map(q => q.who), by: d.by, title, text: deathWhy(d, tradeOf(z), list), w }); };
  lost.forEach((d, i) => {
    if (used.has(d) || d.what === tr('Заряд')) return; const run = [d]; for (const q of lost.slice(i + 1)) if (q.by >= 0 && q.by === d.by && q.t - run[run.length - 1].t < tune.replay_combo) run.push(q);
    run.forEach(q => used.add(q)); const last = run[run.length - 1], even = d.left + 1 >= d.foes && last.left < last.foes, w = (i === 0 ? 2 : 0) + (run.length - 1) * 2.5 + (d.defusing ? 4 : 0) + (tradeOf(d) ? 0 : 1) + (even ? 1.5 : 0) + (last.left === 0 ? 1.2 : 0) + (d.back || d.blind ? 0.5 : 0);
    one(run, run.length > 1 ? tr`${run.length === 2 ? tr('Двое') : run.length === 3 ? tr('Трое') : tr('Четверо')}${foe} подряд: ${run.map(q => name(q.who)).join(', ')}` : d.defusing ? tr`Сорвали обезвреживание: ${name(d.who)}` : i === 0 ? tr`Первая потеря${foe}: ${name(d.who)}` : last.left === 0 ? tr`Последний боец${foe}: ${name(d.who)}` : even ? tr`${own ? tr('Остались в меньшинстве') : tr('Враг в меньшинстве')}: ${name(d.who)}, ${d.left} против ${d.foes}` : tr`Потеря${foe}: ${name(d.who)}, осталось ${d.left}`, w);
  });
  if (res.how === 'obj') { // the bomb decided it
    const alive = r.units.map((u, k) => k).filter(k => r.units[k].side === loser && !r.deaths.some(d => d.who === k && d.what !== tr('Заряд'))), dist = k => farFrom(r.units[k], bomb), near = [...alive].sort((a, b) => dist(a) - dist(b))[0];
    const left = alive.length ? tr`Живых оставалось ${alive.length}, ближе всех ${name(near)}: ${Math.round(dist(near))} м до бомбы.` : '', at = { x: bomb.x, y: bomb.y, z: bomb.z };
    if (res.winner === 'atk' && bomb.planted) all.push({ t: r.end, t0: Math.max(0, r.end - defuseTime()), t1: r.end, at, sep: 12, who: [], by: -1, title: own ? tr('Бомбу обезвредили') : tr('Бомба обезврежена'), text: tr`Обезвреживание заняло ${secs(defuseTime())} с, и ему не помешали. ${left}`, w: 6 });
    else if (res.winner === 'atk') all.push({ t: r.end, t1: r.end, at, sep: 12, who: [], by: -1, title: tr('Бомбу не заложили'), text: tr`За ${tune.round_time} с до бомбы никто не добрался. ${left}`, w: 6 });
    else { const best = Math.max(...r.frames.map(f => f.b[2])); all.push({ t: r.end, t1: r.end, at, sep: 16, who: [], by: -1, title: tr('Не хватило времени'), text: `${best > 0.5 ? tr`Обезвреживание прервали на ${secs(best)} с из ${secs(defuseTime())}. ` : tr('Обезвредить бомбу никто не начал. ')}${left}`, w: 6 }); }
  }
  return all.sort((a, b) => b.w - a.w).slice(0, tune.replay_moments).sort((a, b) => a.t - b.t);
}
/** Whose loss the moments explain, and the heading over them. */
function whyTitle() {
  const lose = state.result.winner === 'atk' ? 'def' : 'atk'; if (match.mode === 'hotseat') return tr`Почему проиграла ${SIDE_NAME[lose].toLowerCase()}`;
  return sideOwner(lose) === my() ? tr('Почему проиграли') : tr('Почему выиграли');
}
const moments = () => { const r = REPLAY.rec; if (!r || !state.result) return []; const lose = state.result.winner === 'atk' ? 'def' : 'atk'; return r.moments ||= findMoments(lose, match.mode === 'hotseat' || sideOwner(lose) === my()); };
/** The block on the results screen: three moments to press and the whole round once more. */
function whyHTML() {
  const list = moments(); if (!REPLAY.rec) return '';
  return `<div class="why"><h3>${whyTitle()}</h3>${list.map((m, k) => `<button data-moment="${k}"><i>${clockText(m.t)}</i><span><b>${esc(m.title)}</b><small>${esc(m.text)}</small></span></button>`).join('')}</div>`;
}

// ---- Playing it back -------------------------------------------------------------------------------
const replayGfx = () => REPLAY.gfx || scene3.add(REPLAY.gfx = new THREE.Group()) && REPLAY.gfx;
/** Open the replay: the whole round, or moment k with the camera flying there. */
function replayOn(k = -1) {
  if (!REPLAY.rec || scene !== 'results') return;
  if (!REPLAY.on) {
    REPLAY.on = true; REPLAY.speed = 1; $('#toast').hidden = true; for (const s of smokes) s.m.visible = false; for (const f of fires) f.m.visible = false; for (const g of flying) g.m.visible = false; reviewGfx.visible = false;
    for (const u of REPLAY.rec.units) { u.gunWas = u.view.gunOf; u.view.gunOf = () => u.shownGun; }
    for (const d of REPLAY.rec.drops) { d.wasIn = d.m.parent === scene3; if (!d.wasIn) scene3.add(d.m); d.was = d.m.visible; }
    $('#overlay').hidden = true; document.body.classList.add('replaying'); $('#replay').hidden = false; $('#replay').innerHTML = replayHTML(); 
  }
  if (k < 0) { REPLAY.moment = -1; REPLAY.stopAt = Infinity; replaySeek(0); REPLAY.playing = REPLAY.follow = true; REPLAY.fly = null; replayBar(); frameMap(); } else replayMoment(k);
}
/** Fly to moment k and show it from a few seconds before. */
function replayMoment(k) {
  const m = moments()[k]; if (!m) return; REPLAY.moment = k; REPLAY.follow = false; REPLAY.stopAt = Math.min(REPLAY.rec.end, m.t1 + tune.replay_tail);
  replaySeek(Math.max(0, (m.t0 === undefined ? m.t : m.t0) - tune.replay_lead)); REPLAY.playing = true; replayBar();
  applyView(); const H = Math.max(tune.replay_height, fitDist(m.sep + 14, m.sep + 14)), at = new THREE.Vector3(m.at.x, m.at.y, m.at.z); REPLAY.fly = { at, cam: at.clone().addScaledVector(camOff, H / 55) };
}
/** Close the replay and put everything back as the round left it. */
function replayOff() {
  if (!REPLAY.on) return; replaySeek(REPLAY.rec.end); REPLAY.on = REPLAY.playing = REPLAY.follow = false; REPLAY.fly = null;
  for (const u of REPLAY.rec.units) u.view.gunOf = u.gunWas; for (const d of REPLAY.rec.drops) { d.m.visible = d.was; if (!d.wasIn) scene3.remove(d.m); }
  const g = replayGfx(); for (const c of [...g.children]) g.remove(c); REPLAY.rings = null; for (const n of REPLAY.rec.nades) n.m = null; for (const a of REPLAY.rec.areas) a.m = null;
  reviewGfx.visible = true; document.body.classList.remove('replaying'); $('#replay').hidden = true; $('#feed').innerHTML = '';
}
/** From the replay back to the results. */
function replayBack() { replayOff(); frameMap(); showResults(); renderFeed(); }
/** Jump to second t: everything is set as it was then. */
function replaySeek(t) {
  const r = REPLAY.rec; REPLAY.t = state.t = Math.max(0, Math.min(r.end, t)); t = REPLAY.t; FX.clear(); for (const q of tracers) { scene3.remove(q.m); q.m.geometry.dispose(); } tracers.length = 0; for (const b of booms) scene3.remove(b.m); booms.length = 0;
  for (const a of r.areas) { a.shown = false; if (t > a.t && t < a.last + tune.replay_rate) replayArea(a, a.end - t); }
  if (FX.on && r.areas.some(a => a.shown)) for (let i = 0; i < 13; i++) FX.update(0.1); // the clouds have already rolled out
  replayPose(0);
}
/** Light the smoke or the fire of a recorded patch for another `left` seconds. */
function replayArea(a, left) { a.shown = true; if (a.kind === 'smoke') FX.smoke(a.x, a.y, a.z, a.r, left + 1.3); else a.fx = FX.fire(a.x, a.y, a.z, a.r, left + 1.3); }
/** Show the fighters, the bomb and the things on the map as they were at REPLAY.t; dt moves their legs on. */
function replayPose(dt) {
  const r = REPLAY.rec, t = REPLAY.t, F = r.frames; let i = Math.min(F.length - 1, Math.max(0, REPLAY.i || 0)); while (i > 0 && F[i].t > t) i--; while (i < F.length - 1 && F[i + 1].t <= t) i++; REPLAY.i = i;
  const a = F[i], b = F[Math.min(F.length - 1, i + 1)], span = b.t - a.t, k = span > 0 ? Math.min(1, (t - a.t) / span) : 0;
  r.units.forEach((u, n) => {
    const A = a.u[n], B = b.u[n], v = u.view, dead = r.deaths.find(d => d.who === n && t >= d.t), turn = Math.atan2(Math.sin(B[3] - A[3]), Math.cos(B[3] - A[3])), mx = B[0] - A[0], mz = B[2] - A[2];
    u.x = A[0] + mx * k; u.y = A[1] + (B[1] - A[1]) * k; u.z = A[2] + mz * k; u.face = A[3] + turn * k; if (k === 0) [u.x, u.y, u.z, u.face] = A;
    u.alive = !dead; u.hp = dead ? 0 : A[5]; u.blind = A[7] ? 1 : 0; u.defusing = !dead && A[8]; u.clip = A[4]; u.shownGun = A[6]; u.seen = true;
    v.wrap.visible = true; v.wrap.position.set(u.x, u.y, u.z); v.wrap.rotation.y = u.face; v.ring.visible = !dead;
    if (dead) { u.deathT = Math.min(1, (t - dead.t) * 2.5); markBody(u); play(v, 'idle', 0.1, 0); } else {
      u.deathT = 0; if (v.body_x) { v.body_x.removeFromParent(); v.body_x = null; }
      const run = u.clip === 'run', legs = run || /walk/.test(u.clip), pace = span > 0 ? Math.hypot(mx, mz) / span : 0; play(v, u.clip, dt ? 0.18 : 0, legs ? Math.max(0.6, Math.min(1.6, pace / (tune.knife_speed * 0.9 * (run ? 1 : tune.walk_ratio)))) : 1);
    }
    v.body.rotation.x = -Math.PI / 2 * u.deathT; v.body.position.y = 0.15 * u.deathT; v.mixer.update(dead ? 0 : dt); drawLabel(u);
  });
  [bomb.planted, bomb.exploded, bomb.progress] = a.b; bomb.defuser = a.b[3] >= 0 ? r.units[a.b[3]] : null;
  const g = replayGfx();
  for (const n of r.nades) { const age = t - n.t, live = age >= 0 && age < n.pop; if (live && !n.m) g.add(n.m = nadeMesh(n.type)); if (!n.m) continue; n.m.visible = live; if (!live) continue;
    const s = Math.min(1, age / n.flight); n.m.position.set(n.from.x + (n.to.x - n.from.x) * s, n.from.y + (n.to.y + 0.15 - n.from.y) * s + Math.sin(Math.PI * s) * n.arc, n.from.z + (n.to.z - n.from.z) * s); if (n.m.userData.model) n.m.rotation.x = Math.PI / 2 + s * Math.PI * 4; }
  for (const q of r.areas) { const live = t >= q.t && t < q.last + tune.replay_rate; if (live && !q.m) g.add(q.m = areaMesh(q)); if (q.m) q.m.visible = live; if (!live && q.shown) { q.shown = false; if (q.fx) FX.douse(q.fx); } }
  for (const d of r.drops) d.m.visible = t >= d.t && t <= d.last + tune.replay_rate * 1.5;
  replayMarks(); drawBodies(t);
}
/** The patch on the ground under a smoke or a fire; without the particles also the cloud itself. */
function areaMesh(a) {
  const g = new THREE.Group(), smoke = a.kind === 'smoke'; g.position.set(a.x, a.y + 0.07, a.z);
  if (!smoke) { const m = new THREE.Mesh(new THREE.CircleGeometry(a.r, 32), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.35, depthWrite: false })); m.rotation.x = -Math.PI / 2; g.add(m); }
  else if (!FX.on) { const m = new THREE.Mesh(new THREE.SphereGeometry(a.r, 20, 12, 0, 7, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, transparent: true, opacity: 0.75, depthWrite: false })); m.scale.y = 0.55; g.add(m); }
  return g;
}
/** In a moment: a red ring under whoever fell, a yellow one under the one who did it, and the line of the shot. */
function replayMarks() {
  const g = replayGfx(), r = REPLAY.rec, m = moments()[REPLAY.moment];
  if (REPLAY.rings && REPLAY.rings.m !== m) { for (const o of REPLAY.rings.list) { g.remove(o.o); o.o.geometry.dispose(); } REPLAY.rings = null; } if (!m) return;
  if (!REPLAY.rings) { const list = [...m.who.map(k => [k, 0xff3a2a]), ...(m.by >= 0 ? [[m.by, 0xffd23a]] : [])].map(([k, c]) => { const o = ringMesh(1.15, c, 0.22, 0.95); o.material.depthTest = false; o.renderOrder = 7; g.add(o); return { o, k }; });
    for (const d of r.deaths) if (d.from && m.who.includes(d.who) && d.by === m.by) { const o = lineMesh([d.from, d.at], '#ffd23a', false, 1.2); g.add(o); list.push({ o, t: d.t }); } REPLAY.rings = { m, list }; }
  for (const q of REPLAY.rings.list) if (q.k !== undefined) { const u = r.units[q.k]; q.o.position.set(u.x, u.y + 0.08, u.z); } else q.o.visible = REPLAY.t >= q.t;
}
/** The whole round: keep everyone still standing in the picture, until the player moves the camera himself. */
function replayFollow(dt) {
  const u = REPLAY.rec.units.filter(q => q.alive); if (!u.length) return; const X = u.map(q => q.x), Z = u.map(q => q.z), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
  const H = Math.max(tune.replay_height * 1.5, fitDist(x1 - x0 + 12, z1 - z0 + 16)), k = Math.min(1, dt * 1.5), at = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2); controls.target.lerp(at, k); cam.position.lerp(at.clone().addScaledVector(camOff, H / 55), k);
}
/** One step of the results screen while the replay is open. */
function replayStep(dt) {
  const r = REPLAY.rec;
  if (REPLAY.fly) { const k = Math.min(1, dt * tune.replay_fly); controls.target.lerp(REPLAY.fly.at, k); cam.position.lerp(REPLAY.fly.cam, k); if (cam.position.distanceTo(REPLAY.fly.cam) < 0.1) REPLAY.fly = null; }
  if (REPLAY.follow && REPLAY.playing) replayFollow(dt); let sd = 0;
  if (REPLAY.playing) {
    const m = moments()[REPLAY.moment], slow = m && m.who.length && REPLAY.t > m.t - 0.8 && REPLAY.t < m.t1 + 0.4 ? tune.replay_slow : 1, from = REPLAY.t; sd = dt * REPLAY.speed * slow;
    const to = Math.min(r.end, REPLAY.stopAt, from + sd); REPLAY.t = state.t = to; const now = t => t > from && t <= to;
    for (const s of r.shots) if (now(s.t)) { const u = r.units[s.u]; addTracer(s.a, s.b, u.side === 'atk' ? 0x9cc8ff : 0xffc070); if (FX.on) FX.shot(s.a, s.b, !s.hit); shotSound(W(s.gun), u); }
    for (const d of r.deaths) if (now(d.t)) { if (d.head) headSound(r.units[d.who]); deathSound(r.units[d.who]); }
    for (const n of r.nades) { if (now(n.t)) blastSound('throw', n.from); if (now(n.t + n.pop)) { const p = n.to; if (n.type === 'flash') { if (FX.on) FX.flash(p.x, p.y + 0.3, p.z); else addBoom({ x: p.x, y: p.y + 0.3, z: p.z }, 0xffffff, 2.4, 0.35); blastSound('flash', p); } else if (n.type === 'he') { if (FX.on) FX.blast(p.x, p.y + 0.3, p.z, 1, tune.he_radius); else addBoom({ x: p.x, y: p.y + 0.3, z: p.z }, 0xff7a2a, 3.2, 0.5); blastSound('he', p); } } }
    for (const a of r.areas) if (now(a.t)) { replayArea(a, a.end - a.t - 1.3); blastSound(a.kind, a); }
    if (now(r.end) && r.frames[r.frames.length - 1].b[1]) { if (FX.on) FX.blast(bomb.x, bomb.y + 0.3, bomb.z, 4, tune.bomb_kill_radius); else addBoom({ x: bomb.x, y: bomb.y, z: bomb.z }, 0xffa040, tune.bomb_kill_radius * 0.6, 1.2); blastSound('bomb', bomb); }
    if (to >= Math.min(r.end, REPLAY.stopAt)) { REPLAY.playing = false; REPLAY.stopAt = Infinity; }
  }
  replayPose(sd); drawFx(REPLAY.playing || sd ? sd : REPLAY.t >= r.end ? dt : 0);
  REPLAY.uiT -= dt; if (REPLAY.uiT <= 0) { REPLAY.uiT = 0.1; replayBar(); }
}
const SPEEDS = [0.5, 1, 2];
/** The bar under the replay; its moving parts are refreshed by replayBar, so a finger on the timeline is never cut off. */
function replayHTML() {
  const r = REPLAY.rec, pc = t => (t / r.end * 100).toFixed(2) + '%';
  return tr`<div class="rtext"></div><div class="rline"><button data-rplay aria-label="Пауза"></button><div class="rtrack"><input type="range" min="0" max="${r.end.toFixed(2)}" step="0.05" value="0" aria-label="Время раунда">${r.deaths.map(d => `<i class="${d.side}" style="left:${pc(d.t)}"></i>`).join('')}</div><span class="rtime"></span></div>
    <div class="rbtns">${moments().map((m, k) => tr`<button data-moment="${k}" title="${esc(m.title)}">Момент ${k + 1}<small>${clockText(m.t)}</small></button>`).join('')}<button data-replay title="Весь раунд с начала">Весь раунд</button><span class="seg">${SPEEDS.map(s => `<button data-rspeed="${s}">×${String(s).replace('.', ',')}</button>`).join('')}</span><button data-rback>К итогам</button></div>`;
}
/** Refresh the time, the pressed buttons, the words of the moment, the row of fighters and the feed. */
function replayBar() {
  const el = $('#replay'), m = moments()[REPLAY.moment], inp = el.querySelector('input'); if (!inp) return;
  const b = el.querySelector('[data-rplay]'), icon = REPLAY.playing ? '❚❚' : '▶'; if (b.textContent !== icon) { b.textContent = icon; b.setAttribute('aria-label', REPLAY.playing ? tr('Пауза') : tr('Играть')); }
  if (document.activeElement !== inp || REPLAY.playing) inp.value = REPLAY.t; inp.style.setProperty('--p', REPLAY.t / REPLAY.rec.end * 100 + '%'); setHTML(el.querySelector('.rtime'), `${clockText(REPLAY.t)}<small> / ${clockText(REPLAY.rec.end)}</small>`);
  setHTML(el.querySelector('.rtext'), m ? `<b>${esc(m.title)}</b> ${esc(m.text)}` : tr('<b>Весь раунд.</b> Видно обе команды. Крестики на шкале — потери: синие у атаки, оранжевые у защиты.'));
  el.querySelectorAll('[data-moment]').forEach(q => q.setAttribute('aria-pressed', +q.dataset.moment === REPLAY.moment)); el.querySelectorAll('[data-rspeed]').forEach(q => q.setAttribute('aria-pressed', +q.dataset.rspeed === REPLAY.speed)); el.querySelector('[data-replay]').setAttribute('aria-pressed', REPLAY.moment < 0);
  drawSquads(true, true); setHTML($('#timer'), tr`<small>повтор</small>${clockText(REPLAY.t)}`); $('#timer').className = ''; renderFeed(REPLAY.t);
}
/** A press on one of the replay's buttons; true when it was one. */
function replayClick(d) {
  if (d.moment !== undefined) { REPLAY.on ? replayMoment(+d.moment) : replayOn(+d.moment); return true; }
  if ('replay' in d) { replayOn(-1); return true; }
  if ('rplay' in d) { if (!REPLAY.playing && REPLAY.t >= REPLAY.rec.end) { REPLAY.moment = -1; replaySeek(0); } REPLAY.playing = !REPLAY.playing; replayBar(); return true; }
  if (d.rspeed) { REPLAY.speed = +d.rspeed; replayBar(); return true; }
  if ('rback' in d) { replayBack(); return true; }
  return false;
}
document.addEventListener('input', e => { if (!REPLAY.on || !e.target.closest('#replay')) return; REPLAY.playing = false; REPLAY.stopAt = Infinity; replaySeek(+e.target.value); replayBar(); });
