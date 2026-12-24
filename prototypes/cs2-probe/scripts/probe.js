// PROTOTYPE - NOT FOR PRODUCTION
// Question: can cs_script drive two CS2 bots along set routes and make them shoot each other properly?
// Date: 2026-12-24
//
// Attach this file to a point_script entity. Chat commands (also console: probe <command>):
//   !a / !b          add a point to the attacker's / defender's route where you stand
//   !auto            lay both routes on the open floor around you
//   !clear           forget both routes
//   !go engine       one fight, the bot's own AI aims and shoots, the script only moves it
//   !go script       one fight, the script moves, aims and deals the bullets itself
//   !series          CONFIG.seriesFights fights in each mode, then a table; lays routes itself if there are none
//   !plan            the planning screen: pick a fighter, set its route with the mouse, press Start
//   !stop            stop and give the camera back
// Everything measured goes to the console in lines that start with [PROBE].
import {
    Instance, Console, Entities, CSPlayerPawn, CSDamageTypes, CSGearSlot,
    CSHitGroup, CSMoveType, CSObserverMode, CustomCameraMode, CustomHudLayout,
} from "cs_script/point_script";

/** @typedef {{x:number,y:number,z:number}} Vec */
/** @typedef {{pitch:number,yaw:number,roll:number}} Ang */
/** @typedef {"engine"|"script"} ShootMode */
/** @typedef {"velocity"|"step"} Mover */
/** @typedef {import("cs_script/point_script").CSPlayerController} Controller */
/** @typedef {import("cs_script/point_script").Entity} Ent */

const TEAM_SPECTATOR = 1;
const TEAM_T = 2;
const TEAM_CT = 3;

/** Every tunable number of the trial. Distances in game units, times in seconds, angles in degrees. */
const CONFIG = {
    runSpeed: 215,
    pointReached: 24,
    prepareTime: 1.5,
    fightTimeout: 40,
    respawnTimeout: 4,
    seriesFights: 5,
    // Shooting done by the script
    reaction: 0.3,
    turnRate: 420,
    halfFov: 60,
    fireAngle: 2.5,
    fireInterval: 0.1,
    burst: 4,
    burstPause: 0.35,
    spread: 1.1,
    bulletRange: 8192,
    hitMultiplier: { head: 4, stomach: 1.25, leg: 0.75 },
    /** @type {Record<number, string>} */
    weapon: { [TEAM_T]: "weapon_ak47", [TEAM_CT]: "weapon_m4a1" },
    // If a fighter moves slower than this share of the asked speed for stuckTime, try the other mover
    slowShare: 0.3,
    stuckTime: 0.7,
    stepHeight: 18,
    // Routes laid by !auto: tried from the longest to the shortest, in this many directions
    autoLengths: [700, 550, 450, 350, 250],
    autoTurns: 12,
    autoCentres: [0, 300, 600, 900],
    // Camera
    cameraMinHeight: 500,
    cameraMaxHeight: 3000,
    cameraMargin: 1.25,
    cameraPitch: 89,
    // Planning screen. cols, rows and cell must match make-layout.mjs. Sizes are HUD pixels: the HUD is always 1080 high
    plan: {
        layout: "welcome_layout",
        /** @type {ShootMode} */
        shooting: "engine",
        cols: 96, rows: 54, cell: 20,
        hudHeight: 1080,
        tanHalfFov: 0.75, // CS2 shows 73.7 degrees from top to bottom
        grab: 1.6,        // a click this many cells from a route point picks the point up
        cameraHeight: 700,
        bodyLift: 80,     // the player's own body waits this far above the camera
    },
};

// ---------- math ----------

/** @param {Vec} a @param {Vec} b @returns {Vec} */
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
/** @param {Vec} a @param {Vec} d @param {number} k @returns {Vec} */
const along = (a, d, k) => ({ x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k });
/** @param {Vec} v */
const len2d = (v) => Math.hypot(v.x, v.y);
/** @param {number} a */
const wrap = (a) => ((a + 180) % 360 + 360) % 360 - 180;
/** @param {Vec} d @returns {Ang} */
const toAngles = (d) => ({
    pitch: -Math.atan2(d.z, len2d(d)) * 180 / Math.PI,
    yaw: Math.atan2(d.y, d.x) * 180 / Math.PI,
    roll: 0,
});
/** @param {Ang} a @returns {Vec} */
const toForward = (a) => {
    const p = a.pitch * Math.PI / 180, y = a.yaw * Math.PI / 180;
    return { x: Math.cos(p) * Math.cos(y), y: Math.cos(p) * Math.sin(y), z: -Math.sin(p) };
};
/** Turn from one direction to another by at most `max` degrees. @param {Ang} from @param {Ang} to @param {number} max @returns {Ang} */
const turn = (from, to, max) => {
    const dp = to.pitch - from.pitch, dy = wrap(to.yaw - from.yaw);
    const size = Math.hypot(dp, dy);
    const k = size <= max ? 1 : max / size;
    return { pitch: from.pitch + dp * k, yaw: wrap(from.yaw + dy * k), roll: 0 };
};
/** @param {Ang} a @param {Ang} b */
const angleBetween = (a, b) => Math.hypot(a.pitch - b.pitch, wrap(a.yaw - b.yaw));
/** Distance on the ground from a point to a segment. @param {Vec} p @param {Vec} a @param {Vec} b */
const distToSegment = (p, a, b) => {
    const abx = b.x - a.x, aby = b.y - a.y, l2 = abx * abx + aby * aby;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2));
    return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t);
};

