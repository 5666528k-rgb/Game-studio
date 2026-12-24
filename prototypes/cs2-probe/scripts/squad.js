// PROTOTYPE - NOT FOR PRODUCTION
// Question: does the two-fighter trial (probe.js) hold up as five against five on a real map with walls?
// Date: 2026-12-24
//
// Runs on any map, because it finds the walkable floor itself. The two entities it needs go in from the console:
//   ent_create point_script {"targetname" "squad_script" "cs_script" "maps/scripts/squad.vjs"}
//   ent_create custom_hud_layout {"targetname" "squad_hud" "layout" "panorama/layout/custom_game/squad.xml"}
// (Entities.Spawn refuses custom_hud_layout. Without that layer fights run, but there are no marks and no plan.)
// Counter-terrorists attack from the map's terrorist spawn, terrorists hold the bomb sites (this project's rule).
// Chat commands with "!" or console "squad <command>":
//   go engine|script   one fight        series   CONFIG.seriesFights fights in each shooting mode, then a table
//   plan               the planning screen for the five attackers        stop   stop and give the camera back
// Everything measured goes to the console in lines that start with [SQUAD] and to the addon's save file.
import {
    Instance, Console, Entities, CSPlayerPawn, CSDamageTypes, CSGearSlot,
    CSHitGroup, CSMoveType, CustomCameraMode, CustomHudLayout,
} from "cs_script/point_script";

/** @typedef {{x:number,y:number,z:number}} Vec */
/** @typedef {{pitch:number,yaw:number,roll:number}} Ang */
/** @typedef {"engine"|"script"} ShootMode */
/** @typedef {{x:number,y:number,z:number,ix:number,iy:number,id:number,links:Cell[]}} Cell One walkable spot of the grid */

const TEAM_T = 2;
const TEAM_CT = 3;
const ZERO = { x: 0, y: 0, z: 0 };

/** Every tunable number of the trial. Distances in game units, times in seconds, angles in degrees. */
const CONFIG = {
    teamSize: 5,
    seriesFights: 5,
    runSpeed: 215,
    pointReached: 10, // more than one tick's step, small enough not to cut corners
    prepareTime: 1.5,
    fightTimeout: 90,
    respawnTimeout: 5,
    stuckTime: 1,
    slowShare: 0.3,
    // Grid of walkable floor
    cell: 40, subStep: 20, spawnDrop: 256, stepHeight: 18, sameFloor: 40, maxCells: 16000, buildMs: 6, wallCost: 0.6, reuseCost: 1.5,
    // Defenders' places around a bomb site
    holdNear: 120, holdFar: 700, holdApart: 160, holdTries: 60, sitesShare: [3, 2], sightMin: 250, sightMax: 1400,
    // Bomb sites of stock maps: the script API gives neither the bounds nor the real place of func_bomb_target
    /** @type {Record<string, Vec[]>} */
    sites: { de_dust2: [{ x: 1130, y: 2480, z: 100 }, { x: -1550, y: 2600, z: 10 }] },
    // Shooting done by the script
    lookEvery: 0.06, markEvery: 0.1, reaction: 0.3, turnRate: 420, halfFov: 60, fireAngle: 2.5, fireInterval: 0.1, burst: 4, burstPause: 0.35,
    spread: 1.1, bulletRange: 8192, alertTime: 1.5,
    hitMultiplier: { head: 4, stomach: 1.25, leg: 0.75 },
    /** @type {Record<number, string>} */
    weapon: { [TEAM_T]: "weapon_ak47", [TEAM_CT]: "weapon_m4a1" },
    // Camera and planning screen. cols, rows and size must match make-layout.mjs
    layout: "squad_hud",
    hud: { cols: 96, rows: 54, size: 20, height: 1080, tanHalfFov: 0.75, grab: 1.6, reach: 3 },
    pitch: 89, zooms: [900, 1400, 2200, 3300, 4800], pan: 0.35, bodyLift: 80,
    /** @type {ShootMode} */
    planShooting: "engine",
};

// ---------- math ----------

/** @param {Vec} a @param {Vec} b @returns {Vec} */
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
/** @param {Vec} a @param {Vec} d @param {number} k @returns {Vec} */
const along = (a, d, k) => ({ x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k });
/** @param {Vec} v */
const len2d = (v) => Math.hypot(v.x, v.y);
/** @param {Vec} a @param {Vec} b */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** @param {Vec} v @param {number} dz @returns {Vec} */
const lift = (v, dz) => ({ x: v.x, y: v.y, z: v.z + dz });
/** @param {number} a */
const wrap = (a) => ((a + 180) % 360 + 360) % 360 - 180;
/** @param {Vec} d @returns {Ang} */
const toAngles = (d) => ({ pitch: -Math.atan2(d.z, len2d(d)) * 180 / Math.PI, yaw: Math.atan2(d.y, d.x) * 180 / Math.PI, roll: 0 });
/** @param {Ang} a @returns {Vec} */
const toForward = (a) => {
    const p = a.pitch * Math.PI / 180, y = a.yaw * Math.PI / 180;
    return { x: Math.cos(p) * Math.cos(y), y: Math.cos(p) * Math.sin(y), z: -Math.sin(p) };
};
/** @param {Ang} from @param {Ang} to @param {number} max @returns {Ang} */
const turn = (from, to, max) => {
    const dp = to.pitch - from.pitch, dy = wrap(to.yaw - from.yaw), size = Math.hypot(dp, dy);
    const k = size <= max ? 1 : max / size;
    return { pitch: from.pitch + dp * k, yaw: wrap(from.yaw + dy * k), roll: 0 };
};
/** @param {Ang} a @param {Ang} b */
const angleBetween = (a, b) => Math.hypot(a.pitch - b.pitch, wrap(a.yaw - b.yaw));
/** @param {Vec} p @param {Vec} a @param {Vec} b */
const distToSegment = (p, a, b) => {
    const abx = b.x - a.x, aby = b.y - a.y, l2 = abx * abx + aby * aby;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2));
    return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t);
};

// ---------- log ----------

