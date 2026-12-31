'use strict';
// Основа: параметры страницы, генератор случайности, клавиши, звук, сетка карты и поиск пути.
// ---- Built to be checked ----------------------------------------------------------------
const params = new URLSearchParams(location.search);
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value }); // live: tune.speed is CONFIG.speed.value
const STEP = 1 / 60;            // simulation step in seconds; motion is per second, never per frame
const TITLE = GAME.name;
document.documentElement.lang = LANG; document.querySelector('#lbar [data-learn=skip]').textContent = tr('Пропустить'); document.querySelector('#radar').setAttribute('aria-label', tr('Радар')); document.querySelector('#ntime .tr').setAttribute('aria-label', tr('Время броска')); document.querySelector('#ntime button').textContent = tr('Вернуть');
const TOUCH = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
const clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 }; // a check may inject one
const CHEAP = params.get('render') === 'cheap'; // a headless shot or check: 3D draws cheap; players never see it
let seed;
function rng() { // mulberry32; every gameplay random call reads this, never Math.random
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
let fxSeed = 7;
function fxr() { fxSeed = (fxSeed * 1664525 + 1013904223) >>> 0; return fxSeed / 4294967296; } // looks only, never gameplay
const events = []; // window.game.events: anything the game wants a run to see
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- Input ------------------------------------------------------------------------------
const down = new Set(), hit = new Set();
const pressed = code => hit.has(code);
// The listeners themselves are in main.js.

// ---- Audio ------------------------------------------------------------------------------
let audio = null, muted = false;
function startAudio() {
  if (!audio) {
    const ac = window.GAME_AUDIO || new (window.AudioContext || window.webkitAudioContext)();
    const out = ac.createGain(); out.gain.value = muted ? 0 : tune.volume;
    const mix = ac.createDynamicsCompressor(); mix.threshold.value = -14; mix.ratio.value = 6; mix.release.value = 0.15; // many shots at once must not crackle
    out.connect(mix).connect(ac.destination); audio = { ac, out };
    loadSounds();
  }
  if (audio.ac.state === 'suspended') audio.ac.resume();
}
function setMuted(m) { muted = m; if (audio) audio.out.gain.value = m ? 0 : tune.volume; }
addEventListener('tune', () => setMuted(muted));
function tone(freq, dur, type = 'square', vol = 0.3) {
  if (!audio || muted) return;
  const t = audio.ac.currentTime, o = audio.ac.createOscillator(), g = audio.ac.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.out); o.start(t); o.stop(t + dur);
}

