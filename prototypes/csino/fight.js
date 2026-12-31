'use strict';
// Бой: выстрелы, магазины, инфа, подбор оружия, огонь, туман, куры.
// ---- The round --------------------------------------------------------------------------------
const smokes = [], flying = [], tracers = [], booms = [], fires = [];
let slots = [];
function startRound() {
  seed = match.seed + match.round * 7919;
  state.phase = 'live'; state.t = 0; state.result = null; state.kills = []; state.hits = []; state.dossier = null; state.cleared = new Set(); state.plantAlarm = state.recall = false;
  state.calls = []; state.callUsed = {}; state.contact = {}; state.intel = { atk: new Map(), def: new Map() }; state.intelT = state.lootT = 0; state.nadeT = { atk: -9, def: -9 }; state.nadeOn = {}; state.held = new Set(); state.past = new Set(sideOwner('atk').past.slice(0, tune.past_rounds).flatMap(q => [...q])); state.spotted = { atk: new Map(), def: new Map() }; state.rotated = false; state.round = match.round;
  FX.clear(); for (const f of fires) scene3.remove(f.m); fires.length = 0; if (FOG.seen) FOG.seen.fill(0); FOG.last = -9;
  for (const p of match.players) for (const f of p.squad) f.secret = null; // the fight begins: everything is out in the open
  Object.assign(bomb, { progress: 0, defuser: null, exploded: false, planted: false, plantedAt: 0, planter: null, plantT: 0 });
  state.paused = null; state.pauseLeft = [tune.pause_time, tune.pause_time]; aim = null;
  clearDrops(); smokes.length = flying.length = 0; for (const t of tracers) scene3.remove(t.m); tracers.length = 0; for (const b of booms) scene3.remove(b.m); booms.length = 0;
  clearUnits(); drawPlan(); clearReview();
  for (const p of match.players) for (const f of p.squad) f.own = { weapon: f.weapon, ammo: f.ammo, cond: f.cond, armor: f.armor, pts: f.pts, util: { ...f.util } };
  const thrown = match.players.map(p => p.side === 'def' && !p.human ? planNades(p).filter(n => p.squad[n.i].fall === 'aggr') : planNades(p)); // the bot's other defenders throw on contact
  for (const p of match.players) for (const f of p.squad) {
    const i = f.i, L = legacy(f, p);
    // defenders start on their spots (the person's rule); attackers where the machine put them
    const p0 = f.side === 'def' ? slots.find(s => s.name === f.slot) : startOf(f), path = f.side === 'def' ? [p0] : routeFor({ zone: f.zone, spawn: f.spawn, looks: L.looks }, i).slice(), way = f.side === 'atk' && routeFor({ zone: f.zone, spawn: f.spawn, looks: L.looks }, i);
    path.knifeLen = way ? way.knifeLen : 0; path.runLen = way ? way.runLen : 0;
    const u = { ...f, ...L, ref: f, owner: p.k, i, hp: 100, alive: true, magOf: f.weapon, mag: f.weapon === STARTER ? W(STARTER).mag : Math.min(W(f.weapon).mag, f.ammo), stock: f.weapon === STARTER ? Infinity : f.ammo, reload: 0, x: p0.x, y: p0.y, z: p0.z, face: f.side === 'atk' ? Math.PI : p0.look[0], path, pi: 1,
      nades: L.nades.map(n => { const q = thrown[p.k].find(m => m.i === i && m.t === n.type); return { ...n, thrown: false, from: q ? q.from : null, at: q ? q.at : null, pop: q ? q.pop : null, hand: !!q && q.hand, time: q && q.hand && f.nadeTime[n.type] || null, pin: f.nadeSet && f.nadeSet[n.type] ? f.nadeFrom[n.type] : null }; }), target: null, react: 0, fireCd: 0, burst: 0, blind: 0, busy: 0, checking: null, mode: f.side === 'atk' ? 'route' : 'hold', defusing: false, lastShot: -9, kills: 0, dmg: 0,
      knife: f.side === 'atk', knifeLeft: path.knifeLen, runLeft: path.runLen, movedT: -9, gait: 'run', crouch: f.side === 'def', hidden: !!L.hides, moves: 0, spotted: false, killsSeen: 0, hpMark: 100, fellAt: -9, falling: false, quietT: 0, heard: new Map(), odo: 0, crumbs: [{ x: p0.x, y: p0.y, z: p0.z, d: 0 }], shotT: -9, smokeOut: -9, seenTrail: [], trail: [{ x: p0.x, y: p0.y, z: p0.z }] };
    makeUnitView(u); units.push(u);
  }
  for (const u of units) { u.view.wrap.position.set(u.x, u.y, u.z); u.view.wrap.rotation.y = u.face; u.view.wrap.visible = u.side === state.side || match.spectate; }
  plantReady(); recStart();
  events.push({ t: 0, type: 'round_start', round: match.round, seed });
  buildUI();
}
const weaponOf = u => W(u.primary || u.pistol);
const enemies = u => units.filter(e => e.alive && e.side !== u.side);
// ---- Magazines (the person's rule, 2026-12-30): a gun off the machine has two magazines, one or half of one; the free pistol never runs dry ----
/** Rounds in the magazine of the gun he holds; u.stock: all he has for it, these included. */
const rounds = u => u.mag;
/** Put a gun into his hands with this many rounds in all. */
function takeGun(u, id, stock, mag = W(id).mag, cond = 'new') {
  const w = W(id); if (w.cls === 'pistol') { u.primary = null; u.pistol = id; } else u.primary = id;
  Object.assign(u, { magOf: id, stock: w.starter ? Infinity : stock, reload: 0, burst: 0, fireCd: 0 }); u.mag = Math.min(mag, w.mag, u.stock); u.ref.weapon = id; u.ref.cond = cond;
}
function startReload(u) {
  if (u.reload > 0 || u.mag >= weaponOf(u).mag) return;
  if (u.stock <= u.mag) { if (u.mag <= 0) outOfAmmo(u); return; }
  u.reload = weaponOf(u).load; u.duckTried = false; u.burst = 0; if (u.side === state.side || u.seen) reloadSound(u); events.push({ t: state.t, type: 'reload', by: u.name, left: u.mag });
}
/** Not a round left: the gun goes away and the free pistol comes out. */
function outOfAmmo(u) {
  const old = weaponOf(u).id; takeGun(u, STARTER, Infinity); u.fireCd = tune.draw_time; if (u.role === 'sniper') Object.assign(u, legacyRole(u));
  events.push({ t: state.t, type: 'dry', by: u.name, side: u.side, old });
}
/** Hands on the magazine: goes on while he runs, not while he throws, defuses or plants. In a quiet moment he fills up a gun that runs low. */
function reloadStep(u, dt) {
  if (u.defusing || u.planting || u.busy > 0) return;
  if (u.reload > 0) { if ((u.reload -= dt) <= 0) { u.reload = 0; u.mag = Math.min(weaponOf(u).mag, u.stock); u.fireCd = 0; } }
  else if (!u.target && !u.hidden && u.mag <= weaponOf(u).mag * tune.reload_low && state.t - Math.max(u.lastShot, u.shotT) > tune.reload_quiet) startReload(u);
}
/** The nearest place, a few steps away, where none of these enemies sees him. */
function coverNear(u, foes) {
  const open = p => foes.some(e => los(eye(e), { x: p.x, y: p.y + 1.6, z: p.z }));
  const spots = []; for (const d of [1.5, 3, 4.5, 6]) for (let a = 0; a < 12; a++) spots.push(snap(u.x + Math.sin(a * Math.PI / 6) * d, u.z + Math.cos(a * Math.PI / 6) * d, u.y));
  let best = null, tries = 0;
  for (const c of new Set(spots)) { const p = nodePos(c); if (Math.abs(p.y - u.y) > 1.2 || farFrom(p, u) < 0.5 || inFlames(p) || open(p)) continue; const way = astar(snap(u.x, u.z, u.y), c), path = way && smooth(way), len = path ? pathLen(path) : 99; if (len <= tune.reload_cover && (!best || len < best.len)) best = { path, len }; if (++tries >= 6) break; }
  return best && best.path;
}
/** What he was doing before he ran aside, and the return to it. */
const wayBack = (u, path) => ({ path, mode: u.mode, back: u.path && u.pi < u.path.length ? u.path.slice(u.pi) : null, at: { x: u.x, y: u.y, z: u.z }, runLeft: u.runLeft });
function goBack(u, d) {
  u.path = null; if (d.back) { setPath(u, d.back[0], d.back[0].y); if (u.path) u.path = u.path.concat(d.back.slice(1)); }
  else if (u.side === 'def' && d.mode === 'hold') { u.mode = 'relocate'; setPath(u, d.at, d.at.y); }
}
/** An empty gun before an enemy: he runs out of sight, or crouches where he is when there is nowhere to go. True while that is all he does. */
function duckAway(u, vis, dt) {
  if (u.duck && u.duck.path !== u.path) u.duck = null; // a call or an alarm has sent him elsewhere
  if (!u.duck) {
    if (!(u.reload > 0) || !vis.length || u.planting) return false;
    if (!u.duckTried) { u.duckTried = true; const path = coverNear(u, vis);
      if (path) { u.duck = wayBack(u, path); u.path = path; u.pi = 1; u.knife = false; events.push({ t: state.t, type: 'duck', by: u.name }); } }
    if (!u.duck) { u.target = null; u.crouch = true; u.face = Math.atan2(vis[0].x - u.x, vis[0].z - u.z); anim(u, 'crouch_idle'); for (const e of vis) learn(u.side, e); return true; }
  }
  u.target = null; for (const e of vis) { noteContact(u.side, e, false); learn(u.side, e); }
  if (u.pi < u.path.length) { u.crouch = false; const m = u.mode; followPath(u, dt, 'run'); u.mode = m; return true; }
  if (u.reload > 0) { u.crouch = true; const e = calls(u.side).sort((a, b) => farFrom(a, u) - farFrom(b, u))[0]; if (e) u.face = Math.atan2(e.x - u.x, e.z - u.z); anim(u, 'crouch_idle'); return true; }
  const d = u.duck; u.duck = null; u.crouch = false; u.runLeft = d.runLeft; goBack(u, d); // loaded: back to what he was doing
  return false;
}
const eye = u => ({ x: u.x, y: u.y + (u.crouch || u.defusing ? 1.1 : 1.6), z: u.z });
/** crouch, stand, walk or run: a fighter who has just stopped still shoots as a mover for a moment. */
const stance = u => state.t - u.movedT < (u.gait === 'walk' ? tune.stop_walk : tune.stop_run) ? u.gait : u.crouch || u.defusing ? 'crouch' : 'stand';
function segPointDist(a, b, p) {
  const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}