// ---------- log ----------

/** Last log lines, also written to the addon's save file so that they can be read outside the game. @type {string[]} */
const history = [];
/** @param {string} event @param {object} [data] */
const log = (event, data) => {
    const line = `[PROBE] ${event} ${data ? JSON.stringify(data) : ""}`;
    Console.Log(line);
    history.push(line);
    if (history.length > 400) history.shift();
};
/** @type {Set<string>} */
const seenErrors = new Set();
/** Run one engine call; an error is logged once and does not stop the trial. @template T @param {string} name @param {() => T} fn @returns {T|undefined} */
const attempt = (name, fn) => {
    try {
        return fn();
    } catch (e) {
        const text = `${name}: ${e}`;
        if (!seenErrors.has(text)) { seenErrors.add(text); log("error", { text }); }
        return undefined;
    }
};
/** @param {string} text */
const say = (text) => {
    log("say", { text });
    attempt("DebugScreenText", () => Instance.DebugScreenText({ text, x: 40, y: 200, duration: 6, color: { r: 255, g: 220, b: 90 } }));
};

// ---------- fighters ----------

const emptyStats = () => ({
    shots: 0, hits: 0, heads: 0, damage: 0, firstShot: -1, finished: false,
    deviationMax: 0, askedDistance: 0, walked: 0, moverSwitched: false,
});

class Fighter {
    next = 1;
    seenAt = -1;
    shotAt = -1;
    burstLeft = CONFIG.burst;
    slowSince = -1;
    /** @type {Vec|undefined} */
    lastPos = undefined;
    stats = emptyStats();

    /** @param {string} name @param {number} team @param {Vec[]} route */
    constructor(name, team, route) {
        this.name = name;
        this.team = team;
        this.route = route;
        /** @type {Mover} */
        this.mover = "velocity";
        /** @type {CSPlayerPawn|undefined} */
        this.pawn = undefined;
    }

    /** Forget the last fight. */
    reset() {
        this.next = 1;
        this.seenAt = -1;
        this.shotAt = -1;
        this.burstLeft = CONFIG.burst;
        this.slowSince = -1;
        this.lastPos = undefined;
        this.stats = emptyStats();
    }

    /** Pick up the bot that plays this side now. */
    bind() {
        const bot = Instance.GetAllPlayerControllers()
            .find((c) => c.IsConnected() && c.IsBot() && c.GetTeamNumber() === this.team);
        const pawn = this.pawn = bot?.GetPlayerPawn();
        if (pawn && !pawn.IsAlive()) attempt("Reset", () => pawn.Reset());
        return this.alive();
    }

    alive() {
        return !!this.pawn && this.pawn.IsValid() && this.pawn.IsAlive();
    }
}

/** @type {{a:Vec[], b:Vec[]}} */
let routes = { a: [], b: [] };
/** @type {Fighter[]} */
let fighters = [];
/** @type {{mode:ShootMode, state:"spawn"|"prepare"|"fight", since:number}|undefined} */
let fight;
/** @type {ShootMode[]} */
let queue = [];
/** @type {object[]} */
let results = [];
let lastTick = 0;

/** @param {Fighter} f @param {Fighter} enemy */
const canSee = (f, enemy) => {
    const me = f.pawn, other = enemy.pawn;
    if (!me || !other || !enemy.alive()) return false;
    const eye = me.GetEyePosition(), target = other.GetEyePosition();
    if (angleBetween(me.GetEyeAngles(), toAngles(sub(target, eye))) > CONFIG.halfFov) return false;
    return !Instance.TraceLine({ start: eye, end: target, ignoreEntity: [me, other] }).didHit;
};

/** Move with a player-sized trace, climbing small steps. Used when the engine ignores our velocity.
 *  @param {CSPlayerPawn} pawn @param {Vec} velocity @param {number} dt */
const stepMove = (pawn, velocity, dt) => {
    const start = pawn.GetAbsOrigin();
    const up = { x: start.x, y: start.y, z: start.z + CONFIG.stepHeight };
    const lifted = Instance.TracePlayer({ player: pawn, start, end: up }).end;
    const ahead = Instance.TracePlayer({ player: pawn, start: lifted, end: along(lifted, { ...velocity, z: 0 }, dt) }).end;
    const down = { x: ahead.x, y: ahead.y, z: ahead.z - CONFIG.stepHeight * 2 };
    const landed = Instance.TracePlayer({ player: pawn, start: ahead, end: down }).end;
    pawn.Move({ position: landed, velocity });
};

