// PROTOTYPE - NOT FOR PRODUCTION
// Question: does one whole round of the autobattler (buy, plan, fight with grenades and a bomb, result) work inside CS2?
// Date: 2026-12-24
//
// Runs on the map that map/make_map.py builds; the script and its HUD layer stand on it already (round_script, round_hud).
// Also runs on Valve's de_dust2, kept to the A site as in a 2v2 map: see CONFIG.maps. There both are brought in by ent_create.
// Counter-terrorists attack, terrorists hold the bomb site (this project's rule). The player commands the attack.
// Chat commands with "!" or console "round <command>":
//   buy   back to the buy screen      go   start the fight as planned      press <button>   click a button by name
//   series [n]   n rounds in a row with automatic plans, then a table        stop   end it all and give the camera back
//   pause   stop the fight to give new orders, or go on
//   floor   save the walkable grid, to choose places on a new map
// The bomb is the script's own: CS2's real C4 needs a player to press buttons, which a script cannot do for a bot.
// Everything measured goes to the console in lines that start with [ROUND] and to the addon's save file.
import {
    Instance, Console, Entities, GameRules, CSPlayerPawn, CSDamageTypes, CSGearSlot, CSGrenadeType,
    CSInputs, CSMoveType, CustomCameraMode, CustomHudLayout,
} from "cs_script/point_script";

/** @typedef {{x:number,y:number,z:number}} Vec */
/** @typedef {{pitch:number,yaw:number,roll:number}} Ang */
/** @typedef {{x:number,y:number,z:number,ix:number,iy:number,id:number,links:Cell[]}} Cell One walkable spot of the grid */
/** @typedef {"flash"|"smoke"|"he"|"fire"} NadeKind */
/** @typedef {{kind:NadeKind, target?:Vec, from?:Vec, time?:number, moved:boolean, done:boolean}} Nade
 *  A bought grenade. With `from` it is planned: thrown at that place of the route, or at that time from wherever the target can be hit; without it the fighter throws when he meets an enemy */
/** @typedef {{x:number[], y:number[], closed:number[][], camera:Vec, site:Vec, starts:Vec[], holds:Vec[], zones:Zone[]}} Place */
/** @typedef {{name:string, via:Vec[], area:number[]}} Zone A way to the site the player sends fighters by: the points it goes through and its box on the map [x0, x1, y0, y1] */
/** @typedef {{gun:string, armor:boolean, nades:Set<NadeKind>, byHand:boolean}} Kit */

const TEAM_T = 2;
const TEAM_CT = 3;
const ZERO = { x: 0, y: 0, z: 0 };

/** Every tunable number of the round. Distances in game units, times in seconds, angles in degrees. */
const CONFIG = {
    teamSize: 5,
    runSpeed: 215,
    pointReached: 10, // more than one tick's step, small enough not to cut corners
    crowded: 60, // the last point counts as reached this near when somebody stands on it
    prepareTime: 1.5, respawnTimeout: 5, stuckTime: 1, slowShare: 0.3,
    // Grid of walkable floor
    cell: 40, subStep: 20, spawnDrop: 256, squeeze: [10, -10, 19, -19], stepHeight: 18, sameFloor: 40, maxCells: 16000, buildMs: 6, wallCost: 0.6, reuseCost: 1.5,
    // The round, by the rules of the browser game
    money: 25000, // enough for a full buy with every grenade: the trial is about seeing them all
    bomb: { plantAt: 20, plantTime: 2, blastAfter: 40, defuseTime: 4, noPlantLoses: 60, reach: 60, hurry: 8, radius: 900, damage: 500, model: "weapons/models/c4/weapon_c4.vmdl" },
    /** @type {Record<string, {name:string, price:number, item:string, slot:"RIFLE"|"PISTOL", team?:number}>} */
    guns: {
        rifle: { name: "M4A4", price: 3000, item: "weapon_m4a1", slot: "RIFLE", team: TEAM_CT },
        rifle_t: { name: "AK-47", price: 2700, item: "weapon_ak47", slot: "RIFLE", team: TEAM_T },
        smg: { name: "MP9", price: 1200, item: "weapon_mp9", slot: "RIFLE", team: TEAM_CT },
        smg_t: { name: "MAC-10", price: 1200, item: "weapon_mac10", slot: "RIFLE", team: TEAM_T },
        deagle: { name: "Deagle", price: 600, item: "weapon_deagle", slot: "PISTOL" },
    },
    armor: 1000,
    // fly: time in the air the throw is made for. radius, lasts: the script's own idea of the cloud, the flash and the fire
    /** @type {Record<NadeKind, {name:string, price:number, priceT?:number, fly:number, pop:number, radius:number, lasts:number}>} */
    nades: {
        flash: { name: "Флеш", price: 200, fly: 1.45, pop: 1.5, radius: 900, lasts: 2 },
        smoke: { name: "Дым", price: 300, fly: 1.9, pop: 2.6, radius: 130, lasts: 18 },
        he: { name: "Осколочная", price: 300, fly: 1.45, pop: 1.5, radius: 350, lasts: 0 },
        fire: { name: "Огонь", price: 500, priceT: 400, fly: 1.6, pop: 1.6, radius: 130, lasts: 7 },
    },
    gravity: 320, // a grenade falls slower than a man
    throw: { min: 250, max: 850, step: 60, start: 24, near: 18, every: 0.5, lateEvery: 0.15, giveUp: 4, ownRisk: 200, sidePause: 2.5, mates: 260, heFuse: 1.65 },
    ecoHe: 10000, ecoDeagle: 12000,
    // Places
    lanes: ["left", "middle", "right"], laneNames: ["Слева", "Центр", "Справа"], laneBox: 220, firstZones: [0, 0, 1, 2, 2],
    goals: [[0, 0], [0, 160], [-120, 0], [0, -160], [140, 0]],
    siteHolds: 3, siteNear: 520, sightMin: 200, sightMax: 1600, checkFar: 600,
    // Fighters
    lookEvery: 0.06, markEvery: 0.1, checkEvery: 0.25, turnRate: 420, halfFov: 60, alertTime: 1.5, smokeNear: 200, seenFor: 1.5, infoFor: 4,
    hear: 500, // an enemy this near and in the open is noticed from any side
    called: 1, // an enemy a mate saw this many seconds ago is noticed from any side too
    // Those who stand and wait win nearly every duel at equal skill, so the attack is quicker and steadier
    reaction: /** @type {Record<number, number>} */ ({ [TEAM_CT]: 0.2, [TEAM_T]: 0.5 }),
    aim: { rate: 540, error: /** @type {Record<number, number>} */ ({ [TEAM_CT]: 0.8, [TEAM_T]: 3 }), every: 0.3, low: 14 }, // the script turns the fighter to the enemy: degrees a second, spread in degrees, how often it changes, how far under the eyes
    // In contact a fighter stands and shoots. stand: seconds without a hit before an attacker goes closer, up to close. lost: how long he waits for an enemy who left his sight. chase: how far he goes after him
    contact: { stand: 3, close: 200, lost: 1.2, lostHold: 3, chase: 700, work: 700 },
    // Camera and screens. cols, rows and size must match make-layout.mjs
    layout: "round_hud",
    hud: { cols: 96, rows: 54, size: 20, height: 1080, tanHalfFov: 0.75, reach: 3, dots: 480 },
    pitch: 89, camera: { x: -20, y: 0, z: 2050 }, bodyLift: 80,
    // In the fight the camera comes down to whoever is in contact. low: least height over them, margin: floor left around them, ease: seconds
    follow: { low: 900, margin: 260, ease: 0.7, contact: 2.5 },
    // The player's own camera: least height, share of the view a press moves, zoom of a press, seconds between steps while a key is held, height a click on the map goes to
    // narrow: width to height of the narrowest common screen, since a script cannot ask for the real one; spare: how far past the sides the view may slide there, in heights
    view: { narrow: 4 / 3, spare: 0.3, low: 650, step: 0.25, zoom: 1.35, keyEvery: 0.1, keyStep: 0.05, click: 1200 },
    // The pause: seconds for one round by the browser game's rule, in any pieces. The world creeps meanwhile, since clicks arrive with its ticks
    pause: { seconds: 10, timescale: 0.05 },
    seriesMax: 20,
    // Maps without our markers. The grid stays inside x and y and out of the closed boxes [x0, x1, y0, y1]
    /** @type {Record<string, Place>} */
    maps: {
        de_dust2: {
            // Long, the middle and catwalk lead to the A site; B, the tunnels and the terrorists' spawn lie outside x and y
            // The closed box is the kerb along the site: a trace climbs it, a fighter does not
            x: [-700, 1900], y: [-400, 3300], closed: [[1220, 1300, 2340, 2790]],
            camera: { x: 500, y: 1450, z: 1950 },
            site: { x: 1091, y: 2498, z: 96 },
            starts: [160, 80, 0, -80, -160].map((y) => ({ x: 300, y, z: 40 })),
            holds: [
                { x: 1140, y: 2380, z: 96 }, { x: 1080, y: 3040, z: 130 }, { x: 1580, y: 2700, z: 104 }, { x: 800, y: 2740, z: 99 },
                { x: 960, y: 2700, z: 100 }, { x: 1520, y: 3040, z: 110 }, { x: 1320, y: 2920, z: 110 }, { x: 760, y: 2300, z: 20 },
                { x: 1440, y: 260, z: -120 }, { x: 1300, y: 2000, z: 0 }, { x: 280, y: 1760, z: 100 }, { x: 620, y: 2080, z: -60 }, { x: 200, y: 2440, z: -120 },
            ],
            zones: [
                { name: "Лонг", via: [{ x: 1400, y: 1000, z: 0 }], area: [1180, 1760, 640, 1960] },
                { name: "Мид", via: [{ x: -400, y: 1400, z: 0 }, { x: -200, y: 2400, z: -120 }], area: [-640, -200, 900, 2100] },
                { name: "Шорт", via: [{ x: 240, y: 1420, z: 0 }, { x: 360, y: 1880, z: 100 }], area: [140, 560, 1240, 2080] },
            ],
        },
    },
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
    const line = `[ROUND] ${event} ${data ? JSON.stringify(data) : ""}`;
    Console.Log(line);
    history.push(line);
    if (history.length > 300) history.shift();
};
/** @type {Set<string>} */
const seenErrors = new Set();
/** An engine error is logged once and does not stop the round. @template T @param {string} name @param {() => T} fn @returns {T|undefined} */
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
        if (Console.GetConvarString(name) === undefined) { if (!seenErrors.has(name)) { seenErrors.add(name); log("convar", { name, exists: false }); } return; }
        Console.SetConvar(name, value);
    });
};

// ---------- grid of walkable floor ----------

