// PROTOTYPE - NOT FOR PRODUCTION
// Question: Держит ли PvP-дуэль 1 на 1 (матч из 16 раундов, общий банк, 3 решения на бойца, колл капитана) внимание двух игроков?
// Date: 2026-12-21 (from the round prototype of 2026-12-15)
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Prices, damage, armour penetration and fire rate are tuned against the genre's usual numbers;
// every name in this file (game, weapons, places) is our own.
/** The game's name, in one place: the title screen, the tab and the header read it (the person's pick, 2026-12-21). */
window.GAME = { name: 'CSino Autochess', online: 'https://patch.gg/play/kuanysh-serikbayev/dust-autochess' }; // online: where the menu sends for a match over the network when this page cannot carry one
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.4, min: 0, max: 1, step: 0.05 },
  // ---- Round ----
  plant_at: { value: 20, min: 0, max: 60, step: 1 },           // s: a defender starts to plant the bomb at this second of the round (the person's rule, 2026-12-22)
  plant_time: { value: 2, min: 0.5, max: 10, step: 0.5 },      // s to plant it
  bomb_time: { value: 40, min: 10, max: 90, step: 1 },         // s from the plant to the blast: 20 + 2 + 40 keeps the round at about the 60 s the person asked for
  round_time: { value: 60, min: 20, max: 120, step: 1 },       // s: not planted by then, the attack wins the round
  pause_time: { value: 10, min: 0, max: 60, step: 1 },         // s of tactical pause per side and round, in as many pieces as it likes
  // ---- Match (ТЗ 2026-12-21: MR6, first to 7, sides swap after 6 rounds) ----
  half_rounds: { value: 8, min: 1, max: 15, step: 1 },        // rounds on each side: a match is two halves, all of them are played (the person's rule, 2026-12-27)
  freeze_time: { value: 0, min: 0, max: 90, step: 1 },        // s to plan a round; 0 = no limit (the person's rule, 2026-12-21: no timer)
  timeout_bonus: { value: 20, min: 5, max: 60, step: 1 },      // s a timeout adds, once per half
  call_delay: { value: 1.75, min: 0, max: 5, step: 0.05 },     // s between the captain's call and the fighters acting on it
  bot_ready_min: { value: 4, min: 0, max: 30, step: 0.5 },     // s: the bot presses READY somewhere in this window
  bot_ready_max: { value: 10, min: 0, max: 30, step: 0.5 },
  review_time: { value: 5, min: 0, max: 20, step: 0.5 },       // s the round review stays before the next round can be skipped to
  // ---- The replay, "Почему проиграли" and the dossier: they only show the round, nothing here changes it ----
  replay_rate: { value: 0.1, min: 0.05, max: 0.5, step: 0.05 },  // s between two pictures of the recording
  replay_moments: { value: 3, min: 1, max: 5, step: 1 },         // how many moments explain a round
  replay_lead: { value: 3.5, min: 0.5, max: 10, step: 0.5 },     // s shown before a moment
  replay_tail: { value: 1.5, min: 0, max: 5, step: 0.5 },        // s after it, then the replay stops
  replay_slow: { value: 0.4, min: 0.1, max: 1, step: 0.05 },     // x speed around the shot itself
  replay_fly: { value: 4, min: 1, max: 12, step: 0.5 },          // how briskly the camera flies to a moment
  replay_height: { value: 24, min: 10, max: 60, step: 1 },       // m above the ground at the least
  replay_trade: { value: 4, min: 1, max: 10, step: 0.5 },        // s: the killer falling within them counts as a trade
  replay_combo: { value: 4, min: 1, max: 10, step: 0.5 },        // s between two kills of one enemy that make one moment
  replay_gun_gap: { value: 3, min: 0, max: 20, step: 1 }, // $ by which the enemy's gun must be dearer to be named as the reason
  dossier_plant: { value: 12, min: 4, max: 30, step: 1 },        // m around the bomb that the dossier calls the plant and no line
  // ---- Economy: one bank per squad (amounts are per fighter and paid x5 into the bank) ----
  start_money: { value: 2, min: 0, max: 50, step: 1 }, // $ per fighter at the start of each half
  max_bank: { value: 50, min: 1, max: 200, step: 1 },
  win_elim: { value: 7, min: 0, max: 50, step: 1 },      // per fighter: won by killing everyone
  win_obj: { value: 7, min: 0, max: 50, step: 1 },       // per fighter: won by the bomb (defused or gone off)
  loss_base: { value: 3, min: 0, max: 50, step: 1 },     // per fighter: first loss in a row
  loss_step: { value: 1, min: 0, max: 50, step: 1 },      // per further loss in a row
  loss_max: { value: 7, min: 0, max: 50, step: 1 },
  atk_price: { value: 1, min: 0.5, max: 1.5, step: 0.05 },     // price multiplier for the attack (ТЗ: lower it if the defence is too strong)
  defenders: { value: 5, min: 1, max: 5, step: 1 },            // defence bots on the map
  defuse_time: { value: 4, min: 1, max: 15, step: 0.5 },       // s; the card "Сапёрный набор" changes it for a round
  full_cover_h: { value: 1.75, min: 1, max: 3, step: 0.05 },  // m: a prop at least this tall (the blue container) blocks sight fully; lower ones (car, barrels) are low cover
  head_only_hit: { value: 0.4, min: 0.1, max: 1, step: 0.05 },  // x hit chance when low cover hides the body and only the head shows; such hits are headshots
  music_volume: { value: 0.5, min: 0, max: 1, step: 0.05 },  // the round theme, under the effects
  plant_alert_radius: { value: 6, min: 2, max: 15, step: 0.5 }, // m: an attacker this close to the bomb (same floor) sends every defender to the bomb
  guard_radius: { value: 4, min: 1, max: 12, step: 0.5 },     // m: fighters who reach the plant while a teammate defuses stop this close to the bomb and cover him
  defuse_margin: { value: 1.5, min: 0, max: 10, step: 0.5 },   // s: a kill-task fighter goes to defuse when the timer is below defuse_time + this
  bomb_kill_radius: { value: 27, min: 5, max: 40, step: 1 },   // m: everyone this close dies when it goes off
  // ---- Movement (1 cell of the map grid = 6 m on the map of 2026-12-16; it was 4 m) ----
  // Knife run speed (250 units/s in the genre). On the map of 2026-12-16 (cells of 6 m) routes from spawn to the bomb are
  // Short ~95 m, Long ~94 m, Mid ~119 m, so 5.2 m/s gives the timings the person set, with a knife:
  // Short ~18.3 s (16–18), Long ~18.1 s (18–20), Mid ~22.9 s (22–24). Weapons scale it by speed / 250.
  knife_speed: { value: 5.2, min: 1.5, max: 10, step: 0.05 },   // m/s
  walk_ratio: { value: 0.52, min: 0.3, max: 0.9, step: 0.02 }, // walking speed / running speed
  check_ratio: { value: 0.85, min: 0.5, max: 1, step: 0.05 },  // extra slow-down while checking spots
  check_range: { value: 27, min: 5, max: 40, step: 1 },        // m: a spot this close and in sight gets checked
  check_time: { value: 0.25, min: 0.1, max: 2, step: 0.05 },   // s spent aiming into each spot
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
  // a running target is the hardest to hit, then a walking one). Ratios follow the genre's usual weapon
  // inaccuracy: a rifle crouched is about 1.3x tighter than standing; walking and running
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
  // ---- What a squad knows (the person's rule, 2026-12-23): one fighter sees an enemy, all of them know ----
  intel_time: { value: 8, min: 1, max: 30, step: 0.5 },         // s a sighting is worth acting on
  intel_near: { value: 3, min: 0.5, max: 10, step: 0.5 },      // m: the enemy is where he was called, so he is met ready
  react_intel: { value: 0.2, min: 0.05, max: 1, step: 0.01 },  // s: reaction to an enemy met where a teammate called him (0.05 s ahead, as for a checked spot)
  ghost_time: { value: 10, min: 1, max: 60, step: 1 },         // s the last seen enemy stays on the player's map as a fading figure
  assist_range: { value: 40, min: 0, max: 120, step: 1 },      // m on foot: attackers this near to a called enemy leave their way and go for him
  assist_helpers: { value: 2, min: 0, max: 4, step: 1 },       // attackers sent to one enemy: the first straight, the others from behind
  assist_spare: { value: 8, min: 0, max: 30, step: 1 },        // s the bomb must leave over after walking to it and defusing, or nobody turns aside
  flank_front: { value: 16, min: 0, max: 40, step: 1 },        // m before the enemy's face the one going round him keeps out of
  flank_max: { value: 1.7, min: 1, max: 4, step: 0.1 },        // x assist_range: the longest way round
  // ---- A better gun from the dead (the person's rule, 2026-12-23): the numbers are mine ----
  pickup_range: { value: 12, min: 0, max: 60, step: 1 },       // m on foot: how far a fighter goes for the gun of anyone, friend or enemy, who fell near him
  pickup_killer: { value: 25, min: 0, max: 80, step: 1 },      // m on foot: how far the killer himself goes for it
  pickup_gain: { value: 1, min: 1, max: 20, step: 1 },    // $ dearer than his own, or it is not better: an AK-47 and an M4A1 count as equal
  pickup_time: { value: 0.5, min: 0, max: 3, step: 0.1 },      // s standing over the gun
  nade_info: { value: 5, min: 0, max: 15, step: 0.5 },         // s: fighters throw at an enemy called this lately; 0 = they never throw by themselves on a call
  nade_gap: { value: 2.5, min: 0, max: 15, step: 0.5 },        // s between two such throws of one squad
  nade_safe: { value: 1.5, min: 0, max: 6, step: 0.5 },        // m past the blast or the fire where no teammate may stand
  // ---- Smoke, fire and falling back (the person's rules, 2026-12-23) ----
  fighter_lift: { value: 0.35, min: 0, max: 1, step: 0.05 },      // how much of its own colour a fighter's cloth gives back, so a dark uniform in the shade does not turn black
  plan_light: { value: 5, min: 0, max: 30, step: 1 },           // m around each own fighter the fog of war leaves lit while the round is planned
  eco_he: { value: 10000, min: 0, max: 40000, step: 500 },      // $ in the bank above which an eco buys everyone an HE (the person's rule, 2026-12-24)
  eco_guns: { value: 12000, min: 0, max: 40000, step: 500 },    // $ above which it also buys the two at the ends of the start line a heavy pistol
  smoke_depth: { value: 3, min: 0, max: 9, step: 0.5 },        // m of smoke a fighter standing in it sees through; past that, and across a cloud, nothing
  smoke_hit: { value: 0.6, min: 0.1, max: 1, step: 0.05 },     // x hit chance for a shooter who stands in smoke
  smoke_react: { value: 0.1, min: 0, max: 0.5, step: 0.01 },   // s slower to react while in smoke; first-look bonuses are lost too
  smoke_peek: { value: 0.1, min: 0, max: 0.5, step: 0.01 },    // s: whoever is outside sees the one in the smoke this much earlier
  hazard_stop: { value: 1.2, min: 0.5, max: 5, step: 0.1 },    // m before smoke where a fighter told to wait stops
  fall_range: { value: 20, min: 5, max: 60, step: 1 },         // m on foot: how far the next hiding place may be; he leaves when he is hit
  fall_pause: { value: 3, min: 0, max: 15, step: 0.5 },        // s before he may fall back again
  // ---- Roles and tactics (the person's rules, 2026-12-24) ----
  support_gap: { value: 2.5, min: 1, max: 10, step: 0.5 },     // m a Support keeps behind the one he follows
  support_peek: { value: 0.8, min: 0.3, max: 5, step: 0.1 },   // m behind him while the first looks into a spot, comes out on one or fights: both step out together
  support_catch: { value: 1.15, min: 1, max: 2, step: 0.05 },  // x the first one's speed while the Support catches up with him
  past_rounds: { value: 1, min: 1, max: 5, step: 1 },          // the calm Entry checks the hiding places held by the enemy in this many last rounds (the person's word, 2026-12-27: only the last one)
  shot_alert: { value: 3, min: 0, max: 10, step: 0.5 },        // s after being shot at, or after taking a dead man's place, that even "Без чека" looks into the called spots