/** Keep the fighter on its route for one tick. @param {Fighter} f @param {number} now @param {number} dt @param {boolean} hold */
const walk = (f, now, dt, hold) => {
    const pawn = f.pawn;
    if (!pawn) return;
    const pos = pawn.GetAbsOrigin(), fall = pawn.GetAbsVelocity().z, st = f.stats;
    if (f.lastPos) st.walked += len2d(sub(pos, f.lastPos));
    while (f.next < f.route.length && len2d(sub(f.route[f.next], pos)) < CONFIG.pointReached) f.next++;
    st.finished = f.next >= f.route.length;
    if (!st.finished) st.deviationMax = Math.max(st.deviationMax, distToSegment(pos, f.route[f.next - 1], f.route[f.next]));

    if (hold || st.finished) {
        f.slowSince = -1;
        f.lastPos = pos;
        pawn.Move({ velocity: { x: 0, y: 0, z: fall } });
        return;
    }
    const d = sub(f.route[f.next], pos), l = len2d(d);
    const velocity = { x: d.x / l * CONFIG.runSpeed, y: d.y / l * CONFIG.runSpeed, z: fall };
    st.askedDistance += CONFIG.runSpeed * dt;

    // Did the last tick really move us?
    const real = f.lastPos && dt > 0 ? len2d(sub(pos, f.lastPos)) / dt : CONFIG.runSpeed;
    if (real >= CONFIG.runSpeed * CONFIG.slowShare) f.slowSince = -1;
    else if (f.slowSince < 0) f.slowSince = now;
    else if (now - f.slowSince > CONFIG.stuckTime && !st.moverSwitched) {
        f.mover = f.mover === "velocity" ? "step" : "velocity";
        st.moverSwitched = true;
        f.slowSince = -1;
        log("mover", { fighter: f.name, now: f.mover, at: pos });
    }
    f.lastPos = pos;
    if (f.mover === "velocity") pawn.Move({ velocity });
    else stepMove(pawn, velocity, dt);
};

/** @param {CSHitGroup} group */
const multiplier = (group) => {
    if (group === CSHitGroup.HEAD) return CONFIG.hitMultiplier.head;
    if (group === CSHitGroup.STOMACH) return CONFIG.hitMultiplier.stomach;
    if (group === CSHitGroup.LEFTLEG || group === CSHitGroup.RIGHTLEG) return CONFIG.hitMultiplier.leg;
    return 1;
};

/** One bullet made by the script. @param {Fighter} f @param {Fighter} enemy @param {number} now */
const shoot = (f, enemy, now) => {
    const pawn = f.pawn;
    if (!pawn || !enemy.pawn) return;
    const weapon = pawn.FindWeaponBySlot(CSGearSlot.RIFLE), data = weapon?.GetData();
    const eye = pawn.GetEyePosition(), aim = pawn.GetEyeAngles();
    const r = CONFIG.spread * Math.sqrt(Math.random()), t = Math.random() * 2 * Math.PI;
    const dir = toForward({ pitch: aim.pitch + r * Math.sin(t), yaw: aim.yaw + r * Math.cos(t), roll: 0 });
    const end = along(eye, dir, CONFIG.bulletRange);
    const hits = Instance.TraceBullet({
        start: eye, end, shooter: pawn,
        damage: data?.GetDamage(), rangeModifier: data?.GetRangeModifier(), penetration: data?.GetPenetration(),
    });
    noteShot(f, now);
    const hit = hits.find((h) => h.hitEntity === enemy.pawn);
    attempt("DebugLine", () => Instance.DebugLine({ start: eye, end: hits[0]?.position ?? end, duration: 0.08, color: { r: 255, g: 230, b: 120 } }));
    if (!hit) return;
    const head = hit.hitGroup === CSHitGroup.HEAD;
    enemy.pawn.TakeDamage({
        damage: hit.damage * multiplier(hit.hitGroup),
        damageTypes: head ? CSDamageTypes.BULLET | CSDamageTypes.HEADSHOT : CSDamageTypes.BULLET,
        attacker: pawn, inflictor: pawn, weapon,
    });
};

/** @param {Fighter} f @param {number} now */
const noteShot = (f, now) => {
    if (f.stats.firstShot < 0 && fight) f.stats.firstShot = +(now - fight.since).toFixed(2);
    f.stats.shots++;
};

/** One tick of one fighter. @param {Fighter} f @param {Fighter} enemy @param {number} now @param {number} dt @param {ShootMode} mode */
const think = (f, enemy, now, dt, mode) => {
    if (!f.alive() || !f.pawn) return;
    const sees = canSee(f, enemy);
    if (!sees) { f.seenAt = -1; f.burstLeft = CONFIG.burst; } else if (f.seenAt < 0) f.seenAt = now;
    const reacted = sees && now - f.seenAt >= CONFIG.reaction;
    walk(f, now, dt, reacted);

    const eyes = f.pawn.GetEyeAngles();
    if (!reacted) {
        const goal = f.route[Math.min(f.next, f.route.length - 1)];
        const d = sub(goal, f.pawn.GetAbsOrigin());
        if (len2d(d) > 1) f.pawn.SetEyeAngles(turn(eyes, { ...toAngles(d), pitch: 0 }, CONFIG.turnRate * dt));
        return;
    }
    if (mode === "engine" || !enemy.pawn) return; // the bot's own AI aims and fires from here
    const want = toAngles(sub(enemy.pawn.GetEyePosition(), f.pawn.GetEyePosition()));
    const aim = turn(eyes, want, CONFIG.turnRate * dt);
    f.pawn.SetEyeAngles(aim);
    if (angleBetween(aim, want) > CONFIG.fireAngle || now < f.shotAt) return;
    shoot(f, enemy, now);
    f.burstLeft--;
    f.shotAt = now + (f.burstLeft > 0 ? CONFIG.fireInterval : CONFIG.burstPause);
    if (f.burstLeft <= 0) f.burstLeft = CONFIG.burst;
};