/** @type {string[]} */
const history = [];
/** @param {string} event @param {object} [data] */
const log = (event, data) => {
    const line = `[SQUAD] ${event} ${data ? JSON.stringify(data) : ""}`;
    Console.Log(line);
    history.push(line);
    if (history.length > 300) history.shift();
};
/** @type {Set<string>} */
const seenErrors = new Set();
/** An engine error is logged once and does not stop the trial. @template T @param {string} name @param {() => T} fn @returns {T|undefined} */
const attempt = (name, fn) => {
    try {
        return fn();
    } catch (e) {
        const text = `${name}: ${e}`;
        if (!seenErrors.has(text)) { seenErrors.add(text); log("error", { text }); }
        return undefined;
    }
};
const save = () => attempt("save", () => Instance.SetSaveData(JSON.stringify({ log: history })));
/** @param {string} name @param {number|string|boolean} value */
const setConvar = (name, value) => {
    attempt(name, () => {
        if (Console.GetConvarString(name) === undefined) { log("convar", { name, exists: false }); return; }
        Console.SetConvar(name, value);
    });
};

// ---------- grid of walkable floor ----------

/** @type {Cell[]} */
let cells = [];
/** @type {Map<string, Cell[]>} */
let columns = new Map();
/** @type {{next:number, traces:number, ticks:number, ms:number}|undefined} */
let build;

/** @param {number} ix @param {number} iy @param {number} z */
const cellAt = (ix, iy, z) => columns.get(`${ix},${iy}`)?.find((c) => Math.abs(c.z - z) < CONFIG.sameFloor);
/** @param {Vec} p @returns {Cell} */
const addCell = (p) => {
    const ix = Math.round(p.x / CONFIG.cell), iy = Math.round(p.y / CONFIG.cell), key = `${ix},${iy}`;
    const c = { ...p, ix, iy, id: cells.length, links: [] };
    cells.push(c);
    const column = columns.get(key);
    if (column) column.push(c); else columns.set(key, [c]);
    return c;
};
/** Walk a body straight from one point towards another in small steps. Gives the end point, or nothing if something is in the way.
 *  @param {CSPlayerPawn} player @param {Vec} from @param {{x:number,y:number}} to @returns {Vec|undefined} */
const tryWalk = (player, from, to) => {
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / CONFIG.subStep)), up = CONFIG.stepHeight;
    let at = from;
    for (let i = 1; i <= n; i++) {
        const next = { x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n };
        const high = Instance.TracePlayer({ player, start: lift(at, 1), end: lift(at, up) });
        const ahead = Instance.TracePlayer({ player, start: high.end, end: { ...next, z: high.end.z } });
        if (build) build.traces += 3;
        if (ahead.didHit || ahead.startedInSolid) return undefined;
        const down = Instance.TracePlayer({ player, start: ahead.end, end: lift(ahead.end, -up * 2) });
        if (!down.didHit || down.startedInSolid) return undefined; // no floor within a step
        at = down.end;
    }
    return at;
};

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Spread the grid over the floor for a few milliseconds. Returns true when all of it is covered. @param {CSPlayerPawn} player */
const growGrid = (player) => {
    if (!build) return true;
    const until = Date.now() + CONFIG.buildMs, size = CONFIG.cell;
    build.ticks++;
    while (build.next < cells.length && cells.length < CONFIG.maxCells) {
        if (Date.now() >= until) return false;
        const c = cells[build.next++];
        for (const [dx, dy] of DIRS) {
            const known = cellAt(c.ix + dx, c.iy + dy, c.z);
            if (known && (known.links.includes(c) || known.id < c.id)) continue; // linked or already tried from there
            const end = tryWalk(player, c, { x: (c.ix + dx) * size, y: (c.iy + dy) * size });
            if (!end) continue;
            const to = cellAt(c.ix + dx, c.iy + dy, end.z) ?? addCell(end);
            if (!to.links.includes(c)) { c.links.push(to); to.links.push(c); }
        }
    }
    // Corners: a diagonal is open when both ways around it are
    for (const c of cells) for (const dx of [1, -1]) {
        const side = c.links.find((o) => o.ix === c.ix + dx && o.iy === c.iy), ahead = c.links.find((o) => o.ix === c.ix && o.iy === c.iy + 1);
        const far = side?.links.find((o) => o.ix === c.ix + dx && o.iy === c.iy + 1);
        if (far && ahead?.links.includes(far)) { c.links.push(far); far.links.push(c); }
    }
    return true;
};

/** The cell nearest to a point. @param {Vec} p @returns {Cell|undefined} */
const nearest = (p) => {
    let best, bestD = Infinity;
    for (const c of cells) {
        const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2 + 4 * (c.z - p.z) ** 2;
        if (d < bestD) { bestD = d; best = c; }
    }
    return best;
};

