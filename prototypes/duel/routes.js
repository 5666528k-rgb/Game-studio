// PROTOTYPE - NOT FOR PRODUCTION
// Routes that follow the tactic, and the grenades that lie on them (the person's rules, 2026-12-24).
// A fighter who checks nothing runs the shortest way. One who checks hiding places comes out on each of them wide, along the far wall,
// so his line bends left and right. The line in the plan is the way he really goes. Every bought grenade has its place on the line
// before the round, with the second it goes off; the player drags it along the line.
// The globals used here (astar, los, slots, tune…) belong to index.html and are read only when a function is called.
'use strict';

// ---- The shape of a line ----
/** A point s metres along a path, with the leg it lies on: {x, y, z, layer, k}. */
function pointAt(path, s) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], d = Math.hypot(b.x - a.x, b.z - a.z);
    if (s <= d || i === path.length - 1) { const q = d ? Math.max(0, Math.min(1, s / d)) : 0, x = a.x + (b.x - a.x) * q, z = a.z + (b.z - a.z) * q; return { x, z, y: groundY(x, z, b.layer ? BR[5] : a.y + (b.y - a.y) * q), layer: b.layer, k: i }; }
    s -= d;
  }
  return { ...path[0], k: 1 };
}
/** Metres along a path to its point nearest to p on the same floor, and how far off p is: {s, off}. */
function nearOn(path, p) {
  let best = { s: 0, off: 1e9 }, L = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (!d) continue;
    const q = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (d * d))), off = Math.hypot(a.x + dx * q - p.x, a.z + dz * q - p.z) + Math.abs(a.y + (b.y - a.y) * q - (p.y === undefined ? a.y : p.y)) * 2;
    if (off < best.off) best = { s: L + d * q, off };
    L += d;
  }
  return best;
}
/** Walls are felt this far (cells) when a line is laid: a fighter does not scrape along them. */
let WALLNEAR = null;
function wallNear() {
  if (WALLNEAR) return WALLNEAR; WALLNEAR = new Float32Array(NX * NZ).fill(1);
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) { const i = iz * NX + ix; if (!walkable(i)) continue;
    let near = 9; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ || !walkable(jz * NX + jx)) near = Math.min(near, Math.hypot(dx, dz)); }
    WALLNEAR[i] = near < 1.5 ? 1.9 : near < 2.5 ? 1.25 : 1; }
  return WALLNEAR;
}
/** The shortest way down the same lane as a line: cells far from it cost too much to cut through another lane. */
function tightRoute(base) {
  const cost = new Float32Array(NX * NZ).fill(5), r = Math.ceil(tune.lane_width / R);
  for (let s = 0, L = pathLen(base); s <= L; s += 1) { const p = pointAt(base, s), cx = Math.floor(p.x / R), cz = Math.floor(p.z / R);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const ix = cx + dx, iz = cz + dz; if (ix >= 0 && iz >= 0 && ix < NX && iz < NZ && dx * dx + dz * dz <= r * r) cost[iz * NX + ix] = 1; } }
  const p = astar(snap(base[0].x, base[0].z, base[0].y), bomb.node, cost); if (!p) return base;
  const out = smooth([base[0], ...p.slice(1)]); return pathLen(out) < pathLen(base) ? out : base;
}
/** Where along a path each hiding place first comes in sight (metres): {name: s}. The same rule as the check in the fight. */
function sightsOn(path) { return path.sights || clearAir(() => sightsFrom(path)); }
/** Work out lines and sights as if no smoke stood on the map: they are kept for the whole match. */
function clearAir(work) { const held = smokes.splice(0); try { return work(); } finally { smokes.push(...held); } }
function sightsFrom(path) {
  const out = {}, L = pathLen(path);
  for (let s = 0; s <= L; s += 0.5) { const p = pointAt(path, s), e = { x: p.x, y: p.y + 1.6, z: p.z };
    for (const q of slots) if (out[q.name] === undefined && Math.hypot(q.x - p.x, q.z - p.z) < tune.check_range && levelSee(p, q) && los(e, { x: q.x, y: q.y + 1, z: q.z })) out[q.name] = s; }
  // from where he slows down before the corner that hides the place: at most three metres, and not at all when it only comes near enough (the same as easing in the fight)
  path.ease = {}; for (const n in out) { const q = slots.find(o => o.name === n); let s = Math.max(0, out[n] - 0.5); while (s >= 0.25 && s > out[n] - 3) { const p = pointAt(path, s - 0.25); if (Math.hypot(q.x - p.x, q.z - p.z) >= tune.check_range || los({ x: p.x, y: p.y + 1.6, z: p.z }, { x: q.x, y: q.y + 1.1, z: q.z })) break; s -= 0.25; } path.ease[n] = s === out[n] - 0.5 ? out[n] : s; }
  path.seen = Object.keys(out); path.checks = path.seen.length; return path.sights = out;
}
/** The place to come out on a hiding place from: as far as the lane allows from the corner that hides it, just as it comes in sight. Null when no corner hides it. */
function wideSpot(path, s0, q) {
  const seen = pointAt(path, s0), was = pointAt(path, Math.max(0, s0 - 0.8)), eye1 = { x: q.x, y: q.y + 1, z: q.z };
  if (s0 < 1 || s0 > pathLen(path) - tune.wide_end || los({ x: was.x, y: was.y + 1.6, z: was.z }, eye1)) return null; // it only came near enough: nothing to come round
  const d = Math.hypot(q.x - was.x, q.z - was.z), n = Math.ceil(d / 0.25); let c = null; // the corner: the first wall between them, seen from him
  for (let k = 1; k < n && !c; k++) { const x = was.x + (q.x - was.x) * k / n, z = was.z + (q.z - was.z) * k / n, i = cellIdx(x, z); if (i < 0 || !seeThrough(i) || COVER[i] > 1.3) c = { x, z }; }
  if (!c || Math.hypot(c.x - seen.x, c.z - seen.z) > tune.wide_reach) return null; // a corner far ahead: a step aside here changes nothing
  const r = Math.ceil(tune.wide_reach / R), cx = Math.floor(seen.x / R), cz = Math.floor(seen.z / R), cost = wallNear(), d0 = Math.hypot(seen.x - c.x, seen.z - c.z); let best = null, bw = d0 + tune.wide_gain;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const ix = cx + dx, iz = cz + dz; if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue; const i = iz * NX + ix; if (!walkable(i) || bridgeCell[i] || cost[i] > 1.5) continue;
    const x = (ix + .5) * R, z = (iz + .5) * R, y = NAV.h[i] / 10; if (Math.abs(y - seen.y) > 0.7) continue;
    const near = nearOn(path, { x, z, y: seen.y }); if (near.off > tune.wide_reach || Math.abs(near.s - s0) > 5) continue;
    const from = Math.hypot(x - c.x, z - c.z), dd = Math.hypot(x - q.x, z - q.z); if (dd > tune.check_range) continue;
    const w = from - 0.45 * near.off - 0.25 * Math.abs(near.s - s0); if (w <= bw) continue;
    if (!los({ x, y: y + 1.6, z }, eye1) || !clearWalk({ ...pointAt(path, near.s) }, { x, z, y })) continue;
    bw = w; best = { x, y, z, layer: 0, s: near.s, spot: q.name, gain: from - d0, c, d0 };
  }
  return best;
}
/** Where a line turns round a corner, the outer side of the turn: the corner is passed along the far wall. */
function wideTurns(path) {
  const out = [], cost = wallNear(), L = pathLen(path); let s = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], b = path[i], c = path[i + 1], d1 = Math.hypot(b.x - a.x, b.z - a.z), d2 = Math.hypot(c.x - b.x, c.z - b.z); s += d1;
    if (b.layer || s > L - tune.wide_end || !d1 || !d2) continue;
    const ux = (b.x - a.x) / d1, uz = (b.z - a.z) / d1, vx = (c.x - b.x) / d2, vz = (c.z - b.z) / d2; if (ux * vx + uz * vz > 0.87) continue; // less than 30 degrees
    const ox = ux - vx, oz = uz - vz, o = Math.hypot(ox, oz); let q = null; // away from the inside of the turn
    for (let m = 0.5; m <= tune.wide_turn; m += 0.5) { const x = b.x + ox / o * m, z = b.z + oz / o * m, j = cellIdx(x, z); if (j < 0 || !walkable(j) || bridgeCell[j]) break; const p = { x, z, y: NAV.h[j] / 10, layer: 0 }; if (!clearWalk(b, p)) break; if (cost[j] < 1.5) q = { ...p, s, gain: m }; }
    if (q && q.gain >= 1) out.push(q);
  }
  return out;
}
/** The way of a fighter who looks into these hiding places: from one wide spot to the next. */
function wideRoute(...a) { return clearAir(() => bentRoute(...a)); }
function bentRoute(tight, names) {
  const sights = sightsOn(tight), outs = [];
  for (const q of slots) if (names.includes(q.name) && sights[q.name] !== undefined) { const o = wideSpot(tight, sights[q.name], q); if (o) outs.push(o); }
  const near = Object.entries(sights).filter(([n]) => names.includes(n)).map(([, s]) => s);
  outs.push(...wideTurns(tight).filter(o => near.some(s => s > o.s - 8 && s < o.s + 20)));
  outs.sort((a, b) => a.s - b.s); const via = [];
  for (const o of outs) { const l = via[via.length - 1]; if (l && o.s - l.s < tune.wide_apart) { if (o.gain > l.gain) via[via.length - 1] = o; } else via.push(o); } // two spots behind one corner: one step aside
  while (via.length) { // a step that does not help on the finished line is dropped: he must really come in sight farther from the corner than on the short way
    const out = through(tight, via), sees = sightsOn(out), idle = via.findIndex(o => { const s = sees[o.spot]; if (!o.spot) return false; if (s === undefined) return true; const p = pointAt(out, s); return Math.hypot(p.x - o.c.x, p.z - o.c.z) < o.d0 + tune.wide_gain; });
    if (idle < 0) { out.wide = via; return out; } via.splice(idle, 1);
  }
  return tight;
}
/** A line that keeps to the lane of another one and passes through the given points. */
function through(tight, via) {
  const out = [tight[0]]; let cur = snap(tight[0].x, tight[0].z, tight[0].y);
  for (const o of [...via, null]) {
    const to = o ? snap(o.x, o.z, o.y) : bomb.node, prev = out[out.length - 1], a = nearOn(tight, prev).s, b = o ? o.s : pathLen(tight), seg = astar(cur, to, laneCost(tight, a, b));
    if (!seg) return tight; out.push(...smooth([prev, ...seg.slice(1)]).slice(1)); cur = to;
  }
  return out;
}
/** Prices for the way between two points of a line: near it, off the walls. */
function laneCost(path, a, b) {
  const w = wallNear(), cost = new Float32Array(NX * NZ).fill(6), r = Math.ceil(tune.lane_width / R);
  for (let s = Math.max(0, a - 2); s <= b + 2; s += 1) { const p = pointAt(path, s), cx = Math.floor(p.x / R), cz = Math.floor(p.z / R);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const ix = cx + dx, iz = cz + dz; if (ix >= 0 && iz >= 0 && ix < NX && iz < NZ && dx * dx + dz * dz <= r * r) cost[iz * NX + ix] = w[iz * NX + ix]; } }
  return cost;
}

