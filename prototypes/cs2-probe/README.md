<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# CS2 probe: two bots, two routes, one camera

**Hypothesis.** A CS2 workshop map script (`cs_script`) can drive bots along routes the player drew and
make them shoot each other properly, so the autobattler could live inside CS2 as a game mode.

**Status.** In progress (2026-12-24). The script has not run in CS2 yet. It passes its own tests on a crude
stand-in for the game, and a type check against Valve's `point_script.d.ts` as shipped in the npm package
`v8_scripting` 0.33.0. Neither shows how the real engine behaves.

## What the script API offers

- No command moves a bot to a point, finds a path or presses a bot's buttons.
- There are commands to set velocity, position and view angles, trace lines and bullets, deal damage,
  hang a camera above the map (experimental) and show buttons (experimental).

So the script steers the legs itself, and the probe compares two ways to shoot:

| Mode | Who aims and fires | Expected catch |
|---|---|---|
| `engine` | The bot's own AI | It may walk off the route or look elsewhere |
| `script` | The script, with traced bullets | No muzzle flash, sound or recoil from the game |

## How to run

1. In CS2 Workshop Tools open an addon whose map has a `point_script` entity (Valve's example `cs_script_demo` has one).
2. Put `scripts/probe.js` next to that map's scripts and select it in the entity's `cs_script` field.
3. Build and run the map, join a team.
4. Walk the first fighter's route and type `!a` at each point (2 or more). Do the same with `!b` for the second.
   The routes should meet where the fighters can see each other. They are saved between runs.
5. `!go engine` or `!go script` plays one fight, `!series` plays five of each, `!stop` gives the camera back.

A map can carry the routes itself as entities named `route_a_1`, `route_a_2`, `route_b_1` and so on.

Results are console lines that start with `[PROBE]`: `convar` (does the setting exist in CS2), `error` (a call the
engine refused), `mover` (the engine ignored our velocity), `fight` and `total`.

## What counts as success

- `deviationMax` under about 40 units: the fighter keeps to its route.
- `walkedShare` near 1 and `stepMover` 0: the engine accepts our velocity.
- `kills` equal to `fights`, and shots and hits above zero.
- To the eye: legs move while running, the gun points at the enemy, shots can be seen and heard.

## Tests

`npm test` (Node 22, nothing to install).

## Findings

None yet: waiting for the first run in CS2.
