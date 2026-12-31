'use strict';
// Правила матча: оружие и данные, отряды, карты усиления, деньги, закупка.
// ---- Data helpers -------------------------------------------------------------------------
const W = id => ARMORY.weapons.find(w => w.id === id);
const NADE = id => ARMORY.grenades.find(g => g.id === id);
const STARTER = 'p_std';
const TEAM_COL = ['#4c8fe0', '#58b0ff', '#3d6fd0', '#7aa8f0', '#2f8fd8'];
const DEF_COL = ['#ff7a1a', '#ffa040', '#e06010', '#ffb870', '#d84a00'];
/** A human squad's five colours, hotkeys 1–5 (ТЗ 3.1): blue, green, yellow, orange, purple. */
const FIGHTER_COL = ['#2f8cff', '#35c85a', '#f2cf1f', '#ff8a1f', '#a259f0'];
const SIDE_NAME = { atk: tr('Атака'), def: tr('Защита') };
const isSniper = f => W(f.weapon).cls === 'sniper';
/** What he is in the fight. The player picks no roles (the person's rule, 2026-12-31): an attacker goes on his own, a defender holds his place, and whoever holds a sniper rifle plays from afar,
    unless as a defender he was told to sit still. A rifle nobody knows of yet changes nothing. */
const roleOf = f => isSniper(f) && !(f.secret && f.secret.gun) && !(f.side === 'def' && f.fall === 'save') ? 'sniper' : f.side === 'def' ? 'anchor' : 'entry';
/** The two orders of a side: f.fall is 'aggr' or 'save' (the person's words, 2026-12-31). */
const TACTS = { atk: [['aggr', tr('Быстро / Шумно')], ['save', tr('Медленно / Тихо')]], def: [['aggr', tr('Стрелять первым')], ['save', tr('Сидеть до конца')]] };
const TACT_SAY = { atk: { aggr: tr('Бежит к бомбе и не проверяет нычки. Враги слышат бег'), save: tr('Идёт тихо и проверяет обычные нычки по дороге. Врагам его не слышно') },
  def: { aggr: tr('Если известно, где враг, выглядывает и стреляет первым'), save: tr('Сидит в укрытии до конца и сам бой не начинает. Стреляет, только если на него вышли') } };
const CALLS = {
  atk: [['push', tr('Дожать'), tr('Все бегут к заряду и обезвреживают')], ['save', tr('Сейв'), tr('Все отходят назад и сохраняют оружие')], ['switch', tr('Разворот'), tr('Появится вместе со второй точкой карты')]],
  def: [['collapse', tr('Стянуться'), tr('Все бегут к месту последнего контакта')], ['retake', tr('Ретейк'), tr('Все к заряду')], ['save', tr('Сейв'), tr('Все прячутся и не стреляют первыми')]],
};
const nadeRange = id => tune[NADE(id).rangeKey] * CELL_M; // cells to metres
const price = (side, n) => n;
const NADES = ARMORY.grenades.map(g => g.id); // the slots of a fighter, in order; f.util[id] is true while he has that grenade
const nadeOn = (side, id) => ({ ...NADE(id), ...(NADE(id).by || {})[side] }); // name and price as this side buys it
const fmt$ = n => Math.round(n) + ' ◉'; // coins

