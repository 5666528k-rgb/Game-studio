// PROTOTYPE - NOT FOR PRODUCTION
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { world } from "./fake-game.mjs";
import "../scripts/squad.js";

// A closed yard, 2400 by 2000, cut by walls with gaps: no straight way from the start to either site
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
const WALLS = [
    box(-1300, -1100, 1300, -1000), box(-1300, 1000, 1300, 1100), box(-1300, -1100, -1200, 1100), box(1200, -1100, 1300, 1100),
    box(-1200, -400, -500, -340), box(-250, -400, 600, -340), box(850, -400, 1200, -340),
    box(-900, 250, -100, 310), box(150, 250, 1000, 310), box(0, -340, 40, 100),
];
const inWall = (p) => WALLS.some((w) => p.x > w.x0 && p.x < w.x1 && p.y > w.y0 && p.y < w.y1);

world.walls = WALLS;
world.places = {
    info_player_terrorist: [-200, -100, 0, 100, 200].map((x) => ({ x, y: -850, z: 70 })), // spawn points hang above the floor
    func_bomb_target: [{ x: -900, y: 750, z: 0 }, { x: 900, y: 750, z: 0 }],
};
world.human.pawn.pos = { x: 0, y: -850, z: 0 };
world.run(20);
const boot = [...world.logs];
const cell = (x, y) => { // the button over a point of the map, for a camera straight above
    const cam = world.human.pawn.camera, k = 540 / 0.75 / (cam.position.z);
    const c = Math.cos(89 * Math.PI / 180), s = Math.sin(89 * Math.PI / 180), dx = x - cam.position.x, h = cam.position.z;
    const far = dx * c + h * s, up = dx * s - h * c;
    return `c_${Math.floor(-(y - cam.position.y) * k * h / far / 20 + 48)}_${Math.floor(-up * k * h / far / 20 + 27)}`;
};

beforeEach(() => {
    let seed = 1;
    Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    world.say("!stop");
    world.botPull = 0;
    world.logs = [];
});

test("the grid covers the yard, stays out of walls and gives five ways to two sites", () => {
    const find = (n) => JSON.parse(boot.find((l) => l.startsWith(`[SQUAD] ${n} `)).slice(`[SQUAD] ${n} `.length));
    assert.ok(find("grid").cells > 1500, `${find("grid").cells} cells`);
    const places = find("places");
    assert.equal(places.routes.length, 5);
    assert.ok(places.routes.every((l) => l > 1500));
    assert.equal(places.sites.length, 2);
});

for (const mode of ["script", "engine"]) test(`${mode} mode: five against five walk around the walls until one side is gone`, () => {
    world.say(`!go ${mode}`);
    world.run(3);
    const men = () => [...world.hud.classes.keys()].filter((k) => /\.Man[AB]$/.test(k));
    assert.ok(men().length >= 6 && men().length <= 10, `${men().length} marks`); // neighbours can share a cell
    world.run(107);
    assert.equal(men().length, 0);
    const [fight] = world.squad("fight");
    assert.equal(fight.why, "kill");
    assert.equal(fight.bots, 10);
    assert.ok(Math.min(...fight.left) === 0 && Math.max(...fight.left) > 0);
    assert.ok(fight.shots >= fight.hits && fight.hits > 0);
    assert.equal(fight.stuck, 0);
    assert.ok(fight.deviation < 30, `${fight.deviation}`);
    assert.ok(fight.walkedShare > 0.9);
    assert.deepEqual(world.squad("error"), []);
    for (const c of world.controllers) assert.ok(!inWall(c.pawn.pos));
});

test("a fighter held in place finds its way again and the fight goes on", () => {
    world.say("!go script");
    world.run(2);
    const bot = world.controllers.find((c) => c.IsBot() && c.GetTeamNumber() === 3).pawn, at = { ...bot.pos };
    for (let i = 0; i < 100; i++) { world.run(1 / 64); bot.pos = { ...at }; }
    assert.ok(world.squad("stuck").length > 0);
    world.run(100);
    assert.equal(world.squad("fight").length, 1);
    assert.deepEqual(world.squad("error"), []);
});

test("the dead that warmup brings back stay out of the fight", () => {
    world.say("!go script");
    let back;
    for (let i = 0; i < 110 && !back; i++) { world.run(1); back = world.controllers.find((c) => c.IsBot() && !c.pawn.IsAlive()); }
    back.pawn.Reset();
    world.run(0.1);
    if (!world.squad("fight").length) {
        assert.ok(back.pawn.pos.z > 500);
        assert.equal(back.pawn.TakeDamage({ damage: 50, damageTypes: 2 }), 0);
    }
    world.run(100);
    assert.equal(world.squad("fight").length, 1);
});

test("planning: a click behind a wall gives a route around it, and Start plays it", () => {
    world.say("!plan");
    world.run(1);
    world.click("fighter_2");
    world.click("clear");
    world.click(cell(-700, -200)); // straight behind the first wall
    const last = world.squad("press").at(-1);
    assert.equal(last.fighter, "A2");
    assert.equal(last.stops, 2);
    assert.ok(last.points > 2, "the way needs a corner");
    assert.ok([...world.hud.classes.keys()].some((k) => k.endsWith(".PointPicked")));
    world.click("start");
    world.run(110);
    assert.equal(world.squad("fight").length, 1);
    assert.ok(world.hud.captured, "the plan is back after the fight");
    assert.deepEqual(world.squad("error"), []);
});

test("planning: zoom and arrows move the camera, a point moves in two clicks", () => {
    world.say("!plan");
    world.run(1);
    const before = { ...world.human.pawn.camera.position };
    world.click("zoom_out");
    assert.ok(world.human.pawn.camera.position.z > before.z);
    world.click("right");
    assert.ok(world.human.pawn.camera.position.y < before.y);
    world.click("left");
    world.click("clear");
    world.click(cell(-700, -700));
    world.click(cell(-700, -700));
    assert.match(world.hud.vars.hint, /Точка взята/);
    world.click(cell(700, -700));
    assert.equal(world.squad("press").at(-1).stops, 2);
});

test("a series ends with a table for each mode", () => {
    world.say("!series");
    world.run(700);
    assert.deepEqual(world.squad("total").map((t) => [t.mode, t.fights]), [["engine", 5], ["script", 5]]);
    assert.equal(world.human.pawn.camera.mode, 0);
});
