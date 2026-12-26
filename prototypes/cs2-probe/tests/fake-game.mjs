// PROTOTYPE - NOT FOR PRODUCTION
// A crude stand-in for CS2: flat floor, box walls, two bots and a watching player.
// It proves the script's own logic only. It says nothing about how the real engine behaves.
export const CSMoveType = { NONE: 0, WALK: 1 };
export const CSInputs = { FORWARD: 1, BACK: 2, LEFT: 4, RIGHT: 8 };
export const CSGearSlot = { RIFLE: 0, PISTOL: 1, KNIFE: 2 };
export const CSGrenadeType = { HE: 0, FLASHBANG: 1, MOLOTOV: 2, INCENDIARY: 3, DECOY: 4, SMOKE: 5 };
export const CSObserverMode = { ROAMING: 4 };
export const CustomCameraMode = { DISABLED: 0, CONTROLLED: 1 };
export const CSDamageTypes = { BULLET: 2, BLAST: 64, HEADSHOT: 8192 };
export const CSHitGroup = { GENERIC: 0, HEAD: 1, CHEST: 2, STOMACH: 3, LEFTLEG: 6, RIGHTLEG: 7 };

/** The map's one HUD layer: remembers classes and the captured mouse. */
export class CustomHudLayout {
    classes = new Map(); captured = false; vars = {};
    /** Everything a script ever touched: CS2 stops at 1024 ids and 1024 class names. */
    ids = new Set(); names = new Set();
    SetHasClass(id, name, on) { this.ids.add(id); this.names.add(name); on ? this.classes.set(`${id}.${name}`, true) : this.classes.delete(`${id}.${name}`); }
    /** The marks drawn from the stock of dots: the button each lies on, and its looks. */
    marks() {
        const worn = new Map();
        for (const key of this.classes.keys()) { const m = /^(d_\d+)\.(\w+)$/.exec(key); if (m) worn.set(m[1], [...(worn.get(m[1]) ?? []), m[2]]); }
        return [...worn.values()].map((names) => {
            const at = (axis) => Math.floor(+names.find((n) => new RegExp(`^${axis}\\d+$`).test(n)).slice(1) / 4);
            return { id: `c_${at("X")}_${at("Y")}`, looks: names.filter((n) => !/^[XY]\d+$/.test(n)) };
        }).filter((m) => m.looks.length);
    }
    SetDialogVariableString(id, name, value) { this.vars[name] = value; this.vars[id] = value; }
    SetInputCaptureEnabled(slot, on) { this.captured = on; }
    Reset() { this.classes.clear(); }
    IsValid() { return true; }
}
const DT = 1 / 64, EYE = 64;
const cb = {};
/** Settings a test can change, and what it can look at. */
export const world = {
    time: 0, walls: [], logs: [], cvars: {}, save: "", controllers: [], round: 0, places: {},
    ignoresVelocity: false, // the engine drops the velocity a script sets on a bot
    markers: {}, props: [], grenades: [], botAim: 0.3,
    botPull: 0,             // sideways speed the bot's own AI adds when it is not stopped
    reset() {
        Object.assign(this, {
            walls: [], markers: {}, props: [], grenades: [], logs: [], save: "", controllers: [], round: 0, ignoresVelocity: false, botPull: 0,
            cvars: { sv_cheats: "0", bot_stop: "0", bot_quota: "0" },
        });
        this.hud = new CustomHudLayout();
        this.human = addPlayer(3, false, { x: 0, y: 0, z: 0 });
    },
    say(text) { cb.chat({ player: this.human, text, team: 3 }); },
    click(id) { cb.hud({ player: this.human, layout: this.hud, buttonId: id }); },
    /** Lines of the squad script, or of another one. */
    squad(name, tag = "SQUAD") {
        const head = `[${tag}] ${name} `;
        return this.logs.filter((l) => l.startsWith(head)).map((l) => JSON.parse(l.slice(head.length) || "null"));
    },
    run(seconds) { for (let i = 0; i < seconds / DT; i++) step(); },
    events(name) {
        const head = `[PROBE] ${name} `;
        return this.logs.filter((l) => l.startsWith(head)).map((l) => JSON.parse(l.slice(head.length) || "null"));
    },
};

const blocked = (p, r) => world.walls.some((w) => (p.z ?? 0) < (w.h ?? Infinity) && p.x > w.x0 - r && p.x < w.x1 + r && p.y > w.y0 - r && p.y < w.y1 + r);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const march = (start, end, r) => {
    const n = Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z) / 4));
    let last = start;
    for (let i = 1; i <= n; i++) {
        const p = lerp(start, end, i / n);
        if (blocked(p, r)) return { end: last, didHit: true, fraction: (i - 1) / n };
        last = p;
    }
    return { end, didHit: false, fraction: 1 };
};

