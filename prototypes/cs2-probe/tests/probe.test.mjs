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
    assert.equal(world.cvars.bot_stop, "0");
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

test("without routes nothing starts", () => {
    world.say("!clear");
    world.say("!go engine");
    world.run(5);
    assert.equal(world.events("fight").length, 0);
    assert.equal(world.cvars.bot_quota, "0");
});