/** Places written down for this map, if it has none of our markers. */
const here = CONFIG.maps[attempt("map", () => Instance.GetMapName()) ?? ""];
const camera = () => here?.camera ?? CONFIG.camera;
/** @param {number} x @param {number} y */
const allowed = (x, y) => !here || (x >= here.x[0] && x <= here.x[1] && y >= here.y[0] && y <= here.y[1]
    && !here.closed.some(([x0, x1, y0, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1));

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
            if (!allowed((c.ix + dx) * size, (c.iy + dy) * size)) continue;
            const known = cellAt(c.ix + dx, c.iy + dy, c.z);
            if (known && (known.links.includes(c) || known.id < c.id)) continue; // linked or already tried from there
            const x = (c.ix + dx) * size, y = (c.iy + dy) * size;
            let end = tryWalk(player, c, { x, y });
            // A doorway can lie between two lines of the grid: try a little to the side
            if (!end && here && !known) for (const off of CONFIG.squeeze) if ((end = tryWalk(player, c, { x: x + dy * off, y: y + dx * off }))) break;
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

const emptyKit = () => /** @type {Kit} */ ({ gun: "", armor: false, nades: new Set(), byHand: false });

class Fighter {
    next = 1;
    dead = false;
    /** @type {""|"plant"|"defuse"} */
    task = "";
    /** @type {Fighter|undefined} */
    enemy = undefined;
    lookAt = 0;
    seenAt = -1;
    blindUntil = -1;
    slowSince = -1;
    throwAt = 0;
    lateAt = 0;
    /** Told in a pause to stand where he is. */
    stay = false;
    /** The grenades as planned, kept while orders change them. @type {Nade[]|undefined} */
    planned = undefined;
    /** Places of the way ordered in this pause, from where he stands. @type {Cell[]} */
    orders = [];
    /** The place of whoever hit this fighter last. @type {Vec|undefined} */
    alert = undefined;
    alertUntil = -1;
    /** @type {Vec|undefined} */
    lastPos = undefined;
    /** When he last hit somebody or was hit. */
    hitAt = 0;
    aimAt = 0;
    spread = { pitch: 0, yaw: 0 };
    /** Where an enemy left his sight, and since when. @type {Vec|undefined} */
    lost = undefined;
    lostAt = -1;
    /** Where he goes on to after going for an enemy. @type {Vec|undefined} */
    after = undefined;
    stats = { kills: 0, shots: 0, hits: 0, thrown: 0, stuck: 0, late: 0 };
    /** @type {CSPlayerPawn|undefined} */
    pawn = undefined;
    kit = emptyKit();
    /** @type {Nade[]} */
    nades = [];
    /** Places the plan asks for; `route` is the walkable way through them. @type {Cell[]} */
    stops = [];
    /** @type {Vec[]} */
    route = [];
    /** Where a defender looks. @type {Vec|undefined} */
    watch = undefined;
    hidden = false;
    /** The way he is sent by. */
    zone = 0;

    /** @param {number} n @param {number} team */
    constructor(n, team) { this.n = n; this.team = team; this.name = `${team === TEAM_CT ? "A" : "D"}${n}`; }

    reset() {
        this.next = 1;
        this.dead = false;
        this.task = "";
        this.enemy = this.alert = this.lastPos = undefined;
        this.stay = false;
        this.orders = [];
        this.lookAt = this.throwAt = this.lateAt = this.hitAt = this.aimAt = 0;
        this.spread = { pitch: 0, yaw: 0 };
        this.lost = undefined;
        this.lostAt = -1;
        this.after = undefined;
        this.seenAt = this.slowSince = this.alertUntil = this.blindUntil = -1;
        this.stats = { kills: 0, shots: 0, hits: 0, thrown: 0, stuck: 0, late: 0 };
    }
    up() { return !this.dead && !!this.pawn && this.pawn.IsValid() && this.pawn.IsAlive(); }
}

/** @type {Fighter[]} */
const attackers = [];
/** @type {Fighter[]} */
const defenders = [];
for (let i = 1; i <= CONFIG.teamSize; i++) {
    attackers.push(new Fighter(i, TEAM_CT));
    defenders.push(new Fighter(i, TEAM_T));
}
const fighters = [...attackers, ...defenders];
/** @param {Fighter} f */
const foes = (f) => (f.team === TEAM_CT ? defenders : attackers);
/** @param {Fighter} f */
const mates = (f) => (f.team === TEAM_CT ? attackers : defenders);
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
        ["mp_autoteambalance", 0], ["mp_limitteams", 0], ["mp_solid_teammates", 0], ["mp_buytime", 0], ["mp_maxmoney", 0],
        ["bot_difficulty", 3], ["bot_quota_mode", "normal"], ["bot_ignore_players", 1], ["bot_stop", "1"], ["bot_quota", bots().length],
    ])) setConvar(name, value);
    for (const [team, cmd] of /** @type {[number, string][]} */ ([[TEAM_CT, "bot_add ct expert"], [TEAM_T, "bot_add t expert"]])) {
        const have = bots().filter((c) => c.GetTeamNumber() === team).length;
        for (let i = have; i < CONFIG.teamSize; i++) attempt(cmd, () => Console.ServerCommand(cmd));
    }
};
/** The game sometimes adds a bot of its own. */
const kickSpares = () => {
    for (const c of bots()) if (!fighterOf(c.GetPlayerPawn())) attempt("kick", () => Console.ServerCommand(`bot_kick ${c.GetPlayerName()}`));
};
/** An enemy nobody sees is not drawn. @param {Fighter} f @param {boolean} on */
const hide = (f, on) => {
    if (f.hidden === on || !f.pawn) return;
    f.hidden = on;
    const color = { r: 255, g: 255, b: 255, a: on ? 0 : 255 }, pawn = f.pawn;
    attempt("hide", () => {
        pawn.SetColor(color);
        for (const slot of [CSGearSlot.RIFLE, CSGearSlot.PISTOL, CSGearSlot.KNIFE]) pawn.FindWeaponBySlot(slot)?.SetColor(color);
    });
};
/** Keep a fighter out of the way, above the camera. @param {Fighter} f @param {number} [height] */
const park = (f, height = 2) => {
    const pawn = f.pawn, aside = lift(camera(), CONFIG.bodyLift * height + 80 * f.n);
    if (!pawn?.IsAlive() || dist(pawn.GetAbsOrigin(), aside) < 64) return;
    attempt("park", () => { pawn.SetMoveType(CSMoveType.NONE); pawn.Teleport({ position: aside, velocity: ZERO }); });
};

// ---------- places on the map ----------

/** @type {Cell|undefined} */
let site;
/** @type {Cell[]} */
let holds = [];
/** Cells reachable from the attackers' start. @type {Cell[]} */
let open = [];
/** @param {Vec} p @returns {Cell} */
const near = (p) => open.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));
/** @param {string} name */
const marker = (name) => {
    if (!here) return Entities.FindByName(name)[0]?.GetAbsOrigin();
    const [kind, key] = name.split("_");
    return name === "bomb_site" ? here.site : kind === "hold" ? here.holds[+key - 1] : undefined;
};
/** The ways to the site. @type {Zone[]} */
let zones = [];
/** Points of all ways: what the defence watches. @type {Vec[]} */
let ways = [];
/** The places a zone leads a fighter through, his own start first. @param {Fighter} f @param {number} zone */
const stopsBy = (f, zone) => {
    const [dx, dy] = CONFIG.goals[f.n - 1], at = /** @type {Cell} */ (site);
    return [f.stops[0], ...(zones[zone]?.via ?? []).map((p) => near({ ...p, y: p.y + (f.n % 2 ? -40 : 40) })), near({ x: at.x + dx, y: at.y + dy, z: at.z })];
};
/** @param {Fighter} f @param {number} zone */
const sendBy = (f, zone) => { f.zone = zone; f.stops = stopsBy(f, zone); f.route = routeThrough(f.stops); };
/** Reads the map's markers and draws the five first routes. Needs the finished grid. @param {Vec[]} spawns */
const layOut = (spawns) => {
    const base = /** @type {Cell} */ (nearest(spawns[0]));
    const reach = new Set([base]);
    for (const c of reach) for (const n of c.links) reach.add(n);
    open = [...reach];
    const plant = marker("bomb_site");
    if (!plant) { log("no bomb_site marker"); return; }
    site = near(plant);
    for (let i = 1; ; i++) {
        const p = marker(`hold_${i}`);
        if (!p) break;
        holds.push(near(p));
    }
    // Left on the screen is where y is greater
    const starts = here ? spawns.map(near) : spawns.slice().sort((a, b) => a.x - b.x).slice(0, CONFIG.teamSize).sort((a, b) => b.y - a.y).map(near);
    zones = here?.zones ?? CONFIG.lanes.flatMap((lane, i) => {
        const p = marker(`lane_${lane}`), b = CONFIG.laneBox;
        return p ? [{ name: CONFIG.laneNames[i], via: [p], area: [p.x - b, p.x + b, p.y - b, p.y + b] }] : [];
    });
    attackers.forEach((f, i) => { f.stops = [starts[i]]; sendBy(f, CONFIG.firstZones[i]); });
    ways = zones.flatMap((_, i) => pointsOf(routeThrough(stopsBy(attackers[2], i))).map((p) => p.at)).filter((_, i) => i % 2 === 0);
    log("places", { zones: zones.map((_, i) => Math.round(lengthOf(routeThrough(stopsBy(attackers[2], i))))), reach: open.length, cells: cells.length, holds: holds.length, routes: attackers.map((f) => Math.round(lengthOf(f.route))) });
};
/** @param {Vec[]} route */
const lengthOf = (route) => route.slice(1).reduce((s, p, i) => s + dist(p, route[i]), 0);
/** Five places for the defence, most of them by the site, each watching its longest open way. */
const deploy = () => {
    const at = /** @type {Cell} */ (site);
    const mix = holds.map((h) => ({ h, r: Math.random() })).sort((a, b) => a.r - b.r).map(({ h }) => h);
    const close = mix.filter((h) => dist(h, at) < CONFIG.siteNear).slice(0, CONFIG.siteHolds);
    const picked = [...close, ...mix.filter((h) => !close.includes(h))].slice(0, CONFIG.teamSize);
    defenders.forEach((f, i) => {
        const spot = picked[i] ?? near(at);
        let best = 0;
        f.stops = [spot];
        f.route = [spot];
        f.watch = at;
        for (const w of ways) {
            const d = dist(w, spot);
            if (d < CONFIG.sightMin || d > CONFIG.sightMax || d <= best || !clear(lift(spot, 64), lift(w, 64))) continue;
            best = d;
            f.watch = w;
        }
    });
};
/** @param {Vec} a @param {Vec} b */
const clear = (a, b) => !Instance.TraceLine({ start: a, end: b, ignorePlayers: true }).didHit;
/** Points along a route with the way walked up to each. @param {Vec[]} route */
const pointsOf = (route) => {
    /** @type {{at:Vec, way:number}[]} */
    const out = [];
    let way = 0;
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], d = sub(route[i], a), l = dist(a, route[i]);
        for (let s = 0; s < l; s += CONFIG.throw.step) out.push({ at: along(a, d, s / l), way: way + s });
        way += l;
    }
    return out;
};

// ---------- buying ----------

/** @param {Fighter} f @param {NadeKind} kind */
const nadePrice = (f, kind) => (f.team === TEAM_T ? CONFIG.nades[kind].priceT : undefined) ?? CONFIG.nades[kind].price;
/** @param {Fighter} f */
const worth = (f) => (f.kit.gun ? CONFIG.guns[f.kit.gun].price : 0) + (f.kit.armor ? CONFIG.armor : 0) + [...f.kit.nades].reduce((s, k) => s + nadePrice(f, k), 0);
/** @param {Fighter[]} team */
const bank = (team) => CONFIG.money - team.reduce((s, f) => s + worth(f), 0);
/** Buys one thing if the bank allows. @param {Fighter} f @param {string} what */
const buy = (f, what) => {
    const kit = f.kit, before = { ...kit, nades: new Set(kit.nades) };
    if (what === "armor") kit.armor = true;
    else if (what in CONFIG.nades) kit.nades.add(/** @type {NadeKind} */ (what));
    else kit.gun = f.team === TEAM_T && CONFIG.guns[`${what}_t`] ? `${what}_t` : what;
    if (bank(mates(f)) >= 0) return true;
    f.kit = before;
    return false;
};
/** The person's order of buying: each step goes round the squad before the next. Whoever was bought for by hand is left alone.
 *  @param {Fighter[]} team @param {string} name */
