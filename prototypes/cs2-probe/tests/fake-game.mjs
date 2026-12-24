// PROTOTYPE - NOT FOR PRODUCTION
// A crude stand-in for CS2: flat floor, box walls, two bots and a watching player.
// It proves the script's own logic only. It says nothing about how the real engine behaves.
export const CSMoveType = { NONE: 0, WALK: 1 };
export const CSGearSlot = { RIFLE: 0 };
export const CSRoundEndReason = { DRAW: 2 };
export const CustomCameraMode = { DISABLED: 0, CONTROLLED: 1 };
export const CSDamageTypes = { BULLET: 2, HEADSHOT: 8192 };
export const CSHitGroup = { GENERIC: 0, HEAD: 1, CHEST: 2, STOMACH: 3, LEFTLEG: 6, RIGHTLEG: 7 };

const DT = 1 / 64, EYE = 64;
const cb = {};
/** Settings a test can change, and what it can look at. */
export const world = {
    time: 0, walls: [], logs: [], cvars: {}, save: "", controllers: [], round: 0,
    ignoresVelocity: false, // the engine drops the velocity a script sets on a bot
    botPull: 0,             // sideways speed the bot's own AI adds when it is not stopped
    reset() {
        Object.assign(this, {
            walls: [], logs: [], save: "", controllers: [], round: 0, ignoresVelocity: false, botPull: 0,
            cvars: { sv_cheats: "0", bot_stop: "0", bot_quota: "0", mp_respawn_on_death_ct: "0", mp_respawn_on_death_t: "0" },
        });
        this.human = addPlayer(3, false, { x: 0, y: 0, z: 0 });
    },
    say(text) { cb.chat({ player: this.human, text, team: 3 }); },
    run(seconds) { for (let i = 0; i < seconds / DT; i++) step(); },
    events(name) {
        const head = `[PROBE] ${name} `;
        return this.logs.filter((l) => l.startsWith(head)).map((l) => JSON.parse(l.slice(head.length) || "null"));
    },
};

const blocked = (p, r) => world.walls.some((w) => p.x > w.x0 - r && p.x < w.x1 + r && p.y > w.y0 - r && p.y < w.y1 + r);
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
    SetHealth(h) { this.hp = h; }
    SetArmor() {} SetHasHelmet() {} DestroyWeapon() { this.weapon = undefined; }
    GiveNamedItem() { this.weapon = new Weapon(this); }
    FindWeaponBySlot() { return this.weapon; }
    GetCustomCamera() { return this.camera; }
    TakeDamage(d) {
        const event = { player: this, damageFlags: 0, hitGroup: 0, ...d };
        if (cb.modify(event)?.abort || !this.IsAlive()) return 0;
        this.hp -= d.damage;
        cb.damage(event);
        if (this.hp <= 0) this.diedAt = world.time;
        return d.damage;
    }
}
const addPlayer = (team, bot, spawn) => {
    const c = {
        IsConnected: () => true, IsBot: () => bot, GetTeamNumber: () => team, GetPlayerPawn: () => c.pawn,
    };
    c.pawn = new CSPlayerPawn(c, spawn);
    world.controllers.push(c);
    return c;
};

const step = () => {
    world.time += DT;
    if (cb.think && cb.next !== undefined && cb.next <= world.time) { cb.next = undefined; cb.think(); }
    const stopped = world.cvars.bot_stop === "1";
    for (const c of world.controllers) {
        const p = c.pawn;
        if (!c.IsBot()) continue;
        if (!p.IsAlive()) {
            const side = c.GetTeamNumber() === 3 ? "ct" : "t";
            if (world.time - p.diedAt > 1 && world.cvars[`mp_respawn_on_death_${side}`] === "1") { p.hp = 100; p.pos = { ...p.spawn }; }
            continue;
        }
        const v = { x: p.vel.x, y: p.vel.y + (stopped ? 0 : world.botPull) };
        p.pos = march(p.pos, { x: p.pos.x + v.x * DT, y: p.pos.y + v.y * DT, z: p.pos.z }, 16).end;
        p.path.push({ ...p.pos });
        // The bot's own AI: when free, it fires at an enemy in view ten times a second
        const enemy = world.controllers.find((o) => o.IsBot() && o !== c)?.pawn;
        if (stopped || !enemy?.IsAlive() || !p.weapon || world.time < (p.fireAt ?? 0)) continue;
        if (march(p.GetEyePosition(), enemy.GetEyePosition(), 0).didHit) continue;
        p.fireAt = world.time + 0.1;
        cb.fire({ weapon: p.weapon });
        if (Math.random() < 0.3) enemy.TakeDamage({ damage: 30, damageTypes: 2, hitGroup: 2, attacker: p });
    }
};

export const Instance = {
    GetGameTime: () => world.time,
    GetMapName: () => "fake",
    SetThink: (f) => { cb.think = f; },
    SetNextThink: (t) => { cb.next = t; },
    GetAllPlayerControllers: () => world.controllers,
    FindEntityByName: () => undefined,
    GetSaveData: () => world.save,
    SetSaveData: (s) => { world.save = s; },
    TraceLine: ({ start, end }) => march(start, end, 0),
    TraceSphere: ({ start, end }) => march(start, end, 0),
    TracePlayer: ({ start, end }) => march(start, end, 16),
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
    DebugScreenText() {}, DebugLine() {},
    OnGunFire: (f) => { cb.fire = f; },
    OnPlayerDamage: (f) => { cb.damage = f; },
    OnModifyPlayerDamage: (f) => { cb.modify = f; },
    OnPlayerChat: (f) => { cb.chat = f; },
};
export const GameRules = { TerminateRound() { world.round++; for (const c of world.controllers) c.pawn.hp = 100; } };
export const Console = {
    Log: (t) => { world.logs.push(t); },
    GetConvarString: (n) => world.cvars[n],
    SetConvar: (n, v) => { world.cvars[n] = String(v); },
    RegisterCheatCommand() {},
    ServerCommand: (c) => {
        if (c === "bot_add_ct") addPlayer(3, true, { x: -900, y: -900, z: 0 });
        if (c === "bot_add_t") addPlayer(2, true, { x: 900, y: -900, z: 0 });
    },
};
world.reset();
