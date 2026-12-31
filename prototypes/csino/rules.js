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
  ['lurk', tr('Люркер'), tr('Люрк'), tr('Идёт отдельно от команды по самой пустой линии, её игра выбирает сама, и заходит врагам в спину. Гранаты по умолчанию не бросает.')],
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
const price = (side, n) => side === 'atk' ? Math.round(n * tune.atk_price / 50) * 50 : n;
const NADES = ARMORY.grenades.map(g => g.id); // the slots of a fighter, in order; f.util[id] is true while he has that grenade
const nadeOn = (side, id) => ({ ...NADE(id), ...(NADE(id).by || {})[side] }); // name and price as this side buys it
const nadePrice = (side, id) => hasBuff(sideOwner(side), 'nades') ? 0 : price(side, nadeOn(side, id).price);
const fmt$ = n => '$' + Math.round(n).toLocaleString('ru-RU');

// ---- Match and squads --------------------------------------------------------------------------
let scene, state, match = null, bomb = null, sel = 0, planStep = 'map', simSpeed = 1;
/** A fighter: what he carries (and what he already owned from last round), his stance and his place. */
function newFighter(i, side) {
  return { id: side + i, i, side, name: '', color: FIGHTER_COL[i],
    weapon: STARTER, armor: 0, util: {}, utilTarget: {}, nadeSet: {}, nadeFrom: {}, nadeTime: {}, own: { weapon: STARTER, armor: 0, util: {} },
    stance: side === 'atk' ? ['entry', 'support', 'entry', 'support', 'lurk'][i] : ['anchor', 'support', 'anchor', 'support', 'anchor'][i],
    zone: side === 'atk' ? ['long', 'long', 'short', 'short', 'mid'][i] : null, slot: null,
    fall: i === 1 || i === (side === 'atk' ? 0 : 2) ? 'aggr' : 'save' };
}
/** One of the two players: a side, a bank shared by the squad, a loss streak, and whether the attack runs through smoke and fire. */
function newPlayer(k, side, human, size = 5) {
  const p = { k, size, human, side, name: human ? tr('Игрок ') + (k + 1) : tr('Бот'), score: 0, bank: 0, loss: 0, haz: 'go', timeout: false, ghosts: [], past: [], squad: [], deck: [], hand: [], buff: null, perm: {}, killer: {}, support: {}, wiped: {}, stripped: null, stats: Array.from({ length: 5 }, () => ({ kills: 0, deaths: 0, dmg: 0, heads: 0 })) }; // stats: each fighter's kills and deaths over the whole match
  p.cards = k ? rivalCards(human, size < 5 ? tune.learn_rival : 0) : CARDS.squad(club).map(c => ({ ...c })); // the five of the whole match: a change in the club counts from the next one
  p.cards.length = size; newHalf(p, side); return p;
}
/** The other squad's cards: at one screen as strong as the first squad, the bot goes only part of the way after the player's rating. */
function rivalCards(human, target = 0) { // target: the mean rating wanted instead (the lesson's weaker bot)
  const mine = CARDS.squad(club), r = CARDS.mean(mine); let a = (seed * 48271 + 11) % 2147483647 || 1;
  return CARDS.rival(target || (human ? r : 60 + (r - 60) * tune.card_bot_follow), mine, () => (a = a * 16807 % 2147483647) / 2147483647).map(c => ({ ...c }));
}
/** Sit the players on the fighters: name and numbers come from the card. */
function seatCards(p) { p.squad.forEach((f, i) => { f.card = p.cards[i]; f.name = f.card.name; }); }
function newHalf(p, side) {
  p.side = side; p.bank = tune.start_money * p.size; p.loss = 0; p.timeout = false; p.ghosts = []; p.past = [];
  const gifts = p.squad.map(f => f.gift); // a weapon from a card stays until its fighter dies, also over the change of sides
  p.squad = Array.from({ length: p.size }, (_, i) => newFighter(i, side)); seatCards(p);
  p.squad.forEach((f, i) => { if (gifts[i]) giveGun(f, gifts[i]); });
  if (!p.human) p.squad.forEach((f, i) => f.color = (side === 'atk' ? TEAM_COL : DEF_COL)[i]);
}
/** A new match: 'bot' (player 1 against the bot) or 'hotseat' (two players at one screen); size: fighters in a squad, two in the lesson. */
function newMatch(mode = 'bot', side = 'atk', roll = CONFIG.seed, size = 5) {
  seed = Number(params.get('seed')) || roll;
  const p1 = newPlayer(0, side, true, size), p2 = newPlayer(1, side === 'atk' ? 'def' : 'atk', mode === 'hotseat', size);
  match = { mode, players: [p1, p2], round: 0, seed, spectate: mode === 'hotseat', over: false, showGhosts: true };
  state = { t: 0, phase: 'plan', side: p1.side, fighters: p1.squad, result: null, round: 0, kills: [], hits: [], seedUsed: seed, planner: 0 };
}
const me = () => match.players[state.planner];
const foeOf = p => match.players[1 - p.k];
/** The player at this device: the first one, or the second in a duel over the network. */
const my = () => match.players[match.mine || 0];
const pair = () => [my(), foeOf(my())]; // his side stands on the left of every score
const sideOwner = side => match.players.find(p => p.side === side);
/** A match the player starts gets a seed of its own, so the cards differ every time (?seed= in the address repeats one). */
const rollSeed = () => 1 + Math.floor(Math.random() * 1e9);