/** Cheapest way over the grid. Keeps off walls; `used` makes cells of other routes dearer. @param {Cell} from @param {Cell} to @param {Map<Cell,number>} [used] @returns {Cell[]} */
const findPath = (from, to, used) => {
    /** @type {[number, Cell][]} */
    const heap = [[0, from]];
    const cost = new Map([[from, 0]]);
    /** @type {Map<Cell, Cell>} */
    const came = new Map();
    const done = new Set();
    while (heap.length) {
        const top = heap[0][1], last = heap.pop();
        if (heap.length && last) {
            let i = 0;
            for (;;) {
                let k = 2 * i + 1;
                if (k >= heap.length) break;
                if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
                if (heap[k][0] >= last[0]) break;
                heap[i] = heap[k];
                i = k;
            }
            heap[i] = last;
        }
        if (top === to) break;
        if (done.has(top)) continue;
        done.add(top);
        for (const n of top.links) {
            const g = (cost.get(top) ?? 0) + dist(top, n) * (1 + (n.links.length < 8 ? CONFIG.wallCost : 0) + (used?.get(n) ?? 0) * CONFIG.reuseCost);
            if (g >= (cost.get(n) ?? Infinity)) continue;
            cost.set(n, g);
            came.set(n, top);
            /** @type {[number, Cell]} */
            const item = [g + dist(n, to), n];
            let i = heap.push(item) - 1;
            while (i && heap[(i - 1) >> 1][0] > item[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; }
            heap[i] = item;
        }
    }
    if (from !== to && !came.has(to)) return [];
    /** @type {Cell[]} */
    const path = [to];
    for (let c = to; c !== from;) { c = /** @type {Cell} */ (came.get(c)); path.unshift(c); }
    return path;
};
/** Is the straight line between two cells open floor all along? Needs no traces. @param {Cell} a @param {Cell} b */
const straight = (a, b) => {
    const n = Math.ceil(len2d(sub(b, a)) / (CONFIG.cell / 4));
    let at = a;
    for (let i = 1; i <= n; i++) {
        const ix = Math.round((a.x + (b.x - a.x) * i / n) / CONFIG.cell), iy = Math.round((a.y + (b.y - a.y) * i / n) / CONFIG.cell);
        if (ix === at.ix && iy === at.iy) continue;
        const next = at.links.find((c) => c.ix === ix && c.iy === iy);
        if (!next || (next.links.length < 8 && next !== b)) return false;
        at = next;
    }
    return at === b;
};
/** Drop the points a body can cut across. @param {Cell[]} path @returns {Cell[]} */
const smooth = (path) => {
    if (path.length < 3) return path;
    const out = [path[0]];
    for (let i = 0; i < path.length - 1;) {
        let k = i + 1;
        while (k + 1 < path.length && straight(path[i], path[k + 1])) k++;
        out.push(path[k]);
        i = k;
    }
    return out;
};
/** A walkable route through all the given places. @param {Cell[]} stops @param {Map<Cell,number>} [used] */
const routeThrough = (stops, used) => {
    /** @type {Cell[]} */
    const full = [stops[0]];
    for (let i = 1; i < stops.length; i++) full.push(...smooth(findPath(stops[i - 1], stops[i], used)).slice(1));
    return full;
};

// ---------- fighters ----------

const emptyStats = () => ({ shots: 0, hits: 0, heads: 0, kills: 0, asked: 0, walked: 0, deviation: 0, stuck: 0 });

class Fighter {
    next = 1;
    dead = false;
    hunting = false;
    /** @type {Fighter|undefined} */
    enemy = undefined;
    lookAt = 0;
    seenAt = -1;
    shotAt = -1;
    burstLeft = CONFIG.burst;
    slowSince = -1;
    /** The place of whoever hit this fighter last. @type {Vec|undefined} */
    alert = undefined;
    alertUntil = -1;
    /** @type {Vec|undefined} */
    lastPos = undefined;
    stats = emptyStats();
    /** @type {CSPlayerPawn|undefined} */
    pawn = undefined;
    /** Places the plan asks for; `route` is the walkable way through them. @type {Cell[]} */
    stops = [];
    /** @type {Vec[]} */
    route = [];
    /** Where a defender looks. @type {Vec|undefined} */
    watch = undefined;

    /** @param {string} name @param {number} team */
    constructor(name, team) { this.name = name; this.team = team; }

    reset() {
        this.next = 1;
        this.dead = this.hunting = false;
        this.enemy = this.alert = this.lastPos = undefined;
        this.lookAt = 0;
        this.seenAt = this.shotAt = this.slowSince = this.alertUntil = -1;
        this.burstLeft = CONFIG.burst;
        this.stats = emptyStats();
    }
    up() { return !this.dead && !!this.pawn && this.pawn.IsValid() && this.pawn.IsAlive(); }
}

/** @type {Fighter[]} */
const attackers = [];
/** @type {Fighter[]} */
const defenders = [];
for (let i = 1; i <= CONFIG.teamSize; i++) {
    attackers.push(new Fighter(`A${i}`, TEAM_CT));
    defenders.push(new Fighter(`D${i}`, TEAM_T));
}
const fighters = [...attackers, ...defenders];
/** @param {Fighter} f */
const foes = (f) => (f.team === TEAM_CT ? defenders : attackers);
/** @param {unknown} e */
const fighterOf = (e) => (e ? fighters.find((f) => f.pawn === e) : undefined);

const viewers = () => Instance.GetAllPlayerControllers().filter((c) => c.IsConnected() && !c.IsBot());
const bots = () => Instance.GetAllPlayerControllers().filter((c) => c.IsConnected() && c.IsBot());

/** Give every fighter a bot of its side. Returns true when all ten stand. */
const bind = () => {
    for (const team of [TEAM_CT, TEAM_T]) {
        const pawns = bots().filter((c) => c.GetTeamNumber() === team).map((c) => c.GetPlayerPawn());
        fighters.filter((f) => f.team === team).forEach((f, i) => {
            const pawn = f.pawn = pawns[i];
            if (pawn && !pawn.IsAlive()) attempt("Reset", () => pawn.Reset());
        });
    }
    return fighters.every((f) => f.pawn?.IsValid() && f.pawn.IsAlive());
};
const callBots = () => {
    for (const [name, value] of /** @type {[string, number|string][]} */ ([
        ["mp_autoteambalance", 0], ["mp_limitteams", 0], ["mp_randomspawn", 1], ["mp_solid_teammates", 0],
        ["bot_difficulty", 3], ["bot_quota_mode", "normal"], ["bot_ignore_players", 1], ["bot_stop", "1"], ["bot_quota", bots().length],
    ])) setConvar(name, value);
    for (const [team, cmd] of /** @type {[number, string][]} */ ([[TEAM_CT, "bot_add_ct"], [TEAM_T, "bot_add_t"]])) {
        const have = bots().filter((c) => c.GetTeamNumber() === team).length;
        for (let i = have; i < CONFIG.teamSize; i++) attempt(cmd, () => Console.ServerCommand(cmd));
    }
    log("bots", { ct: bots().filter((c) => c.GetTeamNumber() === TEAM_CT).length, t: bots().filter((c) => c.GetTeamNumber() === TEAM_T).length });
};

// ---------- places on the map ----------

/** @type {Cell[]} */
let sites = [];
/** Attackers' starts, bomb sites, five different ways in and the defenders' corners. Needs the finished grid. @param {Vec} home */
const layOut = (home) => {
    const spawn = Entities.FindByClass("info_player_terrorist").map((e) => e.GetAbsOrigin());
    const base = /** @type {Cell} */ (nearest(spawn[0] ?? home));
    // The grid can fall into parts that do not meet: keep to the part of the attackers' start
    const reach = new Set([base]);
    for (const c of reach) for (const n of c.links) reach.add(n);
    const open = [...reach];
    /** @param {Vec} p @returns {Cell} */
    const near = (p) => open.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));
    sites = (CONFIG.sites[Instance.GetMapName()] ?? Entities.FindByClass("func_bomb_target").map((e) => e.GetAbsOrigin())).map(near);
    if (sites.length < 2 || sites[0] === sites[1]) {
        // No bomb sites here: take the far end of the floor and the place farthest from both
        const far = open.reduce((a, b) => (dist(b, base) > dist(a, base) ? b : a));
        const other = open.reduce((a, b) => (Math.min(dist(b, base), dist(b, far)) > Math.min(dist(a, base), dist(a, far)) ? b : a));
        sites = [far, other];
    }
    /** @type {Cell[]} */
    const starts = [];
    for (const p of [...spawn, ...open.slice().sort((a, b) => dist(a, base) - dist(b, base))]) {
        if (starts.length >= CONFIG.teamSize) break;
        const c = near(p);
        if (starts.every((s) => dist(s, c) >= CONFIG.cell)) starts.push(c);
    }
    /** @type {Map<Cell, number>} */
    const used = new Map();
    const siteOf = (/** @type {number} */ i) => sites[i < CONFIG.sitesShare[0] ? 0 : 1];
    attackers.forEach((f, i) => {
        const path = findPath(starts[i], siteOf(i), used);
        for (const c of path) for (const n of [c, ...c.links]) used.set(n, (used.get(n) ?? 0) + 1);
        // Remember the way as a few stops, so that the plan can redraw it
        const bends = smooth(path);
        f.stops = [starts[i], ...bends.slice(1)];
        f.route = f.stops;
    });
    const eye = 64;
    /** @type {Cell[]} */
    const taken = [];
    defenders.forEach((f, i) => {
        const site = siteOf(i), ways = attackers.filter((_, k) => siteOf(k) === site).flatMap((a) => findPath(a.stops[0], site).filter((_, k) => k % 4 === 0));
        const spots = open.filter((c) => c.links.length < 8 && dist(c, site) > CONFIG.holdNear && dist(c, site) < CONFIG.holdFar
            && taken.every((t) => dist(t, c) > CONFIG.holdApart));
        const every = Math.max(1, Math.floor(spots.length / CONFIG.holdTries));
        let best = spots[0] ?? site, bestScore = -1;
        /** @type {Vec} */
        let watch = base;
        for (let k = 0; k < spots.length; k += every) {
            const seen = ways.filter((w) => dist(w, spots[k]) > CONFIG.sightMin && dist(w, spots[k]) < CONFIG.sightMax
                && !Instance.TraceLine({ start: lift(spots[k], eye), end: lift(w, eye), ignorePlayers: true }).didHit);
            const score = seen.length ? Math.max(...seen.map((w) => dist(w, spots[k]))) : 0;
            if (score > bestScore) { bestScore = score; best = spots[k]; watch = seen.find((w) => dist(w, spots[k]) === score) ?? base; }
        }
        taken.push(best);
        f.stops = [best];
        f.route = [best];
        f.watch = watch;
    });
    log("places", {
        reach: open.length, cells: cells.length, sites: sites.map(({ x, y, z }) => ({ x, y, z })),
        routes: attackers.map((f) => Math.round(f.route.slice(1).reduce((s, p, i) => s + dist(p, f.route[i]), 0))),
        points: attackers.map((f) => f.route.length),
    });
};