// ---------- camera ----------

const viewers = () => Instance.GetAllPlayerControllers().filter((c) => c.IsConnected() && !c.IsBot());

/** Hang the camera over both routes and lift the player's body out of the fight. */
const cameraUp = () => {
    const all = [...routes.a, ...routes.b];
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: Math.max(...all.map((p) => p.z)) + 64 };
    const half = Math.max((maxY - minY) / 2, (maxX - minX) / 2 * 16 / 9) * CONFIG.cameraMargin;
    const height = Math.max(CONFIG.cameraMinHeight, Math.min(CONFIG.cameraMaxHeight, half));
    const roof = Instance.TraceSphere({ start: centre, end: { ...centre, z: centre.z + height }, radius: 16, ignorePlayers: true });
    const position = plan?.camera ?? roof.end;
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn(), eye = c.GetObserverPawn(), angles = { pitch: CONFIG.cameraPitch, yaw: 0, roll: 0 };
        if (!pawn?.IsAlive()) {
            if (!eye) { log("camera", { ok: false, why: "no living player and no observer" }); continue; }
            attempt("observer", () => {
                eye.SetObserverMode(CSObserverMode.ROAMING);
                eye.Teleport({ position, angles, velocity: { x: 0, y: 0, z: 0 } });
                eye.SetEyeAngles(angles);
                log("camera", { ok: true, observer: true, position, ceiling: roof.didHit });
            });
            continue;
        }
        attempt("camera", () => {
            pawn.SetMoveType(CSMoveType.NONE);
            pawn.Teleport({ position: along(position, { x: 0, y: 0, z: 1 }, plan ? CONFIG.plan.bodyLift : 0), velocity: { x: 0, y: 0, z: 0 } });
            const camera = pawn.GetCustomCamera();
            camera.SetMode(CustomCameraMode.CONTROLLED);
            camera.Teleport({ position, angles });
            log("camera", { ok: true, position, ceiling: roof.didHit });
        });
    }
};

const cameraDown = () => {
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (!pawn?.IsAlive()) continue;
        attempt("camera off", () => {
            pawn.GetCustomCamera().SetMode(CustomCameraMode.DISABLED);
            pawn.SetMoveType(CSMoveType.WALK);
            if (routes.a[0]) pawn.Teleport({ position: routes.a[0] });
        });
    }
};

// ---------- fights ----------

/** @param {string} name @param {number|string|boolean} value */
const setConvar = (name, value) => {
    const before = attempt(name, () => Console.GetConvarString(name));
    if (before === undefined) { log("convar", { name, exists: false }); return; }
    attempt(name, () => Console.SetConvar(name, value));
    const after = attempt(name, () => Console.GetConvarString(name));
    log("convar", { name, before, asked: value, after });
};

const botTeams = () => Instance.GetAllPlayerControllers().filter((c) => c.IsConnected() && c.IsBot()).map((c) => c.GetTeamNumber());

const setupServer = () => {
    setConvar("mp_autoteambalance", 0);
    setConvar("mp_limitteams", 0);
    // The example map has one spawn point a side. Without this the game answers "Team is full" to the second bot
    setConvar("mp_randomspawn", 1);
    setConvar("bot_difficulty", 3);
    setConvar("bot_quota_mode", "normal");
    setConvar("bot_ignore_players", 1);
    const teams = botTeams();
    log("bots", { teams });
    // bot_add raises the quota by itself. A quota above what is there now would bring a third bot
    setConvar("bot_quota", teams.length);
    if (!teams.includes(TEAM_CT)) attempt("bot_add_ct", () => Console.ServerCommand("bot_add_ct"));
    if (!teams.includes(TEAM_T)) attempt("bot_add_t", () => Console.ServerCommand("bot_add_t"));
};

/** @param {ShootMode[]} modes */
const start = (modes) => {
    loadRoutesFromMap();
    if (!routes.a.length && !routes.b.length) autoRoutes();
    if (routes.a.length < 2 || routes.b.length < 2) {
        say(`Нужно минимум по 2 точки: A ${routes.a.length}, B ${routes.b.length}. Встаньте на место и напишите !a или !b`);
        return;
    }
    stop();
    results = [];
    queue = [...modes];
    // The example map has one spawn point a side, so the player gives the place up to a bot and watches
    // On the planning screen the player stays alive: only a living player can use the mouse there
    if (!plan) for (const c of viewers()) if (c.GetTeamNumber() !== TEAM_SPECTATOR) attempt("JoinTeam", () => c.JoinTeam(TEAM_SPECTATOR));
    fighters = [new Fighter("A", TEAM_CT, routes.a), new Fighter("B", TEAM_T, routes.b)];
    setupServer();
    nextFight();
};

const nextFight = () => {
    const mode = queue.shift();
    if (!mode) {
        report();
        if (plan) { fight = undefined; setConvar("bot_stop", "1"); showPlan(); } else stop();
        return;
    }
    fight = { mode, state: "spawn", since: Instance.GetGameTime() };
    setConvar("bot_stop", "1");
};

const stop = () => {
    const running = !!fight;
    fight = undefined;
    queue = [];
    if (running) { setConvar("bot_stop", "1"); if (!plan) cameraDown(); }
};