const preset = (team, name) => {
    const free = team.filter((f) => !f.kit.byHand);
    for (const f of free) f.kit = emptyKit();
    const edge = free.filter((f) => f.n === 1 || f.n === CONFIG.teamSize), rest = free.filter((f) => !edge.includes(f));
    const all = (/** @type {Fighter[]} */ who, /** @type {string} */ what) => { for (const f of who) buy(f, what); };
    if (name === "full") {
        all(free, "armor"); all(free, "rifle");
        all(rest, "flash"); all(edge, "fire"); all(rest, "he"); all(edge, "smoke");
    } else if (name === "force") {
        all(free, "smg"); all(free, "armor");
        for (const what of ["he", "flash", "smoke", "fire"]) all(free, what);
    } else if (name === "eco") {
        const money = bank(team);
        if (money > CONFIG.ecoHe) all(free, "he");
        if (money > CONFIG.ecoDeagle) all(edge, "deagle");
    }
};
/** Hand the bought things to the bot. @param {Fighter} f */
const equip = (f) => {
    const pawn = f.pawn, gun = CONFIG.guns[f.kit.gun];
    if (!pawn) return;
    pawn.SetArmor(f.kit.armor ? 100 : 0);
    pawn.SetHasHelmet(f.kit.armor);
    const rifle = pawn.FindWeaponBySlot(CSGearSlot.RIFLE);
    if (rifle) pawn.DestroyWeapon(rifle);
    if (!gun) return;
    const old = pawn.FindWeaponBySlot(CSGearSlot[gun.slot]);
    if (old) pawn.DestroyWeapon(old);
    pawn.GiveNamedItem(gun.item, true);
};

// ---------- grenades ----------

/** @typedef {{kind:NadeKind, at:Vec, until:number}} Cloud */
/** @type {Cloud[]} */
let clouds = [];
/** @type {{kind:NadeKind, by:Fighter, body:import("cs_script/point_script").CSGrenadeProjectileBase, at:Vec, since:number}[]} */
let flying = [];
/** The speed that brings a grenade from one point to another in the time it flies. @param {Vec} from @param {Vec} to @param {NadeKind} kind @returns {Vec} */
const lob = (from, to, kind) => {
    const t = CONFIG.nades[kind].fly, d = sub(to, from);
    return { x: d.x / t, y: d.y / t, z: d.z / t + CONFIG.gravity * t / 2 };
};
/** Does the whole arc go over everything? @param {Vec} from @param {Vec} to @param {NadeKind} kind */
const arcClear = (from, to, kind) => {
    const v = lob(from, to, kind), t = CONFIG.nades[kind].fly, n = 8;
    let last = from;
    for (let i = 1; i <= n; i++) {
        const s = t * i / n * 0.97, p = { x: from.x + v.x * s, y: from.y + v.y * s, z: from.z + v.z * s - CONFIG.gravity * s * s / 2 };
        if (!clear(last, p)) return false;
        last = p;
    }
    return true;
};
/** Where the grenade should come down for this place on the floor. @param {Vec} p @param {NadeKind} kind */
const aimAt = (p, kind) => lift(p, kind === "flash" ? 90 : 20);
/** The first place of the route from which the target can be hit. @param {{route:Vec[]}} f @param {NadeKind} kind @param {Vec} target */
const throwPlace = (f, kind, target) => {
    const { min, max, start } = CONFIG.throw;
    return pointsOf(f.route).find(({ at, way }) => {
        const d = len2d(sub(target, at));
        return way >= start && d >= min && d <= max && arcClear(lift(at, 64), aimAt(target, kind), kind);
    });
};
/** Can the fighter hit the target from where he stands? @param {Fighter} f @param {NadeKind} kind @param {Vec} target */
const inReach = (f, kind, target) => {
    const pawn = f.pawn, { min, max } = CONFIG.throw;
    if (!pawn) return false;
    const eye = pawn.GetEyePosition(), d = len2d(sub(target, eye));
    return d >= min && d <= max && arcClear(eye, aimAt(target, kind), kind);
};
/** Lays out in advance where and when each grenade of the attack goes. A grenade the player aimed keeps its target. */
const planNades = () => {
    /** @type {Set<Vec>} */
    const taken = new Set(attackers.flatMap((f) => f.nades.filter((n) => n.moved && n.target).map((n) => /** @type {Vec} */ (n.target))));
    for (const f of attackers) {
        const old = f.nades;
        f.nades = [...f.kit.nades].map((kind) => old.find((n) => n.kind === kind && n.moved) ?? { kind, moved: false, done: false });
        for (const n of f.nades) {
            const way = pointsOf(f.route);
            if (!n.moved && way.length) {
                // Smoke goes between the end of the way and the place that looks at it, the rest into places the enemy may hold
                const late = way[Math.floor(way.length * 0.7)].at;
                const wish = holds.filter((h) => !taken.has(h)).map((h) => ({ h, d: Math.min(...way.map((p) => dist(p.at, h))) }))
                    .filter(({ d }) => d < CONFIG.throw.max).sort((a, b) => a.d - b.d).map(({ h }) => h);
                const list = n.kind === "smoke" ? [near(along(late, sub(/** @type {Cell} */ (site), late), 0.5)), late] : wish;
                n.target = list.find((t) => throwPlace(f, n.kind, t));
                if (n.target) taken.add(n.target);
            }
            const place = n.target && throwPlace(f, n.kind, n.target);
            n.from = place?.at;
            n.time = place && place.way / CONFIG.runSpeed;
        }
    }
};
/** @param {Fighter} f @param {Nade} n @param {Vec} target @param {number} now */
const toss = (f, n, target, now) => {
    const pawn = f.pawn;
    if (!pawn) return;
    n.done = true;
    f.stats.thrown++;
    if (n.time !== undefined && fight) f.stats.late = Math.max(f.stats.late, now - fight.since - n.time);
    const eye = pawn.GetEyePosition(), aim = aimAt(target, n.kind), types = {
        flash: CSGrenadeType.FLASHBANG, smoke: CSGrenadeType.SMOKE, he: CSGrenadeType.HE, fire: f.team === TEAM_T ? CSGrenadeType.MOLOTOV : CSGrenadeType.INCENDIARY,
    };
    const body = attempt("grenade", () => Instance.SpawnGrenadeProjectile({ type: types[n.kind], thrower: pawn, position: eye, velocity: lob(eye, aim, n.kind) }));
    if (body) flying.push({ kind: n.kind, by: f, body, at: eye, since: now });
    log("throw", { fighter: f.name, kind: n.kind, at: +(now - (fight?.since ?? now)).toFixed(1), planned: n.time && +n.time.toFixed(1), target: flat(target) });
};
/** @param {Vec} p */
const flat = (p) => [p.x, p.y, p.z].map(Math.round);
/** Follow the grenades in the air and the clouds they leave. @param {number} now */
const nadeTick = (now) => {
    clouds = clouds.filter((c) => now < c.until);
    flying = flying.filter((g) => {
        const alive = g.body.IsValid(), at = alive ? g.body.GetAbsOrigin() : g.at, age = now - g.since;
        const rests = g.kind === "smoke" && age > 1 && dist(at, g.at) < 0.5;
        g.at = at;
        // The body of a frag grenade stays in the world for some seconds after it went off
        if (alive && !rests && age < (g.kind === "he" ? CONFIG.throw.heFuse : 6)) return true;
        const { radius, lasts } = CONFIG.nades[g.kind];
        if (g.kind === "flash") {
            for (const f of fighters) {
                const eye = f.up() ? f.pawn?.GetEyePosition() : undefined;
                if (!eye || !f.pawn || dist(eye, at) > radius || angleBetween(f.pawn.GetEyeAngles(), toAngles(sub(at, eye))) > CONFIG.halfFov || !clear(eye, at)) continue;
                f.blindUntil = now + lasts;
            }
        } else if (lasts) clouds.push({ kind: g.kind, at, until: now + lasts });
        log("pop", { kind: g.kind, by: g.by.name, after: +age.toFixed(2), at: flat(at) });
        return false;
    });
};
/** Does smoke stand between two points? @param {Vec} a @param {Vec} b */
const smoked = (a, b) => clouds.some((c) => c.kind === "smoke" && distToSegment(c.at, a, b) < CONFIG.nades.smoke.radius);
/** @param {Vec} p @param {number} [more] */
const fireAt = (p, more = 0) => clouds.find((c) => c.kind === "fire" && len2d(sub(c.at, p)) < CONFIG.nades.fire.radius + more);
/** @type {Record<number, number>} */
const sidePause = { [TEAM_T]: 0, [TEAM_CT]: 0 };
/** Throw what the plan or the moment asks for. @param {Fighter} f @param {number} now */
const nadeThink = (f, now) => {
    const pawn = f.pawn, { near: close, every, sidePause: pause, min, max, lateEvery, giveUp, ownRisk } = CONFIG.throw;
    if (!pawn || !fight) return;
    const pos = pawn.GetAbsOrigin(), t = now - fight.since;
    for (const n of f.nades) if (!n.done && n.from && n.target && len2d(sub(n.from, pos)) < close) { toss(f, n, n.target, now); return; }
    // The fight held him up: the grenade still goes at its time, from wherever he stands
    if (now >= f.lateAt) {
        f.lateAt = now + lateEvery;
        for (const n of f.nades) {
            const target = n.target;
            if (n.done || !n.from || !target || n.time === undefined || t < n.time) continue;
            const hurts = n.kind === "he" || n.kind === "fire";
            if (inReach(f, n.kind, target) && !(hurts && mates(f).some((m) => m.up() && m.lastPos && dist(m.lastPos, target) < ownRisk))) { toss(f, n, target, now); return; }
            // Too late for the plan: keep it for the next enemy met
            if (n.kind !== "smoke" && t > n.time + giveUp) n.from = n.time = undefined;
        }
    }
    if (now < f.throwAt || now < f.blindUntil) return;
    f.throwAt = now + every;
    const loose = f.nades.filter((n) => !n.done && !n.from);
    if (!loose.length || now < sidePause[f.team]) return;
    const eye = pawn.GetEyePosition();
    for (const n of loose) {
        // Smoke covers the bomb, the rest goes where an enemy was seen a moment ago
        const targets = n.kind === "smoke" ? (f.team === TEAM_T && bomb?.planted ? [bomb.at] : [])
            : foes(f).filter((e) => e.up() && e.lastPos && now - (info.get(e) ?? -99) < CONFIG.infoFor).map((e) => /** @type {Vec} */ (e.lastPos));
        const target = targets.find((t) => {
            const d = len2d(sub(t, pos));
            return d >= min && d <= max && mates(f).every((m) => !m.up() || !m.lastPos || dist(m.lastPos, t) > CONFIG.throw.mates) && arcClear(eye, aimAt(t, n.kind), n.kind);
        });
        if (!target) continue;
        sidePause[f.team] = now + pause;
        toss(f, n, target, now);
        return;
    }
};

