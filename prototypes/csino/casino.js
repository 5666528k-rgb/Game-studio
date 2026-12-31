'use strict';
// Автоматы: барабаны, выпадения, призы, четвёртый боец, прокрутки соперника и экран автоматов.
// Odds and prizes are in config.js (SLOTS, spin_price, hold_price, coin_prize, prize_aim). A drum is a fighter: the first is for the first one, and so on.
const MACHINES = { atk: ['gun', 'armor', 'zone', 'nade'], def: ['gun', 'armor', 'nade'] };
const MACHINE_NAME = { gun: tr('Оружие'), armor: tr('Броня'), zone: tr('Зона'), nade: tr('Гранаты'), joker: tr('Джокер') };
const SPECIAL = { joker: tr('Джокер'), coin: tr('Монета'), spin: tr('Прокрутка') };
const ARMOR_LEVEL = { none: 0, vest: 1, helmet: 2 };
/** What drum i of a machine gives: the joker's machine dresses one fighter with a gun, armour and a place. */
const drumKind = (p, kind, i) => kind !== 'joker' ? kind : ['gun', 'armor', p.side === 'atk' ? 'zone' : 'slot'][i];
const isSpecial = s => s in SPECIAL;

// ---- Dice and drums -------------------------------------------------------------------------------
/** The machines' own dice, apart from the fight's: one row of numbers for a player and a round. */
const dice = p => { let t = p.spin.dice = (p.spin.dice + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // mulberry32
/** One entry of a table {name: odds}. */
function drawFrom(p, table) {
  const all = Object.entries(table), sum = all.reduce((a, [, n]) => a + n, 0); let r = dice(p) * sum;
  for (const [k, n] of all) if ((r -= n) < 0) return k; return all[all.length - 1][0];
}
const itemsOf = kind => Object.fromEntries(Object.entries(SLOTS[kind]).filter(([k]) => !isSpecial(k)));
const drawCond = p => drawFrom(p, Object.fromEntries(Object.entries(SLOTS.cond).map(([k, c]) => [k, c.odds])));
const hasCond = (kind, item) => kind === 'gun' || kind === 'armor' && item !== 'none';
/** A drum that stopped on sym. A joker, a coin or a spin alone still gives the fighter a random thing (the person's rule, 2026-12-31). */
function drum(p, kind, sym) {
  const item = kind === 'slot' ? sym : isSpecial(sym) ? drawFrom(p, itemsOf(kind)) : sym;
  return { kind, sym, item, cond: hasCond(kind, item) ? drawCond(p) : null };
}
const freeSlot = p => { const free = slots.filter(s => !p.squad.some(f => f.slot === s.name)); return free[Math.floor(dice(p) * free.length)].name; };
const newMachine = kind => ({ kind, reels: null, held: [false, false, false], free: 1, spins: 0, win: null });

// ---- The rules --------------------------------------------------------------------------------------
/** A new round at the machines: the hired fourth fighter is gone, the survivors have what they saved. */
function startSpins(p) {
  p.squad.length = p.size;
  p.spin = { dice: Math.imul(match.seed, 0x9E3779B1) ^ Math.imul(match.round + 1, 0x85EBCA6B) ^ Math.imul(p.k + 1, 0xC2B2AE35), list: MACHINES[p.side].map(newMachine), at: 0, lucky: false, prize: false, extra: false, done: false, shown: 0 };
  dress(p);
}
const machineOf = p => p.spin.list[p.spin.at];
/** Price of the next spin: the first is free, after it a coin; a coin more for every drum that stays. */
const spinCost = m => (m.free > 0 ? 0 : tune.spin_price) + m.held.filter(Boolean).length * tune.hold_price;
const canSpin = p => spinCost(machineOf(p)) <= p.bank;
/** Leave drum i as it is for the next spin; two at most. */
function holdDrum(p, i) {
  const m = machineOf(p); if (!m.reels || !(i in m.held)) return false;
  if (!m.held[i] && m.held.filter(Boolean).length >= 2) return false; m.held[i] = !m.held[i]; return true;
}
/** Three in a row: 'joker', 'coin', 'spin', a thing, or null. One joker stands for the third of two equal symbols. */
function threeOf(m) {
  if (m.kind === 'joker') return null; const syms = m.reels.map(r => r.sym), rest = syms.filter(s => s !== 'joker');
  return !rest.length ? 'joker' : rest.length >= 2 && rest.every(s => s === rest[0]) ? rest[0] : null;
}
/** Turn the drums of the machine the player stands at. False when there are not enough coins. */
function spin(p) {
  const s = p.spin, m = machineOf(p), cost = spinCost(m); if (cost > p.bank) return false;
  p.bank -= cost; if (m.free > 0) m.free--;
  const lucky = s.lucky && !m.spins && m.kind !== 'joker' && (({ none, ...good }) => drawFrom(p, good))(itemsOf(m.kind)); // after three in a row the next machines start with three in a row
  m.reels = [0, 1, 2].map(i => {
    if (m.held[i]) return m.reels[i]; const kind = drumKind(p, m.kind, i);
    return drum(p, kind, lucky || (kind === 'slot' ? freeSlot(p) : drawFrom(p, m.kind === 'joker' ? itemsOf(kind) : SLOTS[kind])));
  });
  m.turned = m.held.map(h => !h); m.held = [false, false, false]; m.spins++; m.win = threeOf(m); s.shown++;
  if (m.win === 'coin') p.bank = Math.min(tune.max_bank, p.bank + tune.coin_prize);
  else if (m.win === 'spin') m.free++;
  else if (m.win === 'joker') { if (s.extra) m.free++; else hire(p); }
  else if (m.win) {
    for (const r of m.reels) if (r.sym === 'joker') { r.item = m.win; if (!r.cond && hasCond(m.kind, m.win)) r.cond = drawCond(p); }
    if (m.win !== 'none') s.lucky = true; if (m.win === 'sniper') s.prize = true;
  }
  dress(p); return true;
}
/** Three jokers: a fourth fighter for this round, and a machine of his own next in the row. */
function hire(p) {
  const f = newFighter(p.size, p.side); f.card = p.spare; f.name = f.card.name; if (!p.human) f.color = (p.side === 'atk' ? TEAM_COL : DEF_COL)[f.i];
  f.zone = null; p.spin.extra = true; p.squad.push(f); p.spin.list.splice(p.spin.at + 1, 0, newMachine('joker'));
}
const ammoOf = r => Math.ceil(W(r.item).mag * SLOTS.cond[r.cond].mags);
const gunWorth = g => W(g.weapon).price * 10 + Math.min(9, g.ammo / W(g.weapon).mag); // the dearer gun, of two alike the fuller one
const armorWorth = a => a.armor ? a.pts + (a.armor > 1 ? 20 : 0) : 0;
/** Put on the fighters what the drums show. A survivor keeps his own thing where it is the better one. */
function dress(p) {
  const by = Object.fromEntries(p.spin.list.map(m => [m.kind, m.reels || []]));
  p.squad.forEach((f, i) => {
    const four = i >= p.size, [gun, armor, place] = four ? by.joker : [by.gun[i], by.armor[i], (by.zone || [])[i]], nade = !four && by.nade[i], own = f.own;
    const g = gun && { weapon: gun.item, ammo: ammoOf(gun), cond: gun.cond }, a = armor && { armor: ARMOR_LEVEL[armor.item], pts: armor.cond ? SLOTS.cond[armor.cond].armor : 0 };
    Object.assign(f, g && gunWorth(g) > gunWorth(own) ? g : { weapon: own.weapon, ammo: own.ammo, cond: own.cond }, a && armorWorth(a) > armorWorth(own) ? a : { armor: own.armor, pts: own.pts });
    f.util = { ...own.util }; if (nade) f.util[nade.item] = true;
    if (place) f[place.kind] = place.item;
    if (f.zone || p.side === 'def') aimNades(f);
  });
}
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
      if (!m.free && !hunt && (m.kind === 'nade' || m.kind === 'joker' || worth.reduce((a, b) => a + b, 0) >= good * p.size || p.bank <= tune.bot_reserve)) break;
      m.held = [false, false, false]; const keep = hunt ? jokers : worth.map((w, i) => w >= good * 1.2 && m.kind !== 'nade' && m.kind !== 'joker');
      keep.forEach((on, i) => { if (on) holdDrum(p, i); }); while (spinCost(m) > p.bank) { const i = m.held.lastIndexOf(true); if (i < 0) break; m.held[i] = false; }
      if (!spin(p)) break;
    }
  } while (nextMachine(p));
}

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
/** A small map: the way of the zone, or the hiding place. */
function placePic(r) {
  const key = r.kind + r.item; if (placePics[key]) return placePics[key];
  const c = document.createElement('canvas'), k = 200 / radar.W, x = c.getContext('2d'), zone = r.kind === 'zone', s = !zone && slots.find(q => q.name === r.item); c.width = 200; c.height = radar.D * k;
  x.drawImage(radar.base, 0, 0, c.width, c.height); x.lineJoin = x.lineCap = 'round'; const col = lineColor(zone ? r.item : spotLine(s));
  if (zone) { const way = lineFrom(zoneStart[r.item][0], r.item, null); for (const [w, st] of [[22, '#1d1206'], [14, col]]) { x.beginPath(); way.forEach((p, i) => i ? x.lineTo(p.x * k, p.z * k) : x.moveTo(p.x * k, p.z * k)); x.lineWidth = w; x.strokeStyle = st; x.stroke(); } }
  const at = zone ? zoneStart[r.item][0] : s; x.beginPath(); x.arc(at.x * k, at.z * k, 15, 0, 7); x.fillStyle = zone ? '#fff' : col; x.fill(); x.lineWidth = 5; x.strokeStyle = '#1d1206'; x.stroke();
  x.fillStyle = '#e5302a'; x.fillRect(bomb.x * k - 11, bomb.z * k - 11, 22, 22);
  return placePics[key] = `<span class="zi"><img src="${c.toDataURL('image/png')}" alt=""></span>`;
}
/** Two magazines, one or half of one, drawn. */
const magPips = cond => { const n = SLOTS.cond[cond].mags; return `<span class="mags">${n >= 1 ? '<i></i>'.repeat(n) : '<i class="half"></i>'}</span>`; };
const itemName = r => r.kind === 'gun' ? W(r.item).name : r.kind === 'armor' ? ARMORY.armor[ARMOR_LEVEL[r.item]].name : r.kind === 'zone' ? lineName(r.item) : r.kind === 'slot' ? slots.find(s => s.name === r.item).label : NADE(r.item).name;
const itemPic = r => r.kind === 'gun' ? gunPic(r.item) : r.kind === 'armor' ? `<img src="${slotArt(r.item)}" alt="">` : r.kind === 'nade' ? `<span class="ni n-${r.item}">${nadeImg(r.item)}</span>` : placePic(r);
const condLine = r => !r.cond ? '' : r.kind === 'gun' ? tr`${magPips(r.cond)}<em>${SLOTS.cond[r.cond].name}, ${ammoOf(r)} патр.</em>` : tr`<em>${SLOTS.cond[r.cond].name}, ${SLOTS.cond[r.cond].armor} ед.</em>`;
/** One symbol on a drum. A special one shows below what the fighter gets all the same. */
function cellHTML(r) {
  const sp = isSpecial(r.sym);
  return `<div class="cell ${sp ? 'sp' : ''} k-${r.kind} ${r.cond ? 'c-' + r.cond : ''}"><span class="pic">${sp ? `<img src="${slotArt(r.sym)}" alt="">` : itemPic(r)}</span><b>${esc(sp ? SPECIAL[r.sym] : itemName(r))}</b>${sp ? `<small>${esc(itemName(r))}${r.cond ? ', ' + SLOTS.cond[r.cond].name : ''}</small>` : condLine(r)}</div>`;
}
/** Symbols that run past before a drum stops: only for the eye, so the dice of the match are left alone. */
function runners(p, m, i) {
  const kind = drumKind(p, m.kind, i), all = kind === 'slot' ? slots.map(s => s.name) : Object.keys(SLOTS[kind]).filter(k => m.kind !== 'joker' || !isSpecial(k));
  return Array.from({ length: 9 + i * 4 }, (_, k) => { const sym = all[(k * 7 + i * 3 + m.spins) % all.length], item = isSpecial(sym) ? Object.keys(itemsOf(kind))[0] : sym; return { kind, sym, item, cond: hasCond(kind, item) ? 'new' : null }; });
}
const drumFor = (p, m, i) => m.kind === 'joker' ? [tr('Оружие'), tr('Броня'), p.side === 'atk' ? tr('Зона') : tr('Нычка')][i] : p.squad[i].name;
/** What the last spin won, in words. */
function winText(p, m) {
  const last = p.spin.at >= p.spin.list.length - 1;
  if (!m.reels) return m.kind === 'joker' ? tr`Четвёртый боец: ${p.squad[p.size].name}` : p.spin.lucky ? tr('Первая прокрутка даст три в ряд') : tr('Первая прокрутка бесплатно');
  if (m.win === 'joker') return tr('Три джокера: к вам идёт четвёртый боец!');
  if (m.win === 'coin') return tr`Три монеты: +${tune.coin_prize}`;
  if (m.win === 'spin') return tr('Бесплатная прокрутка!');
  if (m.win === 'sniper') return tr`СУПЕРПРИЗ: точность всех +${Math.round(tune.prize_aim * 100)}% на раунд`;
  if (m.win && m.win !== 'none') return last ? tr('Три в ряд!') : tr('Три в ряд! Дальше тоже выпадет три в ряд');
  return tr('Крутите ещё или идите дальше');
}
/** The squad under the machine: what each has now. */
const spinSquad = p => p.squad.map(f => { const w = W(f.weapon), s = f.slot && slots.find(s => s.name === f.slot); return tr`<div class="who" style="--c:${f.color}"><span class="pic" style="--img:${portrait(f) ? `url(${portrait(f)})` : 'none'}"></span><b>${esc(f.name)}</b><span class="g ${'c-' + f.cond}">${wIcon(w)}</span><small>${esc(w.name)}${w.starter ? '' : tr`, ${f.ammo} патр.`}</small><small>${f.armor ? tr`${f.armor > 1 ? tr('Броня и шлем') : tr('Броня')} ${f.pts}` : tr('Без брони')}</small><small>${p.side === 'atk' ? f.zone && (p.spin.list.find(m => m.kind === 'zone').reels || f.i >= p.size) ? esc(lineName(f.zone)) : '' : f.i >= p.size && s ? esc(s.label) : ''}</small><span class="nd">${NADES.filter(t => f.util[t]).map(nadeImg).join('')}</span></div>`; }).join('');
function spinHTML() {
  const p = me(), m = machineOf(p), busy = spinBusy(), cost = spinCost(m), i0 = p.spin.at, last = i0 >= p.spin.list.length - 1, squad = busy ? spinHeld : spinSquad(p);
  const reels = [0, 1, 2].map(i => { const r = m.reels && m.reels[i], run = busy && m.turned[i];
    return `<div class="reel r${i} ${!busy && m.win && m.win !== 'none' ? 'won' : ''} ${m.held[i] ? 'held' : ''}">${run ? `<div class="strip" style="--n:${9 + i * 4};--d:${0.9 + i * 0.45}s">${runners(p, m, i).map(cellHTML).join('')}${cellHTML(r)}</div>` : r ? cellHTML(r) : '<div class="cell ask"><b>?</b></div>'}</div>`; }).join('');
  const holds = [0, 1, 2].map(i => tr`<button class="hold h${i}" data-hold="${i}" aria-pressed="${m.held[i]}" ${!m.reels || busy || !m.held[i] && m.held.filter(Boolean).length > 1 ? 'disabled' : ''} title="Оставить этот барабан при следующей прокрутке">${m.held[i] ? tr('Держу') : tr`Держать · ${tune.hold_price} ◉`}</button>`).join('');
  return tr`<div class="stop"><span class="sr">Раунд ${match.round + 1} из ${matchRounds()}</span><span class="path">${p.spin.list.map((q, i) => `<i class="${i === i0 ? 'on' : i < i0 ? 'ok' : ''}">${MACHINE_NAME[q.kind]}</i>`).join('')}</span><span class="coins2"><img src="${slotArt('coin')}" alt="Монеты"><b>${p.bank}</b></span><button data-dossier>Досье</button><button data-tomenu class="tomenu" title="Меню" aria-label="Меню">☰</button></div>
    <div class="cabinet ${busy ? 'busy' : ''} ${!busy && m.win && m.win !== 'none' ? 'lit' : ''}"><div class="sign">${MACHINE_NAME[m.kind]}</div>${[0, 1, 2].map(i => `<div class="dn r${i}">${esc(drumFor(p, m, i))}</div>`).join('')}${reels}${holds}<div class="tray" role="status">${busy ? '…' : winText(p, m)}</div></div>
    <div class="sacts"><button class="go2" data-spin ${busy || cost > p.bank ? 'disabled' : ''}>${m.spins ? tr('Ещё раз') : tr('Крутить')} · ${cost ? cost + ' ◉' : tr('бесплатно')}</button><button data-machine ${busy || !m.spins ? 'disabled' : ''}>${last ? tr('К ролям →') : tr('Дальше →')}</button></div>
    <div class="crew">${squad}</div>`;
}
/** The player's press on the lever. */
function pressSpin() {
  const p = me(); if (spinBusy()) return; spinHeld = spinSquad(p);
  if (!spin(p)) { toast(tr('Не хватает монет')); return; }
  tone(300, 0.08, 'square', 0.1); if (spinMoves()) spinEnd = performance.now() + 1850; else stopSpin(); buildUI();
}
function stopSpin() {
  spinEnd = 0; const m = machineOf(me()), won = m.win && m.win !== 'none';
  if (won) [660, 880, 1100].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.2), spinMoves() ? i * 110 : 0)); else tone(520, 0.08, 'triangle', 0.15);
  events.push({ type: 'spin', kind: m.kind, reels: m.reels.map(r => r.sym), win: m.win });
}
function pressMachine() { const p = me(); if (spinBusy() || !machineOf(p).spins) return; tone(700, 0.07, 'triangle', 0.15); if (nextMachine(p)) return buildUI(); planUnits(); planStep = 'roles'; showStep(); } // the units anew: a fourth may have come
/** While the machines are on the screen: the drums stop, and the keys: Space spins, 1–3 hold, Enter goes on. */
function spinStep() {
  if (spinBusy()) { if (performance.now() >= spinEnd) { stopSpin(); buildUI(); } return; }
  if (pressed('Space')) pressSpin(); else if (pressed('Enter')) pressMachine(); else for (const i of [0, 1, 2]) if (pressed(DIGITS[i]) && holdDrum(me(), i)) buildUI();
}