/** Put both fighters at the start of their routes. */
const prepare = () => {
    for (const f of fighters) {
        const pawn = f.pawn;
        if (!pawn) continue;
        f.reset();
        attempt("Reset", () => pawn.Reset()); // full health and ammo
        const look = { ...toAngles(sub(f.route[1], f.route[0])), pitch: 0 };
        pawn.Teleport({ position: f.route[0], angles: look, velocity: { x: 0, y: 0, z: 0 } });
        pawn.SetEyeAngles(look);
        attempt("weapon", () => {
            pawn.SetArmor(100);
            pawn.SetHasHelmet(true);
            const old = pawn.FindWeaponBySlot(CSGearSlot.RIFLE);
            if (old) pawn.DestroyWeapon(old);
            pawn.GiveNamedItem(CONFIG.weapon[f.team], true);
        });
    }
    cameraUp();
};

/** @param {number} now @param {string} why */
const finish = (now, why) => {
    if (!fight) return;
    const result = {
        mode: fight.mode, bots: botTeams().length, why, seconds: +(now - fight.since).toFixed(1),
        winner: fighters.filter((f) => f.alive()).map((f) => f.name).join("+") || "none",
        fighters: Object.fromEntries(fighters.map((f) => [f.name, {
            ...f.stats, mover: f.mover,
            deviationMax: Math.round(f.stats.deviationMax),
            askedDistance: Math.round(f.stats.askedDistance), walked: Math.round(f.stats.walked),
        }])),
    };
    results.push(result);
    log("fight", result);
    save();
    nextFight();
};

const report = () => {
    for (const mode of /** @type {ShootMode[]} */ (["engine", "script"])) {
        const list = /** @type {any[]} */ (results).filter((r) => r.mode === mode);
        if (!list.length) continue;
        const each = list.flatMap((r) => Object.values(r.fighters));
        const sum = (/** @type {string} */ key) => each.reduce((s, f) => s + f[key], 0);
        const row = {
            mode, fights: list.length, kills: list.filter((r) => r.why === "kill").length,
            timeouts: list.filter((r) => r.why === "timeout").length,
            shots: sum("shots"), hits: sum("hits"), heads: sum("heads"), damage: Math.round(sum("damage")),
            deviationMax: Math.max(...each.map((f) => f.deviationMax)),
            walkedShare: +(sum("walked") / Math.max(1, sum("askedDistance"))).toFixed(2),
            stepMover: each.filter((f) => f.mover === "step").length,
        };
        log("total", row);
        say(`${mode}: боёв ${row.fights}, убийств ${row.kills}, выстрелов ${row.shots}, попаданий ${row.hits}, уход с маршрута ${row.deviationMax}`);
    }
    log("done");
    save();
};