// ---------- one fighter's tick ----------

/** @param {Fighter} f @param {Fighter} enemy */
const canSee = (f, enemy) => {
    const me = f.pawn, other = enemy.pawn;
    if (!me || !other || !enemy.up()) return false;
    const eye = me.GetEyePosition(), target = other.GetEyePosition();
    if (angleBetween(me.GetEyeAngles(), toAngles(sub(target, eye))) > CONFIG.halfFov) return false;
    return !Instance.TraceLine({ start: eye, end: target, ignorePlayers: true }).didHit;
};
/** @param {Fighter} f @param {number} now @param {number} dt @param {boolean} hold */
const walk = (f, now, dt, hold) => {
    const pawn = f.pawn;
    if (!pawn) return;
    const pos = pawn.GetAbsOrigin(), fall = pawn.GetAbsVelocity().z, st = f.stats;
    const real = f.lastPos ? len2d(sub(pos, f.lastPos)) : 0, first = !f.lastPos;
    f.lastPos = pos;
    st.walked += real;
    while (f.next < f.route.length && len2d(sub(f.route[f.next], pos)) < CONFIG.pointReached) f.next++;
    if (f.next >= f.route.length || hold) {
        f.slowSince = -1;
        // An attacker at the end of the way goes on to the nearest defender, so that a fight has an end
        if (!hold && f.team === TEAM_CT) hunt(f, pos);
        pawn.Move({ velocity: { x: 0, y: 0, z: fall } });
        return;
    }
    st.deviation = Math.max(st.deviation, distToSegment(pos, f.route[f.next - 1], f.route[f.next]));
    const d = sub(f.route[f.next], pos), l = len2d(d);
    st.asked += CONFIG.runSpeed * dt;
    if (first || real >= CONFIG.runSpeed * dt * CONFIG.slowShare) f.slowSince = -1;
    else if (f.slowSince < 0) f.slowSince = now;
    else if (now - f.slowSince > CONFIG.stuckTime) {
        st.stuck++;
        const { x, y, z } = f.route[f.next]; // a cell knows its neighbours, so it cannot go to the log whole
        log("stuck", { fighter: f.name, at: pos, to: { x, y, z } });
        f.slowSince = -1;
        // Step back onto the grid and find the rest of the way again
        const here = nearest(pos), goal = nearest(f.route[f.route.length - 1]);
        if (here && goal) { f.route = [pos, here, ...routeThrough([here, goal]).slice(1)]; f.next = 1; }
    }
    pawn.Move({ velocity: { x: d.x / l * CONFIG.runSpeed, y: d.y / l * CONFIG.runSpeed, z: fall } });
};
/** @param {Fighter} f @param {Vec} pos */
const hunt = (f, pos) => {
    const prey = defenders.filter((d) => d.up() && d.pawn).map((d) => /** @type {CSPlayerPawn} */ (d.pawn).GetAbsOrigin()).sort((a, b) => dist(a, pos) - dist(b, pos))[0];
    const from = nearest(pos), to = prey && nearest(prey);
    if (!from || !to || from === to) return;
    f.hunting = true;
    f.route = [pos, ...routeThrough([from, to])];
    f.next = 1;
};
/** @param {CSHitGroup} group */
const multiplier = (group) => {
    if (group === CSHitGroup.HEAD) return CONFIG.hitMultiplier.head;
    if (group === CSHitGroup.STOMACH) return CONFIG.hitMultiplier.stomach;
    return group === CSHitGroup.LEFTLEG || group === CSHitGroup.RIGHTLEG ? CONFIG.hitMultiplier.leg : 1;
};
/** One bullet made by the script. @param {Fighter} f */
const shoot = (f) => {
    const pawn = f.pawn;
    if (!pawn) return;
    const weapon = pawn.FindWeaponBySlot(CSGearSlot.RIFLE), data = weapon?.GetData();
    const eye = pawn.GetEyePosition(), aim = pawn.GetEyeAngles();
    const r = CONFIG.spread * Math.sqrt(Math.random()), t = Math.random() * 2 * Math.PI;
    const dir = toForward({ pitch: aim.pitch + r * Math.sin(t), yaw: aim.yaw + r * Math.cos(t), roll: 0 });
    const end = along(eye, dir, CONFIG.bulletRange);
    const hits = Instance.TraceBullet({
        start: eye, end, shooter: pawn, damage: data?.GetDamage(), rangeModifier: data?.GetRangeModifier(), penetration: data?.GetPenetration(),
    });
    f.stats.shots++;
    attempt("DebugLine", () => Instance.DebugLine({ start: eye, end: hits[0]?.position ?? end, duration: 0.08, color: { r: 255, g: 230, b: 120 } }));
    const hit = hits.find((h) => fighterOf(h.hitEntity)), victim = fighterOf(hit?.hitEntity);
    if (!hit || !victim?.pawn || victim.team === f.team) return;
    const head = hit.hitGroup === CSHitGroup.HEAD;
    victim.pawn.TakeDamage({
        damage: hit.damage * multiplier(hit.hitGroup), damageTypes: head ? CSDamageTypes.BULLET | CSDamageTypes.HEADSHOT : CSDamageTypes.BULLET,
        attacker: pawn, inflictor: pawn, weapon,
    });
};
/** @param {Fighter} f @param {number} now @param {number} dt @param {ShootMode} mode */
const think = (f, now, dt, mode) => {
    const pawn = f.pawn;
    if (!pawn || !f.up()) return;
    if (now >= f.lookAt || (f.enemy && !f.enemy.up())) {
        f.lookAt = now + CONFIG.lookEvery;
        const pos = pawn.GetAbsOrigin(), kept = f.enemy;
        // Keep the enemy in view, otherwise take the nearest one
        const seen = kept && canSee(f, kept) ? kept : foes(f).filter((e) => e.up() && e.pawn)
            .sort((a, b) => dist(/** @type {CSPlayerPawn} */ (a.pawn).GetAbsOrigin(), pos) - dist(/** @type {CSPlayerPawn} */ (b.pawn).GetAbsOrigin(), pos))
            .find((e) => canSee(f, e));
        if (seen !== kept || !seen) { f.seenAt = seen ? now : -1; f.burstLeft = CONFIG.burst; }
        f.enemy = seen;
    }
    const reacted = !!f.enemy && now - f.seenAt >= CONFIG.reaction;
    walk(f, now, dt, reacted);
    const eyes = pawn.GetEyeAngles();
    if (!reacted || !f.enemy?.pawn) {
        const at = pawn.GetAbsOrigin();
        const goal = f.alert && now < f.alertUntil ? f.alert : f.next < f.route.length ? f.route[f.next] : f.watch;
        if (goal && len2d(sub(goal, at)) > 1) pawn.SetEyeAngles(turn(eyes, { ...toAngles(sub(goal, at)), pitch: 0 }, CONFIG.turnRate * dt));
        return;
    }
    if (mode === "engine") return; // the bot's own AI aims and fires from here
    const want = toAngles(sub(f.enemy.pawn.GetEyePosition(), pawn.GetEyePosition())), aim = turn(eyes, want, CONFIG.turnRate * dt);
    pawn.SetEyeAngles(aim);
    if (angleBetween(aim, want) > CONFIG.fireAngle || now < f.shotAt) return;
    shoot(f);
    f.burstLeft--;
    f.shotAt = now + (f.burstLeft > 0 ? CONFIG.fireInterval : CONFIG.burstPause);
    if (f.burstLeft <= 0) f.burstLeft = CONFIG.burst;
};