class Weapon {
    constructor(owner) { this.owner = owner; }
    GetOwner() { return this.owner; }
    SetColor(c) { this.color = c; }
    GetData() { return { GetDamage: () => 33, GetRangeModifier: () => 0.97, GetPenetration: () => 2 }; }
}
class Camera {
    mode = 0;
    SetMode(m) { this.mode = m; }
    Teleport(v) { Object.assign(this, v); }
}
export class CSPlayerPawn {
    constructor(controller, spawn) {
        Object.assign(this, { controller, spawn, pos: { ...spawn }, vel: { x: 0, y: 0, z: 0 }, eyes: { pitch: 0, yaw: 0, roll: 0 }, hp: 100, camera: new Camera(), path: [] });
    }
    IsValid() { return true; }
    keys = 0;
    IsInputPressed(key) { return !!(this.keys & key); }
    IsAlive() { return this.hp > 0; }
    GetPlayerController() { return this.controller; }
    GetAbsOrigin() { return { ...this.pos }; }
    GetAbsVelocity() { return { ...this.vel }; }
    GetEyePosition() { return { ...this.pos, z: this.pos.z + EYE }; }
    GetEyeAngles() { return { ...this.eyes }; }
    SetEyeAngles(a) { this.eyes = { ...a }; }
    Teleport(v) { if (v.position) this.pos = { ...v.position }; if (v.velocity) this.vel = { ...v.velocity }; }
    Move(v) { if (v.position) this.pos = { ...v.position }; if (v.velocity && !world.ignoresVelocity) this.vel = { ...v.velocity }; }
    SetMoveType(t) { this.moveType = t; }
    Reset() { this.hp = 100; this.pos = { ...this.spawn }; this.weapon = undefined; }
    SetColor(c) { this.color = c; }
    SetArmor(n) { this.armor = n; } SetHasHelmet() {} DestroyWeapon() { this.weapon = undefined; }
    GiveNamedItem(name) { this.weapon = new Weapon(this); this.weapon.name = name; }
    FindWeaponBySlot() { return this.weapon; }
    GetCustomCamera() { return this.camera; }
    TakeDamage(d) {
        const event = { player: this, damageFlags: 0, hitGroup: 0, ...d };
        if (cb.modify(event)?.abort || !this.IsAlive()) return 0;
        this.hp -= d.damage;
        cb.damage(event);
        if (!this.IsAlive()) cb.kill?.(event);
        return d.damage;
    }
}
const addPlayer = (team, bot, spawn) => {
    const name = `p${world.controllers.length}`;
    const c = {
        IsConnected: () => true, IsBot: () => bot, GetTeamNumber: () => team, GetPlayerPawn: () => c.pawn,
        GetObserverPawn: () => undefined, GetPlayerSlot: () => 0, JoinTeam() {}, GetPlayerName: () => name,
    };
    c.pawn = new CSPlayerPawn(c, spawn);
    world.controllers.push(c);
    return c;
};

const step = () => {
    world.time += DT;
    if (cb.think && cb.next !== undefined && cb.next <= world.time) { cb.next = undefined; cb.think(); }
    for (const g of world.grenades) if (g.valid) g.step();
    const stopped = world.cvars.bot_stop === "1";
    for (const c of world.controllers) {
        const p = c.pawn;
        if (!c.IsBot()) continue;
        if (!p.IsAlive()) continue;
        const v = { x: p.vel.x, y: p.vel.y + (stopped ? 0 : world.botPull) };
        p.pos = march(p.pos, { x: p.pos.x + v.x * DT, y: p.pos.y + v.y * DT, z: p.pos.z }, 16).end;
        p.path.push({ ...p.pos });
        // The bot's own AI: when free, it fires at an enemy in view ten times a second
        const enemy = world.controllers.find((o) => o.IsBot() && o.GetTeamNumber() !== c.GetTeamNumber() && o.pawn.IsAlive()
            && !march(p.GetEyePosition(), o.pawn.GetEyePosition(), 0).didHit)?.pawn;
        if (stopped || !enemy?.IsAlive() || !p.weapon || world.time < (p.fireAt ?? 0)) continue;
        p.fireAt = world.time + 0.1;
        cb.fire({ weapon: p.weapon });
        if (Math.random() < world.botAim) enemy.TakeDamage({ damage: 30, damageTypes: 2, hitGroup: 2, attacker: p });
    }
};

