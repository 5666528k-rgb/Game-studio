'use strict';
// Запуск: сцены, матч по сети, цикл игры, window.game для проверок, загрузка.
// ---- Listeners that reach into every file: they start here, after the last file has loaded, because an event may come between two files ----
addEventListener('resize', resize);
addEventListener('keydown', e => {
  startAudio();
  if (MENU.on) { menuKey(e); return; }
  if (e.target && /INPUT|SELECT/.test(e.target.tagName)) return;
  if (!e.repeat) { down.add(e.code); hit.add(e.code); }
  if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'Tab' && !e.repeat) showStats(true);
});
addEventListener('keyup', e => { down.delete(e.code); if (e.code === 'Tab') showStats(false); });
addEventListener('pointerdown', () => startAudio());
document.addEventListener('gesturestart', e => e.preventDefault()); // iOS: a pinch zooms the map, never the page
document.addEventListener('dragstart', e => e.preventDefault()); // a picture inside a button must not start the browser's own drag
addEventListener('blur', () => { down.clear(); if (statsOpen) showStats(false); });

// ---- Scenes ----------------------------------------------------------------------------------
/** A new round's planning: the bot plans at once, each human in turn (behind the curtain in hotseat). */
function goPlan() {
  scene = 'plan'; state.phase = 'plan'; planStep = 'buy'; wpick = -1; panelOpen = true; $('#overlay').hidden = true; setHTML($('#feed'), '');
  FX.clear(); for (const s of smokes) scene3.remove(s.m); smokes.length = 0; for (const f of fires) scene3.remove(f.m); fires.length = 0; for (const g of flying) scene3.remove(g.m); flying.length = 0; clearDrops();
  clearReview(); overlay.visible = spawnSheet.visible = true;
  for (const z of MAPDATA.zones) { zoneMeshes[z.id].visible = false; zoneMeshes[z.id].label.visible = false; } // the person's rule (2026-12-17 23:55): zones are not drawn; the place is picked on the card or by dragging onto the map
  placeHens();
  if (match.learn) learnRound();
  for (const p of match.players) dealBuffs(p);
  for (const p of match.players) if (!p.human) botPlan(p);
  match.queue = match.mode === 'net' ? [match.mine] : match.players.filter(p => p.human).map(p => p.k);
  nextPlanner();
}
function nextPlanner() {
  showDossier(false);
  const k = match.queue.shift(); if (k === undefined) return match.mode === 'net' ? netPlanned() : goPlay();
  const p = match.players[k]; state.planner = k; state.side = p.side; state.fighters = p.squad; sel = 0; wpick = -1; planStep = p.buff || !p.hand.length ? 'roles' : 'buff'; draftPick = null; panelOpen = true;
  state.planLeft = tune.freeze_time || Infinity; state.planT = 0; state.foeReady = match.mode === 'hotseat' && match.queue.length === 0 && match.players.every(q => q.human);
  state.botReadyAt = match.players.some(q => !q.human) ? tune.bot_ready_min + fxr() * Math.max(0, tune.bot_ready_max - tune.bot_ready_min) : null;
  slotGfx.visible = false; planUnits(); drawPlan();
  if (match.mode === 'hotseat') showCurtain(p); else openPlan();
}
/** Hotseat privacy curtain (ТЗ 4): the next player opens the plan himself, the other looks away. */
function showCurtain(p) {
  scene = 'curtain'; $('#ui').hidden = true; $('#topbar').hidden = true; $('#dock').hidden = true; $('#buy').hidden = true; $('#wpop').hidden = true; $('#draft').hidden = true;
  $('#obox').innerHTML = tr`<div class="side-mark" style="background:${p.side === 'atk' ? 'var(--blue)' : 'var(--orange)'}">${SIDE_NAME[p.side].toUpperCase()}</div>
    <h1>Ход: ${esc(p.name)}</h1><p>Счёт ${match.players[0].score} : ${match.players[1].score}, раунд ${match.round + 1} из ${matchRounds()}. Второй игрок, отвернитесь.</p>
    <div class="row"><button class="go" data-open>Открыть план (Enter)</button></div>`;
  $('#overlay').className = 'curtain'; $('#overlay').hidden = false;
}
// ---- The duel over the network (net.js carries the messages) ----
const NET_PLAN = ['weapon', 'armor', 'util', 'utilTarget', 'nadeSet', 'nadeFrom', 'nadeTime', 'stance', 'zone', 'slot', 'fall', 'gift', 'own'];
const netVer = () => { let h = 7; for (const c of JSON.stringify([CONFIG, BUFFS, ARMORY, 'cards1', 'routes4', 'buy1'])) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
/** The enemy's fighters wear his side's colours, not the colours of the person's own squad. */
function netColours() { for (const p of match.players) { p.name = p === my() ? tr('Вы') : tr('Соперник'); if (p !== my()) p.squad.forEach((f, i) => f.color = (p.side === 'atk' ? TEAM_COL : DEF_COL)[i]); } }
const netGame = {
  start(seed, mine, ver) {
    if (ver !== netVer()) return netStop(tr('У соперника другая версия игры. Обновите страницу на обоих устройствах.'));
    newMatch('hotseat', 'atk', seed); Object.assign(match, { mode: 'net', spectate: false, mine }); state.planner = mine;
    my().cards = CARDS.squad(club).map(c => ({ ...c })); foeOf(my()).cards = CARDS.AWAY.map(id => ({ ...CARDS.byId(id) })); match.players.forEach(seatCards); // the rival's real five are known with his first plan
    netColours(); $('#overlay').hidden = true; $('#overlay').className = ''; goPlan();
  },
  plan(r) { if (scene === 'wait' && r === match.round) netPlanned(); },
  obey,
  mark() { let h = 17; for (const u of units) for (const v of [u.x, u.z, u.hp, u.alive ? 1 : 0]) h = (h * 31 + Math.round(v * 1e6)) | 0; return (h * 31 + seed) | 0; },
  gone() { if (match && match.mode === 'net' && match.over) return; netStop(tr('Соперник вышел из игры.')); },
  broken(r, t) { events.push({ type: 'net_broken', r, t }); netStop(tr('Бой на двух устройствах разошёлся, матч остановлен.')); },
};
function netStop(why) { toTitle(); closeMenu(); NET.leave(); scene = 'wait'; $('#obox').innerHTML = tr`<h1>${esc(why)}</h1><div class="row"><button class="go" data-menu>В меню</button></div>`; $('#overlay').className = 'curtain'; $('#overlay').hidden = false; }
function netWait(html) { closeMenu(); scene = 'wait'; for (const q of ['#ui', '#topbar', '#dock', '#buy', '#wpop', '#draft']) $(q).hidden = true; $('#obox').innerHTML = html; $('#overlay').className = 'curtain'; $('#overlay').hidden = false; }
/** Ask for the code of a friend's room. */
function netAskCode() { netWait(tr('<h1>Код комнаты</h1><p><input id="ncode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24"></p><div class="row"><button class="go" data-net="go">Войти</button><button data-menu>В меню</button></div>')); $('#ncode').focus(); }
/** Open a room, or come into one by its code. */
async function netOpen(code) {
  netWait(tr('<h1>Соединяю…</h1>'));
  try {
    const l = await NET.open(code, netGame, netVer(), rollSeed()); if (!l || match && match.mode === 'net') return;
    if (code) return netWait(tr('<h1>Вошли. Ждём начала…</h1><div class="row"><button data-menu>В меню</button></div>'));
    netWait(tr`<h1>Комната ${esc(l.code)}</h1><p>Отправьте сопернику код или ссылку. Матч начнётся, когда он войдёт. Вы начинаете за атаку.</p><div class="row"><button class="go" data-netlink>Скопировать ссылку</button><button data-menu>В меню</button></div>`);
  } catch (e) { netStop(tr('Не получилось соединиться: ') + (e.message || e.code || tr('нет связи'))); }
}
/** This device's plan is ready: send it, and start as soon as the other one is here. */
function netPlanned() {
  const p = my(), r = match.round;
  if (match.sentPlan !== r) { match.sentPlan = r; NET.sendPlan(r, { buff: p.buff, haz: p.haz, cards: p.cards.map(CARDS.check), squad: p.squad.map(f => Object.fromEntries(NET_PLAN.map(k => [k, f[k]]))) }); }
  const d = NET.planOf(r); if (!d) return netWait(tr('<h1>План готов</h1><p>Ждём, когда соперник закончит свой.</p><div class="row"><button data-menu>Выйти из матча</button></div>'));
  if (!netTake(foeOf(p), d)) return netStop(tr('От соперника пришёл непонятный план, матч остановлен.'));
  NET.begin(r); goPlay();
}
/** Put the other player's plan into his squad; false when it breaks the rules of the shop or holds something unknown. */
function netTake(p, d) {
  const gun = id => typeof id === 'string' && !!W(id) && W(id).id === id, atk = p.side === 'atk';
  if (!d || !d.buff || !BUFF(d.buff.id) || !Array.isArray(d.squad) || d.squad.length !== 5) return false;
  if (!p.seated) { const five = Array.isArray(d.cards) && d.cards.length === 5 ? d.cards.map(CARDS.check) : []; if (five.length !== 5 || !five.every(Boolean)) return false; p.cards = five; p.seated = true; seatCards(p); } // his players come with his first plan and stay for the match
  const pick = BUFF(d.buff.id).pick; if (pick && !aFighter(d.buff.f) || !p.hand.includes(d.buff.id) || !takeBuff(p, d.buff.id, pick ? d.buff.f : null)) return false;
  if (!HAZARDS.some(q => q[0] === d.haz)) return false; p.haz = d.haz;
  const had = p.squad.map(f => JSON.stringify([f.own.weapon])).sort().join();
  for (const [i, f] of p.squad.entries()) { const q = d.squad[i]; if (!q || !q.own || !gun(q.weapon) || !gun(q.own.weapon) || ![0, 1].includes(q.armor) || atk && !MAPDATA.zones.some(z => z.id === q.zone) || !atk && !slots.some(s => s.name === q.slot)) return false;
    for (const k of NET_PLAN) f[k] = q[k];
    { const at = f.utilTarget || {}, set = f.nadeSet || {}, ok = t => !!at[t] && [at[t].x, at[t].y, at[t].z].every(Number.isFinite); f.nadeSet = Object.fromEntries(NADES.map(t => [t, !!set[t] && ok(t)])); f.utilTarget = Object.fromEntries(NADES.map(t => [t, ok(t) ? { x: at[t].x, y: at[t].y, z: at[t].z } : null])); const pin = f.nadeFrom || {}; f.nadeFrom = Object.fromEntries(NADES.map(t => [t, pin[t] && [pin[t].x, pin[t].y, pin[t].z].every(Number.isFinite) ? { x: pin[t].x, y: pin[t].y, z: pin[t].z } : null])); const sec = f.nadeTime || {}; f.nadeTime = Object.fromEntries(NADES.map(t => [t, Number.isFinite(sec[t]) && sec[t] >= tune.nade_time_min && sec[t] <= tune.nade_time_max ? sec[t] : null])); } if (q.gift && !gun(q.gift.weapon)) return false; }
  return p.squad.map(f => JSON.stringify([f.own.weapon])).sort().join() === had && spentOf(p) <= p.bank && new Set(p.squad.map(f => f.slot).filter(Boolean)).size === (atk ? 0 : 5);
}
function openPlan() { scene = 'plan'; $('#overlay').hidden = true; $('#overlay').className = ''; showStep(); }
/** The buy screen (the person's rule, 2026-12-21): a screen of its own before the plan, the camera close on the squad at its start. */
/** frame: set the camera on the squad (a new round, the cards are over). From the purchase to the plan and back the player's own view stays. */
function showStep(frame = true) {
  const buy = planStep !== 'plan'; // the cards open over the same close view of the squad
  slotGfx.visible = true; planGfx.visible = !buy; qGfx.visible = !buy;
  wpick = -1; gunFor = -1;
  drawPlan(); buildUI(); squadLook(buy); if (frame) frameSquad();
}
function goPlay() {
  const p1 = my(); state.planner = p1.k; state.side = p1.side; state.fighters = p1.squad;
  panelOpen = false; wpick = -1; updateFire(0); squadLook(false);
  pull = { t: 0, k: 0, from: cam.position.clone(), target: controls.target.clone(), lens: lensAt };
  scene = 'play'; overlay.visible = false; $('#overlay').hidden = true; follow = true; followIdx = -1; startRound(); setHTML($('#feed'), ''); if (tune.plant_at === 20) announce('plant20'); // the words name the number
  const hurt = match.players.filter(p => p.stripped !== null && (p.human || match.mode === 'hotseat')); if (hurt.length) toast(tr('Дебаф: сняты бафы, ') + hurt.map(p => p.squad[p.stripped].name).join(', '));
}
const simFast = () => simSpeed > 2;
let follow = true, followIdx = -1; // live camera: the whole team (or fighter followIdx) until the player moves it
controls.addEventListener('start', () => { pull = null; REPLAY.fly = null; REPLAY.follow = false; if (scene === 'play') { follow = false; buildUI(); } });
const camOff = new THREE.Vector3(0, 55, 18), camGoal = new THREE.Vector3();
function followCam(dt) {
  if (!follow) return; const am = aim && aimUnit();
  if (am) { pull = null; // aiming: the thrower in the middle, his whole circle in sight
    const R0 = nadeRange(am.n.type) * 2.3, H = Math.max(55, fitDist(R0, R0)), k = Math.min(1, dt * 4); camGoal.set(am.u.x, am.u.y, am.u.z);
    controls.target.lerp(camGoal, k); cam.position.lerp(camGoal.clone().addScaledVector(camOff, H / 55), k); return;
  }
  const side = match.spectate ? 'atk' : state.side, team = units.filter(u => u.side === side);
  const one = followIdx >= 0 && team[followIdx] && team[followIdx].alive, a = one ? [team[followIdx]] : team.filter(u => u.alive); if (!a.length) return;
  const dir = camGoal.copy(camOff).normalize(), v = fitView(headToFoot(a), dir, one ? 1 : tune.fight_pad), near = one || a.length === 1 ? 30 : tune.fight_near; // the whole living squad in sight, never closer than this
  if (v.dist < near) v.at.copy(v.target).addScaledVector(dir, near);
  if (pull) { // drawing back from the squad: slow, quick, slow
    pull.t += dt; const q = Math.min(1, pull.t / tune.cam_pull), k = pull.k = q * q * (3 - 2 * q);
    controls.target.lerpVectors(pull.target, v.target, k); cam.position.lerpVectors(pull.from, v.at, k); if (q >= 1) pull = null; applyView(); return;
  }
  const k = Math.min(1, dt * 1.5); controls.target.lerp(v.target, k); cam.position.lerp(v.at, k);
}
let uiTimer = 0;
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
const scenes = {
  title: { enter() { $('#overlay').className = ''; $('#overlay').hidden = true; openMenu(); }, update() {}, draw() {} },
  wait: { update() {}, draw() {} },
  club: { enter() { drawClub(); }, update() { if (pressed('Escape')) toTitle(); }, draw() {} },
  curtain: { update() { if (pressed('Enter')) openPlan(); }, draw() {} },
  plan: {
    update(dt) {
      updateFog(); moveHens(dt);
      if (planStep === 'buff') { // 1–3 take a card, then 1–5 the fighter it goes to
        DIGITS.forEach((c, i) => { if (!pressed(c) || planStep !== 'buff') return; hit.delete(c); if (draftPick) giveBuff(draftPick, i); else if (me().hand[i]) chooseBuff(me().hand[i]); });
        if (draftPick && pressed('Escape')) { draftPick = null; buildUI(); }
        for (const u of units) u.view.mixer.update(dt); return;
      }
      if (pressed('Enter')) { if (planStep === 'roles' || planStep === 'buy') { planStep = planStep === 'roles' ? 'buy' : 'plan'; showStep(false); } else ready(); return; }
      DIGITS.forEach((c, i) => { if (pressed(c) && me().squad[i]) { sel = i; drawPlan(); buildUI(); } });
      if (tune.freeze_time) {
        const before = Math.ceil(state.planLeft); state.planLeft -= dt; state.planT += dt;
        if (state.botReadyAt !== null && !state.foeReady && state.planT >= state.botReadyAt) { state.foeReady = true; buildUI(); }
        const now = Math.ceil(state.planLeft);
        if (now !== before) { const el = $('.ptimer'); if (el) { el.textContent = '0:' + String(Math.max(0, now)).padStart(2, '0'); el.classList.toggle('hot', now <= 5); el.classList.toggle('pulse', state.foeReady); } if (state.foeReady || now <= 5) tone(now <= 5 ? 1200 : 820, 0.03, 'square', 0.04); if (Math.round(state.planT) === 8) buildUI(); }
        if (state.planLeft <= 0) { toast(tr('Время вышло: свободные бойцы заняли места по умолчанию')); ready(); return; }
      }
      updateFire(dt);
      for (const u of units) u.view.mixer.update(dt);
    },
    draw() {},
  },
  play: {
    update(dt) {
      if (pressed('Escape') && aim) { aim = null; drawAim(null); buildUI(); } else if (pressed('KeyP') || pressed('Escape')) askPause(paused() ? state.paused : 0);
      if (pressed('KeyO') && match.mode === 'hotseat') togglePause(paused() ? state.paused : 1);
      let ran = 0; const net = match.mode === 'net'; if (net) simSpeed = 1;
      const rest = () => { if (stopped()) { const k = state.paused; state.pauseLeft[k] -= dt; if (state.pauseLeft[k] <= 0) { state.pauseLeft[k] = 0; resume(); toast(tr('Пауза на этот раунд закончилась')); } } };
      if (!net) rest();
      if (pressed('KeyX')) simSpeed = simSpeed === 2 ? 1 : 2;
      DIGITS.forEach((c, i) => { if (pressed(c)) { follow = true; followIdx = i; } }); if (pressed('Digit0')) { follow = true; followIdx = -1; }
      for (let k = 0; k < (net ? NET.behind ? 3 : 1 : simSpeed) && scene === 'play' && (net || !stopped()); k++) {
        if (net) { if (!NET.step(match.mine)) break; if (scene !== 'play') return; if (stopped()) { rest(); continue; } }
        simStep(dt); ran++; }
      if (ran) renderFeed(); // also for the shot that ended the round
      if (scene !== 'play') return;
      const sd = stopped() ? 0 : dt * ran; syncUnits(sd); drawFx(sd); followCam(dt);
      if (aim && !aimUnit()) aim = null; if (aim || aimGfx.children.length) drawAim(aim || (gear && gear.moved) ? aimAt : null); // he runs, the circle runs with him
      uiTimer -= dt; if (uiTimer <= 0 && !ptrDown) { uiTimer = 0.2; buildUI(); } // never under a finger: a button must live from press to release
      const left = Math.max(0, bombLeft()), tm = $('#timer'), wait = tune.plant_at - state.t;
      setHTML(tm, net && NET.late > 30 ? tr('<small>связь</small>ждём') : stopped() ? `<small>${paused() ? tr('пауза') : tr('пауза соперника')}</small><i></i>${Math.max(0, state.pauseLeft[state.paused]).toFixed(1)}` : bomb.planted ? tr`<small>до взрыва</small>${left.toFixed(1)}` : bomb.planter && bomb.planter.planting ? tr('<small>бомбу</small>ставят') : wait > 0 ? tr`<small>до закладки</small>${wait.toFixed(1)}` : tr`<small>не заложена</small>${Math.max(0, tune.round_time - state.t).toFixed(1)}`); tm.className = stopped() ? 'hot pz' : bomb.planted && left < 10 ? 'hot' : '';
    },
    draw() {},
  },
  results: {
    update(dt) { if (REPLAY.on) { if (pressed('Space')) replayClick({ rplay: '' }); if (pressed('Enter') || pressed('Escape')) return replayBack(); return replayStep(dt); }
      if (pressed('Enter')) nextRound(); drawFx(dt); for (const u of units) if (!u.alive) syncUnits(dt); },
    draw() {},
  },
};
function setScene(s) { scene = s; scenes[s].enter && scenes[s].enter(); }

// ---- Loop: fixed step, frame time clamped ---------------------------------------------
const panV = new THREE.Vector3(), fwdV = new THREE.Vector3(), rightV = new THREE.Vector3();
/** Keyboard camera: WASD or arrows slide over the map, Q/E turn, Space shows the whole map. */
function keyCamera(dt) {
  if (/INPUT|SELECT/.test((document.activeElement || {}).tagName || '')) return;
  const e = edgePull(dt), f = e.f || (down.has('KeyW') || down.has('ArrowUp')) - (down.has('KeyS') || down.has('ArrowDown'));
  const r = e.r || (down.has('KeyD') || down.has('ArrowRight')) - (down.has('KeyA') || down.has('ArrowLeft'));
  const turn = down.has('KeyE') - down.has('KeyQ');
  if (!REPLAY.on && pressed('Space')) { follow = false; pull = null; applyView(); frameMap(); }
  if (!f && !r && !turn) return;
  follow = false; pull = null;
  cam.getWorldDirection(fwdV); fwdV.y = 0; fwdV.normalize(); rightV.crossVectors(fwdV, cam.up).normalize();
  const k = Math.min(30, cam.position.distanceTo(controls.target) * 0.4) * dt;
  panV.copy(fwdV).multiplyScalar(f * k).addScaledVector(rightV, r * k);
  const t = controls.target.clone().add(panV); t.x = Math.max(-5, Math.min(60, t.x)); t.z = Math.max(0, Math.min(100, t.z));
  panV.subVectors(t, controls.target); cam.position.add(panV); controls.target.copy(t);
  if (turn) { const off = cam.position.clone().sub(controls.target); off.applyAxisAngle(cam.up, -turn * 1.6 * dt); cam.position.copy(controls.target).add(off); }
  if (e.f || e.r) { cam.updateMatrixWorld(); moveGhost(drag.ev); }
}
/** A fighter held at the edge of the open map slides the map that way: most hiding places lie outside the close view of the plan. */
function edgePull(dt) {
  const no = { f: 0, r: 0 }; if (!drag || !drag.moved || !drag.ev || state.side !== 'def') return no;
  const { clientX: x, clientY: y } = drag.ev, top = topEdge(), dock = $('#dock').hidden ? innerHeight : $('#dock').getBoundingClientRect().top, B = 44, go = y > dock ? no : { f: (y < top + B) - (y > dock - B), r: (x > innerWidth - B) - (x < B) };
  drag.edge = go.f || go.r ? (drag.edge || 0) + dt : 0; return drag.edge > 0.25 ? go : no; // not while it only passes on the way from the card
}
function step() {
  keyCamera(STEP);
  if (pressed('KeyL') && (scene === 'play' || scene === 'results')) { setWords(!wordsOn); hit.delete('KeyL'); }
  if (pressed('KeyM')) { setMuted(!muted); hit.delete('KeyM'); }
  const hold = learnStep(); if (hold) { hit.delete('KeyP'); hit.delete('Escape'); syncUnits(0); followCam(STEP); } else scenes[scene].update(STEP); hit.clear(); musicStep(scene, scene === 'play' && bombLeft() < 10);
}
let last, acc = 0;
function tick() {
  const now = clock.now();
  acc += Math.min(now - last, 0.25); last = now;
  if (menuStops()) { acc = 0; hit.clear(); musicStep('title', false); return; } // the picture lies over the map: nothing to play or to draw
  while (acc >= STEP) { step(); acc -= STEP; }
  drawFrame();
}
// ---- A blast shakes the picture ----
const CALM = matchMedia('(prefers-reduced-motion: reduce)'), shakeOff = new THREE.Vector3(); let shake = 0, shakeT = 0;
/** A blast of this strength (1 = a grenade) at a point: near the middle of the picture it shakes in full, 45 m away not at all. */
function jolt(at, power) { if (!CHEAP && !CALM.matches) shake = Math.min(1, shake + 0.45 * power * Math.max(0, 1 - Math.hypot(at.x - controls.target.x, at.z - controls.target.z) / 45)); }
/** Draw with the camera knocked aside for this one picture; the camera itself stays where the person left it. */
function shaken(draw) {
  const now = clock.now(); shake = Math.max(0, shake - Math.min(now - shakeT, 0.1) * 1.7); shakeT = now; if (!shake) return draw();
  const a = shake * shake * cam.position.distanceTo(controls.target) * 0.022; shakeOff.set(Math.sin(now * 71) * a, Math.sin(now * 89 + 2) * a, Math.sin(now * 61 + 4) * a);
  cam.position.add(shakeOff); draw(); cam.position.sub(shakeOff); cam.updateMatrixWorld();
}
// ---- Sharpness follows the speed of the device ----
const pace = { t: 0, n: 0, last: 0, light: false };
/** Called for every frame in the fight: a second and a half slower than 36 frames a second makes the picture one step less sharp, and at the last step the shadows move every other frame. It never climbs back, so the picture doesn't swim. */
function keepPace(now) {
  const dt = now - pace.last; pace.last = now; if (pace.light) renderer.shadowMap.needsUpdate = renderer.info.render.frame % 2 === 0;
  if (scene !== 'play' || dt > 250) { pace.t = pace.n = 0; return; }
  pace.t += dt; pace.n++; if (pace.t < 1500) return; const slow = pace.t / pace.n > 1000 / 36; pace.t = pace.n = 0; if (!slow) return;
  const r = renderer.getPixelRatio(), low = Math.min(1, devicePixelRatio); if (r > low) renderer.setPixelRatio(Math.max(low, r - 0.25)); else if (!pace.light) { pace.light = true; renderer.shadowMap.autoUpdate = false; }
}
let radarT = 0;
/** From high above a fighter is drawn a little larger, and his name keeps its size on the screen: the whole squad must be readable on the whole map. */
function sizeFighters() {
  for (const u of units) { const d = cam.position.distanceTo(u.view.wrap.position), k = THREE.MathUtils.clamp(d / 55, 1, 1.7), sp = u.view.label.sp, px = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 2 / innerHeight, s = Math.max(0.2, px * (document.body.classList.contains('m') ? 78 : 112) / 4.6);
    u.view.wrap.scale.setScalar(k); sp.scale.set(4.6 * s / k, 1.3 * s / k, 1); sp.position.y = 2 + 0.8 * s / k; }
}
function drawFrame() { faceSide(); if (clock.now() - radarT > 0.1) { radarT = clock.now(); drawRadar(); } controls.update(); if (overlay.visible && slotGfx.visible) sizeSpots(); sizeFighters(); learnDraw(); scenes[scene].draw(); placeMarks(); drawLife(); shaken(() => renderer.render(scene3, cam)); if (gunShow && !$('#wpop').hidden) gunStage(1 / 60); }
function frame(now) { if (now) keepPace(now); tick(); requestAnimationFrame(frame); }
function timer() { if (document.visibilityState === 'visible' && clock.now() - last > 0.1) tick(); }

// ---- What a check can read and drive ----
window.game = {
  get scene() { return scene; },
  get state() { return state; },
  get match() { return match; },
  press(code) { hit.add(code); },
  hold(code, on) { on ? down.add(code) : down.delete(code); },
  get events() { return events; },
  step(n = 1, draw = true) { for (let i = 0; i < n; i++) step(); if (draw) drawFrame(); },
  get units() { return units.map(u => ({ id: u.id, name: u.name, side: u.side, owner: u.owner, hp: u.hp, alive: u.alive, x: +u.x.toFixed(2), y: +u.y.toFixed(2), z: +u.z.toFixed(2), mode: u.mode, clip: u.clip, seen: !!u.seen, seenAt: !!u.seenAt, blind: +u.blind.toFixed(2), stance: u.stance, weapon: weaponOf(u).id })); },
  get bomb() { return { x: bomb.x, y: bomb.y, z: bomb.z, progress: bomb.progress, defuser: bomb.defuser && bomb.defuser.name }; },
  /** Start a match: mode 'bot' or 'hotseat', player 1's side 'atk' or 'def'; planning opens. */
  newMatch(mode = 'bot', side = 'atk') { closeMenu(); $('#overlay').hidden = true; newMatch(mode, side); goPlan(); },
  /** Take one of the open cards by its place (0–2), or the best one; i is the fighter for a card that goes to one. */
  card(k, i = 0) { const p = me(); if (k === undefined) autoBuff(p); else takeBuff(p, p.hand[k], i); draftPick = null; planStep = 'roles'; showStep(); return p.buff; },
  preset(kind) { applyPreset(me(), kind); drawPlan(); buildUI(); },
  ready() { ready(); },
  call(side, type) { return callCaptain(side, type); },
  next() { nextRound(); },
  route(i) { return fighterRoute(i); },
  /** Point the camera: target (x, z), camera offset (dx, h, dz) from it. For checks and screenshots. */
  look(x, z, dx = 0, h = 12, dz = 8) { follow = false; controls.target.set(x, 0, z); cam.position.set(x + dx, h, z + dz); drawFrame(); },
  /** A point on the person's grid, snapped to the floor nearest the level (-1, 0, +1). */
  at(cell, level = 0) { const c = cellPos(cell); return nodePos(snap(c.x, c.z, LVLY(level))); },
};

// ---- Boot ----
async function boot() {
  await THREE.MeshoptSimplifier.ready;
  const step = k => LOADED.show(LOADED.of + (1 - LOADED.of) * k), g = {};
  step(0); g.map = await loadModel(window.GLB.map); delete window.GLB.map;
  let set = params.get('fighters') || store.get('looks'); if (!FIGHTERS[set]) set = 'new';
  // a phone that ran out of memory reopens the page by itself: after two loads that never finished the lighter fighters come out
  const tries = +store.get('tries') || 0; if (TOUCH) store.set('tries', tries + 1); if (TOUCH && tries >= 2 && set === 'new' && !params.get('fighters')) { set = 'old'; looksNote = tr('Игра два раза не догрузилась, поэтому включены прежние бойцы: они легче.'); }
  const tick = k => step(0.1 + 0.6 * k);
  try { await loadFighters(set, tick); } catch (e) { console.warn('fighters', e); if (set === 'old') throw e; looksNote = tr('Новые бойцы не загрузились, включены прежние.'); await loadFighters('old', tick); }
  await loadGuns(() => { step(0.8); }); await loadNades();
  step(1);
  mapRoot = g.map.scene; scene3.add(mapRoot); openStart(mapRoot);
  mapRoot.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (/^Floor|^Bridge_Short/.test(m.name)) floorMeshes.push(m); } });
  if (!floorMeshes.length) mapRoot.traverse(m => { if (m.isMesh) floorMeshes.push(m); });
  setDoors(mapRoot); buildEdges(); setCover(mapRoot); fogInit(mapRoot);
  worldSkin(mapRoot); await mapLook(mapRoot); openPlant(mapRoot);
  slots = MAPDATA.spots.map(({ id, label, x, y, z, fits, look = [0], on, odds = 1 }) => { look = look.map(a => a * Math.PI / 180); if (on) return { name: id, label, fits, odds, look, on, x, y, z }; const n = nodePos(snap(x, z, y)), free = walkable(cellIdx(x, z)); return { name: id, label, fits, odds, look, x: free ? x : n.x, y: free ? groundY(x, z, y) : n.y, z: free ? z : n.z }; });
  for (const s of slots) if (s.on) { EDGE[cellIdx(s.x, s.z)] = 1; // from the top of a crate he sees the floor below, and he is seen over it
    for (let z = s.z - 1.5; z <= s.z + 1.5; z += R) for (let x = s.x - 1.5; x <= s.x + 1.5; x += R) { const i = cellIdx(x, z); if (i >= 0 && !SIGHT[i] && COVER[i] > 0 && COVER[i] < s.y + 0.2) SIGHT[i] = 1; } }
  buildSpotFigure();
  bomb = { x: 0, y: 0, z: 0 }; buildSand(); buildZones(); buildRadarBase(); setupSpawn(); buildBomb(); buildQMarks();
  resize(); frameMap(); newMatch('bot', params.get('side') === 'def' ? 'def' : 'atk');
  ktx.workerPool.dispose(); // the unpackers' memory goes back; they start again if the fighters are changed
  if (looksNote) toast(looksNote); $('#menu').prepend($('.logo')); $('#load').remove(); setTimeout(() => store.set('tries', 0), 8000);
  for (const b of BUFFS) new Image().src = cardArt(b.id); // ready before the first cards turn over
  const want = params.get('scene') || (store.get('learned') ? 'title' : 'learn'); // the game opens with the lesson until it is played or passed by (the person's rule, 2026-12-27)
  if (want === 'play') { goPlan(); autoBuff(me()); applyPreset(me(), 'full'); ready(); } else if (want === 'plan') goPlan(); else if (want === 'learn') learnStart(); else setScene(scenes[want] ? want : 'title');
  if (NET.can) NET.waiting().then(code => { if (!code || scene !== 'title' && !match.learn) return; if (match.learn) toTitle(); netOpen(code); }).catch(() => {}); // opened by an invitation
  last = clock.now();
  if (params.get('manual') === '1') drawFrame();
  else { requestAnimationFrame(frame); setInterval(timer, 50); }
}
boot().catch(e => { $('#lt').textContent = tr('Не удалось загрузить: ') + e.message; $('#lt').classList.add('bad'); console.error(e); });
