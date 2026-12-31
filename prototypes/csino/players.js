// PROTOTYPE - NOT FOR PRODUCTION
// Player cards (the person's idea, 2026-12-24): a player with numbers of his own sits on every fighter, as in a football card game,
// and one captain still commands all five. Three numbers, 1–99, and each does something in the fight:
//   aim: chance to hit, react: time to the first shot, head: share of hits on the head (the game's crit). 60 is the fighter as he was before the cards.
// What a point is worth is in config.js (card_*). The buff cards go on top.
'use strict';
(() => {
  // ---- From a real player's statistics to a card ----
  // Average share of headshot kills and K/D by CS2 Premier rating, middle of each band (metabot.gg/en/cs2/stats-by-level, read 2026-12-24). Above 27 500 our own line on.
  const BANDS = [[2500, 37.3, 0.96], [7500, 40.6, 1.00], [12500, 42.1, 1.02], [17500, 44.8, 1.03], [22500, 45.4, 1.06], [27500, 47.2, 1.10], [35000, 50, 1.2]];
  // Our own scale: which level on the card a Premier rating stands for. 12 500 is the middle of the table above and the middle card.
  const LEVEL = [[0, 35], [5000, 46], [12500, 60], [17500, 70], [22500, 79], [27500, 87], [35000, 97]];
  const MEAN_ACC = 14.5; // % of all shots that hit, over a whole Steam history: about the middle of the players csdb.gg follows
  const FEW = 30;        // matches: with this many the card is half his own numbers and half a beginner's
  const line = (table, x, k) => { if (x <= table[0][0]) return table[0][k]; for (let i = 1; i < table.length; i++) if (x <= table[i][0]) { const a = table[i - 1], b = table[i]; return a[k] + (b[k] - a[k]) * (x - a[0]) / (b[0] - a[0]); } return table[table.length - 1][k]; };
  const cap = v => Math.max(20, Math.min(99, Math.round(v)));
  /** What may be typed in: [name, label, least, most, example]. An empty field is the average of his rating. */
  const FIELDS = [['premier', tr('Рейтинг Премьер'), 0, 45000, '22000'], ['hs', tr('Хедшоты, %'), 1, 100, '45'], ['acc', tr('Точность, %'), 1, 60, '17'], ['kd', tr('Убийства / смерти (K/D)'), 0.1, 5, '1.1'], ['matches', tr('Матчей сыграно'), 1, 50000, '900']];
  /** The averages of a rating: what an empty field stands for. */
  const averages = premier => ({ hs: line(BANDS, premier, 1), kd: line(BANDS, premier, 2), acc: MEAN_ACC });
  /** A real player's statistics turned into the card's three numbers. Reaction is an estimate from rating and K/D: no open source measures it. */
  function fromStats(s) {
    const premier = s.premier ?? 12500, mean = averages(premier), level = line(LEVEL, premier, 1), own = s.matches === undefined ? 1 : s.matches / (s.matches + FEW);
    const mix = v => cap(50 + (v - 50) * own);
    return { aim: mix(level + ((s.acc ?? mean.acc) - mean.acc) * 2), react: mix(level + ((s.kd ?? mean.kd) - mean.kd) * 40), head: mix(60 + ((s.hs ?? mean.hs) - BANDS[2][1]) * 2.3) };
  }
  /** Read the form's texts: { stats } or { bad: the label of the field that is wrong }. */
  function readStats(texts) {
    const stats = {};
    for (const [id, label, least, most] of FIELDS) { const t = String(texts[id] ?? '').replace(/[\s%]/g, '').replace(',', '.'); if (!t) continue; const v = Number(t); if (!(v >= least && v <= most)) return { bad: tr`${label}: от ${least} до ${most}` }; stats[id] = v; }
    return Object.keys(stats).some(k => k !== 'matches') ? { stats } : { bad: tr('Впишите хотя бы рейтинг или хедшоты') };
  }
  const cleanName = n => String(n ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);

  // ---- Cards ----
  /** The one number in the corner. */
  const rating = c => Math.round(c.aim * 0.4 + c.react * 0.35 + c.head * 0.25);
  const mean = five => Math.round(five.reduce((s, c) => s + rating(c), 0) / five.length);
  const price = c => Math.round(140 * Math.pow(1.07, rating(c) - 50) / 10) * 10;
  const tier = c => rating(c) >= 75 ? 'gold' : rating(c) >= 63 ? 'silver' : 'bronze';
  const whole = v => Number.isInteger(v) && v >= 1 && v <= 99;
  /** A card from outside (a friend's code, the other device): only what a card is made of, or null. */
  function check(c) { if (!c || typeof c !== 'object') return null; const name = cleanName(c.name); return name && whole(c.aim) && whole(c.react) && whole(c.head) ? { name, aim: c.aim, react: c.react, head: c.head } : null; }
  const PREFIX = 'DUST1.';
  /** A card as a line of text to send to a friend, and back. The code holds the card alone, not the statistics it was made from. */
  const encode = c => PREFIX + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([c.name, c.aim, c.react, c.head])))).replace(/=+$/, '');
  function decode(text) {
    const m = /DUST1\.([A-Za-z0-9+/]{8,400})/.exec(String(text)); if (!m) return null;
    try { const [name, aim, react, head] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), ch => ch.charCodeAt(0)))); return check({ name, aim, react, head }); } catch (e) { return null; }
  }
  /** What a card changes in the fight; t: the tuning values. */
  const mods = (c, t) => c ? { aimK: 1 + (c.aim - 60) * t.card_aim, react: (c.react - 60) * t.card_react, head: (c.head - 60) * t.card_head } : { aimK: 1, react: 0, head: 0 };

  // Invented players only: real people come in through their own statistics, with their consent. The first five are the squad a new captain has, the next five the rival's.
  const ALL = [
    ['falcon', tr('Сокол'), tr('Капитан'), 62, 58, 60], ['thunder', tr('Гром'), tr('Бьёт в голову'), 54, 56, 72], ['vega', tr('Вега'), tr('Ровная стрельба'), 67, 58, 53], ['storm', tr('Шторм'), tr('Быстрый'), 54, 70, 55], ['lynx', tr('Рысь'), tr('Универсал'), 61, 61, 60],
    ['scorpion', tr('Скорпион'), tr('Капитан'), 60, 62, 58], ['cobra', tr('Кобра'), tr('Быстрая'), 55, 70, 54], ['jackal', tr('Шакал'), tr('Бьёт в голову'), 56, 53, 72], ['varan', tr('Варан'), tr('Ровная стрельба'), 68, 55, 55], ['viper', tr('Гюрза'), tr('Универсал'), 61, 60, 61],
    ['pup', tr('Щенок'), tr('Новичок, 16 лет'), 44, 62, 46], ['clerk', tr('Бухгалтер'), tr('Играет после работы'), 57, 41, 50], ['spark', tr('Искра'), tr('Молодой талант, 17 лет'), 60, 86, 58], ['grandpa', tr('Дед'), tr('Ветеран, 38 лет'), 79, 42, 74], ['fuse', tr('Фитиль'), tr('Горячая голова'), 52, 78, 64],
    ['anchor', tr('Якорь'), tr('Держит точку'), 74, 62, 60], ['blizzard', tr('Метель'), tr('Очередями'), 78, 68, 48], ['barge', tr('Баржа'), tr('Медленный, но меткий'), 83, 46, 66], ['nail', tr('Гвоздь'), tr('Только в голову'), 61, 66, 92], ['comet', tr('Комета'), tr('Первый в бою'), 70, 88, 62],
    ['count', tr('Граф'), tr('Хладнокровный'), 82, 74, 70], ['razor', tr('Бритва'), tr('Почти профи'), 80, 84, 76], ['oracle', tr('Оракул'), tr('Чемпион'), 90, 86, 80], ['legend', tr('Легенда'), tr('Один на поколение'), 94, 93, 92],
  ].map(([id, name, who, aim, react, head]) => ({ id, name, who, aim, react, head }));
  const HOME = ALL.slice(0, 5).map(c => c.id), AWAY = ALL.slice(5, 10).map(c => c.id);
  const byId = id => ALL.find(c => c.id === id);
  /** Five for the bot (or the second player at one screen) near a mean rating; rand gives 0–1. Nobody of the captain's own five. */
  function rival(target, taken, rand) {
    const names = new Set(taken.map(c => c.name)), pool = ALL.filter(c => !names.has(c.name) && !HOME.includes(c.id)).map(c => ({ c, r: rating(c), w: rand() })), five = [];
    while (five.length < 5) { // each next one pulls the mean towards the target; a little chance decides between equals
      const want = target * (five.length + 1) - five.reduce((s, q) => s + q.r, 0); pool.sort((a, b) => Math.abs(a.r - want) + a.w * 9 - Math.abs(b.r - want) - b.w * 9); five.push(pool.shift());
    }
    return five.map(q => q.c);
  }

  // ---- The captain's club: his coins, his cards and his five, kept in this browser ----
  /** The saved club, mended: whatever is missing or spoilt falls back to a new captain's. */
  function openClub(text, coins) {
    let d = null; try { d = JSON.parse(text); } catch (e) { /* a new one */ }
    d = d && typeof d === 'object' ? d : {};
    const mine = (Array.isArray(d.mine) ? d.mine : []).map(c => { const ok = check(c); return ok && /^my\d+$/.test(c.id) ? { id: c.id, who: c.from === 'friend' ? tr('Карточка друга') : tr('По статистике'), from: c.from === 'friend' ? 'friend' : 'stats', ...ok } : null; }).filter(Boolean);
    const own = [...new Set([...HOME, ...(Array.isArray(d.own) ? d.own.filter(byId) : [])])], has = id => own.includes(id) || mine.some(c => c.id === id);
    const five = Array.isArray(d.five) && d.five.length === 5 && d.five.every(has) && new Set(d.five).size === 5 ? d.five : [...HOME];
    return { coins: Number.isFinite(d.coins) && d.coins >= 0 ? Math.floor(d.coins) : coins, own, mine, five };
  }
  const find = (club, id) => club.mine.find(c => c.id === id) || byId(id);
  const squad = club => club.five.map(id => find(club, id));
  /** Buy a card for coins; false when there are too few or it is his already. */
  function buy(club, id) { const c = byId(id); if (!c || club.own.includes(id) || club.coins < price(c)) return false; club.coins -= price(c); club.own.push(id); return true; }
  /** Put a card on a fighter; if it already sits on another, the two change places. */
  function put(club, slot, id) { if (!find(club, id) || !(club.own.includes(id) || club.mine.some(c => c.id === id))) return false; const at = club.five.indexOf(id); if (at >= 0) club.five[at] = club.five[slot]; club.five[slot] = id; return true; }
  /** Add a card made from statistics or a friend's code; the same name again renews that card. */
  function add(club, card, from) {
    const ok = check(card); if (!ok) return null; const old = club.mine.find(c => c.name === ok.name), base = { who: from === 'friend' ? tr('Карточка друга') : tr('По статистике'), from, ...ok };
    if (old) return Object.assign(old, base).id;
    const id = 'my' + (1 + Math.max(0, ...club.mine.map(c => +c.id.slice(2)))); club.mine.push({ id, ...base }); return id;
  }
  /** Take a made card out of the club; the first free one of the starting five takes its place. */
  function drop(club, id) { club.mine = club.mine.filter(c => c.id !== id); const at = club.five.indexOf(id); if (at >= 0) club.five[at] = HOME.find(h => !club.five.includes(h)); }

  const api = { FIELDS, ALL, HOME, AWAY, averages, fromStats, readStats, cleanName, rating, mean, price, tier, check, encode, decode, mods, byId, rival, openClub, find, squad, buy, put, add, drop };
  if (typeof module !== 'undefined') module.exports = api; else window.CARDS = api;
})();