// ---- Which line a fighter takes ----
const lineCache = {};
/** A line from a point through a zone to the bomb. names: the hiding places he looks into on the way (none: the shortest way). */
function lineFrom(from, zone, names) {
  const z = MAPDATA.zones.find(q => q.id === zone), tight = tightRoute(routePath(from, z)), out = names === null ? tight : wideRoute(tight, names);
  out.knifeLen = out.runLen = lenTo(out, z.runTo); return out;
}
/** The names of the hiding places in sight on a zone's short way that a fighter would look into. looks: 'all', 'past' or 'none'; past: a set of names. */
function lookNames(looks, past, path) { return looks === 'none' ? [] : Object.keys(sightsOn(path)).filter(n => looks === 'all' || past.has(n)).sort(); }
/** Fighter i's line from the start of the attack, kept once laid. */
function lineFor(zone, i, looks = 'none', past = new Set()) {
  const k0 = i + ':' + zone, tight = lineCache[k0] || (lineCache[k0] = lineFrom(spawnPts[i], zone, null)), names = lookNames(looks, past, tight); if (!names.length) return tight;
  const k = k0 + ':' + names.join(); if (lineCache[k]) return lineCache[k];
  const out = wideRoute(tight, names); if (out !== tight) out.knifeLen = out.runLen = lenTo(out, MAPDATA.zones.find(q => q.id === zone).runTo); return lineCache[k] = out;
}
const pastOf = p => new Set(p.past.slice(0, tune.past_rounds).flatMap(q => [...q]));
/** The line a fighter of squad p would take through a zone, by his role and the squad's tactic. */
const planLine = (p, f, zone = f.zone) => lineFor(zone, f.i, legacy(f, p).looks, pastOf(p));

