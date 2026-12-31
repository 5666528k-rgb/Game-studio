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
/** The attack's roles (the person's rules, 2026-12-27): [id, name, short, what he does]. */
const ROLES = [
  ['entry', tr('Энтри'), tr('Энтри'), tr('Первым бежит к пленту.')],
  ['support', tr('Поддержка'), tr('Подд'), tr('Бежит за Энтри и прикрывает его.')],
  ['lurk', tr('Люркер'), tr('Люрк'), tr('Идёт отдельно от команды и заходит врагам в спину. Гранаты по умолчанию не бросает.')],
];
/** The defence's roles (the person's rules, 2026-12-27). The Lurker does not sit in a hiding place, he goes round into the enemy's back. */
const DEF_ROLES = [
  ['anchor', tr('Якорь'), tr('Якорь'), tr('Сидит в нычке и не даёт обезвредить бомбу.')],
  ['support', tr('Поддержка'), tr('Подд'), tr('Помогает своим гранатами и огнём.')],
  ['lurk', tr('Люркер'), tr('Люрк'), tr('Не сидит в нычке: сразу выходит с неё, обходит атаку стороной и заходит ей в спину. Пока атака бежит, прячется от её глаз и пропускает мимо.')],
];
/** Opens only to a fighter who holds the sniper rifle. */
const ATK_SNIPER = ['sniper', tr('Снайпер'), tr('Снайп'), tr('Бежит за Энтри, на нычки не отвлекается и стреляет туда, где по инфе стоит враг. Тактика на него не влияет.')];
const SNIPER = ['sniper', tr('Снайпер'), tr('Снайп'), tr('Стоит у плента за укрытием, заранее целится туда, откуда выйдет враг, и стреляет первым. Тактика на него не влияет.')];
const isSniper = f => W(f.weapon).cls === 'sniper';
const rolesOf = (side, f) => [...(side === 'atk' ? ROLES : DEF_ROLES), ...(isSniper(f) ? [side === 'atk' ? ATK_SNIPER : SNIPER] : [])];
/** The role he really plays: a Sniper left without his rifle is an Anchor, or a Support in the attack. */
const roleOf = f => f.stance === 'sniper' && !isSniper(f) ? (f.side === 'def' ? 'anchor' : 'support') : f.stance;
/** Roles that take no tactic. */
const noTactic = role => role === 'lurk' || role === 'sniper';
/** A fighter's tactic, and what each role does in it. */
const TACTS = [['save', tr('Сейв')], ['aggr', tr('Агрессив')]];
const TACT_SAY = { atk: {
  entry: { aggr: tr('Бежит, не проверяя нычки, и надеется на свою реакцию. Огонь и осколочную бросает заранее, флешку только себе на выход. Дым несёт до плента, чтобы обезвредить в нём бомбу'), save: tr('Тоже бежит, но проверяет только нычки, где враг сидел в прошлом раунде. Остальные заранее выжигает или слепит') },
  support: { aggr: tr('Держится за Энтри, проверяет то, что он пропустил, бросает флешки на его выход. Начался бой: сразу помогает стрелять. Энтри погиб: занимает его место'), save: tr('Проверка нычек важнее: сначала смотрит, чтобы Энтри не убили сбоку, потом вступает в бой. Энтри погиб: уходит помогать Энтри на другой линии') },
}, def: {
  anchor: { save: tr('Сидит в своей нычке до конца и сам бой не начинает. Открывается, если рядом стреляют и врага видно с места или если на него вышли. Меняет укрытие после убийства или когда в него летит граната. Огонь и дым бережёт для бомбы'), aggr: tr('Выглядывает первым, когда это безопасно. Узнал, откуда идут враги, и переходит в нычку удобнее. Бросает гранаты, чтобы убить') },
  support: { save: tr('Бросает гранаты ближе к выходу атаки, закрывает своих дымом, слепит врага, когда начался бой. Себя не выдаёт, стреляет, только когда уверен'), aggr: tr('Бежит туда, где начался бой: сначала гранаты, потом сам. Если все враги на другой линии, заходит им в спину') },
} };
/** What the attackers do at smoke or fire on his way (the person's rule, 2026-12-22). */
const HAZARDS = [['go', tr('Сквозь дым'), tr('Бежит сквозь дым. В огонь не заходит никогда')], ['wait', tr('Ждать'), tr('Ждёт перед дымом, пока развеется. В огонь не заходит никогда')]];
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
    stance: side === 'atk' ? ['entry', 'support', 'entry', 'support', 'lurk'][i] : ['anchor', 'support', 'anchor', 'support', 'anchor'][i],
    zone: side === 'atk' ? ['long', 'long', 'short', 'short', 'mid'][i] : null, slot: null,
    fall: i === 1 || i === (side === 'atk' ? 0 : 2) ? 'aggr' : 'save' };
}
/** One of the two players: a side, a bank shared by the squad, a loss streak, and whether the attack runs through smoke and fire. */
function newPlayer(k, side, human, size = 3) {
  const p = { k, size, human, side, name: human ? tr('Игрок ') + (k + 1) : tr('Бот'), score: 0, bank: 0, loss: 0, haz: 'go', timeout: false, ghosts: [], past: [], squad: [], spin: null, stats: Array.from({ length: 5 }, () => ({ kills: 0, deaths: 0, dmg: 0, heads: 0 })) }; // stats: each fighter's kills and deaths over the whole match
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

// ---- Economy: one bank of coins per squad, spent only on the machines (casino.js) ----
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
    What each role does is written in ROLES, DEF_ROLES and TACT_SAY. */
function legacy(f, p, role = roleOf(f)) {
  const w = W(f.weapon);
  const o = { primary: w.cls === 'pistol' ? null : f.weapon, pistol: w.cls === 'pistol' ? f.weapon : STARTER, armor: f.armor ? f.pts : 0, helmet: f.armor > 1,
    nades: NADES.filter(t => f.util[t]).map(t => ({ type: t, target: f.utilTarget[t] })), wait: 0, role, ...buffMods(p, f) };
  if (f.side === 'atk') { // looks: which spots he looks into; peek: he walks out onto each of them
    const calm = f.fall === 'save' && !noTactic(role), looks = role === 'support' ? 'all' : role === 'entry' && calm ? 'past' : 'none', slow = role === 'support' && calm;
    Object.assign(o, { looks, peek: slow, check: slow, move: 'run', task: role === 'entry' ? 'defuse' : 'kill', haz: p.haz });
  } else { // style 'kill': he peeks first; hides: nobody sees him from afar until he opens up himself
    const calm = f.fall === 'save' && (role === 'anchor' || role === 'support');
    Object.assign(o, { style: calm ? 'stay' : 'kill', hear: calm && role === 'anchor' ? 'sit' : 'peek', hides: calm || role === 'anchor' }); }
  return o;
}
/** A Sniper stands by the plant with every way in before him: the best free place marked for his rifle. False when he has one already or none is free. */
function snipePlace(p, f) {
  const fit = slots.filter(s => s.fits[0] === 'sniper' || s.fits.includes('sniper')).sort((a, b) => farFrom(a, bomb) - farFrom(b, bomb)); if (fit.some(s => s.name === f.slot)) return false;
  const s = fit.find(s => !p.squad.some(m => m !== f && m.slot === s.name)); if (!s) return false; f.slot = s.name; return true;
}
/** The bot's plan: the machines, then places, roles and tactics, with some chance in each. */
function botPlan(p) {
  botSpins(p);
  if (p.side === 'atk') {
    const zs = ['long', 'short', 'mid'];
    p.squad.forEach(f => { f.stance = 'support'; f.fall = TACTS[Math.floor(rng() * 2)][0]; });
    for (const z of zs) { const on = p.squad.filter(f => f.zone === z); if (on.length) on[0].stance = 'entry'; if (on.length > 3) on[1].stance = 'entry'; } // somebody goes first on every line
    if (rng() < tune.bot_lurk) { const f = p.squad.filter(f => f.stance === 'support').pop(); if (f) f.stance = 'lurk'; }
    for (const f of p.squad) if (isSniper(f) && f.stance === 'support') f.stance = 'sniper';
    p.haz = rng() < 0.65 ? 'go' : 'wait';
  } else {
    const free = slots.map(s => ({ ...s, w: s.odds / (1 + (Math.hypot(s.x - bomb.x, s.z - bomb.z) / tune.bot_near) ** tune.bot_near_pow) }));
    for (const f of p.squad) {
      const tot = free.reduce((a, s) => a + s.w, 0); let r = rng() * tot, k = 0;
      while (k < free.length - 1 && (r -= free[k].w) > 0) k++;
      const s = free.splice(k, 1)[0]; f.slot = s.name; f.stance = s.fits.includes('anchor') === rng() < 0.8 ? 'anchor' : 'support'; f.fall = TACTS[Math.floor(rng() * 2)][0];
    }
    if (rng() < tune.bot_lurk) p.squad[Math.floor(rng() * p.squad.length)].stance = 'lurk'; // one at most: the plant must not stand empty
    for (const f of p.squad) if (isSniper(f)) { f.stance = 'sniper'; snipePlace(p, f); }
  }
  for (const f of p.squad) aimNades(f);
}
