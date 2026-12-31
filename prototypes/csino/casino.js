'use strict';
// Автоматы: барабаны, выпадения, призы, четвёртый боец, прокрутки соперника и экран автоматов.
// Drums and prizes are in config.js (SLOTS, spin_price, hold_price, prize_aim). A drum is a fighter: the first is for the first one, and so on.
const MACHINES = { atk: ['gun', 'armor', 'zone'], def: ['gun', 'armor'] };
const MACHINE_NAME = { gun: tr('Оружие'), armor: tr('Броня'), zone: tr('Место'), joker: tr('Джокер') };
const SPECIAL = { joker: tr('Джокер') };
const ARMOR_LEVEL = { none: 0, vest: 1, helmet: 2 };
/** What drum i of a machine gives: the joker's machine dresses one fighter with a gun, armour and a place. */
const drumKind = (p, kind, i) => kind !== 'joker' ? kind : ['gun', 'armor', p.side === 'atk' ? 'zone' : 'slot'][i];
const isSpecial = s => s in SPECIAL;

// ---- Dice and drums -------------------------------------------------------------------------------
/** The machines' own dice, apart from the fight's: one row of numbers for a player and a round. */
const dice = p => { let t = p.spin.dice = (p.spin.dice + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // mulberry32
/** One entry of a table {name: how many of them}. */
function drawFrom(p, table) {
  const all = Object.entries(table), sum = all.reduce((a, [, n]) => a + n, 0); let r = dice(p) * sum;
  for (const [k, n] of all) if ((r -= n) < 0) return k; return all[all.length - 1][0];
}
/** The drum of a machine as it is glued, symbol after symbol, the same for all three and for the whole match (the person's rule, 2026-12-31: as in real machines). Every kind is spread round it as evenly as it goes. */
const STRIPS = {};
function stripOf(kind) {
  if (STRIPS[kind]) return STRIPS[kind]; const all = Object.entries(SLOTS[kind]).flatMap(([sym, n], q) => Array.from({ length: n }, (_, k) => ({ sym, at: (k + 0.5 + q * 0.037) / n })));
  return STRIPS[kind] = all.sort((a, b) => a.at - b.at).map(s => s.sym);
}
/** How often three of sym come with no drum held, where the person set it himself (SLOTS.odds); else 0. */
const setOdds = (m, sym) => m.kind === 'gun' && !m.held.some(Boolean) && SLOTS.odds[sym] ? 1 / SLOTS.odds[sym] : 0;
/** The chance that the next spin puts three of sym in a row, with the drums that are held: the set odds, or counted from the strip, one joker may be the third. */
function chance3(m, sym) {
  const set = setOdds(m, sym); if (set) return set; if (m.kind !== 'gun' || m.held.some(Boolean)) return strip3(m, sym);
  const own = Object.keys(SLOTS.odds); return strip3(m, sym) * (1 - own.reduce((a, s) => a + setOdds(m, s), 0)) / (1 - own.reduce((a, s) => a + strip3(m, s), 0)); // the set ones are drawn first, the rest share what is left
}
function strip3(m, sym) {
  const T = SLOTS[m.kind], all = stripOf(m.kind).length, at = (i, s) => m.held[i] ? +(m.reels[i].sym === s) : (T[s] || 0) / all, of = (a, b, c) => at(0, a) * at(1, b) * at(2, c);
  return sym === 'joker' ? of(sym, sym, sym) : of(sym, sym, sym) + of('joker', sym, sym) + of(sym, 'joker', sym) + of(sym, sym, 'joker');
}
const itemsOf = kind => Object.fromEntries(Object.entries(SLOTS[kind]).filter(([k]) => !isSpecial(k)));
const drawCond = p => drawFrom(p, Object.fromEntries(Object.entries(SLOTS.cond).map(([k, c]) => [k, c.odds])));
const hasCond = (kind, item) => kind === 'gun' || kind === 'armor' && item !== 'none';
/** Where free drums stop: first the dice say whether one of the set threes comes, with a joker as the third as often as the strip has it; else the drums turn on their own, and a set three does not count. */
function rollReels(p, m) {
  let r = dice(p); const T = SLOTS[m.kind], pick = () => [0, 1, 2].map(() => drawFrom(p, T)), three = s => threeSyms(s) in SLOTS.odds;
  if (m.kind !== 'gun' || m.held.some(Boolean)) return pick();
  for (const sym in SLOTS.odds) if ((r -= setOdds(m, sym)) < 0) { const out = [sym, sym, sym], j = 3 * T.joker / (T[sym] + 3 * T.joker); if (dice(p) < j) out[Math.floor(dice(p) * 3)] = 'joker'; return out; }
  let out; do out = pick(); while (three(out)); return out;
}
/** A drum that stopped on sym. A joker alone still gives the fighter a random thing (the person's rule, 2026-12-31). */
function drum(p, kind, sym) {
  const item = kind === 'slot' ? sym : isSpecial(sym) ? drawFrom(p, itemsOf(kind)) : sym;
  return { kind, sym, item, cond: hasCond(kind, item) ? drawCond(p) : null, far: kind === 'zone' ? dice(p) : 0 }; // far: how far along the zone he comes in
}
const freeSlot = p => { const free = slots.filter(s => !p.squad.some(f => f.slot === s.name)); return free[Math.floor(dice(p) * free.length)].name; };
const newMachine = kind => ({ kind, reels: null, held: [false, false, false], free: 1, spins: 0, win: null });

// ---- The rules --------------------------------------------------------------------------------------
/** A new round at the machines: the hired fourth fighter is gone, the survivors have what they saved. */
function startSpins(p) {
  p.squad.length = p.size; for (const f of p.squad) Object.assign(f, { bought: {}, secret: null }, p.side === 'atk' ? { zone: null, spawn: null } : {});
  p.spin = { dice: Math.imul(match.seed, 0x9E3779B1) ^ Math.imul(match.round + 1, 0x85EBCA6B) ^ Math.imul(p.k + 1, 0xC2B2AE35), list: MACHINES[p.side].map(newMachine), at: 0, lucky: false, prize: false, extra: false, done: false, shown: 0 };
  dress(p);
}
const machineOf = p => p.spin.list[p.spin.at];
/** Price of the next spin: the first is free, after it a coin; a coin more for every drum that stays. */
const spinCost = m => (m.free > 0 ? 0 : tune.spin_price) + m.held.filter(Boolean).length * tune.hold_price;
const canSpin = p => spinCost(machineOf(p)) <= p.bank;
/** Hold drum i or let it go; two at most. It stays held on every spin of this machine, a coin each time, until it is let go (the person's rule, 2026-12-31). */
function holdDrum(p, i) {
  const m = machineOf(p); if (!m.reels || !(i in m.held)) return false;
  if (!m.held[i] && m.held.filter(Boolean).length >= 2) return false; m.held[i] = !m.held[i]; return true;
}
/** Three in a row: 'joker', a thing, or null. One joker stands for the third of two equal symbols. */
const threeOf = m => m.kind === 'joker' ? null : threeSyms(m.reels.map(r => r.sym));
function threeSyms(syms) {
  const rest = syms.filter(s => s !== 'joker');
  return !rest.length ? 'joker' : rest.length >= 2 && rest.every(s => s === rest[0]) ? rest[0] : null;
}
/** Turn the drums of the machine the player stands at. False when there are not enough coins. */
function spin(p) {
  const s = p.spin, m = machineOf(p), cost = spinCost(m); if (cost > p.bank) return false;
  p.bank -= cost; if (m.free > 0) m.free--;
  const lucky = s.lucky && !m.spins && m.kind !== 'joker' && (({ none, ...good }) => drawFrom(p, good))(itemsOf(m.kind)); // after three in a row the next machines start with three in a row
  const roll = m.kind !== 'joker' && !lucky && rollReels(p, m);
  m.reels = [0, 1, 2].map(i => {
    if (m.held[i]) return m.reels[i]; const kind = drumKind(p, m.kind, i);
    return drum(p, kind, lucky || (kind === 'slot' ? freeSlot(p) : roll ? roll[i] : drawFrom(p, itemsOf(kind))));
  });
  m.turned = m.held.map(h => !h); m.spins++; m.win = threeOf(m); s.shown++;
  if (m.win === 'joker') { if (s.extra) m.free++; else hire(p); }
  else if (m.win) {
    for (const r of m.reels) if (r.sym === 'joker') { r.item = m.win; r.open = true; if (!r.cond && hasCond(m.kind, m.win)) r.cond = drawCond(p); }
    if (m.win !== 'none') s.lucky = true; if (m.win === 'sniper') s.prize = true;
  }
  dress(p); return true;
}
/** Three jokers: a fourth fighter for this round, and a machine of his own next in the row. */
function hire(p) {
  const f = newFighter(p.size, p.side); f.card = p.spare; f.name = tr('Джокер'); f.joker = true; f.bought = {}; if (!p.human) f.color = (p.side === 'atk' ? TEAM_COL : DEF_COL)[f.i];
  f.zone = null; p.spin.extra = true; p.squad.push(f); p.spin.list.splice(p.spin.at + 1, 0, newMachine('joker'));
}
const ammoOf = r => Math.ceil(W(r.item).mag * SLOTS.cond[r.cond].mags);
const gunWorth = g => W(g.weapon).price * 10 + Math.min(9, g.ammo / W(g.weapon).mag); // the dearer gun, of two alike the fuller one
const armorWorth = a => a.armor ? a.pts + (a.armor > 1 ? 20 : 0) : 0;
/** A thing that lies under a joker. Where the joker made three in a row it is no secret: everybody sees what it stands for. */
const hides = (p, r) => !!r && isSpecial(r.sym) && !r.open;
/** Put on the fighters what the drums show. A survivor keeps his own thing where it is the better one. */
function dress(p) {
  const by = Object.fromEntries(p.spin.list.map(m => [m.kind, m.reels || []]));
  const taken = [];
  p.squad.forEach((f, i) => {
    const four = i >= p.size, [gun, armor, place] = four ? by.joker : [by.gun[i], by.armor[i], (by.zone || [])[i]], own = f.own;
    const g = gun && { weapon: gun.item, ammo: ammoOf(gun), cond: gun.cond }, a = armor && { armor: ARMOR_LEVEL[armor.item], pts: armor.cond ? SLOTS.cond[armor.cond].armor : 0 };
    Object.assign(f, g && gunWorth(g) > gunWorth(own) ? g : { weapon: own.weapon, ammo: own.ammo, cond: own.cond }, a && armorWorth(a) > armorWorth(own) ? a : { armor: own.armor, pts: own.pts });
    f.util = { ...own.util, ...f.bought };
    f.secret = { gun: hides(p, gun), armor: hides(p, armor) }; // under a joker: told when the plan begins (the person's rule, 2026-12-31)
    if (place && place.kind === 'zone') { f.zone = place.item; f.spawn = spawnAt(place.item, place.far, taken); taken.push(f.spawn); } else if (place) f.slot = place.item;
    if (f.zone || p.side === 'def') aimNades(f);
  });
}
/** The plan begins: what lay under the jokers is out in the open. */
function reveal(p) { for (const f of p.squad) f.secret = null; }
/** On to the next machine; false after the last one. */
function nextMachine(p) { const s = p.spin; if (s.at < s.list.length - 1) { s.at++; return true; } s.done = true; return false; }
/** Whatever is left unspun gets its free spin: the time is over, or a check hurries. */
function finishSpins(p) { if (p.spin.done) return; do if (!machineOf(p).spins) spin(p); while (nextMachine(p)); }

/** The bot at the machines: it looks at what the squad would go out with, spins again while that is poor and leaves the good drums. It knows no more than a player does. */
function botSpins(p) {
  const s = p.spin; if (s.done) return;
  do {
    const m = machineOf(p); spin(p); if (m.kind === 'zone') continue;
    for (let k = 0; k < tune.bot_spins; k++) {
      const worth = p.squad.slice(0, p.size).map(f => m.kind === 'gun' ? W(f.weapon).price * (f.ammo >= W(f.weapon).mag ? 1 : 0.6) : armorWorth(f) / 20); // a gun by its coins, armour from 0 to 6
      const good = m.kind === 'gun' ? tune.bot_gun : tune.bot_armor, jokers = m.reels.map(r => r.sym === 'joker'), hunt = m.kind !== 'joker' && !s.extra && jokers.filter(Boolean).length === 2 && p.bank > tune.bot_hunt;
      if (!m.free && !hunt && (m.kind === 'joker' || worth.reduce((a, b) => a + b, 0) >= good * p.size || p.bank <= tune.bot_reserve)) break;
      m.held = [false, false, false]; const keep = hunt ? jokers : worth.map((w, i) => w >= good * 1.2 && m.kind !== 'joker');
      keep.forEach((on, i) => { if (on) holdDrum(p, i); }); while (spinCost(m) > p.bank) { const i = m.held.lastIndexOf(true); if (i < 0) break; m.held[i] = false; }
      if (!spin(p)) break;
    }
    m.held = [false, false, false];
  } while (nextMachine(p));
}

// ---- The grenade shop, right after the machines (the person's rule, 2026-12-31) ----
/** Buy a grenade for fighter f, or give back one bought just now. One of each kind; what he kept from the last round stays his. */
function tradeNade(p, f, t) {
  const cost = NADE(t).price; if (f.bought[t]) { delete f.bought[t]; p.bank = Math.min(tune.max_bank, p.bank + cost); f.util[t] = false; }
  else if (f.util[t] || p.bank < cost) return false; else { p.bank -= cost; f.bought[t] = f.util[t] = true; }
  aimNades(f); return true;
}
/** The bot buys a few with what it does not keep for the next round. */
function botShop(p) { for (let k = 0; k < tune.bot_nades && p.bank > tune.bot_reserve; k++) { const free = p.squad.flatMap(f => NADES.filter(t => !f.util[t]).map(t => [f, t])); if (!free.length) return; const [f, t] = free[Math.floor(dice(p) * free.length)]; tradeNade(p, f, t); } }

// ---- The screen ------------------------------------------------------------------------------------
const slotArt = n => `assets/ui/slot-${n}.webp`;
const spinMoves = () => !CHEAP && !CALM.matches && params.get('manual') !== '1';
let spinEnd = 0, spinHeld = ''; // when the drums stop, and the squad's row as it was before them
const spinBusy = () => spinEnd > 0;
const gunPics = {};
/** A picture of the 3D weapon for a drum, drawn once; its flat icon where there is no model. */
function gunPic(id) {
  if (gunPics[id] === undefined) try { const R = gunRenderer(420, 210); gunPics[id] = showGun(R, id, 0, 0.06) ? R.c.toDataURL('image/png') : ''; } catch (e) { gunPics[id] = ''; }
  return gunPics[id] ? `<img src="${gunPics[id]}" alt="">` : wIcon(W(id));
}
const placePics = {};
/** A small map: the zone he comes in on, from where it begins to the first hiding place, or his own hiding place. */
function placePic(r) {
  const key = r.kind + r.item; if (placePics[key]) return placePics[key];
  const c = document.createElement('canvas'), k = 200 / radar.W, x = c.getContext('2d'), zone = r.kind === 'zone', s = !zone && slots.find(q => q.name === r.item); c.width = 200; c.height = radar.D * k;
  x.drawImage(radar.base, 0, 0, c.width, c.height); x.lineJoin = x.lineCap = 'round'; const col = lineColor(zone ? r.item : spotLine(s)), at = s;
  if (zone) { const way = lineFor(r.item, 2), [a, b] = spawnRange(r.item), pts = Array.from({ length: 24 }, (_, i) => pointAt(way, a + (b - a) * i / 23)); for (const [w, st] of [[34, '#1d1206'], [25, col]]) { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p.x * k, p.z * k) : x.moveTo(p.x * k, p.z * k)); x.lineWidth = w; x.strokeStyle = st; x.stroke(); } }
  else { x.beginPath(); x.arc(at.x * k, at.z * k, 15, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 5; x.strokeStyle = '#1d1206'; x.stroke(); }
  x.fillStyle = '#e5302a'; x.fillRect(bomb.x * k - 11, bomb.z * k - 11, 22, 22);
  return placePics[key] = `<span class="zi"><img src="${c.toDataURL('image/png')}" alt=""></span>`;
}
/** One curved magazine with the rounds seen in it: full to the top, half, or a couple at the bottom; it glows green, yellow or red (the person's rule, 2026-12-31). */
function magPic(cond) {
  const n = { new: 9, mid: 5, worn: 2 }[cond], rounds = Array.from({ length: n }, (_, k) => { const y = 88 - k * 9, x = 21 + ((88 - y) / 80) ** 2 * 13 - 13 * ((88 - 8) / 80) ** 2 * 0; return `<g transform="translate(${(x - 9).toFixed(1)} ${y}) rotate(-8)"><rect width="13" height="6" rx="1.5" fill="#d9a437"/><path d="M13 .6h3.500q5 .8 6 2.400-1 1.600-6 2.400H13z" fill="#b5652a"/></g>`; }).join('');
  return `<svg class="mag m-${cond}" viewBox="0 0 56 104" aria-hidden="true"><path d="M22 3h27Q41 44 37 101H7Q8 40 22 3z" fill="#20262d" stroke="#0a0d10" stroke-width="3"/><path d="M25 8h18Q36 46 33 96H12Q13 44 25 8z" fill="#3b4550"/>${rounds}<path d="M20 2h31l-1 5H18z" fill="#59636e"/></svg>`;
}
const itemName = r => r.kind === 'gun' ? W(r.item).name : r.kind === 'armor' ? ARMORY.armor[ARMOR_LEVEL[r.item]].name : r.kind === 'zone' ? lineName(r.item) : slots.find(s => s.name === r.item).label;
const itemPic = r => r.kind === 'gun' ? gunPic(r.item) : r.kind === 'armor' ? `<img src="${slotArt(r.item)}" alt="">` : placePic(r);
const condLine = r => !r.cond ? '' : r.kind === 'gun' ? tr`<span class="ammo">${magPic(r.cond)}<em>${SLOTS.cond[r.cond].name}<br>${ammoOf(r)} патр.</em></span>` : tr`<em>${SLOTS.cond[r.cond].name}, ${SLOTS.cond[r.cond].armor} ед.</em>`;
/** One symbol on a drum. What a joker brings stays unknown until the plan. */
function cellHTML(r) {
  const sp = isSpecial(r.sym);
  return `<div class="cell ${sp ? 'sp' : ''} k-${r.kind} ${!sp && r.cond ? 'c-' + r.cond : ''}"><span class="pic">${sp ? `<img src="${slotArt(r.sym)}" alt="">` : itemPic(r)}</span><b>${esc(sp ? SPECIAL[r.sym] : itemName(r))}</b>${sp ? `<small>${r.open ? esc(itemName(r)) : tr('что под ним, узнаете на плане')}</small>` : condLine(r)}</div>`;
}
/** Symbols that run past before a drum stops, in the order they are glued on it; only for the eye. */
function runners(p, m, i) {
  const kind = drumKind(p, m.kind, i), all = kind === 'slot' ? slots.map(s => s.name) : m.kind === 'joker' ? Object.keys(itemsOf(kind)) : stripOf(kind), n = 9 + i * 4, end = Math.max(0, all.indexOf(m.reels[i].sym));
  return Array.from({ length: n }, (_, k) => { const sym = all[(((end - n + k) % all.length) + all.length) % all.length]; return { kind, sym, item: sym, cond: !isSpecial(sym) && hasCond(kind, sym) ? 'new' : null }; });
}
const drumFor = (p, m, i) => m.kind === 'joker' ? [tr('Оружие'), tr('Броня'), p.side === 'atk' ? tr('Место') : tr('Нычка')][i] : p.squad[i].name;
/** What three in a row of a symbol is called and gives. */
const threeName = (kind, sym) => isSpecial(sym) ? SPECIAL[sym] : itemName({ kind, item: sym });
const threeGives = sym => sym === 'joker' ? tr('четвёртый боец') : sym === 'sniper' ? tr`точность +${Math.round(tune.prize_aim * 100)}%` : '';
const oneIn = c => c <= 0 ? '—' : c >= 0.1 ? Math.round(c * 100) + '%' : tr`1 к ${Math.round(1 / c).toLocaleString('ru-RU')}`;
/** Everything that can come three in a row, the likeliest at the bottom. The row nearest to three on the next spin is lit. */
const threesOf = m => { const none = { ...m, held: [false, false, false] }; return Object.keys(SLOTS[m.kind]).filter(s => s !== 'none').map(sym => ({ sym, base: chance3(none, sym), now: chance3(m, sym) })).sort((a, b) => a.base - b.base); };
/** The best pair to hold on the drums as they stand: {sym, held, now}, or null. */
function bestPair(m) {
  if (!m.reels || m.win) return null; let best = null;
  for (const held of [[true, true, false], [true, false, true], [false, true, true]]) for (const { sym, now } of threesOf({ ...m, held })) if (now > 0.02 && (!best || now > best.now)) best = { sym, held, now }; return best;
}
function oddsHTML(p, m) {
  if (m.kind === 'joker') return tr`<aside class="odds note"><h3>Четвёртый боец</h3><p>Эта прокрутка только для Джокера: оружие, броня и ${p.side === 'atk' ? tr('место появления') : tr('нычка')}.</p><p>Он играет один раунд.</p></aside>`;
  const rows = threesOf(m), top = rows.reduce((b, q) => q.now >= b.now ? q : b), even = rows.filter(q => q.now > top.now * 0.999).length > 1, sure = p.spin.lucky && !m.spins, pic = q => isSpecial(q.sym) ? `<img src="${slotArt(q.sym)}" alt="">` : itemPic({ kind: m.kind, item: q.sym });
  return tr`<aside class="odds"><h3>Три в ряд</h3><ul>${rows.map(q => `<li class="${q === top && !sure && !even ? 'top' : ''} ${m.win === q.sym && !spinBusy() ? 'won' : ''}"><span class="pic">${pic(q)}</span><b>${esc(threeName(m.kind, q.sym))}${threeGives(q.sym) ? `<small>${threeGives(q.sym)}</small>` : ''}</b><em>${oneIn(q.base)}</em></li>`).join('')}</ul>
    <p>${sure ? tr('Первая прокрутка точно даст три в ряд') : even ? tr('Самые вероятные равны между собой') : m.held.some(Boolean) ? tr`Ближе всего: ${esc(threeName(m.kind, top.sym))}, шанс ${oneIn(top.now)}` : tr`Вероятнее всего: ${esc(threeName(m.kind, top.sym))}`}</p></aside>`;
}
/** What the last spin won, in words. */
function winText(p, m) {
  const last = p.spin.at >= p.spin.list.length - 1;
  if (!m.reels) return m.kind === 'joker' ? tr('Прокрутка для четвёртого бойца') : p.spin.lucky ? tr('Первая прокрутка даст три в ряд') : tr('Первая прокрутка бесплатно');
  if (m.win === 'joker') return tr('Три джокера: к вам идёт четвёртый боец!');
  if (m.win === 'sniper') return tr`СУПЕРПРИЗ: точность всех +${Math.round(tune.prize_aim * 100)}% на раунд`;
  if (m.win && m.win !== 'none') return last ? tr('Три в ряд!') : tr('Три в ряд! Дальше тоже выпадет три в ряд');
  const pair2 = m.kind !== 'joker' && !m.held.some(Boolean) && bestPair(m); if (pair2) return tr`Держите ${pair2.held.map((h, i) => h ? i + 1 : 0).filter(Boolean).join(tr(' и '))}: ${esc(threeName(m.kind, pair2.sym))}, шанс ${oneIn(pair2.now)}`;
  return tr('Крутите ещё или идите дальше');
}
/** The squad under the machine: what each has now, a question mark for what a joker hides. */
const spinSquad = p => p.squad.map(f => { const w = W(f.weapon), s = f.slot && slots.find(s => s.name === f.slot), dark = f.secret || {}; return tr`<div class="who" style="--c:${f.color}"><span class="pic" style="--img:${portrait(f) ? `url(${portrait(f)})` : 'none'}"></span><b>${esc(f.name)}</b><span class="g ${dark.gun ? 'qq' : 'c-' + f.cond}">${dark.gun ? '?' : wIcon(w)}</span><small>${dark.gun ? tr('узнаете на плане') : esc(w.name) + (w.starter ? '' : tr`, ${f.ammo} патр.`)}</small><small>${dark.armor ? tr('Броня: ?') : f.armor ? tr`${f.armor > 1 ? tr('Броня и шлем') : tr('Броня')} ${f.pts}` : tr('Без брони')}</small><small>${p.side === 'atk' ? f.zone ? esc(lineName(f.zone)) : '' : f.i >= p.size && s ? esc(s.label) : ''}</small></div>`; }).join('');
/** Coloured lights and paper for three in a row: only for the eye. */
const party = big => `<div class="party" aria-hidden="true">${Array.from({ length: big ? 70 : 42 }, (_, k) => `<i style="--x:${(k * 61.8) % 100}%;--d:${(k * 0.137 % 0.9).toFixed(2)}s;--t:${(1.6 + k * 0.31 % 1.3).toFixed(2)}s;--r:${k * 97 % 360}deg;--s:${(k * 37 % 80) - 40}px;--h:${['#ff3b30', '#ffd23c', '#35c85a', '#2f8cff', '#e25bff', '#ff8a1f'][k % 6]}"></i>`).join('')}</div>`;
function spinHTML() {
  const p = me(), m = machineOf(p), busy = spinBusy(), cost = spinCost(m), i0 = p.spin.at, last = i0 >= p.spin.list.length - 1, squad = busy ? spinHeld.squad : spinSquad(p), won = !busy && m.win && m.win !== 'none', can = !busy && cost <= p.bank;
  const reels = [0, 1, 2].map(i => { const r = m.reels && m.reels[i], run = busy && m.turned[i];
    return `<div class="reel r${i} ${won ? 'won' : ''} ${m.held[i] ? 'held' : ''}">${run ? `<div class="strip" style="--n:${9 + i * 4};--d:${0.9 + i * 0.45}s">${runners(p, m, i).map(cellHTML).join('')}${cellHTML(r)}</div>` : r ? cellHTML(r) : '<div class="cell ask"><b>?</b></div>'}</div>`; }).join('');
  const holds = [0, 1, 2].map(i => tr`<button class="hold h${i}" data-hold="${i}" aria-pressed="${m.held[i]}" ${!m.reels || busy || !m.held[i] && m.held.filter(Boolean).length > 1 ? 'disabled' : ''} title="Барабан стоит на всех прокрутках, пока кнопка зажата. Каждая прокрутка с ним на монету дороже">${m.held[i] ? tr('Держу') : tr`Держать · ${tune.hold_price} ◉`}</button>`).join('');
  return tr`<div class="stop"><span class="sr">Раунд ${match.round + 1} из ${matchRounds()}</span><span class="path">${p.spin.list.map((q, i) => `<i class="${i === i0 ? 'on' : i < i0 ? 'ok' : ''}">${MACHINE_NAME[q.kind]}</i>`).join('')}</span><span class="coins2"><img src="${slotArt('coin')}" alt="Монеты"><b>${p.bank}</b></span><button data-dossier>Досье</button><button data-tomenu class="tomenu" title="Меню" aria-label="Меню">☰</button></div>
    <div class="cabinet k-${m.kind} ${busy ? 'busy' : ''} ${won ? 'lit' : ''}"><h2 class="mouth">${MACHINE_NAME[m.kind]}</h2>${[0, 1, 2].map(i => `<div class="dn r${i}">${esc(drumFor(p, m, i))}</div>`).join('')}${reels}${holds}<div class="tray" role="status"><span>${busy ? '…' : winText(p, m)}</span></div>${busy ? spinHeld.odds : oddsHTML(p, m)}
      <button class="lever ${busy ? 'down' : ''}" data-spin ${can ? '' : 'disabled'} aria-label="Крутить" title="Крутить"><i></i><b></b></button>${won ? party(m.win === 'sniper' || m.win === 'joker') : ''}</div>
    <div class="sacts"><button class="go2" data-spin ${can ? '' : 'disabled'}>${m.spins ? tr('Ещё раз') : tr('Крутить')} · ${cost ? cost + ' ◉' : tr('бесплатно')}</button><button data-machine ${busy || !m.spins ? 'disabled' : ''}>${last ? tr('К гранатам →') : tr('Дальше →')}</button></div>
    <div class="crew">${squad}</div>`;
}
/** The player's press on the lever. */
function pressSpin() {
  const p = me(), m = machineOf(p); if (spinBusy()) return; spinHeld = { squad: spinSquad(p), odds: oddsHTML(p, m) };
  if (!spin(p)) { toast(m.held.some(Boolean) ? tr('Не хватает монет: отпустите барабан') : tr('Не хватает монет')); return; }
  tone(300, 0.08, 'square', 0.1); if (spinMoves()) spinEnd = performance.now() + 1850; else stopSpin(); buildUI();
}
function stopSpin() {
  spinEnd = 0; const m = machineOf(me()), won = m.win && m.win !== 'none', big = m.win === 'sniper' || m.win === 'joker';
  if (won) (big ? [523, 659, 784, 1047, 784, 1047, 1319] : [660, 880, 1100, 1320]).forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.2), spinMoves() ? i * 110 : 0)); else tone(520, 0.08, 'triangle', 0.15);
  events.push({ type: 'spin', kind: m.kind, reels: m.reels.map(r => r.sym), win: m.win });
}
function pressMachine() { const p = me(); if (spinBusy() || !machineOf(p).spins) return; tone(700, 0.07, 'triangle', 0.15); if (nextMachine(p)) return buildUI(); toShop(); }
/** From the last machine to the shop. The units anew: a fourth may have come. */
function toShop() { planUnits(); planStep = 'shop'; showStep(); }
/** While the machines are on the screen: the drums stop, and the keys: Space spins, 1–3 hold, Enter goes on. */
function spinStep() {
  if (spinBusy()) { if (performance.now() >= spinEnd) { stopSpin(); buildUI(); } return; }
  if (pressed('Space')) pressSpin(); else if (pressed('Enter')) pressMachine(); else for (const i of [0, 1, 2]) if (pressed(DIGITS[i]) && holdDrum(me(), i)) buildUI();
}
/** The shop: a column for each fighter with his gear and the four grenades. */
function shopHTML(p) {
  const cols = p.squad.map((f, i) => { const w = W(f.weapon), dark = f.secret || {}; return tr`<div class="col ${i === sel ? 'sel' : ''}" style="--c:${f.color}" data-f="${i}">
    <div class="bh"><span class="pic" style="--img:${portrait(f) ? `url(${portrait(f)})` : 'none'}"></span><b>${esc(f.name)}</b>${ovrTag(f)}</div>
    <p class="has">${dark.gun ? tr('Оружие: узнаете на плане') : esc(w.name) + (w.starter ? '' : tr`, ${f.ammo} патр.`)}<br>${dark.armor ? tr('Броня: узнаете на плане') : f.armor ? tr`${f.armor > 1 ? tr('Броня и шлем') : tr('Броня')} ${f.pts}` : tr('Без брони')}</p>
    ${NADES.map(t => { const g = nadeOn(p.side, t), own = f.util[t] && !f.bought[t], on = !!f.util[t]; return `<button class="ware n-${t}" data-buy="${i}:${t}" aria-pressed="${on}" ${own || !on && p.bank < g.price ? 'disabled' : ''} title="${esc(g.name)}"><i>${nadeImg(t)}</i><span>${esc(g.name)}</span><em>${own ? tr('есть') : on ? '✓' : g.price + ' ◉'}</em></button>`; }).join('')}</div>`; }).join('');
  return tr`<div class="cols">${cols}</div><div class="acts"><button class="to" data-step="plan">К плану →</button></div>`;
}
