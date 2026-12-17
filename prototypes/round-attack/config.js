// PROTOTYPE - NOT FOR PRODUCTION
// Question: Интересно ли спланировать раунд за атаку (закуп, маршруты, стиль, задание, гранаты) и смотреть, как он разыгрывается сам?
// Date: 2026-12-15
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Prices, damage, armour penetration and fire rate are the CS2 numbers the person asked for
// (scripts/weapons.vdata as listed on steamanalyst.com/weapons/stats, Dec 2026).
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.4, min: 0, max: 1, step: 0.05 },
  // ---- Round ----
  round_time: { value: 40, min: 20, max: 90, step: 1 },        // s: bomb timer when the round starts (bomb already planted)
  start_money: { value: 800, min: 800, max: 16000, step: 50 }, // $ per fighter, both sides
  defenders: { value: 5, min: 1, max: 5, step: 1 },            // defence bots on the map
  defuse_time: { value: 4, min: 1, max: 15, step: 0.5 },       // s, always (the person's rule: no defuse kit)
  full_cover_h: { value: 1.75, min: 1, max: 3, step: 0.05 },  // m: a prop at least this tall (the blue container) blocks sight fully; lower ones (car, barrels) are low cover
  head_only_hit: { value: 0.4, min: 0.1, max: 1, step: 0.05 },  // x hit chance when low cover hides the body and only the head shows; such hits are headshots
  music_volume: { value: 0.5, min: 0, max: 1, step: 0.05 },  // the round theme, under the effects
  plant_alert_radius: { value: 6, min: 2, max: 15, step: 0.5 }, // m: an attacker this close to the bomb (same floor) sends every defender to the bomb
  guard_radius: { value: 4, min: 1, max: 12, step: 0.5 },     // m: fighters who reach the plant while a teammate defuses stop this close to the bomb and cover him
  defuse_margin: { value: 1.5, min: 0, max: 10, step: 0.5 },   // s: a kill-task fighter goes to defuse when the timer is below defuse_time + this
  bomb_kill_radius: { value: 27, min: 5, max: 40, step: 1 },   // m: everyone this close dies when it goes off
  // ---- Movement (1 cell of the map grid = 6 m on the map of 2026-12-16; it was 4 m) ----
  // Knife run speed (250 units/s in CS). On the map of 2026-12-16 (cells of 6 m) routes from spawn to the bomb are
  // Short ~95 m, Long ~94 m, Mid ~119 m, so 5.2 m/s gives the person's CS2 timings with a knife:
  // Short ~18.3 s (16–18), Long ~18.1 s (18–20), Mid ~22.9 s (22–24). Weapons scale it by speed / 250.
  knife_speed: { value: 5.2, min: 1.5, max: 10, step: 0.05 },   // m/s
  walk_ratio: { value: 0.52, min: 0.3, max: 0.9, step: 0.02 }, // walking speed / running speed
  check_ratio: { value: 0.85, min: 0.5, max: 1, step: 0.05 },  // extra slow-down while checking spots
  check_range: { value: 27, min: 5, max: 40, step: 1 },        // m: a spot this close and in sight gets checked
  check_time: { value: 0.45, min: 0.1, max: 2, step: 0.05 },   // s spent aiming into each spot
  // ---- Fighting ----
  sight_range: { value: 65, min: 15, max: 80, step: 1 },       // m
  hear_run_range: { value: 33, min: 0, max: 50, step: 1 },     // m: defenders hear a running attacker this close
  react_base: { value: 0.25, min: 0.05, max: 1.5, step: 0.05 },      // s: reaction to an enemy (user rule 2026-12-17: 0.25 s for everyone)
  react_holder: { value: 0.25, min: 0.05, max: 1.5, step: 0.01 },    // s: a defender holding an angle
  react_heard: { value: 0.2, min: 0.05, max: 1.5, step: 0.01 },     // s: a defender who heard the runner peeks him himself (user rule 2026-12-17): 0.05 s ahead, and the runner loses his check bonus
  react_prefire: { value: 0.2, min: 0.05, max: 1.5, step: 0.01 },   // s: whoever comes out on a hidden enemy and checks his spot sees him 0.05 s earlier
  react_checking: { value: 0.25, min: 0.05, max: 1.5, step: 0.01 },  // s: an attacker who checks spots, enemy elsewhere
  react_surprised: { value: 0.25, min: 0.05, max: 2, step: 0.01 },   // s: an attacker who does not check, enemy in a spot
  react_jitter: { value: 0.03, min: 0, max: 0.5, step: 0.01 },       // s: random spread on every reaction
  headshot_chance: { value: 0.2, min: 0, max: 0.8, step: 0.01 },     // share of hits that land on the head (x4 damage)
  range_scale: { value: 1.5, min: 0.5, max: 3, step: 0.1 },       // weapon ranges (ARMORY) x this: the map grew 1.5x on 2026-12-16
  spray_penalty: { value: 0.75, min: 0.3, max: 1, step: 0.05 },      // hit chance after the 4th bullet of a burst
  // ---- Stance (the person's rule: crouching > standing > walking > running for the shooter;
  // a running target is the hardest to hit, then a walking one). Ratios follow CS2 weapon
  // inaccuracy: AK-47 crouched 3.68 vs standing 4.9 (about 1.3x tighter); walking and running
  // spread it many times wider, so a moving shooter mostly misses. Hit and head multipliers.
  hit_crouch: { value: 1.25, min: 0.5, max: 2, step: 0.05 },
  hit_stand: { value: 1, min: 0.5, max: 2, step: 0.05 },
  hit_walk: { value: 0.45, min: 0.05, max: 1, step: 0.05 },
  hit_run: { value: 0.2, min: 0.02, max: 1, step: 0.02 },
  head_crouch: { value: 1.3, min: 0.5, max: 2, step: 0.05 },
  head_stand: { value: 1, min: 0.5, max: 2, step: 0.05 },
  head_walk: { value: 0.6, min: 0.1, max: 1, step: 0.05 },
  head_run: { value: 0.3, min: 0.05, max: 1, step: 0.05 },
  target_walk: { value: 0.85, min: 0.3, max: 1, step: 0.05 },  // hit chance against a walking target
  target_run: { value: 0.7, min: 0.2, max: 1, step: 0.05 },    // against a running one
  stop_run: { value: 0.4, min: 0, max: 1, step: 0.05 },        // s a runner still shoots as a runner after he stops
  stop_walk: { value: 0.15, min: 0, max: 1, step: 0.05 },      // s, the same for a walker
  draw_time: { value: 0.35, min: 0, max: 1, step: 0.05 },      // s to put the knife away and draw the gun
  // Cover (the person's rule, fighter = 1.8 m): crates 2/3 of a fighter, rims on upper-floor ledges 1/4.
  // Eyes: standing 1.6 m, crouching 1.1 m, so a standing fighter's head shows over a crate and a crouching one hides.
  crate_h: { value: 1.2, min: 0.4, max: 2.4, step: 0.1 },      // m
  rim_h: { value: 0.45, min: 0, max: 1.2, step: 0.05 },        // m
  // Mid and long doors, seen from the attack's side: left leaf open inward, right one outward (the person's pick)
  door_left_deg: { value: 35, min: 0, max: 90, step: 5 },      // degrees, away from the attack
  door_right_deg: { value: 20, min: 0, max: 90, step: 5 },     // degrees, toward the attack
  // ---- Defence styles ----
  react_peek: { value: 0.2, min: 0.05, max: 1, step: 0.01 },   // s: "Убийство" peeks first and shoots first
  peek_advantage: { value: 0, min: 0, max: 0.6, step: 0.01 },// s added to the reaction of whoever he peeks
  rat_spot_range: { value: 12, min: 2, max: 30, step: 1 },      // m: a hiding "Крыса" is only spotted this close (x1.5 by a spot-checker)
  change_wait: { value: 0.6, min: 0, max: 3, step: 0.1 },      // s with no enemy in sight before "Чейндж" moves after a kill
  change_range: { value: 30, min: 5, max: 50, step: 1 },       // m: how far "Чейндж" looks for a new spot
  t_nade_trigger: { value: 12, min: 2, max: 20, step: 1 },      // m: a defender throws when an attacker is this close to the target
  // ---- Grenades (ranges in map cells, as the person set them) ----
  smoke_range_cells: { value: 10, min: 2, max: 20, step: 1 },
  he_range_cells: { value: 6, min: 2, max: 20, step: 1 },
  flash_range_cells: { value: 6, min: 2, max: 20, step: 1 },
  grenade_fuse: { value: 1.6, min: 0.5, max: 3, step: 0.1 },     // s from the throw to a flash or HE going off
  throw_time: { value: 0.5, min: 0.1, max: 2, step: 0.1 },       // s the thrower stands still
  smoke_duration: { value: 18, min: 5, max: 30, step: 1 },       // s
  smoke_radius: { value: 5, min: 1, max: 9, step: 0.1 },       // m
  flash_radius: { value: 16, min: 4, max: 30, step: 1 },         // m
  flash_max: { value: 3.2, min: 0.5, max: 6, step: 0.1 },        // s blind right next to it
  he_damage: { value: 98, min: 20, max: 150, step: 1 },          // hp at the centre
  he_radius: { value: 8.9, min: 2, max: 15, step: 0.1 },         // m
  he_armor_pen: { value: 0.575, min: 0, max: 1, step: 0.025 },
  // molotov (defence) and incendiary (attack): CS2-like fire on the ground
  fire_range_cells: { value: 6, min: 2, max: 20, step: 1 },
  fire_duration: { value: 7, min: 2, max: 15, step: 0.5 },       // s
  fire_radius: { value: 3, min: 1, max: 6, step: 0.1 },          // m
  fire_dps: { value: 40, min: 5, max: 100, step: 1 },            // hp per second inside, armour does not help
};

