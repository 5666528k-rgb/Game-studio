'use strict';
// Поведение ролей атаки и защиты в бою, колл капитана, ход раунда.
// ---- Roles on the move (the person's rules, 2026-12-24) ----
/** Does he look into this spot: everywhere, only where the enemy sat in the last rounds, or nowhere. */
const wants = (u, s) => u.looks === 'all' || u.looks === 'past' && state.past.has(s.name);
/** Metres left on his way. */
const wayLeft = u => !u.path || u.pi >= u.path.length ? 0 : farFrom(u, u.path[u.pi]) + pathLen(u.path.slice(u.pi));
/** Those who run behind the Entry. */
const follows = u => u.role === 'support' || u.role === 'sniper';
/** A Support's own look into a hiding place the Entry has passed by. He lets it be when he falls too far behind, and an aggressive one also when the Entry is in a fight. True while he looks. */
function ownLook(u, dt) {
  const L = u.lead, calm = u.fall === 'save'; if (!L) return false;
  if (!calm && (L.target || inFight(L))) { u.glance = null; return false; }
  if (!u.glance) { if (L.odo - (u.onTrail ?? 0) > tune.support_gap + tune.support_lag * (calm ? 1.5 : 1)) return false;
    const s = slots.find(s => !state.cleared.has(s.name) && Math.hypot(s.x - u.x, s.z - u.z) < tune.check_range && levelSee(u, s) && los(eye(u), { x: s.x, y: s.y + 1, z: s.z })); if (!s) return false; u.glance = s.name; u.checkT = tune.check_time; }
  const s = slots.find(s => s.name === u.glance); u.checking = u.glance; u.knife = false; u.face = Math.atan2(s.x - u.x, s.z - u.z); anim(u, 'idle');
  if ((u.checkT -= dt) <= 0) { state.cleared.add(u.glance); u.glance = u.checking = null; } return true;
}
/** The calm Support minds the other hiding places first: he joins the Entry's fight when all of them are checked, or when somebody aims at him. */
function guardsFirst(u, vis) {
  if (u.side !== 'atk' || u.role !== 'support' || u.fall !== 'save' || !u.lead || !u.lead.target || u.target || vis.some(e => e.target === u || !inFight(e))) return false;
  for (const e of vis) learn('atk', e); return true;
}
/** The aggressive Entry has carried his smoke to the plant: onto the bomb, to defuse in it. */
function plantSmoke(u) {
  if (!bomb.planted || u.role !== 'entry' || farFrom(u, bomb) > tune.plant_smoke || Math.abs(u.y - bomb.y) > 2.5) return false; const n = nadeOf(u, 'smoke');
  if (!n || n.from || smokes.some(s => farFrom(s, bomb) < tune.smoke_radius) || flying.some(f => f.type === 'smoke' && farFrom(f.to, bomb) < 4)) return false;
  n.target = { x: bomb.x, y: bomb.y, z: bomb.z }; u.face = Math.atan2(bomb.x - u.x, bomb.z - u.z); throwNade(u, n); anim(u, 'idle'); return true;
}
/** Stands and watches the way ahead. */
function lookOut(u) { const to = u.prey || bomb; u.knife = u.creep = false; u.face = Math.atan2(to.x - u.x, to.z - u.z) + Math.sin(state.t * 0.9 + u.i) * 0.5; anim(u, 'idle'); }
/** The attack's Lurker: along the empty line until he knows of an enemy, then round into his back. False when he goes on like anybody else. */
function atkLurk(u, dt) {
  if (u.mode !== 'route' && u.mode !== 'lurk' || !canSpare(u)) { if (u.mode === 'lurk') { u.mode = 'arrived'; u.creep = false; } return false; }
  if (state.t >= (u.lurkT || 0)) { u.lurkT = state.t + tune.lurk_think;
    const known = calls('atk'), prey = known.filter(k => farFrom(k, u) < tune.lurk_reach).sort((a, b) => farFrom(a, u) - farFrom(b, u))[0], w = (prey || u.mode === 'lurk') && lurkWay(u, prey || bomb, known);
    if (w) { if (u.mode !== 'lurk') events.push({ t: state.t, type: 'lurk', by: u.name }); Object.assign(u, { mode: 'lurk', path: w, pi: 1, prey }); } }
  if (u.mode !== 'lurk') { // nobody is known yet: near the plant he goes quietly, so that he is not waited for
    const quiet = u.mode === 'route' && farFrom(u, bomb) < tune.lurk_short && state.t < tune.lurk_late; u.creep = quiet; if (quiet) u.knife = false; if (!quiet) u.move = 'run';
    if (quiet && u.path && u.pi < u.path.length) { followPath(u, dt, 'walk'); return true; } return false;
  }
  if (u.prey && u.prey.e.alive && inFront(u.prey, u) && farFrom(u, u.prey) > tune.lurk_quiet && (u.held || 0) < tune.lurk_hold && state.t - u.shotT > 1) { u.held = (u.held || 0) + dt; lookOut(u); return true; } // he is being looked for: let the man turn away
  if (!u.path || u.pi >= u.path.length) { u.mode = 'arrived'; u.creep = false; return false; }
  const near = !!u.prey && farFrom(u, u.prey) < tune.lurk_quiet; if (near) u.knife = false; u.creep = near; u.crouch = false; followPath(u, dt, near ? 'walk' : 'run'); return true;
}
/** Every Support and Sniper finds the Entry of his line; where there is none the first of them goes ahead and the rest follow him. */
function pickLeads() {
  for (const u of units) {
    if (u.side !== 'atk' || !u.alive || !follows(u) || u.mode !== 'route' && u.mode !== 'follow') { u.lead = null; continue; }
    const up = m => m.alive && m !== u && m.side === 'atk' && m.zone === u.zone && !m.reached && !m.defusing && ['route', 'assist', 'loot', 'hunt'].includes(m.mode);
    let best = null; if (canSpare(u)) { const mates = units.filter(m => up(m) && m.role === 'entry'), pool = mates.length ? mates : units.filter(m => m.alive && m.side === 'atk' && follows(m) && m.zone === u.zone && (m.mode === 'route' || m.mode === 'follow')).sort((a, b) => (a.role === 'sniper') - (b.role === 'sniper')).slice(0, 1).filter(m => m !== u);
      best = pool.reduce((b, m) => !b || wayLeft(m) < wayLeft(b) ? m : b, null);
      if (u.lead && pool.includes(u.lead) && wayLeft(u.lead) < wayLeft(best) + 6) best = u.lead; } // the same one until another is clearly ahead
    if (u.lead !== best) { u.lead = best; u.onTrail = null; u.checking = u.glance = null; }
    if (!best && u.mode === 'follow') { u.mode = 'route'; u.pi = 1; u.path = joinLine(u, u.zone).path; }
  }
}
/** Behind the first one: his steps, his speed, never past him, and out onto a spot at the same moment. */
function followLead(u, dt) {
  const L = u.lead, near = L.checking || L.target || L.easing || inFight(L), rank = units.filter(m => m.lead === L && m.i < u.i).length, goal = L.odo - (near ? tune.support_peek : tune.support_gap) - rank * tune.support_gap * 0.6;
  u.mode = 'follow'; u.checking = u.role === 'support' ? L.checking : null; u.quiet = walks(L); u.knife = L.knife; u.crouch = false; u.runLeft = L.runLeft;
  const pace = Math.max(moveSpeed(L), L.checking || L.target ? tune.knife_speed * weaponOf(u).speed / 250 : 0), clip = u.quiet && !u.knife ? 'walk' : 'run';
  const wait = () => { const s = u.checking && slots.find(s => s.name === u.checking); u.face = s ? Math.atan2(s.x - u.x, s.z - u.z) : L.face; anim(u, 'idle'); };
  const at = d => { const c = L.crumbs; let k = c.length - 1; while (k > 0 && c[k].d > d) k--; const a = c[k], b = c[k + 1] || L, q = Math.min(1, Math.max(0, (d - a.d) / ((b.d ?? L.odo) - a.d || 1))); return { x: a.x + (b.x - a.x) * q, y: q < 0.5 ? a.y : b.y, z: a.z + (b.z - a.z) * q }; };
  if (goal <= 0) return wait();
  const burns = d => fires.length > 0 && L.crumbs.some(c => c.d >= d && c.d <= goal && inFlames(c)); // a fire on the trail: he finds his own way round it
  if (u.onTrail !== null && u.onTrail !== undefined && burns(u.onTrail)) u.onTrail = null;
  if (u.onTrail !== null && u.onTrail !== undefined && farFrom(u, at(u.onTrail)) > 1.5) u.onTrail = null; // a gun or a fight took him aside
  u.pace = pace * tune.support_catch;
  if (u.onTrail === null || u.onTrail === undefined) { // to the trail: straight to the place behind him
    const g = at(goal), close = L.crumbs.filter(c => c.d <= goal).reduce((b, c) => farFrom(c, u) + Math.abs(c.y - u.y) * 3 < b.f ? { c, f: farFrom(c, u) + Math.abs(c.y - u.y) * 3 } : b, { c: null, f: 0.6 });
    if (close.c && !burns(close.c.d)) u.onTrail = close.c.d;
    else { if (!u.path || u.pi >= u.path.length || !(state.t < u.joinT)) { u.joinT = state.t + 0.7; setPath(u, { x: g.x, z: g.z }, g.y); }
      if (u.haz === 'wait' && u.path && hazardAhead(u)) { anim(u, 'crouch_idle'); return; }
      if (u.path && u.pi < u.path.length) return followPath(u, dt, clip); return wait(); }
  }
  const gap = goal - u.onTrail; if (gap <= 0.02) return wait();
  if (gap < 1) u.pace = pace;
  if (u.haz === 'wait') { const b = at(Math.min(goal, u.onTrail + tune.hazard_stop)); u.path = [u, b]; u.pi = 1; if (hazardAhead(u)) { anim(u, 'crouch_idle'); return; } }
  u.onTrail += Math.min(gap, u.pace * dt); const p = at(u.onTrail);
  u.path = [{ x: u.x, y: u.y, z: u.z }, p]; u.pi = 1; followPath(u, dt, clip);
}
/** The Entry is dead: his aggressive Support steps into his place (his role, his way, first claim on his gun), a calm one goes to help the Entry of another line. */
function takeOver(e) {
  const heirs = units.filter(a => a.alive && a.side === e.side && a.role === 'support' && a.lead === e).sort((a, b) => farFrom(a, e) - farFrom(b, e)), a = heirs.find(a => a.fall === 'aggr');
  for (const c of heirs) if (c.fall === 'save') { const m = units.filter(m => m.alive && m.side === e.side && m.role === 'entry' && m.zone !== c.zone && !m.defusing).sort((p, q) => farFrom(p, c) - farFrom(q, c))[0]; if (!m || !canSpare(c)) continue;
    Object.assign(c, { lead: null, checking: null, glance: null, mode: 'route', zone: m.zone, path: joinLine(c, m.zone).path, pi: 1 }); events.push({ t: state.t, type: 'join', by: c.name, to: m.name }); }
  if (!a) return;
  const L = legacy(a.ref, match.players[a.owner], e.role); for (const key of ['role', 'looks', 'peek', 'check', 'move', 'task']) a[key] = L[key];
  a.heirOf = e; a.lead = null; a.checking = a.glance = null; a.shotT = state.t; events.push({ t: state.t, type: 'take_over', by: a.name, of: e.name, role: a.role });
  a.mode = 'route'; a.zone = e.zone; a.runLeft = e.runLeft; a.path = joinLine(a, a.zone).path; a.pi = 1;
  if (a.side === state.side || match.spectate) toast(tr`${a.name} занял место: ${e.name} погиб`);
}
/** The way from where he stands onto a line and on to the bomb: {path, len: metres to the line}. */
function joinLine(u, zone) {
  const way = routeFor({ zone, looks: u.looks }, u.i); let bd = 1e9, bk = 1, bp = null;
  for (let k = 1; k < way.length; k++) { const a = way[k - 1], b = way[k], n = Math.max(1, Math.ceil(farFrom(a, b) / 2)); for (let q = 1; q <= n; q++) { const p = { x: a.x + (b.x - a.x) * q / n, y: a.y + (b.y - a.y) * q / n, z: a.z + (b.z - a.z) * q / n }, d = farFrom(p, u) + Math.abs(p.y - u.y) * 4; if (d < bd) { bd = d; bk = k; bp = p; } } }
  const seg = astar(snap(u.x, u.z, u.y), snap(bp.x, bp.z, bp.y)), way1 = seg && smooth(seg);
  if (!way1) { const p = astar(snap(u.x, u.z, u.y), bomb.node); return { path: p ? smooth(p) : null, len: 1e9 }; }
  const link = astar(snap(bp.x, bp.z, bp.y), snap(way[bk].x, way[bk].z, way[bk].y)); return { path: [...way1, ...(link ? smooth(link).slice(1) : []), ...way.slice(bk + 1)], len: pathLen(way1) };
}
// ---- The defence's Lurker (the person's rule, 2026-12-27): he leaves his hiding place at once and comes at the attack from behind ----
const isLurking = u => u.role === 'lurk' && u.side === 'def' && !u.retook && !(bomb.planter === u && !bomb.planted);
/** Where the defence knows attackers to be: called by a teammate, or running within hearing of one. The Lurker keeps each place in mind for lurk_memory seconds. */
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
/** Is a point on the ground an attacker is looking over? */
const inFront = (k, p) => { const d = farFrom(k, p); return d > 1.5 && d < tune.lurk_front && ((p.x - k.x) * Math.sin(k.face) + (p.z - k.z) * Math.cos(k.face)) / d > 0.2; };
/** The way to a man that keeps off the ground he and his mates look at. */
function lurkWay(u, to, known) {
  const cost = new Float32Array(NX * NZ).fill(1), r = Math.ceil(tune.lurk_front / R);
  for (const k of known) { const cx = Math.floor(k.x / R), cz = Math.floor(k.z / R);
    for (let iz = Math.max(0, cz - r); iz <= Math.min(NZ - 1, cz + r); iz++) for (let ix = Math.max(0, cx - r); ix <= Math.min(NX - 1, cx + r); ix++) if (inFront(k, { x: (ix + 0.5) * R, z: (iz + 0.5) * R })) cost[iz * NX + ix] = tune.lurk_avoid; }
  const p = astar(snap(u.x, u.z, u.y), snap(to.x, to.z, to.y), cost); return p && smooth(p);
}
/** A place out of the attack's sight while it runs past: near, seen from as few steps of their ways as may be, and far enough from the plant that they do run past it. He does not change it for a little better one. */
function lurkShade(u, threats) {
  const v = tune.knife_speed, eyes = (q, way) => { const t0 = way / v - 0.5; let n = 0; for (const t of threats) { const row = q.seen[t.lane]; for (let a = Math.max(0, Math.floor(t.s / 3)); a < row.length; a++) if (row[a] && (a * 3 - t.s) / v > t0) n += t.k ? 1 : 0.6; } return n; }; // steps they have left behind by the time he is there do not count
  const near = lurkMap().places.map(q => { const way = (farFrom(q, u) + Math.abs(q.y - u.y) * 2) * 1.3; return { q, way }; }).filter(c => c.way < tune.lurk_reach).map(c => ({ ...c, w: eyes(c.q, c.way) * 5 + c.way * 0.5 + Math.max(0, tune.lurk_deep - farFrom(c.q, bomb)) * 1.5 })).sort((a, b) => a.w - b.w).slice(0, 6); if (u.shade) near.push({ q: u.shade });
  let best = null;
  for (const { q } of near) { const p = astar(snap(u.x, u.z, u.y), snap(q.x, q.z, q.y)); if (!p) continue; const path = smooth(p), way = pathLen(path); let met = 0;
    for (let s = 2; s < way; s += 4) { const at = pointAt(path, s); for (const t of threats) { const l = lurkMap().lanes[t.lane], e = pointAt(l.path, Math.min(l.len, t.s + s)); if (farFrom(at, e) < tune.sight_range && levelSee(e, at) && los({ x: e.x, y: e.y + 1.6, z: e.z }, { x: at.x, y: at.y + 1.6, z: at.z })) met++; } } // both on the run: who sees whom on the way
    const deep = distToBomb(q), w = eyes(q, way) * 5 + met * 6 + way * 0.5 + Math.max(0, tune.lurk_deep - deep) * 1.5 - (u.shade && farFrom(q, u.shade) < 1 ? 12 : 0); if (!best || w < best.w) best = { w, path, q }; }
  return best;
}
/** Every lurk_think seconds: whoever is shooting at a teammate or has run past him is his. Until then he keeps out of their sight. */
function lurkPlan(u) {
  const known = lurkKnows(u), threats = lurkThreats(known), mine = distToBomb(u), go = (path, prey) => { u.path = path; u.pi = 1; u.prey = prey; };
  const past = threats.filter(t => t.k && t.left < mine - 6).sort((a, b) => b.left - a.left), ahead = threats.filter(t => t.left >= mine - 6 && (t.k || state.t < tune.plant_at));
  const after = u.prey && u.prey.e.alive && threats.find(t => t.k && t.k.e === u.prey.e); // once out he follows his man, he does not hide again
  if (after) { const w = lurkWay(u, after, known); if (w) { go(w, after); return; } }
  // a shootout with someone else: they look the other way, now is the time
  const busy = threats.filter(t => t.k && t.k.e !== u && state.t - t.k.e.lastShot < 2.5 && farFrom(t, u) < tune.lurk_reach).sort((a, b) => farFrom(a, u) - farFrom(b, u))[0];
  if (busy) { const w = lurkWay(u, busy, known); if (w && pathLen(w) < tune.lurk_reach) { u.waits = false; u.shade = null; go(w, busy); return; } }
  if (state.t < tune.lurk_wait && !(past.length && !ahead.some(t => t.k && farFrom(t, u) < tune.lurk_clear)) && threats.length) { // they are still coming
    const c = lurkShade(u, ahead.length ? ahead : threats); if (c) { if (!u.shade || farFrom(c.q, u.shade) > 3) { u.shade = c.q; go(c.path, null); } u.waits = true; return; } }
  u.waits = false; u.shade = null; const prey = past[0] || threats.filter(t => t.k).sort((a, b) => b.left - a.left)[0];
  if (!prey) { if (!u.path || u.pi >= u.path.length || u.prey) { const w = lurkWay(u, bomb, []); if (w) go(w, null); } return; } // nobody known: after them, to the plant
  const w = lurkWay(u, prey, known); if (w) go(w, prey);
}
function thinkLurk(u, dt) {
  if (u.mode !== 'lurk') { Object.assign(u, { mode: 'lurk', slot: null, path: null, lurkT: -9, shade: null, waits: false, hidden: false, knife: false }); events.push({ t: state.t, type: 'lurk', by: u.name }); }
  if (state.t - u.lurkT >= tune.lurk_think) { u.lurkT = state.t; lurkPlan(u); }
  u.creep = !!u.prey && farFrom(u, u.prey) < tune.lurk_quiet; // the last metres at a walk: he stops and shoots steadier
  if (u.prey && u.path && u.pi < u.path.length && (u.held || 0) < tune.lurk_hold && state.t - u.shotT > 1) { // the next steps would bring him out before somebody's face: he lets the man turn or go by first
    const a = pointAt([u, ...u.path.slice(u.pi)], 3); if (lurkKnows(u).some(k => state.t - k.e.lastShot > 1.5 && inFront(k, a) && !los({ x: k.x, y: k.y + 1.6, z: k.z }, eye(u)) && los({ x: k.x, y: k.y + 1.6, z: k.z }, { x: a.x, y: a.y + 1.6, z: a.z }))) { u.held = (u.held || 0) + dt; u.crouch = true; anim(u, 'crouch_idle'); return; } }
  if (u.path && u.pi < u.path.length) { u.crouch = false; followPath(u, dt, u.creep ? 'walk' : 'run'); return; }
  u.crouch = u.waits; anim(u, u.crouch ? 'crouch_idle' : 'idle');
}
// ---- The defence's Anchor, Support and Sniper (the person's rules, 2026-12-27) ----
/** Is he shooting, or being shot at, right now? */
const inFight = e => state.t - Math.max(e.lastShot, e.shotT, e.burnT ?? -9) < tune.fight_fresh;
/** A hidden defender sees enemies: does he open up? In any role when one is upon him or looks into his place: then he comes out first himself. */
function opensUp(u, vis) {
  if (!vis.length || u.style === 'rat') return false;
  if (vis.some(e => farFrom(u, e) < tune.open_near || e.checking === u.slot && u.slot)) return true;
  if (u.role === 'support') return vis.some(e => e.hp <= tune.sure_hp || farFrom(u, e) < tune.sure_range && (fromBehind(e, u) || e.target && e.target !== u)); // only a sure kill
  return vis.some(inFight) || u.fall === 'aggr' && vis.length <= tune.anchor_brave; // helps from where he sits; an aggressive one also starts it himself while they are few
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
/** The calm Support puts smoke before a teammate who is being shot at. */
function screenMate(u) {
  const n = nadeOf(u, 'smoke'); if (!n || n.hand && n.from) return false;
  for (const m of units) { if (m === u || !m.alive || m.side !== u.side || state.t - m.shotT > 1 || m.hp > tune.screen_hp || inSmoke(m)) continue;
    const e = calls(u.side).filter(k => farFrom(k, m) > 9).sort((a, b) => farFrom(a, m) - farFrom(b, m))[0]; if (!e) continue; const d = farFrom(e, m), q = (tune.smoke_radius + 0.5) / d, at = { x: m.x + (e.x - m.x) * q, y: m.y, z: m.z + (e.z - m.z) * q };
    if (farFrom(u, at) > nadeRange('smoke') || flying.some(f => f.type === 'smoke' && farFrom(f.to, at) < 6)) continue;
    n.target = nodePos(snap(at.x, at.z, at.y)); u.face = Math.atan2(at.x - u.x, at.z - u.z); throwNade(u, n); events[events.length - 1].screen = m.name; anim(u, 'idle'); return true; }
  return false;
}
/** Steps of the three ways (3 m each) seen from every hiding place by a man who rises there. Worked out once. */
let SLOTSEE = null;
const slotSee = name => { if (!SLOTSEE) clearAir(() => { SLOTSEE = new Map(slots.map(s => [s.name, lurkMap().lanes.map(l => l.at.map(a => levelSee(a, s) && los({ x: a.x, y: a.y + 1.6, z: a.z }, { x: s.x, y: s.y + 1.6, z: s.z })))])); }); return SLOTSEE.get(name); };
/** The aggressive Anchor hears where they come from: to a free place that looks onto their way, if he gets there first. */
function betterPlace(u) {
  if (u.moves >= tune.anchor_moves || !u.slot || state.t < (u.placeT || 0)) return false; u.placeT = state.t + 1;
  const T = lurkThreats(lurkKnows(u)).filter(t => t.k).sort((a, b) => a.left - b.left)[0]; if (!T) return false; const v = tune.knife_speed;
  const worth = (s, way) => slotSee(s.name)[T.lane].reduce((n, seen, a) => n + (seen && (a * 3 - T.s) / v > way / v + 1 && a * 3 - T.s < 60 ? 1 : 0), 0), now = worth({ name: u.slot }, 0);
  let best = null; for (const s of slots) { if (farFrom(s, u) > tune.anchor_reach || distToBomb(s) > 45 || units.some(t => t !== u && t.alive && t.side === 'def' && t.slot === s.name)) continue; const w = worth(s, farFrom(s, u) * 1.3); if (w >= now + 4 && (!best || w > best.w)) best = { s, w }; }
  if (!best) return false; const p = astar(snap(u.x, u.z, u.y), snap(best.s.x, best.s.z, best.s.y)), path = p && smooth(p); if (!path || pathLen(path) > tune.anchor_reach * 1.4 || worth(best.s, pathLen(path)) < now + 3) return false;
  u.moves++; Object.assign(u, { slot: best.s.name, mode: 'relocate', hidden: false, path, pi: 1 }); events.push({ t: state.t, type: 'change', by: u.name, slot: best.s.name }); return true;
}
/** The aggressive Support: to the fight, or into the back of those who all went another way; back to a free place when it is quiet. True while he is on it. */
function aid(u, dt) {
  if (state.t >= (u.aidT || 0)) { u.aidT = state.t + tune.lurk_think;
    if (u.mode === 'hold' || u.lane === undefined) u.lane = lurkMap().lanes.reduce((b, l, i) => { const o = nearOn(l.path, u).off; return o < b.o ? { o, i } : b; }, { o: 1e9 }).i;
    const known = lurkKnows(u), all = lurkThreats(known).filter(t => t.k), foes = units.filter(e => e.side === 'atk' && e.alive).length;
    let to = all.filter(t => inFight(t.k.e) && farFrom(t, u) < tune.aid_reach).sort((a, b) => farFrom(a, u) - farFrom(b, u))[0];
    if (!to && all.length > 1 && all.length * 2 >= foes && !all.some(t => t.lane === u.lane)) to = all.sort((a, b) => a.left - b.left)[0]; // nobody comes his way
    const w = to && lurkWay(u, to, known);
    if (w) { if (u.mode !== 'aid') events.push({ t: state.t, type: 'aid', by: u.name }); Object.assign(u, { mode: 'aid', slot: null, path: w, pi: 1, aidOn: state.t }); } }
  if (u.mode !== 'aid') return false;
  if (u.path && u.pi < u.path.length) { u.crouch = false; followPath(u, dt, 'run'); return true; }
  if (state.t - u.aidOn > tune.aid_quiet) { toPlace(u); return false; }
  u.crouch = true; anim(u, 'crouch_idle'); return true;
}
/** Back into the nearest free hiding place. */
function toPlace(u) { const s = freeSlotNear(u, u); u.creep = false; if (s) { u.slot = s.name; u.mode = 'relocate'; setPath(u, { x: s.x, z: s.z }, s.y); } else u.mode = 'hold'; }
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
  const helps = u.role === 'support' && u.fall === 'aggr', calm = u.fall === 'save';
  if (u.mode !== 'move') {
    const n = dueNade(u); if (n) { u.face = Math.atan2(n.target.x - u.x, n.target.z - u.z); throwNade(u, n); anim(u, 'idle'); return; }
    if ((u.role === 'anchor' || bomb.defuser) && bombNade(u) || u.role === 'support' && calm && screenMate(u) || infoNade(u)) return;
    const c = !byHand(u) && !(u.role === 'anchor' && calm) && u.nades.find(n => !n.thrown && !n.from && n.target && farFrom(n.target, u) <= nadeRange(n.type)
      && units.some(c => c.side === 'atk' && c.alive && (calledRight(u, c) || heardBy(u, c)) && farFrom(c, n.target) < tune.t_nade_trigger));
    if (c) { u.face = Math.atan2(c.target.x - u.x, c.target.z - u.z); throwNade(u, c); anim(u, 'idle'); return; }
  }
  if (u.role !== 'lurk' && u.mode === 'lurk' || !helps && u.mode === 'aid') toPlace(u); // his role or tactic was changed in a pause
  // the attack got to the plant (or started the defuse): every defender drops what he does and defends the bomb (the person's rule, 2026-12-27)
  if (!state.plantAlarm && (bomb.defuser || units.some(c => c.side === 'atk' && c.alive && onPlant(c)))) { state.plantAlarm = true; events.push({ t: state.t, type: 'plant_alarm' }); }
  if (state.plantAlarm && !u.retook) {
    Object.assign(u, { creep: false, retook: true, hidden: false, opened: true, knife: false });
    if (!(u.mode === 'hold' && farFrom(u, bomb) < tune.guard_from && levelSee(u, bomb) && los({ x: u.x, y: u.y + 1.6, z: u.z }, { x: bomb.x, y: bomb.y + 1.1, z: bomb.z }))) { u.mode = 'retake'; setPath(u, bomb.node); } // who has the bomb before him defends it from his cover
  }
  if (isLurking(u)) return thinkLurk(u, dt);
  if (helps && !u.retook && (u.mode === 'hold' || u.mode === 'aid') && aid(u, dt)) return;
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
/** Smoke right in front of a fighter on his way, unless he is already in it or the bomb leaves no time to wait. */
function hazardAhead(u) {
  if (inSmoke(u)) return null; let a = u, left = tune.hazard_stop;
  const hit = p => smokes.find(s => s.r > 0.5 && Math.hypot(s.x - p.x, s.z - p.z) < s.r && Math.abs(s.y - u.y) < 3);
  for (let i = u.pi; i < u.path.length && left > 0; i++) { const b = u.path[i], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(Math.min(d, left) / 0.4));
    for (let k = 1; k <= n; k++) { const q = Math.min(1, Math.min(d, left) * k / n / (d || 1)), h = hit({ x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q });
      if (h) return bombLeft() - (tune.smoke_duration - h.t) > distToBomb(u) / moveSpeed(u) + defuseTime() + 1 ? h : null; }
    left -= d; a = b; }
  return null;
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
  const c = u.crumbs[u.crumbs.length - 1]; if (u.side === 'atk' && u.odo - c.d > 0.3) u.crumbs.push({ x: u.x, y: u.y, z: u.z, d: u.odo }); // the Support behind him walks in these steps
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
