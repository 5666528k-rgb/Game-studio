'use strict';
// Рулетка в начале раунда: ставки обоих игроков, число от 0 до 36, выигрыш, экран стола.
// The number is the second at which the defence plants the bomb (the person's rule, 2026-12-31). European wheel: one zero, the pockets in their real order. A win gives the stake back and pays on top.
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const numColor = n => n === 0 ? 'g' : REDS.has(n) ? 'r' : 'b';
/** Every bet but a single number: [name, wins on n, pays to one]. A single number is 'n0'…'n36' and pays 35. */
const BETS = {
  d1: [tr('1–12'), n => n > 0 && n < 13, 2], d2: [tr('13–24'), n => n > 12 && n < 25, 2], d3: [tr('25–36'), n => n > 24, 2],
  c1: ['2:1', n => n > 0 && n % 3 === 1, 2], c2: ['2:1', n => n % 3 === 2, 2], c3: ['2:1', n => n > 0 && n % 3 === 0, 2],
  low: [tr('1–18'), n => n > 0 && n < 19, 1], even: [tr('Чёт'), n => n > 0 && n % 2 === 0, 1], red: [tr('Красное'), n => REDS.has(n), 1],
  black: [tr('Чёрное'), n => n > 0 && !REDS.has(n), 1], odd: [tr('Нечет'), n => n % 2 === 1, 1], high: [tr('19–36'), n => n > 18, 1],
};
const isBet = id => id in BETS || /^n\d+$/.test(id) && +id.slice(1) < 37;
const betWins = (id, n) => BETS[id] ? BETS[id][1](n) : +id.slice(1) === n;
const betPays = id => BETS[id] ? BETS[id][2] : 35;

// ---- The rules --------------------------------------------------------------------------------------
/** The table of a new round: phase 'bets' for bet_time seconds, 'turn' while the ball runs, then 'done'. who: whose chips a press puts down. */
function newWheel() {
  let t = Math.imul(match.seed, 0x5bd1e995) ^ Math.imul(match.round + 1, 0x27d4eb2f); // dice of its own: the machines and the fight are left alone
  const die = () => { t = (t + 0x6D2B79F5) | 0; let q = Math.imul(t ^ t >>> 15, t | 1); q ^= q + Math.imul(q ^ q >>> 7, q | 61); return ((q ^ q >>> 14) >>> 0) / 4294967296; };
  state.wheel = { num: Math.floor(die() * 37), die, phase: 'bets', left: tune.bet_time, end: 0, bets: [{}, {}], won: [0, 0], who: 0 }; state.plantAt = null;
  for (const p of match.players) if (!p.human) botBets(p);
}
/** One coin of player p on a field of the table. */
function placeBet(p, id) {
  const w = state.wheel; if (w.phase !== 'bets' || !isBet(id) || p.bank < 1) return false;
  p.bank--; w.bets[p.k][id] = (w.bets[p.k][id] || 0) + 1; return true;
}
const staked = p => Object.values(state.wheel.bets[p.k]).reduce((a, n) => a + n, 0);
function clearBets(p) { const w = state.wheel; if (w.phase !== 'bets') return; p.bank += staked(p); w.bets[p.k] = {}; }
/** The bot puts down a coin or two now and then, on the plain bets mostly. */
function botBets(p) {
  const { die } = state.wheel; if (p.bank <= tune.bot_reserve || die() > tune.bot_bets) return;
  const plain = ['red', 'black', 'even', 'odd', 'low', 'high', 'd1', 'd2', 'd3'];
  for (let k = die() < 0.4 ? 2 : 1; k > 0; k--) placeBet(p, die() < 0.15 ? 'n' + Math.floor(die() * 37) : plain[Math.floor(die() * plain.length)]);
}
/** The ball has stopped: the winners are paid, and the second of the bomb is known to both. */
function settleWheel() {
  const w = state.wheel; if (w.phase === 'done') return; w.phase = 'done'; state.plantAt = w.num;
  for (const p of match.players) { for (const [id, n] of Object.entries(w.bets[p.k])) if (betWins(id, w.num)) w.won[p.k] += n * (betPays(id) + 1); p.bank = Math.min(tune.max_bank, p.bank + w.won[p.k]); }
  events.push({ type: 'wheel', num: w.num, bets: w.bets, won: w.won });
}