// ---------- one fighter's tick ----------

/** When each fighter was last seen by the other side. @type {Map<Fighter, number>} */
let info = new Map();
/** Hiding places the attack has not looked into yet. @type {Set<Cell>} */
let unchecked = new Set();

/** @param {Fighter} f @param {Fighter} enemy @param {number} now */
const canSee = (f, enemy, now) => {
    const me = f.pawn, other = enemy.pawn;
    if (!me || !other || !enemy.up() || now < f.blindUntil) return false;
    const eye = me.GetEyePosition(), target = other.GetEyePosition();
    const told = dist(eye, target) < CONFIG.hear || now - (info.get(enemy) ?? -99) < CONFIG.called;
    if (!told && angleBetween(me.GetEyeAngles(), toAngles(sub(target, eye))) > CONFIG.halfFov) return false;
    if (dist(eye, target) > CONFIG.smokeNear && smoked(eye, target)) return false; // face to face smoke hides nobody
    return clear(eye, target);
};
/** Send a fighter to a place by the shortest way. @param {Fighter} f @param {Vec} to */
const send = (f, to) => {
    const pos = f.pawn?.GetAbsOrigin(), from = pos && nearest(pos), goal = nearest(to);
    if (!pos || !from || !goal) return;
    f.route = [pos, ...(from === goal ? [goal] : routeThrough([from, goal]))];
    f.next = 1;
};
/** An attacker at the end of the way looks into the places left, a known enemy first. @param {Fighter} f @param {Vec} pos @param {number} now */
const search = (f, pos, now) => {
    const known = defenders.filter((d) => d.up() && d.lastPos && now - (info.get(d) ?? -99) < CONFIG.infoFor).map((d) => /** @type {Vec} */ (d.lastPos));
    const rest = known.length ? known : unchecked.size ? [...unchecked] : defenders.filter((d) => d.up() && d.lastPos).map((d) => /** @type {Vec} */ (d.lastPos));
    const goal = rest.sort((a, b) => dist(a, pos) - dist(b, pos))[0];
    if (goal && dist(goal, pos) > CONFIG.cell) send(f, goal);
};
/** @param {Fighter} f @param {number} now @param {number} dt @param {boolean} hold */
const walk = (f, now, dt, hold) => {
    const pawn = f.pawn;
    if (!pawn) return;
    const pos = pawn.GetAbsOrigin(), fall = pawn.GetAbsVelocity().z, speed = CONFIG.runSpeed;
    const real = f.lastPos ? len2d(sub(pos, f.lastPos)) : 0, first = !f.lastPos;
    f.lastPos = pos;
    const go = (/** @type {Vec} */ d) => { const l = Math.max(1, len2d(d)); pawn.Move({ velocity: { x: d.x / l * speed, y: d.y / l * speed, z: fall } }); };
    const stand = () => { f.slowSince = -1; pawn.Move({ velocity: { x: 0, y: 0, z: fall } }); };
    const burning = fireAt(pos);
    if (burning) {
        // Out of the fire by the open floor that is nearest
        const here = nearest(pos), out = here?.links.slice().sort((a, b) => dist(b, burning.at) - dist(a, burning.at))[0];
        if (out) { go(sub(out, pos)); return; }
    }
    while (f.next < f.route.length && len2d(sub(f.route[f.next], pos)) < CONFIG.pointReached) f.next++;
    if (f.next >= f.route.length || hold) {
        if (!hold && !f.task && !f.stay && f.team === TEAM_CT) search(f, pos, now);
        stand();
        return;
    }
    const d = sub(f.route[f.next], pos), l = len2d(d);
    if (fireAt(along(pos, d, Math.min(1, 60 / l)), 20)) { stand(); return; } // wait until it burns out
    if (first || real >= speed * dt * CONFIG.slowShare) f.slowSince = -1;
    else if (f.slowSince < 0) f.slowSince = now;
    else if (now - f.slowSince > CONFIG.stuckTime) {
        f.stats.stuck++;
        log("stuck", { fighter: f.name, at: flat(pos), to: flat(f.route[f.next]) });
        f.slowSince = -1;
        // A mate already stands on the last point: close enough
        if (f.next === f.route.length - 1 && l < CONFIG.crowded) { f.next++; return; }
        send(f, f.route[f.route.length - 1]);
    }
    go(d);
};
/** @param {Fighter} f @param {number} now @param {number} dt */
const think = (f, now, dt) => {
    const pawn = f.pawn;
    if (!pawn || !f.up()) return;
    if (now >= f.lookAt || (f.enemy && !f.enemy.up())) {
        f.lookAt = now + CONFIG.lookEvery;
        const pos = pawn.GetAbsOrigin(), kept = f.enemy;
        const visible = foes(f).filter((e) => canSee(f, e, now));
        for (const e of visible) info.set(e, now);
        // Keep the enemy in view, otherwise take the nearest one
        const seen = kept && visible.includes(kept) ? kept
            : visible.sort((a, b) => dist(/** @type {CSPlayerPawn} */ (a.pawn).GetAbsOrigin(), pos) - dist(/** @type {CSPlayerPawn} */ (b.pawn).GetAbsOrigin(), pos))[0];
        // Someone already in a fight turns to the next enemy without a new reaction time
        if (seen !== kept || !seen) f.seenAt = !seen ? -1 : kept && now - f.seenAt >= CONFIG.reaction[f.team] ? now - CONFIG.reaction[f.team] : now;
        if (seen) f.lost = undefined;
        else if (kept?.up() && kept.lastPos && now >= f.blindUntil) { f.lost = kept.lastPos; f.lostAt = now; }
        f.enemy = seen;
    }
    const pos = pawn.GetAbsOrigin(), rule = CONFIG.contact, enemy = f.enemy, foe = enemy?.pawn;
    const reacted = !!foe && now - f.seenAt >= CONFIG.reaction[f.team];
    const working = !!f.task && atBomb(pos), waits = f.team === TEAM_T ? rule.lostHold : rule.lost;
    const far = !!foe && dist(foe.GetAbsOrigin(), pos) > rule.work;
    const t = now - (fight?.since ?? now), due = f.nades.some((n) => !n.done && n.from && n.time !== undefined && t >= n.time);
    // Nobody walks past an enemy: he stands and shoots. Only the bomb, or a grenade that is due with the enemy far off, makes him go on in turns
    let hold = reacted && !((f.task || (far && due)) && (now - f.seenAt) % (rule.stand * 2) > rule.stand);
    if (hold && foe && f.team === TEAM_CT && !f.stay && dist(foe.GetAbsOrigin(), pos) > rule.close && now - Math.max(f.seenAt, f.hitAt) > rule.stand) {
        // Both shoot and nobody hits: go closer
        hold = false;
        if (!f.after) { f.after = f.route[f.route.length - 1] ?? pos; send(f, foe.GetAbsOrigin()); }
    } else if (!enemy && f.lost && now - f.lostAt > waits) {
        const at = f.lost;
        f.lost = undefined;
        if (f.team === TEAM_CT && !f.task && !f.stay && !f.after && dist(at, pos) < rule.chase) { f.after = f.route[f.route.length - 1] ?? pos; send(f, at); }
    } else if (!enemy && !f.lost && f.after && f.next >= f.route.length) { const on = f.after; f.after = undefined; send(f, on); }
    walk(f, now, dt, hold || working || (!enemy && !!f.lost && !f.task) || now < f.blindUntil);
    nadeThink(f, now);
    if (reacted && foe) {
        // The script turns him to the enemy, the bot's own AI pulls the trigger
        if (now >= f.aimAt) {
            const { error, every } = CONFIG.aim, turned = Math.random() * 2 * Math.PI, off = Math.random() * error[f.team];
            f.aimAt = now + every;
            f.spread = { pitch: Math.sin(turned) * off, yaw: Math.cos(turned) * off };
        }
        const want = toAngles(sub(lift(foe.GetEyePosition(), -CONFIG.aim.low), pawn.GetEyePosition()));
        pawn.SetEyeAngles(turn(pawn.GetEyeAngles(), { pitch: want.pitch + f.spread.pitch, yaw: want.yaw + f.spread.yaw, roll: 0 }, CONFIG.aim.rate * dt));
        return;
    }
    // Those who stand face the nearest enemy the side knows of, even behind a corner
    const known = f.next < f.route.length ? undefined : foes(f).filter((e) => e.up() && e.lastPos && now - (info.get(e) ?? -99) < CONFIG.infoFor)
        .map((e) => /** @type {Vec} */ (e.lastPos)).sort((a, b) => dist(a, pos) - dist(b, pos))[0];
    const goal = foe?.GetAbsOrigin() ?? (f.alert && now < f.alertUntil ? f.alert : f.lost ?? known ?? (f.next < f.route.length ? f.route[f.next] : f.watch));
    if (goal && len2d(sub(goal, pos)) > 1) pawn.SetEyeAngles(turn(pawn.GetEyeAngles(), { ...toAngles(sub(goal, pos)), pitch: 0 }, CONFIG.turnRate * dt));
};
const checkHolds = () => {
    for (const f of attackers) {
        const eye = f.up() ? f.pawn?.GetEyePosition() : undefined;
        if (eye) for (const h of unchecked) if (dist(eye, h) < CONFIG.checkFar && !smoked(eye, h) && clear(eye, lift(h, 40))) unchecked.delete(h);
    }
};

// ---------- bomb ----------

/** @type {{at:Vec, planted:boolean, blastAt:number, work:number, man?:Fighter, prop?:import("cs_script/point_script").Entity}|undefined} */
let bomb;
/** Give the work on the bomb to somebody. @param {Fighter|undefined} f @param {"plant"|"defuse"} task */
const assign = (f, task) => {
    if (!bomb || bomb.man === f) return;
    if (bomb.man) { bomb.man.task = ""; }
    bomb.man = f;
    bomb.work = 0;
    if (!f) return;
    f.task = task;
    f.after = undefined;
    send(f, bomb.at);
};
/** Near enough to work on the bomb. Height does not count: fighters end up on top of each other there. @param {Vec} [pos] */
const atBomb = (pos) => !!bomb && !!pos && len2d(sub(pos, bomb.at)) <= CONFIG.bomb.reach;
/** @param {number} now @param {number} dt */
const bombTick = (now, dt) => {
    if (!bomb || !fight) return;
    const rules = CONFIG.bomb, at = bomb.at, t = now - fight.since;
    const closest = (/** @type {Fighter[]} */ team) => team.filter((f) => f.up() && f.lastPos)
        .sort((a, b) => dist(/** @type {Vec} */ (a.lastPos), at) - dist(/** @type {Vec} */ (b.lastPos), at))[0];
    const man = bomb.man, there = !!man?.up() && atBomb(man.lastPos);
    if (!bomb.planted) {
        if (t >= rules.noPlantLoses) { finish(now, "attack", "Бомбу не поставили вовремя"); return; }
        if (t < rules.plantAt) return;
        if (!man?.up()) { assign(closest(defenders), "plant"); return; }
        if (!there) return;
        bomb.work += dt;
        if (bomb.work < rules.plantTime) return;
        assign(undefined, "plant");
        Object.assign(bomb, { planted: true, blastAt: now + rules.blastAfter, work: 0 });
        bomb.prop = attempt("bomb", () => Entities.Spawn([{ classname: "prop_dynamic", origin: lift(at, 2), model: rules.model, solid: 0 }])[0]);
        log("planted", { at: +t.toFixed(1), by: man.name });
        return;
    }
    if (now >= bomb.blastAt) { blast(); finish(now, "defence", "Бомба взорвалась"); return; }
    if (!man?.up()) {
        const next = closest(attackers), left = bomb.blastAt - now;
        if (!next?.lastPos) return;
        const need = dist(next.lastPos, at) * 1.3 / CONFIG.runSpeed + rules.defuseTime + rules.hurry;
        if (left < need || (next.next >= next.route.length && !next.stay) || !defenders.some((d) => d.up())) assign(next, "defuse");
        return;
    }
    if (!there || man.enemy) { bomb.work = 0; return; } // shot at: the work starts over
    bomb.work += dt;
    if (bomb.work >= rules.defuseTime) finish(now, "attack", "Бомба обезврежена");
};
const blast = () => {
    if (!bomb) return;
    const { radius, damage } = CONFIG.bomb, at = bomb.at;
    for (const [x, y] of [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]]) {
        attempt("blast", () => Instance.SpawnGrenadeProjectile({ type: CSGrenadeType.HE, position: { x: at.x + x, y: at.y + y, z: at.z + 30 } }).Detonate());
    }
    for (const f of fighters) {
        const pawn = f.up() ? f.pawn : undefined, d = pawn ? dist(pawn.GetAbsOrigin(), at) : radius;
        if (pawn && d < radius) attempt("blast damage", () => pawn.TakeDamage({ damage: damage * (1 - d / radius), damageTypes: CSDamageTypes.BLAST }));
    }
};