// ---- Buff cards: every round both players open the same three from one deck and each keeps one, unseen by the other (the person's rule, 2026-12-24) ----
const BUFF = id => BUFFS.find(b => b.id === id);
const hasBuff = (p, id) => !!p && !!p.buff && p.buff.id === id;
const permOf = (p, id) => p && p.perm[id] || 0;
const buffText = (b, n = 1, t = b.text) => t.replace(/\{(\w+)(%?)\}/g, (_, k, pc) => pc ? Math.round(tune[k] * n * 1000) / 10 + '%' : (Math.round(tune[k] * n * 1000) / 1000).toLocaleString('ru-RU'));
/** Dice for the cards. p: a player's own (his bot's choice), or null for the deal, which both share. */
const deckRand = (p, salt = 0) => { let a = (match.seed * 31 + match.round * 1013 + (p ? p.k * 7717 : 0) + salt * 104729) >>> 0; // its own stream: the cards never shift the fight's random numbers
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Open this round's cards from the full deck, shuffled anew each round: every card has the same chance whatever was taken before (the person's rule). The deal comes out the same for both players. */
function dealBuffs(p) {
  const rand = deckRand(null);
  p.buff = null; p.stripped = null;
  p.deck = BUFFS.map(b => b.id);
  for (let i = p.deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p.deck[i], p.deck[j]] = [p.deck[j], p.deck[i]]; }
  p.hand = p.deck.splice(0, tune.buff_choices);
  if (match.learn) { p.hand = [...LEARN_HANDS[match.round]]; p.deck = p.deck.filter(id => !p.hand.includes(id)); }
}
/** Put a card's weapon into a fighter's hands: his own from now on, until he dies. */
function giveGun(f, gift) { f.gift = gift; f.weapon = gift.weapon; f.own.weapon = gift.weapon; }
/** Keep one of the open cards; a card for one fighter needs his index. */
function takeBuff(p, id, i = null) {
  const b = BUFF(id); if (!p.hand.includes(id) || p.buff || (b.pick && !p.squad[i])) return false;
  p.buff = { id, f: b.pick ? i : null };
  if (b.lasts === 'match') p.perm[id] = permOf(p, id) + 1;
  if (id === 'killer') { const k = p.killer[i] ||= { cards: 0, points: 0 }; k.cards++; }
  if (id === 'support') p.support[i] = (p.support[i] || 0) + 1;
  if (b.weapon) giveGun(p.squad[i], { weapon: b.weapon, card: id });
  if (id === 'cash') p.bank = Math.min(tune.max_bank, p.bank + tune.buff_cash);
  events.push({ type: 'buff', k: p.k, round: match.round, id, f: p.buff.f }); return true;
}
/** Who a card for one fighter suits best: a weapon goes to the cheapest gun, luck and the killer to the dearest. */
function buffTarget(p, b) {
  if (b.pick === 'foe') { const q = foeOf(p); return q.squad.map(f => f.i).reduce((m, i) => stripWorth(q, i) > stripWorth(q, m) ? i : m, 0); }
  if (b.id === 'support') return p.stats.reduce((m, s, i) => s.deaths > p.stats[m].deaths ? i : m, 0); // whoever has died most
  const by = [...p.squad].sort((x, y) => W(x.weapon).price - W(y.weapon).price); return (b.weapon ? by[0] : by[by.length - 1]).i;
}
/** The bot (or a player who pressed READY without choosing) takes the card worth most to it, with some chance in it. */
function autoBuff(p) {
  if (!p.hand.length) return; // the lesson's first round has no cards
  const rand = deckRand(p, 1);
  const worth = b => (b.id === 'dispel' ? Math.min(10, stripWorth(foeOf(p), buffTarget(p, b))) : b.bot) + rand() * 4 - (b.weapon && W(p.squad[buffTarget(p, b)].weapon).price >= W(b.weapon).price ? 6 : 0) - (b.lasts === 'match' ? match.round / 3 : 0);
  const best = p.hand.map(BUFF).map(b => [worth(b), b]).sort((x, y) => y[0] - x[0])[0][1];
  takeBuff(p, best.id, best.pick ? buffTarget(p, best) : null);
}
/** Copies of a card for the whole squad that still work on one fighter: "Дебаф" wipes what he had when it hit him. */
const permFor = (p, id, i) => permOf(p, id) - (p.wiped[i] && p.wiped[i][id] || 0);
/** "Дебаф": take every buff the cards gave a fighter; his weapon (the person's rule), what he bought and what frightens him stay. */
function stripBuffs(p, i) {
  p.stripped = i; p.wiped[i] = { crit: permOf(p, 'crit'), aim: permOf(p, 'aim'), react: permOf(p, 'react') };
  for (const id of ['killer', 'support']) { delete p[id][i]; if (!Object.keys(p[id]).length) delete p.perm[id]; }
  events.push({ type: 'dispel', k: p.k, round: match.round, f: i });
}
/** How much "Дебаф" would take from a fighter, for the bot's choice. */
const stripWorth = (p, i) => (p.killer[i] ? 2 + p.killer[i].points : 0) + (p.support[i] ? 1 + p.stats[i].deaths : 0) + ['crit', 'aim', 'react'].reduce((s, id) => s + permFor(p, id, i), 0);
/** "Киллер": the fighter who holds the card grows with every enemy he kills, at once and to the end of the match (two cards: twice as fast). */
function killerScores(u) {
  const p = match.players[u.owner], k = p.killer[u.i]; if (!k) return;
  k.points += k.cards; Object.assign(u, buffMods(p, u.ref));
}
/** "Поддержка": the more often its fighter has died in the match, the faster he reacts. */
const supportReact = (p, i) => Math.round((p.support[i] || 0) * p.stats[i].deaths * tune.buff_support_react * 1000) / 1000;
/** What the cards that last to the end give a player so far, in words; empty when there is nothing yet. */
const buffNow = (p, b) => b.id === 'killer' ? Object.entries(p.killer).map(([i, k]) => `${p.squad[i].name} +${buffText(b, k.points, '{buff_killer%}')}`).join(', ') : b.id === 'support' ? Object.keys(p.support).map(i => tr`${p.squad[i].name} −${supportReact(p, i).toLocaleString('ru-RU')} с`).join(', ') : b.sum && permOf(p, b.id) ? buffText(b, permOf(p, b.id), b.sum) : '';
/** What the player card and the buff cards change in one fighter for this round. */
function buffMods(p, f) {
  const gun = f.gift && f.gift.card === 'm1911' && f.weapon === f.gift.weapon;
  const foe = foeOf(p), kills = p.killer[f.i] ? p.killer[f.i].points : 0, own = CARDS.mods(f.card, tune);
  return { aimK: own.aimK, bAcc: permFor(p, 'aim', f.i) * tune.buff_coach_aim - permOf(foe, 'fearaim') * tune.buff_fear_aim + kills * tune.buff_killer, bReact: own.react + permFor(p, 'react', f.i) * tune.buff_coach_react - permOf(foe, 'fearreact') * tune.buff_fear_react + kills * tune.buff_killer_react + supportReact(p, f.i),
    bHead: own.head + permFor(p, 'crit', f.i) * tune.buff_coach_head - permOf(foe, 'fearcrit') * tune.buff_fear_head + kills * tune.buff_killer + (gun ? tune.buff_pistol_head : 0) + (hasBuff(p, 'luck') && p.buff.f === f.i && p.stripped !== f.i ? tune.buff_luck_head : 0) };
}
const defuseTime = () => tune.defuse_time * (hasBuff(sideOwner('atk'), 'kit') ? tune.buff_kit_mult : 1) * (hasBuff(sideOwner('def'), 'kit') ? tune.buff_kit_def_mult : 1);