// ---------- camera ----------

/** @type {{at:Vec, zoom:number}|undefined} */
let camera;
const cameraPos = () => (camera ? { ...camera.at, z: camera.at.z + CONFIG.zooms[camera.zoom] } : ZERO);
/** Look at all routes from as low as they fit. */
const frameAll = () => {
    const all = attackers.flatMap((f) => f.route).concat(defenders.map((f) => f.route[0]));
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const half = Math.max((x1 - x0) / 2, (y1 - y0) / 2 * 9 / 16) * 1.1 / CONFIG.hud.tanHalfFov;
    const fits = CONFIG.zooms.findIndex((h) => h >= half);
    camera = { at: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(...all.map((p) => p.z)) }, zoom: fits < 0 ? CONFIG.zooms.length - 1 : fits };
};
const cameraUp = () => {
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (!pawn?.IsAlive()) { if (pawn) attempt("Reset", () => pawn.Reset()); continue; }
        attempt("camera", () => {
            const custom = pawn.GetCustomCamera();
            custom.SetMode(CustomCameraMode.CONTROLLED);
            custom.Teleport({ position: cameraPos(), angles: { pitch: CONFIG.pitch, yaw: 0, roll: 0 } });
        });
    }
    holdBody(true);
};
/** The player's own body must not stand among the fighters. @param {boolean} [always] */
const holdBody = (always) => {
    const pawn = viewers()[0]?.GetPlayerPawn();
    if (!camera || !pawn?.IsAlive()) return;
    const place = lift(cameraPos(), CONFIG.bodyLift);
    if (!always && Math.abs(pawn.GetAbsOrigin().z - place.z) < 16) return;
    attempt("hold", () => {
        pawn.SetMoveType(CSMoveType.NONE);
        pawn.Teleport({ position: place, velocity: ZERO });
    });
};
const cameraDown = () => {
    camera = undefined;
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (!pawn?.IsAlive()) continue;
        attempt("camera off", () => {
            pawn.GetCustomCamera().SetMode(CustomCameraMode.DISABLED);
            pawn.SetMoveType(CSMoveType.WALK);
            if (attackers[0].stops[0]) pawn.Teleport({ position: attackers[0].stops[0] });
        });
    }
};

// ---------- fights ----------

/** @type {{mode:ShootMode, state:"spawn"|"prepare"|"fight", since:number, ms:number, msMax:number, ticks:number}|undefined} */
let fight;
/** @type {ShootMode[]} */
let queue = [];
/** @type {any[]} */
let results = [];
let lastTick = 0;