// ---- The plan of the grenades ----
/** The whole attack walked through without an enemy: when each fighter is where on his line. steps[i] = seconds by quarter metres; path, lead, gap: how he goes. stops: {i: [s, …]} where he stands to throw. */
function rehearse(p, stops = {}) {
  const past = pastOf(p), run = p.squad.map(f => { if (!f.zone) return null; const m = planLead(p, f, f.zone), L = legacy(f, p), path = planLine(p, m); return { f, L, path, len: pathLen(path), sights: sightsOn(path), near: closeOn(path, L.check ? 9 : 15), runLeft: path.runLen, s: 0, stop: 0, at: [0], lead: m === f ? null : m.i, base: tune.knife_speed * W(f.weapon).speed / 250, gap: 0, todo: (stops[f.i] || []).slice().sort((a, b) => a.s - b.s) }; });
  for (const r of run) if (r && r.lead !== null) r.gap = tune.support_gap * (1 + 0.6 * run.filter(q => q && q.lead === r.lead && q.f.i < r.f.i).length);
  return walkThrough(run, { past });
}
/** Walk everybody along from second `from`, with the spots already seen and the smokes already up. */
function walkThrough(run, { past, cleared = new Set(), clouds = [], from = 0 }) {
  const dt = 1 / 30;
  const hazed = (r, n, t) => { const near = clouds.filter(c => t > c.t && t < c.t + tune.smoke_duration); if (!near.length) return false; const p = pointAt(r.path, r.s), q = slots.find(o => o.name === n); return near.some(c => smokeBlocks({ x: p.x, y: p.y + 1.6, z: p.z }, { x: q.x, y: q.y + 1, z: q.z }, c)); }; // behind his own team's smoke
  for (let t = from + dt; t < from + 90 && run.some(r => r && r.s < r.len); t += dt) for (const r of run) {
    if (!r || r.s >= r.len) continue;
    if (r.stop > 0) { r.stop -= dt; if (r.stop <= 0 && r.check) { cleared.add(r.check); r.check = null; } continue; }
    if (r.todo.length && r.s >= r.todo[0].s) { const n = r.todo.shift(), q = pointAt(r.path, r.s); r.stop = tune.throw_time; if (n.t === 'smoke') clouds.push({ ...n.target, r: tune.smoke_radius, t: t + popDelay('smoke', Math.hypot(q.x - n.target.x, q.z - n.target.z)) }); continue; }
    const wanted = n => !cleared.has(n) && (r.L.looks === 'all' || r.L.looks === 'past' && past.has(n)); let v, ease = false;
    if (r.lead === null) {
      for (const n in r.near) if (r.s >= r.near[n]) cleared.add(n); // passed close by: seen empty without a stop
      const look = Object.keys(r.sights).find(n => r.s >= r.sights[n] && wanted(n) && !hazed(r, n, t)); if (look) { r.check = look; r.stop = tune.check_time; continue; }
      ease = r.L.peek && r.runLeft <= 0 && Object.keys(r.sights).some(n => wanted(n) && r.s >= r.path.ease[n] && r.sights[n] > r.s && !hazed(r, n, t));
      v = r.runLeft > 0 ? tune.knife_speed : r.base * (r.L.move === 'walk' || ease ? tune.walk_ratio : 1) * (r.L.check ? tune.check_ratio : 1); r.s += v * dt;
    } else { const l = run[r.lead]; v = tune.knife_speed; r.s = Math.max(r.s, l.s >= l.len ? r.s + r.base * dt : Math.min(r.s + v * tune.support_catch * dt, l.s - r.gap)); }
    r.runLeft = r.path.runLen - r.s; while (r.at.length <= r.s * 4) r.at.push(t);
  }
  return run;
}
/** Where along a path a hiding place is so near that a passing fighter sees it empty without stopping. */
function closeOn(path, reach) { return path['near' + reach] || clearAir(() => closeFrom(path, reach)); }
function closeFrom(path, reach) {
  const key = 'near' + reach, out = {}, L = pathLen(path);
  for (let s = 0; s <= L; s += 0.5) { const p = pointAt(path, s); for (const q of slots) if (out[q.name] === undefined && Math.hypot(q.x - p.x, q.z - p.z) < reach && levelSee(p, q) && los({ x: p.x, y: p.y + 1.6, z: p.z }, { x: q.x, y: q.y + 1, z: q.z })) out[q.name] = s; }
  return path[key] = out;
}
const timeAt = (r, s) => r.at[Math.min(r.at.length - 1, Math.max(0, Math.floor(s * 4)))]; // down, not to the nearest: the next quarter may come only after the stop to throw
/** Seconds from a throw to the grenade going off. */
const popDelay = (t, d) => { const flight = Math.max(0.5, d / 15); return t === 'smoke' ? flight : Math.max(flight, tune.grenade_fuse); };
const NADE_LEAD = t => tune['lead_' + t];
/** Metres along the path where he stops to throw a grenade of kind t at a point; null when he never comes near enough.
    Into a hiding place: just before it comes in sight. Onto his own line: as far ahead of himself as this kind needs. Elsewhere: as soon as he is that near. */
function throwSpot(path, t, at, room = 0) {
  const L = pathLen(path), reach = nadeRange(t) * 0.98, d = s => { const p = pointAt(path, s); return Math.hypot(p.x - at.x, p.z - at.z); }, near = nearOn(path, at);
  const spot = slots.find(q => Math.hypot(q.x - at.x, q.z - at.z) < 1.5 && Math.abs(q.y - at.y) < 1.5), sees = spot && sightsOn(path)[spot.name];
  let s = sees !== undefined && spot ? Math.max(1, sees - 2) : near.off < 10 ? Math.max(1, near.s - NADE_LEAD(t)) : 1;
  const far = near.off < 10 || spot ? reach : Math.min(reach, NADE_LEAD(t));
  const safe = t === 'he' || t === 'molotov' ? nadeSize(t) + tune.nade_safe + 0.5 + room : 0; // he and those with him stand outside the blast
  if (safe > 0) while (s > 1 && d(s) < safe) s -= 0.5;
  for (; s <= L; s += 0.5) if (d(s) <= far && d(s) >= safe) return s;
  return safe > 0 ? null : d(near.s) <= reach ? Math.max(1, near.s) : null;
}
/** Places on a line worth a smoke or a flash, the way onto the plant first, then back towards the start, ten metres apart. */
function keyPoints(path, f, t) {
  const c = defaultTarget(f, t), L = pathLen(path), out = [Math.min(nearOn(path, c).s, L - 6)];
  for (const s of Object.values(sightsOn(path)).map(s => s + 5).sort((a, b) => b - a)) if (s > path.runLen + 12 && s < L - 8 && out.every(q => Math.abs(q - s) > 10)) out.push(s);
  return out;
}
/** Every grenade a squad holds, with its place and time: [{i, t, target, s, from, at, pop, hand}]. at: seconds from the start to the throw, pop: to the blast. hand: put there by the player.
    What he has not placed himself is placed for him, each of one kind in a place of its own. It also writes the places into the fighters. */