const tick = () => {
    const now = Instance.GetGameTime(), dt = Math.min(0.1, now - lastTick);
    lastTick = now;
    if (plan) holdBody();
    if (!fight) { if (plan) planTick(now); return; }
    if (fight.state === "spawn") {
        const ready = fighters.map((f) => f.bind()).every(Boolean);
        if (ready) {
            prepare();
            fight.state = "prepare";
            fight.since = now;
        } else if (now - fight.since > CONFIG.respawnTimeout) {
            log("respawn", { note: "bots are missing or dead, restarting the round", alive: fighters.map((f) => f.alive()) });
            attempt("restart", () => Console.ServerCommand("mp_restartgame 1"));
            attempt("setup", setupServer);
            fight.since = now;
        }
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
    if (fighters.some((f) => !f.alive())) { finish(now, "kill"); return; }
    if (now - fight.since > CONFIG.fightTimeout) { finish(now, "timeout"); return; }
    const [a, b] = fighters, mode = fight.mode;
    think(a, b, now, dt, mode);
    think(b, a, now, dt, mode);
};

// ---------- planning screen ----------

/** @typedef {{u:number, v:number}} Px HUD pixels from the middle of the screen, v grows downwards */
/** @type {{camera:Vec, side:"a"|"b", placed:boolean, since:number, held:number, marks:Map<string,string>}|undefined} */
let plan;

/** The camera's own directions and how many units one HUD pixel covers at distance 1. */
const lens = () => {
    const pitch = CONFIG.cameraPitch, half = CONFIG.plan.hudHeight / 2;
    return {
        ahead: toForward({ pitch, yaw: 0, roll: 0 }),
        up: toForward({ pitch: pitch - 90, yaw: 0, roll: 0 }),
        right: { x: 0, y: -1, z: 0 },
        perPx: CONFIG.plan.tanHalfFov / half,
    };
};
/** Where a point of the screen lies on the map. @param {Px} px @returns {Vec|undefined} */
const screenToMap = (px) => {
    if (!plan) return undefined;
    const { ahead, up, right, perPx } = lens();
    const dir = along(along(ahead, right, px.u * perPx), up, -px.v * perPx);
    const hit = Instance.TraceLine({ start: plan.camera, end: along(plan.camera, dir, CONFIG.bulletRange), ignorePlayers: true });
    return hit.didHit ? hit.end : undefined;
};
/** @param {Vec} p @returns {Px} */
const mapToScreen = (p) => {
    const { ahead, up, right, perPx } = lens(), d = sub(p, plan?.camera ?? p);
    const dot = (/** @type {Vec} */ a) => a.x * d.x + a.y * d.y + a.z * d.z;
    const far = Math.max(1, dot(ahead)) * perPx;
    return { u: dot(right) / far, v: -dot(up) / far };
};
/** @param {Px} px */
const cellOf = (px) => {
    const { cols, rows, cell } = CONFIG.plan;
    const c = Math.floor(px.u / cell + cols / 2), r = Math.floor(px.v / cell + rows / 2);
    return c >= 0 && c < cols && r >= 0 && r < rows ? `c_${c}_${r}` : undefined;
};

const layout = () => {
    const e = Entities.FindByName(CONFIG.plan.layout)[0];
    return e instanceof CustomHudLayout ? e : undefined;
};
/** @param {string} text */
const hint = (text) => attempt("hint", () => layout()?.SetDialogVariableString("hint", "hint", text));

/** Can the picked fighter walk straight between two points? @param {Vec|undefined} from @param {Vec|undefined} to */
const walkable = (from, to) => {
    const pawn = fighters[plan?.side === "b" ? 1 : 0]?.pawn, lift = CONFIG.stepHeight;
    if (!from || !to || !pawn) return true;
    return !Instance.TracePlayer({ player: pawn, start: { ...from, z: from.z + lift }, end: { ...to, z: to.z + lift } }).didHit;
};

/** A click on the map: pick up a route point, put the held one down, or add a new one at the end. @param {Px} px */
const clickMap = (px) => {
    const point = screenToMap(px);
    if (!plan || !point) return;
    const route = routes[plan.side], { cell, grab } = CONFIG.plan;
    if (!plan.held) {
        const near = route.findIndex((p, i) => {
            const at = mapToScreen(p);
            return i > 0 && Math.hypot(at.u - px.u, at.v - px.v) <= cell * grab;
        });
        if (near > 0) { plan.held = near; refreshPlan("Точка взята. Кликните, куда её перенести"); return; }
    }
    const i = plan.held || route.length;
    if (!walkable(route[i - 1], point) || !walkable(point, route[i + 1])) { refreshPlan("Там стена: по прямой не пройти"); return; }
    route[i] = point;
    plan.held = 0;
    refreshPlan();
};

/** Show both routes as dots in the cells they cross. */
const paint = () => {
    const hud = layout();
    if (!plan || !hud) return;
    /** @type {Map<string,string>} */
    const want = new Map();
    for (const side of /** @type {("a"|"b")[]} */ (["a", "b"])) {
        const route = routes[side], name = side.toUpperCase();
        route.forEach((p, i) => {
            const to = mapToScreen(p), from = i ? mapToScreen(route[i - 1]) : to;
            const n = Math.max(1, Math.ceil(Math.hypot(to.u - from.u, to.v - from.v) / CONFIG.plan.cell));
            for (let k = 0; k <= n; k++) {
                const id = cellOf({ u: from.u + (to.u - from.u) * k / n, v: from.v + (to.v - from.v) * k / n });
                if (id && !(want.get(id) ?? "Line").startsWith("Point")) want.set(id, `Line${name}`);
            }
        });
        route.forEach((p, i) => {
            const id = cellOf(mapToScreen(p));
            if (id) want.set(id, plan?.held && plan.held === i && plan.side === side ? "PointHeld" : `Point${name}`);
        });
    }
    for (const [id, name] of plan.marks) if (want.get(id) !== name) attempt("unmark", () => hud.SetHasClass(id, name, false));
    for (const [id, name] of want) if (plan.marks.get(id) !== name) attempt("mark", () => hud.SetHasClass(id, name, true));
    plan.marks = want;
};

/** @param {string} [text] */
const refreshPlan = (text = "Выберите бойца и кликайте по карте, куда ему идти. Клик по точке берёт её для переноса") => {
    const hud = layout(), p = plan;
    if (!p || !hud) return;
    attempt("buttons", () => {
        hud.SetHasClass("fighter_a", "On", p.side === "a");
        hud.SetHasClass("fighter_b", "On", p.side === "b");
        // While the mouse is captured the game shows an arrow and tells us which button was clicked
        for (const c of viewers()) hud.SetInputCaptureEnabled(c.GetPlayerSlot(), true);
    });
    hint(text);
    paint();
};

const openPlan = () => {
    stop();
    loadRoutesFromMap();
    if (routes.a.length < 2 || routes.b.length < 2) autoRoutes();
    if (!routes.a.length || !routes.b.length) return;
    const hud = layout();
    log("plan", { layout: !!hud });
    if (!hud) { say("На карте нет слоя интерфейса"); return; }
    for (const c of viewers()) {
        const pawn = c.GetPlayerPawn();
        if (c.GetTeamNumber() !== TEAM_CT) attempt("JoinTeam", () => c.JoinTeam(TEAM_CT));
        if (pawn && !pawn.IsAlive()) attempt("Reset", () => pawn.Reset());
    }
    const all = [...routes.a, ...routes.b];
    const mid = (/** @type {"x"|"y"} */ k) => (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
    const camera = { x: mid("x"), y: mid("y"), z: all[0].z + CONFIG.plan.cameraHeight };
    // Plan from the starting places on
    routes = { a: [routes.a[0]], b: [routes.b[0]] };
    plan = { camera, side: "a", placed: false, since: Instance.GetGameTime(), held: 0, marks: new Map() };
    fighters = [new Fighter("A", TEAM_CT, routes.a), new Fighter("B", TEAM_T, routes.b)];
    setupServer();
    showPlan();
};

/** Bring the screen up: at the start and again after every fight. */
const showPlan = () => {
    if (!plan) return;
    plan.placed = false;
    plan.since = Instance.GetGameTime();
    setConvar("bot_stop", "1");
    attempt("show", () => layout()?.SetHasClass("dialog", "Dismissed", false));
    refreshPlan();
};

const hidePlan = () => {
    attempt("hide", () => {
        const hud = layout();
        hud?.SetHasClass("dialog", "Dismissed", true);
        for (const c of viewers()) hud?.SetInputCaptureEnabled(c.GetPlayerSlot(), false);
    });
};

const closePlan = () => {
    if (!plan) return;
    hidePlan();
    attempt("reset hud", () => layout()?.Reset());
    plan = undefined;
    cameraDown();
};

/** @param {string} id */
const press = (id) => {
    if (!plan || fight) return;
    const route = routes[plan.side], cell = /^c_(\d+)_(\d+)$/.exec(id);
    if (cell) {
        const { cols, rows, cell: size } = CONFIG.plan;
        clickMap({ u: (+cell[1] + 0.5 - cols / 2) * size, v: (+cell[2] + 0.5 - rows / 2) * size });
        log("click", { id, side: plan.side, held: plan.held, points: route.length, last: route[route.length - 1] });
        return;
    }
    plan.held = 0;
    log("press", { id });
    if (id === "fighter_a") plan.side = "a";
    else if (id === "fighter_b") plan.side = "b";
    else if (id === "undo") { if (route.length > 1) route.pop(); }
    else if (id === "clear") route.length = 1;
    else if (id === "start") {
        if (routes.a.length < 2 || routes.b.length < 2) { hint("Сначала дайте маршрут обоим бойцам"); return; }
        save();
        hidePlan();
        start([CONFIG.plan.shooting]);
        return;
    }
    refreshPlan();
};

/** The player's own body falls back to the floor and stands among the fighters: keep it above the camera. */
const holdBody = () => {
    const pawn = viewers()[0]?.GetPlayerPawn();
    if (!plan?.placed || !pawn?.IsAlive()) return;
    const place = { ...plan.camera, z: plan.camera.z + CONFIG.plan.bodyLift };
    if (Math.abs(pawn.GetAbsOrigin().z - place.z) < 16) return;
    attempt("hold", () => {
        pawn.SetMoveType(CSMoveType.NONE);
        pawn.Teleport({ position: place, velocity: { x: 0, y: 0, z: 0 } });
    });
};

/** The game sometimes adds a bot of its own while the player holds a place in a team. */
const kickSpares = () => {
    for (const c of Instance.GetAllPlayerControllers()) {
        if (!c.IsConnected() || !c.IsBot() || fighters.some((f) => f.pawn === c.GetPlayerPawn())) continue;
        log("spare", { name: c.GetPlayerName(), team: c.GetTeamNumber() });
        attempt("kick", () => Console.ServerCommand(`bot_kick ${c.GetPlayerName()}`));
    }
};

/** @param {number} now */
const planTick = (now) => {
    if (plan && !plan.placed) {
        const ready = fighters.map((f) => f.bind()).every(Boolean);
        if (ready) {
            for (const f of fighters) {
                f.pawn?.Teleport({ position: f.route[0], velocity: { x: 0, y: 0, z: 0 } });
            }
            cameraUp();
            refreshPlan();
            plan.placed = true;
            kickSpares();
        } else if (now - plan.since > CONFIG.respawnTimeout) { setupServer(); plan.since = now; }
    }
};

// ---------- routes and commands ----------

/** A map can carry the routes itself, as entities named route_a_1, route_a_2, route_b_1 and so on. */
const loadRoutesFromMap = () => {
    for (const side of /** @type {("a"|"b")[]} */ (["a", "b"])) {
        /** @type {Vec[]} */
        const points = [];
        for (let i = 1; ; i++) {
            const e = Entities.FindByName(`route_${side}_${i}`)[0];
            if (!e) break;
            points.push(e.GetAbsOrigin());
        }
        if (points.length >= 2) routes[side] = points;
    }
};

/** Two mirrored routes around the player or the nearest open spot: forward, then in towards each other. The fighters start back to back
 *  with their first corner, so they meet only after the turn. */
const autoRoutes = () => {
    const pawn = [...viewers(), ...Instance.GetAllPlayerControllers()].map((c) => c.GetPlayerPawn()).find((p) => p?.IsAlive());
    if (!pawn?.IsAlive()) { log("auto", { failed: true, why: "no living player" }); return; }
    const feet = pawn.GetAbsOrigin(), lift = CONFIG.stepHeight;
    const from = { ...feet, z: feet.z + lift };
    /** @param {Vec} a @param {Vec} b */
    const clear = (a, b) => !Instance.TracePlayer({ player: pawn, start: a, end: b }).didHit;
    /** @param {number} i */
    const heading = (i) => toForward({ pitch: 0, yaw: i * 360 / CONFIG.autoTurns, roll: 0 });
    /** @type {Vec[]} */
    const centres = [];
    for (const far of CONFIG.autoCentres) {
        for (let i = 0; i < (far ? CONFIG.autoTurns : 1); i++) {
            const c = along(from, heading(i), far);
            if (!far || clear(from, c)) centres.push(c);
        }
    }
    for (const size of CONFIG.autoLengths) for (const centre of centres) for (let i = 0; i < CONFIG.autoTurns; i++) {
        const f = heading(i), side = { x: -f.y, y: f.x, z: 0 };
        /** @param {number} s @returns {Vec[]} */
        const path = (s) => {
            const start = along(along(centre, side, s * size), f, -size / 2);
            const corner = along(start, f, size);
            return [start, corner, along(corner, side, -s * size * 0.6)];
        };
        const a = path(1), b = path(-1);
        const open = [a, b].every((r) => clear(centre, r[0]) && clear(r[0], r[1]) && clear(r[1], r[2])
            // there must be a floor under every point
            && r.every((p) => !clear(p, { ...p, z: p.z - lift * 3 })));
        if (!open) continue;
        /** @param {Vec[]} r */
        const ground = (r) => r.map((p) => ({ ...p, z: feet.z }));
        routes = { a: ground(a), b: ground(b) };
        save();
        log("auto", { size, routes });
        return;
    }
    log("auto", { failed: true, feet, centres: centres.length });
    say("Здесь тесно для маршрутов. Встаньте на открытое место и повторите");
};

const save = () => attempt("save", () => Instance.SetSaveData(JSON.stringify({ ...routes, log: history })));
const readRoutes = () => attempt("load", () => {
    const text = Instance.GetSaveData();
    const saved = text ? JSON.parse(text) : undefined;
    if (Array.isArray(saved?.a) && Array.isArray(saved?.b)) routes = { a: saved.a, b: saved.b };
});

/** @param {string} line @param {Controller} [who] */
const command = (line, who) => {
    const [name, arg] = line.trim().replace(/^!/, "").toLowerCase().split(/\s+/);
    const player = who ?? viewers()[0];
    if (name === "a" || name === "b") {
        const pawn = player?.GetPlayerPawn();
        if (!pawn) return;
        routes[name].push(pawn.GetAbsOrigin());
        save();
        say(`Маршрут ${name.toUpperCase()}: точек ${routes[name].length}`);
    } else if (name === "auto") {
        stop();
        routes = { a: [], b: [] };
        autoRoutes();
    } else if (name === "clear") {
        stop();
        routes = { a: [], b: [] };
        save();
        say("Маршруты стёрты");
    } else if (name === "go") {
        start([arg === "script" ? "script" : "engine"]);
    } else if (name === "series") {
        const n = CONFIG.seriesFights;
        start([...Array(n).fill("engine"), ...Array(n).fill("script")]);
    } else if (name === "plan") {
        openPlan();
    } else if (name === "press" && arg) {
        press(arg);
    } else if (name === "stop") {
        stop();
        closePlan();
        say("Остановлено");
    }
};

/** @param {Ent|undefined} e */
const fighterOf = (e) => (e ? fighters.find((f) => f.pawn === e) : undefined);

Instance.OnGunFire(({ weapon }) => {
    if (fight?.state !== "fight") return;
    const f = fighterOf(weapon.GetOwner());
    if (f) noteShot(f, Instance.GetGameTime());
});
Instance.OnPlayerDamage(({ player, attacker, damage, hitGroup, damageTypes }) => {
    const f = fighterOf(attacker), victim = fighterOf(player);
    if (!f || !victim || fight?.state !== "fight") return;
    f.stats.hits++;
    f.stats.damage += damage;
    if (hitGroup === CSHitGroup.HEAD || damageTypes & CSDamageTypes.HEADSHOT) f.stats.heads++;
});
// The player watches from the attackers' side
Instance.OnPlayerActivate(({ player }) => {
    if (!player.IsBot()) attempt("JoinTeam", () => player.JoinTeam(TEAM_CT));
});
// The watching player must not take part in the fight
Instance.OnModifyPlayerDamage(({ player }) => {
    if (fight && !player.GetPlayerController()?.IsBot()) return { abort: true };
});
Instance.OnCustomHudClicked(({ buttonId }) => { attempt("hud click", () => press(buttonId)); });
Instance.OnPlayerChat(({ player, text }) => { if (text.trim().startsWith("!")) attempt("chat", () => command(text, player)); });
attempt("console command", () => Console.RegisterCheatCommand("probe", (args) => { attempt("console", () => command(args)); }));

Instance.SetThink(() => {
    // Ask for the next tick first, so that an error in this one cannot stop the trial
    Instance.SetNextThink(Instance.GetGameTime());
    attempt("tick", tick);
});
Instance.SetNextThink(Instance.GetGameTime());
// Endless warmup: no round timer, and the dead come back
setConvar("sv_cheats", true);
setConvar("mp_warmup_offline_enabled", true);
setConvar("mp_warmup_pausetimer", 1);
setConvar("bot_stop", "1"); // a string: the game refuses a number here. Outside a fight bots must not hunt the player
readRoutes();
log("loaded", { map: attempt("map", () => Instance.GetMapName()), pointsA: routes.a.length, pointsB: routes.b.length });