/** @param {ShootMode[]} modes */
const start = (modes) => {
    if (!sites.length) { log("not ready"); return; }
    queue = [...modes];
    results = [];
    callBots();
    nextFight();
};
const nextFight = () => {
    const mode = queue.shift();
    setConvar("bot_stop", "1");
    fight = mode && { mode, state: "spawn", since: Instance.GetGameTime(), ms: 0, msMax: 0, ticks: 0 };
    if (fight) return;
    report();
    fightView(false);
    if (plan) showPlan(); else cameraDown();
};
const stop = () => {
    if (fight) fightView(false);
    queue = [];
    fight = undefined;
    setConvar("bot_stop", "1");
};
const prepare = () => {
    kickSpares();
    for (const f of fighters) {
        const pawn = f.pawn;
        if (!pawn) continue;
        f.reset();
        f.route = f.team === TEAM_CT ? routeThrough(f.stops) : f.stops;
        const look = { ...toAngles(sub(f.route[1] ?? f.watch ?? ZERO, f.route[0])), pitch: 0 };
        attempt("prepare", () => {
            pawn.Reset(); // full health and ammo
            pawn.SetMoveType(CSMoveType.WALK);
            pawn.Teleport({ position: lift(f.route[0], 2), angles: look, velocity: ZERO });
            pawn.SetEyeAngles(look);
            pawn.SetArmor(100);
            pawn.SetHasHelmet(true);
            const old = pawn.FindWeaponBySlot(CSGearSlot.RIFLE);
            if (old) pawn.DestroyWeapon(old);
            pawn.GiveNamedItem(CONFIG.weapon[f.team], true);
        });
    }
    if (!plan || !camera) frameAll();
    cameraUp();
    fightView(true);
};
/** @param {number} now @param {string} why */
const finish = (now, why) => {
    if (!fight) return;
    const sum = (/** @type {"shots"|"hits"|"heads"|"asked"|"walked"|"stuck"} */ key) => fighters.reduce((s, f) => s + f.stats[key], 0);
    const result = {
        mode: fight.mode, why, seconds: +(now - fight.since).toFixed(1), left: [attackers, defenders].map((t) => t.filter((f) => f.up()).length),
        shots: sum("shots"), hits: sum("hits"), heads: sum("heads"), stuck: sum("stuck"),
        walkedShare: +(sum("walked") / Math.max(1, sum("asked"))).toFixed(2), deviation: Math.round(Math.max(...attackers.map((f) => f.stats.deviation))),
        hunting: attackers.filter((f) => f.hunting).length, tickMs: +(fight.ms / Math.max(1, fight.ticks)).toFixed(2), tickMsMax: fight.msMax, bots: bots().length,
    };
    results.push(result);
    log("fight", result);
    save();
    nextFight();
};
const report = () => {
    for (const mode of ["engine", "script"]) {
        const list = results.filter((r) => r.mode === mode);
        if (!list.length) continue;
        const total = (/** @type {string} */ key) => +list.reduce((s, r) => s + r[key], 0).toFixed(2);
        log("total", {
            mode, fights: list.length, timeouts: list.filter((r) => r.why === "timeout").length,
            attack: list.filter((r) => r.left[0] && !r.left[1]).length, defence: list.filter((r) => r.left[1] && !r.left[0]).length,
            seconds: total("seconds"), shots: total("shots"), hits: total("hits"), heads: total("heads"), stuck: total("stuck"),
            deviation: Math.max(...list.map((r) => r.deviation)), walkedShare: +(total("walkedShare") / list.length).toFixed(2),
            tickMs: +(total("tickMs") / list.length).toFixed(2), tickMsMax: Math.max(...list.map((r) => r.tickMsMax)),
        });
    }
    log("done");
    save();
};
/** The game sometimes adds a bot of its own. */
const kickSpares = () => {
    for (const c of bots()) if (!fighterOf(c.GetPlayerPawn())) attempt("kick", () => Console.ServerCommand(`bot_kick ${c.GetPlayerName()}`));
};

/** @param {number} now @param {number} dt */
const fightTick = (now, dt) => {
    if (!fight) return;
    if (fight.state === "spawn") {
        if (bind()) { prepare(); fight.state = "prepare"; fight.since = now; }
        else if (now - fight.since > CONFIG.respawnTimeout) { callBots(); fight.since = now; }
        return;
    }
    if (fight.state === "prepare") {
        for (const f of fighters) f.pawn?.Move({ velocity: { x: 0, y: 0, z: f.pawn.GetAbsVelocity().z } });
        if (now - fight.since < CONFIG.prepareTime) return;
        fight.state = "fight";
        fight.since = now;
        if (fight.mode === "engine") setConvar("bot_stop", "0");
        return;
    }
    const began = Date.now(), mode = fight.mode;
    for (const f of fighters) {
        if (!f.dead && !f.pawn?.IsAlive()) f.dead = true;
        // Warmup brings the dead back: keep them out of this fight
        const pawn = f.pawn;
        if (f.dead && pawn?.IsAlive()) {
            const aside = lift(cameraPos(), CONFIG.bodyLift * 2);
            if (dist(pawn.GetAbsOrigin(), aside) > 64) attempt("aside", () => { pawn.SetMoveType(CSMoveType.NONE); pawn.Teleport({ position: aside, velocity: ZERO }); });
        }
        think(f, now, dt, mode);
    }
    markFighters(now);
    const ms = Date.now() - began;
    fight.ms += ms;
    fight.ticks++;
    fight.msMax = Math.max(fight.msMax, ms);
    if (!attackers.some((f) => f.up()) || !defenders.some((f) => f.up())) finish(now, "kill");
    else if (now - fight.since > CONFIG.fightTimeout) finish(now, "timeout");
};

// ---------- planning screen ----------