// Weapons. side: ct, t or both. dmg: per bullet (per pellet for shotguns). pen: share of damage
// kept against armour. rpm: rounds per minute. rm: CS range modifier per 500 units (12.7 m).
// speed: move speed in units/s. acc: chance a stationary shot hits at close range (this game's
// own number). range: m where that chance falls to almost nothing.
window.ARMORY = {
  weapons: [
    { id: 'usp', name: 'USP-S', cls: 'pistol', side: 'ct', price: 200, dmg: 35, pen: 0.505, rpm: 353, rm: 0.99, speed: 240, acc: 0.5, range: 40, starter: true },
    { id: 'p2000', name: 'P2000', cls: 'pistol', side: 'ct', price: 200, dmg: 35, pen: 0.505, rpm: 353, rm: 0.91, speed: 240, acc: 0.48, range: 36 },
    { id: 'glock', name: 'Glock-18', cls: 'pistol', side: 't', price: 200, dmg: 30, pen: 0.47, rpm: 400, rm: 0.85, speed: 240, acc: 0.45, range: 32, starter: true },
    { id: 'duals', name: 'Dual Berettas', cls: 'pistol', side: 'both', price: 300, dmg: 38, pen: 0.575, rpm: 500, rm: 0.79, speed: 240, acc: 0.38, range: 30 },
    { id: 'p250', name: 'P250', cls: 'pistol', side: 'both', price: 300, dmg: 38, pen: 0.64, rpm: 400, rm: 0.85, speed: 240, acc: 0.46, range: 34 },
    { id: 'fiveseven', name: 'Five-SeveN', cls: 'pistol', side: 'ct', price: 500, dmg: 32, pen: 0.912, rpm: 400, rm: 0.823, speed: 240, acc: 0.47, range: 36 },
    { id: 'tec9', name: 'Tec-9', cls: 'pistol', side: 't', price: 500, dmg: 33, pen: 0.906, rpm: 500, rm: 0.831, speed: 240, acc: 0.42, range: 30 },
    { id: 'cz75', name: 'CZ75-Auto', cls: 'pistol', side: 'both', price: 500, dmg: 31, pen: 0.777, rpm: 600, rm: 0.776, speed: 240, acc: 0.38, range: 26 },
    { id: 'deagle', name: 'Desert Eagle', cls: 'pistol', side: 'both', price: 700, dmg: 53, pen: 0.932, rpm: 267, rm: 0.81, speed: 230, acc: 0.44, range: 45 },
    { id: 'r8', name: 'R8 Revolver', cls: 'pistol', side: 'both', price: 600, dmg: 86, pen: 0.932, rpm: 120, rm: 0.86, speed: 180, acc: 0.5, range: 45 },
    { id: 'mac10', name: 'MAC-10', cls: 'smg', side: 't', price: 1050, dmg: 29, pen: 0.575, rpm: 800, rm: 0.8, speed: 240, acc: 0.4, range: 30 },
    { id: 'mp9', name: 'MP9', cls: 'smg', side: 'ct', price: 1250, dmg: 26, pen: 0.6, rpm: 857, rm: 0.87, speed: 240, acc: 0.42, range: 32 },
    { id: 'mp7', name: 'MP7', cls: 'smg', side: 'both', price: 1400, dmg: 30, pen: 0.625, rpm: 750, rm: 0.85, speed: 220, acc: 0.42, range: 34 },
    { id: 'mp5', name: 'MP5-SD', cls: 'smg', side: 'both', price: 1400, dmg: 28, pen: 0.625, rpm: 750, rm: 0.85, speed: 235, acc: 0.42, range: 34 },
    { id: 'ump', name: 'UMP-45', cls: 'smg', side: 'both', price: 1200, dmg: 35, pen: 0.65, rpm: 667, rm: 0.75, speed: 230, acc: 0.4, range: 30 },
    { id: 'p90', name: 'P90', cls: 'smg', side: 'both', price: 2350, dmg: 26, pen: 0.69, rpm: 857, rm: 0.86, speed: 230, acc: 0.42, range: 34 },
    { id: 'bizon', name: 'PP-Bizon', cls: 'smg', side: 'both', price: 1300, dmg: 27, pen: 0.63, rpm: 750, rm: 0.8, speed: 240, acc: 0.38, range: 28 },
    { id: 'galil', name: 'Galil AR', cls: 'rifle', side: 't', price: 1800, dmg: 30, pen: 0.775, rpm: 667, rm: 0.98, speed: 215, acc: 0.44, range: 55 },
    { id: 'famas', name: 'FAMAS', cls: 'rifle', side: 'ct', price: 1950, dmg: 30, pen: 0.7, rpm: 667, rm: 0.96, speed: 220, acc: 0.44, range: 55 },
    { id: 'ak47', name: 'AK-47', cls: 'rifle', side: 't', price: 2700, dmg: 36, pen: 0.775, rpm: 600, rm: 0.98, speed: 215, acc: 0.47, range: 65 },
    { id: 'm4a4', name: 'M4A4', cls: 'rifle', side: 'ct', price: 2900, dmg: 33, pen: 0.7, rpm: 667, rm: 0.97, speed: 225, acc: 0.48, range: 65 },
    { id: 'm4a1s', name: 'M4A1-S', cls: 'rifle', side: 'ct', price: 2900, dmg: 38, pen: 0.7, rpm: 600, rm: 0.99, speed: 225, acc: 0.5, range: 65 },
    { id: 'sg553', name: 'SG 553', cls: 'rifle', side: 't', price: 3000, dmg: 30, pen: 1.0, rpm: 545, rm: 0.98, speed: 210, acc: 0.52, range: 75 },
    { id: 'aug', name: 'AUG', cls: 'rifle', side: 'ct', price: 3300, dmg: 28, pen: 0.9, rpm: 600, rm: 0.98, speed: 220, acc: 0.53, range: 75 },
    { id: 'ssg08', name: 'SSG 08', cls: 'sniper', side: 'both', price: 1700, dmg: 88, pen: 0.85, rpm: 48, rm: 0.98, speed: 230, acc: 0.8, range: 120 },
    { id: 'awp', name: 'AWP', cls: 'sniper', side: 'both', price: 4750, dmg: 115, pen: 0.975, rpm: 41, rm: 0.99, speed: 200, acc: 0.88, range: 140 },
    { id: 'scar20', name: 'SCAR-20', cls: 'sniper', side: 'ct', price: 5000, dmg: 80, pen: 0.825, rpm: 240, rm: 0.98, speed: 215, acc: 0.62, range: 110 },
    { id: 'g3sg1', name: 'G3SG1', cls: 'sniper', side: 't', price: 5000, dmg: 80, pen: 0.825, rpm: 240, rm: 0.98, speed: 215, acc: 0.62, range: 110 },
    { id: 'nova', name: 'Nova', cls: 'heavy', side: 'both', price: 1050, dmg: 26, pen: 0.5, rpm: 68, rm: 0.7, speed: 220, acc: 0.55, range: 14, pellets: 9 },
    { id: 'xm1014', name: 'XM1014', cls: 'heavy', side: 'both', price: 2000, dmg: 20, pen: 0.8, rpm: 171, rm: 0.7, speed: 215, acc: 0.55, range: 15, pellets: 6 },
    { id: 'mag7', name: 'MAG-7', cls: 'heavy', side: 'ct', price: 1300, dmg: 30, pen: 0.75, rpm: 71, rm: 0.45, speed: 225, acc: 0.6, range: 11, pellets: 8 },
    { id: 'sawedoff', name: 'Sawed-Off', cls: 'heavy', side: 't', price: 1100, dmg: 32, pen: 0.75, rpm: 71, rm: 0.45, speed: 210, acc: 0.55, range: 10, pellets: 8 },
    { id: 'm249', name: 'M249', cls: 'heavy', side: 'both', price: 5200, dmg: 32, pen: 0.8, rpm: 750, rm: 0.97, speed: 195, acc: 0.34, range: 50 },
    { id: 'negev', name: 'Negev', cls: 'heavy', side: 'both', price: 1700, dmg: 35, pen: 0.71, rpm: 800, rm: 0.97, speed: 150, acc: 0.3, range: 45 },
  ],
  gear: [
    { id: 'kevlar', name: 'Бронежилет', price: 650 },
    { id: 'helmet', name: 'Бронежилет + шлем', price: 1000, upgrade: 350 }, // 350 when the vest is already on
  ],
  grenades: [ // at most 4 per fighter: two flashes, one smoke, one HE, one fire grenade (CS2 prices)
    { id: 'flash', name: 'Флешка', price: 200, max: 2, rangeKey: 'flash_range_cells' },
    { id: 'smoke', name: 'Дым', price: 300, max: 1, rangeKey: 'smoke_range_cells' },
    { id: 'he', name: 'Осколочная (HE)', price: 300, max: 1, rangeKey: 'he_range_cells' },
    { id: 'molotov', name: 'Молотов', price: 400, max: 1, side: 't', fire: true, rangeKey: 'fire_range_cells' },
    { id: 'incgrenade', name: 'Зажигательная', price: 500, max: 1, side: 'ct', fire: true, rangeKey: 'fire_range_cells' },
  ],
  max_grenades: 4,
};

