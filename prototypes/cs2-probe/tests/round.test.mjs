// PROTOTYPE - NOT FOR PRODUCTION
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { world } from "./fake-game.mjs";
import "../scripts/round.js";

// The yard of the real map, as map/make_map.py builds it
const map = JSON.parse(readFileSync(new URL("../map/round-map.json", import.meta.url), "utf8"));
const spot = ([x, y]) => ({ x, y, z: 8 });
world.walls = map.walls.map(([x0, x1, y0, y1, h]) => ({ x0, x1, y0, y1, h }));
world.places = { info_player_counterterrorist: map.attack.map(spot) };
world.markers = {
    bomb_site: spot(map.site),
    ...Object.fromEntries(map.holds.map((p, i) => [`hold_${i + 1}`, spot(p)])),
    ...Object.fromEntries(Object.entries(map.lanes).map(([k, p]) => [`lane_${k}`, spot(p)])),
};
world.human.pawn.pos = { x: -1180, y: 0, z: 0 };
world.run(20);
const boot = [...world.logs];
const events = (name) => world.squad(name, "ROUND");
const says = (id) => world.hud.vars[id];
const has = (id, name) => world.hud.classes.has(`${id}.${name}`);
const marks = () => world.hud.marks();
const press = (...ids) => ids.forEach((id) => world.click(id));
const until = (done, limit = 130) => { for (let t = 0; t < limit && !done(); t += 0.25) world.run(0.25); };
const over = () => events("result").length > 0;
const cell = (x, y) => { // the button over a point of the map, for a camera straight above
    const cam = world.human.pawn.camera, c = Math.cos(89 * Math.PI / 180), s = Math.sin(89 * Math.PI / 180), dx = x - cam.position.x, h = cam.position.z;
    const far = dx * c + h * s, up = dx * s - h * c, k = 720 / far;
    return `c_${Math.floor(-(y - cam.position.y) * k / 20 + 48)}_${Math.floor(-up * k / 20 + 27)}`;
};

beforeEach(() => {
    let seed = 1;
    Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    world.say("!stop");
    world.botAim = 0.3;
    world.grenades = [];
    world.say("!buy");
    press("sell");
    world.run(1);
    world.logs = [];
});

test("the map's floor is one piece with eleven hiding places and five ways to the site", () => {
    const find = (n) => JSON.parse(boot.find((l) => l.startsWith(`[ROUND] ${n} `)).slice(`[ROUND] ${n} `.length));
    const places = find("places");
    assert.equal(places.holds, 11);
    assert.equal(places.reach, places.cells);
    assert.equal(places.routes.length, 5);
    assert.ok(places.routes.every((l) => l > 1500 && l < 4500), `${places.routes}`);
});

