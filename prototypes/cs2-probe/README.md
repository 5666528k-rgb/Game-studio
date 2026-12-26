<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# CS2 probe: two bots, two routes, one camera

**Hypothesis.** A CS2 workshop map script (`cs_script`) can drive bots along routes the player drew and
make them shoot each other properly, so the autobattler could live inside CS2 as a game mode.

**Status.** All five trials done (2026-12-25): the hypothesis holds for two bots on open floor, for five against five on
Dust 2, for planning routes with the mouse inside CS2, and for one whole round (buy, plan, fight, result), both on a map of
our own and on the A half of Valve's Dust 2.
See Findings.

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

The trial runs on Valve's example map in an addon of its own, `cs2_probe`, so Valve's `cs_script_demo` stays untouched:

- `content/csgo_addons/cs2_probe/maps/scripts/`: the example's scripts, with `probe.js` saved as `hello.js` and our
  `setup.js` in place of the original (which forbids bots to die) and an empty `chess.js`; plus the example's `panorama` files.
- `game/csgo_addons/cs2_probe/`: `addoninfo.txt` and the example's `maps/cs_script_demo.vpk`.

1. Start CS2 from Steam, choose Workshop Tools, pick the addon `cs2_probe`.
2. In the console: `map_workshop cs2_probe cs_script_demo` (plain `map` answers "invalid map name").
3. Type `!series` in chat or `probe series` in the console: five fights in each mode. With no routes set, it lays them itself.
4. Planning screen: `!plan` or `probe plan`, `!stop` closes it. Its layout comes from `node scripts/make-layout.mjs`, which
   writes `panorama/`; copy it to the same place in the addon.
5. Own routes: `!a` and `!b` at each point (2 or more each), `!clear` to forget them. `!go engine`, `!go script`, `!stop`.

Five against five on a stock map (`squad.js`, no map of our own needed): copy `squad.js`, `squad.xml` and `squad.css` to the
same places, then in the console `map de_dust2`, join a team, `sv_cheats 1`, the two `ent_create` lines from the top of
`squad.js`, and `squad series`, `squad plan` or `squad stop`.

One whole round on our own map (`round.js`):

1. `node scripts/make-round-layout.mjs` writes the screens. `python3 map/make_map.py <xxx_mapname_xxx.vmap> round.vmap` builds the
   map from Valve's empty template (`content/csgo_addons/addon_template/maps/`, not kept here) and `map/round-map.json` for the tests.
2. Copy to `content/csgo_addons/cs2_probe/`: `maps/round.vmap`, `maps/scripts/round.js`, `panorama/layout/custom_game/round.xml`,
   `panorama/styles/custom_game/round.css`.
3. Open `round.vmap` in Hammer, F9, build world, entities, visibility and navigation, without lighting. The first build took 16 minutes.
4. The very first time in the game's console, so that CS2 compiles the screen: `sv_cheats 1`, then
   `ent_create custom_hud_layout {"targetname" "x" "layout" "panorama/layout/custom_game/round.xml"}` and `ent_fire x kill`.
5. `map_workshop cs2_probe round`, `mat_fullbright 1`. The buying screen opens by itself. `round series 5` plays rounds without the
   mouse, `round buy`, `round go`, `round stop`. Log lines start with `[ROUND]`.

The same round on Valve's Dust 2, A site only: copy `round.js`, `round.xml` and `round.css` as above, then in the console
`map de_dust2`, join a team, `sv_cheats 1` and

    ent_create custom_hud_layout {"targetname" "round_hud" "layout" "panorama/layout/custom_game/round.xml"}
    ent_create point_script {"targetname" "round_script" "cs_script" "maps/scripts/round.vjs"}

Its borders, site, hiding places, ways and camera are in `CONFIG.maps` of `round.js`. For another map add an entry there;
`round floor` writes the walkable cells to the save file, which shows where places can stand.

A map can carry the routes itself as entities named `route_a_1`, `route_a_2`, `route_b_1` and so on.

Routes and the last log lines are also written to the addon's save file. Results are console lines that start with `[PROBE]`: `convar` (does the setting exist in CS2), `error` (a call the
engine refused), `mover` (the engine ignored our velocity), `fight` and `total`.