/** @type {{pick:number, held:number, placed:boolean, since:number, marks:Map<string,string>}|undefined} */
let plan;
/** @type {CustomHudLayout|undefined} */
let hud;
const layout = () => {
    if (hud?.IsValid()) return hud;
    const found = Entities.FindByName(CONFIG.layout)[0];
    hud = found instanceof CustomHudLayout ? found : undefined;
    return hud;
};
/** HUD pixels from the middle of the screen, v grows downwards. @param {Vec} p */
const mapToScreen = (p) => {
    const up = toForward({ pitch: CONFIG.pitch - 90, yaw: 0, roll: 0 }), ahead = toForward({ pitch: CONFIG.pitch, yaw: 0, roll: 0 });
    const d = sub(p, cameraPos()), dot = (/** @type {Vec} */ a) => a.x * d.x + a.y * d.y + a.z * d.z;
    const far = Math.max(1, dot(ahead)) * CONFIG.hud.tanHalfFov / (CONFIG.hud.height / 2);
    return { u: -d.y / far, v: -dot(up) / far };
};
/** @param {{u:number,v:number}} px */
const buttonAt = (px) => {
    const { cols, rows, size } = CONFIG.hud, c = Math.floor(px.u / size + cols / 2), r = Math.floor(px.v / size + rows / 2);
    return c >= 0 && c < cols && r >= 0 && r < rows ? `c_${c}_${r}` : undefined;
};
/** The walkable place under a click. Roofs do not matter: only the grid is looked at. @param {{u:number,v:number}} px */
const placeAt = (px) => {
    let best, bestD = CONFIG.hud.size * CONFIG.hud.reach;
    for (const c of cells) {
        const at = mapToScreen(c), d = Math.hypot(at.u - px.u, at.v - px.v);
        if (d < bestD) { bestD = d; best = c; }
    }
    return best;
};
/** Change only the cells that look different from the last time. @param {CustomHudLayout} h @param {Map<string,string>} was @param {Map<string,string>} want */
const repaint = (h, was, want) => {
    for (const [id, name] of was) if (want.get(id) !== name) h.SetHasClass(id, name, false);
    for (const [id, name] of want) if (was.get(id) !== name) h.SetHasClass(id, name, true);
    return want;
};
/** @type {Map<string,string>} */
let dots = new Map();
let dotsAt = 0;
/** Roofs hide the fighters from the camera above: mark each of them on the HUD while the fight goes on. @param {number} now */
const markFighters = (now) => {
    const h = layout();
    if (!h || now < dotsAt) return;
    dotsAt = now + CONFIG.markEvery;
    /** @type {Map<string,string>} */
    const want = new Map();
    for (const f of fighters) {
        const id = f.up() && f.lastPos ? buttonAt(mapToScreen(f.lastPos)) : undefined;
        if (id) want.set(id, f.team === TEAM_CT ? "ManA" : "ManB");
    }
    attempt("marks", () => { dots = repaint(h, dots, want); });
};
/** Show or hide the marks and take the planning buttons away for the time of the fight. @param {boolean} on */
const fightView = (on) => attempt("fight view", () => {
    const h = layout();
    if (!h) return;
    dots = repaint(h, dots, new Map());
    if (plan) plan.marks = repaint(h, plan.marks, new Map());
    h.SetHasClass("dialog", "Fight", on);
    h.SetHasClass("dialog", "Dismissed", !on);
});
const paint = () => {
    const h = layout();
    if (!plan || !h) return;
    /** @type {Map<string,string>} */
    const want = new Map();
    const order = attackers.map((_, i) => i).sort((a, b) => +(a === plan?.pick) - +(b === plan?.pick)); // the picked one on top
    for (const i of order) {
        const f = attackers[i], name = i === plan.pick ? "Picked" : "Other";
        f.route.forEach((p, k) => {
            const to = mapToScreen(p), from = k ? mapToScreen(f.route[k - 1]) : to, n = Math.max(1, Math.ceil(Math.hypot(to.u - from.u, to.v - from.v) / CONFIG.hud.size));
            for (let s = 0; s <= n; s++) {
                const id = buttonAt({ u: from.u + (to.u - from.u) * s / n, v: from.v + (to.v - from.v) * s / n });
                if (id) want.set(id, `Line${name}`);
            }
        });
        f.stops.forEach((p, k) => {
            const id = buttonAt(mapToScreen(p));
            if (id) want.set(id, plan?.held && plan.held === k && i === plan.pick ? "PointHeld" : `Point${name}`);
        });
    }
    plan.marks = repaint(h, plan.marks, want);
};
/** @param {string} [text] */
const refresh = (text = "Выберите бойца и кликайте, куда ему идти: стены он обойдёт сам. Клик по точке берёт её для переноса") => {
    const h = layout();
    if (!plan || !h) return;
    attempt("refresh", () => {
        attackers.forEach((_, i) => h.SetHasClass(`fighter_${i + 1}`, "On", i === plan?.pick));
        for (const c of viewers()) h.SetInputCaptureEnabled(c.GetPlayerSlot(), true);
        h.SetDialogVariableString("hint", "hint", text);
        paint();
    });
};
const openPlan = () => {
    if (!sites.length || !layout()) { log("plan", { ready: !!sites.length, layout: !!layout() }); return; }
    stop();
    log("plan", { layout: true });
    plan = { pick: 0, held: 0, placed: false, since: Instance.GetGameTime(), marks: new Map() };
    callBots();
    for (const f of attackers) f.route = routeThrough(f.stops);
    frameAll();
    showPlan();
};
const showPlan = () => {
    if (!plan) return;
    plan.placed = false;
    plan.since = Instance.GetGameTime();
    for (const f of attackers) f.route = routeThrough(f.stops);
    attempt("show", () => layout()?.SetHasClass("dialog", "Dismissed", false));
    refresh();
};
const hidePlan = () => attempt("hide", () => {
    layout()?.SetHasClass("dialog", "Dismissed", true);
    for (const c of viewers()) layout()?.SetInputCaptureEnabled(c.GetPlayerSlot(), false);
});
/** @param {string} id */
const press = (id) => {
    if (!plan || fight || !camera) return;
    const f = attackers[plan.pick], cell = /^c_(\d+)_(\d+)$/.exec(id), pick = /^fighter_(\d)$/.exec(id);
    const view = CONFIG.zooms[camera.zoom] * CONFIG.hud.tanHalfFov * CONFIG.pan;
    /** @type {Record<string, [number, number]>} */
    const pans = { up: [1, 0], down: [-1, 0], left: [0, 1], right: [0, -1] };
    if (cell) {
        const { cols, rows, size, grab } = CONFIG.hud;
        const px = { u: (+cell[1] + 0.5 - cols / 2) * size, v: (+cell[2] + 0.5 - rows / 2) * size };
        const near = plan.held ? -1 : f.stops.findIndex((p, i) => { const at = mapToScreen(p); return i > 0 && Math.hypot(at.u - px.u, at.v - px.v) <= size * grab; });
        if (near > 0) { plan.held = near; refresh("Точка взята. Кликните, куда её перенести"); return; }
        const place = placeAt(px), i = plan.held || f.stops.length;
        if (!place || !findPath(f.stops[i - 1], place).length) { refresh("Сюда не дойти: кликните по полу"); return; }
        f.stops[i] = place;
    } else if (pick) plan.pick = +pick[1] - 1;
    else if (id === "undo") { if (f.stops.length > 1) f.stops.pop(); }
    else if (id === "clear") f.stops.length = 1;
    else if (id === "zoom_in" || id === "zoom_out") {
        camera.zoom = Math.max(0, Math.min(CONFIG.zooms.length - 1, camera.zoom + (id === "zoom_in" ? -1 : 1)));
        cameraUp();
    } else if (pans[id]) {
        camera.at = { ...camera.at, x: camera.at.x + pans[id][0] * view, y: camera.at.y + pans[id][1] * view };
        cameraUp();
    } else if (id === "start") {
        log("press", { id });
        hidePlan();
        start([CONFIG.planShooting]);
        return;
    }
    plan.held = 0;
    f.route = routeThrough(f.stops);
    log("press", { id, fighter: f.name, stops: f.stops.length, points: f.route.length });
    refresh();
};
/** Stand the ten fighters in their places while the plan is open. @param {number} now */
const planTick = (now) => {
    if (!plan || plan.placed) return;
    if (bind()) {
        plan.placed = true;
        kickSpares();
        for (const f of fighters) attempt("place", () => { f.pawn?.SetMoveType(CSMoveType.WALK); f.pawn?.Teleport({ position: lift(f.stops[0], 2), velocity: ZERO }); });
        cameraUp();
        refresh();
    } else if (now - plan.since > CONFIG.respawnTimeout) { callBots(); plan.since = now; }
};