test("see-through buttons cover the whole floor and none stands at the right edge, where CS2 delivers no clicks", () => {
    const page = readFileSync(new URL("../panorama/layout/custom_game/round.xml", import.meta.url), "utf8");
    assert.ok(!/id="c_(8[89]|9\d)_/.test(page));
    for (const [x, y] of [[1270, 1500], [-1270, -2040], [-1270, 2040], [1270, -1300]]) assert.ok(page.includes(`id="${cell(x, y)}"`), cell(x, y));
});

test("buying takes money, gives it back and stops at an empty bank", () => {
    assert.match(says("title"), /\$25000/);
    press("b_1_rifle", "b_1_armor");
    assert.match(says("title"), /\$21000/);
    assert.ok(has("b_1_rifle", "On"));
    press("b_1_rifle");
    assert.match(says("title"), /\$24000/);
    press("b_1_rifle", ...[2, 3, 4, 5].flatMap((n) => [`b_${n}_rifle`, `b_${n}_armor`]), ...[1, 2, 3, 4, 5].flatMap((n) => ["flash", "smoke", "he", "fire"].map((k) => `b_${n}_${k}`)));
    assert.ok(+/\$(-?\d+)/.exec(says("title"))[1] >= 0);
});

test("Фулл buys armour, rifles and grenades by the person's order and leaves a hand-bought fighter alone", () => {
    press("b_3_deagle", "full");
    assert.ok(has("b_3_deagle", "On") && !has("b_3_rifle", "On"));
    for (const n of [1, 2, 4, 5]) assert.ok(has(`b_${n}_armor`, "On") && has(`b_${n}_rifle`, "On"));
    for (const n of [1, 5]) assert.ok(has(`b_${n}_fire`, "On") && has(`b_${n}_smoke`, "On") && !has(`b_${n}_flash`, "On"));
    for (const n of [2, 4]) assert.ok(has(`b_${n}_flash`, "On") && has(`b_${n}_he`, "On") && !has(`b_${n}_smoke`, "On"));
    press("eco");
    for (const n of [1, 5]) assert.ok(has(`b_${n}_he`, "On") && has(`b_${n}_deagle`, "On"));
    assert.ok(has("b_2_he", "On") && !has("b_2_rifle", "On"));
});

test("the plan shows where and when every grenade goes, and a click moves it", () => {
    press("full", "to_plan");
    world.run(1);
    const [{ nades }] = events("plan");
    assert.equal(nades.length, 10);
    assert.ok(nades.filter((n) => !n.endsWith("-")).length >= 8, `${nades}`);
    press("fighter_2");
    assert.match(says("n_flash"), /^взрыв 0:\d\d$/);
    press("nade_he", cell(300, 1300));
    assert.match(says("n_he"), /^взрыв 0:\d\d$/);
    assert.equal(marks().filter((m) => m.looks.includes("Pop_he")).length, 3);
    assert.ok(marks().some((m) => m.id === cell(300, 1300) && m.looks.includes("Pop_he")));
    press("nade_he", cell(-1200, -1900));
    assert.match(says("hint"), /не добросит/);
    assert.deepEqual(events("error"), []);
});

test("a planned grenade is thrown on time and lands on its target", () => {
    press("full", "to_plan");
    world.run(1);
    press("start");
    world.botAim = 0;
    world.run(30);
    const thrown = events("throw").filter((t) => t.fighter[0] === "A" && t.planned !== undefined), pops = events("pop");
    assert.ok(thrown.length >= 5, `${thrown.length} thrown`);
    for (const t of thrown) {
        assert.ok(t.at > t.planned - 0.5, JSON.stringify(t)); // a fight on the way can only delay it
        const pop = pops.find((p) => p.by === t.fighter && p.kind === t.kind);
        if (pop) assert.ok(Math.hypot(pop.at[0] - t.target[0], pop.at[1] - t.target[1]) < 80, JSON.stringify([t, pop]));
    }
    assert.ok(thrown.filter((t) => t.at < t.planned + 0.5).length >= 2);
    assert.deepEqual(events("error"), []);
});

test("a fight on the way does not hold a planned grenade back for long", () => {
    press("full", "to_plan");
    world.run(1);
    press("start");
    world.botAim = 0; // everybody meets, shoots and stands, nobody dies
    world.run(45);
    const late = events("throw").filter((t) => t.planned !== undefined && t.fighter[0] === "A").map((t) => +(t.at - t.planned).toFixed(1)).sort((a, b) => a - b);
    assert.ok(late.length >= 5, `${late}`);
    assert.ok(late[Math.floor(late.length / 2)] <= 0.5, `${late}`);
    assert.deepEqual(events("error"), []);
});

test("the camera comes down to the fight and goes back up after it", () => {
    press("full", "to_plan");
    world.run(1);
    const top = world.human.pawn.camera.position.z;
    press("start");
    world.botAim = 0;
    world.run(16);
    assert.ok(world.human.pawn.camera.position.z < top - 300, `${world.human.pawn.camera.position.z} of ${top}`);
    press("pause");
    assert.equal(world.human.pawn.camera.position.z, top);
});

test("a pause stops everybody, takes a new way and a new target, and the plan stays as drawn", () => {
    world.cvars.host_timescale = "1";
    press("full", "to_plan");
    world.run(1);
    press("fighter_1");
    const drawn = says("n_smoke");
    press("start");
    world.botAim = 0;
    world.run(6);
    press("pause");
    assert.ok(has("dialog", "Order"));
    assert.equal(world.cvars.host_timescale, "0.05");
    const where = () => JSON.stringify(world.controllers.filter((c) => c !== world.human && c.pawn).map((c) => c.pawn.pos).map((p) => [Math.round(p.x), Math.round(p.y)]));
    world.run(0.1);
    const before = where();
    press("fighter_1", cell(300, 1300), "nade_smoke", cell(300, 900), "fighter_2", "stay");
    world.run(0.4);
    assert.equal(where(), before);
    press("resume");
    assert.ok(!has("dialog", "Order"));
    assert.equal(world.cvars.host_timescale, "1");
    assert.deepEqual(events("resume")[0].orders, ["A1", "A2"]);
    world.run(4);
    assert.notEqual(where(), before);
    until(over);
    press("same", "fighter_1");
    assert.equal(says("n_smoke"), drawn);
    assert.deepEqual(events("error"), []);
});

test("with nobody hitting, the bomb is planted at 20 s and then defused or blown", () => {
    press("to_plan");
    world.run(1);
    press("start");
    world.botAim = 0;
    until(() => events("planted").length > 0, 60);
    const [planted] = events("planted");
    assert.ok(planted && planted.at >= 22 && planted.at < 40, JSON.stringify(planted));
    assert.match(says("title"), /взрыв через/);
    until(over);
    const [r] = events("result");
    assert.ok(["Бомба обезврежена", "Бомба взорвалась"].includes(r.why), JSON.stringify(r));
    assert.ok(world.props.every((p) => !p.valid) || has("dialog", "Result"));
});

test("a full round ends with a result, a table and a way to play again", () => {
    press("full", "to_plan");
    world.run(1);
    press("start");
    until(over);
    const [r] = events("result");
    assert.ok(r, "the round did not end");
    assert.ok(has("dialog", "Result") && !has("dialog", "Fight"));
    assert.match(says("title"), /Победа/);
    assert.match(says("r_A1"), /убийств/);
    assert.ok(r.stuck <= 1, `${r.stuck}`); // the stand-in does not slide along walls as the game does
    assert.deepEqual(events("error"), []);
    press("again");
    assert.ok(has("dialog", "Buy"));
    assert.match(says("title"), /\$25000/);
});

test("ten rounds in a row all end, and both sides can win", () => {
    world.say("!series 10");
    until(() => events("total").length > 0, 1400);
    const [t] = events("total");
    assert.equal(t.rounds, 10);
    console.log(JSON.stringify(t), JSON.stringify(events("result").map((r) => [r.winner, r.seconds, r.left, r.thrown, r.stuck])));
    assert.ok(t.attack > 0 && t.defence > 0);
    assert.deepEqual(events("error"), []);
});