// ---- The screen --------------------------------------------------------------------------------------
const TURN_MS = 4600;
function startWheel() { const w = state.wheel; if (w.phase !== 'bets') return; w.phase = 'turn'; w.end = performance.now() + (spinMoves() ? TURN_MS : 0); if (!spinMoves()) stopWheel(); else for (let k = 0, at = 0; at < TURN_MS - 300; k++, at += 70 + k * k * 0.32) setTimeout(() => state && state.wheel === w && w.phase === 'turn' && tone(1500, 0.012, 'square', 0.03), at); buildUI(); }
function stopWheel() { settleWheel(); const w = state.wheel, mine = match.players.some(p => p.human && w.won[p.k]); if (mine) [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.2), spinMoves() ? i * 110 : 0)); else tone(520, 0.1, 'triangle', 0.15); }
/** The wheel itself, drawn once. */
const wheelSVG = (() => {
  const A = 360 / 37, P = (r, a) => [(r * Math.sin(a * Math.PI / 180)).toFixed(2), (-r * Math.cos(a * Math.PI / 180)).toFixed(2)], COL = { g: '#12803c', r: '#b3201a', b: '#17120f' };
  const cut = WHEEL.map((n, i) => { const a = (i - 0.5) * A, b = a + A; return `<path d="M${P(66, a)}L${P(92, a)}A92 92 0 0 1 ${P(92, b)}L${P(66, b)}A66 66 0 0 0 ${P(66, a)}" fill="${COL[numColor(n)]}" stroke="#d9b25a" stroke-width=".7"/><text transform="rotate(${(i * A).toFixed(2)}) translate(0 -80)" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">${n}</text>`; }).join('');
  return `<svg viewBox="-95.5 -95.5 191 191" aria-hidden="true"><defs><radialGradient id="wood"><stop offset=".55" stop-color="#8a4a1c"/><stop offset="1" stop-color="#4a220b"/></radialGradient><radialGradient id="brass" cx=".4" cy=".35"><stop stop-color="#fff1b8"/><stop offset=".5" stop-color="#d9a63a"/><stop offset="1" stop-color="#7a4d10"/></radialGradient></defs>
    <circle r="95" fill="url(#brass)"/>${cut}<circle r="66" fill="url(#wood)" stroke="#d9b25a" stroke-width="1.5"/><circle r="47" fill="none" stroke="#d9b25a" stroke-width=".8"/>
    ${[0, 45, 90, 135].map(a => `<rect x="-1.6" y="-34" width="3.2" height="68" rx="1.6" fill="url(#brass)" transform="rotate(${a})"/>`).join('')}<circle r="11" fill="url(#brass)"/></svg>`;
})();
/** A clay chip seen from above, in the player's colour: striped edge, a ring and a paper middle with the number of coins. More coins make a taller pile. */
const chip = (k, n = '') => `<i class="chip p${k}" style="--h:${Math.min(5, n || 1)}"><svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" class="cl"/><circle r="41.5" class="st" pathLength="48"/><circle r="34" class="in"/><circle r="29.5" class="dt" pathLength="60"/><circle r="24" class="pp"/><circle r="48" class="li"/></svg><b>${n}</b></i>`;
/** The chips on a field. */
const chips = id => match.players.map((p, k) => state.wheel.bets[k][id] ? chip(k, state.wheel.bets[k][id]) : '').join('');
function wheelHTML() {
  const w = state.wheel, hum = match.players.filter(p => p.human), p = match.players[w.who], open = w.phase === 'bets', done = w.phase === 'done', on = id => done && betWins(id, w.num) ? 'hit' : '';
  const field = (id, cls, name, pays, pos = '') => `<button class="bf ${cls} ${on(id)}" data-bet="${id}" ${open && p.bank > 0 ? '' : 'disabled'} ${pos} title="${esc(name)}: ${pays}:1" aria-label="${esc(name)}, ${pays}:1"><span>${id === 'red' || id === 'black' ? '' : name}</span>${chips(id)}</button>`;
  const nums = Array.from({ length: 37 }, (_, n) => field('n' + n, 'num ' + numColor(n), n, 35, n ? `style="--a:${Math.ceil(n / 3)};--b:${3 - (n - 1) % 3}"` : '')).join('');
  const bank = q => `<span class="wbk p${q.k}">${chip(q.k)}${esc(q.name)} <b>${q.bank}</b>${done && w.won[q.k] ? `<em>+${w.won[q.k]}</em>` : staked(q) ? tr`<small>на столе ${staked(q)}</small>` : ''}</span>`;
  const say = done ? w.num ? tr`Бомба на <b>${w.num}</b> с` : tr('Бомба <b>сразу</b>') : open ? tr('Ставьте монеты') : tr('Ставок больше нет');
  const hub = done ? `<b class="wn ${numColor(w.num)}">${w.num}</b>` : open ? `<b id="wtime">${Math.max(0, Math.ceil(w.left))}</b>` : '';
  return tr`<div class="stop"><span class="sr">Раунд ${match.round + 1} из ${matchRounds()}</span><span class="banks">${pair().filter(q => q.human).map(bank).join('')}</span><button data-tomenu class="tomenu" title="Меню" aria-label="Меню">☰</button></div>
    <div class="table"><h2 class="mouth">${tr('Рулетка')}</h2><div class="wheel ${w.phase}" style="--ball:${WHEEL.indexOf(w.num) * 360 / 37}deg"><div class="wturn">${wheelSVG}</div><div class="ball"><i></i></div>${hub}</div><div class="wsay" role="status"><span>${say}</span></div>
    <div class="felt">${nums}${[1, 2, 3].map(k => field('c' + k, 'c c' + k, BETS['c' + k][0], 2)).join('')}${['d1', 'd2', 'd3'].map((id, k) => field(id, 'd d' + (k + 1), BETS[id][0], 2)).join('')}${['low', 'even', 'red', 'black', 'odd', 'high'].map((id, k) => field(id, `e e${k + 1} ${id}`, BETS[id][0], 1)).join('')}</div></div>
    <div class="sacts">${done ? tr('<button class="go2" data-wheel="next">К автоматам →</button>') : `${hum.length > 1 ? hum.map(q => tr`<button class="who${q.k}" data-wheel="who${q.k}" aria-pressed="${w.who === q.k}">Ставит ${esc(q.name)}</button>`).join('') : ''}<button data-wheel="clear" ${open && staked(p) ? '' : 'disabled'}>${tr('Убрать ставки')}</button><button class="go2" data-wheel="turn" ${open ? '' : 'disabled'}>${tr('Крутить')}</button>`}</div>`;
}
function pressWheel(d) {
  const w = state.wheel, p = match.players[w.who];
  if (d.bet) { if (placeBet(p, d.bet)) tone(900, 0.03, 'square', 0.08); else if (w.phase === 'bets') toast(tr('Не хватает монет')); }
  else if (d.wheel === 'clear') clearBets(p); else if (d.wheel === 'turn') return startWheel(); else if (/^who/.test(d.wheel)) w.who = +d.wheel.slice(3);
  else if (d.wheel === 'next' && w.phase === 'done') { tone(700, 0.07, 'triangle', 0.15); return toMachines(); }
  buildUI();
}
/** While the table is on the screen: the time for bets runs out, the ball stops. */
function wheelStep(dt) {
  const w = state.wheel;
  if (w.phase === 'bets') { const was = Math.ceil(w.left); w.left -= dt; const now = Math.ceil(w.left); if (now !== was) { const el = $('#wtime'); if (el) el.textContent = Math.max(0, now); if (now <= 3 && now > 0) tone(1200, 0.03, 'square', 0.05); } if (w.left <= 0 || pressed('Space') || pressed('Enter')) startWheel(); }
  else if (w.phase === 'turn') { if (performance.now() >= w.end) { stopWheel(); buildUI(); } }
  else if (pressed('Enter') || pressed('Space')) toMachines();
}