## What counts as success

- `deviationMax` under about 40 units: the fighter keeps to its route.
- `walkedShare` near 1 and `stepMover` 0: the engine accepts our velocity.
- `kills` equal to `fights`, and shots and hits above zero.
- To the eye: legs move while running, the gun points at the enemy, shots can be seen and heard.

## Tests

`npm test` (Node 22, nothing to install).

## Findings

One clean series in real CS2, map freshly loaded, two bots, 5 fights a mode:

| Mode | Kills / fights | Shots | Hits | Largest step off the route | Share of asked distance walked |
|---|---|---|---|---|---|
| `engine` | 5 / 5 | 73 | 20 | 23 units | 0.96 |
| `script` | 5 / 5 | 16 | 11 | 21 units | 0.95 |

- The engine accepts our velocity: the fallback mover was never needed, and the poses change as the bots run.
- `engine`: muzzle flash, tracers, blood and bullet marks are the game's own. The bot's AI decides when it notices the
  enemy, sometimes before our own rule would, so reaction and accuracy are not ours to set exactly.
- `script`: reaction, aim and spread are ours. The game draws no shot, only our debug line.
- The top camera works through a spectating player.

Traps: `bot_stop` takes a string, a number throws. The example map has one spawn point a side, and the second bot gets
"Team is full" until `mp_randomspawn 1`. `Entities.Spawn` refuses spawn points. `bot_quota` above the bots already there,
together with `bot_add`, brings a third bot.

Planning screen (`!plan`), tried in real CS2 with one player:

- A script learns only the name of the clicked button, never where the mouse is. So the map is covered by 96 x 54
  see-through buttons, and the cell in the name is turned into a place on the floor. It held 160-175 frames a second
  on the test PC.
- Picking a fighter, adding points, picking a point up and putting it elsewhere, refusing a wall, Start, the fight and the
  return to the screen all work.
- Drawing or dragging with the button held does not work: clicks are the only mouse event, and under a fixed camera the
  player's view angles are locked to the camera, so mouse movement cannot be read either.
- One cell is about 19 units on the floor from 700 units up, and grows with the height: a big map needs zoom.
- The player must be alive to use the mouse, so the body is held above the camera. A spare bot may join: it is kicked.

Five against five on Dust 2 (`squad.js`), real CS2, one series of 5 fights a mode on default routes:

| Mode | Defence won | Attack won | Out of time (90 s) | Shots | Hits | Fighters stuck |
|---|---|---|---|---|---|---|
| `engine` | 3 | 0 | 2 | 1371 | 128 | 0 |
| `script` | 4 | 0 | 1 | 387 | 98 | 0 |

Two single fights more: defence won 3:0 on default routes, attack won 1:0 after one route was redrawn by hand.

- The API has no path-finding, so the script walks a player-sized box over the floor once at the start: about 4550 cells of
  40 units, 57,000 traces, 0.6 s of work spread over about 1.7 s. Routes then go around walls by A* on that grid.
- Ten fighters cost 0.2-0.35 ms a tick on average, 17 ms at worst (finding a new way).
- One click behind walls gives a whole route, through the tunnels too. Zoom and the return to the plan work.
- Roofs hide the fighters from above and they are tiny at full-map height, so the HUD marks them with dots.
- 60-70 frames a second with the whole map in view (window 1280x720, tools mode).
- Balance is not tuned: attackers walk in one by one and lose. The console said "bot skill = 0.05", so `bot_difficulty 3`
  probably did not reach the bots in `engine` mode.

More traps: a script cannot change the map (`map`, `changelevel` from ServerCommand do nothing) and cannot spawn
`custom_hud_layout`; its key wants `.xml`, not `.vxml`. `func_bomb_target` reports an origin near 0,0, so bomb sites need
coordinates or marks. Spawn points hang above the floor. For the Workshop we need a map of our own that carries the two entities.

One whole round on our own map (`round.js`), real CS2, two rounds by mouse and two series of five:

| Rounds | Attack won | Defence won | Bomb planted | Length |
|---|---|---|---|---|
| By mouse, first | 1 | 0 | 1 | 48 s |
| Series before the defuse fix | 1 | 4 (2 only because of the bug) | 5 | 30-66 s |
| By mouse, after the fix | 0 | 1 | 1 | 34 s |
| Series after the fix | 3 | 2 | 4 | 29-48 s |

- Buying by hand and by Фулл, routes, grenade targets with the time of the blast, the fight, the bomb and the result all work,
  and the next round starts from the result. Grenades are the game's own: smoke, flash, frag and fire fly, blind and hurt.
- The game's own bomb is not used: the script plants, defuses and blows up a bomb of its own.
- 100-150 frames a second in the fight, 0.3-0.5 ms a tick for the script. The first grenades after CS2 starts freeze the game
  for some seconds while it loads their effects.
- A map can be made by code: Hammer opens it and builds it without errors.
- **Lighting is open.** Hammer bakes light only on a graphics card with ray tracing, and the test PC (Radeon RX 570) has none.
  Without it the map is purple; `mat_fullbright 1` shows it evenly lit, smoke stays black, and that command is a cheat that
  players of a published map would not have.
- CS2 delivers no clicks at the right edge of the screen (from about x = 1765 of 1920), though the button lights up.
- Pictures in the screens: `url("s2r://panorama/images/icons/equipment/<name>.vsvg")` gives CS2's own icons; `file://{images}` does not compile.
  After a change in the css alone, save the xml too, or nothing is compiled again.
- First visibility pass: whole 64s for the outer walls and `visexclude` on inner walls and crates, or it never ends.
- Fighters end up on each other's heads at the bomb, so distances to it are measured along the floor.
- Bots still say "bot skill = 0.05" for most fighters, `bot_add ct expert` or not.

The same round on Valve's Dust 2, kept to the A site (`round.js`), real CS2, five a side:

| Rounds | Attack won | Defence won | Bomb planted | Length |
|---|---|---|---|---|
| Series before the kerb fix (5 of 6 logged) | 2 | 3 | 4 | 34-59 s |
| By mouse | 1 | 0 | 1 | 79 s |
| Series after the last fix | 2 | 4 | 4 | 24-72 s |

- Valve has no 2v2 version of Dust 2. The script shuts the middle, the B half and the terrorists' spawn, so long and catwalk are
  the two ways in. The rest of the map is still there to see. The whole half fits one fixed camera, no zoom is needed.
- The map has baked light, so no `mat_fullbright` is needed. About 40-80 frames a second by the overlay (tools mode, 1280x720 window), about 0.3 ms a tick for the script.
- Doorways can lie between two lines of the 40-unit grid (long doors did), so the grid also tries a little to the side.
- Along the site by the ramp runs a kerb that a trace climbs and a fighter does not: it is shut in the config. After that one
  fighter was held up for a second in six rounds, against nine times in the five rounds before.
- After the script is replaced while the map runs, the buy buttons keep the old marks until something is bought again.
- It only runs from the console on Valve's map, so it cannot be published like this.

### Fight changes after the playtest (2026-12-25)

The playtest said: grenades fly late, the fighters are tiny, there is nothing to do in the fight. On Dust 2, real CS2, after the changes:

| Rounds | Attack won | Defence won | Bomb planted | Length | Fighters stuck |
|---|---|---|---|---|---|
| By mouse, with a pause and orders | 0 | 1 | 1 | 31 s | 0 |
| Series, force buy, no orders | 4 | 1 | 5 | 33-61 s | 0 |

- **Grenades on time.** A planned grenade goes at its time from any place it can reach the target from. 62 planned throws: median 0.6 s
  late, 22 over a second, worst 3.9 s (it was 3-10 s). After 4 s the grenade is kept for the next enemy instead.
- **Closer camera.** It comes down to whoever is in contact and goes back up for the plan and the pause.
- **Pause with orders.** 10 s a round, in any pieces: a new way, a new grenade target, "Стоять". `host_timescale` 0.05 does the freezing;
  at 0 no click would arrive.
- **1024 ids.** A script can touch only 1024 panel ids and 1024 class names of one HUD layer, then CS2 only writes a warning and
  shows nothing new. A moving camera used them up in the second round, so all marks are now 480 dots moved by classes.