// ---- Match and squads --------------------------------------------------------------------------
let scene, state, match = null, bomb = null, sel = 0, planStep = 'map', simSpeed = 1;
/** What a fighter has who lost everything. ammo: rounds in all for the weapon, pts: points of armour. */
const bare = () => ({ weapon: STARTER, ammo: 0, cond: 'new', armor: 0, pts: 0, util: {} });
/** A fighter: what he carries (and what he already owned from last round), his stance and his place. */
function newFighter(i, side) {
  return { id: side + i, i, side, name: '', color: FIGHTER_COL[i],
    weapon: STARTER, ammo: 0, cond: 'new', armor: 0, pts: 0, util: {}, utilTarget: {}, nadeSet: {}, nadeFrom: {}, nadeTime: {}, own: bare(),
    bought: {}, secret: null, spawn: null,
    zone: null, slot: null,
    fall: 'aggr' };
}
/** One of the two players: a side, a bank shared by the squad, and a loss streak. */
function newPlayer(k, side, human, size = 3) {
  const p = { k, size, human, side, name: human ? tr('Игрок ') + (k + 1) : tr('Бот'), score: 0, bank: 0, loss: 0, timeout: false, ghosts: [], past: [], squad: [], spin: null, stats: Array.from({ length: 5 }, () => ({ kills: 0, deaths: 0, dmg: 0, heads: 0 })) }; // stats: each fighter's kills and deaths over the whole match
  p.cards = k ? rivalCards(human) : CARDS.squad(club).map(c => ({ ...c })); // the five of the whole match: a change in the club counts from the next one
  p.spare = p.cards[size]; p.cards.length = size; newHalf(p, side); return p;
}
/** The other squad's cards: at one screen as strong as the first squad, the bot goes only part of the way after the player's rating. */
function rivalCards(human) {
  const mine = CARDS.squad(club), r = CARDS.mean(mine); let a = (seed * 48271 + 11) % 2147483647 || 1;
  return CARDS.rival((human ? r : 60 + (r - 60) * tune.card_bot_follow), mine, () => (a = a * 16807 % 2147483647) / 2147483647).map(c => ({ ...c }));
}
/** Sit the players on the fighters: name and numbers come from the card. */
function seatCards(p) { p.squad.forEach((f, i) => { f.card = p.cards[i]; f.name = f.card.name; }); }
function newHalf(p, side) {
  p.side = side; p.bank = tune.start_money * p.size; p.loss = 0; p.timeout = false; p.ghosts = []; p.past = [];
  p.squad = Array.from({ length: p.size }, (_, i) => newFighter(i, side)); seatCards(p);
  if (!p.human) p.squad.forEach((f, i) => f.color = (side === 'atk' ? TEAM_COL : DEF_COL)[i]);
}
/** A new match: 'bot' (player 1 against the bot) or 'hotseat' (two players at one screen); size: fighters in a squad. */
function newMatch(mode = 'bot', side = 'atk', roll = CONFIG.seed, size = 3) {
  seed = Number(params.get('seed')) || roll;
  const p1 = newPlayer(0, side, true, size), p2 = newPlayer(1, side === 'atk' ? 'def' : 'atk', mode === 'hotseat', size);
  match = { mode, players: [p1, p2], round: 0, seed, spectate: mode === 'hotseat', over: false, showGhosts: true };
  state = { t: 0, phase: 'plan', side: p1.side, fighters: p1.squad, result: null, round: 0, kills: [], hits: [], seedUsed: seed, planner: 0 };
}
const me = () => match.players[state.planner];
const foeOf = p => match.players[1 - p.k];
/** The player at this device: the first one. */
const my = () => match.players[0];
const pair = () => [my(), foeOf(my())]; // his side stands on the left of every score
const sideOwner = side => match.players.find(p => p.side === side);
/** A match the player starts gets a seed of its own, so the cards differ every time (?seed= in the address repeats one). */
const rollSeed = () => 1 + Math.floor(Math.random() * 1e9);

/** What the player card and the prize of three M24 change in one fighter for this round. */
function buffMods(p, f) { const own = CARDS.mods(f.card, tune); return { aimK: own.aimK * (p.spin && p.spin.prize ? 1 + tune.prize_aim : 1), bAcc: 0, bReact: own.react, bHead: own.head }; }
const defuseTime = () => tune.defuse_time;