/** Metres along the path at the place the player chose for the throw; null when that place is not on this path any more or the target is out of reach from it. */
function pinSpot(path, t, at, pin) {
  if (!pin) return null; const n = nearOn(path, pin); if (n.off > 3) return null; const q = pointAt(path, n.s);
  return Math.hypot(q.x - at.x, q.z - at.z) <= nadeRange(t) * 0.98 ? Math.max(1, n.s) : null;
}
/** A grenade pulled along the line to s metres: it keeps its place of landing while that is ahead and in reach, else it lands further along the line. */
function slideNade(path, t, target, s) {
  const L = pathLen(path), safe = t === 'he' || t === 'molotov' ? nadeSize(t) + tune.nade_safe + 0.5 : 4; s = Math.max(1, Math.min(L - safe, s)); if (!(s >= 1)) return null;
  const q = pointAt(path, s), far = Math.hypot(q.x - target.x, q.z - target.z); let to = target;
  if (far > nadeRange(t) * 0.98 || far < safe || nearOn(path, target).s < s) { const reach = nadeRange(t) * 0.98; to = null;
    for (let k = Math.min(L, s + NADE_LEAD(t)); k > s && !to; k -= 0.5) { const c = pointAt(path, k), d = Math.hypot(c.x - q.x, c.z - q.z); if (d <= reach && d >= safe) to = { x: c.x, y: c.y, z: c.z }; } }
  return to && { target: to, from: { x: q.x, y: q.y, z: q.z } };
}
function planNades(p, ban = new Set()) {
  const out = [], used = new Set(), past = pastOf(p), add = (f, t, n) => { f.utilTarget[t] = n.target; out.push({ i: f.i, t, hand: !!f.nadeSet[t], ...n }); };
  for (const f of p.squad) { f.nadeSet = f.nadeSet || {}; f.nadeFrom = f.nadeFrom || {}; for (const t of NADES) { if (!f.util[t]) { f.utilTarget[t] = null; f.nadeSet[t] = false; } if (!f.nadeSet[t]) f.nadeFrom[t] = null; } }
  if (p.side === 'def') {
    for (const f of p.squad) { const me0 = slots.find(s => s.name === f.slot); if (!me0) continue;
      for (const t of NADES) { if (!f.util[t]) continue; const far = q => Math.hypot(q.x - me0.x, q.z - me0.z), ok = q => q && far(q) <= nadeRange(t);
        if (!f.nadeSet[t] || !ok(f.utilTarget[t])) { f.nadeSet[t] = false; f.utilTarget[t] = null; }
        if (f.stance === 'anchor' && f.fall === 'save' && !f.nadeSet[t]) continue; // he keeps his for the bomb, unless the player gave them a place
        const calm = f.stance === 'support' && f.fall === 'save', target = f.utilTarget[t] && f.nadeSet[t] ? f.utilTarget[t] : approaches().filter(q => ok(q) && far(q) > nadeSize(t) + 3 && !used.has(t + q.key)).sort((a, b) => calm ? b.back - a.back || far(a) - far(b) : far(a) - far(b))[0]; if (!target) continue;
        if (target.key) used.add(t + target.key); const at0 = { x: target.x, y: target.y, z: target.z }, pop0 = arrival(at0) - (t === 'smoke' ? 1.5 : 0), wait = popDelay(t, far(at0)), at = Math.max(0.5, pop0 - wait);
        add(f, t, { target: at0, s: null, from: { x: me0.x, y: me0.y, z: me0.z }, at, pop: at + wait }); } }
    return out;
  }
  const lines = p.squad.map(f => f.zone ? planLine(p, planLead(p, f, f.zone)) : null);
  for (const f of p.squad) for (const t of NADES) if (f.util[t] && f.nadeSet[t] && lines[f.i]) { const s = f.utilTarget[t] ? pinSpot(lines[f.i], t, f.utilTarget[t], f.nadeFrom[t]) ?? throwSpot(lines[f.i], t, f.utilTarget[t]) ?? throwSpot(lines[f.i], t, f.utilTarget[t], -99) : null; if (s === null) f.nadeSet[t] = false; else add(f, t, { target: f.utilTarget[t], s }); }
  for (const f of p.squad) { const path = lines[f.i]; if (!path) continue;
    const role = roleOf(f), burns = role === 'entry' && f.fall === 'save';
    for (const t of NADES) { if (!f.util[t] || f.nadeSet[t]) continue; let target = null, s = null, spot = null, key = null;
      if (role === 'lurk' || t === 'smoke' && role === 'entry' && f.fall === 'aggr') { f.utilTarget[t] = null; continue; } // the Lurker throws only what the player placed, the aggressive Entry carries his smoke to the bomb
      if (t === 'he' || t === 'molotov' || t === 'flash' && burns) { // into a hiding place by the line: first where the enemy sat lately, then from the plant back
        const sees = sightsOn(path), list = slots.filter(q => sees[q.name] > path.runLen && nearOn(path, q).off < 14 && !used.has('spot' + q.name) && !ban.has(f.i + t + q.name) && !(burns && past.has(q.name))).sort((a, b) => past.has(b.name) - past.has(a.name) || sees[b.name] - sees[a.name]);
        for (const q of list) { const at = { x: q.x, y: q.y, z: q.z }; s = throwSpot(path, t, at, planLead(p, f, f.zone) === f ? 0 : 3); if (s !== null) { target = at; spot = q.name; used.add('spot' + q.name); break; } }
      }
      if (!target && t !== 'he' && t !== 'molotov') for (const k of keyPoints(path, f, t)) { if (ban.has(f.i + t + Math.round(k))) continue; const c = pointAt(path, k), at = { x: c.x, y: c.y, z: c.z }; if (out.some(n => n.t === t && Math.hypot(n.target.x - at.x, n.target.z - at.z) < 8)) continue; s = throwSpot(path, t, at); if (s !== null) { target = at; key = Math.round(k); break; } }
      if (target) add(f, t, { target, s, spot, key }); else f.utilTarget[t] = null; } }
  const stops = {}; for (const n of out) (stops[n.i] = stops[n.i] || []).push(n);
  const run = rehearse(p, stops);
  for (const n of out) { const q = pointAt(lines[n.i], n.s); n.path = lines[n.i]; n.from = { x: q.x, y: q.y, z: q.z }; n.at = timeAt(run[n.i], n.s); n.pop = n.at + popDelay(n.t, Math.hypot(q.x - n.target.x, q.z - n.target.z)); }
  // a mate would stand in it by then: another place for this one
  const metresAt = (r, at) => { const k = r.at.findIndex(q => q > at); return k < 0 ? r.len : k / 4; };
  const hit = out.filter(n => n.spot && run.some((r, i) => { if (!r) return false; const q = pointAt(lines[i], metresAt(r, n.at)); return Math.abs(q.y - n.target.y) < 2.5 && Math.hypot(q.x - n.target.x, q.z - n.target.z) < nadeSize(n.t) + tune.nade_safe + 0.3; }));
  // nor would it be thrown into the eyes of a mate (dueNade holds such a flash back)
  hit.push(...out.filter(n => n.t === 'flash' && n.key && run.some((r, i) => { if (!r || i === n.i) return false; const q = pointAt(lines[i], metresAt(r, n.at)); return Math.abs(q.y - n.target.y) < 2.5 && Math.hypot(q.x - n.target.x, q.z - n.target.z) < tune.flash_radius * 0.6 && los({ x: q.x, y: q.y + 1.6, z: q.z }, { x: n.target.x, y: n.target.y + 0.3, z: n.target.z }); })));
  if (hit.length && ban.size < 24) { for (const n of hit) ban.add(n.i + n.t + (n.spot || n.key)); return planNades(p, ban); }
  return out;
}
/** Points on the three ways in where the defence meets the attack, for its own grenades. */
let WAYSIN = null;
function approaches() {
  if (WAYSIN) return WAYSIN; WAYSIN = [];
  for (const z of MAPDATA.zones) { const path = lineFor(z.id, 2), L = pathLen(path); for (const back of [20, 32, 46, 60]) { const q = pointAt(path, L - back); if (WAYSIN.every(w => Math.hypot(w.x - q.x, w.z - q.z) > 7)) WAYSIN.push({ x: q.x, y: q.y, z: q.z, key: z.id + back, back }); } }
  return WAYSIN;
}
/** The earliest second an attacker can be at a point, at a run: what the defence times its grenades by. */
function arrival(at) {
  let best = 1e9; for (const z of MAPDATA.zones) { const n = nearOn(lineFor(z.id, 2), at); if (n.off < 9) best = Math.min(best, n.s / tune.knife_speed); }
  return best > 1e8 ? tune.plant_at : best;
}
/** The same for a fighter in the middle of the fight: from where he is now, along what is left of his way. Null when he will not come near enough. */
function liveNade(u, n) {
  if (!n.target || n.thrown || !u.alive) return null; const d0 = Math.hypot(u.x - n.target.x, u.z - n.target.z);
  if (u.side === 'def') { if (d0 > nadeRange(n.type)) return null; const at = Math.max(state.t + 0.3, arrival(n.target) - popDelay(n.type, d0)); return { from: { x: u.x, y: u.y, z: u.z }, at, pop: at + popDelay(n.type, d0) }; }
  const m = u.lead || u; if (!m.path || m.pi >= m.path.length) return null; const path = wayOn(m), s = (n.hand ? pinSpot(path, n.type, n.target, n.pin) : null) ?? throwSpot(path, n.type, n.target) ?? (n.hand ? throwSpot(path, n.type, n.target, -99) : null); if (s === null) return null;
  const q = pointAt(path, s), at = state.t + s / Math.max(0.5, moveSpeed(m)); return { s, path, from: { x: q.x, y: q.y, z: q.z }, at, pop: at + popDelay(n.type, Math.hypot(q.x - n.target.x, q.z - n.target.z)) }; // the second is a guess: livePlan works it out
}
/** All grenades still in hand of one player in the middle of the fight, with the second each goes off: the rest of the way is walked through as before the round. moved: {i, t, target}, a grenade being dragged. */
function livePlan(k, moved = null) {
  const out = [], mine = units.filter(u => u.owner === k && u.alive), stops = {};
  for (const u of mine) for (const n of u.nades) { if (n.thrown || !n.target) continue; const w = moved && moved.i === u.i && moved.t === n.type ? { ...n, target: moved.target, pin: moved.pin, hand: true } : n, q = liveNade(u, w); if (q) { const o = { i: u.i, t: n.type, target: w.target, hand: w.hand, ...q }; out.push(o); (stops[u.i] = stops[u.i] || []).push(o); } }
  if (!mine.length || mine[0].side === 'def') return out;
  const run = match.players[k].squad.map(f => { const u = mine.find(u => u.i === f.i), m = u && (u.lead || u); if (!m || !m.path || m.pi >= m.path.length) return null; const path = wayOn(m);
    return { f, L: { looks: u.looks, check: u.check, peek: u.peek, move: u.move }, path, len: pathLen(path), sights: sightsOn(path), near: closeOn(path, u.check ? 9 : 15), runLeft: path.runLen, s: 0, stop: 0, at: [state.t], lead: m === u ? null : m.i, base: tune.knife_speed * weaponOf(u).speed / 250, gap: 0, todo: (stops[f.i] || []).slice().sort((a, b) => a.s - b.s) }; });
  for (const r of run) if (r && r.lead !== null) { if (!run[r.lead]) r.lead = null; else r.gap = tune.support_gap * (1 + 0.6 * run.filter(q => q && q.lead === r.lead && q.f.i < r.f.i).length); }
  walkThrough(run, { past: state.past || new Set(), cleared: new Set(state.cleared), clouds: smokes.map(c => ({ x: c.x, y: c.y, z: c.z, r: tune.smoke_radius, t: state.t - c.t })), from: state.t });
  for (const n of out) { const r = run[n.i]; if (r) { const d = n.pop - n.at; n.at = timeAt(r, n.s); n.pop = n.at + d; } }
  return out;
}
/** What is left of a fighter's way, from where he stands. */
function wayOn(m) { const path = [{ x: m.x, y: m.y, z: m.z }, ...m.path.slice(m.pi)]; path.runLen = Math.max(0, m.runLeft); return path; }
/** New ways in the fight: every grenade still in hand gets its throwing place on them. */
function replanLive(p) { const plan = livePlan(p.k); for (const u of units) if (u.owner === p.k && u.alive) for (const n of u.nades) if (!n.thrown) { const q = plan.find(q => q.i === u.i && q.t === n.type); n.from = q && q.from; n.at = q && q.at; } }
/** Is an attacker at the place of his throw? A follower walks up to a metre beside the line, so he throws at the planned second or at his nearest point, not as soon as he is within that metre. */
function atThrow(u, n) {
  const d = farFrom(u, n.from); if (!u.lead) return d < 0.5;
  if (n.nearOf !== n.from) { n.nearOf = n.from; n.near = d; } n.near = Math.min(n.near, d);
  return d < 1 && (d < 0.25 || state.t >= n.at || d > n.near + 0.02);
}
/** Is it time for a grenade of the plan? An attacker throws at its place on his line, a defender at its second. One the player placed flies whatever happens; the game's own waits when a teammate would be hurt. */
function dueNade(u) {
  if (aim && unitOf(aim.k, aim.i) === u) return null;
  return u.nades.filter(n => !n.thrown && n.from && (u.side === 'atk' ? atThrow(u, n) && Math.abs(u.y - n.from.y) < 1.5 : state.t >= n.at && state.t < n.at + 6)
    && farFrom(u, n.target) <= nadeRange(n.type) && (n.hand || !units.some(m => m.alive && m.side === u.side && Math.abs(m.y - n.target.y) < 2.5 && (n.type === 'flash' ? m !== u && farFrom(m, n.target) < tune.flash_radius * 0.6 && los(eye(m), { x: n.target.x, y: n.target.y + 0.3, z: n.target.z }) : n.type !== 'smoke' && farFrom(m, n.target) < nadeSize(n.type) + tune.nade_safe)))).sort((a, b) => a.at - b.at)[0] || null;
}