// The map: grid, spawn, bomb, drop zones and their routes. Cells are the person's A–I × 1–17
// grid ("Готовая карта с точками.jpg"); 1 cell = 6 m (map of 2026-12-16). Route waypoints are cells the fighter
// passes in order, with the floor level to snap to (-1, 0, +1) where two floors overlap.
window.MAPDATA = {
  grid: { colPx: 156.8, rowPx: 154, row0Px: 109 }, // px of the original map image
  // Areas are [colFrom, rowFrom, colTo, rowTo] on the grid: column A = 0..1, B = 1..2;
  // row 15 = 15..16. Spawn and zones as the person marked them (screenshot of 2026-12-15).
  spawn: { name: 'Спавн атаки', color: '#4c8fe0', area: [0.35, 15.0, 3.55, 15.7] },
  // The plant: the red patch the person marked on the reference (orange box around M2.7–N3.6
  // there, our F/G 2.9–3.9 on the upper floor). The bomb lies in it; defenders start on it.
  plant: { name: 'Плент', color: '#ff3b2f', area: [5.73, 2.88, 6.92, 3.88] },
  zone_join: 0.45, // grid cells: zones grow this far so Mid, Short and Long meet with no gaps (user rule 2026-12-17)
  zones: [
    { id: 'mid', name: 'Мид', color: '#b07cf0', areas: [[0.12, 8.6, 0.88, 10.3]],
      route: [['A7', -1], ['A5', -1], ['C4', -1], ['E4', -1], ['G4', -1], ['H4', 0], ['H3', 1], ['G2', 1]],
      note: 'Вниз по миду, через двери и под мостиком в туннель, выход на лонг и на точку' },
    { id: 'short', name: 'Шорт', color: '#35d0bd', areas: [[1.02, 10.3, 1.42, 11.5], [1.2, 10.9, 2.7, 11.5]],
      route: [['B8', 0], ['C7', 0], ['D6', 0], ['D5', 1], ['D4', 1], ['D3', 1], ['E2', 1]],
      note: 'Коридор шорта, лестница и мостик над туннелем на точку' },
    { id: 'long', name: 'Лонг', color: '#ff5a4a', areas: [[3.1, 11.8, 4.95, 13.2]],
      route: [['E12', 0], ['E9', 0], ['G9', 0], ['H7', 0], ['H4', 0], ['H3', 1], ['G2', 1]],
      note: 'Через деревянный проход E10, мимо машины и по пандусу на точку' },
  ],
};