// ---------- commands and the clock ----------

/** @param {string} line */
const command = (line) => {
    const [name, arg] = line.trim().replace(/^!/, "").toLowerCase().split(/\s+/);
    if (name === "go") start([arg === "script" ? "script" : "engine"]);
    else if (name === "series") start([...Array(CONFIG.seriesFights).fill("engine"), ...Array(CONFIG.seriesFights).fill("script")]);
    else if (name === "plan") openPlan();
    else if (name === "press" && arg) press(arg);
    else if (name === "stop") { stop(); if (plan) hidePlan(); plan = undefined; cameraDown(); log("stopped"); }
};

let gridAgain = 0;
const tick = () => {
    const now = Instance.GetGameTime(), dt = Math.min(0.1, now - lastTick);
    lastTick = now;
    if (!sites.length) {
        const pawn = viewers().map((c) => c.GetPlayerPawn()).find((p) => p?.IsAlive());
        if (!pawn) return;
        if (!build) {
            build = { next: 0, traces: 0, ticks: 0, ms: 0 };
            const size = CONFIG.cell, places = [...Entities.FindByClass("info_player_terrorist").map((e) => e.GetAbsOrigin()), pawn.GetAbsOrigin()];
            /** @type {Vec|undefined} */
            let first;
            for (const p of places) {
                // Spawn points hang above the floor
                const floor = Instance.TracePlayer({ player: pawn, start: lift(p, 1), end: lift(p, -CONFIG.spawnDrop) });
                first = floor.didHit && !floor.startedInSolid
                    ? tryWalk(pawn, floor.end, { x: Math.round(p.x / size) * size, y: Math.round(p.y / size) * size }) : undefined;
                if (first) break;
            }
            if (!first) { build = undefined; if (now > gridAgain) { gridAgain = now + CONFIG.respawnTimeout; log("grid", { failed: true, places }); } return; }
            addCell(first);
        }
        const began = Date.now(), done = growGrid(pawn);
        build.ms += Date.now() - began;
        if (!done) return;
        log("grid", { cells: cells.length, traces: build.traces, ticks: build.ticks, ms: build.ms });
        build = undefined;
        const t = Date.now();
        layOut(pawn.GetAbsOrigin());
        log("ready", { layOutMs: Date.now() - t });
        save();
        return;
    }
    if (camera) holdBody();
    if (fight) fightTick(now, dt); else if (plan) planTick(now);
};

Instance.OnGunFire(({ weapon }) => {
    const f = fight?.state === "fight" ? fighterOf(weapon.GetOwner()) : undefined;
    if (f) f.stats.shots++;
});
Instance.OnPlayerDamage(({ player, attacker, hitGroup, damageTypes }) => {
    const f = fighterOf(attacker), victim = fighterOf(player);
    if (!f || !victim || fight?.state !== "fight") return;
    f.stats.hits++;
    if (hitGroup === CSHitGroup.HEAD || damageTypes & CSDamageTypes.HEADSHOT) f.stats.heads++;
    // Shot from the side or from behind: turn to the shooter
    victim.alert = f.pawn?.GetAbsOrigin();
    victim.alertUntil = Instance.GetGameTime() + CONFIG.alertTime;
});
Instance.OnPlayerKill(({ player, attacker }) => {
    const victim = fighterOf(player), f = fighterOf(attacker);
    if (fight?.state !== "fight" || !victim) return;
    victim.dead = true;
    if (f) f.stats.kills++;
});
// The watching player and the dead that warmup brought back take no part in the fight
Instance.OnModifyPlayerDamage(({ player }) => {
    if (fight && (!player.GetPlayerController()?.IsBot() || fighterOf(player)?.dead)) return { abort: true };
});
Instance.OnPlayerActivate(({ player }) => { if (!player.IsBot()) attempt("JoinTeam", () => player.JoinTeam(TEAM_CT)); });
Instance.OnCustomHudClicked(({ buttonId }) => { attempt("hud click", () => press(buttonId)); });
Instance.OnPlayerChat(({ text }) => { if (text.trim().startsWith("!")) attempt("chat", () => command(text)); });
attempt("console command", () => Console.RegisterCheatCommand("squad", (args) => { attempt("console", () => command(args)); }));
Instance.SetThink(() => {
    Instance.SetNextThink(Instance.GetGameTime()); // first, so that an error in this tick cannot stop the trial
    attempt("tick", tick);
});
Instance.SetNextThink(Instance.GetGameTime());
// Endless warmup: no round timer
setConvar("sv_cheats", true);
setConvar("mp_warmup_offline_enabled", true);
setConvar("mp_warmup_pausetimer", 1);
setConvar("bot_stop", "1");
log("loaded", { map: attempt("map", () => Instance.GetMapName()) });
