// PROTOTYPE - NOT FOR PRODUCTION
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { world } from "./fake-game.mjs";
import "../scripts/probe.js";

// Two L-shaped routes around a wall. The fighters meet at its lower end.
const A = [[-600, 600], [-600, 0], [-100, -100]];
const B = [[600, 600], [600, 0], [100, -100]];
const mark = (name, points) => {
    for (const [x, y] of points) { world.human.pawn.pos = { x, y, z: 0 }; world.say(`!${name}`); }
};

beforeEach(() => {
    let seed = 1;
    Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647; // same fights every run
    world.say("!stop");
    world.reset();
    world.say("!clear");
    world.walls = [{ x0: -500, x1: 500, y0: 60, y1: 900 }];
    mark("a", A);
    mark("b", B);
    world.logs = [];
});

test("script mode: both walk their routes, meet and one dies", () => {
    world.say("!go script");
    world.run(30);
    const [fight] = world.events("fight");
    assert.equal(fight.why, "kill");
    assert.ok(fight.fighters.A.shots + fight.fighters.B.shots > 0);
    assert.ok(Math.max(fight.fighters.A.deviationMax, fight.fighters.B.deviationMax) < 30);
    assert.equal(fight.fighters.A.mover, "velocity");
    assert.deepEqual(world.events("error"), []);
});

test("engine mode: shots and hits of the bot's own AI are counted", () => {
    world.say("!go engine");
    world.run(30);
    const [fight] = world.events("fight");
    assert.equal(fight.why, "kill");
    assert.ok(fight.fighters.A.hits + fight.fighters.B.hits >= 4);
    assert.equal(world.cvars.bot_stop, "1");
});

test("an engine that ignores velocity makes the script switch to small steps", () => {
    world.ignoresVelocity = true;
    world.say("!go script");
    world.run(35);
    const [fight] = world.events("fight");
    assert.equal(fight.why, "kill");
    assert.equal(fight.fighters.A.mover, "step");
    assert.ok(fight.fighters.A.moverSwitched);
});

test("a bot pulled off its route shows up in the numbers", () => {
    world.botPull = -120;
    world.say("!go engine");
    world.run(45);
    const [fight] = world.events("fight");
    assert.ok(Math.max(fight.fighters.A.deviationMax, fight.fighters.B.deviationMax) > 30);
});

test("a series plays ten fights, prints both totals and frees the camera", () => {
    world.say("!series");
    world.run(5);
    assert.equal(world.human.pawn.camera.mode, 1);
    assert.equal(world.human.pawn.camera.angles.pitch, 89);
    world.run(300);
    assert.deepEqual(world.events("total").map((t) => [t.mode, t.fights]), [["engine", 5], ["script", 5]]);
    assert.equal(world.human.pawn.camera.mode, 0);
});

test("the watching player takes no damage during a fight", () => {
    world.say("!go script");
    world.run(3);
    assert.equal(world.human.pawn.TakeDamage({ damage: 50, damageTypes: 2 }), 0);
});

test("without routes the series lays them on open floor and still ends in kills", () => {
    world.say("!clear");
    world.walls = [];
    world.human.pawn.pos = { x: 0, y: 0, z: 0 };
    world.say("!go script");
    world.run(30);
    assert.equal(world.events("auto")[0].size, 700);
    assert.equal(world.events("fight")[0].why, "kill");
});

test("in a tight place nothing starts", () => {
    world.say("!clear");
    world.walls = [[-100, -90, -100, 100], [90, 100, -100, 100], [-100, 100, -100, -90], [-100, 100, 90, 100]]
        .map(([x0, x1, y0, y1]) => ({ x0, x1, y0, y1 }));
    world.human.pawn.pos = { x: 0, y: 0, z: 0 };
    world.say("!go engine");
    world.run(5);
    assert.equal(world.events("fight").length, 0);
    assert.equal(world.cvars.bot_quota, "0");
});

test("routes and the log go to the save file", () => {
    world.say("!go script");
    world.run(30);
    const saved = JSON.parse(world.save);
    assert.equal(saved.a.length, 3);
    assert.ok(saved.log.some((l) => l.startsWith("[PROBE] fight ")));
});

const has = (name) => world.hud.classes.has(name);
const openPlan = () => { world.walls = []; world.say("!plan"); world.run(1); };

test("planning screen: clicks on the map become a route, Start plays it, then the screen returns", () => {
    openPlan();
    assert.equal(world.hud.captured, true);
    for (const id of ["c_40_26", "c_44_26"]) world.click(id);
    world.click("fighter_b");
    for (const id of ["c_56_26", "c_52_26"]) world.click(id);
    const clicks = world.events("click").map((c) => c.last);
    // One cell is 20 of 540 half-screen pixels, seen from 700 units up; right on the screen is -y
    assert.ok(Math.abs(clicks[0].y - clicks[1].y - 4 * 700 * 0.75 * 20 / 540) < 2);
    assert.ok(has("c_40_26.PointA") && has("c_42_26.LineA") && has("c_56_26.PointB"));
    world.click("start");
    assert.equal(world.hud.captured, false);
    world.run(30);
    assert.equal(world.events("fight")[0].why, "kill");
    assert.equal(world.hud.captured, true);
    assert.deepEqual(world.events("error"), []);
});

test("planning screen: a point is picked up and put elsewhere, undo removes the last one", () => {
    openPlan();
    for (const id of ["c_40_26", "c_46_26", "c_41_26"]) world.click(id);
    assert.ok(has("c_40_26.PointHeld"));
    world.click("c_40_20");
    assert.ok(has("c_40_20.PointA") && has("c_46_26.PointA") && !has("c_40_26.PointHeld"));
    world.click("undo");
    assert.ok(!has("c_46_26.PointA"));
    world.click("start");
    assert.match(world.hud.vars.hint, /обоим/);
});

test("planning screen: a wall refuses the point", () => {
    openPlan();
    const before = world.events("click").length;
    world.walls = [{ x0: -5000, x1: 5000, y0: -20, y1: 20 }];
    world.click("c_80_26");
    world.click("c_20_26");
    assert.match(world.hud.vars.hint + JSON.stringify(world.events("click").slice(before)), /"points":1/);
});