// ---------- camera ----------

let cameraOn = false;
/** Where the camera is now. @type {Vec} */
let eyeOfPlayer = camera();
/** Where the player put the camera in the fight; without it the camera follows the contact. @type {Vec|undefined} */
let manual;
/** @param {boolean} [keep] Leave the camera where the player put it. */
const cameraUp = (keep) => {
    cameraOn = true;
    if (!keep) eyeOfPlayer = camera();
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (!pawn?.IsAlive()) { if (pawn) attempt("Reset", () => pawn.Reset()); continue; }
        attempt("camera", () => {
            const custom = pawn.GetCustomCamera();
            custom.SetMode(CustomCameraMode.CONTROLLED);
            custom.Teleport({ position: eyeOfPlayer, angles: { pitch: CONFIG.pitch, yaw: 0, roll: 0 } });
        });
    }
    holdBody(true);
};
const moveCamera = () => {
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (pawn?.IsAlive()) attempt("move camera", () => pawn.GetCustomCamera().Teleport({ position: eyeOfPlayer }));
    }
};
/** The player moves the camera. In the fight it glides there, elsewhere it jumps, since the marks are drawn anew. @param {Vec} to */
const viewTo = (to) => {
    const top = camera(), tall = CONFIG.hud.tanHalfFov, z = Math.max(CONFIG.view.low, Math.min(top.z, to.z)), room = (top.z - z) * tall;
    const side = room * CONFIG.hud.cols / CONFIG.hud.rows + z * tall * 2 * CONFIG.view.spare, clamp = (/** @type {number} */ v, /** @type {number} */ mid, /** @type {number} */ r) => Math.max(mid - r, Math.min(mid + r, v));
    const at = { x: clamp(to.x, top.x, room), y: clamp(to.y, top.y, side), z };
    if (stage === "fight" && !fight?.pausedAt) { manual = at; return; }
    eyeOfPlayer = at;
    moveCamera();
    if (stage === "plan") planView(); else if (fight?.pausedAt) orderView();
};
/** @param {number} up @param {number} right @param {number} [zoom] @param {number} [step] share of the view */
const pan = (up, right, zoom = 1, step = CONFIG.view.step) => {
    const from = (stage === "fight" && !fight?.pausedAt && manual) || eyeOfPlayer, size = from.z * CONFIG.hud.tanHalfFov * 2 * step;
    viewTo({ x: from.x + up * size, y: from.y - right * size, z: from.z * zoom });
};
/** The camera's own buttons, the same on the plan, in the fight and in the pause. @param {string} id @returns {boolean} */
const pressCamera = (id) => {
    const zoom = CONFIG.view.zoom;
    if (id === "cam_up") pan(1, 0);
    else if (id === "cam_down") pan(-1, 0);
    else if (id === "cam_left") pan(0, -1);
    else if (id === "cam_right") pan(0, 1);
    else if (id === "cam_in") pan(0, 0, 1 / zoom);
    else if (id === "cam_out") pan(0, 0, zoom);
    else if (id === "cam_all") viewTo(camera());
    else if (id === "cam_auto") manual = undefined;
    else return false;
    return true;
};
let keyAt = 0;
/** The walking keys move the camera too, where the game lets them through while the mouse is captured. */
const keyTick = () => {
    const real = Date.now() / 1000, pawn = viewers()[0]?.GetPlayerPawn();
    if (real < keyAt || !pawn?.IsAlive() || (stage !== "plan" && stage !== "fight")) return;
    keyAt = real + CONFIG.view.keyEvery;
    const down = (/** @type {number} */ key) => +!!attempt("keys", () => pawn.IsInputPressed(key));
    const up = down(CSInputs.FORWARD) - down(CSInputs.BACK), right = down(CSInputs.RIGHT) - down(CSInputs.LEFT);
    if (up || right) pan(up, right, 1, CONFIG.view.keyStep);
};
/** Bring the camera down to those in contact, or to the whole squad while nobody is. @param {number} now @param {number} dt */
const follow = (now, dt) => {
    const { low, margin, ease, contact } = CONFIG.follow, top = camera();
    if (manual) { eyeOfPlayer = along(eyeOfPlayer, sub(manual, eyeOfPlayer), 1 - Math.exp(-dt * 3 / ease)); moveCamera(); return; }
    const standing = (/** @type {Fighter[]} */ team) => team.filter((f) => f.up() && f.lastPos);
    const hot = standing(fighters).filter((f) => now - (info.get(f) ?? -99) < contact), squad = standing(attackers);
    const ours = hot.filter((f) => f.team === TEAM_CT);
    if (hot.length && !ours.length) {
        const at = /** @type {Vec} */ (hot[0].lastPos);
        hot.push(...squad.sort((a, b) => dist(/** @type {Vec} */ (a.lastPos), at) - dist(/** @type {Vec} */ (b.lastPos), at)).slice(0, 1));
    }
    const all = (hot.length ? hot : squad).map((f) => /** @type {Vec} */ (f.lastPos));
    if (bomb?.planted) all.push(bomb.at);
    if (!all.length) return;
    const edge = (/** @type {"x"|"y"|"z"} */ k) => { const v = all.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };
    const [x0, x1] = edge("x"), [y0, y1] = edge("y"), [, z1] = edge("z"), tall = CONFIG.hud.tanHalfFov * 2, wide = tall * CONFIG.view.narrow;
    const over = Math.max(low, (x1 - x0 + margin * 2) / tall, (y1 - y0 + margin * 2) / wide);
    const want = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(top.z, z1 + over) };
    eyeOfPlayer = along(eyeOfPlayer, sub(want, eyeOfPlayer), 1 - Math.exp(-dt / ease));
    moveCamera();
};
/** The player's own body must not stand among the fighters. @param {boolean} [always] */
const holdBody = (always) => {
    const pawn = viewers()[0]?.GetPlayerPawn();
    if (!cameraOn || !pawn?.IsAlive()) return;
    const place = lift(camera(), CONFIG.bodyLift);
    if (!always && Math.abs(pawn.GetAbsOrigin().z - place.z) < 16) return;
    attempt("hold", () => {
        pawn.SetMoveType(CSMoveType.NONE);
        pawn.Teleport({ position: place, velocity: ZERO });
    });
};
const cameraDown = () => {
    cameraOn = false;
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (!pawn?.IsAlive()) continue;
        attempt("camera off", () => {
            pawn.GetCustomCamera().SetMode(CustomCameraMode.DISABLED);
            pawn.SetMoveType(CSMoveType.WALK);
            if (attackers[0].stops[0]) pawn.Teleport({ position: lift(attackers[0].stops[0], 2) });
        });
    }
};

// ---------- screens ----------

/** @typedef {"off"|"buy"|"plan"|"fight"|"result"} Stage */
/** @type {Stage} */
let stage = "off";
const STAGES = { buy: "Buy", plan: "Plan", fight: "Fight", result: "Result" };
/** @type {CustomHudLayout|undefined} */
let hud;
const layout = () => {
    if (hud?.IsValid()) return hud;
    const found = Entities.FindByName(CONFIG.layout)[0];
    hud = found instanceof CustomHudLayout ? found : undefined;
    return hud;
};
// A script replaced while the map runs finds the old screen still open, so the first show() sends every stage
/** What the HUD shows now, so that only changes are sent. @type {Map<string, string|boolean>} */
const shown = new Map(Object.values(STAGES).map((css) => [`dialog.${css}`, "unknown"]));
/** @param {string} id @param {string} text */
const say = (id, text) => {
    if (shown.get(id) === text) return;
    shown.set(id, text);
    attempt("say", () => layout()?.SetDialogVariableString(id, "t", text));
};
/** @param {string} id @param {string} name @param {boolean} on */
const mark = (id, name, on) => {
    const key = `${id}.${name}`;
    if ((shown.get(key) ?? false) === on) return;
    shown.set(key, on);
    attempt("mark", () => layout()?.SetHasClass(id, name, on));
};
/** @param {Stage} to */
const show = (to) => {
    stage = to;
    for (const [name, css] of Object.entries(STAGES)) mark("dialog", css, name === to);
    mark("dialog", "Open", to !== "off");
    mark("dialog", "Order", false);
    paint(new Map());
    for (const c of viewers()) attempt("capture", () => layout()?.SetInputCaptureEnabled(c.GetPlayerSlot(), to !== "off"));
};