// ---- Drawing ----
const lineMats = [];
const GLOW = 2.6; // the light round a line reaches this many times its half width
/** A glowing line along a path. wide: metres across; slow: metres from which he walks (drawn as dashes); glow: 0 = a bare thin line. Light runs along it the way he goes. */
function bandMesh(path, color, { wide = 0.5, off = 0, slow = 1e9, op = 1, order = 6, glow = 1 } = {}) {
  const pts = [path[0]]; // corners rounded a little: easier on the eye
  for (let i = 1; i < path.length - 1; i++) { const a = path[i - 1], b = path[i], c = path[i + 1], d1 = Math.hypot(b.x - a.x, b.z - a.z), d2 = Math.hypot(c.x - b.x, c.z - b.z), k1 = Math.min(1, d1 / 2) / (d1 || 1), k2 = Math.min(1, d2 / 2) / (d2 || 1);
    for (const q of [0, 0.5, 1]) { const w = [(1 - q) * (1 - q), 2 * q * (1 - q), q * q], g = v => w[0] * (b[v] + (a[v] - b[v]) * k1) + w[1] * b[v] + w[2] * (b[v] + (c[v] - b[v]) * k2); pts.push({ x: g('x'), y: g('y'), z: g('z'), layer: b.layer }); } }
  pts.push(path[path.length - 1]);
  const pos = [], uv = [], side = [], idx = [], L = pathLen(pts), n = Math.max(2, Math.ceil(L / 0.5));
  for (let k = 0; k <= n; k++) { const s = L * k / n, p = pointAt(pts, s), a = pointAt(pts, Math.max(0, s - 0.3)), b = pointAt(pts, Math.min(L, s + 0.3)), d = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d;
    for (const e of [-1, 1]) { pos.push(p.x, p.y + 0.18, p.z); side.push(nx * (off + e * wide / 2 * GLOW), nz * (off + e * wide / 2 * GLOW)); uv.push(s, e); }
    if (k) idx.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2 - 1, k * 2 + 1, k * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('side', new THREE.Float32BufferAttribute(side, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(color) }, op: { value: op }, t: { value: 0 }, slow: { value: slow }, glow: { value: glow }, grow: { value: 1 } },
    vertexShader: 'attribute vec2 side; uniform float grow; varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(side.x, 0.0, side.y) * grow, 1.0); }',
    fragmentShader: `uniform vec3 col; uniform float op, t, slow, glow, grow; varying vec2 v;
      void main() { float e = abs(v.y) * %GLOW%, core = 1.0 - smoothstep(0.8, 1.05, e), halo = max(0.0, 1.0 - e / %GLOW%); vec3 c = col;
        if (v.x > slow && fract((v.x - t * 1.6) / (1.5 * grow)) > 0.62) discard;
        float w = fract((v.x - t * 9.0) / (14.0 * grow)); c = mix(c, vec3(1.0), glow * core * (0.04 + 0.6 * smoothstep(0.8, 1.0, w) * (1.0 - e * 0.5)));
        gl_FragColor = vec4(c, op * max(core, halo * halo * 0.8 * glow));
        #include <colorspace_fragment>
      }`.replaceAll('%GLOW%', GLOW.toFixed(1)) });;
  lineMats.push(m); const out = new THREE.Mesh(g, m); out.renderOrder = order; out.frustumCulled = false; return out;
}
/** The squad's lines and grenades over the map. */
let nadePlan = [], lineOff = [0, 0, 0, 0, 0];
/** A rush is drawn thicker than a line with checks. */
const lineWide = checks => checks ? 0.2 : 0.36;
function drawRoutes() {
  lineMats.length = 0; const p = me(), atk = p.side === 'atk', order = [...p.squad].sort((a, b) => (a.i === sel) - (b.i === sel));
  lineOff = [0, 0, 0, 0, 0]; if (atk) for (const f of order) { if (!f.zone) continue;
    const m = planLead(p, f, f.zone), path = planLine(p, m), L = legacy(m, p), on = f.i === sel, mates = p.squad.filter(q => q.zone === f.zone), off = lineOff[f.i] = (mates.indexOf(f) - (mates.length - 1) / 2) * 0.55, checks = L.looks === 'none' ? [] : lookNames(L.looks, pastOf(p), path);
    planGfx.add(bandMesh(path, f.color, { wide: lineWide(m !== f || checks.length > 0), off, slow: L.move === 'walk' ? path.runLen : 1e9, op: on ? 1 : 0.7, order: on ? 8 : 6 }));
    if (on) for (const n of checks) { const q = slots.find(s => s.name === n), a = pointAt(path, sightsOn(path)[n]); const ray = lineMesh([a, q], '#ffffff', true, 0.4); ray.material.opacity = 0.35; planGfx.add(ray); const r = ringMesh(0.45, '#ffffff', 0.16, 0.9); r.position.set(a.x, a.y + 0.2, a.z); r.renderOrder = 9; planGfx.add(r); } }
  nadePlan = planNades(p); drawNades(nadePlan, i => p.squad[i]);
}
/** Where each grenade lands: the ground it takes, and a thin line there from the place of the throw. */
function drawNades(list, who) {
  for (const n of list) { const f = who(n.i), on = f.i === sel, col = NADE_COL[n.t], r = nadeSize(n.t), a = n.from, b = n.target;
    if (on) { const d = new THREE.Mesh(new THREE.CircleGeometry(n.t === 'flash' ? 1.2 : r, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); d.rotation.x = -Math.PI / 2; d.position.set(b.x, b.y + 0.14, b.z); d.renderOrder = 5; planGfx.add(d); }
    if (Math.hypot(a.x - b.x, a.z - b.z) > 0.5) planGfx.add(bandMesh([a, { ...b, layer: 0 }], on ? '#ffffff' : f.color, { wide: 0.09, glow: 0, op: on ? 0.95 : 0.5, order: on ? 9 : 7 })); }
  drawMarks(list, who);
}
const NADE_COL = { he: '#9fd05a', flash: '#9fdcff', smoke: '#e6e6e6', molotov: '#ff9a3a' };
const boomSecs = s => s.toFixed(1).replace('.', ',') + tr(' с');
/** What a grenade does, as the picture in its ring (the person's rule, 2026-12-24): blast, flash, fire, smoke. */
const BOOM_PIC = {
  he: '<path fill="#ff4a12" d="M12.500 17h7l1.500 9 5 3.500H6L11 26Z"/><path fill="#ffc22e" d="M14.500 17h3l1 10h-5Z"/><g fill="#8b3a1c"><circle cx="8" cy="12" r="6"/><circle cx="24" cy="12" r="6"/><circle cx="16" cy="8" r="7.500"/></g><g fill="#ff7a1c"><circle cx="9.500" cy="12" r="4.500"/><circle cx="22.500" cy="12" r="4.500"/><circle cx="16" cy="9" r="6"/></g><ellipse cx="16" cy="12.500" rx="7" ry="3.500" fill="#ffd34a"/><path fill="#b9b1a6" d="M2 30.500c0-3 4-4 6-2.500 2-2 5-1.500 8-1 3-.5 6-1 8 1 2-1.500 6-.5 6 2.500Z"/>',
  flash: '<path fill="#bfe6ff" d="M24.1 7.9L20.5 16.0L24.1 24.1L16.0 20.5L7.9 24.1L11.5 16.0L7.9 7.9L16.0 11.5Z"/><path fill="#fff" d="M16.0 0.0L18.5 13.5L32.0 16.0L18.5 18.5L16.0 32.0L13.5 18.5L0.0 16.0L13.5 13.5Z"/><circle cx="16" cy="16" r="5" fill="#fff"/>',
  molotov: '<path fill="#ff4d14" d="M17 .8C18 7 26 10.500 26.500 20 26.800 27 22 31.300 16 31.300S5.200 27 5.500 20.500C5.700 16.500 8 14 9 10.500c1.700 1.200 2.500 2.800 2.800 4.500C15 11.500 17.500 7 17 .8Z"/><path fill="#ffc52e" d="M16.500 14c.6 4 4.800 5.700 4.800 10.300 0 3.700-2.300 5.700-5.300 5.700s-5.300-2-5.300-5.200c0-2.600 1.500-3.700 2.200-5.900 1 .7 1.500 1.500 1.700 2.400 1.300-1.900 2.100-4.300 1.900-7.300Z"/>',
  smoke: '<g fill="#a9b0b8"><circle cx="8.500" cy="20.500" r="7"/><circle cx="23.500" cy="20.500" r="7"/><circle cx="16" cy="23" r="6.500"/></g><g fill="#eef1f4"><circle cx="11.500" cy="13" r="6.500"/><circle cx="20.500" cy="11.500" r="7.300"/><circle cx="16" cy="18" r="6.500"/></g>',
};
const boomPic = t => `<svg viewBox="0 0 32 32" aria-hidden="true">${BOOM_PIC[t]}</svg>`;
/** The grenades as rings on the line, at the place of the throw: the picture inside, the second it goes off beside it. Of the chosen fighter also the ends, where they land. They lie on the page, so a finger can take one. */
function drawMarks(list, who) {
  const atk = list.length && who(list[0].i).side === 'atk', live = state.phase === 'live';
  setHTML($('#nmarks'), list.map(n => { const f = who(n.i), nm = nadeOn(f.side, n.t).name, held = nmDrag && nmDrag.moved && nmDrag.i === n.i && nmDrag.t === n.t; return `<button class="nmark ${n.i === sel ? 'mine' : ''} ${held && !nmDrag.end ? 'held' : ''}" data-nm="${n.i}:${n.t}" style="--c:${f.color}" title="${esc(`${f.name}, ${nm}: ${live ? tr('взорвётся через') : tr('взрыв на')} ${boomSecs(live ? Math.max(0, n.pop - state.t) : n.pop)}. ${atk ? tr('Тяните по линии: оттуда бросит') : tr('Тяните: туда бросит')}`)}">${boomPic(n.t)}<b>${boomSecs(live ? Math.max(0, n.pop - state.t) : n.pop)}</b><i></i></button>`; }).join('')
    + list.filter(n => n.i === sel).map(n => `<button class="nend" data-nm="${n.i}:${n.t}" data-end style="--c:${NADE_COL[n.t]}" title="${esc(tr`${nadeOn(who(n.i).side, n.t).name}: место взрыва, можно перетащить`)}"></button>`).join(''));
  const els = [...$('#nmarks').children]; markList = list; markEls = els.slice(0, list.length); markEnds = els.slice(list.length); markAt = '';
}
let markList = [], markEls = [], markEnds = [], markAt = '', nmDrag = null; const markV = new THREE.Vector3();
/** A point of the map on the screen. */
function flat(p) { markV.set(p.x, p.y + 0.2, p.z).project(cam); return { x: (markV.x + 1) / 2 * innerWidth, y: (1 - markV.y) / 2 * innerHeight, out: markV.z > 1 }; }
/** Metres along a line to its place nearest to a point of the screen, so a ring follows the finger over walls and roofs too. */
function underFinger(path, at) {
  let best = 0, bd = 1e9; const L = pathLen(path); for (let s = 0; s <= L; s += 0.5) { const q = flat(pointAt(path, s)), d = Math.hypot(q.x - at.clientX, q.y - at.clientY); if (!q.out && d < bd) { bd = d; best = s; } }
  return best;
}
/** Every picture: light runs along the lines, and the rings stay on them without covering each other. */
function placeMarks() {
  const box = $('#nmarks'), show = overlay.visible && planGfx.visible && (scene === 'plan' && planStep === 'plan' || paused()); box.hidden = !show; if (!show) return;
  if (nmDrag && nmDrag.at) moveMark();
  const time = CALM.matches ? 0 : clock.now() % 1000; for (const m of lineMats) m.uniforms.t.value = time;
  cam.updateMatrixWorld(); const w = innerWidth, h = innerHeight, sig = cam.matrixWorld.elements.map(v => v.toFixed(3)).join() + w + 'x' + h; if (sig === markAt) return; markAt = sig;
  const mpp = 2 * cam.position.distanceTo(controls.target) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / h, grow = Math.max(1, 13 * mpp); for (const m of lineMats) m.uniforms.grow.value = grow; // from afar a line stays a few pixels wide
  const phone = document.body.classList.contains('m'), room = openRect(), top = room.top, low = room.top + room.height, tight = room.height < 200, done = [];
  const onLine = (n, s) => { const p = pointAt(n.path, s), a = pointAt(n.path, Math.max(0, s - 0.3)), b = pointAt(n.path, s + 0.3), d = Math.hypot(b.x - a.x, b.z - a.z) || 1, off = (lineOff[n.i] || 0) * grow; return flat({ x: p.x - (b.z - a.z) / d * off, y: p.y, z: p.z + (b.x - a.x) / d * off }); };
  const cover = (l, u, r, d) => done.reduce((sum, o) => sum + Math.max(0, Math.min(r, o.r) - Math.max(l, o.l) + 3) * Math.max(0, Math.min(d, o.d) - Math.max(u, o.u) + 3), 0);
  for (const { n, k } of markList.map((n, k) => ({ n, k })).sort((a, b) => (b.n.i === sel) - (a.n.i === sel) || a.n.at - b.n.at)) {
    const el = markEls[k], mine = n.i === sel, at = n.path ? onLine(n, n.s) : flat(n.from), R2 = (mine ? 40 : phone ? 22 : 26) / 2, T = mine ? 50 : phone ? 0 : 36, base = flat(n.from); el.px = base.x; el.py = base.y;
    el.hidden = at.out || at.x < 0 || at.x > w || at.y < top - R2 || at.y > low + R2 || !mine && tight; if (el.hidden) continue; let best = null, bw = 1e9;
    const tryAt = (x, y, cost) => { if (x - R2 < 2 || x + R2 > w - 2 || y - R2 < top || y + R2 > low) return; for (const left of T ? [0, 1] : [0]) { const l = x - R2 - (left ? T : 0), r = x + R2 + (left ? 0 : T); if (l < 2 || r > w - 2) continue; const c = cover(l, y - R2, r, y + R2) * 4 + cost + left * 6; if (c < bw) { bw = c; best = { x, y, left, l, r, u: y - R2, d: y + R2 }; } } };
    tryAt(at.x, at.y, 0); // at its place, or a little along the line, or beside it
    if (n.path && bw > 6) { const L = pathLen(n.path); for (let j = 1; j <= 10; j++) for (const e of [-1, 1]) { const s = n.s + e * j * 6 * mpp; if (s < 0 || s > L) continue; const q = onLine(n, s); if (!q.out) tryAt(q.x, q.y, j * 6 * 1.2); } }
    if (bw > 90) for (let ring = 1; ring < 7; ring++) for (let q = 0; q < 12; q++) tryAt(at.x + Math.sin(q / 6 * Math.PI) * ring * R2 * 1.1, at.y - Math.cos(q / 6 * Math.PI) * ring * R2 * 1.1, 60 + ring * R2);
    if (!best) { el.hidden = true; continue; } done.push(best); el.classList.toggle('left', !!best.left); el.style.transform = `translate(${(best.x - R2).toFixed(1)}px,${(best.y - R2).toFixed(1)}px)`;
    const dx = at.x - best.x, dy = at.y - best.y, d = Math.hypot(dx, dy), stem = el.lastElementChild; stem.hidden = d < R2; stem.style.width = d.toFixed(1) + 'px'; stem.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`; }
  markList.filter(n => n.i === sel).forEach((n, k) => { const el = markEnds[k], q = flat(n.target); el.px = q.x; el.py = q.y; el.hidden = q.out || q.x < 0 || q.x > w || q.y < top || q.y > low; el.style.transform = `translate(${(q.x - 16).toFixed(1)}px,${(q.y - 16).toFixed(1)}px)`; });
}
/** The line of one of the player's fighters: the planned one, or in the fight what is left of it. Null for a defender. */
function wayOf(i) {
  const f = me().squad[i]; if (f.side !== 'atk') return null; if (state.phase !== 'live') return f.zone ? planLine(me(), planLead(me(), f, f.zone)) : null;
  const u = unitOf(me().k, i), m = u.lead || u; return m.path && m.pi < m.path.length ? wayOn(m) : null;
}
/** Where a grenade dragged to a point of the floor lands: into a hiding place or onto the fighter's line when one is near, else right there. */
function snapNade(i, p) {
  const s = slots.reduce((b, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y); return d < b.d ? { d, q } : b; }, { d: 1.6, q: null }).q; if (s) return { x: s.x, y: s.y, z: s.z };
  const path = wayOf(i);
  if (path) { const n = nearOn(path, p); if (n.off < tune.nade_snap) { const q = pointAt(path, n.s); return { x: q.x, y: q.y, z: q.z }; } }
  return { x: p.x, y: p.y, z: p.z };
}
/** The dragged grenade follows the pointer. A ring slides along the line: from there he throws. An end moves the place where it lands. Where he cannot throw it stays at the last good place. */
function moveMark() {
  const g = nmDrag, at = g.at, p = me(), f = p.squad[g.i], live = state.phase === 'live', path = wayOf(g.i), n = markList.find(n => n.i === g.i && n.t === g.t); g.at = null; g.bad = true;
  const h = g.end || !path ? floorAt(at) : null; if (n && (h || !g.end && path)) { const slid = h ? null : slideNade(path, g.t, n.target, underFinger(path, at)), to = slid ? slid.target : g.end || !path ? h && snapNade(g.i, h) : null, pin = slid ? slid.from : g.pin || n.from;
    if (to && live) { const u = unitOf(p.k, g.i), own = nadeOf(u, g.t), q = own && liveNade(u, { ...own, target: to, pin, hand: true }); if (q) { g.to = to; g.pin = pin; g.bad = false; } drawOrders(); }
    else if (to) { const was = [f.utilTarget[g.t], f.nadeSet[g.t], f.nadeFrom[g.t]]; f.utilTarget[g.t] = to; f.nadeSet[g.t] = true; f.nadeFrom[g.t] = path ? pin : null; planNades(p); if (f.nadeSet[g.t]) { g.bad = false; g.to = to; g.pin = pin; } else [f.utilTarget[g.t], f.nadeSet[g.t], f.nadeFrom[g.t]] = was; drawPlan(); } }
  const el = $(`[data-nm="${g.i}:${g.t}"]${g.end ? '[data-end]' : ''}`); if (el) el.classList.add(g.bad ? 'bad' : 'held');
}
/** The grenades of the squad that has stopped the fight, for the map in a pause. */
function liveList() { return livePlan(state.paused, nmDrag && nmDrag.to ? { i: nmDrag.i, t: nmDrag.t, target: nmDrag.to, pin: nmDrag.pin } : null); }
addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('[data-nm]'); if (!b || e.button) return; e.stopImmediatePropagation(); e.preventDefault();
  const [i, t] = b.dataset.nm.split(':'); nmDrag = { i: +i, t, end: 'end' in b.dataset, id: e.pointerId, x: e.clientX, y: e.clientY, dx: b.px - e.clientX, dy: b.py - e.clientY, moved: false, at: null, to: null, pin: null }; ptrDown = true; controls.enabled = false;
}, true);
addEventListener('pointermove', e => {
  const g = nmDrag; if (!g || e.pointerId !== g.id) return; e.stopImmediatePropagation();
  if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
  if (!g.moved) { g.moved = true; sel = g.i; $('#nmarks').classList.add('drag'); }
  g.at = { clientX: e.clientX + g.dx, clientY: e.clientY + g.dy };
}, true);
/** Let go: the grenade stays where it was last allowed. A press without a drag chooses its fighter. */
function dropMark(e) {
  const g = nmDrag; if (!g || e.pointerId !== g.id) return; e.stopImmediatePropagation(); if (g.at && e.type === 'pointerup') moveMark();
  nmDrag = null; ptrDown = false; controls.enabled = true; $('#nmarks').classList.remove('drag'); if (!state || !match) return; const live = state.phase === 'live'; sel = g.i;
  if (g.moved) { suppressClick = true; setTimeout(() => suppressClick = false, 0);
    if (g.bad && (g.end || !wayOf(g.i))) toast(tr`${me().squad[g.i].name}: ${nadeOn(me().side, g.t).name.toLowerCase()} туда не добросить`);
    if (g.to) { tone(740, 0.07, 'triangle', 0.15); if (live) { if (e.type === 'pointerup') give({ c: 'nade', i: g.i, t: g.t, at: g.to, from: g.pin }); } else events.push({ type: 'nade', f: g.i, t: g.t }); } }
  if (live) { if (paused()) drawOrders(); } else if (scene === 'plan') drawPlan(); buildUI();
}
addEventListener('pointerup', dropMark, true); addEventListener('pointercancel', dropMark, true);