// ---- Economy: one bank per squad (ТЗ 5.5) -------------------------------------------------------
/** What this fighter's loadout costs on top of what he already owns. */
function costOf(f) {
  let c = 0;
  if (f.weapon !== f.own.weapon && !W(f.weapon).starter) c += price(f.side, W(f.weapon).price);
  if (f.armor > f.own.armor) c += price(f.side, ARMORY.armor[f.armor].price);
  for (const t of NADES) if (f.util[t] && !f.own.util[t]) c += nadePrice(f.side, t);
  return c;
}
const spentOf = p => p.squad.reduce((s, f) => s + costOf(f), 0);
const bankLeft = p => p.bank - spentOf(p);
/** Change one piece of a fighter's loadout; undone if the bank cannot pay for it. */
function setGear(p, f, key, val) {
  const old = f[key]; f[key] = val;
  if (bankLeft(p) < 0) { f[key] = old; tone(160, 0.08, 'square', 0.08); return false; }
  tone(880, 0.05, 'triangle', 0.12); return true;
}
/** The player's own purchase marks the fighter; giving everything back clears the mark. */
const handBuy = (f, bought) => { f.byHand = bought ? true : boughtByHand(f); };
/** Buy or give back one kind of grenade. */
const setNade = (p, f, t, on) => setGear(p, f, 'util', { ...f.util, [t]: on });
/** Where a bot throws each grenade it holds. */
const aimNades = f => { for (const t of NADES) if (!(f.util[t] && f.nadeSet && f.nadeSet[t])) f.utilTarget[t] = f.util[t] ? defaultTarget(f, t) : null; };
/** What the shop shows a fighter: no card weapons and none of the other side's, except the one he already owns. */
const sells = (f, w) => f.own.weapon === w.id || !w.card && (!w.side || w.side === f.side);
/** The two fighters at the edges of the start, the pair standing farthest apart: they carry the smokes, the fire and the eco's heavy pistols. */
const edgePairs = {};
const onEdge = f => match.learn ? f.i === 0 : (edgePairs[f.side] ||= (() => {
  const pts = startPts(f.side); let best = [0, 4], bd = 0; // in a squad of two the first one stands at an edge
  pts.forEach((a, i) => pts.forEach((b, j) => { const d = i < j ? Math.hypot(a.x - b.x, a.z - b.z) : 0; if (d > bd + 0.01) { bd = d; best = [i, j]; } })); return best;
})()).includes(f.i);
/** Did the player himself buy something for this fighter this round? The one-click buys leave him alone. */
const boughtByHand = f => !!f.byHand && costOf(f) > 0;
/** One-click buys in the person's order (2026-12-24), each step for the whole squad before the next one.
    Full: armour, rifle, then a flash and an HE, at the ends of the line fire and smoke instead. Force: SMG, armour, then HE, flash, smoke, fire while money lasts.
    Eco: saves, but from eco_he $ everyone gets an HE, and from eco_guns $ the ends of the line also a heavy pistol. Returns the fighters left alone. */