/** HUD pixels from the middle of the screen, v grows downwards. @param {Vec} p */
const mapToScreen = (p) => {
    const up = toForward({ pitch: CONFIG.pitch - 90, yaw: 0, roll: 0 }), ahead = toForward({ pitch: CONFIG.pitch, yaw: 0, roll: 0 });
    const d = sub(p, eyeOfPlayer), dot = (/** @type {Vec} */ a) => a.x * d.x + a.y * d.y + a.z * d.z;
    const far = Math.max(1, dot(ahead)) * CONFIG.hud.tanHalfFov / (CONFIG.hud.height / 2);
    return { u: -d.y / far, v: -dot(up) / far };
};
/** @param {{u:number,v:number}} px */
const buttonAt = (px) => {
    const { cols, rows, size } = CONFIG.hud, c = Math.floor(px.u / size + cols / 2), r = Math.floor(px.v / size + rows / 2);
    return c >= 0 && c < cols && r >= 0 && r < rows ? `c_${c}_${r}` : undefined;
};
/** The walkable place under a click. @param {{u:number,v:number}} px */
const placeAt = (px) => {
    /** @type {Cell|undefined} */
    let best;
    let bestD = CONFIG.hud.size * CONFIG.hud.reach;
    for (const c of open) {
        const at = mapToScreen(c), d = Math.hypot(at.u - px.u, at.v - px.v);
        if (d < bestD) { bestD = d; best = c; }
    }
    return best;
};
/** A mark at its own place instead of a button's, in steps of 5 pixels. @param {{u:number,v:number}} px */
const spotAt = (px) => {
    const { cols, rows, size } = CONFIG.hud, step = size / 4, x = Math.round((px.u + cols * size / 2) / step) - 2, y = Math.round((px.v + rows * size / 2) / step) - 2;
    return x >= 0 && x < cols * 4 && y >= 0 && y < rows * 4 ? `p_${x}_${y}` : undefined;
};
// CS2 lets a script touch 1024 panel ids and 1024 class names of one HUD layer, ever. Colouring the buttons themselves
// runs out of them after one fight with a moving camera, so a fixed stock of dots is moved over the screen by classes
/** @type {Map<string,{n:number, look:string, x:number, y:number}>} */
let painted = new Map();
/** Dots free to use, with the classes they still wear. @type {{n:number, look:string, x:number, y:number}[]} */
const spare = Array.from({ length: CONFIG.hud.dots }, (_, i) => ({ n: CONFIG.hud.dots - i, look: "", x: -1, y: -1 }));
/** Draw marks over the map: a button's id or a spotAt() place and the look. Only what changed is sent. @param {Map<string,string>} want */
const paint = (want) => {
    const h = layout();
    if (!h) return;
    attempt("paint", () => {
        for (const [key, dot] of painted) if (want.get(key) !== dot.look) { painted.delete(key); spare.push(dot); }
        /** @type {(dot: {n:number}, was: string, now: string) => void} */
        const swap = (dot, was, now) => { if (was) h.SetHasClass(`d_${dot.n}`, was, false); if (now) h.SetHasClass(`d_${dot.n}`, now, true); };
        for (const [key, look] of want) {
            if (painted.has(key)) continue;
            const same = spare.findLastIndex((d) => d.look === look), dot = same >= 0 ? spare.splice(same, 1)[0] : spare.pop();
            if (!dot) { log("dots", { want: want.size }); break; }
            const [kind, a, b] = key.split("_"), step = kind === "c" ? 4 : 1, x = +a * step, y = +b * step;
            if (dot.x !== x) swap(dot, dot.x < 0 ? "" : `X${dot.x}`, `X${x}`);
            if (dot.y !== y) swap(dot, dot.y < 0 ? "" : `Y${dot.y}`, `Y${y}`);
            if (dot.look !== look) swap(dot, dot.look, look);
            Object.assign(dot, { look, x, y });
            painted.set(key, dot);
        }
        for (const dot of spare) if (dot.look) { swap(dot, dot.look, ""); dot.look = ""; }
    });
};
/** @param {Map<string,string>} want @param {Vec} a @param {Vec} b @param {string} name */
const stroke = (want, a, b, name) => {
    const from = mapToScreen(a), to = mapToScreen(b), n = Math.max(1, Math.ceil(Math.hypot(to.u - from.u, to.v - from.v) / CONFIG.hud.size));
    for (let s = 0; s <= n; s++) {
        const id = buttonAt({ u: from.u + (to.u - from.u) * s / n, v: from.v + (to.v - from.v) * s / n });
        if (id) want.set(id, name);
    }
};
/** @param {number} s */
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/** The class of each kind (X, Y, W, H) a zone wears. @type {Map<string,number>} */
const worn = new Map();
/** @param {string} id @param {string} axis @param {number} value */
const wear = (id, axis, value) => {
    const key = `${id}.${axis}`, was = worn.get(key);
    if (was === value) return;
    worn.set(key, value);
    if (was !== undefined) mark(id, `${axis}${was}`, false);
    mark(id, `${axis}${value}`, true);
};
/** Name and light the lane buttons, lay the zones' boxes over the map as the camera sees them. @param {Fighter} me */
const zoneView = (me) => {
    const { cols, rows, size } = CONFIG.hud, step = size / 4, edge = 8 * size; // no clicks arrive from the outer columns
    zones.forEach((zone, i) => {
        mark(`lane_${i + 1}`, "On", me.zone === i);
        say(`lt_${i + 1}`, zone.name);
        const id = `zone_${i + 1}`, [x0, x1, y0, y1] = zone.area, z = zone.via[0].z;
        const a = mapToScreen({ x: x1, y: y1, z }), b = mapToScreen({ x: x0, y: y0, z }), w = cols * size, h = rows * size;
        const left = Math.max(edge, a.u + w / 2), right = Math.min(w - edge, b.u + w / 2), top = Math.max(size * 5, a.v + h / 2), bottom = Math.min(h - size, b.v + h / 2);
        const seen = right - left > size * 2 && bottom - top > size;
        mark(id, "Off", !seen);
        if (!seen) return;
        wear(id, "X", Math.round(left / step)); wear(id, "Y", Math.round(top / step));
        wear(id, "W", Math.round((right - left) / size)); wear(id, "H", Math.round((bottom - top) / size));
        mark(id, "On", me.zone === i);
        say(`zt_${i + 1}`, `${zone.name}  ${attackers.filter((f) => f.zone === i && (!fight || f.up())).map((f) => f.n).join(" ")}`);
    });
    mark("dialog", "Aim", !!aiming);
};

// ---------- buy screen ----------

const AIM_HINT = "Кликните, куда бросить эту гранату. Если справа клик не проходит, сдвиньте карту кнопкой ▶";
const WARES = ["rifle", "smg", "deagle", "armor", "flash", "smoke", "he", "fire"];
/** @param {Fighter} f @param {string} what */
const has = (f, what) => (what === "armor" ? f.kit.armor : what in CONFIG.nades ? f.kit.nades.has(/** @type {NadeKind} */ (what)) : f.kit.gun === what);
const BUY_HINT = "Купите всё сами или нажмите Фулл, Форс, Эко. Повторный клик отменяет покупку";
/** @param {string} [text] */
const buyView = (text = BUY_HINT) => {
    say("hint", text);
    say("title", `Закупка · $${bank(attackers)}`);
    attackers.forEach((f) => {
        for (const what of WARES) mark(`b_${f.n}_${what}`, "On", has(f, what));
        say(`sum_${f.n}`, `$${worth(f)}`);
    });
};
const openBuy = () => {
    if (!site || !layout()) { log("buy", { ready: !!site, layout: !!layout() }); return; }
    endFight();
    show("buy");
    placed = false;
    placeSince = time();
    callBots();
    cameraUp();
    buyView();
};
/** @param {string} id */
const pressBuy = (id) => {
    const item = /^b_(\d)_(\w+)$/.exec(id);
    let hint = BUY_HINT;
    if (item) {
        const f = attackers[+item[1] - 1], what = item[2];
        if (has(f, what)) {
            if (what === "armor") f.kit.armor = false;
            else if (what in CONFIG.nades) f.kit.nades.delete(/** @type {NadeKind} */ (what));
            else f.kit.gun = "";
        } else if (!buy(f, what)) hint = "На это не хватает денег";
        f.kit.byHand = worth(f) > 0;
    } else if (id === "full" || id === "force" || id === "eco") preset(attackers, id);
    else if (id === "sell") for (const f of attackers) f.kit = emptyKit();
    else if (id === "to_plan") { openPlan(); return; }
    buyView(hint);
};

// ---------- planning screen ----------

let pick = 0;
/** @type {NadeKind|undefined} */
let aiming;
let placed = false, placeSince = 0;
const PLAN_HINT = "Выберите бойца и нажмите зону, через которую ему идти. Клик мимо зоны приближает карту";
/** @param {string} [text] */
const planView = (text = PLAN_HINT) => {
    say("hint", text);
    say("title", "План атаки");
    const me = attackers[pick];
    squadView();
    /** @type {Map<string,string>} */
    const want = new Map();
    const dot = (/** @type {Vec} */ p, /** @type {string} */ name) => { const id = buttonAt(mapToScreen(p)); if (id) want.set(id, name); };
    for (const h of holds) dot(h, "Hold");
    if (site) dot(site, "Site");
    const order = attackers.slice().sort((a, b) => +(a === me) - +(b === me)); // the picked one on top
    for (const f of order) {
        const name = f === me ? "Picked" : "Other";
        f.route.forEach((p, k) => { if (k) stroke(want, f.route[k - 1], p, `Line${name}`); });
        if (f === me) for (const n of f.nades) if (n.from && n.target) stroke(want, n.from, n.target, "Throw");
        dot(f.stops[0], `Point${name}`);
        dot(f.stops[f.stops.length - 1], `Point${name}`);
        for (const n of f.nades) if (n.from && n.target) { dot(n.from, f === me ? "From" : "PointOther"); dot(n.target, `Pop_${n.kind}`); }
    }
    zoneView(me);
    paint(want);
};
/** The column at the left: whose turn it is and what he carries. */
const squadView = () => {
    const me = attackers[pick];
    attackers.forEach((f, i) => {
        mark(`fighter_${f.n}`, "On", i === pick);
        mark(`fighter_${f.n}`, "None", !!fight && !f.up());
        say(`f_${f.n}`, `${f.n} · ${CONFIG.guns[f.kit.gun]?.name ?? "Пистолет"}${fight || !zones[f.zone] ? "" : ` · ${zones[f.zone].name}`}`);
    });
    for (const kind of /** @type {NadeKind[]} */ (Object.keys(CONFIG.nades))) {
        const n = me.nades.find((x) => x.kind === kind && !(fight && x.done)), rule = CONFIG.nades[kind];
        mark(`nade_${kind}`, "None", !n);
        mark(`nade_${kind}`, "On", aiming === kind);
        say(`n_${kind}`, !n ? "нет" : n.time === undefined ? "при встрече" : `взрыв ${clock(n.time + rule.pop)}`);
    }
};
const openPlan = () => {
    endFight();
    show("plan");
    aiming = undefined;
    for (const f of attackers) f.route = routeThrough(f.stops);
    planNades();
    log("plan", { nades: attackers.flatMap((f) => f.nades.map((n) => `${f.name} ${n.kind} ${n.time === undefined ? "-" : n.time.toFixed(1)}`)) });
    placed = false;
    placeSince = time();
    callBots();
    cameraUp();
    planView();
};
/** @param {string} id */
const pressPlan = (id) => {
    const f = attackers[pick], cell = /^c_(\d+)_(\d+)$/.exec(id), who = /^fighter_(\d)$/.exec(id), nade = /^nade_(\w+)$/.exec(id);
    const wasAiming = aiming, way = /^(?:zone|lane)_(\d)$/.exec(id);
    aiming = undefined;
    if (way) sendBy(f, +way[1] - 1);
    else if (cell) {
        const { cols, rows, size } = CONFIG.hud;
        const px = { u: (+cell[1] + 0.5 - cols / 2) * size, v: (+cell[2] + 0.5 - rows / 2) * size }, place = placeAt(px);
        const n = wasAiming && f.nades.find((x) => x.kind === wasAiming);
        if (n) {
            const from = place && throwPlace(f, n.kind, place);
            if (!place || !from) { aiming = wasAiming; planView("Со своего пути боец туда не добросит. Выберите другое место"); return; }
            Object.assign(n, { target: place, moved: true });
        } else {
            if (place) viewTo({ ...place, z: Math.min(eyeOfPlayer.z, CONFIG.view.click) });
            return;
        }
    } else if (who) pick = +who[1] - 1;
    else if (nade) {
        const kind = /** @type {NadeKind} */ (nade[1]);
        if (f.nades.some((n) => n.kind === kind) && wasAiming !== kind) {
            aiming = kind;
            planView(AIM_HINT);
            return;
        }
    } else if (id === "to_buy") { openBuy(); return; }
    else if (id === "start") { startFight(); return; }
    planNades();
    planView();
};
/** While a screen is open the attackers stand at their start and the defence is out of sight. @param {number} now */
const placeTick = (now) => {
    if (placed) return;
    if (bind()) {
        placed = true;
        kickSpares();
        setConvar("bot_stop", "1");
        for (const f of attackers) attempt("place", () => {
            hide(f, false);
            f.pawn?.SetMoveType(CSMoveType.WALK);
            f.pawn?.Teleport({ position: lift(f.stops[0], 2), angles: ZERO_ANG, velocity: ZERO });
        });
        for (const f of defenders) park(f, 4);
        cameraUp(true);
    } else if (now - placeSince > CONFIG.respawnTimeout) { callBots(); placeSince = now; }
};
const ZERO_ANG = { pitch: 0, yaw: 0, roll: 0 };