// ---- The defence's Lurker (the person's rule, 2026-12-27: he does not sit, he comes from behind): the numbers are mine ----
  lurk_think: { value: 0.8, min: 0.2, max: 3, step: 0.1 },     // s between two looks at where the attack is and how to get round it
  lurk_memory: { value: 6, min: 1, max: 20, step: 0.5 },       // s he keeps in mind where an attacker was last heard or called
  lurk_avoid: { value: 8, min: 1, max: 30, step: 1 },          // x the length of his way over ground an attacker looks at (lurk_front m before his face)
  lurk_front: { value: 26, min: 0, max: 60, step: 1 },         // m
  lurk_hold: { value: 6, min: 0, max: 20, step: 0.5 },         // s a round he may stand behind a corner until a man turns away or goes by
  lurk_reach: { value: 60, min: 10, max: 150, step: 5 },       // m on foot: how far a place to let the attack run past may be
  lurk_deep: { value: 24, min: 0, max: 80, step: 1 },          // m on foot from the bomb: nearer than this he looks for no such place, nobody would run past it
  lurk_clear: { value: 30, min: 0, max: 80, step: 1 },         // m: no attacker who has yet to pass him may be this near when he comes out
  lurk_wait: { value: 32, min: 5, max: 60, step: 1 },          // s of the round after which he comes out whatever happens
  lurk_quiet: { value: 14, min: 0, max: 40, step: 1 },         // m from his man where he goes on at a walk
  lurk_back: { value: 0.3, min: 0, max: 1, step: 0.05 },       // s later an attacker reacts to the Lurker who has got behind his back
  bot_lurk: { value: 0.5, min: 0, max: 1, step: 0.05 },        // how often the bot's defence sends one Lurker
  bot_near: { value: 15, min: 4, max: 60, step: 1 },           // m from the bomb: closer hiding places a bot takes gladly, farther ones less and less
  look_turn: { value: 3, min: 1, max: 8, step: 0.5 },           // s: a hiding place with two ways to look, so long at each while nobody is known of
  look_free: { value: 0.6, min: 0, max: 1.5, step: 0.05 },      // rad: this near to a drawn way he turns right at the place where the enemy will come out
  bot_near_pow: { value: 2, min: 0, max: 6, step: 0.5 },       // how fast its liking falls with the distance
  // ---- The defence's Anchor, Support and Sniper (the person's rules, 2026-12-27): the numbers are mine ----
  fight_fresh: { value: 2, min: 0.5, max: 6, step: 0.5 },      // s after a shot that a fight is still going on
  open_near: { value: 8, min: 2, max: 25, step: 1 },           // m: an enemy this close leaves a hidden defender no choice, he comes out first
  sure_hp: { value: 45, min: 0, max: 100, step: 5 },           // the calm Support shoots at an enemy with no more health than this
  sure_range: { value: 22, min: 5, max: 60, step: 1 },         // m: or this close to one who looks elsewhere
  anchor_brave: { value: 2, min: 1, max: 5, step: 1 },         // the aggressive Anchor starts the fight against no more enemies than this
  anchor_moves: { value: 2, min: 0, max: 6, step: 1 },         // times a round he takes a better place
  anchor_reach: { value: 26, min: 5, max: 60, step: 1 },       // m: how far that place may be
  hide_again: { value: 2.5, min: 0, max: 10, step: 0.5 },      // s of quiet before he hides again
  change_clear: { value: 15, min: 3, max: 40, step: 1 },       // m: no other enemy known this near, then the calm Anchor changes his cover after a kill
  bomb_nade_near: { value: 14, min: 4, max: 40, step: 1 },     // m from the bomb: attackers this near bring fire or smoke onto it
  screen_hp: { value: 100, min: 10, max: 100, step: 5 },        // a teammate under fire with no more health than this gets a smoke before him
  aid_reach: { value: 60, min: 10, max: 150, step: 5 },        // m: how far the aggressive Support runs to a fight
  aid_quiet: { value: 4, min: 1, max: 15, step: 0.5 },         // s without news before he goes back into a hiding place
  guard_from: { value: 20, min: 0, max: 50, step: 1 },         // m: a defender who sees the bomb from his place this near defends it from there
  react_snipe: { value: 0.12, min: 0.03, max: 1, step: 0.01 }, // s: the Sniper's reaction on the way he was aiming at
  // ---- Magazines (the person's rule, 2026-12-27; mag and load of each gun are in ARMORY): the numbers are mine ----
  reload_low: { value: 0.35, min: 0, max: 0.9, step: 0.05 },   // share of the magazine: with this little left he fills up in a quiet moment
  reload_quiet: { value: 1.2, min: 0, max: 6, step: 0.1 },     // s without shots from him or at him that make a quiet moment
  reload_cover: { value: 8, min: 0, max: 25, step: 1 },        // m on foot he runs out of an enemy's sight with an empty gun
  // ---- The attack's Entry, Support and Sniper, and a man on fire (the person's rules, 2026-12-27): the numbers are mine ----
  support_lag: { value: 8, min: 0, max: 40, step: 1 },         // m he may fall behind his place after the Entry for a look into a hiding place
  lurk_short: { value: 40, min: 0, max: 80, step: 1 },         // m from the bomb where the attack's Lurker goes at a quiet walk until an enemy is known
  lurk_late: { value: 24, min: 5, max: 60, step: 1 },          // s of the round after which he runs again
  plant_smoke: { value: 14, min: 3, max: 30, step: 1 },        // m from the bomb: the Entry throws the smoke he has carried onto it
  burn_cry: { value: 1.2, min: 0.3, max: 5, step: 0.1 },       // s between two sounds of a burning fighter's clothes, each gives his place away
  burn_hear: { value: 45, min: 5, max: 120, step: 5 },         // m: enemies this near hear him and know where he is
  burn_fresh: { value: 3, min: 0.5, max: 10, step: 0.5 },      // s after such a sound that every attacker near turns aside for him
  // ---- The camera and the fight in words (the person's rules, 2026-12-27) ----
  squad_pad: { value: 0.7, min: 0, max: 5, step: 0.1 },        // m round the five in the purchase and the plan
  fight_pad: { value: 4, min: 0, max: 20, step: 0.5 },         // m round the living squad in the fight
  fight_near: { value: 40, min: 15, max: 120, step: 1 },       // m: the camera of the whole squad comes no closer
  cam_pull: { value: 3, min: 0.2, max: 8, step: 0.1 },         // s the camera draws back after the start
  words_join: { value: 2.5, min: 0, max: 10, step: 0.5 },      // s: hits of one shooter on one man this close together are one line
  // ---- Routes (the person's rule, 2026-12-24: a rush takes the shortest way, a check comes out wide, along the far wall): the numbers are mine ----
  lane_width: { value: 6, min: 2, max: 15, step: 0.5 },        // m either side of a line that still count as the same lane
  wide_reach: { value: 7, min: 0, max: 15, step: 0.5 },        // m a checking fighter steps off the shortest way to come out wide; 0 = never
  wide_gain: { value: 0.6, min: 0, max: 5, step: 0.1 },        // m he must win from the corner, or he does not step aside
  wide_turn: { value: 4, min: 0, max: 10, step: 0.5 },         // m he keeps from the inner side of a turn
  wide_end: { value: 10, min: 0, max: 30, step: 1 },          // m before the bomb where the stepping aside ends: he is on the plant
  wide_apart: { value: 3, min: 1, max: 10, step: 0.5 },        // m between two such steps
  // ---- Grenades on the line (the person's rule, 2026-12-24): how far ahead of himself a fighter throws onto his own line, m. The numbers are mine ----
  lead_smoke: { value: 45, min: 5, max: 60, step: 1 },
  lead_flash: { value: 22, min: 5, max: 36, step: 1 },         // far enough not to blind himself
  lead_he: { value: 22, min: 5, max: 36, step: 1 },
  lead_molotov: { value: 34, min: 5, max: 36, step: 1 },       // it burns out before he gets there
  nade_snap: { value: 3, min: 0, max: 10, step: 0.5 },         // m from the line where a dragged grenade still lies on it
  trade_bonus: { value: 0.1, min: 0, max: 0.3, step: 0.01 },   // s off a Support's reaction to whoever just killed a teammate
  trade_range: { value: 18, min: 5, max: 40, step: 1 },        // m: a teammate this close counts as his to trade
  rotate_range: { value: 45, min: 10, max: 80, step: 1 },      // m: on "Rotate on noise" free defenders this far from the noise move to it
  // ---- Grenades (ranges in map cells, as the person set them) ----
  smoke_range_cells: { value: 10, min: 2, max: 20, step: 1 },
  flash_range_cells: { value: 6, min: 2, max: 20, step: 1 },
  grenade_fuse: { value: 1.6, min: 0.5, max: 3, step: 0.1 },     // s from the throw to a flash going off
  nade_time_min: { value: 8, min: 1, max: 30, step: 1 },        // s of the round: the earliest throw the player may set (the person's rule, 2026-12-29)
  nade_time_max: { value: 40, min: 10, max: 60, step: 1 },      // s: the latest one
  throw_time: { value: 0.5, min: 0.1, max: 2, step: 0.1 },       // s the thrower stands still
  smoke_duration: { value: 18, min: 5, max: 30, step: 1 },       // s
  smoke_radius: { value: 5, min: 1, max: 9, step: 0.1 },       // m
  flash_radius: { value: 16, min: 4, max: 30, step: 1 },         // m
  flash_max: { value: 3.2, min: 0.5, max: 6, step: 0.1 },        // s blind right next to it
  he_range_cells: { value: 6, min: 2, max: 20, step: 1 },
  he_damage: { value: 98, min: 20, max: 150, step: 1 },          // hp at the centre, less towards the edge
  he_radius: { value: 8.9, min: 2, max: 15, step: 0.1 },         // m
  he_armor_pen: { value: 0.575, min: 0, max: 1, step: 0.025 },   // share of the damage that goes through armour
  // fire bottle (both sides): fire on the ground
  fire_range_cells: { value: 6, min: 2, max: 20, step: 1 },
  fire_duration: { value: 7, min: 2, max: 15, step: 0.5 },       // s
  fire_look: { value: 9, min: 1, max: 30, step: 1 },            // m of his way he watches for flames: nobody walks into them (the person's rule, 2026-12-27)
  fire_edge: { value: 0.7, min: 0.3, max: 3, step: 0.1 },       // m before the flames where he stops when there is no quicker way round
  fire_radius: { value: 3, min: 1, max: 6, step: 0.1 },          // m
  // ---- Hens: only for the look, they change nothing in the round (where they live: MAPDATA.hens) ----
  hen_size: { value: 1.35, min: 0.8, max: 3, step: 0.05 },       // times a real hen (0.4 m), so they can be made out from above
  hen_walk: { value: 0.55, min: 0.1, max: 2, step: 0.05 },       // m/s
  hen_run: { value: 3.4, min: 1, max: 7, step: 0.1 },            // m/s when scared
  hen_roam: { value: 3.5, min: 1, max: 10, step: 0.5 },          // m from home a calm hen wanders
  hen_scare: { value: 2.6, min: 0.5, max: 8, step: 0.1 },        // m: a fighter moving this near scares her
  hen_noise: { value: 11, min: 2, max: 40, step: 1 },            // m: a shot or an explosion this near scares her
  buff_aim_floor: { value: 0.5, min: 0, max: 1, step: 0.05 },    // a shot never drops below this share of its own hit chance
  // ---- Slot machines (the person's rules, 2026-12-30 and 31); what they give and how often is SLOTS below ----
  start_gap: { value: 1.6, min: 0.8, max: 5, step: 0.1 },        // m between two attackers who start at the same zone
  spin_price: { value: 1, min: 0, max: 10, step: 1 },            // coins for another spin; there is no limit on their number
  hold_price: { value: 1, min: 0, max: 10, step: 1 },            // coins for each reel left as it is (two at most)
  coin_prize: { value: 1, min: 0, max: 50, step: 1 },            // coins for three coins in a row
  bot_spins: { value: 6, min: 0, max: 40, step: 1 },             // the bot spins one machine again at most so many times
  bot_reserve: { value: 3, min: 0, max: 50, step: 1 },           // coins the bot keeps for the next round
  bot_gun: { value: 4, min: 0, max: 10, step: 0.5 },             // coins of gun per fighter it is content with
  bot_armor: { value: 3, min: 0, max: 6, step: 0.5 },            // the same for armour: 6 is new armour with a helmet
  bot_hunt: { value: 14, min: 0, max: 50, step: 1 },             // with more coins than this and two jokers it tries for the third
  prize_aim: { value: 0.2, min: 0, max: 1, step: 0.05 },         // three M24 in a row: every fighter's chance to hit is this much higher to the end of the round
  // ---- Player cards (the person's idea, 2026-12-24; rules and cards in players.js): 60 on the card changes nothing, every point away from it does ----
  card_aim: { value: 0.006, min: 0, max: 0.02, step: 0.001 },    // of the hit chance per point of "Точность": 90 hits 18% more often than 60
  card_react: { value: 0.002, min: 0, max: 0.004, step: 0.0005 },// s off the reaction per point of "Реакция": ten points are one "Тренер: реакция"
  card_head: { value: 0.003, min: 0, max: 0.01, step: 0.001 },   // added to the share of hits on the head per point of "Хедшоты"
  card_bot_follow: { value: 0.5, min: 0, max: 1, step: 0.1 },    // how far the bot's squad goes after the player's rating, away from 60 (1 = always as strong)
  card_start_coins: { value: 600, min: 0, max: 10000, step: 50 },// coins a new captain has (only earned in the game, never sold)
  card_win: { value: 300, min: 0, max: 5000, step: 10 },         // coins for a match won
  card_draw: { value: 200, min: 0, max: 5000, step: 10 },        // for a draw
  card_loss: { value: 120, min: 0, max: 5000, step: 10 },        // and lost
  fire_dps: { value: 40, min: 5, max: 100, step: 1 },            // hp per second inside, armour does not help
};