// ---- Map grid and navigation ----------------------------------------------------------------
const NAV = window.NAV, R = NAV.res, NX = NAV.nx, NZ = NAV.nz, MPX = NAV.metresPerPx;
const BR = NAV.bridge; // x0,z0,x1,z1 (m), low y, high y: the catwalk over the tunnel
const BRIDGE_WALL_X = NAV.bridgeWallX; // the catwalk's west wall: its top layer starts east of it
const CELL_M = NAV.cellM;               // metres in one cell of the person's grid (6 m on the map of 2026-12-16)
const LVLY = l => NAV.levelY[l + 1];    // floor height of level -1, 0, +1 (-3, 0, +2.7 m)
const bridgeCell = new Uint8Array(NX * NZ);
for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
  const x = (ix + .5) * R, z = (iz + .5) * R;
  if (x > BR[0] && x < BR[2] && z > BR[1] && z < BR[3]) bridgeCell[iz * NX + ix] = 1;
}
const WALK = Uint8Array.from(NAV.walk, c => c === '1'), SIGHT = Uint8Array.from(NAV.sight, c => c === '1'); // doors are stamped in at boot
const walkable = i => WALK[i] === 1;
const seeThrough = i => SIGHT[i] === 1;
const levelOf = y => y < -0.9 ? -1 : y > 0.9 ? 1 : 0;
const COVER = new Float32Array(NX * NZ); // top (m) of low cover over a cell: a line of sight below it is blocked
let EDGE = null; // cells at a ledge, where a fighter on the upper floor can look down
function buildEdges() {
  EDGE = new Uint8Array(NX * NZ);
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
    const i = iz * NX + ix; if (!WALK[i] || bridgeCell[i]) continue; const h = NAV.h[i];
    for (let dz = -3; dz <= 3 && !EDGE[i]; dz++) for (let dx = -3; dx <= 3; dx++) { // three cells: the kerb stands between
      const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue;
      const j = jz * NX + jx; if (WALK[j] && !bridgeCell[j] && NAV.h[j] < h - 10) { EDGE[i] = 1; break; }
    }
  }
}
/** The person's rule: the -1 floor and the +1 floor see each other only when the upper one stands at the edge. */
function levelSee(a, b) {
  const la = levelOf(a.y), lb = levelOf(b.y); if (Math.abs(la - lb) < 2) return true;
  const hi = la > lb ? a : b, i = cellIdx(hi.x, hi.z); return i >= 0 && EDGE[i] === 1;
}
/** Call cb(cell index) for the nav cells under an upright shape, turned or not. */
function underShape(o, cb) {
  const r = o.rotation.y, b = new THREE.Box3(); o.rotation.y = 0; o.updateMatrixWorld(true); b.setFromObject(o); o.rotation.y = r; o.updateMatrixWorld(true);
  const { x: ox, z: oz } = o.position, c = Math.cos(r), s = Math.sin(r), far = Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z), g = 0.12;
  for (let z = oz - far; z <= oz + far; z += R) for (let x = ox - far; x <= ox + far; x += R) { const i = cellIdx(x, z); if (i < 0) continue; const dx = ((i % NX) + .5) * R - ox, dz = (Math.floor(i / NX) + .5) * R - oz, lx = ox + dx * c - dz * s, lz = oz + dx * s + dz * c;
    if (lx > b.min.x - g && lx < b.max.x + g && lz > b.min.z - g && lz < b.max.z + g) cb(i); }
  return b;
}
/** What the shapes on the map hide: every crate, barrel, car and low wall blocks the lines of sight below its top, as tall as it is.
 *  (Until 2026-12-25 all crates were cut to 2/3 of a fighter; now they have the heights measured on Dust 2.) */
function setCover(root) {
  const crate = new Set(), shapes = []; root.traverse(o => { if (/^(Crate|MidKerb|PitParapet|SiteCurb|Sack|Container|Car|Barrel)/.test(o.name) && !shapes.includes(o.parent)) shapes.push(o); }); // a prop once, even when it is a group of meshes
  for (const o of shapes) { const cells = [], top = underShape(o, i => cells.push(i)).max.y; for (const i of cells) { COVER[i] = Math.max(COVER[i], top); if (/^(Crate|Container)/.test(o.name)) crate.add(i); } }
  // a crate taller than a man is a wall for the sight, unless somebody can stand near it on a higher floor and look over it
  for (const i of crate) { if (COVER[i] - NAV.h[i] / 10 < tune.full_cover_h) continue; const x = i % NX, z = Math.floor(i / NX); let over = bridgeCell[i];
    for (let dz = -8; dz <= 8 && !over; dz++) for (let dx = -8; dx <= 8; dx++) { const j = (z + dz) * NX + x + dx; if (WALK[j] && NAV.h[j] / 10 + 1.2 > COVER[i]) { over = 1; break; } }
    if (!over) SIGHT[i] = 0; }
  // rims on every ledge of the upper floor (+1) over a lower floor
  const segs = [];
  for (let iz = 1; iz < NZ - 1; iz++) for (let ix = 1; ix < NX - 1; ix++) {
    const i = iz * NX + ix; if (!SIGHT[i] || bridgeCell[i] || NAV.h[i] < 12) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (iz + dz) * NX + ix + dx; if (!SIGHT[j] || bridgeCell[j] || NAV.h[j] > NAV.h[i] - 10 || Math.max(COVER[i], COVER[j]) > NAV.h[i] / 10 + tune.rim_h) continue; // a kerb stands here already
      segs.push({ x: (ix + .5 + dx * 0.42) * R, z: (iz + .5 + dz * 0.42) * R, y: NAV.h[i] / 10, along: dx ? 'z' : 'x' });
      COVER[i] = Math.max(COVER[i], NAV.h[i] / 10 + tune.rim_h);
    }
  }
  const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ color: LOOK.cap, roughness: 0.9 });
  const im = new THREE.InstancedMesh(geo, mat, segs.length), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), ps = new THREE.Vector3();
  segs.forEach((g, k) => { sc.set(g.along === 'x' ? R + 0.02 : 0.16, tune.rim_h, g.along === 'z' ? R + 0.02 : 0.16); ps.set(g.x, g.y + tune.rim_h / 2, g.z); m4.compose(ps, q, sc); im.setMatrixAt(k, m4); });
  im.castShadow = im.receiveShadow = true; scene3.add(im);
}
/** Doors at the end of mid and in the long passage: seen from the attack's side the left leaf is open inward
 *  (away from the attack) by door_left_deg, the right one outward by door_right_deg (the other way round for the pairs in MAPDATA.doors_swapped); the spot behind it becomes a hide. They block sight and movement. */