// ---------- the fight ----------

/** @type {{state:"spawn"|"prepare"|"fight", since:number, ms:number, msMax:number, ticks:number, markAt:number, checkAt:number, left:number, pausedAt?:number}|undefined} */
let fight;
/** @type {any[]} */
let results = [];
let seriesLeft = 0;
let lastTick = 0;
/** Game time spent in pauses. The round's own clock runs without it. */
let lost = 0;
const time = () => Instance.GetGameTime() - lost;

/** Leave the fight's state behind: the plan is again as the player drew it. */
const leaveFight = () => {
    if (fight?.pausedAt) setConvar("host_timescale", 1);
    fight = undefined;
    for (const f of attackers) if (f.planned) { f.nades = f.planned; f.planned = undefined; }
};
const endFight = () => {
    leaveFight();
    setConvar("bot_stop", "1");
    if (bomb?.prop) { const prop = bomb.prop; attempt("remove", () => { if (prop.IsValid()) prop.Remove(); }); }
    bomb = undefined;
    flying = [];
    clouds = [];
};
const startFight = () => {
    endFight();
    for (const f of defenders) f.kit = emptyKit();
    preset(defenders, "full");
    for (const f of attackers) f.route = routeThrough(f.stops);
    planNades();
    for (const f of attackers) { f.planned = f.nades; f.nades = f.nades.map((n) => ({ ...n, done: false })); }
    manual = undefined;
    show("fight");
    say("hint", "");
    callBots();
    fight = { state: "spawn", since: time(), ms: 0, msMax: 0, ticks: 0, markAt: 0, checkAt: 0, left: CONFIG.pause.seconds };
};
const prepare = () => {
    kickSpares();
    deploy();
    info = new Map();
    unchecked = new Set(holds);
    sidePause[TEAM_T] = sidePause[TEAM_CT] = 0;
    bomb = { at: /** @type {Cell} */ (site), planted: false, blastAt: Infinity, work: 0 };
    for (const f of fighters) {
        const pawn = f.pawn;
        if (!pawn) continue;
        f.reset();
        if (f.team === TEAM_T) f.nades = [...f.kit.nades].map((kind) => ({ kind, moved: false, done: false }));
        for (const n of f.nades) n.done = false;
        const look = { ...toAngles(sub(f.route[1] ?? f.watch ?? ZERO, f.route[0])), pitch: 0 };
        attempt("prepare", () => {
            f.hidden = false;
            pawn.SetColor({ r: 255, g: 255, b: 255, a: 255 });
            pawn.Reset(); // full health and ammo
            pawn.SetMoveType(CSMoveType.WALK);
            pawn.Teleport({ position: lift(f.route[0], 2), angles: look, velocity: ZERO });
            pawn.SetEyeAngles(look);
            equip(f);
        });
        f.lastPos = undefined;
        hide(f, f.team === TEAM_T);
    }
    cameraUp();
};
/** @param {number} now @param {"attack"|"defence"} winner @param {string} why */
const finish = (now, winner, why) => {
    if (!fight) return;
    const total = (/** @type {Fighter[]} */ team, /** @type {"kills"|"shots"|"hits"|"thrown"|"stuck"} */ key) => team.reduce((s, f) => s + f.stats[key], 0);
    const left = [attackers, defenders].map((t) => t.filter((f) => f.up()).length);
    const result = {
        winner, why, seconds: +(now - fight.since).toFixed(1), left, kills: [total(attackers, "kills"), total(defenders, "kills")],
        shots: total(fighters, "shots"), hits: total(fighters, "hits"), thrown: [total(attackers, "thrown"), total(defenders, "thrown")], stuck: total(fighters, "stuck"), late: +Math.max(...attackers.map((f) => f.stats.late)).toFixed(1), paused: +(CONFIG.pause.seconds - fight.left).toFixed(1),
        planted: !!bomb?.planted, tickMs: +(fight.ms / Math.max(1, fight.ticks)).toFixed(2), tickMsMax: fight.msMax,
    };
    results.push(result);
    log("result", result);
    save();
    leaveFight();
    setConvar("bot_stop", "1");
    if (--seriesLeft > 0) { startFight(); return; }
    if (seriesLeft === 0) report();
    seriesLeft = 0;
    show("result");
    for (const f of fighters) hide(f, false);
    say("title", winner === "attack" ? "Победа атаки" : "Победа защиты");
    say("hint", `${why} · ${clock(result.seconds)}`);
    for (const f of fighters) {
        say(`r_${f.name}`, `${f.n} · ${CONFIG.guns[f.kit.gun]?.name ?? "Пистолет"} · убийств ${f.stats.kills}`);
        mark(`row_${f.name}`, "Dead", !f.up());
    }
    say("score", `Осталось бойцов: атака ${left[0]}, защита ${left[1]} · гранат брошено ${result.thrown[0] + result.thrown[1]}`);
};
const report = () => {
    const part = results.slice(-seriesSize);
    log("total", {
        rounds: part.length, attack: part.filter((r) => r.winner === "attack").length, defence: part.filter((r) => r.winner === "defence").length,
        planted: part.filter((r) => r.planted).length, stuck: part.reduce((s, r) => s + r.stuck, 0), why: part.map((r) => r.why),
    });
    save();
};
let seriesSize = 0;
/** @param {number} n */
const series = (n) => {
    if (!site) return;
    seriesLeft = seriesSize = Math.max(1, Math.min(CONFIG.seriesMax, n || 5));
    if (!attackers.some((f) => worth(f))) preset(attackers, "full");
    cameraUp();
    startFight();
};
/** @param {number} now */
const fightView = (now) => {
    if (!fight || now < fight.markAt) return;
    fight.markAt = now + CONFIG.markEvery;
    /** @type {Map<string,string>} */
    const want = new Map();
    if (bomb) { const id = spotAt(mapToScreen(bomb.at)); if (id) want.set(id, bomb.planted ? "Bomb" : "Site"); }
    for (const f of fighters) {
        const seen = f.team === TEAM_CT || now - (info.get(f) ?? -99) < CONFIG.seenFor;
        if (f.team === TEAM_T && f.up()) hide(f, !seen);
        const id = f.up() && f.lastPos && seen ? spotAt(mapToScreen(f.lastPos)) : undefined;
        if (id) want.set(id, f.team === TEAM_CT ? "RingA" : "RingB");
    }
    paint(want);
    const t = now - fight.since, men = `${attackers.filter((f) => f.up()).length} : ${defenders.filter((f) => f.up()).length}`;
    const busy = bomb?.man && bomb.work > 0;
    say("title", `${men} · ${bomb?.planted ? `взрыв через ${clock(bomb.blastAt - now)}` : clock(t)}`);
    say("hint", bomb?.planted ? (busy ? "Бомбу обезвреживают" : "Бомба поставлена") : busy ? "Бомбу ставят" : "");
    mark("title", "Alarm", !!bomb?.planted);
    say("rest", `Пауза · ${Math.ceil(fight.left)} с`);
    mark("pause", "None", fight.left <= 0);
    mark("cam_auto", "On", !manual);
};

// ---------- the pause ----------