// Weapons: four tiers (ТЗ 5.5), every name our own. dmg: per bullet (per pellet for shotguns).
// pen: share of damage kept against armour. rpm: rounds per minute. rm: range modifier per 12.7 m.
// speed: move speed (250 = with a knife). acc: chance a stationary shot hits at close range.
// price: coins, 1 = $500 of CS2; nothing is sold, a survivor keeps the dearer gun.
// range: m where that chance falls to almost nothing. kill: coins into the bank for a kill with it.
window.ARMORY = {
  tiers: [['pistol', tr('Пистолеты')], ['smg', tr('ПП и дробовики')], ['rifle', tr('Винтовки')], ['sniper', tr('Снайперская')]],
  weapons: [
    { id: 'p_std', name: 'M9', cls: 'pistol', price: 0, dmg: 33, pen: 0.5, rpm: 380, mag: 15, load: 2.0, rm: 0.9, speed: 240, acc: 0.48, range: 36, kill: 1, starter: true },
    { id: 'p_heavy', name: 'M1911', cls: 'pistol', price: 1, dmg: 53, pen: 0.93, rpm: 267, mag: 7, load: 2.0, rm: 0.81, speed: 230, acc: 0.45, range: 45, kill: 1 },
    { id: 'smg', name: 'PP-91', cls: 'smg', price: 2, dmg: 28, pen: 0.6, rpm: 820, mag: 30, load: 2.3, rm: 0.84, speed: 240, acc: 0.42, range: 32, kill: 1 },
    { id: 'shotgun', name: 'KS-23', cls: 'smg', price: 2, dmg: 26, pen: 0.5, rpm: 68, mag: 3, load: 2.8, rm: 0.7, speed: 220, acc: 0.55, range: 14, pellets: 9, kill: 2 },
    { id: 'rifle_a', name: 'AK-47', cls: 'rifle', price: 5, dmg: 36, pen: 0.775, rpm: 600, mag: 30, load: 2.5, rm: 0.98, speed: 215, acc: 0.47, range: 65, kill: 1 },
    { id: 'rifle_b', name: 'M4A1', cls: 'rifle', price: 6, dmg: 34, pen: 0.7, rpm: 640, mag: 30, load: 2.5, rm: 0.98, speed: 225, acc: 0.5, range: 65, kill: 1 },
    { id: 'sniper', name: 'M24', cls: 'sniper', price: 10, dmg: 115, pen: 0.975, rpm: 41, mag: 5, load: 3.0, rm: 0.99, speed: 200, acc: 0.88, range: 140, kill: 0 },
    // CS2 numbers: tradeit.gg/blog/cs2-weapon-stats and bloxodes.com/wiki/counter-strike-2/weapons, read 2026-12-31; accuracy and range are ours
    { id: 'aug', name: 'StG 77', cls: 'rifle', price: 7, dmg: 28, pen: 0.9, rpm: 600, mag: 30, load: 3.3, rm: 0.98, speed: 220, acc: 0.53, range: 72, kill: 1 },
    { id: 'ssg', name: 'SSG 69', cls: 'sniper', price: 3, dmg: 88, pen: 0.85, rpm: 48, mag: 10, load: 3.7, rm: 0.98, speed: 230, acc: 0.8, range: 120, kill: 1 },
    { id: 'p90', name: 'P90', cls: 'smg', price: 5, dmg: 26, pen: 0.69, rpm: 857, mag: 50, load: 3.3, rm: 0.86, speed: 230, acc: 0.43, range: 34, kill: 1 },
    { id: 'bizon', name: 'PP-19', cls: 'smg', price: 3, dmg: 27, pen: 0.63, rpm: 750, mag: 64, load: 2.4, rm: 0.8, speed: 240, acc: 0.41, range: 30, kill: 1 },
  ],
  // how a weapon sits in the hands: length in metres (a little over life size, to read from above), the grip under the
  // slide and the forend for the left hand, both in the model's own units (x along the barrel from the centre, y up)
  hold: {
    p_std: { len: 0.32, grip: [-0.33, 0.31] },
    p_heavy: { len: 0.34, grip: [-0.37, 0.26] },
    smg: { len: 0.46, grip: [-0.34, 0.19], fore: [0.3, -0.15] },
    shotgun: { len: 1.1, grip: [-0.33, 0.09], fore: [0.2, -0.02] },
    rifle_a: { len: 0.98, grip: [-0.24, 0.04], fore: [0.22, 0.05] },
    rifle_b: { len: 0.94, grip: [-0.28, -0.05], fore: [0.22, 0.04] },
    sniper: { len: 1.25, grip: [-0.52, -0.1], fore: [-0.05, -0.1] },
    aug: { len: 0.86, grip: [-0.01, -0.06], fore: [0.25, -0.06] },
    ssg: { len: 1.15, grip: [-0.17, -0.05], fore: [0.18, 0] },
    p90: { len: 0.56, grip: [0.12, -0.11], fore: [0.3, -0.12] },
    bizon: { len: 0.72, grip: [-0.12, -0.07], fore: [0.25, -0.02] },
  },
  armor: [ // index = armour level on a fighter
    { id: 'none', name: tr('Без брони'), price: 0 },
    { id: 'vest', name: tr('Броня без шлема'), price: 1 },
    { id: 'helmet', name: tr('Броня со шлемом'), price: 2 },
  ],
  grenades: [ // a slot of its own for every kind on each fighter (the person's rule, 2026-12-23); CS2 prices, where the attackers' fire grenade costs $500 since May 2024
    { id: 'flash', name: tr('Флеш'), price: 1, rangeKey: 'flash_range_cells' },
    { id: 'smoke', name: tr('Дым'), price: 1, rangeKey: 'smoke_range_cells' },
    { id: 'he', name: tr('Осколочная'), price: 1, rangeKey: 'he_range_cells' },
    { id: 'molotov', name: tr('Молотов'), price: 1, by: { atk: { name: tr('Зажигательная'), price: 1 } }, fire: true, rangeKey: 'fire_range_cells' },
  ],
};

