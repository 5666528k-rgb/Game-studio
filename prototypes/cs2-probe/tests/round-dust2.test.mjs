// PROTOTYPE - NOT FOR PRODUCTION
// The round on a map without our markers: places come from CONFIG.maps. The floor here is flat and empty, not Dust 2 itself.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance, world } from "./fake-game.mjs";

Instance.GetMapName = () => "de_dust2";
world.human.pawn.pos = { x: 300, y: 0, z: 0 };
// A wall across long with a doorway 60 wide whose middle is off the grid's lines
world.walls = [{ x0: -900, x1: 530, y0: 600, y1: 640, h: 400 }, { x0: 590, x1: 2100, y0: 600, y1: 640, h: 400 }];
await import("../scripts/round.js");
world.run(20);
const boot = [...world.logs];
const find = (n) => JSON.parse(boot.find((l) => l.startsWith(`[ROUND] ${n} `)).slice(`[ROUND] ${n} `.length));

test("the grid keeps to the A half and out of the shut parts, and goes through a doorway between its lines", () => {
    world.say("!floor");
    const { floor } = JSON.parse(world.save);
    assert.ok(floor.length > 1000);
    for (const [ix, iy] of floor) {
        const x = ix * 40, y = iy * 40;
        assert.ok(x >= -700 && x <= 1900 && y >= -400 && y <= 3300, `${x} ${y}`);
        assert.ok(!(x <= -240 && y >= 900) && !(x <= 100 && y >= 1700), `${x} ${y}`);
    }
    assert.ok(floor.some(([, iy]) => iy * 40 > 700), "nothing behind the doorway");
});

test("five ways, thirteen hiding places, and every place has a button that CS2 delivers clicks from", () => {
    const places = find("places");
    assert.equal(places.holds, 13);
    assert.ok(places.routes.length === 5 && places.routes.every((l) => l > 2000), `${places.routes}`);
    const page = readFileSync(new URL("../panorama/layout/custom_game/round.xml", import.meta.url), "utf8");
    world.say("!buy");
    world.click("full");
    world.click("to_plan");
    const used = [...world.hud.classes.keys()].filter((k) => k.startsWith("c_")).map((k) => k.split(".")[0]);
    assert.ok(used.length > 40);
    for (const id of used) assert.ok(page.includes(`id="${id}"`), id);
});

test("a whole round ends with a result", () => {
    world.logs = [];
    world.click("start");
    for (let t = 0; t < 130 && !world.squad("result", "ROUND").length; t++) world.run(1);
    assert.equal(world.squad("result", "ROUND").length, 1);
});