function setDoors(root) {
  const leaves = []; root.traverse(o => { if (/^MidDoor(?!Lintel)/.test(o.name) && o.isMesh) leaves.push(o); });
  const pairs = {}; for (const o of leaves) (pairs[Math.round(o.position.z)] = pairs[Math.round(o.position.z)] || []).push(o);
  for (const pr of Object.values(pairs)) {
    if (pr.length !== 2) continue; pr.sort((a, b) => a.position.x - b.position.x);
    const back = MAPDATA.doors_swapped.some(n => pr[0].name.includes('_' + n + '_')) ? -1 : 1;
    pr.forEach((o, k) => {
      // the attack comes from +z; a leaf's local +x (left) or -x (right) runs from its hinge
      o.rotation.y = back * (k === (back > 0 ? 1 : 0) ? tune.door_right_deg : tune.door_left_deg) * Math.PI / 180; o.updateMatrixWorld(true);
      o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, fx = Math.abs(b.max.x) > Math.abs(b.min.x) ? b.max.x : b.min.x;
      const a = new THREE.Vector3(0, 0, 0).applyMatrix4(o.matrixWorld), e = new THREE.Vector3(fx, 0, 0).applyMatrix4(o.matrixWorld);
      const x0 = Math.min(a.x, e.x) - 1, x1 = Math.max(a.x, e.x) + 1, z0 = Math.min(a.z, e.z) - 1, z1 = Math.max(a.z, e.z) + 1;
      for (let z = z0; z <= z1; z += R / 2) for (let x = x0; x <= x1; x += R / 2) {
        const i = cellIdx(x, z); if (i < 0) continue; const cx = ((i % NX) + .5) * R, cz = (Math.floor(i / NX) + .5) * R, d = segPointDist(a, e, { x: cx, z: cz });
        if (d < 0.38) { SIGHT[i] = 0; WALK[i] = 0; } // thick enough that no diagonal line slips between two cells
      }
    });
  }
}
const cellIdx = (x, z) => { const ix = Math.floor(x / R), iz = Math.floor(z / R); return ix < 0 || iz < 0 || ix >= NX || iz >= NZ ? -1 : iz * NX + ix; };
function nodeY(id) { const i = id >> 1; return bridgeCell[i] ? ((id & 1) ? BR[5] : BR[4]) : NAV.h[i] / 10; }
function nodeOk(id) {
  const i = id >> 1, l = id & 1;
  if (!walkable(i)) return false;
  if (!bridgeCell[i]) return l === 0;
  return !(l === 1 && ((i % NX) + .5) * R < BRIDGE_WALL_X);
}
const nodePos = id => { const i = id >> 1; return { x: ((i % NX) + .5) * R, z: (Math.floor(i / NX) + .5) * R, y: nodeY(id), layer: id & 1 }; };
/** Ground height under (x, z); on the catwalk cells the layer closest to yHint. */
function groundY(x, z, yHint) {
  const i = cellIdx(x, z); if (i < 0) return yHint;
  if (bridgeCell[i]) return Math.abs(yHint - BR[4]) < Math.abs(yHint - BR[5]) ? BR[4] : BR[5];
  return NAV.h[i] / 10;
}
/** Nearest usable node to a point, preferring a floor near yPref. */
function snap(x, z, yPref = 0) {
  const cx = Math.floor(x / R), cz = Math.floor(z / R); let best = -1, bd = 1e9;
  for (let r = 0; r <= 10 && best < 0; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const ix = cx + dx, iz = cz + dz; if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
    for (const l of [0, 1]) {
      const id = (iz * NX + ix) * 2 + l; if (!nodeOk(id)) continue;
      const d = Math.hypot(dx, dz) + Math.abs(nodeY(id) - yPref) * 3;
      if (d < bd) { bd = d; best = id; }
    }
  }
  return best;
}
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
const gScore = new Float32Array(NX * NZ * 2), came = new Int32Array(NX * NZ * 2), closed = new Uint8Array(NX * NZ * 2);
/** A* over the 0.5 m grid; steps up or down more than 0.65 m are walls (ledges). */
/** Shortest way between two nav nodes; cost, when given, multiplies the price of a cell (1 = plain floor). */
/** The way from node a to node b. cost: a multiplier per cell; dry: never through a burning patch, except out of the one he stands in. */
function astar(a, b, cost, dry) {
  if (a < 0 || b < 0) return null;
  gScore.fill(Infinity); came.fill(-1); closed.fill(0);
  const heap = [], hp = []; // binary heap of node ids by priority
  const push = (id, p) => { heap.push(id); hp.push(p); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (hp[j] <= hp[i]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; [hp[i], hp[j]] = [hp[j], hp[i]]; i = j; } };
  const pop = () => { const top = heap[0], lid = heap.pop(), lp = hp.pop(); if (heap.length) { heap[0] = lid; hp[0] = lp; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && hp[l] < hp[m]) m = l; if (r < heap.length && hp[r] < hp[m]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; [hp[i], hp[m]] = [hp[m], hp[i]]; i = m; } } return top; };
  const bp = nodePos(b), heur = id => { const p = nodePos(id); const dx = Math.abs(p.x - bp.x), dz = Math.abs(p.z - bp.z); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
  gScore[a] = 0; push(a, heur(a));
  while (heap.length) {
    const cur = pop(); if (cur === b) break; if (closed[cur]) continue; closed[cur] = 1;
    const i = cur >> 1, l = cur & 1, ix = i % NX, iz = Math.floor(i / NX), y = nodeY(cur);
    for (const [dx, dz, c] of DIRS) {
      const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue;
      const j = jz * NX + jx;
      if (dx && dz && (!walkable(iz * NX + jx) || !walkable(jz * NX + ix) || bridgeCell[j] || bridgeCell[i])) continue;
      for (let L = 0; L < (bridgeCell[j] ? 2 : 1); L++) {
        const nid = j * 2 + L; if (!nodeOk(nid) || closed[nid]) continue;
        if (bridgeCell[i] && bridgeCell[j] && L !== l) continue;
        if (Math.abs(nodeY(nid) - y) > 0.65) continue;
        if (dry && inFlames(nodePos(nid)) && !inFlames(nodePos(cur))) continue;
        const ng = gScore[cur] + c * R * (cost ? cost[j] : 1);
        if (ng < gScore[nid]) { gScore[nid] = ng; came[nid] = cur; push(nid, ng + heur(nid)); }
      }
    }
  }
  if (came[b] < 0 && a !== b) return null;
  const out = []; for (let n = b; n >= 0; n = came[n]) { out.push(n); if (n === a) break; }
  return out.reverse().map(nodePos);
}
/** True when a straight walk from p to q stays on one continuous floor, off the catwalk; dry: and out of the flames. */
function clearWalk(p, q, dry) {
  const d = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(d / 0.2); let py = p.y;
  for (let k = 1; k <= n; k++) {
    const x = p.x + (q.x - p.x) * k / n, z = p.z + (q.z - p.z) * k / n, i = cellIdx(x, z);
    if (i < 0 || !walkable(i) || bridgeCell[i]) return false;
    const y = NAV.h[i] / 10; if (Math.abs(y - py) > 0.35 || dry && inFlames({ x, y, z })) return false; py = y;
  }
  return true;
}
function smooth(pts, dry) {
  if (!pts || pts.length < 3) return pts;
  const out = [pts[0]]; let k = 0;
  while (k < pts.length - 1) {
    let j = pts.length - 1;
    while (j > k + 1 && !clearWalk(pts[k], pts[j], dry)) j--;
    out.push(pts[j]); k = j;
  }
  return out;
}
const pathLen = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return s; };
/** The person's grid: 'F3' -> centre of that cell in metres. */
function cellPos(name) {
  const g = MAPDATA.grid, c = name.charCodeAt(0) - 65, r = +name.slice(1);
  return { x: (c + .5) * g.colPx * MPX, z: (g.row0Px + (r - .5) * g.rowPx) * MPX };
}
/** Grid units (column 0 = A, row 1 = top of row 1) to metres. */
const gridPos = (c, r) => ({ x: c * MAPDATA.grid.colPx * MPX, z: (MAPDATA.grid.row0Px + (r - 1) * MAPDATA.grid.rowPx) * MPX });
function inArea(x, z, [c0, r0, c1, r1]) { const p = gridPos(c0, r0), q = gridPos(c1, r1); return x >= p.x && x <= q.x && z >= p.z && z <= q.z; }
const areaCentre = ([c0, r0, c1, r1]) => gridPos((c0 + c1) / 2, (r0 + r1) / 2);
let ZONE_OF = null; // zone index + 1 per nav cell, 0 = none
/** Each drop zone grows by MAPDATA.zone_join cells; where two would overlap the nearer one wins, so Mid, Short and Long meet edge to edge. */
function computeZoneCells() {
  ZONE_OF = new Uint8Array(NX * NZ); const g = MAPDATA.grid, J = MAPDATA.zone_join || 0;
  for (let i = 0; i < NX * NZ; i++) {
    if (!walkable(i) || bridgeCell[i]) continue;
    const x = ((i % NX) + .5) * R, z = (Math.floor(i / NX) + .5) * R, c = x / MPX / g.colPx, r = (z / MPX - g.row0Px) / g.rowPx + 1;
    let best = 0, bd = J + 1e-6;
    MAPDATA.zones.forEach((zn, k) => { for (const [c0, r0, c1, r1] of zn.areas) { const d = Math.hypot(Math.max(c0 - c, 0, c - c1), Math.max(r0 - r, 0, r - r1)); if (d < bd) { bd = d; best = k + 1; } } });
    ZONE_OF[i] = best;
  }
}
function zoneAt(x, z, y) {
  const i = cellIdx(x, z); if (i < 0 || !walkable(i)) return null;
  if (!ZONE_OF) computeZoneCells();
  return MAPDATA.zones[ZONE_OF[i] - 1] || null;
}
/** Path from a point through a zone's route to the bomb. */
function routePath(from, zone) {
  const pts = [from]; let cur = snap(from.x, from.z, from.y);
  { const c = areaCentre(zone.areas[0]), nz = snap(c.x, c.z, 0); const seg = astar(cur, nz); if (seg) { pts.push(...seg.slice(1)); cur = nz; } }
  for (const [cell, lvl] of zone.route) {
    const c = cellPos(cell), nx = snap(c.x, c.z, LVLY(lvl));
    const seg = astar(cur, nx); if (!seg) continue;
    pts.push(...seg.slice(1)); cur = nx;
  }
  const bseg = astar(cur, bomb.node); if (bseg) pts.push(...bseg.slice(1));
  const out = smooth(pts); out.knifeLen = out.runLen = lenTo(out, zone.runTo); // everyone runs this far with the knife out, whatever his stance (the person's rule)
  return out;
}
/** Metres along a path to its point nearest to [x, z]. */
function lenTo(path, [x, z]) {
  let best = 1e9, at = 0, L = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (!d) continue;
    const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (d * d))), far = Math.hypot(a.x + dx * k - x, a.z + dz * k - z);
    if (far < best) { best = far; at = L + d * k; }
    L += d;
  }
  return at;
}
/** Path from a point to a defender's spot; the whole of it is run with the knife. */
function slotPath(from, s) {
  const p = astar(snap(from.x, from.z, from.y), snap(s.x, s.z, s.y)); const out = p ? smooth(p) : [from]; out.knifeLen = pathLen(out); return out;
}