/** A grenade flies by its speed, stops on the floor and goes off on time; only HE hurts. */
class Grenade {
    constructor({ type, thrower, position, velocity }) {
        Object.assign(this, { type, thrower, pos: { ...position }, vel: { x: 0, y: 0, z: 0, ...velocity }, born: world.time, valid: true });
    }
    IsValid() { return this.valid; }
    GetAbsOrigin() { return { ...this.pos }; }
    Detonate() {
        this.valid = false;
        if (this.type !== CSGrenadeType.HE) return;
        for (const c of world.controllers) {
            const d = Math.hypot(c.pawn.pos.x - this.pos.x, c.pawn.pos.y - this.pos.y, c.pawn.pos.z - this.pos.z);
            if (c.pawn.IsAlive() && d < 350) c.pawn.TakeDamage({ damage: 98 * (1 - d / 350), damageTypes: 64, attacker: this.thrower });
        }
    }
    step() {
        const v = this.vel, age = world.time - this.born;
        const to = { x: this.pos.x + v.x * DT, y: this.pos.y + v.y * DT, z: this.pos.z + v.z * DT };
        v.z -= 320 * DT;
        const hit = march(this.pos, to, 0);
        this.pos = hit.end;
        if (hit.didHit) v.x = v.y = 0;
        const floor = this.pos.z <= 2;
        if (floor) { this.pos.z = 2; v.x = v.y = v.z = 0; }
        const fire = this.type === CSGrenadeType.MOLOTOV || this.type === CSGrenadeType.INCENDIARY;
        if (fire ? floor : this.type === CSGrenadeType.SMOKE ? age > 20 : age >= 1.5) this.Detonate();
    }
}

export const Instance = {
    GetGameTime: () => world.time,
    GetMapName: () => "fake",
    SetThink: (f) => { cb.think = f; },
    SetNextThink: (t) => { cb.next = t; },
    GetAllPlayerControllers: () => world.controllers,
    GetSaveData: () => world.save,
    SetSaveData: (s) => { world.save = s; },
    TraceLine: ({ start, end }) => {
        if (end.z >= 0) return march(start, end, 0);
        const t = start.z / (start.z - end.z), floor = lerp(start, end, t); // down to the floor
        return { end: floor, didHit: true, fraction: t };
    },
    TraceSphere: ({ start, end }) => march(start, end, 0),
    TracePlayer: ({ start, end }) => {
        if (end.z < 0) return { end: { ...end, z: 0 }, didHit: true, fraction: 0.5 }; // the floor
        return march(start, end, 16);
    },
    TraceBullet: ({ start, end, shooter, damage }) => {
        const wall = march(start, end, 0).end;
        const reach = Math.hypot(wall.x - start.x, wall.y - start.y);
        const l = Math.hypot(end.x - start.x, end.y - start.y), ux = (end.x - start.x) / l, uy = (end.y - start.y) / l;
        for (const c of world.controllers) {
            const p = c.pawn;
            if (p === shooter || !p.IsAlive()) continue;
            const dx = p.pos.x - start.x, dy = p.pos.y - start.y, t = dx * ux + dy * uy;
            if (t < 0 || t > reach || Math.abs(dx * uy - dy * ux) > 16) continue;
            const z = start.z + (end.z - start.z) * (t / l) - p.pos.z;
            if (z < 0 || z > 72) continue;
            return [{ hitEntity: p, damage, position: p.GetEyePosition(), hitGroup: z > 58 ? CSHitGroup.HEAD : CSHitGroup.CHEST }];
        }
        return [];
    },
    SpawnGrenadeProjectile: (config) => { const g = new Grenade(config); world.grenades.push(g); return g; },
    DebugScreenText() {}, DebugLine() {},
    OnGunFire: (f) => { cb.fire = f; },
    OnPlayerDamage: (f) => { cb.damage = f; },
    OnModifyPlayerDamage: (f) => { cb.modify = f; },
    OnCustomHudClicked: (f) => { cb.hud = f; },
    OnPlayerActivate() {}, OnPlayerKill: (f) => { cb.kill = f; },
    OnPlayerChat: (f) => { cb.chat = f; },
};
export const Entities = {
    FindByName: (n) => (n === "welcome_layout" || n === "squad_hud" || n === "round_hud" ? [world.hud]
        : world.markers[n] ? [{ GetAbsOrigin: () => ({ ...world.markers[n] }) }] : []),
    Spawn: (list) => list.map((config) => {
        const prop = { ...config, valid: true, IsValid: () => prop.valid, Remove: () => { prop.valid = false; } };
        world.props.push(prop);
        return prop;
    }),
    FindByClass: (n) => (world.places[n] ?? []).map((p) => ({ GetAbsOrigin: () => ({ ...p }) })),
};
export const GameRules = { IsWarmupPeriod: () => world.warmup !== false, StartWarmup: () => { world.warmup = true; } };
export const Console = {
    Log: (t) => { world.logs.push(t); },
    GetConvarString: (n) => world.cvars[n],
    SetConvar: (n, v) => { world.cvars[n] = String(v); },
    RegisterCheatCommand() {},
    ServerCommand: (c) => {
        if (c === "bot_add_ct" || c === "bot_add ct expert") addPlayer(3, true, { x: -900, y: -900, z: 0 });
        if (c === "bot_add_t" || c === "bot_add t expert") addPlayer(2, true, { x: 900, y: -900, z: 0 });
    },
};
world.reset();