function applyPreset(p, kind) {
  const kept = p.squad.filter(boughtByHand), squad = p.squad.filter(f => !kept.includes(f));
  for (const f of squad) { f.weapon = f.own.weapon; f.armor = f.own.armor; f.util = { ...f.own.util }; }
  const afford = (f, key, val) => { const old = f[key]; f[key] = val; if (bankLeft(p) >= 0) return true; f[key] = old; return false; };
  const gun = (f, ...ids) => { if (BUFF(p.buff && p.buff.id)?.weapon && p.buff.f === f.i) return; for (const w of ids) if (W(w).price <= W(f.weapon).price || afford(f, 'weapon', w)) return; }; // the first he can pay for; a better one in his hands stays, this round's card too
  const armour = f => f.armor || afford(f, 'armor', 1), nade = (f, t) => f.util[t] || afford(f, 'util', { ...f.util, [t]: true }), all = step => squad.forEach(step);
  if (kind === 'full') { all(armour); all(f => gun(f, p.side === 'atk' ? 'rifle_b' : 'rifle_a', 'smg', 'p_heavy')); for (const k of [0, 1]) all(f => nade(f, (onEdge(f) ? ['molotov', 'smoke'] : ['flash', 'he'])[k])); }
  else if (kind === 'force') { all(f => gun(f, 'smg')); all(armour); for (const t of ['he', 'flash', 'smoke', 'molotov']) all(f => nade(f, t)); }
  else { const money = bankLeft(p); if (money > tune.eco_he) all(f => nade(f, 'he')); if (money > tune.eco_guns) all(f => onEdge(f) && gun(f, 'p_heavy')); }
  for (const f of p.squad) aimNades(f);
  tone(700, 0.08, 'triangle', 0.15); return kept;
}
/** What the other player can afford, as an estimate only (ТЗ 6.4). */
function forecast(p) {
  const worth = (p.bank + p.squad.reduce((s, f) => s + W(f.own.weapon).price + ARMORY.armor[f.own.armor].price, 0)) * 5 / p.size;
  return worth >= 19000 ? tr('ФУЛЛ') : worth >= 8000 ? tr('ФОРС?') : tr('ЭКО?');
}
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
  const o = { primary: w.cls === 'pistol' ? null : f.weapon, pistol: w.cls === 'pistol' ? f.weapon : STARTER, armor: f.armor ? 100 : 0, helmet: f.armor > 0,
    nades: NADES.filter(t => f.util[t]).map(t => ({ type: t, target: f.utilTarget[t] })), wait: 0, role, ...buffMods(p, f) };
  if (f.side === 'atk') { // looks: which spots he looks into; peek: he walks out onto each of them
    const calm = f.fall === 'save' && !noTactic(role), looks = role === 'support' ? 'all' : role === 'entry' && calm ? 'past' : 'none', slow = role === 'support' && calm;
    Object.assign(o, { looks, peek: slow, check: slow, move: 'run', task: role === 'entry' ? 'defuse' : 'kill', haz: p.haz });
  } else { // style 'kill': he peeks first; hides: nobody sees him from afar until he opens up himself
    const calm = f.fall === 'save' && (role === 'anchor' || role === 'support');
    Object.assign(o, { style: calm ? 'stay' : 'kill', hear: calm && role === 'anchor' ? 'sit' : 'peek', hides: calm || role === 'anchor' }); }
  return o;
}
/** The attack's Lurker has no choice of zone: he takes the line with the fewest mates on it, the longest one of equals. */
function lurkZone(p) {
  if (p.side !== 'atk') return; for (const f of p.squad) if (f.stance === 'lurk') { const on = z => p.squad.filter(m => m !== f && m.zone === z).length;
    f.zone = ['mid', 'long', 'short'].reduce((b, z) => on(z) < on(b) ? z : b); }
}
/** A Sniper stands by the plant with every way in before him: the best free place marked for his rifle. False when he has one already or none is free. */
function snipePlace(p, f) {
  const fit = slots.filter(s => s.fits[0] === 'sniper' || s.fits.includes('sniper')).sort((a, b) => farFrom(a, bomb) - farFrom(b, bomb)); if (fit.some(s => s.name === f.slot)) return false;
  const s = fit.find(s => !p.squad.some(m => m !== f && m.slot === s.name)); if (!s) return false; f.slot = s.name; return true;
}
/** The bot's plan: a buy from its bank, then places, roles and tactics, with some chance in each. */
function botPlan(p) {
  if (match.learn) return learnBot(p);
  if (!p.buff) autoBuff(p);
  const pistolRound = match.round % tune.half_rounds === 0;
  const kind = pistolRound ? 'force' : p.bank >= 19000 ? 'full' : p.bank >= 11000 || p.loss >= 3 && rng() < 0.5 ? 'force' : rng() < 0.2 ? 'force' : 'eco';
  applyPreset(p, kind);
  if (p.side === 'atk') {
    const zs = ['long', 'short', 'mid'], main = zs[rng() < 0.4 ? 0 : rng() < 0.6 ? 1 : 2];
    p.squad.forEach(f => { f.zone = rng() < 0.55 ? main : zs[Math.floor(rng() * 3)]; f.stance = 'support'; f.fall = TACTS[Math.floor(rng() * 2)][0]; });
    for (const z of zs) { const on = p.squad.filter(f => f.zone === z); if (on.length) on[0].stance = 'entry'; if (on.length > 3) on[1].stance = 'entry'; } // somebody goes first on every line
    if (rng() < tune.bot_lurk) { const f = p.squad.filter(f => f.stance === 'support').pop(); if (f) f.stance = 'lurk'; }
    for (const f of p.squad) if (isSniper(f) && f.stance === 'support') f.stance = 'sniper';
    p.haz = rng() < 0.65 ? 'go' : 'wait'; lurkZone(p);
  } else {
    const free = slots.map(s => ({ ...s, w: s.odds / (1 + (Math.hypot(s.x - bomb.x, s.z - bomb.z) / tune.bot_near) ** tune.bot_near_pow) }));
    for (const f of p.squad) {
      const tot = free.reduce((a, s) => a + s.w, 0); let r = rng() * tot, k = 0;
      while (k < free.length - 1 && (r -= free[k].w) > 0) k++;
      const s = free.splice(k, 1)[0]; f.slot = s.name; f.stance = s.fits.includes('anchor') === rng() < 0.8 ? 'anchor' : 'support'; f.fall = TACTS[Math.floor(rng() * 2)][0];
    }
    if (rng() < tune.bot_lurk) p.squad[Math.floor(rng() * 5)].stance = 'lurk'; // one at most: the plant must not stand empty
    for (const f of p.squad) if (isSniper(f)) { f.stance = 'sniper'; snipePlace(p, f); }
  }
  for (const f of p.squad) aimNades(f);
}