- Buttons stand at margins, not in a flow: in a 1280 wide window the flow rounded their size and the far ones drifted by 2%.
- Before the script is added, type `mp_warmup_start` in the console: scripts may not, and without warmup the game ends its own round
  and sends everybody home in the middle of ours.
- Enemies face to face inside smoke now see each other; before, two of them blocked each other for good.

Not checked: sound, two human players, play outside tools mode, publishing to the Workshop.

### Zones, a camera to move, fighters who fight (2026-12-25)

After playing it: "the bots walk past each other", "let me move the map", "zones instead of routes, as in our game". On Dust 2, real CS2:

| Eight rounds in a row, full buy, default zones | Attack won | Defence won | Fighters stuck |
|---|---|---|---|
| Both sides equally quick and steady | 0 | 8 | 0 |
| Attack quicker (0.2 s against 0.5 s) and steadier (0.8 degrees against 3) | 5 | 3 | 0 |

- **Zones.** Long, Mid and Short are named areas on the map. Pick a fighter, press a zone, and the whole way to the site is laid. In the pause
  a zone sends him another way from where he stands. Points can no longer be placed in the plan. Mid goes through the middle doors.
- **Camera.** Buttons, a click on the map, and the keys W, A, S and D, which the game does pass on while the HUD holds the mouse.
  In the fight "Следить" gives the camera back to the action.
- **Fighters.** They used to stand 3.5 s in contact and then walk on, saw 60 degrees to each side only, and most bots had the engine's
  skill 0.05. Now an enemy within 500 units or just called by a mate is noticed from any side, nobody walks on past a visible enemy
  (only the bomb, or a due grenade with the enemy far away, makes a fighter move on in turns), the script turns his eyes to the enemy with `SetEyeAngles` while the bot's
  AI fires, and an attacker who hits nothing for 3 s goes closer. `bot_difficulty 3` before `bot_add` gives skill 0.9-1.
- Equal skill favours whoever stands and waits. The numbers are `reaction` and `aim.error` in `CONFIG`; eight rounds are a small sample.

Not checked: the same as above.

### Ready for the Workshop (2026-12-26)

Valve's Dust 2 can't be uploaded, so this is our own yard again, as its own addon `site_call`.

- **Light without a ray tracing card.** `map/paint.py` paints our own pictures with the sun's light and shadows in them, and the materials
  are unlit (`csgo_unlitgeneric`). The map looks right with no baked light and no `mat_fullbright`. Smoke is a bit dark and patchy.
- **Starts by itself.** The script starts the warmup through `GameRules.StartWarmup()`; nothing is typed in the console.
- **Build.** Create the addon `site_call` in Workshop Tools first (it puts a template map over ours), then
  `python3 map/make_map.py <template.vmap> <content>/maps/site_call.vmap`, `python3 map/paint.py <content>`, copy `scripts/round.js` and
  `panorama/`, and build in Hammer with F9 and lightmaps off (16 min).
- **Upload.** Workshop Manager takes the whole addon: 37 files, 6.8 MB, script and HUD included. Text and cover are in `workshop/`.

- **Update.** Steam refuses a new upload ("code 15") while it still scans the last one; try again some minutes later. Re-Upload shows the
  description clipped and without its markup, so paste `workshop/description.txt` in full every time.

A local addon does not load in ordinary CS2 (`map_workshop site_call site_call`), so only an uploaded copy can be checked there.

Checked on the uploaded copy (id 3863366469) in ordinary CS2, on a stretched 4:3 screen: it starts by itself, and buying, the plan, the fight,
the pause (`bot_stop` and `host_timescale` are allowed there) and the result work, at 130-218 fps. Found and fixed there:

- The marks over the map stood 240 units to the right, because the HUD is only 1440 units wide on 4:3.
- CS2 drops clicks right of about 1050 of those 1440 units in the middle of the screen (of 1765 of 1920 on 16:9), though the button lights up.
  So the shop is narrow and moved left, and the lanes have buttons in the squad list too. A grenade aimed there needs the map moved first.

Not checked: other players' accounts, two players, sound.
