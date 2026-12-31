'use strict';
// Поведение ролей атаки и защиты в бою, колл капитана, ход раунда.
// ---- Roles on the move (the person's rules, 2026-12-24) ----
/** Does he look into this spot (looksInto in routes.js). */
const wants = (u, s) => looksInto(u.looks, state.past, s.name);
/** Metres left on his way. */
const wayLeft = u => !u.path || u.pi >= u.path.length ? 0 : farFrom(u, u.path[u.pi]) + pathLen(u.path.slice(u.pi));
/** Who runs has carried his smoke to the plant: onto the bomb, to defuse in it. */
function plantSmoke(u) {
  if (!bomb.planted || u.fall !== 'aggr' || farFrom(u, bomb) > tune.plant_smoke || Math.abs(u.y - bomb.y) > 2.5) return false; const n = nadeOf(u, 'smoke');
  if (!n || n.from || smokes.some(s => farFrom(s, bomb) < tune.smoke_radius) || flying.some(f => f.type === 'smoke' && farFrom(f.to, bomb) < 4)) return false;
  n.target = { x: bomb.x, y: bomb.y, z: bomb.z }; u.face = Math.atan2(bomb.x - u.x, bomb.z - u.z); throwNade(u, n); anim(u, 'idle'); return true;
}
/** Stands and watches the way ahead. */
function lookOut(u) { const to = u.prey || bomb; u.knife = u.creep = false; u.face = Math.atan2(to.x - u.x, to.z - u.z) + Math.sin(state.t * 0.9 + u.i) * 0.5; anim(u, 'idle'); }
/** Where on his way an attacker with a sniper rifle sees furthest ahead: {left: metres of his way still to go from there, at: what he looks at}. Counted once for a way. */
function longView(u) {
  if (u.view_ && u.view_.path === u.path) return u.view_; const way = [{ x: u.x, y: u.y, z: u.z }, ...u.path.slice(u.pi)], L = pathLen(way), best = { path: u.path, left: 0, at: bomb, far: 0 };
  for (let d = Math.min(tune.snipe_from, L * 0.3); d < L - 6; d += 2) { const p = pointAt(way, d), e = { x: p.x, y: p.y + 1.2, z: p.z };
    for (let q = L; q > d + Math.max(best.far, tune.snipe_view); q -= 2) { const t = pointAt(way, q); if (los(e, { x: t.x, y: t.y + 1.2, z: t.z })) { best.left = L - d; best.at = t; best.far = q - d; break; } } }
  return u.view_ = best;
}
/** An attacker with a sniper rifle plays from afar by himself (the person's rule, 2026-12-31): he stops where he sees furthest along his way, covers it and lets the others go in, while there is time and somebody else is alive. True while he stands there. */
function snipePost(u) {
  if (u.role !== 'sniper' || u.mode !== 'route' || !canSpare(u) || state.t > plantAt() + tune.bomb_time * tune.snipe_wait || !units.some(m => m !== u && m.side === 'atk' && m.alive)) return false;
  const v = longView(u), known = calls('atk').sort((a, b) => farFrom(a, u) - farFrom(b, u))[0]; if (!v.far || pathLen([{ x: u.x, y: u.y, z: u.z }, ...u.path.slice(u.pi)]) > v.left) return false;
  const to = known || v.at; u.knife = false; u.crouch = true; u.face = Math.atan2(to.x - u.x, to.z - u.z); anim(u, 'crouch_idle'); return true;
}
/** The way from where he stands onto a line and on to the bomb: {path, len: metres to the line}. */
function joinLine(u, zone) {
  const way = routeFor({ zone, looks: u.looks }, u.i); let bd = 1e9, bk = 1, bp = null;
  for (let k = 1; k < way.length; k++) { const a = way[k - 1], b = way[k], n = Math.max(1, Math.ceil(farFrom(a, b) / 2)); for (let q = 1; q <= n; q++) { const p = { x: a.x + (b.x - a.x) * q / n, y: a.y + (b.y - a.y) * q / n, z: a.z + (b.z - a.z) * q / n }, d = farFrom(p, u) + Math.abs(p.y - u.y) * 4; if (d < bd) { bd = d; bk = k; bp = p; } } }
  const seg = astar(snap(u.x, u.z, u.y), snap(bp.x, bp.z, bp.y)), way1 = seg && smooth(seg);
  if (!way1) { const p = astar(snap(u.x, u.z, u.y), bomb.node); return { path: p ? smooth(p) : null, len: 1e9 }; }
  const link = astar(snap(bp.x, bp.z, bp.y), snap(way[bk].x, way[bk].z, way[bk].y)); return { path: [...way1, ...(link ? smooth(link).slice(1) : []), ...way.slice(bk + 1)], len: pathLen(way1) };
}
// ---- What the defence knows of the attack on its three ways ----
/** Where the defence knows attackers to be: called by a teammate, or running within hearing of one. A defender keeps each place in mind for lurk_memory seconds. */
function lurkKnows(u) {
  const mind = u.mind || (u.mind = new Map()), put = (e, k, t) => mind.set(e.id, { e, x: k.x, y: k.y, z: k.z, face: k.face || 0, t });
  for (const e of units) { if (e.side !== 'atk') continue; if (!e.alive) { mind.delete(e.id); continue; }
    if (units.some(t => t.alive && t.side === 'def' && (t.heard.get(e.id) ?? -9) > state.t - 0.3)) { put(e, e, state.t); continue; }
    const k = state.intel.def.get(e.id), old = mind.get(e.id); if (k && (!old || k.t > old.t)) put(e, k, k.t);
    if (mind.has(e.id) && state.t - mind.get(e.id).t > tune.lurk_memory) mind.delete(e.id); }
  return [...mind.values()];
}
/** The three ways of the attack in steps of 3 m, and places all over the map with the steps they can be seen from. Worked out once: the map does not change. */
let LURK = null;
function lurkMap() {
  if (LURK) return LURK;
  const lanes = MAPDATA.zones.map(z => { const path = lineFor(z.id, 2), len = pathLen(path), at = []; for (let s = 0; s <= len; s += 3) at.push(pointAt(path, s)); return { id: z.id, path, len, at }; }), places = [];
  clearAir(() => { for (let iz = 2; iz < NZ; iz += 4) for (let ix = 2; ix < NX; ix += 4) { const c = iz * NX + ix; if (!walkable(c)) continue; const p = nodePos(snap(ix * R, iz * R, groundY(ix * R, iz * R, 0)));
    places.push({ ...p, seen: lanes.map(l => l.at.map(a => levelSee(a, p) && los({ x: a.x, y: a.y + 1.6, z: a.z }, { x: p.x, y: p.y + 1.1, z: p.z }))) }); } });
  return LURK = { lanes, places };
}
/** Everyone who may still run into him: the attackers the defence knows of, and on a way nobody has been noticed on, somebody running since the start. left: metres he has to the bomb. */
function lurkThreats(known) {
  const { lanes } = lurkMap(), on = known.map(k => { let best = null; lanes.forEach((l, i) => { const n = nearOn(l.path, k); if (!best || n.off < best.off) best = { off: n.off, lane: i, s: n.s, left: l.len - n.s }; }); return { ...k, ...best, k }; });
  lanes.forEach((l, i) => { const s = state.t * tune.knife_speed; if (s < l.len && !on.some(o => o.lane === i)) { const p = pointAt(l.path, s); on.push({ x: p.x, y: p.y, z: p.z, lane: i, s, left: l.len - s, k: null }); } });
  return on;
}
// ---- The defenders in their places (the person's rules, 2026-12-27 and 31) ----
/** Is he shooting, or being shot at, right now? */
const inFight = e => state.t - Math.max(e.lastShot, e.shotT, e.burnT ?? -9) < tune.fight_fresh;
/** A hidden defender sees enemies: does he open up? Under any order when one is upon him or looks into his place: then he comes out first himself. */
function opensUp(u, vis) {
  if (!vis.length || u.style === 'rat') return false;
  if (vis.some(e => farFrom(u, e) < tune.open_near || e.checking === u.slot && u.slot)) return true;
  return u.fall === 'aggr' && (vis.some(inFight) || vis.length <= tune.anchor_brave); // one told to sit still waits until they are upon him; the other starts it himself while they are few
}
/** Fire under his feet, or a frag or a bottle on its way to him. */
const underNade = u => !!inFire(u) || flying.some(f => f.by.side !== u.side && (f.type === 'he' || f.type === 'molotov') && Math.abs(f.to.y - u.y) < 2.5 && farFrom(f.to, u) < nadeSize(f.type) + 1);
/** Fire or smoke on the planted bomb when attackers are near it, a frag at whoever defuses; never on a teammate. */
function bombNade(u) {
  if (!bomb.planted || state.t - (state.bombNadeT ?? -9) < tune.nade_gap) return false;
  const near = bomb.defuser || calls('def').some(k => farFrom(k, bomb) < tune.bomb_nade_near && Math.abs(k.y - bomb.y) < 4) || units.some(e => e.side === 'atk' && e.alive && heardBy(u, e) && farFrom(e, bomb) < tune.bomb_nade_near); if (!near) return false;
  const free = r => !units.some(m => m.alive && m.side === 'def' && farFrom(m, bomb) < r + tune.nade_safe && Math.abs(m.y - bomb.y) < 2.5), burns = inFlames(bomb), clouded = smokes.some(s => farFrom(s, bomb) < s.r || s.t < 1 && farFrom(s, bomb) < tune.smoke_radius);
  const t = !burns && nadeOf(u, 'molotov') && free(tune.fire_radius) ? 'molotov' : bomb.defuser && nadeOf(u, 'he') && free(tune.he_radius * 0.7) ? 'he' : !burns && !clouded && !bomb.defuser && nadeOf(u, 'smoke') && !flying.some(f => farFrom(f.to, bomb) < 3) ? 'smoke' : null; if (!t || farFrom(u, bomb) > nadeRange(t)) return false;
  const n = nadeOf(u, t); if (n.hand && n.from) return false; // the player has a place for it
  n.target = { x: bomb.x, y: bomb.y, z: bomb.z }; state.bombNadeT = state.t; u.face = Math.atan2(bomb.x - u.x, bomb.z - u.z); throwNade(u, n); anim(u, 'idle'); return true;
}
/** Steps of the three ways (3 m each) seen from every hiding place by a man who rises there. Worked out once. */
let SLOTSEE = null;
const slotSee = name => { if (!SLOTSEE) clearAir(() => { SLOTSEE = new Map(slots.map(s => [s.name, lurkMap().lanes.map(l => l.at.map(a => levelSee(a, s) && los({ x: a.x, y: a.y + 1.6, z: a.z }, { x: s.x, y: s.y + 1.6, z: s.z })))])); }); return SLOTSEE.get(name); };
/** A defender told to shoot first hears where they come from: to a free place that looks onto their way, if he gets there first. */
function betterPlace(u) {
  if (u.moves >= tune.anchor_moves || !u.slot || state.t < (u.placeT || 0)) return false; u.placeT = state.t + 1;
  const T = lurkThreats(lurkKnows(u)).filter(t => t.k).sort((a, b) => a.left - b.left)[0]; if (!T) return false; const v = tune.knife_speed;
  const worth = (s, way) => slotSee(s.name)[T.lane].reduce((n, seen, a) => n + (seen && (a * 3 - T.s) / v > way / v + 1 && a * 3 - T.s < 60 ? 1 : 0), 0), now = worth({ name: u.slot }, 0);
  let best = null; for (const s of slots) { if (farFrom(s, u) > tune.anchor_reach || distToBomb(s) > 45 || units.some(t => t !== u && t.alive && t.side === 'def' && t.slot === s.name)) continue; const w = worth(s, farFrom(s, u) * 1.3); if (w >= now + 4 && (!best || w > best.w)) best = { s, w }; }
  if (!best) return false; const p = astar(snap(u.x, u.z, u.y), snap(best.s.x, best.s.z, best.s.y)), path = p && smooth(p); if (!path || pathLen(path) > tune.anchor_reach * 1.4 || worth(best.s, pathLen(path)) < now + 3) return false;
  u.moves++; Object.assign(u, { slot: best.s.name, mode: 'relocate', hidden: false, path, pi: 1 }); events.push({ t: state.t, type: 'change', by: u.name, slot: best.s.name }); return true;
}
/** Where the Sniper keeps his rifle: the first point he can see on the way of whoever is nearest to the bomb. */
function snipeFace(u) {
  if (state.t >= (u.aimT || 0) && u.slot) { u.aimT = state.t + 0.5; const see = slotSee(u.slot); u.aimAt = null;
    for (const T of lurkThreats(lurkKnows(u)).sort((a, b) => a.left - b.left)) { const a = see[T.lane].findIndex((seen, a) => seen && a * 3 >= T.s); if (a >= 0) { u.aimAt = lurkMap().lanes[T.lane].at[a]; break; } } }
  if (u.aimAt) u.face = Math.atan2(u.aimAt.x - u.x, u.aimAt.z - u.z); return !!u.aimAt;
}
/** Nobody is called: he looks the way the person drew for his hiding place (2026-12-27); where two ways are drawn, one after the other. */
function spotLook(u) { const s = slots.find(s => s.name === u.slot); if (s) u.face = s.look[Math.floor(state.t / tune.look_turn) % s.look.length]; }
/** A hiding place with several ways to look (the person's rule, 2026-12-28): the news of an enemy picks the way. He looks where the known enemy nearest to the bomb will come into his sight. False when nobody is known of. */
function spotAim(u) {
  const s = slots.find(s => s.name === u.slot); if (!s || s.look.length < 2) return false;
  if (state.t >= (u.lookT || 0)) { u.lookT = state.t + 0.5; u.lookAt = null;
    const T = lurkThreats(lurkKnows(u)).filter(t => t.k).sort((a, b) => a.left - b.left)[0];
    if (T) { const a = slotSee(s.name)[T.lane].findIndex((seen, a) => seen && a * 3 >= T.s), p = a < 0 ? T : lurkMap().lanes[T.lane].at[a], to = Math.atan2(p.x - u.x, p.z - u.z), off = l => Math.abs(Math.atan2(Math.sin(l - to), Math.cos(l - to)));
      const way = s.look.reduce((b, l) => off(l) < off(b) ? l : b); u.lookAt = off(way) < tune.look_free || off(way) > 1.6 ? to : way; } } // near a drawn way: right at him; behind his back: he turns round
  if (u.lookAt === null) return false; u.face = u.lookAt; return true;
}
/** The attack is on the plant: inside its area on the same floor, or this close to the bomb. */
const onPlant = c => Math.abs(c.y - bomb.y) < 1.5 && (inArea(c.x, c.z, MAPDATA.plant.area) || farFrom(c, bomb) < tune.plant_alert_radius);
/** A defender with no enemy in sight: get to the spot, hold it in his role, throw, change, defend the bomb. */
function thinkDef(u, dt) {
  if (bomb.planter === u && !bomb.planted) return thinkPlanter(u, dt);
  const calm = u.fall === 'save';
  if (u.mode !== 'move') {
    const n = dueNade(u); if (n) { u.face = Math.atan2(n.target.x - u.x, n.target.z - u.z); throwNade(u, n); anim(u, 'idle'); return; }
    if ((u.role === 'anchor' || bomb.defuser) && bombNade(u) || infoNade(u)) return;
    const c = !byHand(u) && !(u.role === 'anchor' && calm) && u.nades.find(n => !n.thrown && !n.from && n.target && farFrom(n.target, u) <= nadeRange(n.type)
      && units.some(c => c.side === 'atk' && c.alive && (calledRight(u, c) || heardBy(u, c)) && farFrom(c, n.target) < tune.t_nade_trigger));
    if (c) { u.face = Math.atan2(c.target.x - u.x, c.target.z - u.z); throwNade(u, c); anim(u, 'idle'); return; }
  }
  // the attack got to the plant (or started the defuse): every defender drops what he does and defends the bomb (the person's rule, 2026-12-27)
  if (!state.plantAlarm && (bomb.defuser || units.some(c => c.side === 'atk' && c.alive && onPlant(c)))) { state.plantAlarm = true; events.push({ t: state.t, type: 'plant_alarm' }); }
  if (state.plantAlarm && !u.retook && (!calm || bomb.defuser || state.recall)) { // one told to sit to the end leaves his place only for the defuse
    Object.assign(u, { creep: false, retook: true, hidden: false, opened: true, knife: false });
    if (!(u.mode === 'hold' && farFrom(u, bomb) < tune.guard_from && levelSee(u, bomb) && los({ x: u.x, y: u.y + 1.6, z: u.z }, { x: bomb.x, y: bomb.y + 1.1, z: bomb.z }))) { u.mode = 'retake'; setPath(u, bomb.node); } // who has the bomb before him defends it from his cover
  }
  if (u.path && u.pi < u.path.length) { u.crouch = false; followPath(u, dt, 'run'); return; }
  if (u.mode === 'move' || u.mode === 'relocate') { const s = slots.find(s => s.name === u.slot); if (s && s.on && farFrom(s, u) < 2.5) Object.assign(u, { x: s.x, y: s.y, z: s.z }); u.mode = 'hold'; // up onto the crate
    u.knife = false; u.quietT = tune.hide_again; }
  u.quietT += dt;
  if (u.mode === 'hold' && !u.retook) {
    if (u.role === 'anchor' && calm && u.kills > u.killsSeen && u.quietT >= tune.change_wait) { u.killsSeen = u.kills; if (!calls('def').some(k => farFrom(k, u) < tune.change_clear) && fallBack(u)) return; } // one down and nobody else near: another cover
    if (u.role === 'anchor' && !calm && betterPlace(u)) return;
    if (u.hides && !u.hidden && u.quietT >= tune.hide_again && !bomb.defuser) { u.hidden = true; u.spotted = u.opened = false; }
  }
  const aimed = u.role === 'sniper' && snipeFace(u) || u.mode === 'hold' && !u.retook && spotAim(u), k = !aimed && calls('def').sort((a, b) => b.t - a.t)[0]; if (k) u.face = Math.atan2(k.x - u.x, k.z - u.z); // turned to where the last enemy was called
  else if (!aimed && u.mode === 'hold' && !u.retook) spotLook(u);
  u.crouch = true; // defenders sit in their spots (the person's rule) and stand up only to shoot
  anim(u, 'crouch_idle');
}
/** Off to the nearest free hiding place that the enemies in sight neither see nor stand closer to. False when there is none: he stays and fights. */
function fallBack(u) {
  if (u.mode !== 'hold' || bomb.planter === u && !bomb.planted || bomb.defuser || u.retook || state.t - u.fellAt < tune.fall_pause) return false;
  const foes = units.filter(e => e.alive && e.side !== u.side && los(eye(u), eye(e)));
  const near = slots.filter(s => s.name !== u.slot && !units.some(t => t.alive && t.side === 'def' && t.slot === s.name)).map(s => {
    const seen = foes.some(e => los(eye(e), { x: s.x, y: s.y + 1.1, z: s.z })), closer = foes.some(e => Math.hypot(e.x - s.x, e.z - s.z) < Math.hypot(e.x - u.x, e.z - u.z) - 2);
    return { s, w: seen || closer ? 1e9 : Math.hypot(s.x - u.x, s.z - u.z) + Math.abs(s.y - u.y) * 3 }; }).filter(q => q.w < tune.fall_range).sort((a, b) => a.w - b.w);
  for (const { s } of near.slice(0, 3)) {
    setPath(u, { x: s.x, z: s.z }, s.y); if (!u.path || pathLen(u.path) > tune.fall_range) continue;
    u.slot = s.name; u.mode = 'relocate'; u.falling = true; u.fellAt = state.t; u.target = null; u.hidden = false; u.knife = false; events.push({ t: state.t, type: 'fall_back', by: u.name, slot: s.name }); return true;
  }
  u.path = null; u.fellAt = state.t; return false;
}
function followPath(u, dt, clip) {
  if (fireStop(u)) { const p = u.path[u.pi]; u.face = Math.atan2(p.x - u.x, p.z - u.z); anim(u, 'idle'); return; }
  let step = moveSpeed(u) * dt;
  while (step > 0 && u.pi < u.path.length) {
    const p = u.path[u.pi], dx = p.x - u.x, dz = p.z - u.z, d = Math.hypot(dx, dz);
    if (d < 1e-4) { u.pi++; continue; }
    if (fires.length && !inFire(u) && inFire({ x: u.x + dx * Math.min(1, step / d), y: u.y, z: u.z + dz * Math.min(1, step / d) })) { u.fireT = 0; anim(u, 'idle'); return; } // whatever has sent him: not one step into the flames
    u.face = Math.atan2(dx, dz); u.moving = true; u.movedT = state.t; u.gait = clip === 'run' ? 'run' : 'walk';
    u.runLeft -= Math.min(d, step);
    if (u.knife && (u.knifeLeft -= Math.min(d, step)) <= 0) u.knife = false;
    u.odo += Math.min(d, step);
    if (d <= step) { u.x = p.x; u.z = p.z; u.y = p.y; u.pi++; step -= d; }
    else { u.x += dx / d * step; u.z += dz / d * step; step = 0; u.y = groundY(u.x, u.z, p.layer || (u.path[u.pi - 1] || {}).layer ? BR[5] : (bridgeCell[cellIdx(u.x, u.z)] && p.layer !== undefined ? BR[4] : u.y)); }
  }
  if (u.pi >= u.path.length && u.mode === 'retake') u.mode = 'hold';
  const c = u.crumbs[u.crumbs.length - 1]; if (u.side === 'atk' && u.odo - c.d > 0.3) u.crumbs.push({ x: u.x, y: u.y, z: u.z, d: u.odo });
  anim(u, clip);
}
function anim(u, clip) { u.clip = clip; }
function freeSlotNear(c, u) {
  let best = null, bd = 1e9;
  for (const s of slots) { if (units.some(t => t !== u && t.alive && t.side === 'def' && t.slot === s.name)) continue; const d = Math.hypot(s.x - c.x, s.z - c.z) + Math.abs(s.y - c.y) * 3; if (d < bd) { bd = d; best = s; } }
  return best;
}
/** The captain's call (ТЗ 6.5): once a round per side, carried out after a short delay, like a voice order. */
function callCaptain(side, type) {
  if (state.phase !== 'live' || state.callUsed[side] || type === 'switch') return false;
  state.callUsed[side] = type; state.calls.push({ side, type, at: state.t + tune.call_delay });
  events.push({ t: state.t, type: 'call', side, call: type }); tone(520, 0.12, 'sine', 0.2); tone(780, 0.12, 'sine', 0.15);
  return true;
}
function runCalls() {
  // the bot calls too: a late push when the clock runs out, a retake when its spots are lost
  for (const p of match.players) {
    if (p.human || state.callUsed[p.side]) continue;
    const left = bombLeft(), mine = units.filter(u => u.alive && u.side === p.side).length;
    if (p.side === 'atk' && left < 14 && !bomb.defuser && mine) callCaptain('atk', 'push');
    if (p.side === 'def' && state.contact.def && mine >= 3 && units.filter(u => u.alive && u.side === 'atk').length <= 2) callCaptain('def', 'retake');
  }
  for (const c of state.calls) {
    if (c.done || state.t < c.at) continue; c.done = true;
    const mine = units.filter(u => u.alive && u.side === c.side);
    if (c.side === 'atk' && c.type === 'push') for (const u of mine) { Object.assign(u, { help: null, task: 'defuse', move: 'run', check: false, wait: 0, checking: null, reached: true, mode: 'arrived', path: null }); }
    if (c.side === 'atk' && c.type === 'save') for (const u of mine) { u.help = null; u.mode = 'save'; u.wait = 0; u.defusing = false; if (bomb.defuser === u) { bomb.defuser = null; bomb.progress = 0; } setPath(u, { x: u.trail[0].x, z: u.trail[0].z }, 0); }
    if (c.side === 'def' && c.type === 'retake') state.plantAlarm = state.recall = true;
    if (c.side === 'def' && c.type === 'collapse') { const at = state.contact.def || { x: bomb.x, y: bomb.y, z: bomb.z };
      for (const u of mine) { const s = freeSlotNear(at, u); if (s) { u.slot = s.name; u.mode = 'relocate'; u.hidden = false; u.retook = true; setPath(u, { x: s.x, z: s.z }, s.y); } } }
    if (c.side === 'def' && c.type === 'save') for (const u of mine) { u.style = 'rat'; u.opened = false; u.hidden = true; u.spotted = false; u.hear = 'sit'; u.retook = true; }
    events.push({ t: state.t, type: 'call_done', side: c.side, call: c.type });
  }
}
function endRound(winner, title, why, how = 'elim') {
  state.result = { winner, title, why, how };
  if (stopped()) resume(); aim = gear = null; drawAim(null); $('#ghost').style.display = 'none'; controls.enabled = true;
  state.phase = 'over'; events.push({ t: state.t, type: 'round_end', winner, title });
  for (const u of units) u.view.wrap.visible = true; // the round is over: show everyone
  tone(winner === 'atk' ? 784 : 196, 0.5, 'triangle', 0.2);
  state.result.money = settle(winner, how); recFrame(); dossierSettle(winner);
  drawReview(); follow = false; frameMap(); scene = 'results'; showResults();
}
/** Money, score, loss streaks, saved gear and "Засветы" after a round (ТЗ 5.5, 6.1, 9). */
function settle(winner, how) {
  const win = sideOwner(winner), lose = foeOf(win), out = { [win.k]: [], [lose.k]: [] };
  win.score++;
  const add = (p, n, why) => { if (!n) return; p.bank = Math.min(tune.max_bank, p.bank + n); out[p.k].push([why, n]); };
  add(win, (how === 'obj' ? tune.win_obj : tune.win_elim) * win.size, tr('победа'));
  add(lose, Math.min(tune.loss_max, tune.loss_base + tune.loss_step * lose.loss) * lose.size, tr('бонус за поражение') + (lose.loss ? tr(' (серия ') + (lose.loss + 1) + ')' : ''));
  for (const p of match.players) { const kills = state.kills.filter(k => k.owner === p.k); add(p, kills.reduce((s, k) => s + (k.wid ? W(k.wid).kill : 0), 0), tr('фраги ×') + kills.length); }
  lose.loss = Math.min(4, lose.loss + 1); win.loss = Math.max(0, win.loss - 1);
  for (const u of units) {
    const f = u.ref;
    f.own = u.alive ? { weapon: f.weapon, ammo: u.stock === Infinity ? 0 : u.stock, cond: f.cond, armor: u.armor >= 1 ? f.armor : 0, pts: Math.max(0, Math.floor(u.armor)), util: Object.fromEntries(u.nades.filter(n => !n.thrown).map(n => [n.type, true])) } : bare();
    if (!f.own.ammo) Object.assign(f.own, { weapon: STARTER, cond: 'new' }); // an empty gun is thrown away
    Object.assign(f, f.own, { util: { ...f.own.util } }); aimNades(f);
  }
  { const p = sideOwner('atk'); p.past.unshift(state.held); p.past.length = Math.min(5, p.past.length); }
  for (const p of match.players) { p.ghosts.unshift([...state.spotted[p.side].values()]); p.ghosts.length = Math.min(2, p.ghosts.length); }
  return out;
}
/** The review (ТЗ 7.2): fog off, every fighter's route drawn over the map for a few seconds. */
const reviewGfx = new THREE.Group(); scene3.add(reviewGfx);
function clearReview() { for (const c of [...reviewGfx.children]) { reviewGfx.remove(c); c.geometry && c.geometry.dispose(); } }
function drawReview() {
  clearReview();
  for (const u of units) { const pts = [...u.trail, { x: u.x, y: u.y, z: u.z }]; if (pts.length > 1) reviewGfx.add(lineMesh(pts, u.side === 'atk' ? '#5aa0ff' : '#ff8a2a', u.side !== state.side, 0.35)); }
}