/** Stop the fight and show the whole map, so that new orders can be given. */
const pauseFight = () => {
    if (fight?.state !== "fight" || fight.pausedAt || fight.left <= 0) return;
    fight.pausedAt = Date.now();
    aiming = undefined;
    for (const f of attackers) f.orders = [];
    if (!attackers[pick].up()) pick = Math.max(0, attackers.findIndex((f) => f.up()));
    setConvar("bot_stop", "1");
    setConvar("host_timescale", CONFIG.pause.timescale);
    cameraUp();
    mark("dialog", "Order", true);
    log("pause", { at: +(time() - fight.since).toFixed(1), left: +fight.left.toFixed(1) });
    orderView();
};
const resumeFight = () => {
    if (!fight?.pausedAt) return;
    fight.left = Math.max(0, fight.left - (Date.now() - fight.pausedAt) / 1000);
    fight.pausedAt = undefined;
    fight.markAt = 0;
    aiming = undefined;
    setConvar("host_timescale", 1);
    setConvar("bot_stop", "0");
    mark("dialog", "Order", false);
    paint(new Map());
    log("resume", { left: +fight.left.toFixed(1), orders: attackers.filter((f) => f.orders.length).map((f) => f.name) });
};
/** While paused everybody stands and the round's clock does not move. */
const pauseTick = () => {
    if (!fight?.pausedAt) return;
    for (const f of fighters) if (f.up()) f.pawn?.Move({ velocity: { x: 0, y: 0, z: f.pawn.GetAbsVelocity().z } });
    const left = fight.left - (Date.now() - fight.pausedAt) / 1000;
    if (left <= 0) { resumeFight(); return; }
    say("title", `Пауза · ${Math.ceil(left)} с`);
};
const ORDER_HINT = "Выберите бойца и нажмите зону или место на карте, куда ему идти. Гранату слева можно бросить в новую цель";
/** @param {string} [text] */
const orderView = (text = ORDER_HINT) => {
    if (!fight) return;
    say("hint", text);
    squadView();
    const me = attackers[pick], now = time();
    /** @type {Map<string,string>} */
    const want = new Map();
    const dot = (/** @type {Vec} */ p, /** @type {string} */ name) => { const id = buttonAt(mapToScreen(p)); if (id) want.set(id, name); };
    if (bomb) dot(bomb.at, bomb.planted ? "Bomb" : "Site");
    for (const f of attackers.filter((a) => a.up() && a.lastPos).sort((a, b) => +(a === me) - +(b === me))) {
        const name = f === me ? "Picked" : "Other", way = [/** @type {Vec} */ (f.lastPos), ...f.route.slice(f.next)];
        way.forEach((p, k) => { if (k) stroke(want, way[k - 1], p, `Line${name}`); });
        if (way.length > 1) dot(way[way.length - 1], `Point${name}`);
        for (const n of f.nades) if (!n.done && n.from && n.target) { if (f === me) stroke(want, n.from, n.target, "Throw"); dot(n.target, `Pop_${n.kind}`); }
    }
    for (const d of defenders) if (d.up() && d.lastPos && now - (info.get(d) ?? -99) < CONFIG.infoFor) dot(d.lastPos, "ManB");
    for (const f of attackers) if (f.up() && f.lastPos) dot(f.lastPos, f === me ? "PointHeld" : "ManA");
    zoneView(me);
    paint(want);
};
/** Lay the ordered way and see from where on it his grenades can still go. @param {Fighter} f */
const obey = (f) => {
    const pos = f.lastPos;
    if (!pos || !fight) return;
    if (bomb?.man === f) assign(undefined, "defuse");
    f.after = f.lost = undefined;
    f.route = [pos, ...routeThrough(f.orders).slice(1)];
    f.next = 1;
    f.slowSince = -1;
    aimOrders(f);
};
/** @param {Fighter} f */
const aimOrders = (f) => {
    const pos = f.lastPos;
    if (!pos || !fight) return;
    const now = time() - fight.since, rest = f.route.slice(f.next);
    for (const n of f.nades) {
        if (n.done || !n.target) continue;
        const place = inReach(f, n.kind, n.target) ? { at: pos, way: 0 } : throwPlace({ route: [pos, ...rest] }, n.kind, n.target);
        n.from = place?.at;
        n.time = place && now + place.way / CONFIG.runSpeed;
    }
};
/** @param {string} id */
const pressOrder = (id) => {
    const f = attackers[pick], cell = /^c_(\d+)_(\d+)$/.exec(id), who = /^fighter_(\d)$/.exec(id), nade = /^nade_(\w+)$/.exec(id), way = /^(?:zone|lane)_(\d)$/.exec(id);
    const wasAiming = aiming;
    aiming = undefined;
    if (id === "resume") { resumeFight(); return; }
    if (who) { if (attackers[+who[1] - 1].up()) pick = +who[1] - 1; }
    else if (!f.up() || !f.lastPos) { orderView("Этот боец убит, выберите другого"); return; }
    else if (nade) {
        const kind = /** @type {NadeKind} */ (nade[1]);
        if (f.nades.some((n) => n.kind === kind && !n.done) && wasAiming !== kind) { aiming = kind; orderView(AIM_HINT); return; }
    } else if (id === "stay" || id === "undo") {
        if (id === "undo" && f.orders.length > 1) f.orders.pop();
        else f.orders = [near(f.lastPos)];
        f.stay = f.orders.length === 1;
        obey(f);
    } else if (way) {
        f.zone = +way[1] - 1;
        f.orders = [near(f.lastPos), ...stopsBy(f, f.zone).slice(1)];
        f.stay = false;
        obey(f);
    } else if (cell) {
        const { cols, rows, size } = CONFIG.hud, place = placeAt({ u: (+cell[1] + 0.5 - cols / 2) * size, v: (+cell[2] + 0.5 - rows / 2) * size });
        const n = wasAiming && f.nades.find((x) => x.kind === wasAiming && !x.done);
        if (n) {
            const old = n.target;
            n.target = place;
            aimOrders(f);
            if (!n.from) { n.target = old; aimOrders(f); aiming = wasAiming; orderView("Со своего пути боец туда не добросит. Выберите другое место"); return; }
        } else {
            const start = f.orders.length ? f.orders : [near(f.lastPos)]; // the first click of a pause replaces the old way
            if (!place || !findPath(start[start.length - 1], place).length) { orderView("Сюда не дойти: кликните по полу"); return; }
            f.orders = [...start, place];
            f.stay = false;
            obey(f);
        }
    }
    orderView();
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
        setConvar("bot_stop", "0");
        return;
    }
    if (fight.pausedAt) { pauseTick(); return; }
    const began = Date.now(), mine = fight;
    nadeTick(now);
    for (const f of fighters) {
        if (!f.dead && !f.pawn?.IsAlive()) f.dead = true;
        if (f.dead) park(f); // warmup brings the dead back: keep them out of this fight
        else think(f, now, dt);
    }
    if (now >= fight.checkAt) { fight.checkAt = now + CONFIG.checkEvery; checkHolds(); }
    follow(now, dt);
    fightView(now);
    const ms = Date.now() - began;
    fight.ms += ms;
    fight.ticks++;
    fight.msMax = Math.max(fight.msMax, ms);
    bombTick(now, dt);
    if (fight !== mine) return;
    if (!attackers.some((f) => f.up())) finish(now, "defence", "Вся атака убита");
    else if (!bomb?.planted && !defenders.some((f) => f.up())) finish(now, "attack", "Вся защита убита");
};

// ---------- commands and the clock ----------

/** @param {string} id */
const press = (id) => {
    log("press", { stage, id });
    if (stage !== "buy" && pressCamera(id)) return;
    if (stage === "buy") pressBuy(id);
    else if (stage === "plan") pressPlan(id);
    else if (stage === "fight") {
        if (fight?.pausedAt) pressOrder(id);
        else if (id === "pause") pauseFight();
        else {
            // A click on the map takes the camera there; "Следить" gives it back
            const cell = /^c_(\d+)_(\d+)$/.exec(id), { cols, rows, size } = CONFIG.hud;
            const at = cell && placeAt({ u: (+cell[1] + 0.5 - cols / 2) * size, v: (+cell[2] + 0.5 - rows / 2) * size });
            if (at) viewTo({ ...at, z: Math.min((manual ?? eyeOfPlayer).z, CONFIG.view.click) });
        }
    } else if (stage === "result") {
        if (id === "again") { for (const f of attackers) { f.kit = emptyKit(); f.nades = []; } openBuy(); }
        if (id === "same") openPlan();
    }
};
/** @param {string} line */
const command = (line) => {
    const [name, arg] = line.trim().replace(/^!/, "").toLowerCase().split(/\s+/);
    if (name === "buy") openBuy();
    else if (name === "go") startFight();
    else if (name === "series") series(+arg);
    else if (name === "press" && arg) press(arg);
    else if (name === "pause") { if (fight?.pausedAt) resumeFight(); else pauseFight(); }
    else if (name === "floor") attempt("floor", () => Instance.SetSaveData(JSON.stringify({ floor: open.map((c) => [c.ix, c.iy, Math.round(c.z)]) })));
    else if (name === "stop") { seriesLeft = 0; endFight(); show("off"); cameraDown(); log("stopped"); }
};

/** The round's clock is the script's own, so the game stays in warmup: outside it the game ends rounds by itself and sends everybody home. */
const keepWarmup = () => {
    if (attempt("warmup", () => GameRules.IsWarmupPeriod()) !== false) return true;
    log("warmup", { started: true });
    attempt("StartWarmup", () => GameRules.StartWarmup());
    return false;
};
let gridAgain = 0;
const tick = () => {
    const real = Instance.GetGameTime(), dt = Math.min(0.1, real - lastTick);
    if (fight?.pausedAt) lost += real - lastTick;
    lastTick = real;
    const now = time();
    if (!site) {
        const pawn = viewers().map((c) => c.GetPlayerPawn()).find((p) => p?.IsAlive());
        if (!pawn || !keepWarmup()) return;
        const spawns = here?.starts ?? Entities.FindByClass("info_player_counterterrorist").map((e) => e.GetAbsOrigin());
        if (!build) {
            build = { next: 0, traces: 0, ticks: 0, ms: 0 };
            const size = CONFIG.cell;
            /** @type {Vec|undefined} */
            let first;
            for (const p of [...spawns, pawn.GetAbsOrigin()]) {
                // Spawn points hang above the floor
                const floor = Instance.TracePlayer({ player: pawn, start: lift(p, 1), end: lift(p, -CONFIG.spawnDrop) });
                first = floor.didHit && !floor.startedInSolid
                    ? tryWalk(pawn, floor.end, { x: Math.round(p.x / size) * size, y: Math.round(p.y / size) * size }) : undefined;
                if (first) break;
            }
            if (!first) { build = undefined; if (now > gridAgain) { gridAgain = now + CONFIG.respawnTimeout; log("grid", { failed: true, spawns }); } return; }
            addCell(first);
        }
        const began = Date.now(), done = growGrid(pawn);
        build.ms += Date.now() - began;
        if (!done) return;
        log("grid", { cells: cells.length, traces: build.traces, ticks: build.ticks, ms: build.ms });
        build = undefined;
        layOut(spawns);
        log("ready", { warmup: attempt("warmup", () => GameRules.IsWarmupPeriod()), ...Object.fromEntries(["sv_cheats", "bot_stop", "bot_difficulty", "host_timescale", "game_type", "game_mode"].map((n) => [n, attempt(n, () => Console.GetConvarString(n))])) });
        save();
        openBuy();
        return;
    }
    if (cameraOn) { holdBody(); keyTick(); }
    if (fight) fightTick(now, dt); else if (stage === "buy" || stage === "plan") placeTick(now);
};

Instance.OnGunFire(({ weapon }) => {
    const f = fight?.state === "fight" ? fighterOf(weapon.GetOwner()) : undefined;
    if (f) f.stats.shots++;
});
Instance.OnPlayerDamage(({ player, attacker }) => {
    const f = fighterOf(attacker), victim = fighterOf(player);
    if (!f || !victim || fight?.state !== "fight") return;
    f.stats.hits++;
    f.hitAt = victim.hitAt = time();
    // Shot from the side or from behind: turn to the shooter
    victim.alert = f.pawn?.GetAbsOrigin();
    victim.alertUntil = time() + CONFIG.alertTime;
});
Instance.OnPlayerKill(({ player, attacker }) => {
    const victim = fighterOf(player), f = fighterOf(attacker);
    if (fight?.state !== "fight" || !victim || victim.dead) return;
    victim.dead = true;
    if (f && f.team !== victim.team) f.stats.kills++;
    log("kill", { who: f?.name, whom: victim.name, at: +(time() - fight.since).toFixed(1) });
});
// Nobody is hurt outside the fight, and the watching player and the dead that warmup brought back never are
Instance.OnModifyPlayerDamage(({ player }) => {
    if (stage === "off") return;
    if (fight?.state !== "fight" || !player.GetPlayerController()?.IsBot() || fighterOf(player)?.dead) return { abort: true };
});
Instance.OnPlayerActivate(({ player }) => { if (!player.IsBot()) attempt("JoinTeam", () => player.JoinTeam(TEAM_CT)); });
Instance.OnCustomHudClicked(({ buttonId }) => { attempt("hud click", () => press(buttonId)); });
Instance.OnPlayerChat(({ text }) => { if (text.trim().startsWith("!")) attempt("chat", () => command(text)); });
attempt("console command", () => Console.RegisterCheatCommand("round", (args) => { attempt("console", () => command(args)); }));
Instance.SetThink(() => {
    Instance.SetNextThink(Instance.GetGameTime()); // first, so that an error in this tick cannot stop the round
    attempt("tick", tick);
});
Instance.SetNextThink(Instance.GetGameTime());
// Endless warmup: the round's clock is the script's own
setConvar("sv_cheats", true);
setConvar("mp_warmup_offline_enabled", true);
setConvar("mp_warmup_pausetimer", 1);
setConvar("mp_ignore_round_win_conditions", 1); // warmup may be over already, and a script may not start it: the game must not end its own round and move everybody home
setConvar("bot_stop", "1");
setConvar("sv_auto_adjust_bot_difficulty", 0);
setConvar("bot_difficulty", 3);
// Bots that the game itself brought in are weak and stay so: ours are added anew
for (const c of bots()) attempt("kick", () => Console.ServerCommand(`bot_kick ${c.GetPlayerName()}`));
setConvar("host_timescale", 1); // a script replaced in a pause must not leave the game creeping
log("loaded", { map: attempt("map", () => Instance.GetMapName()) });