// The map: grid, spawn, bomb, drop zones and their routes. Its plan is tools/map/layout.py: sizes, floor heights, crates and barrels
// as on Dust 2 (the person's choice, 2026-12-25). Cells are A–K x 1–16, 6 m each, A1 in the north-west corner. Route waypoints are
// cells the fighter passes in order, with the floor level to snap to (-1, 0, +1) where two floors overlap.
window.MAPDATA = {
  grid: { colPx: 157.3, rowPx: 157.3, row0Px: 0 }, // 157.3 units = 6 m
  // Areas are [colFrom, rowFrom, colTo, rowTo] on the grid: column A = 0..1, B = 1..2; row 15 = 15..16.
  // The open side: no outer wall in front of the attack's start (from x0 to x1 at z), and the sand outside falls from the highest floor to the yard's between the two z of sand
  open: { x0: 3, x1: 25.8, z: 95, thick: 0.53, top: 4.8, sand: [62, 84],
    plant: [[41.4, 56.15, 0.6, 1.35], [22.75, 42.05, 8, 8.65], [41.4, 42.05, 0.6, 8.65]], // walls behind the plant that are put away while the player looks from there: x from, to, z from, to
    west: [[17.6, 26.3, -3.2], [61.3, 74.3, 0]] }, // where only a kerb closes the map on the west: from z, to z, floor there
  spawn: { name: tr('Старт атаки'), color: '#4c8fe0', area: [0.9, 16.15, 4.2, 16.8] },
  plan_view: [33, 38, 66, 78], // the camera of the plan: middle x, z and width, depth in metres that must fit, so every hiding place shows
  plan_view_atk: [33, 47, 66, 98], // the same for the attack: from the starts of its zones to the plant
  doors_swapped: ['mid'],      // door pairs whose left leaf opens toward the attack and the right one away; the others the other way round
  // Live hens (the person's rule, 2026-12-23): one to three at the attack's start, one in the yard over the pit, one or two on the plant
  hens: [{ at: 'spawn', min: 1, max: 3 }, { x: 43, z: 67, y: 0, min: 1, max: 1 }, { at: 'plant', min: 1, max: 2 }],
  // The plant: round the painted crates of the upper floor. The bomb lies in its middle; defenders start on it.
  plant: { name: tr('Плент'), color: '#ff3b2f', area: [6.4, 2.6, 7.85, 3.8] },
  // Hiding places of the defence, only these. The names are of the circles the person drew on 2026-12-22, moved to the same places of
  // the new map (2026-12-25), behind its own crates, cars and corners; The places and their ways to look are the person's drawing (2026-12-27). look: degrees, 0 = down the map, 90 = right; on: he stands on a crate there. x, z in metres, y: the floor there.
  spots: [
    { id: 'N3', label: tr('За ящиком'), x: 40.6, z: 15.9, y: 2.4, fits: ['anchor'], look: [-65] },
    { id: 'N4', label: tr('Двойной'), x: 35.9, z: 9.6, y: 2.4, fits: ['anchor', 'sniper'], look: [-25] },
    { id: 'N6', label: tr('Икс'), x: 13.9, z: 21.8, y: -3.2, fits: ['support'], look: [-50] },
    { id: 'N7', label: tr('Верх лестницы'), x: 28, z: 26.8, y: 2.4, fits: ['anchor'], look: [107, -18] },
    { id: 'N8', label: tr('Угол у машины'), x: 60.4, z: 32.7, y: 0, fits: ['support'], look: [-73] },
    { id: 'N9', label: tr('Ящик шорта'), x: 28.1, z: 44.1, y: 1.81, fits: ['support'], look: [-87], on: true },
    { id: 'N10', label: tr('Двери мида'), x: 7.4, z: 36.8, y: -3.2, fits: ['support'], look: [-134] },
    { id: 'N11', label: tr('Под лестницей'), x: 27.4, z: 35, y: 0, fits: ['support'], look: [-28] },
    { id: 'N12', label: tr('Угол лонга'), x: 46.8, z: 26.4, y: 0, fits: ['anchor', 'support'], look: [36] },
    { id: 'N14', label: tr('Ниша лонга'), x: 62.4, z: 54.2, y: 0, fits: ['support'], look: [-80] },
    { id: 'N17', label: tr('Яма'), x: 54.7, z: 72.9, y: -4.3, fits: ['support'], look: [-175] },
    { id: 'N18', label: tr('Тупик'), x: 41.2, z: 72.6, y: 0, fits: ['support'], look: [-172] },
    { id: 'N20', label: tr('Край плента'), x: 43, z: 4.2, y: 3.2, fits: ['anchor'], look: [4] },
    { id: 'N21', label: tr('Пандус'), x: 49.2, z: 15.8, y: 1.2, fits: ['support'], look: [12] },
    { id: 'N25', label: tr('Вход в тупик'), x: 38.7, z: 58.8, y: 0, fits: ['support'], look: [-87] },
    { id: 'N26', label: tr('Арка шорта'), x: 13.4, z: 39.2, y: 0, fits: ['support'], look: [-1] },
    { id: 'N28', label: tr('Проход мида'), x: 8.2, z: 27.9, y: -3.2, fits: ['support'], look: [-38] },
    { id: 'N31', label: tr('У двойного'), x: 29.5, z: 10.4, y: 2.4, fits: ['anchor'], look: [36] },
    { id: 'N32', label: tr('За плентом'), x: 44.6, z: 7.1, y: 2.9, fits: ['anchor', 'sniper'], look: [-41, 37] },
    { id: 'N33', label: tr('За зелёным ящиком'), x: 47, z: 14, y: 2.4, fits: ['anchor'], look: [-26, 63] },
    { id: 'N34', label: tr('На ящиках'), x: 30.6, z: 19.3, y: 1.62, fits: ['anchor'], look: [-20, -55, 72], on: true },
    { id: 'N35', label: tr('Угол под плентом'), x: 40.6, z: 19.9, y: 0, fits: ['support'], look: [28] },
    { id: 'N36', label: tr('За зелёным на миде'), x: 18.7, z: 19.7, y: -3.2, fits: ['support'], look: [-47] },
    { id: 'N37', label: tr('Дверь мида'), x: 1.7, z: 36.8, y: -3.2, fits: ['support'], look: [87] },
    { id: 'N38', label: tr('За кузовом'), x: 61, z: 26.4, y: 0, fits: ['anchor', 'sniper'], look: [-91, -26] },
    { id: 'N39', label: tr('Угол над синим'), x: 48.9, z: 47.9, y: 0, fits: ['support'], look: [-44] },
    { id: 'N40', label: tr('Ящик у синего'), x: 39.9, z: 49.5, y: 0.91, fits: ['support'], look: [-10], on: true },
    { id: 'N41', label: tr('Дверь лонга'), x: 30, z: 58.6, y: 0, fits: ['support'], look: [102] },
    { id: 'N42', label: tr('Внутри дверей'), x: 30.1, z: 70.6, y: 0, fits: ['support'], look: [95] },
    { id: 'N43', label: tr('Стена тупика'), x: 41.4, z: 63.8, y: 0, fits: ['support'], look: [180] },
    { id: 'N44', label: tr('Спуск в яму'), x: 49.3, z: 62.7, y: -1.4, fits: ['support', 'sniper'], look: [-118] },
    { id: 'N45', label: tr('Лестница ямы'), x: 58.2, z: 70, y: 1.4, fits: ['support', 'sniper'], look: [-133] },
  ],
  spot_lines: { N17: 'long', N31: 'plant', N34: 'plant' }, // the line of a hiding place where the nearest route says otherwise
  spots_first: ['N4', 'N32', 'N33', 'N12', 'N9', 'N38', 'N3'], // where fighters the player left without a place go, in this order
  zone_join: 0.45, // grid cells: zones grow this far so Mid, Short and Long meet with no gaps (user rule 2026-12-17)
  // runTo: [x, z] where the run ends (the person's marks, 2026-12-22): long: before the first doors; short: where the open yard ends; mid: level with short
  zones: [
    { id: 'mid', name: tr('Мид'), color: '#b07cf0', areas: [[0.5, 8.2, 1.6, 10.8]], runTo: [6, 66],
      route: [['A6', -1], ['B5', -1], ['E5', -1], ['G5', 0], ['H5', 0], ['I3', 1]],
      note: tr('Вниз по миду, через двери и под мостиком шорта, выход на лонг и по пандусу на точку') },
    { id: 'short', name: tr('Шорт'), color: '#35d0bd', areas: [[1.72, 8.7, 2.13, 11.4], [1.75, 12.0, 4.7, 13.0]], runTo: [11.6, 66],
      route: [['C8', 0], ['D7', 0], ['E6', 1], ['E4', 1], ['E3', 1], ['F3', 1]],
      note: tr('Коридор шорта, лестница и мостик над проходом на точку') },
    { id: 'long', name: tr('Лонг'), color: '#ff5a4a', areas: [[4.72, 13.2, 5.95, 15.0]], runTo: [32, 74],
      route: [['F12', 0], ['F10', 0], ['H10', 0], ['I9', 0], ['I6', 0], ['I4', 0], ['I3', 1]],
      note: tr('Через две пары дверей, мимо синего контейнера и машины, по пандусу на точку') },
  ],
};

// The slot machines. A number is the chance of the symbol on one reel, per cent; each machine adds up to 100.
// joker stands for the third of two equal symbols; three jokers bring a fourth fighter. coin: three give coin_prize coins. spin: three give a free spin.
// cond: how worn a weapon or armour is: its share, magazines of ammunition in all, points of armour.
window.SLOTS = {
  gun: { p_heavy: 12, shotgun: 11, smg: 11, bizon: 9, ssg: 7, p90: 6, rifle_a: 5, rifle_b: 5, aug: 3, sniper: 1, joker: 16, coin: 7, spin: 7 },
  armor: { helmet: 28, vest: 29, none: 13, joker: 16, coin: 7, spin: 7 },
  zone: { mid: 24, short: 24, long: 24, joker: 16, coin: 6, spin: 6 },
  nade: { flash: 22, smoke: 18, he: 18, molotov: 12, joker: 16, coin: 7, spin: 7 },
  cond: { new: { odds: 35, mags: 2, armor: 100, name: tr('новое') }, mid: { odds: 40, mags: 1, armor: 50, name: tr('среднее') }, worn: { odds: 25, mags: 0.5, armor: 10, name: tr('поношенное') } },
};