const underBridge = p => { const i = cellIdx(p.x, p.z); return i >= 0 && !!bridgeCell[i] && p.y < 0; }; // a plain yes or no: los compares two of them
const inSmoke = u => smokes.find(s => s.r > 0.5 && Math.hypot(s.x - u.x, s.z - u.z) < s.r && Math.abs(s.y - u.y) < 3);
/** A cloud hides what is behind it; into it or out of it one sees only smoke_depth metres of smoke. */
function smokeBlocks(a, b, s) {
  if (segPointDist(a, b, s) >= s.r) return false;
  if (Math.hypot(a.x - s.x, a.z - s.z) >= s.r && Math.hypot(b.x - s.x, b.z - s.z) >= s.r) return true;
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, m = ((s.x - a.x) * dx + (s.z - a.z) * dz) / L, h = Math.sqrt(Math.max(0, s.r * s.r - Math.max(0, (s.x - a.x) ** 2 + (s.z - a.z) ** 2 - m * m)));
  return Math.min(L, m + h) - Math.max(0, m - h) > tune.smoke_depth;
}
/** Line of sight: walls on the grid, the catwalk deck and smoke clouds block it. */
function los(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 0.25);
  const split = (a.y < 0) !== (b.y < 0); // one below the catwalk deck, one above it
  for (let k = 1; k < n; k++) {
    const i = cellIdx(a.x + dx * k / n, a.z + dz * k / n); if (i < 0 || !seeThrough(i) || (split && bridgeCell[i])) return false;
    if (COVER[i]) { const y = a.y + (b.y - a.y) * k / n; if (y < COVER[i] && !(bridgeCell[i] && y < 0)) return false; } // low cover: crates, rims; the kerb of the catwalk hides nothing under it
  }
  const ua = underBridge(a), ub = underBridge(b);
  if (ua !== ub && (ua ? b : a).y > -0.5) return false;
  for (const s of smokes) if (s.r > 0.5 && smokeBlocks(a, b, s)) return false;
  return true;
}
/** A defender who comes out first from his place: he rises to look and shoots standing. */
const peeks = u => u.side === 'def' && u.mode === 'hold' && !u.hidden && (u.style === 'kill' || !!u.opened);
function visibleEnemies(u) {
  if (u.blind > 0) return [];
  const e0 = peeks(u) ? { x: u.x, y: u.y + 1.6, z: u.z } : eye(u); // a peeker rises to look
  return enemies(u).filter(e => { const d = Math.hypot(e.x - u.x, e.z - u.z);
    if (!levelSee(u, e)) return false;
    if (e.hidden && d > tune.rat_spot_range * (u.check ? 1.5 : 1) && u.checking !== e.slot) return false; // a hiding rat
    return d < tune.sight_range && los(e0, eye(e)); });
}
const heardBy = (t, c) => t.hear !== 'sit' && (t.heard.get(c.id) || -9) > state.t - 2; // only a defender set to peek uses what he heard
/** Is e behind u's back, out of the corner of his eye too? */
const fromBehind = (u, e) => { const d = farFrom(u, e) || 1; return ((e.x - u.x) * Math.sin(u.face) + (e.z - u.z) * Math.cos(u.face)) / d < -0.17; };
/** The Sniper had his rifle on this very way before the enemy came out. */
const inAim = (u, e) => { const d = farFrom(u, e) || 1; return ((e.x - u.x) * Math.sin(u.face) + (e.z - u.z) * Math.cos(u.face)) / d > 0.94; };
/** Did he come out of smoke a moment ago? */
const freshOut = u => state.t - (u.smokeOut ?? -9) < tune.smoke_after;
function reactionFor(u, e) {
  let r;
  if (u.checking && e.slot === u.checking && u.side === 'atk' && !(e.style !== 'rat' && heardBy(e, u))) r = tune.react_prefire; // he was aiming right there
  else if (u.side === 'def') r = u.mode !== 'hold' ? tune.react_base : u.role === 'sniper' && inAim(u, e) ? tune.react_snipe : peeks(u) ? tune.react_peek : u.style !== 'rat' && heardBy(u, e) ? tune.react_heard : tune.react_holder;
  else if (e.side === 'def' && e.style !== 'rat' && heardBy(e, u)) r = tune.react_base; // he heard the runner and peeks him first: no check bonus
  else if (u.check) r = u.checking && e.slot === u.checking ? tune.react_prefire : tune.react_checking;
  else r = e.mode === 'hold' ? tune.react_surprised : tune.react_base;
  if (peeks(e)) r += tune.peek_advantage; // he peeks first
  if (calledRight(u, e)) r = Math.min(r, u.role === 'sniper' && u.side === 'atk' ? tune.react_snipe : tune.react_intel); // a teammate called him, and there he is
  if (inSmoke(u)) r = Math.max(r, tune.react_base) + tune.smoke_react + (inSmoke(e) ? 0 : tune.smoke_peek); // no first look from smoke, and the one outside sees him earlier
  else if (freshOut(u)) r += tune.smoke_peek; // just out of it: the enemy had him in sight first
  if (freshOut(e) && !inSmoke(u)) r -= tune.smoke_peek;
  if (u.tradeOn === e && state.t - u.tradeT < 4) r -= tune.trade_bonus; // trades a fallen teammate at once
  r -= u.bReact; // his own card, the reaction coach and the killer
  return Math.max(0.03, r + (rng() * 2 - 1) * tune.react_jitter);
}
/** Is he walking now? He runs to the end of his zone's run first, runs to help a teammate, and eases out onto a called enemy. */
const walks = u => u.easing || u.move === 'walk' && u.runLeft <= 0 && !u.help;
function moveSpeed(u) {
  if (u.knife) return tune.knife_speed;
  const w = weaponOf(u), base = tune.knife_speed * w.speed / 250;
  if (u.side === 'def') return base * (u.creep ? tune.walk_ratio : 1);
  return base * (walks(u) ? tune.walk_ratio : 1) * (u.check && !u.help ? tune.check_ratio : 1);
}
function addTracer(a, b, col) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z)]);
  const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9 }));
  scene3.add(m); tracers.push({ m, t: 0.08 });
}
function fire(u, e) {
  const w = weaponOf(u), d = Math.hypot(e.x - u.x, e.z - u.z), a = eye(u), b = eye(e);
  const ss = stance(u), ts = stance(e);
  let p = w.acc * u.aimK * Math.max(0.03, 1 - d / (w.range * tune.range_scale)) * tune['hit_' + ss] * (ts === 'run' ? tune.target_run : ts === 'walk' ? tune.target_walk : 1);
  if (inSmoke(u)) p *= tune.smoke_hit; else if (freshOut(u)) p *= tune.smoke_out_hit;
  if (u.burst >= 4 && w.cls !== 'sniper') p *= tune.spray_penalty;
  // behind low cover only the head shows: fewer hits, but every hit is in the head
  const headOnly = !los(a, { x: e.x, y: e.y + (e.crouch || e.defusing ? 0.6 : 1.0), z: e.z }); if (headOnly) p *= tune.head_only_hit;
  p = Math.max(p * tune.buff_aim_floor, p + u.bAcc);
  u.burst++; u.lastShot = e.shotT = state.t; u.mag--; u.stock--;
  shotSound(w, u);
  let hitAny = false;
  for (let k = 0; k < (w.pellets || 1); k++) {
    if (rng() >= Math.min(0.95, p)) continue;
    hitAny = true;
    const head = headOnly || rng() < (tune.headshot_chance + u.bHead) * tune['head_' + ss];
    let dmg = w.dmg * Math.pow(w.rm, d * 39.37 / 500) * (head ? 4 : 1);
    if (head ? e.helmet : e.armor > 0) { e.armor = Math.max(0, e.armor - dmg * (1 - w.pen) / 2); dmg *= w.pen; }
    hurt(e, Math.max(1, Math.round(dmg)), u, w.name, head);
    if (!e.alive) break;
  }
  recShot(u, a, hitAny ? b : { x: b.x + (fxr() - .5) * 2, y: b.y + (fxr() - .3), z: b.z + (fxr() - .5) * 2 }, hitAny);
  if (FX.on && (u.side === state.side || u.seen)) FX.shot(a, hitAny ? b : { x: b.x + (Math.random() - .5) * 2, y: Math.max(e.y + 0.05, b.y - 0.9 * Math.random()), z: b.z + (Math.random() - .5) * 2 }, !hitAny);
  if (u.side === state.side || u.seen) addTracer(a, hitAny ? b : { x: b.x + (fxr() - .5) * 2, y: b.y + (fxr() - .3), z: b.z + (fxr() - .5) * 2 }, u.side === 'atk' ? 0x9cc8ff : 0xffc070);
  // Gunfire gives the shooter away to every defender nearby.
  if (u.side === 'atk') for (const t of units) if (t.side === 'def' && t.alive && Math.hypot(t.x - u.x, t.z - u.z) < tune.hear_run_range * 1.5) t.heard.set(u.id, state.t);
  if (units.some(t => t.side !== u.side && t.alive && Math.hypot(t.x - u.x, t.z - u.z) < tune.hear_run_range * 1.5)) noteContact(u.side === 'atk' ? 'def' : 'atk', u, true);
}
/** What a side learnt this round: where it saw or heard an enemy (for the "Засветы" next round, and for calls). */
function noteContact(side, e, heard) {
  dossierNote(side, e, heard);
  state.contact[side] = { x: e.x, y: e.y, z: e.z, t: state.t };
  const m = state.spotted[side], k = m.get(e.id);
  if (!k || (k.heard && !heard)) m.set(e.id, { x: e.x, y: e.y, z: e.z, face: e.face || 0, side: e.side, heard });
}
// ---- What the squad knows (the person's rule, 2026-12-23): a sighting is shared, and everyone acts on it ----
/** A side learns where an enemy is: seen by one of its fighters, or shooting one of them dead. */
function learn(side, e) {
  let slot = null, bd = 1.6; for (const s of slots) { const d = Math.hypot(s.x - e.x, s.z - e.z) + Math.abs(s.y - e.y); if (d < bd) { bd = d; slot = s.name; } }
  const m = state.intel[side], k = m.get(e.id) || { e, tried: {} }; m.set(e.id, Object.assign(k, { x: e.x, y: e.y, z: e.z, face: e.face || 0, crouch: !!e.crouch, slot, t: state.t }));
  if (side === 'atk' && slot) state.cleared.delete(slot); // he is in there: the spot has to be checked again
  if (side === state.side) e.seenAt = { x: e.x, y: e.y, z: e.z };
}
const calls = side => [...state.intel[side].values()].filter(k => k.e.alive && state.t - k.t < tune.intel_time);
const calledRight = (u, e) => { const k = state.intel[u.side].get(e.id); return !!k && state.t - k.t < tune.intel_time && Math.hypot(k.x - e.x, k.z - e.z) < tune.intel_near; };
const farFrom = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Five times a second: forget what is no longer true, then send attackers after the enemies who are called. */
function intelStep() {
  if (state.t < state.intelT) return; state.intelT = state.t + 0.2;
  for (const side of ['atk', 'def']) for (const [id, k] of state.intel[side]) {
    const age = state.t - k.t, gone = () => units.some(u => u.alive && u.side === side && u.blind <= 0 && farFrom(u, k) < tune.sight_range && levelSee(u, k) && los(eye(u), { x: k.x, y: k.y + 1.1, z: k.z }));
    if (!k.e.alive) { if (side === 'atk' && k.slot) state.cleared.add(k.slot); state.intel[side].delete(id); }
    else if (age > Math.max(tune.intel_time, tune.ghost_time) || age > 0.4 && gone()) state.intel[side].delete(id); // looked there: he has left
  }
  for (const u of units) if (u.alive && u.side === 'def' && u.mode === 'hold') state.held.add(u.slot); // for "Дефолт" next round
  const known = calls('atk');
  for (const u of units) if (u.side === 'atk' && u.alive) {
    if (u.help && (!known.includes(u.help) || !u.path || u.pi >= u.path.length || !canSpare(u))) endHelp(u);
    else if (u.help && farFrom(u.path[u.path.length - 1], u.help) > tune.intel_near && !u.target) goHelp(u, u.help, u.around);
    u.easing = !u.target && (u.looks !== 'none' && known.some(k => farFrom(u, k) < 35 && peekNext(u, k)) || u.peek && u.runLeft <= 0 && slots.some(s => !state.cleared.has(s.name) && wants(u, s) && farFrom(u, s) < tune.check_range && peekNext(u, s)));
    if (u.easing || u.help) u.knife = false; // gun out before the corner
  }
  for (const k of known) {
    const on = units.filter(u => u.alive && u.help === k).length; if (on >= tune.assist_helpers) continue;
    const free = units.filter(u => u.side === 'atk' && u.alive && !u.help && !u.target && !u.defusing && (k.burn > state.t - tune.burn_fresh || u.looks !== 'none' || u.role === 'sniper') && (u.mode === 'route' || u.mode === 'hunt') && state.t >= u.wait && farFrom(u, k) < tune.assist_range && !(state.t - k.tried[u.id] < 2) && canSpare(u))
      .sort((a, b) => farFrom(a, k) - farFrom(b, k));
    if (free.length) { k.tried[free[0].id] = state.t; goHelp(free[0], k, on > 0) || on > 0 && goHelp(free[0], k, false); }
  }
}
/** Is there time to turn aside and still defuse? Nobody leaves a teammate who is defusing. */
const canSpare = u => !bomb.defuser && (!bomb.planted || bombLeft() > distToBomb(u) / moveSpeed(u) + defuseTime() + tune.assist_spare);
/** Off to the called enemy k: the short way, or round the ground he is facing (into his back). False when it is too far. */
function goHelp(u, k, around) {
  let cost = null; if (around) { cost = new Float32Array(NX * NZ).fill(1); const fx = Math.sin(k.face), fz = Math.cos(k.face), r = Math.ceil(tune.flank_front / R), cx = Math.floor(k.x / R), cz = Math.floor(k.z / R);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const ix = cx + dx, iz = cz + dz, d = Math.hypot(dx, dz); if (ix >= 0 && iz >= 0 && ix < NX && iz < NZ && d > 2 && d <= r && (dx * fx + dz * fz) / d > 0.2) cost[iz * NX + ix] = 6; } }
  const p = astar(snap(u.x, u.z, u.y), snap(k.x, k.z, k.y), cost), way = p && smooth(p);
  if (!way || pathLen(way) > tune.assist_range * (around ? tune.flank_max : 1)) return false;
  if (!u.help) events.push({ t: state.t, type: 'help', by: u.name, on: k.e.name, around });
  Object.assign(u, { help: k, around, mode: 'assist', path: way, pi: 1, checking: null, crouch: false }); return true;
}
/** The enemy is dead, gone or no longer where he was: back on the way to the bomb. */
function endHelp(u) { u.help = null; if (u.mode === 'assist') { u.mode = 'route'; setPath(u, bomb.node); } }
/** Will the next three metres of his way open a line to the called enemy that he does not have now? */
function peekNext(u, k) {
  if (!u.path || u.pi >= u.path.length) return false; const at = { x: k.x, y: k.y + 1.1, z: k.z }; let a = u, left = 3;
  if (los(eye(u), at)) return false;
  for (let i = u.pi; i < u.path.length && left > 0; i++) { const b = u.path[i], d = farFrom(a, b), n = Math.max(1, Math.ceil(Math.min(d, left)));
    for (let s = 1; s <= n; s++) { const f = Math.min(d, left) * s / n / (d || 1); if (los({ x: a.x + (b.x - a.x) * f, y: (b.y || 0) + 1.6, z: a.z + (b.z - a.z) * f }, at)) return true; }
    left -= d; a = b; }
  return false;
}
/** Would he throw this at that enemy? A defender told to sit still only a frag at a man seen just now, his fire and smoke wait for the bomb. */
function wantsNade(u, k, t) {
  if (u.side === 'atk') return !(t === 'smoke' && u.fall === 'aggr'); // his smoke is for the bomb
  return u.fall !== 'save' || t === 'he' && state.t - k.t < 1;
}
/** A fighter's own throw at a called enemy he does not see (both the bot's fighters and the player's: the person's rule, 2026-12-23). True when he throws. */
function infoNade(u) {
  if (!tune.nade_info || state.t - state.nadeT[u.side] < tune.nade_gap || !u.nades.some(n => !n.thrown) || aim && unitOf(aim.k, aim.i) === u || gear && gear.kind === 'u' && unitOf(gear.k, gear.i) === u) return false; // the player is about to throw it himself
  const mates = units.filter(m => m.alive && m.side === u.side), known = calls(u.side).filter(k => state.t - k.t > 0.2 && state.t - k.t < tune.nade_info);
  for (const k of known) {
    const d = farFrom(u, k), clear = r => mates.every(m => farFrom(m, k) > r + tune.nade_safe || Math.abs(m.y - k.y) > 2.5);
    for (const t of ['flash', 'he', 'molotov', 'smoke']) {
      const n = nadeOf(u, t), key = u.side + k.e.id + t; if (!n || !wantsNade(u, k, t) || n.hand && n.from || // his place was chosen by the player: kept for it
         state.t - (state.nadeOn[key] || -99) < (k.e.alive === undefined ? 99 : 6)) continue;
      let at = k;
      if (t === 'flash') { const p = { x: k.x, y: k.y + 1.3, z: k.z }; if (d < 6 || mates.filter(m => farFrom(m, k) < tune.flash_radius * 0.7 && los(eye(m), p)).length || u.side === 'atk' && !mates.some(m => m.help === k || farFrom(m, k) < 25)) continue; }
      else if (t === 'he' || t === 'molotov') { if (!clear(nadeSize(t) * (t === 'he' ? 0.7 : 1)) || t === 'molotov' && inFire(k)) continue; }
      else if (u.side === 'atk') { // smoke him off the way of those who go past him to the bomb
        if (u.help || !u.path || u.pi >= u.path.length) continue; const p = u.path.slice(u.pi).find(p => farFrom(p, u) < 25 && los({ x: p.x, y: p.y + 1.6, z: p.z }, { x: k.x, y: k.y + 1.3, z: k.z })); if (!p) continue;
        const L = farFrom(p, k); if (L < 8) continue; const q = Math.min(5, L / 2) / L; at = { x: k.x + (p.x - k.x) * q, y: k.y, z: k.z + (p.z - k.z) * q };
      } else if (known.filter(o => farFrom(o, k) < 10).length < 2) continue; // the defence smokes a push of two or more
      if (farFrom(u, at) > nadeRange(t)) continue;
      n.target = nodePos(snap(at.x, at.z, at.y)); state.nadeOn[key] = state.nadeT[u.side] = state.t; u.face = Math.atan2(n.target.x - u.x, n.target.z - u.z);
      throwNade(u, n); events[events.length - 1].info = k.e.name; anim(u, 'idle'); return true;
    }
  }
  return false;
}
function hurt(e, dmg, by, what, head) {
  if (!e.alive) return;
  const was = e.hp; e.hp = Math.max(0, e.hp - dmg); const took = Math.min(dmg, was); if (by) by.dmg += took; state.hits.push({ t: state.t, by: by ? by.name : '', byAtk: by ? by.side === 'atk' : false, who: e.name, whoAtk: e.side === 'atk', what, head: !!head, dmg: took, dead: e.hp <= 0 }); if (by && by.side !== e.side) match.players[by.owner].stats[by.i].dmg += took; e.spotted = true; if (head) headSound(e);
  if (e.hp <= 0) {
    recDeath(e, by, what, head);
    e.alive = false; e.defusing = false; e.help = null; if (e.loot) endLoot(e);
    const gun = weaponOf(e).id; dropGun(e, gun, by && by !== e ? by : null, e.mag, e.stock); e.unarmed = !W(gun).starter;
    if (by && by.alive && by.side !== e.side && what !== 'HE' && los(eye(e), eye(by))) learn(e.side, by); // his last words: where it came from
    if (bomb.defuser === e) { bomb.defuser = null; bomb.progress = 0; }
    match.players[e.owner].stats[e.i].deaths++;
    if (by && by !== e) { by.kills++; if (by.side !== e.side) { const st = match.players[by.owner].stats[by.i]; st.kills++; if (head) st.heads++; } }
    state.kills.push({ t: state.t, by: by ? by.name : '', byAtk: by ? by.side === 'atk' : false, who: e.name, whoAtk: e.side === 'atk', what, head, owner: by && by.side !== e.side ? by.owner : null, wid: by ? weaponOf(by).id : null });
    if (by && by !== e) for (const a of units) if (a.alive && a.side === e.side && a.role !== 'sniper' && Math.hypot(a.x - e.x, a.z - e.z) < tune.trade_range) { a.tradeOn = by; a.tradeT = state.t; }
    events.push({ t: state.t, type: 'kill', by: by && by.name, who: e.name });
    e.deathT = 0; play(e.view, 'idle', 0.1, 0); deathSound(e); markBody(e);
  }
}
/** The grenade that flies: the Meshy model, about four times life size so it reads from above; a plain ball if the model did not load. */
function nadeMesh(type) {
  const src = nadeModels[type];
  if (src) { const m = src.clone(); m.rotation.order = 'YXZ'; m.userData.model = true; return m; }
  const col = type === 'smoke' ? 0xbfc4c8 : type === 'flash' ? 0xfff6c0 : NADE(type).fire ? 0xb5651d : 0x556b2f;
  return new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: col }));
}
// ---- The guns of the dead: whoever carries a worse one goes and takes it ----
const taken = []; // pictures of guns an unseen enemy has carried off: the player still believes they lie there
const drops = []; // guns on the ground: {id, x, y, z, killer, m, by: the fighter going for it}
function clearDrops() { for (const d of [...drops, ...taken]) scene3.remove(d.m); drops.length = taken.length = 0; }
/** Lay a weapon on the ground at a fighter's feet. The free pistol is worth nothing to anyone and stays with him. */
function dropGun(u, id, killer, mag, stock, cond = u.ref.cond) {
  if (W(id).starter || !(stock > 0)) return;
  const m = new THREE.Group(), src = gunHeld[id], a = u.face + 0.9;
  if (src) { const g = src.clone(), k = 1.35 * ARMORY.hold[id].len / src.userData.size.x; g.scale.multiplyScalar(k); g.rotation.x = -Math.PI / 2; m.add(g); } // a third larger than life, to be seen from above
  const ring = ringMesh(0.75, 0xffd84a, 0.07, 0.8); ring.position.y = 0.02; m.add(ring);
  const d = { id, x: u.x, y: u.y, z: u.z, killer: killer || null, from: u, mag, stock, cond, m, by: null };
  const q = nodePos(snap(u.x + Math.sin(a) * 1.1, u.z + Math.cos(a) * 1.1, u.y)), on = farFrom(q, u) < 1.6 && Math.abs(q.y - u.y) < 0.5 ? q : u; // beside the body, clear of its cross, never inside a wall
  m.position.set(on.x, on.y + 0.09, on.z); m.rotation.y = a; scene3.add(m); drops.push(d);
  m.visible = !u.alive || match.spectate || u.side === state.side || !!u.seen; // what an unseen enemy throws down shows once somebody looks there
}
/** Does one of the player's fighters see this place? */
const inView = d => units.some(u => u.alive && u.side === state.side && farFrom(u, d) < tune.sight_range && levelSee(u, d) && los(eye(u), { x: d.x, y: d.y + 0.5, z: d.z }));
const betterGun = (u, d) => W(d.id).price - weaponOf(u).price >= tune.pickup_gain;
/** Nothing more pressing: no enemy, no bomb work, no order to save himself, and the bomb leaves the time. */
const freeToLoot = u => u.alive && !u.hidden && !u.target && !u.falling && !u.duck && !u.defusing && !u.planting && u.blind <= 0 && u.mode !== 'save' && !u.help && !bomb.defuser && bomb.planter !== u && (u.side === 'atk' ? canSpare(u) : !state.plantAlarm || u.retook && u.mode === 'hold');
const inFlames = d => fires.some(f => Math.hypot(f.x - d.x, f.z - d.z) < tune.fire_radius + 0.3 && Math.abs(f.y - d.y) < 1.5);
/** Five times a second: every free gun on the ground goes to the worst armed of those near enough, then to the nearest. */
function lootStep() {
  if (state.t < state.lootT) return; state.lootT = state.t + 0.2;
  for (const d of drops) if (!d.m.visible && inView(d)) d.m.visible = true;
  for (let k = taken.length - 1; k >= 0; k--) if (inView(taken[k])) { scene3.remove(taken[k].m); taken.splice(k, 1); }
  for (const d of drops) {
    if (d.by && (d.by.loot !== d || !d.by.alive)) d.by = null;
    if (d.by || inFlames(d)) continue;
    const near = units.filter(u => !u.loot && betterGun(u, d) && freeToLoot(u) && state.t >= u.wait && state.t - u.lastShot > 0.4 && farFrom(u, d) < (u === d.killer ? tune.pickup_killer : tune.pickup_range))
      .sort((a, b) => (b.heirOf === d.from) - (a.heirOf === d.from) || weaponOf(a).price - weaponOf(b).price || farFrom(a, d) - farFrom(b, d)); // who took the dead man's place takes his gun
    for (const u of near) {
      const way = astar(snap(u.x, u.z, u.y), snap(d.x, d.z, d.y)), path = way && smooth(way); if (!path || pathLen(path) > (u === d.killer ? tune.pickup_killer : tune.pickup_range)) continue;
      u.lootBack = { mode: u.mode, path: u.path && u.pi < u.path.length ? u.path.slice(u.pi) : null, at: { x: u.x, y: u.y, z: u.z }, runLeft: u.runLeft, knife: u.knife, knifeLeft: u.knifeLeft };
      Object.assign(u, { loot: d, mode: 'loot', path, pi: 1, checking: null, crouch: false, hidden: false, knife: false }); d.by = u; break;
    }
  }
}
/** His role read again after he changed his gun. */
const legacyRole = u => { const L = legacy(u.ref, match.players[u.owner]); return { role: L.role, style: L.style, hear: L.hear, hides: L.hides }; };
/** Back to what he was doing: along the rest of his way, or (a defender) to the place he left. */
function endLoot(u) {
  const b = u.lootBack; if (u.loot && u.loot.by === u) u.loot.by = null; u.loot = u.lootBack = null;
  if (u.mode !== 'loot') return; // a call or an alarm has already sent him elsewhere
  Object.assign(u, { mode: b.mode, path: null, runLeft: b.runLeft, knife: b.knife, knifeLeft: b.knifeLeft });
  if (b.path) { setPath(u, b.path[0], b.path[0].y); if (u.path) u.path = u.path.concat(b.path.slice(1)); }
  else if (u.side === 'def') { u.mode = 'relocate'; setPath(u, b.at, b.at.y); }
}
/** A fighter on his way to a gun. False when he has given it up and thinks on as usual. */
function goLoot(u, dt) {
  const d = u.loot;
  if (u.mode !== 'loot' || !drops.includes(d) || !freeToLoot(u) || inFlames(d) || !u.path) { endLoot(u); return false; }
  if (u.pi < u.path.length) { followPath(u, dt, 'run'); return true; }
  const old = weaponOf(u).id, left = u.mag, rest = u.stock, worn = u.ref.cond, w = W(d.id), shown = match.spectate || u.side === state.side; drops.splice(drops.indexOf(d), 1);
  if (shown || inView(d) || !d.m.visible) scene3.remove(d.m); else taken.push(d);
  takeGun(u, w.id, d.stock, d.mag, d.cond); if (u.role === 'sniper' && w.cls !== 'sniper') Object.assign(u, legacyRole(u));  Object.assign(u, buffMods(match.players[u.owner], u.ref)); // his from now on, also next round if he lives
  dropGun(u, old, null, left, rest, worn); u.busy = tune.pickup_time; events.push({ t: state.t, type: 'pickup', by: u.name, side: u.side, gun: w.id, old });
  if (shown) { toast(tr`${u.name} подобрал ${w.name}`); tone(740, 0.07, 'triangle', 0.15); }
  endLoot(u); anim(u, 'crouch_idle'); return true;
}
function throwNade(u, n) {
  const from = { x: u.x, y: u.y + 1.6, z: u.z }, to = n.target, d = Math.hypot(to.x - from.x, to.z - from.z);
  const flight = Math.max(0.5, d / 15);
  const m = nadeMesh(n.type); m.position.set(from.x, from.y, from.z); m.rotation.y = Math.atan2(to.x - from.x, to.z - from.z); scene3.add(m);
  flying.push({ type: n.type, from, to, t: 0, flight, pop: n.type === 'smoke' ? flight : Math.max(flight, tune.grenade_fuse), m, by: u, arc: Math.min(8, 1.5 + d * 0.22) });
  n.thrown = true; u.busy = tune.throw_time; blastSound('throw', u);
  events.push({ t: state.t, type: 'throw', by: u.name, nade: n.type });
}
const byHand = u => match.players[u.owner].human;
const unitOf = (k, i) => units.find(u => u.owner === k && u.i === i);
const nadeOf = (u, t) => u && u.nades.find(n => !n.thrown && n.type === t); // the grenade of kind t he still holds
const nadeSize = t => t === 'smoke' ? tune.smoke_radius : t === 'flash' ? tune.flash_radius : NADE(t).fire ? tune.fire_radius : tune.he_radius;
/** The player throws a fighter's grenade of kind t to a point on the floor; false (with the reason shown) when it cannot be done. */
function throwAt(k, i, t, at) {
  const u = unitOf(k, i), n = nadeOf(u, t); if (state.phase !== 'live' || !u || !n) return false;
  const no = !u.alive ? tr('погиб') : u.defusing || u.planting ? tr('занят бомбой') : u.busy > 0 ? tr('ещё бросает') : Math.hypot(at.x - u.x, at.z - u.z) > nadeRange(n.type) ? tr('не добросит, это слишком далеко') : '';
  if (no) { toast(`${u.name}: ${no}`); tone(160, 0.08, 'square', 0.08); return false; }
  n.target = at; u.face = Math.atan2(at.x - u.x, at.z - u.z); throwNade(u, n); return true;
}
/** The throw the player asks for by hand. */
const handThrow = (k, i, t, at) => throwAt(k, i, t, at);
function popNade(g) {
  if (g.type !== 'smoke') scareHens(g.to.x, g.to.z, tune.hen_noise * 1.4);
  scene3.remove(g.m);
  const p = { x: g.to.x, y: g.to.y + 0.3, z: g.to.z };
  if (g.type === 'smoke') {
    const grp = new THREE.Group(); grp.position.set(p.x, g.to.y, p.z);
    if (FX.on) FX.smoke(p.x, g.to.y, p.z, tune.smoke_radius, tune.smoke_duration); else for (let k = 0; k < 14; k++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, transparent: true, opacity: 0.85, roughness: 1, depthWrite: false }));
      const a = k / 14 * Math.PI * 2, rr = k < 7 ? 0.45 : 0.2;
      s.position.set(Math.cos(a) * rr, 0.6 + (k % 3) * 0.55, Math.sin(a) * rr); grp.add(s);
    }
    grp.scale.setScalar(0.1); scene3.add(grp);
    smokes.push({ x: p.x, z: p.z, y: g.to.y, r: 0, t: 0, m: grp }); blastSound('smoke', p);
  } else if (NADE(g.type).fire) {
    startFire(g.to, g.by);
  } else if (g.type === 'flash') {
    for (const u of units) {
      if (!u.alive) continue; const d = Math.hypot(u.x - p.x, u.z - p.z);
      if (d > tune.flash_radius || !los(eye(u), p)) continue;
      const b = tune.flash_max * (1 - d / tune.flash_radius) * (u.side === g.by.side ? 0.5 : 1) + 0.3;
      u.blind = Math.max(u.blind, b); u.target = null;
    }
    if (FX.on) FX.flash(p.x, p.y, p.z); else addBoom(p, 0xffffff, 2.4, 0.35); blastSound('flash', p);
  } else {
    for (const u of units) {
      if (!u.alive) continue; const d = Math.hypot(u.x - p.x, u.z - p.z);
      if (d > tune.he_radius || !los(p, eye(u))) continue;
      let dmg = tune.he_damage * (1 - d / tune.he_radius); if (u.armor > 0) dmg *= tune.he_armor_pen;
      hurt(u, Math.round(dmg), g.by, 'HE', false);
    }
    if (FX.on) FX.blast(p.x, p.y, p.z, 1, tune.he_radius); else addBoom(p, 0xff7a2a, 3.2, 0.5); blastSound('he', p); jolt(p, 1);
  }
  events.push({ t: state.t, type: 'pop', nade: g.type });
}
/** Molotov / incendiary: a burning patch on the ground; a smoke puts it out. */
function startFire(at, by) {
  if (smokes.some(k => Math.hypot(k.x - at.x, k.z - at.z) < tune.smoke_radius + tune.fire_radius * 0.5)) { if (FX.on) FX.steam(at.x, at.y, at.z); else addBoom({ x: at.x, y: at.y, z: at.z }, 0x9a9a9a, 1.2, 0.4); return; }
  const grp = new THREE.Group(); grp.position.set(at.x, at.y, at.z);
  const r = tune.fire_radius, tongues = [];
  if (!FX.on) for (let k = 0; k < 40; k++) { const a = k * 2.399, rr = Math.sqrt((k + 0.5) / 40) * r * 0.92;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: 0xff7a1a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.position.set(Math.cos(a) * rr, 0.5, Math.sin(a) * rr); sp.userData.ph = (k * 0.618) % 1; sp.renderOrder = 6; grp.add(sp); tongues.push(sp); }
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.35, depthWrite: false }));
  scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.07; grp.add(scorch);
  scene3.add(grp); fires.push({ x: at.x, y: at.y, z: at.z, t: 0, by, m: grp, tongues, scorch, fx: FX.fire(at.x, at.y, at.z, r, tune.fire_duration) }); blastSound('fire', at);
  if (by && by.side === 'atk') for (const q of slots) if (Math.hypot(q.x - at.x, q.z - at.z) < tune.fire_radius && Math.abs(q.y - at.y) < 1.5) state.cleared.add(q.name); // burnt out: whoever sits there is heard burning
  events.push({ t: state.t, type: 'fire', by: by && by.name });
}
const inFire = u => fires.find(f => Math.hypot(u.x - f.x, u.z - f.z) < tune.fire_radius && Math.abs(u.y - f.y) < 1.5);
// ---- Nobody goes into the flames (the person's rule, 2026-12-27): round them, or a wait at the edge ----
/** The first burning place on his way within reach metres: {i: the point of the way behind it, d: metres to it}. */
function fireAhead(u, reach) {
  let a = u, gone = 0, out = !inFlames(u); const deep = !!inFire(u); // at the very edge only a step inwards counts
  for (let i = u.pi; i < u.path.length && gone < reach; i++) { const b = u.path[i], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.25));
    for (let k = 1; k <= n && gone + d * k / n <= reach; k++) { const q = k / n, x = a.x + (b.x - a.x) * q, z = a.z + (b.z - a.z) * q, burns = inFlames({ x, y: groundY(x, z, a.y + (b.y - a.y) * q), z }); // the ground under the point: on a slope the ends of a leg lie elsewhere
      if (!burns) out = true; else if (out || !deep && inFire({ x: a.x + (b.x - a.x) * q, y: u.y, z: a.z + (b.z - a.z) * q })) return { i, d: gone + d * q }; }
    gone += d; a = b; }
  return null;
}
/** The nav node he stands on, or the nearest one beside him that is not in the flames; -1 when there is none. */
function dryNode(u) {
  let best = -1, bd = 9; for (const d of [0, 0.5, 1]) for (let a = 0; a < 8; a++) { const c = snap(u.x + Math.sin(a * Math.PI / 4) * d, u.z + Math.cos(a * Math.PI / 4) * d, u.y); if (c < 0) continue; const p = nodePos(c), far = farFrom(p, u); if (far < bd && Math.abs(p.y - u.y) < 0.7 && !inFlames(p)) { best = c; bd = far; } }
  return best;
}
/** Before every step: he goes round a fire on his way wherever there is a way round, otherwise he stops at its edge until it burns out. True when he has to stand. */
function fireStop(u) {
  if (!fires.length) return false; const hit = fireAhead(u, tune.fire_look); if (!hit) return false;
  if (state.t >= (u.fireT || 0)) { u.fireT = state.t + 0.5;
    const past = u.path.findIndex((p, i) => i >= hit.i && !inFlames(p)), from = past < 0 ? -1 : dryNode(u), way = from < 0 ? null : astar(from, snap(u.path[past].x, u.path[past].z, u.path[past].y), null, true);
    if (way) { const round = smooth(way, true), more = pathLen(round) - pathLen([u, ...u.path.slice(u.pi, past + 1)]);
      if (more < tune.fire_round && clearWalk(u, round[0], !inFlames(u))) { const path = [...round, ...u.path.slice(past + 1)]; if (u.duck && u.duck.path === u.path) u.duck.path = path; u.path = path; u.pi = 1; const next = fireAhead(u, tune.fire_edge); return !!next; } } }
  return hit.d < tune.fire_edge;
}
/** The quickest way out of the flames he stands in. */
function fireExit(u) {
  const spots = new Set(); for (const d of [1, 2, 3, 4, 5, 6.5]) for (let a = 0; a < 12; a++) spots.add(snap(u.x + Math.sin(a * Math.PI / 6) * d, u.z + Math.cos(a * Math.PI / 6) * d, u.y));
  const near = [...spots].filter(c => c >= 0).map(c => ({ c, p: nodePos(c) })).filter(q => Math.abs(q.p.y - u.y) < 1.2 && !inFlames(q.p)).sort((a, b) => farFrom(a.p, u) - farFrom(b.p, u)).slice(0, 5);
  let best = null; for (const { c } of near) { const way = astar(snap(u.x, u.z, u.y), c), path = way && smooth(way); if (path && path.length > 1 && (!best || pathLen(path) < pathLen(best))) best = path; } return best;
}
/** A fire has landed on him: he drops everything and runs out of it. Only a defuser who will finish alive stays. True while he runs. */
function leaveFire(u, dt) {
  if (u.fleeing) { if (u.path === u.fleeing.path && u.pi < u.path.length && inFlames(u)) { u.target = null; u.moving = false; followPath(u, dt, 'run'); return true; } const d = u.fleeing, own = u.path === d.path; u.fleeing = null; if (own) { u.runLeft = d.runLeft; goBack(u, d); } return false; }
  if (!inFire(u) || u.falling) return false;
  if (u.defusing && bomb.defuser === u && (defuseTime() - bomb.progress) * tune.fire_dps < u.hp) return false;
  const path = fireExit(u); if (!path) return false;
  if (bomb.defuser === u) { bomb.defuser = null; bomb.progress = 0; } if (u.planting) bomb.plantT = 0;
  const old = u.duck; u.duck = null; u.fleeing = old && old.path === u.path ? { ...old, path } : wayBack(u, path);
  Object.assign(u, { defusing: false, planting: false, hidden: false, crouch: false, knife: false, target: null, path, pi: 1 }); events.push({ t: state.t, type: 'flee_fire', by: u.name }); followPath(u, dt, 'run'); return true;
}
/** A burning fighter is heard: every enemy within hearing knows where he is and goes to finish him (the person's rule, 2026-12-27). */
function burnCry(u) {
  burnSound(u, state.t - (u.burnT ?? -9) > tune.burn_cry * 2); u.burnT = state.t; events.push({ t: state.t, type: 'burn_cry', by: u.name }); const side = u.side === 'atk' ? 'def' : 'atk';
  if (!units.some(e => e.alive && e.side === side && farFrom(e, u) < tune.burn_hear)) return;
  noteContact(side, u, true); learn(side, u); state.intel[side].get(u.id).burn = state.t;
}
function updateFires(dt) {
  for (let k = fires.length - 1; k >= 0; k--) {
    const f = fires[k]; f.t += dt;
    const out = f.t > tune.fire_duration || smokes.some(s => s.r > 1 && Math.hypot(s.x - f.x, s.z - f.z) < s.r + tune.fire_radius * 0.5);
    if (out) { FX.douse(f.fx); if (f.t < tune.fire_duration) FX.steam(f.x, f.y, f.z); scene3.remove(f.m); fires.splice(k, 1); continue; }
    for (const u of units) {
      if (!u.alive || Math.hypot(u.x - f.x, u.z - f.z) > tune.fire_radius || Math.abs(u.y - f.y) > 1.5) continue;
      u.burn = (u.burn || 0) + tune.fire_dps * dt; if (u.burn >= 1) { const d = Math.floor(u.burn); u.burn -= d; hurt(u, d, f.by, tr('Огонь'), false); if (u.alive && state.t - (u.burnT ?? -9) > tune.burn_cry) burnCry(u); }
      // a fighter standing still in the fire (holding, guarding, waiting) steps out of it
      if (u.alive && !u.defusing && !u.planting && (!u.path || u.pi >= u.path.length)) {
        const a = Math.atan2(u.x - f.x, u.z - f.z) || rng() * 6.28, d = tune.fire_radius + 1.5;
        setPath(u, { x: f.x + Math.sin(a) * d, z: f.z + Math.cos(a) * d }, u.y); if (u.side === 'def') u.mode = 'relocate';
      }
    }
  }
}
function drawFires(t) {
  for (const f of fires) { const fade = Math.min(1, (tune.fire_duration - f.t) / 1.5, f.t / 0.3); f.scorch.material.opacity = 0.35 * fade;
    for (const sp of f.tongues) { const p = (sp.userData.ph + t * 1.6) % 1, sc = (0.6 + Math.sin(p * Math.PI) * 0.9) * fade;
      sp.position.y = 0.1 + p * 0.9; sp.scale.set(sc * 0.42, sc * 0.85, 1); sp.material.opacity = Math.sin(p * Math.PI) * 0.6 * fade; sp.material.color.setHSL(0.07 - p * 0.05, 1, 0.55); } }
}
// ---- Fog of war (the person's rule): in the fight the map is dark except where the player's fighters see now; ----
// places seen earlier stay half-lit. The map's own materials read a small texture, one texel per nav cell.
const FOG = { tex: null, data: null, seen: null, last: -9, u: { fogTex: { value: null }, fogOn: { value: 0 }, fogSize: { value: new THREE.Vector2(1, 1) }, skyT: { value: 0 }, noiseTex: { value: null } } };
/** Box blur over the nav cells, r cells each way, in both directions. */
function blurCells(a, t, r) {
  for (const [src, dst, st, n, m, ln] of [[a, t, 1, NX, NZ, NX], [t, a, NX, NZ, NX, 1]]) for (let q = 0; q < m; q++) { const o = q * ln; let sum = 0;
    for (let k = -r; k < n; k++) { const hi = Math.min(n - 1, k + r), lo = k - r - 1; if (k === -r) { for (let e = -r; e <= r; e++) sum += src[o + Math.max(0, Math.min(n - 1, e)) * st]; k = 0; dst[o] = sum / (2 * r + 1); continue; }
      sum += src[o + hi * st] - src[o + Math.max(0, lo) * st]; dst[o + k * st] = sum / (2 * r + 1); } }
}
function fogInit(root) {
  FOG.data = new Uint8Array(NX * NZ * 4).fill(255); FOG.seen = new Uint8Array(NX * NZ); FOG.val = new Float32Array(NX * NZ); FOG.tmp = new Float32Array(NX * NZ); FOG.now = new Float32Array(NX * NZ);
  FOG.tex = new THREE.DataTexture(FOG.data, NX, NZ, THREE.RGBAFormat); FOG.tex.magFilter = FOG.tex.minFilter = THREE.LinearFilter; FOG.tex.needsUpdate = true;
  FOG.u.fogTex.value = FOG.tex; FOG.u.fogSize.value.set(NX * R, NZ * R);
  fogMats(root);
}
/** Let the materials under root darken with the fog. */
function fogMats(root) {
  root.traverse(m => { if (!m.isMesh) return; for (const mat of [].concat(m.material)) { if (mat.userData.fog) continue; mat.userData.fog = true;
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, FOG.u);
      sh.vertexShader = 'varying vec3 vFogW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFogW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform sampler2D fogTex, noiseTex; uniform float skyT; uniform float fogOn; uniform vec2 fogSize; varying vec3 vFogW;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb *= 1.0 - 0.16 * smoothstep(0.5, 0.72, texture2D(noiseTex, vFogW.xz / 95.0 + skyT * vec2(0.006, 0.0025)).r);\n float fw = texture2D(fogTex, vFogW.xz / fogSize).r; vec3 fc = gl_FragColor.rgb * (0.22 + 0.78 * fw); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(dot(fc, vec3(0.3, 0.59, 0.11))), fc, 0.35 + 0.65 * fw), fogOn);'); if (mat.userData.paint) mat.userData.paint(sh); };
    mat.customProgramCacheKey = () => 'fog' + (mat.userData.look || ''); mat.needsUpdate = true; } });
}
/** Cast rays from every living fighter of the player's side over the sight grid; smoke stops them. While the round is bought and planned everything is under the fog but a small light around the own squad (the person's rule, 2026-12-23). */
function updateFog() {
  if (!FOG.tex) return;
  const plan = scene === 'plan', on = plan && !(planStep === 'plan' && state.side === 'atk') || scene === 'play' && state.phase !== 'plan' && !match.spectate; FOG.u.fogOn.value = on ? 1 : 0;
  if (!on) return;
  const eyes = units.filter(u => u.alive !== false && u.side === state.side).map(u => plan ? { x: u.view.wrap.position.x, z: u.view.wrap.position.z } : u);
  if (plan) { const key = eyes.map(e => e.x.toFixed(1) + ',' + e.z.toFixed(1)).join(' '); if (key === FOG.key) return; FOG.key = key; FOG.last = -9; }
  else { FOG.key = ''; if (state.t - FOG.last < 0.15 && FOG.last >= 0) return; FOG.last = state.t; }
  const vis = new Uint8Array(NX * NZ), step = R * 0.5, maxD = plan ? tune.plan_light : tune.sight_range;
  for (const u of eyes) {
    const at0 = !plan && !!inSmoke(u);
    for (let k = 0; k < 360; k++) { const a = k / 360 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); let deep = 0;
      for (let d = 0; d < maxD; d += step) { const x = u.x + dx * d, z = u.z + dz * d, i = cellIdx(x, z); if (i < 0) break;
        vis[i] = 1; if (!SIGHT[i] && d > R) break;
        if (!plan && smokes.some(s => s.r > 0.5 && Math.hypot(s.x - x, s.z - z) < s.r)) { if ((deep += step) > tune.smoke_depth) break; } else if (deep && !at0) break; } }
  }
  for (let pass = 0; pass < 3; pass++) { const v0 = vis.slice(); for (let i = 0; i < NX * NZ; i++) { // light walls next to a lit floor (their tops and faces)
    if (v0[i] || SIGHT[i]) continue; const ix = i % NX;
    if ((ix > 0 && v0[i - 1]) || (ix < NX - 1 && v0[i + 1]) || v0[i - NX] || v0[i + NX]) vis[i] = 2; } }
  for (let i = 0; i < NX * NZ; i++) { if (vis[i] && !plan) FOG.seen[i] = 1; const v = vis[i] ? 255 : FOG.seen[i] ? 110 : 0; FOG.val[i] = v; }
  blurCells(FOG.val, FOG.tmp, 3); blurCells(FOG.val, FOG.tmp, 2); // no steps along the edge of sight, only a soft shade
  const fresh = plan || state.t < 0.2; for (let i = 0; i < NX * NZ; i++) { FOG.now[i] += (FOG.val[i] - FOG.now[i]) * (fresh ? 1 : 0.45); FOG.data[i * 4] = FOG.data[i * 4 + 1] = FOG.data[i * 4 + 2] = FOG.now[i]; }
  FOG.tex.needsUpdate = true;
}
// ---- Hens (the person's idea, 2026-12-23): they wander, peck and run from fighters, shots and blasts. The round never reads them. ----
const hens = [], HEN = { coats: null, mat: null, seed: 1, noise: [] };
const henRnd = () => { HEN.seed = (HEN.seed * 48271) % 2147483647; return HEN.seed / 2147483647; }; // a chain of its own, so hens never shift the round's dice
/** Shapes of a hen facing +z, feet at y 0, in metres: each part is one mesh with colours in its vertices; plume is the colour of her feathers. */
function henParts(plume) {
  const bake = list => { const pos = [], nor = [], col = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), c = new THREE.Color();
    for (const [g0, hex, p, rot = [0, 0, 0], sc = [1, 1, 1]] of list) { const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...sc)));
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.set(hex); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return o; };
  const ball = new THREE.SphereGeometry(1, 14, 10), cone = new THREE.ConeGeometry(1, 1, 8), rod = new THREE.CylinderGeometry(1, 1, 1, 6), W0 = plume, SH = new THREE.Color(plume).multiplyScalar(0.72), RED = 0xc8281e, YEL = 0xe0a032, BLK = 0x15110d;
  const leg = [[ball, W0, [0, -0.02, 0], [0, 0, 0], [0.034, 0.045, 0.04]], [rod, YEL, [0, -0.085, 0], [0, 0, 0], [0.008, 0.1, 0.008]], ...[-0.45, 0, 0.45].map(a => [rod, YEL, [Math.sin(a) * 0.025, -0.134, Math.cos(a) * 0.025], [Math.PI / 2, 0, -a], [0.006, 0.055, 0.006]]), [rod, YEL, [0, -0.134, -0.015], [Math.PI / 2, 0, 0], [0.006, 0.03, 0.006]]];
  return {
    body: bake([[ball, W0, [0, 0.235, -0.01], [-0.12, 0, 0], [0.092, 0.09, 0.14]], [ball, W0, [0, 0.25, 0.075], [0, 0, 0], [0.072, 0.082, 0.078]], [ball, SH, [0, 0.195, -0.03], [0, 0, 0], [0.075, 0.065, 0.105]],
      ...[-0.5, -0.25, 0, 0.25, 0.5].map(a => [ball, a ? W0 : SH, [Math.sin(a) * 0.05, 0.33, -0.165], [-0.75, 0, -a * 0.7], [0.018, 0.085, 0.034]])]),
    head: bake([[ball, W0, [0, 0.045, 0.012], [0.3, 0, 0], [0.043, 0.088, 0.045]], [ball, W0, [0, 0.12, 0.036], [0, 0, 0], [0.037, 0.038, 0.042]], [cone, YEL, [0, 0.114, 0.092], [Math.PI / 2, 0, 0], [0.013, 0.042, 0.013]],
      ...[0, 1, 2].map(k => [ball, RED, [0, 0.163 - Math.abs(k - 1) * 0.006, 0.058 - k * 0.022], [0, 0, 0], [0.007, 0.02, 0.014]]), ...[-1, 1].flatMap(d => [[ball, RED, [d * 0.01, 0.086, 0.074], [0, 0, 0], [0.008, 0.018, 0.01]], [ball, BLK, [d * 0.033, 0.126, 0.05], [0, 0, 0], [0.006, 0.007, 0.007]]])]),
    wing: bake([[ball, W0, [0, -0.03, -0.045], [-0.2, 0, 0], [0.018, 0.055, 0.098]], [ball, SH, [0, -0.035, -0.105], [-0.35, 0, 0], [0.012, 0.03, 0.055]]]),
    leg: bake(leg) };
}
/** A new brood for the round: where they live comes from MAPDATA.hens. */
function placeHens() {
  if (!HEN.coats) { HEN.coats = [0xf4efe4, 0x9a5228, 0x4a3a30, 0xd8b070].map(henParts); HEN.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); }
  for (const h of hens) scene3.remove(h.g); hens.length = 0; HEN.noise.length = 0; HEN.seed = 1 + (match.seed * 31 + match.round * 7919) % 2147483646;
  for (const nest of MAPDATA.hens) {
    const c = nest.at === 'spawn' ? { ...spawnPts[2] } : nest.at === 'plant' ? { x: bomb.x, y: bomb.y, z: bomb.z } : nest;
    for (let k = nest.min + Math.floor(henRnd() * (nest.max - nest.min + 1)); k > 0; k--) {
      let at = null; for (let n = 0; n < 60 && !at; n++) { const a = henRnd() * 6.283, d = 1 + henRnd() * tune.hen_roam, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (henFree(x, z, c.y) && !hens.some(h => Math.hypot(h.x - x, h.z - z) < 0.8)) at = { x, z }; }
      if (!at) { const p = nodePos(snap(c.x, c.z, c.y)); at = { x: p.x, z: p.z }; }
      const g = new THREE.Group(), mat = HEN.mat, coat = HEN.coats[(hens.length + match.round) % HEN.coats.length], add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
      const h = { g, x: at.x, z: at.z, y: groundY(at.x, at.z, c.y), home: { x: c.x, z: c.z }, face: henRnd() * 6.283, to: null, wait: henRnd() * 3, fear: 0, step: 0, peck: 0, t: henRnd() * 9,
        body: add(coat.body, 0, 0, 0), head: add(coat.head, 0, 0.285, 0.105), wings: [-1, 1].map(d => add(coat.wing, d * 0.088, 0.275, 0.03)), legs: [-1, 1].map(d => add(coat.leg, d * 0.042, 0.142, 0)) };
      g.scale.setScalar(tune.hen_size); scene3.add(g); fogMats(g); hens.push(h);
    }
  }
  moveHens(0);
}
/** Floor a hen can stand on: walkable round her, and no step up or down from y. */
const henFree = (x, z, y) => [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].every(([a, b]) => { const i = cellIdx(x + a, z + b); return i >= 0 && walkable(i) && Math.abs(groundY(x + a, z + b, y) - y) < 0.35; });
const scareHens = (x, z, r) => HEN.noise.push({ x, z, r });
/** One frame of the hens: read the fighters and noises, never write to them. */
function moveHens(dt) {
  if (!hens.length) return; const live = scene === 'play' && state.phase === 'live';
  if (live) for (const u of units) if (u.alive && state.t - u.lastShot < 0.1 && u.lastShot >= 0) scareHens(u.x, u.z, tune.hen_noise);
  for (const h of hens) {
    h.t += dt; h.fear = Math.max(0, h.fear - dt);
    let from = null; if (dt && live) for (const u of units) if (u.alive && u.moving && Math.abs(u.y - h.y) < 1.5 && Math.hypot(u.x - h.x, u.z - h.z) < tune.hen_scare) from = u;
    for (const n of HEN.noise) if (Math.hypot(n.x - h.x, n.z - h.z) < n.r) from = from || n;
    if (from && h.fear < 0.9) { // off she goes: the freest way that leads away
      const away = Math.atan2(h.x - from.x, h.z - from.z); h.to = null;
      for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) { const a = away + turn + (henRnd() - 0.5) * 0.4; let d = 0; while (d < 5 && henFree(h.x + Math.sin(a) * (d + 0.3), h.z + Math.cos(a) * (d + 0.3), h.y)) d += 0.3; if (d > 1.2) { h.to = { x: h.x + Math.sin(a) * d, z: h.z + Math.cos(a) * d }; break; } }
      if (h.fear === 0 && h.g.visible && live && !simFast()) for (const [k, f] of [[0, 900], [90, 1150], [190, 820]]) setTimeout(() => tone(f, 0.07, 'sawtooth', 0.025), k);
      h.fear = 1.6; h.peck = 0;
    }
    if (h.to) {
      const dx = h.to.x - h.x, dz = h.to.z - h.z, d = Math.hypot(dx, dz), v = (h.fear > 0 ? tune.hen_run : tune.hen_walk) * dt, k = d ? Math.min(1, v / d) : 1, nx = h.x + dx * k, nz = h.z + dz * k;
      let turn = Math.atan2(dx, dz) - h.face; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); h.face += turn * Math.min(1, dt * 9);
      if (d < 0.05 || dt && !henFree(nx, nz, h.y)) { h.to = null; h.wait = h.fear > 0 ? 0.1 : 1 + henRnd() * 4; } else { h.x = nx; h.z = nz; h.y = groundY(nx, nz, h.y); h.step += v * 17; }
    } else if ((h.wait -= dt) <= 0) { // peck at the ground, or stroll on; far from home she turns back
      const far = Math.hypot(h.x - h.home.x, h.z - h.home.z) > tune.hen_roam;
      if (!far && h.peck <= 0 && henRnd() < 0.5) { h.peck = 1.4; h.wait = 1.6 + henRnd() * 2; }
      else { h.wait = 0.5; for (let n = 0; n < 6 && !h.to; n++) { const a = far ? Math.atan2(h.home.x - h.x, h.home.z - h.z) + (henRnd() - 0.5) * 2 : henRnd() * 6.283, d = 0.6 + henRnd() * 1.8; let ok = true; for (let q = 0.3; q <= d; q += 0.3) ok = ok && henFree(h.x + Math.sin(a) * q, h.z + Math.cos(a) * q, h.y); if (ok) h.to = { x: h.x + Math.sin(a) * d, z: h.z + Math.cos(a) * d }; } }
    }
    h.peck = Math.max(0, h.peck - dt); const run = h.fear > 0 && !!h.to, sw = h.to ? Math.sin(h.step) : 0, dip = h.peck > 0 ? Math.max(0, Math.sin((1.4 - h.peck) * 9)) ** 0.6 : 0;
    h.g.position.set(h.x, h.y + (run ? Math.abs(sw) * 0.03 : 0), h.z); h.g.rotation.y = h.face; h.body.rotation.x = run ? 0.16 : dip * 0.2;
    h.legs[0].rotation.x = sw * 0.75; h.legs[1].rotation.x = -sw * 0.75;
    h.head.rotation.x = run ? 0.35 : dip * 2.05; h.head.position.z = 0.105 + (h.to ? Math.cos(h.step * 2) * 0.014 : 0); h.head.rotation.y = h.to || dip ? 0 : Math.sin(h.t * 0.9) * 0.6 * (Math.sin(h.t * 0.37) > 0 ? 1 : 0.3);
    h.wings.forEach((w, k) => { w.rotation.z = (k ? 1 : -1) * (run ? 0.55 + Math.sin(h.t * 34) * 0.55 : 0.06); });
    h.g.visible = !(FOG.u.fogOn.value && scene === 'play') || FOG.now[cellIdx(h.x, h.z)] > 90; // in the fight a hen out of sight would give an unseen enemy away
  }
  HEN.noise.length = 0;
}
function addBoom(p, col, r, t) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }));
  m.position.set(p.x, p.y + 0.5, p.z); scene3.add(m); booms.push({ m, t, t0: t, r });
}
function setPath(u, to, yPref) {
  const a = snap(u.x, u.z, u.y), b = typeof to === 'number' ? to : snap(to.x, to.z, yPref);
  const p = astar(a, b); u.path = p ? smooth(p) : null; u.pi = 1;
}
function nearestUncleared(u) {
  let best = null, bd = 1e9;
  for (const s of slots) { if (state.cleared.has(s.name)) continue; const d = Math.hypot(s.x - u.x, s.z - u.z) + Math.abs(s.y - u.y) * 4; if (d < bd) { bd = d; best = s; } }
  return best;
}
/** Seconds until the blast; no end while the bomb is not planted yet. */
const bombLeft = () => bomb.planted ? tune.bomb_time - (state.t - bomb.plantedAt) : Infinity;
const bombDist = new Map(); // metres on foot from a nav node to the bomb's place
function distToBomb(u) {
  const a = snap(u.x, u.z, u.y); if (!bombDist.has(a)) { const p = astar(a, bomb.node); bombDist.set(a, p ? pathLen(smooth(p)) : 1e9); }
  return bombDist.get(a);
}
/** The second of the round at which the bomb is planted: the roulette's number (wheel.js). */
const plantAt = () => state.plantAt ?? tune.plant_at;
/** Who goes to plant: the nearest to the bomb of those who can be spared, one with a sniper rifle last. */
function pickPlanter() {
  const all = units.filter(d => d.side === 'def' && d.alive), sit = all.filter(d => d.role !== 'sniper'); return (sit.length ? sit : all).reduce((b, d) => !b || distToBomb(d) < distToBomb(b) ? d : b, null);
}
/** A number too small to walk to the plant in time: the one who plants begins the round beside the bomb. */
function plantReady() {
  const u = pickPlanter(); if (!u || distToBomb(u) / moveSpeed(u) < plantAt()) return; const p = nodePos(bomb.node);
  Object.assign(u, { x: p.x, y: p.y, z: p.z, path: null, hidden: false, trail: [{ x: p.x, y: p.y, z: p.z }], crumbs: [{ x: p.x, y: p.y, z: p.z, d: 0 }] }); bomb.planter = u; u.view.wrap.position.set(p.x, p.y, p.z);
}
/** The defender nearest to the plant leaves in time to start planting at that second; if he falls, the next nearest goes. */
function plantStep(dt) {
  if (bomb.planted) return;
  if (bomb.planter && !bomb.planter.alive) { bomb.planter = null; bomb.plantT = 0; }
  const u = bomb.planter;
  if (!u) {
    if (state.t < plantAt() - 15) return; const best = pickPlanter();
    if (best && state.t + distToBomb(best) / moveSpeed(best) >= plantAt()) { bomb.planter = best; best.path = null; best.hidden = false; }
    return;
  }
  if (u.planting && (bomb.plantT += dt) >= tune.plant_time) {
    bomb.planted = true; bomb.plantedAt = state.t; u.planting = false; events.push({ t: state.t, type: 'planted', by: u.name });
    announce('planted'); toast(tr`Бомба заложена: ${tune.bomb_time} с до взрыва`);
    if (!state.plantAlarm) { const s = slots.find(s => s.name === u.slot); if (s) { u.mode = 'relocate'; setPath(u, { x: s.x, z: s.z }, s.y); } } // back to his spot
  }
}
/** What the planter does while no enemy is in sight. */
function thinkPlanter(u, dt) {
  const d = Math.hypot(bomb.x - u.x, bomb.z - u.z), burning = fires.some(f => Math.hypot(f.x - bomb.x, f.z - bomb.z) < tune.fire_radius + 0.5);
  if (burning && d < tune.fire_radius + 4 && !inFire(u)) { u.planting = false; bomb.plantT = 0; u.path = null; u.crouch = true; anim(u, 'crouch_idle'); return; }
  if (d < 1.2 && !burning) { u.path = null; u.crouch = true; if (state.t >= plantAt()) u.planting = true; anim(u, 'crouch_idle'); return; }
  if (!u.path || u.pi >= u.path.length) setPath(u, bomb.node);
  u.crouch = false; if (u.path) followPath(u, dt, 'run'); else anim(u, 'idle');
}
/** One simulation step of the round. */
function simStep(dt) {
  recStep(); state.t += dt;
  const left = bombLeft();
  // grenades in the air, smoke clouds, effects
  for (let k = flying.length - 1; k >= 0; k--) {
    const g = flying[k]; g.t += dt; const s = Math.min(1, g.t / g.flight);
    g.m.position.set(g.from.x + (g.to.x - g.from.x) * s, g.from.y + (g.to.y + 0.15 - g.from.y) * s + Math.sin(Math.PI * s) * g.arc, g.from.z + (g.to.z - g.from.z) * s);
    if (g.m.userData.model) g.m.rotation.x = Math.PI / 2 + s * Math.PI * 2 * Math.max(1, Math.round(g.flight * 1.7)); // tumbles, and ends up lying on its side
    if (g.t >= g.pop) { flying.splice(k, 1); popNade(g); }
  }
  for (let k = smokes.length - 1; k >= 0; k--) {
    const s = smokes[k]; s.t += dt;
    const grow = Math.min(1, s.t / 1.2), fade = Math.max(0, Math.min(1, (tune.smoke_duration - s.t) / 2));
    s.r = tune.smoke_radius * grow * (fade > 0.3 ? 1 : fade);
    s.m.scale.setScalar(Math.max(0.1, tune.smoke_radius * grow) * 0.62);
    s.m.children.forEach(c => c.material.opacity = 0.85 * fade);
    if (s.t > tune.smoke_duration) { scene3.remove(s.m); smokes.splice(k, 1); }
  }
  updateFires(dt);
  // who sees whom; slots seen by attackers are cleared
  for (const u of units) {
    if (!u.alive) continue;
    { const now = !!inSmoke(u); if (u.wasSmoke && !now) u.smokeOut = state.t; u.wasSmoke = now; }
    u.blind = Math.max(0, u.blind - dt); u.busy = Math.max(0, u.busy - dt);
    if (u.side === 'atk' && u.blind <= 0) for (const s of slots) {
      if (state.cleared.has(s.name)) continue;
      const d = Math.hypot(s.x - u.x, s.z - u.z);
      if (d < (u.check ? 9 : 15) && levelSee(u, s) && los(eye(u), { x: s.x, y: s.y + 1.0, z: s.z }) && !units.some(t => t.alive && t.side === 'def' && t.slot === s.name)) state.cleared.add(s.name);
    }
  }
  // the defenders hear runners and the defuse
  for (const t of units) {
    if (t.side !== 'def' || !t.alive) continue;
    for (const c of units) if (c.side === 'atk' && c.alive && c.moving && (c.knife || !walks(c)) && Math.hypot(c.x - t.x, c.z - t.z) < tune.hear_run_range) { t.heard.set(c.id, state.t); noteContact('def', c, true); }
  }
  intelStep(); lootStep(); runCalls(); plantStep(dt);
  if (Math.floor(state.t * 4) !== Math.floor((state.t - dt) * 4)) for (const u of units) if (u.alive) { u.trail.push({ x: u.x, y: u.y, z: u.z }); if (u.side !== state.side) u.seenTrail.push(u.seen ? { x: u.x, z: u.z } : null); }
  for (const u of units) if (u.alive) think(u, dt);
  // fog of war: an enemy shows only while one of the player's fighters sees him
  const mine = units.filter(u => u.alive && u.side === state.side), seen = new Set();
  for (const u of mine) for (const e of visibleEnemies(u)) seen.add(e);
  for (const e of units) if (e.side !== state.side) { e.seen = seen.has(e); if (e.seen) e.seenAt = { x: e.x, y: e.y, z: e.z }; }
  // bomb
  if (bomb.defuser) {
    const d = bomb.defuser;
    if (!d.alive || Math.hypot(d.x - bomb.x, d.z - bomb.z) > 1.6) { bomb.defuser = null; bomb.progress = 0; d.defusing = false; }
    else { bomb.progress += dt; if (bomb.progress >= defuseTime()) return endRound('atk', tr('Заряд обезврежен'), d.name + tr(' обезвредил заряд'), 'obj'); }
  }
  if (left <= 0) {
    bomb.exploded = true; if (FX.on) FX.blast(bomb.x, bomb.y + 0.3, bomb.z, 4, tune.bomb_kill_radius); else addBoom({ x: bomb.x, y: bomb.y, z: bomb.z }, 0xffa040, tune.bomb_kill_radius * 0.6, 1.2); jolt(bomb, 2.2); blastSound('bomb', bomb);
    for (const u of units) if (u.alive && Math.hypot(u.x - bomb.x, u.z - bomb.z) < tune.bomb_kill_radius) hurt(u, 500, null, tr('Заряд'), false);
    return endRound('def', tr('Заряд взорвался'), tr('Атака не успела за ') + tune.bomb_time + tr(' с после закладки'), 'obj');
  }
  if (!bomb.planted && state.t >= tune.round_time && !(bomb.planter && bomb.planter.planting)) return endRound('atk', tr('Бомба не заложена'), tr('Защита не успела за ') + tune.round_time + tr(' с'), 'obj');
  if (!units.some(u => u.side === 'atk' && u.alive)) return endRound('def', tr('Атака уничтожена'), tr('Все бойцы атаки погибли'), 'elim');
  if (!units.some(u => u.side === 'def' && u.alive)) return endRound('atk', tr('Защита уничтожена'), tr('Все защитники погибли'), 'elim');
}
function think(u, dt) {
  u.moving = false; reloadStep(u, dt);
  if (u.busy > 0) { anim(u, 'idle'); return; }
  if (leaveFire(u, dt)) return;
  let vis = visibleEnemies(u);
  if (u.hidden) { for (const e of vis) { noteContact(u.side, e, false); learn(u.side, e); } // he keeps quiet, but his mates hear from him
    if (bomb.defuser || u.spotted || opensUp(u, vis)) { u.hidden = false; u.opened = true; u.quietT = 0; } else vis = []; }
  // keep defusing whatever happens: a defuse-task fighter never stops for a fight
  if (u.defusing) { if (bomb.defuser === u) { anim(u, 'crouch_idle'); return; } u.defusing = false; }
  if (u.falling) { // running to the next hiding place, he does not shoot
    if (u.path && u.pi < u.path.length) { u.target = null; u.crouch = false; followPath(u, dt, 'run'); return; }
    u.falling = false; u.mode = 'hold'; u.crouch = true; u.hpMark = u.hp;
  }
  if (u.side === 'def' && u.mode === 'hold' && underNade(u) && fallBack(u)) { anim(u, 'run'); return; }
  if (duckAway(u, vis, dt)) return;
  if (vis.length) {
    if (u.planting) { u.planting = false; bomb.plantT = 0; } // he drops the bomb and fights
    for (const e of vis) noteContact(u.side, e, false);
    if (!u.target || !vis.includes(u.target)) {
      vis.sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
      u.target = vis[0]; u.react = reactionFor(u, u.target); u.burst = 0; u.fireCd = 0;
      if (u.knife) { u.knife = false; u.react += tune.draw_time; } // knife away, gun out
      if (u.target.hidden) u.target.spotted = true;
    }
    for (const e of vis) learn(u.side, e); // after his own reaction is set: only the others gain from the call
    const e = u.target; u.face = Math.atan2(e.x - u.x, e.z - u.z); u.quietT = 0;
    if (u.side === 'def' && (u.style === 'kill' || u.opened || (u.style !== 'rat' && heardBy(u, e)))) u.crouch = false; // he peeks: up and shooting
    u.react -= dt;
    if (u.react <= 0) {
      u.fireCd -= dt;
      while (u.fireCd <= 0 && e.alive && rounds(u) > 0) { fire(u, e); u.fireCd += 60 / weaponOf(u).rpm; }
      if (rounds(u) <= 0) startReload(u);
      anim(u, 'shoot');
    } else anim(u, u.crouch ? 'crouch_idle' : 'idle');
    return;
  }
  if (u.target) { u.target = null; u.burst = 0; }
  if (state.t - u.lastShot > 0.4) u.burst = 0;
  if (u.loot && goLoot(u, dt)) return;
  if (u.side === 'def') return thinkDef(u, dt);
  if (u.mode === 'save') { if (u.path && u.pi < u.path.length) followPath(u, dt, 'run'); else anim(u, 'idle'); return; }
  { const n = dueNade(u); if (n) { u.face = Math.atan2(n.target.x - u.x, n.target.z - u.z); throwNade(u, n); anim(u, 'idle'); return; } } // the plan of the grenades: routes.js
  if (waitsToThrow(u)) { anim(u, 'idle'); return; }
  if (plantSmoke(u) || infoNade(u)) return;
  if (snipePost(u)) return;
  // checking spots
  const hot = u.looks === 'none' && state.t - u.shotT > tune.shot_alert ? [] : calls('atk').map(k => k.slot).filter(Boolean); // spots an enemy was called in: he looks there first; a man who checks nothing only when shot at
  if (u.looks !== 'none' || u.checking || hot.length) {
    if (u.checking) {
      u.checkT -= dt; const s = slots.find(s => s.name === u.checking);
      u.face = Math.atan2(s.x - u.x, s.z - u.z); anim(u, 'idle');
      if (u.checkT <= 0) { state.cleared.add(u.checking); u.checking = null; }
      return;
    }
    for (const s of hot.length ? [...slots].sort((a, b) => hot.includes(b.name) - hot.includes(a.name)) : slots) {
      if (state.cleared.has(s.name) || !hot.includes(s.name) && (!wants(u, s) || u.help)) continue; // on his way to help he looks nowhere else
      if (Math.hypot(s.x - u.x, s.z - u.z) < tune.check_range && levelSee(u, s) && los(eye(u), { x: s.x, y: s.y + 1.0, z: s.z })) { u.checking = s.name; u.checkT = tune.check_time; return; }
    }
  }
  const atBomb = Math.hypot(bomb.x - u.x, bomb.z - u.z) < 1.2;
  const tAlive = units.some(t => t.side === 'def' && t.alive);
  const dBomb = Math.hypot(bomb.x - u.x, bomb.z - u.z), guardOther = bomb.defuser && bomb.defuser !== u;
  // a kill-task fighter whose route ends on the plant: once there he defuses even with defenders alive; who arrives later guards him
  if (u.mode === 'route' && u.task === 'kill' && guardOther && dBomb < tune.guard_radius) { u.mode = 'arrived'; u.path = null; }
  if (u.mode === 'route' && !bomb.planted && dBomb < tune.guard_radius * (0.3 + 0.15 * u.i) && Math.abs(u.y - bomb.y) < 1.5) { u.mode = 'arrived'; u.path = null; } // nothing to defuse yet: spread around the plant
  if (u.mode === 'route' && (!u.path || u.pi >= u.path.length)) u.mode = 'arrived';
  if (u.mode === 'arrived') u.reached = true;
  const needDefuse = bomb.planted && (u.task === 'defuse' || u.reached || !tAlive || bombLeft() < defuseTime() + tune.defuse_margin);
  if (u.mode !== 'route' && u.mode !== 'assist') {
    if (!bomb.planted && (u.reached || u.task === 'defuse')) { // the plant is taken before the bomb is down: hold it and wait for the planter
      if (dBomb < tune.guard_radius) { u.mode = 'guard'; u.path = null; u.crouch = true; u.face = Math.atan2(u.x - bomb.x, u.z - bomb.z) + Math.sin(state.t * 0.7 + u.x) * 0.6; anim(u, 'crouch_idle'); return; }
      u.crouch = false; if (u.mode !== 'tobomb' || !u.path || u.pi >= u.path.length) { u.mode = 'tobomb'; setPath(u, bomb.node); }
    } else {
    if (needDefuse && guardOther && dBomb < tune.guard_radius) { // cover the defuser: crouch near the bomb, facing away from it
      u.mode = 'guard'; u.path = null; u.crouch = true; u.face = Math.atan2(u.x - bomb.x, u.z - bomb.z) + Math.sin(state.t * 0.7 + u.x) * 0.6; anim(u, 'crouch_idle'); return;
    }
    if (u.mode === 'guard') u.crouch = false;
    if (needDefuse) {
      if (atBomb && !bomb.defuser) { bomb.defuser = u; u.defusing = true; bomb.progress = 0; events.push({ t: state.t, type: 'defuse_start', by: u.name }); tone(660, 0.1, 'square', 0.1); anim(u, 'crouch_idle'); return; }
      if (atBomb) { anim(u, 'idle'); return; } // a teammate is on it: cover
      if (fires.some(f => Math.hypot(f.x - bomb.x, f.z - bomb.z) < tune.fire_radius + 0.5) && Math.hypot(u.x - bomb.x, u.z - bomb.z) < tune.fire_radius + 4 && !inFire(u)) { u.path = null; anim(u, 'idle'); return; } // wait for the fire on the bomb to burn out
      if (u.mode !== 'tobomb') { u.mode = 'tobomb'; setPath(u, bomb.node); }
    } else if (u.mode !== 'hunt' || !u.path || u.pi >= u.path.length) {
      const s = nearestUncleared(u);
      if (s) { u.mode = 'hunt'; setPath(u, { x: s.x, z: s.z }, s.y); }
      else { const t = units.find(t => t.side === 'def' && t.alive); if (t) { u.mode = 'hunt'; setPath(u, { x: t.x, z: t.z }, t.y); } }
    }
    }
  }
  if (u.role === 'sniper') u.crouch = false; // up from his post
  if (u.path && u.pi < u.path.length) followPath(u, dt, walks(u) && !u.knife ? (u.check ? 'crouch_walk' : 'walk') : 'run');
  else anim(u, 'idle');
}