// ---- Economy: one bank of coins per squad, spent at the roulette (wheel.js), the machines and the grenade shop (casino.js) ----
const bankLeft = p => p.bank;
/** Where a bot throws each grenade it holds. */
const aimNades = f => { for (const t of NADES) if (!(f.util[t] && f.nadeSet && f.nadeSet[t])) f.utilTarget[t] = f.util[t] ? defaultTarget(f, t) : null; };
/** Where a grenade goes by default: the entrance to the plant on the fighter's way (attack), the approaches (defence). */
function defaultTarget(f, type) {
  let cell, lvl;
  if (f.side === 'atk') {
    const z = f.zone || 'long';
    cell = type === 'smoke' ? { long: 'G2', short: 'E2', mid: 'H4' }[z] : { long: 'H3', short: 'D3', mid: 'G4' }[z];
    lvl = z === 'mid' && type !== 'smoke' ? -1 : 1;
  } else { cell = type === 'smoke' ? 'H4' : type === 'flash' ? (f.i % 2 ? 'D4' : 'H3') : 'G4'; lvl = type === 'smoke' ? 0 : 1; }
  const c = cellPos(cell); return nodePos(snap(c.x, c.z, LVLY(lvl)));
}
/** The fighter as the round's simulation reads him: his role and tactic become movement, checking, task and style.
    What each order means is written in TACT_SAY. */
function legacy(f, p, role = roleOf(f)) {
  const w = W(f.weapon);
  const o = { primary: w.cls === 'pistol' ? null : f.weapon, pistol: w.cls === 'pistol' ? f.weapon : STARTER, armor: f.armor ? f.pts : 0, helmet: f.armor > 1,
    nades: NADES.filter(t => f.util[t]).map(t => ({ type: t, target: f.utilTarget[t] })), wait: 0, role, ...buffMods(p, f) };
  if (f.side === 'atk') { // looks: which spots he looks into; peek: he walks out onto each of them
    const calm = f.fall === 'save', checks = calm && role !== 'sniper';
    Object.assign(o, { looks: checks ? 'default' : 'none', peek: checks, check: checks, move: calm ? 'walk' : 'run', task: role === 'entry' ? 'defuse' : 'kill' });
  } else { // style 'kill': he peeks first; hides: nobody sees him from afar until he opens up himself
    const calm = f.fall === 'save'; Object.assign(o, { style: calm ? 'stay' : 'kill', hear: calm ? 'sit' : 'peek', hides: role === 'anchor' }); }
  return o;
}
/** A Sniper stands by the plant with every way in before him: the best free place marked for his rifle. False when he has one already or none is free. */
function snipePlace(p, f) {
  const fit = slots.filter(s => s.fits[0] === 'sniper' || s.fits.includes('sniper')).sort((a, b) => farFrom(a, bomb) - farFrom(b, bomb)); if (fit.some(s => s.name === f.slot)) return false;
  const s = fit.find(s => !p.squad.some(m => m !== f && m.slot === s.name)); if (!s) return false; f.slot = s.name; return true;
}
/** The bot's plan: the machines, the shop, then ways or places and orders, with some chance in each. */
function botPlan(p) {
  botSpins(p); botShop(p);
  for (const f of p.squad) f.fall = rng() < 0.5 ? 'aggr' : 'save';
  if (p.side === 'atk') { for (const f of p.squad) if (rng() < tune.bot_turn) f.zone = ['long', 'short', 'mid'][Math.floor(rng() * 3)]; }
  else {
    const free = slots.map(s => ({ ...s, w: s.odds / (1 + (Math.hypot(s.x - bomb.x, s.z - bomb.z) / tune.bot_near) ** tune.bot_near_pow) }));
    for (const f of p.squad) {
      const tot = free.reduce((a, s) => a + s.w, 0); let r = rng() * tot, k = 0;
      while (k < free.length - 1 && (r -= free[k].w) > 0) k++;
      f.slot = free.splice(k, 1)[0].name;
    }
    for (const f of p.squad) if (isSniper(f)) { f.fall = 'aggr'; snipePlace(p, f); }
  }
  for (const f of p.squad) aimNades(f);
}
