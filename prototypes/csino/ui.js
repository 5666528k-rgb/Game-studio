'use strict';
// Интерфейс: экраны подготовки, карточки, телефон, статистика, лента боя, перетаскивание, клуб.
// ---- UI ----------------------------------------------------------------------------------
const placeName = p => slots.reduce((b, s) => { const d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(s.y - p.y) * 3; return d < b.d ? { d, n: s.label } : b; }, { d: 1e9, n: '—' }).n; // the nearest named place
// ---- Plan screen: squad view, portraits on top, a fighter panel below, shop pop-up, map mode ----
let panelOpen = false, shopTab = null; // shopTab: 'primary' | 'pistol' | 'nades' | 'gear' | null
const PRIMARY_TABS = ['smg', 'rifle', 'sniper', 'heavy'];
/** Original flat icons (our own drawings), filled with the text colour. */
const ICON = {
  pistol: '<svg viewBox="0 0 64 28"><path d="M8 6h34l3 3v5H30l-2 2-3 10h-9l4-12H8z"/></svg>',
  smg: '<svg viewBox="0 0 64 28"><path d="M2 8h8l4 3h30l4-3h8v6H46l-4 2v10h-6v-10H28l-3 8h-7l3-8H14l-4 3H2z"/></svg>',
  rifle: '<svg viewBox="0 0 64 28"><path d="M1 9l9-3h30l2-3h3v3h18v4H48l-5 3-4 0 2 11h-6l-3-11h-6l-3 7h-6l2-7H12l-11 4z"/></svg>',
  sniper: '<svg viewBox="0 0 64 28"><path d="M20 2h18v5H20z"/><path d="M1 10l9-2h55v3H44l-3 3h-5l-3 8h-6l2-8H12l-11 4z"/></svg>',
  shotgun: '<svg viewBox="0 0 64 28"><path d="M1 10l10-2h52v3H44v3H30v3h-7l-2 6h-6l2-9h-6L1 16z"/></svg>',
  mg: '<svg viewBox="0 0 64 28"><path d="M1 9l10-3h42v2h10v3H50v4H40v9h-9v-9h-6l-3 6h-6l2-7H12L1 16z"/></svg>',
  flash: '<svg viewBox="0 0 24 24"><rect x="7" y="6" width="10" height="16" rx="2"/><path d="M9 2h6v3H9z"/><path d="M15 3l5 3-1 2-5-2z"/></svg>',
  smoke: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="12" height="17" rx="3"/><path d="M9 1h6v3H9z"/><circle cx="12" cy="11" r="1.6" fill="#1a130c"/><circle cx="12" cy="16" r="1.6" fill="#1a130c"/></svg>',
  he: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="14" rx="7" ry="8"/><path d="M10 3h4v4h-4z"/><path d="M14 4l5 2-1 2-5-1z"/></svg>',
  vest: '<svg viewBox="0 0 24 24"><path d="M7 2l3 3h4l3-3 4 3v15l-3 2H6l-3-2V5z"/></svg>',
  helmet: '<svg viewBox="0 0 24 24"><path d="M3 15a9 9 0 0 1 18 0v2H3z"/><path d="M2 17h20v3H2z"/></svg>',
  kit: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 4h6v3H9z"/><path d="M11 10h2v3h3v2h-3v3h-2v-3H8v-2h3z" fill="#1a130c"/></svg>',
  knife: '<svg viewBox="0 0 64 28"><path d="M4 14l30-8h8v6l-8 2z"/><path d="M42 9h18v5H42z"/></svg>',
};
ICON.molotov = '<svg viewBox="0 0 24 24"><path d="M10 2h4v5l3 4v10a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V11l3-4z"/><path d="M12 0c2 1 2 2 1 3-1-1-2-1-1-3z" fill="#ff7a1a"/><rect x="9" y="13" width="6" height="5" fill="#1a130c"/></svg>';
ICON.incgrenade = '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="15" rx="2"/><path d="M9 3h6v4H9z"/><path d="M15 4l5 2-1 2-5-1z"/><path d="M12 10c3 3 2 6 0 8-2-2-3-5 0-8z" fill="#ff7a1a"/></svg>';
ICON.novest = '<svg viewBox="0 0 24 24"><path d="M7 2l3 3h4l3-3 4 3v15l-3 2H6l-3-2V5z" opacity=".35"/><path d="M3 21L21 3" stroke="#e5483a" stroke-width="2.8" stroke-linecap="round" fill="none"/></svg>';
/** The four grenades as flat silhouettes: a ball, a block with a burst, a canister with its cloud, a bottle with a flame. */
const NADE_ICON = {
  he: '<svg viewBox="0 0 48 48"><circle cx="21" cy="30" r="14.5"/><path d="M15 14V8.500h4V5h9v3.500h2V14z"/><path d="M30 7.500h4c5 2.500 7.500 9 7.500 20v6" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="9.500" cy="10.500" r="4" fill="none" stroke="currentColor" stroke-width="2.200"/></svg>',
  flash: '<svg viewBox="0 0 48 48"><path fill-rule="evenodd" d="M15 12h18v32H15zM18 18.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM26 18.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM18 28a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM26 28a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM18 37.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM26 37.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0z"/><path d="M18 10V6h3V3h8v7z"/><path d="M12.500 17L4 12l5 8zM12.500 25.500L1 28l11.500 2.500zM12.500 39L4 44l5-8zM35.500 17L44 12l-5 8zM35.500 25.500L47 28l-11.500 2.500zM35.500 39L44 44l-5-8z"/></svg>',
  smoke: '<svg viewBox="0 0 48 48"><path d="M6 15h17v7H6zM6 24h17v13H6zM6 39h17v6H6z"/><path d="M9 13V9h3V6h7v7z"/><path d="M26 45V29.500a6 6 0 0 1 1.500-8.500A7 7 0 0 1 30 9.500a7.500 7.500 0 0 1 13.500 3 6.500 6.500 0 0 1 .5 10.500 6.500 6.500 0 0 1 1 10.500A6.200 6.200 0 0 1 41 45z"/></svg>',
  molotov: '<svg viewBox="0 0 48 48"><g transform="rotate(18 24 28)"><path fill-rule="evenodd" d="M20.500 14h7v8c0 3 5 4 5 10v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V32c0-6 5-7 5-10zM15.500 34v7h17v-7z"/><path d="M17.500 36h13v3h-13z"/><path d="M24 12c-5 0-7-3-5.500-6.500C19.500 3 22 2.500 21.500-2c5 2 9 6 8 10-.6 2.500-2.500 4-5.500 4z"/></g></svg>',
};
ICON.armor = '<svg viewBox="0 0 48 24"><path fill-rule="evenodd" d="M11 1l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V4zM11 4.200L5 6.200V11c0 4 2.500 7 6 8.700 3.500-1.700 6-4.700 6-8.700V6.200z"/><path d="M27 14c0-7 4-11 9.500-11S46 7 46 13v2H33.500v3.500h4V21H31c-2.500 0-4-3-4-7z"/></svg>'; ICON.man = '<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="4.500"/><path d="M7 12h10l2.500 11h-15z"/></svg>';
const nadeImg = t => NADE_ICON[t];
const wIcon = w => (window.GUN_ICONS || {})[w.id] || ICON[w.cls === 'heavy' ? (w.pellets ? 'shotgun' : 'mg') : w.cls] || ICON.rifle;
const armorIcon = () => ICON.armor; // vest and helmet; dimmed by .off when he has none
let portraits = {};
/** A head-and-shoulders picture of each look, drawn once on a small canvas of its own. */
function makePortraits() {
  portraits = {}; const c = document.createElement('canvas'); c.width = c.height = 160; let r; // one drawing context for all: a phone allows few
  try { r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch (e) { return; }
  for (const side of Object.keys(models)) {
    try {
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff1d8, 0x6b4a2a, 2)); const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(1, 3, 3); sc.add(l);
      const m = makeModel(side); sc.add(m.wrap); play(m, 'idle', 0); m.mixer.update(0.6); m.wrap.updateMatrixWorld(true);
      const cm = new THREE.PerspectiveCamera(30, 1, 0.05, 20); cm.position.set(0.35, 1.58, 1.25); cm.lookAt(0.02, 1.48, 0);
      r.render(sc, cm); portraits[side] = c.toDataURL('image/png');
    } catch (e) { portraits[side] = ''; }
  }
  r.dispose(); r.forceContextLoss();
}
// ---- How long to the plant: the conditional time shown while the player picks the tactics ----
/** How many hiding places a checking fighter stops at on a path (the same rule as in the fight). */
function checksOn(path) {
  if (path.checks !== undefined) return path.checks; const done = new Set(); let y = path[0].y;
  for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1));
    for (let k = 0; k < n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n; y = groundY(x, z, b.layer ? BR[5] : bridgeCell[cellIdx(x, z)] ? BR[4] : y);
      for (const s of slots) if (!done.has(s.name) && Math.hypot(s.x - x, s.z - z) < tune.check_range && levelSee({ x, y, z }, s) && los({ x, y: y + 1.6, z }, { x: s.x, y: s.y + 1, z: s.z })) done.add(s.name); } }
  path.seen = [...done]; return path.checks = done.size;
}
/** Hiding places in sight along a path that a fighter would look into, by the tactic and what the last rounds showed. */
const looksOn = (p, L, path) => { checksOn(path); const past = pastOf(p); return L.looks === 'all' ? path.checks : L.looks === 'past' ? path.seen.filter(n => past.has(n)).length : 0; };
/** Seconds along a path for a fighter in his role and the squad's tactic, with nobody in the way. */
function etaPath(p, f, path, runLen, L, checks) {
  const len = pathLen(path), run = Math.min(len, Math.max(0, runLen)), v = tune.knife_speed * W(f.weapon).speed / 250;
  return run / tune.knife_speed + (len - run) / (v * (L.move === 'walk' ? tune.walk_ratio : 1) * (L.check ? tune.check_ratio : 1)) + checks * (tune.check_time + (L.peek && L.move === 'run' ? 3 / (v * tune.walk_ratio) - 3 / v : 0));
}
/** Whom a Support will follow on a line, by the plan (the same rule as in the fight). */
const planLead = (p, f, zone) => { const tails = m => ['support', 'sniper'].includes(roleOf(m)); if (!tails(f)) return f; const on = p.squad.filter(m => m !== f && m.zone === zone), mates = on.filter(m => m.stance === 'entry'); // the one with the least way to go
  return mates.length ? mates.reduce((b, m) => pathLen(planLine(p, m, zone)) < pathLen(planLine(p, b, zone)) ? m : b) : p.squad.filter(m => m === f || on.includes(m) && tails(m)).sort((a, b) => (roleOf(a) === 'sniper') - (roleOf(b) === 'sniper'))[0]; };
const etaZone = (p, f, zone) => { const m = planLead(p, f, zone), q = planLine(p, m, zone), L = legacy(m, p); return etaPath(p, m, q, q.runLen, L, looksOn(p, L, q)); };
/** The line under a fighter's orders: seconds to the plant from the start, or from where he stands now. */
function etaLine(p, f, u) {
  if (u && !u.alive) return '';
  if (f.side === 'def') { const s = slots.find(s => s.name === f.slot), at = u || s; return at ? tr`до плента ≈ ${(distToBomb(at) / (tune.knife_speed * W(f.weapon).speed / 250)).toFixed(0)} с` : tr('выберите позицию'); }
  if (!u && roleOf(f) === 'lurk') return tr('заходит врагам в спину');
  if (!u) return f.zone ? tr`до плента ≈ ${etaZone(p, f, f.zone).toFixed(0)} с` : tr('выберите направление');
  if (Math.hypot(u.x - bomb.x, u.z - bomb.z) < tune.guard_radius + 1) return tr('на пленте');
  const m = u.lead || u, path = m.mode === 'route' && m.path && m.pi < m.path.length ? [{ x: m.x, y: m.y, z: m.z }, ...m.path.slice(m.pi)] : null, L = { looks: m.looks, move: m.move, check: m.check, peek: m.peek };
  if (path) { checksOn(path); path.seen = path.seen.filter(n => !state.cleared.has(n)); path.checks = path.seen.length; }
  return tr`до плента ≈ ${(path ? etaPath(p, m.ref, path, m.runLeft, L, looksOn(p, L, path)) : distToBomb(u) / tune.knife_speed).toFixed(0)} с`;
}
/** The player's rating and his three numbers, wherever a fighter's card shows them. */
const ovrTag = f => tr`<i class="ovr t-${CARDS.tier(f.card)}" title="Рейтинг игрока. Точность ${f.card.aim}, реакция ${f.card.react}, хедшоты ${f.card.head}">${CARDS.rating(f.card)}</i>`;
const numRow = c => `<div class="nums">${[['aim', tr('ТОЧ'), tr('Точность')], ['react', tr('РЕА'), tr('Реакция')], ['head', tr('ХЕД'), tr('Хедшоты')]].map(([k, n, t]) => `<span title="${t}"><b>${c[k]}</b>${n}</span>`).join('')}</div>`;
/** The bottom dock (ТЗ 7.1): buy presets, five cards (weapon, armour, one grenade, stance, place), READY. */
function dockHTML() {
  const p = me(), atk = p.side === 'atk';
  const pz = paused();
  const cards = p.squad.map((f, i) => {
    const w = W(f.weapon), s = f.slot && slots.find(s => s.name === f.slot), un = pz ? unitOf(p.k, i) : null, dead = un && !un.alive, role = roleOf(f), free = noTactic(role), auto = atk && role === 'lurk';
    return tr`${nadeCells(p, f, i, un, pz)}<div class="fcard ${i === sel ? 'sel' : ''} ${dead ? 'dead' : ''}" style="--c:${f.color}" data-f="${i}">
      <div class="fh" data-drag="${i}" title="Перетащите на карту: ${atk ? tr('направление') : tr('позиция')}"><i class="dot"></i><b>${i + 1} ${esc(f.name)}</b>${ovrTag(f)}<span class="cost">${un ? (dead ? tr('погиб') : '♥ ' + un.hp) : costOf(f) ? '−' + fmt$(costOf(f)) : ''}</span></div>
      <div class="gear"><button class="wbtn" ${pz ? '' : `data-wpick="${i}"`} data-gdrag="w:${p.k}:${i}" aria-pressed="${!pz && wpick === i}" title="${esc(w.name)}: перетащите на другого бойца, чтобы поменяться"><span class="gthumb">${wImg(w)}</span><small>${esc(w.name)}</small></button>
        <button class="abtn" ${pz ? 'disabled' : `data-armor="${i}"`} title="${ARMORY.armor[f.armor].name}"><span class="ic a ${f.armor ? '' : 'off'}">${armorIcon(f)}</span></button></div>
      <div class="seg st">${rolesOf(p.side, f).map(([id, n, sh, d]) => `<button data-stance="${i}:${id}" aria-pressed="${role === id}" title="${esc(n + ': ' + d)}">${sh}</button>`).join('')}</div>
      <div class="seg pos">${atk ? MAPDATA.zones.map(zn => `<button data-zone="${i}:${zn.id}" aria-pressed="${f.zone === zn.id}" ${auto ? tr('disabled title="Люркер сам берёт линию, где меньше своих"') : ''} style="--zc:${zn.color}">${zn.name}${pz || auto ? '' : tr`<small>${Math.round(etaZone(p, f, zn.id))} с</small>`}</button>`).join('') : `<button data-spot="${i}" aria-pressed="${!!s}">${s ? `${esc(s.label)} <small>${s.fits.map(q => FIT[q]).join(' · ')}</small>` : tr('Позиция: на карте')}</button>`}</div>
      <div class="seg ord">${TACTS.map(([id, n, d]) => `<button data-order="${i}:${id}" aria-pressed="${!free && f.fall === id}" ${free ? 'disabled' : ''} title="${esc(free ? tr('На эту роль тактика не влияет') : TACT_SAY[p.side][role][id])}">${n}</button>`).join('')}</div>
      <div class="eta ${un || (atk ? f.zone : f.slot) ? '' : 'no'}" title="Условное время без боя: бег, шаг и проверка нычек по роли и тактике">${etaLine(p, f, un).replace(tr('до плента '), tr('<i>до плента </i>'))}</div>
    </div>`; }).join('');
  if (pz) return tr`<div class="cards">${cards}</div><div class="gocol">${atk ? tr`<div class="mode"><span class="lab">Дым</span><div class="seg" role="group">${HAZARDS.map(([id, n, d]) => `<button data-haz="${id}" aria-pressed="${p.haz === id}" title="${esc(d)}">${n}</button>`).join('')}</div></div>` : ''}<button class="big go" data-pause="${p.k}">В БОЙ</button></div>`;
  return tr`<div class="presets"><span class="lab">Закуп</span>${[['eco', tr('Эко')], ['force', tr('Форс')], ['full', tr('Фулл')]].map(([k, n]) => `<button data-preset="${k}" class="${k === 'full' && state.planLeft < tune.freeze_time - 8 && !spentOf(p) ? 'nudge' : ''}">${n}</button>`).join('')}</div>
    <div class="cards">${cards}</div><div class="gocol"><button data-step="buy" title="Вернуться к закупке">← Закуп</button><button class="big go" data-ready>ГОТОВ</button></div>`;
}
/** What a fighter will do, in words. */
const roleSay = (f, p) => { const role = roleOf(f), q = rolesOf(p.side, f).find(q => q[0] === role); return `${q[3]}${noTactic(role) ? '' : ' ' + TACT_SAY[p.side][role][f.fall] + '.'}`; };
const roleTag = f => { const role = roleOf(f); return rolesOf(f.side, f).find(q => q[0] === role)[1] + (noTactic(role) ? '' : ' · ' + TACTS.find(q => q[0] === f.fall)[1]); };
/** The same for the shop's narrow columns: full and short name, the tactic on its own line there. */
const roleShort = f => { const role = roleOf(f), q = rolesOf(f.side, f).find(q => q[0] === role); return `<span>${q[1]}</span><i>${q[2]}</i>${noTactic(role) ? '' : `<em>${TACTS.find(q => q[0] === f.fall)[1]}</em>`}`; };
/** The line a hiding place holds: long, short, mid or the plant. */
const spotLine = s => s.line ||= MAPDATA.spot_lines[s.name] || lineOf(s);
const LINES = ['plant', 'long', 'short', 'mid'];
const lineColor = id => (id === 'plant' ? MAPDATA.plant : MAPDATA.zones.find(z => z.id === id)).color;
/** Direction on the roles step (the person's rule, 2026-12-28): the attack's line, or the line on which the defence picks him a place. */
function wayBtns(p, f) {
  const role = roleOf(f), btn = (attr, on, id, dis = '') => `<button class="rb" ${attr} style="--zc:${lineColor(id)}" aria-pressed="${on}" ${dis}>${lineName(id)}</button>`;
  if (p.side === 'atk') { const auto = role === 'lurk'; return ['long', 'short', 'mid'].map(id => btn(`data-zone="${f.i}:${id}"`, f.zone === id, id, auto ? tr('disabled title="Люркер сам берёт линию, где меньше своих"') : '')).join(''); }
  const s = slots.find(s => s.name === f.slot), at = s && spotLine(s); return LINES.map(id => btn(`data-line="${f.i}:${id}"`, at === id, id)).join('');
}
/** Put him in a free place on this line: one that suits his role first, the nearest to the plant of those. Pressed again, the next one. */
function placeOnLine(p, f, line) {
  const role = roleOf(f), on = slots.filter(s => spotLine(s) === line && (s.name === f.slot || !p.squad.some(m => m !== f && m.slot === s.name))).sort((a, b) => b.fits.includes(role) - a.fits.includes(role) || farFrom(a, bomb) - farFrom(b, bomb)), fit = on.filter(s => s.fits.includes(role)), list = fit.length ? fit : on;
  if (!list.length) return false; f.slot = list[(list.findIndex(s => s.name === f.slot) + 1) % list.length].name; return true;
}
/** Where he goes, in words, for the roles step. */
const waySay = (f, p) => { if (p.side === 'atk') return roleOf(f) === 'lurk' ? '' : f.zone ? tr`Направление: ${lineName(f.zone).toLowerCase()}.` : tr('Направление не выбрано.'); const s = slots.find(s => s.name === f.slot); return s ? tr`Нычка «${s.label}», ${lineName(spotLine(s)).toLowerCase()}.` : tr('Место не выбрано.'); };
/** Roles first, then the purchase (the person's rule, 2026-12-27): the same five columns. */
function rolesHTML(p) {
  const cols = p.squad.map((f, i) => { const role = roleOf(f), free = noTactic(role); return `<div class="col ${i === sel ? 'sel' : ''}" style="--c:${f.color}" data-f="${i}">
    <div class="bh"><b>${esc(f.name)}</b>${ovrTag(f)}</div>${numRow(f.card)}
    ${rolesOf(p.side, f).map(([id, n, sh, d]) => `<button class="rb" data-stance="${i}:${id}" aria-pressed="${role === id}" title="${esc(d)}"><span>${n}</span><i>${sh}</i></button>`).join('')}
    <div class="tac">${TACTS.map(([id, n]) => `<button class="rb" data-order="${i}:${id}" ${free ? 'disabled' : ''} aria-pressed="${!free && f.fall === id}">${n}</button>`).join('')}</div>
    <div class="way">${wayBtns(p, f)}</div>
    <p class="say"><b>${esc(waySay(f, p))}</b> ${esc(roleSay(f, p))}</p></div>`; }).join(''), f = p.squad[sel];
  return tr`<div class="cols">${cols}</div><p class="say one"><b>${esc(f.name)}, ${esc(roleTag(f))}.</b> ${esc(waySay(f, p) + ' ' + roleSay(f, p))}</p><div class="acts"><button class="to" data-step="buy">К закупке</button></div>`;
}
/** The buy screen (after the CS2 trial's, the person's ask of 2026-12-24): a column per fighter, a row per item. A press buys, a second one gives back; what he kept from the last round is not for sale. */
const WARE = { armor: tr('Броня'), flash: tr('Флеш'), smoke: tr('Дым'), he: tr('Осколочная'), molotov: tr('Огонь') };
function buyHTML(p) {
  const tiers = ['rifle', 'smg', 'heavy', 'pistol'], rank = w => (tiers.indexOf(w.cls) + 9) % 9;
  const guns = ARMORY.weapons.filter(w => !w.starter && p.squad.some(f => sells(f, w))).sort((a, b) => rank(a) - rank(b) || b.price - a.price); // a gun off a card or a body gets its row while somebody has it
  const can = (f, key, val) => { const old = f[key]; f[key] = val; const ok = bankLeft(p) >= 0; f[key] = old; return ok; };
  const ware = (attrs, on, own, ok, pic, name, cost) => `<button class="ware ${own ? 'own' : on || ok ? '' : 'no'}" ${attrs} aria-pressed="${on}" title="${esc(name + (own ? tr(': осталось с прошлого раунда') : on ? tr(': нажмите ещё раз, чтобы вернуть') : ', ' + fmt$(cost)))}"><i>${pic}</i><span>${esc(name)}</span><em>${own ? tr('есть') : fmt$(cost)}</em></button>`;
  const cols = p.squad.map((f, i) => `<div class="col ${i === sel ? 'sel' : ''}" style="--c:${f.color}" data-f="${i}">
    <div class="bh"><b>${esc(f.name)}</b>${ovrTag(f)}<span class="sum">${fmt$(costOf(f))}</span></div>${numRow(f.card)}<div class="rl">${roleShort(f)}</div>
    ${guns.map(w => { const on = f.weapon === w.id; return sells(f, w) ? ware(`data-wbuy="${i}:${w.id}" ${on ? `data-gdrag="w:${p.k}:${i}"` : ''}`, on, f.own.weapon === w.id, can(f, 'weapon', w.id), wImg(w), w.name, price(p.side, w.price)) : '<button class="ware none" disabled></button>'; }).join('')}
    ${ware(`data-armor="${i}"`, !!f.armor, !!f.own.armor, can(f, 'armor', 1), ICON.armor, WARE.armor, price(p.side, ARMORY.armor[1].price))}
    ${['flash', 'smoke', 'he', 'molotov'].map(t => ware(`data-util="${i}:${t}" ${f.util[t] ? `data-gdrag="u:${p.k}:${i}:${t}"` : ''}`, !!f.util[t], !!f.own.util[t], can(f, 'util', { ...f.util, [t]: true }), nadeImg(t), WARE[t], nadePrice(p.side, t))).join('')}
  </div>`).join('');
  const nm = (name, cost) => `<div class="nm">${esc(name)}<em>${fmt$(cost)}</em></div>`; // the names once at the left: only on a phone held upright
  const names = tr`<div class="col names"><div class="bh"></div><div class="nums">точ · реа · хед</div><div class="rl">роль</div>${guns.map(w => nm(w.name, price(p.side, w.price))).join('')}${nm(WARE.armor, price(p.side, ARMORY.armor[1].price))}${['flash', 'smoke', 'he', 'molotov'].map(t => nm(WARE[t], nadePrice(p.side, t))).join('')}</div>`;
  return tr`<div class="cols" style="--n:${guns.length + 5}">${names}${cols}</div><div class="acts"><button data-step="roles">← Роли</button>${[['full', tr('Фулл')], ['force', tr('Форс')], ['eco', tr('Эко')]].map(([k, n]) => `<button data-preset="${k}">${n}</button>`).join('')}<button data-sellall title="Вернуть всё, что куплено в этой закупке">Очистить</button><button class="to" data-step="plan">К плану</button></div>`;
}
// ---- The card table: the deck stands at the side, three cards open from it ----
let draftPick = null, draftShown = ''; // draftPick: a card for one fighter, waiting for the player to say whom; draftShown: whose cards have already turned over
const cardArt = id => `assets/cards/${id}.jpg`;
const cardHTML = (b, tag, attrs, k = 0) => `<${tag} class="bcard k-${b.kind}" style="--n:${k}" ${attrs}><span class="flip"><span class="face"><span class="art"><img src="${cardArt(b.id)}" alt=""></span><b>${esc(b.name)}</b><span class="tx">${esc(buffText(b))}</span>${buffNow(me(), b) ? tr`<span class="sum">Сейчас: ${esc(buffNow(me(), b))}</span>` : ''}<i class="last l-${b.lasts}">${BUFF_LASTS[b.lasts]}</i></span><span class="back"></span></span></${tag}>`;
function draftHTML() {
  const p = me(), b = draftPick && BUFF(draftPick), key = match.round + ':' + p.k, fresh = draftShown !== key; draftShown = key;
  const deck = tr`<div class="deck" aria-label="Колода: осталось ${p.deck.length}"><i></i><i></i><i></i><i></i><span class="back"></span><small>В колоде ${p.deck.length}</small></div>`;
  if (b) return tr`<h2>${esc(b.name)}: ${b.pick === 'foe' ? tr('с кого снять?') : tr('кому отдать?')}</h2><div class="table">${deck}<div class="give">${cardHTML(b, 'div', '')}
    <div class="who">${b.pick === 'foe' ? foeOf(p).squad.map((f, i) => tr`<button class="foe1" data-give="${i}" style="--c:${foeOf(p).side === 'def' ? 'var(--orange)' : 'var(--blue)'}"><span class="pic" style="--img:url(${portrait(f)})"></span><b>${esc(f.name)}</b><small>убийств ${foeOf(p).stats[i].kills} · смертей ${foeOf(p).stats[i].deaths}</small></button>`).join('') : p.squad.map((f, i) => `<button data-give="${i}" style="--c:${f.color}"><span class="pic" style="--img:url(${portrait(f)})"></span><b>${esc(f.name)}${b.id === 'killer' ? tr`<em>убийств ${p.stats[i].kills}</em>` : b.id === 'support' ? tr`<em>смертей ${p.stats[i].deaths}</em>` : ''}</b><span class="gthumb">${wImg(W(f.weapon))}</span><small>${esc(W(f.weapon).name)}</small></button>`).join('')}</div></div></div>
    <button class="bk" data-unpick>← Другая карта</button>`;
  return tr`<h2>Раунд ${match.round + 1}: выбери одну карту</h2><p class="same">Соперник выбирает из этих же трёх. Что взял другой, не видно. <button class="bk" data-dossier>Досье на соперника</button></p><div class="table ${fresh ? 'fresh' : ''}">${deck}<div class="open">${p.hand.map((id, k) => cardHTML(BUFF(id), 'button', `data-buff="${id}"`, k)).join('')}</div></div>`;
}
/** The player's own cards working now, as small pictures for the top bar. The enemy's stay hidden (the person's rule, 2026-12-22). */
function buffChips(p) {
  const list = Object.keys(p.perm).map(id => [BUFF(id), p.perm[id]]);
  if (p.buff && BUFF(p.buff.id).lasts !== 'match') list.push([BUFF(p.buff.id), 1]);
  return list.length ? `<div class="chips">${list.map(([b, n]) => `<span class="bchip k-${b.kind}" title="${esc(b.name + ': ' + (buffNow(p, b) || buffText(b)) + ' (' + BUFF_LASTS[b.lasts] + ')')}"><img src="${cardArt(b.id)}" alt="${esc(b.name)}">${b.id === 'killer' ? `<i>+${Math.max(...Object.values(p.killer).map(k => k.points))}</i>` : n > 1 ? `<i>×${n}</i>` : ''}</span>`).join('')}</div>` : '';
}
const buffLine = p => p.buff ? tr`карта «${esc(BUFF(p.buff.id).name)}»${p.buff.f !== null ? ' (' + esc((BUFF(p.buff.id).pick === 'foe' ? foeOf(p) : p).squad[p.buff.f].name) + ')' : ''}` : '';
function chooseBuff(id) {
  const p = me(), b = BUFF(id); if (!b || !p.hand.includes(id)) return;
  if (b.pick) { draftPick = id; tone(660, 0.08, 'triangle', 0.15); buildUI(); } else giveBuff(id, null);
}
function giveBuff(id, i) {
  if (!takeBuff(me(), id, i)) return;
  const b = BUFF(id); draftPick = null; const foe = b.pick === 'foe'; if (i !== null && !foe) sel = i; planStep = 'roles'; tone(880, 0.16, 'triangle', 0.22);
  showStep(); toast(`${b.name}${i !== null ? ': ' + (foe ? foeOf(me()) : me()).squad[i].name : ''} · ${BUFF_LASTS[b.lasts]}`);
}
let wpick = -1; // the fighter whose weapon list is open
/** The weapon list above the dock: four tiers, one click buys (survivors keep what they carry). */
function wpopHTML() {
  const p = me(), f = p.squad[wpick]; if (!f) return '';
  if (gunFor !== wpick || !gunShow) { gunShow = f.weapon; gunFor = wpick; } const gw = W(gunShow);
  return tr`<div class="shead"><b>${esc(f.name)}: оружие · банк ${fmt$(bankLeft(p))}</b><button class="x" data-wpick="${wpick}" aria-label="Закрыть">✕</button></div>
    <div class="gunstage"><div class="gcap"><b>${esc(gw.name)}</b><small>урон ${gw.dmg}${gw.pellets ? '×' + gw.pellets : ''} · ${gw.rpm}/мин · магазин ${gw.mag} · ${gw.card ? tr('с карты') : gw.price && !gw.starter ? fmt$(price(f.side, gw.price)) : tr('бесплатно')}</small></div></div><div class="tiers">${ARMORY.tiers.filter(([cls]) => ARMORY.weapons.some(w => w.cls === cls && sells(f, w))).map(([cls, n]) => `<div class="tier"><h4>${n}</h4>${ARMORY.weapons.filter(w => w.cls === cls && sells(f, w)).map(w => {
    const own = f.own.weapon === w.id, cur = f.weapon === w.id, pr = own || w.starter ? 0 : price(f.side, w.price), old = f.weapon; f.weapon = w.id; const can = cur || bankLeft(p) >= 0; f.weapon = old;
    return tr`<button class="item ${cur ? 'owned' : ''}" data-wbuy="${wpick}:${w.id}" data-gshow="${w.id}" ${can ? '' : 'disabled'}><span class="gthumb">${wImg(w)}</span><span>${w.name}</span><span class="pr">${pr ? fmt$(pr) : '$0'}</span><small>урон ${w.dmg}${w.pellets ? '×' + w.pellets : ''} · ${w.rpm}/мин · ${w.mag} патр. · за фраг ${fmt$(w.kill)}</small></button>`; }).join('')}</div>`).join('')}</div>`;
}
/** The live bar: the captain's call buttons for whoever may call (both in hotseat). */
function callsHTML() {
  const sides = match.mode === 'hotseat' ? ['atk', 'def'] : [my().side];
  return sides.map(side => { const used = state.callUsed[side];
    return tr`<div class="calls ${side}"><span class="lab">Колл ${side === 'atk' ? tr('атаки') : tr('защиты')}</span>${CALLS[side].map(([id, n, d]) => `<button data-call="${side}:${id}" ${used || id === 'switch' || state.phase !== 'live' ? 'disabled' : ''} aria-pressed="${used === id}" title="${esc(d)}">${n}</button>`).join('')}</div>`; }).join('');
}
/** Fill in what the player left open before the start: a zone or a spot for each fighter. */
function fillMissing() {
  const zs = ['long', 'short', 'mid'], spots = MAPDATA.spots_first;
  state.fighters.forEach((f, i) => { if (placed(f)) return;
    if (f.side === 'atk') f.zone = zs[i % 3]; else { const free = spots.filter(s => !state.fighters.some(g => g.slot === s)), role = roleOf(f); f.slot = free.find(s => slots.find(q => q.name === s).fits.includes(role)) || free[0]; } }); // a place that suits his role first
}
/** The nearest camera that looks along dir (from the target to the camera, length 1) and still has every point, with pad metres round it, in the open part of the screen. */
function fitView(pts, dir, pad) {
  const r = openRect(), th = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), tw = th * cam.aspect * r.width / innerWidth, tv = th * r.height / innerHeight;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right), v = new THREE.Vector3();
  let x1 = -1e9, x0 = 1e9, y1 = -1e9, y0 = 1e9, floor = 0;
  for (const p of pts) { v.set(p.x, p.y, p.z); const a = v.dot(right), b = v.dot(up), c = v.dot(dir); floor += p.y / pts.length; x1 = Math.max(x1, a + tw * c); x0 = Math.min(x0, a - tw * c); y1 = Math.max(y1, b + tv * c); y0 = Math.min(y0, b - tv * c); }
  const d = Math.max((x1 - x0 + 2 * pad) / (2 * tw), (y1 - y0 + 2 * pad) / (2 * tv)), at = new THREE.Vector3().addScaledVector(right, (x1 + x0) / 2).addScaledVector(up, (y1 + y0) / 2).addScaledVector(dir, d);
  const dist = Math.max(1, (at.y - floor) / dir.y); return { at, target: at.clone().addScaledVector(dir, -dist), dist }; // the target lies on the floor, so turning and sliding by hand feel right
}
const headToFoot = pts => pts.flatMap(p => [{ x: p.x, y: p.y, z: p.z }, { x: p.x, y: p.y + 1.9, z: p.z }]);
/** The squad view for the purchase and the plan: as close as the five fit (the person's rule, 2026-12-27), over the spawn (attack) or the plant (defence). */
function frameSquad() {
  faceSide(); holdView();
  const atk = state.side === 'atk', dir = (atk ? new THREE.Vector3(0, 0.6, 0.8) : new THREE.Vector3(0.09, 0.5, 0.86 * nearZ())).normalize();
  const v = fitView(headToFoot(buyPts(state.side).slice(0, state.fighters.length)), dir, tune.squad_pad + (atk ? 0.5 : 0));
  if (v.dist < 13) { v.at.copy(v.target).addScaledVector(dir, 13); }
  controls.target.copy(v.target); cam.position.copy(v.at);
  for (const u of units) u.view.wrap.rotation.y = toCamera();
  applyView();
}
/** Close up (squad view) the big name tags and the spawn label hide: the portraits carry the names. */
function squadLook(on) {
  if (spawnLab) spawnLab.visible = !on;
  for (const u of units) u.view.label.sp.visible = !on;
}
// selected fighter: blue flame licking up the body and a glowing silhouette
const flameTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 92, 2, 32, 80, 46); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.9)'); g.addColorStop(0.6, 'rgba(210,210,210,.45)'); g.addColorStop(1, 'rgba(160,160,160,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(58, 50, 62, 100, 32, 126); x.bezierCurveTo(2, 100, 6, 50, 32, 2); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const flame = new THREE.Group(); flame.visible = false;
const FLAMES = Array.from({ length: 42 }, (_, k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: 0x6fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.userData = { a: k * 2.399, ph: (k * 0.618) % 1, sp: 0.7 + (k % 5) * 0.12 }; s.renderOrder = 7; flame.add(s); return s; });
const fireLight = new THREE.PointLight(0x4fb8ff, 0, 6, 1.6); scene3.add(fireLight); FX.light = fireLight; if (!CHEAP) FX.init(scene3, TOUCH); // always in the scene: lights coming and going would recompile every material
const glowMat = new THREE.MeshBasicMaterial({ color: 0x55d6ff, transparent: true, opacity: 0.7, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
glowMat.onBeforeCompile = sh => { sh.uniforms.glowW = { value: 0 }; glowMat.userData.sh = sh; sh.vertexShader = 'uniform float glowW;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ) + normalize( normal ) * glowW;'); };
/** A back-face shell around a fighter's skinned meshes, bound to the same skeleton, so it moves with the body. */
function addGlow(u) {
  if (u.view.glow) return u.view.glow;
  const k = models[lookOf(u)].k, list = [];
  u.view.body.traverse(n => { if (!n.isSkinnedMesh || !n.visible) return; const g = new THREE.SkinnedMesh(n.geometry, glowMat); g.bind(n.skeleton, n.bindMatrix); g.position.copy(n.position); g.quaternion.copy(n.quaternion); g.scale.copy(n.scale); g.frustumCulled = false; g.renderOrder = 4; list.push([n.parent, g]); });
  for (const [p, g] of list) p.add(g);
  glowMat.userData.w = 0.035 / k; u.view.glow = list.map(l => l[1]); return u.view.glow;
}
let fireT = 0;
/** Put the flame on the selected fighter (planning only) and move its tongues. */
function updateFire(dt) {
  const u = state && state.phase === 'plan' && panelOpen ? units[sel] : null;
  for (const v of units) if (v.view.glow) v.view.glow.forEach(g => g.visible = v === u);
  if (!u) { flame.visible = false; fireLight.intensity = 0; return; }
  addGlow(u).forEach(g => g.visible = true);
  const hsl = new THREE.Color(u.color).getHSL({}); glowMat.color.set(u.color); fireLight.color.set(u.color);
  if (glowMat.userData.sh) glowMat.userData.sh.uniforms.glowW.value = glowMat.userData.w * (1 + 0.25 * Math.sin(fireT * 7));
  if (flame.parent !== u.view.wrap) u.view.wrap.add(flame);
  flame.visible = true; fireT += dt;
  for (const s of FLAMES) { const d = s.userData, p = (d.ph + fireT * d.sp) % 1, r = 0.42 * (1 - p * 0.55), a = d.a + fireT * 1.3;
    s.position.set(Math.cos(a) * r, 0.1 + p * 2.1, Math.sin(a) * r); const sc = (1 - p) * 0.75 + 0.15; s.scale.set(sc * 0.55, sc, 1);
    s.material.opacity = Math.sin(p * Math.PI) * 0.75; s.material.color.setHSL(hsl.h + p * 0.03, 1, 0.68 - p * 0.28); }
  fireLight.intensity = 5 + Math.sin(fireT * 11) * 1.5; fireLight.position.set(u.view.wrap.position.x, u.view.wrap.position.y + 1, u.view.wrap.position.z);
}
// ---- Phone layout: body.m on a narrow or short screen; the side panels become one sheet at a time ----
const PHONE = matchMedia('(max-width:760px), (max-height:520px)');
let sheet = 'none', sheetFor = '';
/** Toggle the phone layout to match the screen; called on every resize and rotation. */
function layoutMode() { document.body.classList.toggle('m', PHONE.matches); applySheet(); }
function applySheet() { const b = document.body.classList; b.toggle('sheet-left', sheet === 'left'); b.toggle('sheet-right', sheet === 'right'); applyView(); }
/** Which panel the phone opens by itself on a step: the shop and orders show, zones and the live round leave the map clear. */
function buildUI() {
  $('#ui').hidden = false;
  const pz = paused(), live = state.phase !== 'plan' && !pz;
  document.body.classList.toggle('planning', !live); document.body.classList.toggle('paused', pz); document.body.classList.toggle('buying', !live && !pz && planStep !== 'plan'); document.body.classList.toggle('drafting', !live && !pz && planStep === 'buff');
  $('#gname').textContent = GAME.name;
  const tb = $('#topbar'); tb.hidden = false; tb.innerHTML = topbarHTML();
  const draft = !live && !pz && planStep === 'buff', df = $('#draft'); df.hidden = !draft; df.innerHTML = draft ? draftHTML() : ''; tb.hidden = draft || live || pz; const row = !draft && (live || pz || !document.body.classList.contains('m') && planStep === 'plan'); document.body.classList.toggle('rowtop', row); drawSquads(row, live || pz); document.documentElement.style.setProperty('--se', Math.round(topEdge()) + 'px');
  const by = $('#buy'), slid = by.hidden ? 0 : by.scrollTop; by.hidden = live || pz || planStep !== 'buy' && planStep !== 'roles'; by.classList.toggle('roles', planStep === 'roles'); by.innerHTML = by.hidden ? '' : planStep === 'roles' ? rolesHTML(me()) : buyHTML(me()); if (!by.hidden) by.scrollTop = slid;
  const dk = $('#dock'), strip = dk.querySelector('.cards'), at = strip ? strip.scrollLeft : 0; dk.hidden = live || draft || !by.hidden; dk.innerHTML = dk.hidden ? '' : dockHTML();
  if (at && !dk.hidden) dk.querySelector('.cards').scrollLeft = at; // the row is drawn anew on every press: it stays where the player slid it, not back at the first fighter (the person's rule, 2026-12-24)
  const wp = $('#wpop'), down = wp.hidden ? 0 : wp.scrollTop; wp.hidden = live || pz || wpick < 0 || planStep !== 'plan'; wp.innerHTML = wp.hidden ? '' : wpopHTML(); if (!wp.hidden) wp.scrollTop = down; // so does the shop's list
  $('#mtabs').innerHTML = ''; $('#steps').innerHTML = ''; $('#topbtns').innerHTML = '';
  if (live) {
    const p1 = my(), mine = units.filter(u => u.side === p1.side), foes = units.filter(u => u.side !== p1.side);
    $('#avatars').innerHTML = [mine, foes].filter(t => t.length && byHand(t[0]) && (match.mode !== 'net' || t === mine)).map(t => `<div class="arow ntray">${t.map(nadeBtns).join('')}</div>`).join('');
  } else $('#avatars').innerHTML = '';
  $('#right').innerHTML = ''; if (statsOpen) drawStats();
  $('#foot').innerHTML = live ? tr`${callsHTML()}<div class="spd"><button data-cam aria-pressed="${follow}" title="0 — вся команда, 1–5 — боец">Камера</button><button data-words aria-pressed="${wordsOn}" title="L: текст боя: кто в кого попал, куда, на сколько и из чего">Текст</button>${(match.mode === 'hotseat' ? [0, 1] : [my().k]).map(k => tr`<button data-pause="${k}" ${state.pauseLeft[k] < 0.05 || state.phase !== 'live' ? 'disabled' : ''} title="${k ? 'O' : 'P'}: бой стоит, можно бросать гранаты, меняться оружием и менять тактику">Пауза${match.mode === 'hotseat' ? ' ' + (k + 1) : ''} · ${state.pauseLeft[k].toFixed(1)} с</button>`).join('')}${match.mode === 'net' ? '' : `<button data-speed="1" aria-pressed="${simSpeed === 1}">×1</button><button data-speed="2" aria-pressed="${simSpeed === 2}">×2</button>`}</div>` : '';
  setHint(); applyView();
}
const placed = f => f.side === 'def' ? !!f.slot : !!f.zone;
function setHint() {
  const h = $('#hint');
  if (state.phase !== 'plan') { h.textContent = follow ? '' : TOUCH ? tr('Камера свободна: «Камера» внизу вернёт слежение') : tr('Камера свободна: 0 — вся команда, 1–5 — боец, Пробел — вся карта'); return; }
  const f = me().squad[sel], atk = f.side === 'atk', tap = TOUCH ? tr('Нажмите') : tr('Кликните');
  if (planStep === 'buff') { h.textContent = ''; return; }
  if (planStep !== 'plan') { h.textContent = ''; return; } // the title says it
  h.textContent = atk ? tr`Роли и направления на карточках. Толстая линия: бежит коротким путём, тонкая с изгибами: проверяет нычки. Круг на линии: отсюда бросит гранату, рядом секунда взрыва, тонкая линия ведёт к месту взрыва. ${TOUCH ? tr('Тяните') : tr('Перетащите')} круг по линии или точку на конце.`
    : tr`${tap} силуэт: туда встанет ${f.name}. Гранаты бойцов уже стоят на карте, рядом секунда взрыва: ${TOUCH ? tr('тяните') : tr('перетащите')} гранату, чтобы бросить в другое место.`;
}
// ---- TAB: every fighter's own numbers ----
let statsOpen = false;
function showStats(on) { if (on && (!match || !state || scene === 'title' || scene === 'club' || scene === 'curtain' || scene === 'wait')) return; statsOpen = on; $('#stats').hidden = !on; if (on) drawStats(); }
/** Both squads, fighter by fighter. The enemy's cards stay hidden; the player's own fighters also show what his cards made of them. */
function drawStats() {
  const mine = me(), n = Math.max(1, match.round + (state.phase === 'plan' ? 0 : 1)), pc = v => (Math.round(v * 1000) / 10).toLocaleString('ru-RU') + '%', open = p => p === mine && (match.mode !== 'hotseat' || state.phase === 'plan');
  const sq = p => { const own = open(p), foe = foeOf(p);
    return tr`<table><caption class="${p.side}">${esc(p.name)} · ${SIDE_NAME[p.side].toLowerCase()}</caption><thead><tr><th>Боец</th><th>Убийства</th><th>Смерти</th><th>Урон</th><th class="adr">Урон за раунд</th><th>В голову</th>${own ? tr('<th>Реакция</th><th>Точность</th><th>Крит</th>') : ''}</tr></thead><tbody>${p.squad.map((f, i) => { const s = p.stats[i], b = own && buffMods(p, f), u = state.phase !== 'plan' && unitOf(p.k, i);
      return `<tr class="${u && !u.alive ? 'dead' : ''}"><th style="--c:${f.color}">${esc(f.name)} ${ovrTag(f)}</th><td>${s.kills}</td><td>${s.deaths}</td><td>${Math.round(s.dmg)}</td><td class="adr">${Math.round(s.dmg / n)}</td><td>${s.kills ? Math.round(s.heads / s.kills * 100) + '%' : '—'}</td>${own ? tr`<td>${Math.max(0.03, tune.react_base - b.bReact - permOf(foe, 'fearreact') * tune.buff_fear_react).toFixed(2).replace('.', ',')} с</td><td>${f.card.aim}${(v => v ? ' +' + pc(v) : '')(b.bAcc + permOf(foe, 'fearaim') * tune.buff_fear_aim)}</td><td>${pc(tune.headshot_chance + b.bHead + permOf(foe, 'fearcrit') * tune.buff_fear_head)}</td>` : ''}</tr>`; }).join('')}</tbody></table>`; };
  $('#stats').innerHTML = tr`<div class="sbox">${sq(mine)}${sq(foeOf(mine))}<p>За весь матч. Число у имени — рейтинг игрока. Точность — с его карточки; реакция, крит и прибавка к точности — уже с вашими картами усилений. Карты усилений соперника скрыты.</p><button data-stats>Закрыть</button></div>`;
}
// ---- The fight in words (the person's rule, 2026-12-27): who hit whom, where, for how much and with what, as it happens ----
let wordsOn = store.get('words') !== 'off';
const HIT_WITH = { HE: tr('осколочная'), [tr('Огонь')]: tr('огонь'), [tr('Заряд')]: tr('взрыв бомбы') };
const hitWith = what => HIT_WITH[what] || what;
/** One line for one shooter's burst into one man: hits close together add up. */
function wordLines(hits) {
  const out = [];
  for (const h of hits) {
    const l = out.slice(-6).reverse().find(l => !l.dead && l.by === h.by && l.byAtk === h.byAtk && l.who === h.who && l.whoAtk === h.whoAtk && l.what === h.what && h.t - l.t < tune.words_join);
    const to = l || { ...h, dmg: 0, heads: 0, bodies: 0, dead: false }; if (!l) out.push(to);
    to.t = h.t; to.dmg += h.dmg; to.dead = h.dead; if (h.head) to.heads++; else to.bodies++;
  }
  return out;
}
const nameTag = (name, atk) => `<b class="${atk ? 'atk' : 'def'}">${esc(name || tr('Бомба'))}</b>`;
/** Right under the cards: the fight in words, or with it switched off the last five deaths. The replay asks for its own second. */
function renderFeed(until = Infinity) {
  const el = $('#feed'); el.classList.toggle('words', wordsOn);
  if (!wordsOn) return setHTML(el, state.kills.filter(k => k.t <= until).slice(-5).map(k => `<div>${nameTag(k.by || '✹', k.byAtk)} ${esc(hitWith(k.what))}${k.head ? ' ⦿' : ''} ${nameTag(k.who, k.whoAtk)}</div>`).join(''));
  const hits = state.hits.filter(h => h.t <= until), sum = atk => hits.reduce((n, h) => n + (h.byAtk === atk && h.by && h.whoAtk !== atk ? h.dmg : 0), 0), own = state.side === 'atk', side = atk => `<b class="${atk ? 'atk' : 'def'}">${atk ? tr('Атака') : tr('Защита')} ${sum(atk)}</b>`;
  const parts = l => HIT_WITH[l.what] ? '' : ' · ' + [l.heads && tr('голова') + (l.heads > 1 ? ' ×' + l.heads : ''), l.bodies && tr('тело') + (l.bodies > 1 ? ' ×' + l.bodies : '')].filter(Boolean).join(', ');
  setHTML(el, tr`<div class="wsum">Урон: ${side(own)} : ${side(!own)}</div>` + wordLines(hits).slice(PHONE.matches ? -4 : -7).map(l => `<div class="${l.dead ? 'dead' : ''}">${nameTag(l.by, l.byAtk)} → ${nameTag(l.who, l.whoAtk)} <em>−${l.dmg}</em><small>${esc(hitWith(l.what))}${parts(l)}</small>${l.dead ? tr('<i>убит</i>') : ''}</div>`).join(''));
}
function setWords(on) { wordsOn = on; store.set('words', on ? 'on' : 'off'); renderFeed(REPLAY.on ? REPLAY.t : Infinity); if (scene === 'play') buildUI(); }
let toastT = null;
function toast(txt) { const t = $('#toast'); t.textContent = txt; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }
/** Rounds in a match: each player attacks for one half and defends for the other. */
const matchRounds = () => match && match.learn ? LEARN_ROUNDS : tune.half_rounds * 2;
const halfRounds = () => match.learn ? LEARN_HALF : tune.half_rounds;
/** After a round: verdict, score, money for both, and the review of everyone's routes on the map (ТЗ 7.2). */
function showResults() {
  const r = state.result, [p1, p2] = pair(), wp = sideOwner(r.winner), solo = match.mode !== 'hotseat', won = wp === my();
  match.over = match.round + 1 >= matchRounds(); // every round is played, more rounds won takes the match, equal is a draw (the person's rule, 2026-12-27)
  const lead = p1.score === p2.score ? null : p1.score > p2.score ? p1 : p2, mine = lead === my(); // whose match it is: not always his who took the last round
  const head = solo ? (won ? tr('РАУНД ВАШ') : tr('РАУНД ПРОИГРАН')) : tr('РАУНД: ') + wp.name.toUpperCase();
  const money = p => (r.money[p.k] || []).map(([w, n]) => `+${fmt$(n)} ${w}`).join(', ') || '—';
  const half = !match.over && match.round + 1 === halfRounds();
  if (match.learn) learnRoundEnd();
  if (match.over && solo && !match.paid && !match.learn) { match.paid = !lead ? tune.card_draw : mine ? tune.card_win : tune.card_loss; club.coins += match.paid; saveClub(); }
  $('#obox').innerHTML = tr`${match.over && !match.learn ? `<h1 class="verdict" style="color:${!lead ? '#ffd75a' : mine || !solo ? '#5fd36a' : '#ff5a4a'}">${!lead ? tr('НИЧЬЯ') : solo ? (mine ? tr('МАТЧ ВАШ') : tr('МАТЧ ПРОИГРАН')) : tr('ПОБЕДА: ') + esc(lead.name.toUpperCase())}</h1>` : `<h1 class="verdict sm" style="color:${won || !solo ? '#5fd36a' : '#ff5a4a'}">${esc(head)}</h1>`}
    <h2 class="sc"><span class="${p1.side}">${esc(p1.name)}</span> ${p1.score} : ${p2.score} <span class="${p2.side}">${esc(p2.name)}</span></h2>
    <p><b style="color:${r.winner === 'atk' ? 'var(--blue)' : 'var(--orange)'}">${r.winner === 'atk' ? tr('Победа атаки') : tr('Победа защиты')}.</b> ${esc(r.title)}: ${esc(r.why)}. ${state.t.toFixed(1)} с.</p>
    ${whyHTML()}
    <div class="kv">${match.players.map(p => tr`<span class="${p.side}">${esc(p.name)}</span><span>${money(p)} · банк ${fmt$(p.bank)}${p.buff && p === my() && solo ? ' · ' + buffLine(p) : ''}</span>`).join('')}</div>
    <div class="kd">${match.players.map(p => tr`<span class="${p.side}">Убийства/смерти за матч</span> ${p.squad.map((f, i) => `${esc(f.name)} <b>${p.stats[i].kills}/${p.stats[i].deaths}</b>`).join(' · ')}`).join('<br>')}</div>
    <p class="meta">На карте маршруты всех бойцов этого раунда: синие — атака, оранжевые — защита. Выжившие сохраняют оружие.${half ? tr(' <b>Дальше смена сторон</b>: банки обнуляются до ') + fmt$(tune.start_money * p1.size) + '.' : ''}</p>
    ${match.paid ? tr`<p><b>+${match.paid} жетонов</b> за матч, всего ${club.coins}. На них покупают карточки игроков.</p>` : ''}
    <div class="row">${match.over && match.learn ? tr('<button class="go" data-newmatch="bot:atk">Играть 5 на 5</button><button data-learn="start">Пройти ещё раз</button><button data-replay>Повтор раунда</button><button data-menu>В меню</button>') : match.over ? match.mode === 'net' ? tr('<button class="go" data-menu>В меню</button><button data-replay>Повтор раунда</button>') : tr`<button class="go" data-newmatch="${match.mode}:${p1.side === 'atk' ? 'def' : 'atk'}">Новый матч</button><button data-replay>Повтор раунда</button><button data-club="open">Карточки игроков</button><button data-menu>В меню</button>` : tr`<button class="go" data-next>Следующий раунд (Enter)</button><button data-replay>Повтор раунда</button><button data-menu>В меню</button>`}</div>`;
  $('#toast').hidden = true; // it would lie over the verdict
  $('#overlay').className = 'review'; $('#overlay').hidden = false; buildUI();
}
function nextRound() {
  replayOff();
  $('#overlay').hidden = true; $('#overlay').className = '';
  if (match.over) return toTitle();
  match.round++;
  if (match.round === halfRounds()) { for (const p of match.players) newHalf(p, p.side === 'atk' ? 'def' : 'atk'); toast(tr('Смена сторон: ') + match.players.map(p => `${p.name} — ${SIDE_NAME[p.side].toLowerCase()}`).join(', ')); }
  if (match.mode === 'net') netColours(); goPlan();
}
function toTitle() { replayOff(); if (match) match.learn = false; showDossier(false); if (match && match.mode === 'net') { NET.leave(); match.mode = 'bot'; match.mine = 0; } showStats(false); $('#overlay').className = ''; clearUnits(); clearReview(); $('#ui').hidden = true; $('#topbar').hidden = true; $('#dock').hidden = true; $('#buy').hidden = true; $('#wpop').hidden = true; $('#draft').hidden = true; setHTML($('#feed'), ''); setScene('title'); }
// clicks
let suppressClick = false;
// Some touch browsers drop the click of the first tap after a drag: then the release of the finger counts as the click.
let tapDown = null, tapT = 0, tapDone = 0;
addEventListener('pointerdown', e => { tapDown = e.pointerType === 'touch' ? { b: e.target.closest && e.target.closest('button'), x: e.clientX, y: e.clientY } : null; }, true);
addEventListener('pointerup', e => { const t = tapDown; tapDown = null; if (!t || !t.b || t.b.disabled || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) return;
  clearTimeout(tapT); tapT = setTimeout(() => { tapT = 0; tapDone = performance.now(); onClick({ target: t.b }); }, 150); }, true);
document.addEventListener('click', e => { if (tapT) { clearTimeout(tapT); tapT = 0; } else if (performance.now() - tapDone < 500) return; onClick(e); });
function onClick(e) {
  if (suppressClick) return;
  const b = e.target.closest('button');
  if (!b) { if (e.target.closest('#dossier,#replay') || planStep === 'buff') return; const c = e.target.closest('#dock [data-f],#buy [data-f]'); if (c && scene === 'plan') { sel = +c.dataset.f; drawPlan(); buildUI(); } return; }
  const d = b.dataset;
  startAudio();
  if (d.act) { menuClick(d.act); return; }
  if ('tomenu' in d) return openMenu();
  if (d.learn) { learnClick(d.learn); return; }
  if (d.club) return clubClick(d.club);
  if (d.newmatch) { const [mode, side] = d.newmatch.split(':'); $('#overlay').hidden = true; $('#overlay').className = ''; newMatch(mode, side, rollSeed()); goPlan(); return; }
  if (d.net === 'go') { const c = $('#ncode').value.trim(); if (c) netOpen(c); return; }
  if ('netlink' in d) { NET.link().then(u => { if (navigator.clipboard) navigator.clipboard.writeText(u).catch(() => {}); toast(tr('Ссылка: ') + u); }); return; }
  if ('open' in d) return openPlan();
  if ('next' in d) return nextRound();
  if ('menu' in d) return menuHeld() ? openMenu() : toTitle();
  if (d.call) { const [side, t] = d.call.split(':'); if (match.mode === 'net') give({ c: 'call', type: t }); else obey(sideOwner(side).k, { c: 'call', type: t }); return; }
  if (replayClick(d)) return;
  if ('dossier' in d) { showDossier(!DOSSIER.open); return; }
  if ('stats' in d) { showStats(!statsOpen); return; }
  if (d.pause !== undefined) { askPause(+d.pause); return; }
  if (d.speed) { simSpeed = +d.speed; buildUI(); return; }
  if (d.fol !== undefined) { const i = +d.fol; followIdx = follow && followIdx === i ? -1 : i; follow = true; buildUI(); return; }
  if ('words' in d) { setWords(!wordsOn); return; }
  if ('cam' in d) { follow = !follow; followIdx = -1; buildUI(); return; }
  if (paused()) {
    const two = (t, c) => { const [i, v] = t.split(':'); sel = +i; give({ c, i: +i, v }); };
    if (d.haz) give({ c: 'haz', v: d.haz });
    else if (d.stance) two(d.stance, 'stance'); else if (d.order) two(d.order, 'order'); else if (d.zone) two(d.zone, 'zone');
    else if (d.spot !== undefined) { sel = +d.spot; toast(tr`Нажмите силуэт на карте: туда перейдёт ${me().squad[sel].name}`); buildUI(); }
    else return;
    tone(660, 0.05, 'triangle', 0.1); return;
  }
  if (scene !== 'plan' || state.phase !== 'plan') return;
  const p = me();
  if (d.buff) return chooseBuff(d.buff);
  if (d.give !== undefined) return giveBuff(draftPick, +d.give);
  if ('unpick' in d) { draftPick = null; buildUI(); return; }
  if (d.preset) { const kept = applyPreset(p, d.preset); gunFor = -1; if (kept.length) toast(tr`Не тронул, купили сами: ${kept.map(f => f.name).join(', ')}`); }
  else if (d.haz) p.haz = d.haz;
  else if ('ghosts' in d) match.showGhosts = !match.showGhosts;
  else if ('timeout' in d) { if (!p.timeout) { p.timeout = true; state.planLeft += tune.timeout_bonus; toast(tr`ТАЙМ-АУТ: ${p.name}, +${tune.timeout_bonus} с`); events.push({ type: 'timeout', k: p.k }); } }
  else if (d.step) { planStep = d.step; showStep(false); return; }
  else if ('whole' in d) { frameMap(); return; }
  else if ('ready' in d) return ready();
  else if (d.wpick !== undefined) { const i = +d.wpick; wpick = wpick === i ? -1 : i; sel = i; }
  else if ('sellall' in d) { for (const f of p.squad) { f.weapon = f.own.weapon; f.armor = f.own.armor; f.util = { ...f.own.util }; f.byHand = false; aimNades(f); } tone(500, 0.07, 'triangle', 0.13); }
  else if (d.wbuy) { const [i, id] = d.wbuy.split(':'), f = p.squad[+i], to = planStep === 'buy' && f.weapon === id ? f.own.weapon : id; sel = +i; if (kept(f.own.weapon === id && f.weapon === id)) { /* nothing to give back */ } else if (setGear(p, f, 'weapon', to)) handBuy(f, to !== f.own.weapon); else toast(tr('Не хватает денег: ') + W(id).name); gunShow = f.weapon; wpick = -1; }
  else if (d.armor !== undefined) { const f = p.squad[+d.armor]; sel = f.i; if (kept(f.own.armor && f.armor)) { /* nothing to give back */ } else if (setGear(p, f, 'armor', f.armor ? 0 : 1)) handBuy(f, f.armor); else toast(tr('Не хватает денег: броня')); }
  else if ('ntsell' in d) { if (nt) { const f = p.squad[nt.i]; if (setNade(p, f, nt.t, false)) handBuy(f, false); closeTimer(); } }
  else if (d.util && planStep === 'plan' && p.squad[+d.util.split(':')[0]].util[d.util.split(':')[1]]) { const [i, t] = d.util.split(':'); openTimer(+i, t); tone(660, 0.05, 'triangle', 0.1); }
  else if (d.util) { const [i, t] = d.util.split(':'), f = p.squad[+i]; sel = +i; if (kept(f.own.util[t] && f.util[t])) { /* nothing to give back */ } else if (setNade(p, f, t, !f.util[t])) handBuy(f, f.util[t]); else toast(tr('Не хватает денег: ') + nadeOn(p.side, t).name); }
  else if (d.stance) { const [i, v] = d.stance.split(':'); p.squad[+i].stance = v; sel = +i; if (v === 'sniper' && p.side === 'def' && snipePlace(p, p.squad[+i])) toast(tr`${p.squad[+i].name} встал на место для АВП`); tone(660, 0.05, 'triangle', 0.1); }
  else if (d.order) { const [i, v] = d.order.split(':'); p.squad[+i].fall = v; sel = +i; tone(660, 0.05, 'triangle', 0.1); }
  else if (d.zone) { const [i, z] = d.zone.split(':'), f = p.squad[+i]; f.zone = z; sel = +i; tone(700, 0.07, 'triangle', 0.15); }
  else if (d.line) { const [i, z] = d.line.split(':'), f = p.squad[+i]; sel = +i; if (!placeOnLine(p, f, z)) toast(tr('На этой линии все места заняты')); tone(700, 0.07, 'triangle', 0.15); }
  else if (d.spot !== undefined) { sel = +d.spot; toast(tr`Нажмите силуэт на карте: туда встанет ${p.squad[sel].name}`); }
  else return;
  drawPlan(); buildUI();
}
/** What a fighter kept from the last round cannot be sold: say so. */
const kept = own => { if (own) toast(tr('Осталось с прошлого раунда, продать нельзя')); return !!own; };
/** READY: fill what is left open, then the next player plans (hotseat) or the round starts. */
function ready() {
  if (!me().buff) autoBuff(me());
  fillMissing(); wpick = -1; tone(990, 0.1, 'triangle', 0.2); events.push({ type: 'ready', k: state.planner });
  nextPlanner();
}
// drag a fighter onto a zone, click the map to aim a grenade
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function pick(ev, objs) {
  const r = canvas.getBoundingClientRect(); mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, cam); return ray.intersectObjects(objs, true)[0] || null;
}
let drag = null, downAt = null;
function startDrag(i, ev) { drag = { i, x: ev.clientX, y: ev.clientY, moved: false }; $('#nmarks').classList.add('drag'); const g = $('#ghost'); g.textContent = state.fighters[i].name; g.style.display = 'block'; moveGhost(ev); controls.enabled = false; }
function moveGhost(ev) {
  const g = $('#ghost'); g.style.left = ev.clientX + 'px'; g.style.top = ev.clientY + 'px';
  drag.ev = ev; drag.moved = drag.moved || Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 6;
  if (state.side === 'def') { drag.slot = drag.moved ? slotUnder(ev) : null; slotGfx.children.forEach((r, k) => r.scale.setScalar(slots[k] === drag.slot ? 1.6 : 1)); g.style.background = drag.slot ? '#3f9a4a' : 'var(--orange)'; return; }
  const h = under(ev) === canvas ? pick(ev, floorMeshes) : null, zn = h ? zoneAt(h.point.x, h.point.z) : null;
  for (const z of MAPDATA.zones) zoneMeshes[z.id].material.opacity = zn === z ? 0.75 : 0.45;
  g.style.background = zn ? zn.color : 'var(--blue)';
  drag.zone = zn;
}
/** The hiding place under the pointer: its figure or its tag on the screen, feet to head, else the one by that point of the floor. A figure seen from low down stands before floor many metres behind it. */
function slotUnder(e) {
  const on = under(e); if (on !== canvas && !(on && on.closest && on.closest('#nmarks'))) return null; const v = new THREE.Vector3(), k = THREE.MathUtils.clamp(cam.position.y / 95, 1, 1.5), to = (s, up) => { v.set(s.x, s.y + up, s.z).project(cam); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }; let best = null, bd = 1e9;
  cam.updateMatrixWorld(); for (const s of slots) { const a = to(s, 0), b = to(s, 1.9 * k); if (!a || !b) continue; const top = b.y - (slotGfx.children[slots.indexOf(s)].visible ? 26 : 0), y = Math.max(top, Math.min(a.y, e.clientY)), x = a.x + (b.x - a.x) * Math.max(0, Math.min(1, (a.y - y) / (a.y - b.y || 1))), d = Math.hypot(e.clientX - x, e.clientY - y); if (d < Math.max(e.pointerType === 'touch' ? 30 : 22, (a.y - b.y) * 0.3) && d < bd) { bd = d; best = s; } }
  if (best) return best; const h = pick(e, floorMeshes); return h ? slotAt(h.point) : null;
}
/** The green spot under a point of the floor (within 2.5 m), or null. */
function slotAt(p) {
  let best = null, bd = 2.5;
  for (const s of slots) { const d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(s.y - p.y); if (d < bd) { bd = d; best = s; } }
  return best;
}
/** The next fighter after the selected one who has no zone or spot yet (or simply the next one). */
function nextUnplaced() { const n = state.fighters.length; for (let k = 1; k <= n; k++) { const i = (sel + k) % n; if (!placed(state.fighters[i])) return i; } return (sel + 1) % n; }
function putOnSlot(i, s) {
  const was = state.fighters[i].slot; for (const f of state.fighters) if (f.slot === s.name) f.slot = was; // one fighter per spot: they change places
  state.fighters[i].slot = s.name; tone(700, 0.07, 'triangle', 0.15); events.push({ type: 'slot', f: i, slot: s.name });
}
// ---- Gear by hand: a weapon or a grenade dragged from one fighter to another, a grenade thrown at the map ----
let gear = null, aim = null, ptrDown = false; // gear: what is being dragged {kind 'w'|'u', k: player, i: fighter, t: kind of grenade}; aim: a fighter {k, i} whose grenade t waits for a point on the map
const under = e => document.elementFromPoint(e.clientX, e.clientY); // a finger keeps its first target, so ask the page what lies under it
/** The fight stands still, whoever stopped it. */
const stopped = () => !!state && state.phase === 'live' && state.paused !== null && state.paused !== undefined;
/** It stands still for the player at this device, so he may give orders. */
const paused = () => stopped() && (match.mode !== 'net' || state.paused === match.mine);
/** An order to one's own squad in the fight. Alone it is carried out at once; over the network both devices carry it out at the same step. */
function give(c) { if (match.mode !== 'net') return obey(state.planner, c); NET.order(c); return true; }
const aFighter = i => Number.isInteger(i) && i >= 0 && i < 5;
/** Carry out player k's order c in the fight. An order from the network may hold anything, so what makes no sense is dropped. */
function obey(k, c) {
  const p = match.players[k]; if (!c || state.phase !== 'live') return false; const u = aFighter(c.i) ? unitOf(k, c.i) : null, mineNow = k === state.planner;
  if (c.c === 'pause') { togglePause(k); return true; }
  if (c.c === 'call') { const x = (CALLS[p.side] || []).find(q => q[0] === c.type); if (!x || !callCaptain(p.side, c.type)) return false; if (mineNow) toast(tr`Колл: ${x[1]}`); buildUI(); return true; }
  if (c.c === 'throw') return !!u && NADES.includes(c.t) && !!c.at && [c.at.x, c.at.y, c.at.z].every(Number.isFinite) && throwAt(k, c.i, c.t, { x: c.at.x, y: c.at.y, z: c.at.z });
  if (!stopped() || state.paused !== k) return false; // the rest is for a pause of one's own
  if (c.c === 'nade') { const n = u && u.alive && NADES.includes(c.t) && nadeOf(u, c.t); if (!n || !c.at || ![c.at.x, c.at.y, c.at.z].every(Number.isFinite)) return false; const to = { x: c.at.x, y: c.at.y, z: c.at.z }, pin = c.from && [c.from.x, c.from.y, c.from.z].every(Number.isFinite) ? { x: c.from.x, y: c.from.y, z: c.from.z } : null, time = Number.isFinite(c.time) && c.time <= tune.nade_time_max ? c.time : null, q = liveNade(u, { ...n, target: to, pin, hand: true, time }); if (!q) return false; Object.assign(n, { target: to, pin, time, from: q.from, at: q.at, hand: true }); replanLive(match.players[u.owner]); if (mineNow) { drawOrders(); buildUI(); } return true; }
  if (c.c === 'swap') return aFighter(c.i) && aFighter(c.j) && (c.kind === 'w' || NADES.includes(c.t)) && swapGear(k, c.i, c.j, c.kind, c.t);
  if (c.c === 'spot') { const s = slots.find(q => q.name === c.v); if (!s || p.side !== 'def' || !u || !u.alive) return false; orderSpot(u, s); }
  else if (c.c === 'zone') { if (!MAPDATA.zones.some(z => z.id === c.v) || p.side !== 'atk' || !u || !u.alive) return false; orderZone(u, c.v); }
  else if (c.c === 'haz' && HAZARDS.some(q => q[0] === c.v)) p.haz = c.v;
  else if (c.c === 'stance' && u && typeof c.v === 'string') p.squad[c.i].stance = c.v; else if (c.c === 'order' && u && typeof c.v === 'string') p.squad[c.i].fall = c.v;
  else return false;
  reorder(p); if (mineNow) { drawOrders(); buildUI(); } return true;
}
/** Swap the weapons ('w') or the grenades of kind t ('u') of two fighters of one squad, with what was already paid for them. */
function swapGear(k, i, j, kind, t) {
  const p = match.players[k], a = p.squad[i], b = p.squad[j]; if (!a || !b || a === b) return false; const byHand = !!(a.byHand || b.byHand);
  const live = state.phase === 'live', ua = live && unitOf(k, i), ub = live && unitOf(k, j); if (live && !(stopped() && ua.alive && ub.alive)) return false;
  const sw = (x, y, key) => { [x[key], y[key]] = [y[key], x[key]]; };
  if (kind === 'w') {
    sw(a, b, 'weapon'); sw(a.own, b.own, 'weapon'); sw(a, b, 'gift');
    if (p.buff && BUFF(p.buff.id).weapon) p.buff.f = p.buff.f === i ? j : p.buff.f === j ? i : p.buff.f;
    if (live) { sw(ua, ub, 'primary'); sw(ua, ub, 'pistol'); for (const u of [ua, ub]) { u.burst = 0; u.fireCd = 0; Object.assign(u, buffMods(p, u.ref)); } }
  } else {
    if (live ? nadeOf(ub, t) : b.util[t]) { toast(tr`${b.name}: ${nadeOn(p.side, t).name.toLowerCase()} уже есть`); return false; }
    sw(a.util, b.util, t); sw(a.own.util, b.own.util, t); for (const f of [a, b]) if (f.nadeSet) f.nadeSet[t] = false; aimNades(a); aimNades(b);
    if (live) { const na = nadeOf(ua, t); ua.nades = ua.nades.filter(n => n !== na); ub.nades = [...ub.nades.filter(n => n.type !== t), na]; replanLive(p); }
  }
  if (!live) a.byHand = b.byHand = byHand;
  tone(740, 0.07, 'triangle', 0.15); events.push({ type: 'swap', kind, k, i, j }); return true;
}
const aimGfx = new THREE.Group(); scene3.add(aimGfx);
let aimAt = null; // the point under the pointer while a grenade is aimed, kept so the rings follow a running fighter
const aimUnit = () => { const g = gear && gear.moved && gear.kind === 'u' ? gear : aim, u = g && state.phase === 'live' && unitOf(g.k, g.i), n = u && u.alive && nadeOf(u, g.t); return n ? { u, n } : null; };
/** While a grenade is aimed in the fight: a lit circle as far as the fighter throws from where he stands now, and the ground it covers (red: out of range). */
function drawAim(at) {
  aimAt = at; for (const c of [...aimGfx.children]) { aimGfx.remove(c); if (c.geometry) { c.geometry.dispose(); c.material.dispose(); } }
  const a = aimUnit(); if (!a) return; const { u, n } = a, COL = NADE_COL[n.type];
  const R0 = nadeRange(n.type), ok = !at || Math.hypot(at.x - u.x, at.z - u.z) <= R0, put = (m, p, up) => { m.position.set(p.x, p.y + up, p.z); aimGfx.add(m); }, ring = (r, col, w, op, p) => put(ringMesh(r, col, w, op), p, 0.15);
  const disc = (r, col, op, p) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 72), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 4; put(m, p, 0.12); };
  disc(R0, COL, 0.13, u); ring(R0, COL, 0.55, 0.95, u); ring(0.9, 0xffffff, 0.2, 0.9, u);
  if (at) { const c = ok ? 0x6fe07a : 0xff4030; aimGfx.add(boomFrame(n.type, at)); if (!ok) disc(nadeSize(n.type), c, 0.18, at); ring(nadeSize(n.type), c, 0.25, 0.95, at); aimGfx.add(lineMesh([u, at], ok ? COL : c, true, 0.6)); }
}
const floorAt = e => { const h = under(e) === canvas && pick(e, floorMeshes); return h ? { x: h.point.x, y: groundY(h.point.x, h.point.z, h.point.y), z: h.point.z } : null; };
/** The pause button: over the network the other device stops at the same step. */
function askPause(k) { if (match.mode === 'net') { if (!stopped() || paused()) give({ c: 'pause' }); } else togglePause(k); }
/** A tactical pause: each side has pause_time seconds a round, spent in pieces. The fight stands still, orders and grenades do not. */
function togglePause(k) {
  if (!state || state.phase !== 'live') return;
  if (stopped()) { if (state.paused === k) resume(); return; }
  if (state.pauseLeft[k] < 0.05) { toast(tr('Пауза на этот раунд закончилась')); return; }
  if (match.mode === 'net' && k !== match.mine) { state.paused = k; toast(tr('Соперник взял паузу')); buildUI(); return; }
  const p = match.players[k]; state.paused = k; state.viewSide = state.side; state.planner = k; state.side = p.side; state.fighters = p.squad; if (!p.squad[sel] || !unitOf(k, sel).alive) sel = Math.max(0, p.squad.findIndex(f => unitOf(k, f.i).alive));
  events.push({ t: state.t, type: 'pause', k }); tone(440, 0.12, 'sine', 0.2); drawOrders(); buildUI();
}
function resume() {
  if (!paused()) { state.paused = null; buildUI(); return; }
  state.paused = null; state.planner = my().k; state.side = state.viewSide; state.fighters = my().squad; if (gear && gear.kind === 'w') gear = null; if (drag) { drag = null; $('#ghost').style.display = 'none'; controls.enabled = true; }
  overlay.visible = false; tone(620, 0.12, 'sine', 0.2); buildUI();
}
/** While the fight stands still the map shows where the squad is going, and the spots to choose from. */
function drawOrders() {
  overlay.visible = true; slotGfx.visible = true; drawSpots(); planGfx.visible = true; spawnSheet.visible = spawnLab.visible = false;
  for (const c of [...planGfx.children]) { planGfx.remove(c); c.geometry && c.geometry.dispose(); } lineMats.length = 0;
  for (const u of units) if (u.owner === state.paused && u.alive && u.path && u.pi < u.path.length) planGfx.add(bandMesh([{ x: u.x, y: u.y, z: u.z }, ...u.path.slice(u.pi)], u.color, { wide: lineWide(u.looks !== 'none'), off: lineOff[u.i] = (u.i - 2) * 0.3, slow: u.move === 'walk' ? Math.max(0, u.runLeft) : 1e9, op: u.i === sel ? 1 : 0.7 }));
  drawNades(liveList(), i => match.players[state.paused].squad[i]);
}
/** A new role, tactic or rule for fighters already on the move. */
function reorder(p) {
  for (const u of units) { if (u.owner !== p.k || !u.alive) continue;
    const L = legacy(u.ref, p); u.stance = u.ref.stance; u.fall = u.ref.fall; if (u.side === 'atk') u.haz = L.haz; u.glance = null; const was = u.role, looked = u.looks;
    for (const key of ['role', 'looks', 'peek', 'move', 'check', 'task', 'style', 'hear', 'hides']) u[key] = L[key];
    if (was !== u.role && u.side === 'atk') { u.pushing = false; u.killsSeen = u.kills; if (u.mode === 'follow' || u.mode === 'lurk') { u.mode = 'route'; u.creep = false; u.path = joinLine(u, u.zone).path; u.pi = 1; } u.lead = null; }
    if (u.pushing && u.side === 'atk') { u.move = 'run'; u.looks = 'none'; u.check = u.peek = false; }
    if (u.looks === 'none') u.checking = null;
    if (u.side === 'atk' && u.looks !== looked && u.mode === 'route' && !u.lead) { const q = joinLine(u, u.zone); if (q.path) { u.path = q.path; u.pi = 1; } } } // another tactic, another line
  replanLive(p);
}
function orderZone(u, z) {
  if (u.zone === z && u.mode === 'route') return; u.zone = u.ref.zone = z;
  if (bomb.defuser === u) { bomb.defuser = null; bomb.progress = 0; }
  const at = { x: u.x, y: u.y, z: u.z }, short = lineFrom(at, z, null), names = lookNames(u.looks, state.past, short), path = names.length ? lineFrom(at, z, names) : short;
  Object.assign(u, { path, pi: 1, runLeft: path.runLen, knifeLeft: path.runLen, mode: 'route', reached: false, defusing: false, crouch: false, checking: null });
}
/** Send a defender to a spot; the teammate who held it takes his. */
function orderSpot(u, s) {
  if (bomb.planter === u && !bomb.planted) { toast(tr`${u.name} идёт закладывать бомбу`); return; }
  const move = (d, name) => { d.slot = d.ref.slot = name; const t = slots.find(q => q.name === name); if (!t) return; d.mode = 'relocate'; d.retook = true; d.hidden = false; d.creep = false; setPath(d, { x: t.x, z: t.z }, t.y); };
  const mate = units.find(d => d !== u && d.owner === u.owner && d.alive && d.slot === s.name), old = u.slot; move(u, s.name); if (mate) { const free = old || (freeSlotNear(mate, mate) || {}).name; if (free) move(mate, free); }
  tone(700, 0.07, 'triangle', 0.15);
}
addEventListener('pointerdown', e => {
  ptrDown = true; if (!state) return;
  const pz = paused(), plan = state.phase === 'plan' && scene === 'plan'; if (!plan && scene !== 'play') return;
  const gd = e.target.closest && e.target.closest('[data-gdrag]');
  if (gd) { const [kind, k, i, t] = gd.dataset.gdrag.split(':'); gear = { kind, k: +k, i: +i, t, x: e.clientX, y: e.clientY, moved: false }; return; }
  if (!plan && e.target === canvas && e.button === 0) downAt = { x: e.clientX, y: e.clientY };
  if (!plan && !pz) return;
  const hd = (pz || planStep === 'plan') && e.target.closest && e.target.closest('[data-drag]'); if (hd && !(pz && !unitOf(state.paused, +hd.dataset.drag).alive)) { sel = +hd.dataset.drag; startDrag(sel, e); return; }
  if (plan && e.target === canvas && e.button === 0) {
    if (planStep === 'plan' && state.side === 'def') { const h = pick(e, units.map(u => u.view.hitbox)); if (h) { sel = units.indexOf(h.object.userData.unit); panelOpen = true; startDrag(sel, e); return; } }
    downAt = { x: e.clientX, y: e.clientY };
  }
});
/** The fighter's card under the pointer that can take what is being dragged. */
function dropCard(e) { const c = under(e), f = c && c.closest('[data-f]'); return f && +f.dataset.f !== gear.i && gear.k === state.planner && !f.classList.contains('dead') ? f : null; }
addEventListener('pointercancel', () => { ptrDown = false; gear = drag = downAt = null; $('#nmarks').classList.remove('drag'); $('#ghost').style.display = 'none'; controls.enabled = true; drawAim(null); });
addEventListener('pointermove', e => {
  if (drag) moveGhost(e);
  if (gear) {
    const g = $('#ghost'), p = match.players[gear.k], f = p.squad[gear.i], what = gear.kind === 'w' ? W(f.weapon) : f.util[gear.t] && nadeOn(p.side, gear.t);
    if (!gear.moved && what && Math.hypot(e.clientX - gear.x, e.clientY - gear.y) > 6 && (gear.kind === 'u' && state.phase === 'live' ? nadeOf(unitOf(gear.k, gear.i), gear.t) : state.phase === 'plan' || paused())) { gear.moved = true; aim = null; controls.enabled = false; g.innerHTML = `<span class="gthumb">${gear.kind === 'w' ? wImg(what) : nadeImg(gear.t)}</span>${esc(what.name)}`; g.style.background = '#6b6250'; g.style.display = 'flex'; }
    if (gear.moved) { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; const c = dropCard(e); document.querySelectorAll('#dock [data-f],#buy [data-f]').forEach(x => x.classList.toggle('drop', !!c && x.dataset.f === c.dataset.f)); if (gear.kind === 'u' && state.phase === 'live') drawAim(floorAt(e)); }
  } else if (aim) drawAim(floorAt(e));
});
addEventListener('pointerup', e => {
  ptrDown = false; if (!state) return;
  if (gear) {
    const g = gear, c = g.moved && dropCard(e), at = g.moved && g.kind === 'u' && state.phase === 'live' && floorAt(e);
    if (g.moved && g.kind === 'u' && state.phase === 'live' && !c && !at && under(e) === canvas) toast(tr('Сюда не бросить: выберите место на полу'));
    if (g.moved) { $('#ghost').style.display = 'none'; controls.enabled = true; suppressClick = true; setTimeout(() => suppressClick = false, 0); if (c) { if (state.phase === 'live' ? give({ c: 'swap', i: g.i, j: +c.dataset.f, kind: g.kind, t: g.t }) : swapGear(g.k, g.i, +c.dataset.f, g.kind, g.t)) { sel = +c.dataset.f; gunFor = -1; } } else if (at) handThrow(g.k, g.i, g.t, at); }
    else if (g.kind === 'u' && state.phase === 'live' && nadeOf(unitOf(g.k, g.i), g.t)) { aim = aimed(g.k, g.i, g.t) ? null : { k: g.k, i: g.i, t: g.t }; if (aim) toast(tr`${match.players[g.k].squad[g.i].name}, ${nadeOn(match.players[g.k].side, g.t).name.toLowerCase()}: ${TOUCH ? tr('нажмите') : tr('кликните')} точку на карте`); }
    gear = null; drawAim(null); if (g.moved || state.phase === 'live') { if (state.phase === 'plan') drawPlan(); buildUI(); } return;
  }
  if (aim && downAt && under(e) === canvas && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 8) { const at = floorAt(e); if (!at) toast(tr('Сюда не бросить: выберите место на полу')); else if (handThrow(aim.k, aim.i, aim.t, at)) aim = null; drawAim(null); downAt = null; buildUI(); return; }
  if (drag) {
    $('#nmarks').classList.remove('drag'); $('#ghost').style.display = 'none'; controls.enabled = true;
    if (paused()) { const u = unitOf(state.paused, drag.i); if (drag.zone) give({ c: 'zone', i: u.i, v: drag.zone.id }); if (drag.slot) give({ c: 'spot', i: u.i, v: drag.slot.name }); drag = null; drawOrders(); buildUI(); return; }
    if (drag.zone) { state.fighters[drag.i].zone = drag.zone.id; tone(700, 0.07, 'triangle', 0.15); events.push({ type: 'zone', f: drag.i, zone: drag.zone.id }); }
    if (drag.slot) putOnSlot(drag.i, drag.slot);
    for (const z of MAPDATA.zones) zoneMeshes[z.id].material.opacity = 0.45; slotGfx.children.forEach(r => r.scale.setScalar(1));
    drag = null; drawPlan(); buildUI(); return;
  }
  if (downAt && e.target === canvas && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6) {
    if (paused()) { const s = state.side === 'def' && slotUnder(e), u = unitOf(state.paused, sel); if (s && u.alive) give({ c: 'spot', i: u.i, v: s.name });
    } else if (scene === 'play') { /* a tap on the map in the fight does nothing */
    } else {
      const s = planStep === 'plan' && state.side === 'def' && slotUnder(e); // a tap on a figure: the selected fighter stands there
      if (s && !state.fighters.some(q => q.slot === s.name)) { putOnSlot(sel, s); sel = nextUnplaced(); drawPlan(); buildUI(); }
      else { const h = pick(e, units.map(u => u.view.hitbox)); if (h) { const i = units.indexOf(h.object.userData.unit); sel = i; drawPlan(); buildUI(); } else if (s) { sel = state.fighters.findIndex(q => q.slot === s.name); drawPlan(); buildUI(); } }
    }
  }
  downAt = null;
});

// ---- The club: the captain's player cards (players.js holds the rules) ------------------------------------------
let club = CARDS.openClub(store.get('club'), tune.card_start_coins);
const saveClub = () => store.set('club', JSON.stringify(club));
const clubView = { tab: 'mine', slot: 0, form: { name: tr('Дон Фернандо'), premier: '22000' }, ok: false, say: '', bad: false, code: '' };
/** A player's face: in the five the one his fighter has in the attack, on the shelf any of them, always the same for the same name. */
const cardFace = c => { const at = club.five.indexOf(c.id), k = CARDS.ALL.findIndex(q => q.id === c.id); return portraits[lookOf({ side: 'atk', i: at >= 0 ? at : k >= 0 ? k : c.name.length })] || ''; };
const playerCard = (c, tag = 'div', attrs = '', foot = '') => `<${tag} class="pcard t-${CARDS.tier(c)}" ${attrs}><span class="top"><b>${CARDS.rating(c)}</b><span class="pic" style="--img:${cardFace(c) ? `url(${cardFace(c)})` : 'none'}"></span></span><strong>${esc(c.name)}</strong>${numRow(c).replace(/div/g, 'span')}${c.who ? `<small>${esc(c.who)}</small>` : ''}${foot}</${tag}>`;
/** What the form would make now: a card, or what is wrong with it. */
function formCard() { const f = clubView.form, name = CARDS.cleanName(f.name), r = CARDS.readStats(f); return r.bad ? r : !name ? { bad: tr('Впишите имя') } : { card: { name, ...CARDS.fromStats(r.stats) } }; }
const previewHTML = () => { const q = formCard(); return q.card ? playerCard(q.card) : `<p class="bad">${esc(q.bad)}</p>`; };
function drawClub() {
  const v = clubView, five = CARDS.squad(club), box = $('#obox'), at = box.scrollTop, owned = [...club.mine, ...club.own.map(CARDS.byId)].sort((a, b) => CARDS.rating(b) - CARDS.rating(a)), tab = (id, n) => `<button data-club="tab:${id}" aria-pressed="${v.tab === id}">${n}</button>`;
  const lists = {
    mine: () => tr`<p>Нажмите карточку, и игрок сядет на место ${v.slot + 1}. Если он уже в составе, они поменяются местами.</p><div class="pgrid">${owned.map(c => { const k = club.five.indexOf(c.id); return `<div class="pcell">${playerCard(c, 'button', `data-club="put:${c.id}"`, k >= 0 ? tr`<em>в составе, ${k + 1}</em>` : '')}${/^my/.test(c.id) ? tr`<div class="row"><button data-club="code:${c.id}">Код</button><button data-club="drop:${c.id}">Удалить</button></div>` : ''}</div>`; }).join('')}</div>`,
    shop: () => tr`<p>Жетоны дают за матчи: победа ${tune.card_win}, ничья ${tune.card_draw}, поражение ${tune.card_loss}. За настоящие деньги ничего не продаётся.</p><div class="pgrid">${CARDS.ALL.filter(c => !club.own.includes(c.id)).sort((a, b) => CARDS.price(a) - CARDS.price(b)).map(c => tr`<div class="pcell">${playerCard(c)}<button data-club="buy:${c.id}" ${club.coins < CARDS.price(c) ? 'disabled' : ''}>Купить: ${CARDS.price(c)}</button></div>`).join('')}</div>`,
    make: () => tr`<div class="maker"><div class="fields"><label for="pc_name">Имя на карточке<input id="pc_name" maxlength="14" autocomplete="off" value="${esc(v.form.name || '')}"></label>${CARDS.FIELDS.map(([id, n, , , eg]) => `<label for="pc_${id}">${n}<input id="pc_${id}" inputmode="decimal" autocomplete="off" placeholder="${eg}" value="${esc(v.form[id] || '')}"></label>`).join('')}</div><div id="pcview">${previewHTML()}</div></div>
      <p>Цифры видны на <a href="https://csdb.gg/" target="_blank" rel="noopener">csdb.gg</a>, если у игрока в Steam открыты «сведения об играх». Пустое поле считается средним для его рейтинга. Реакцию никто не измеряет: здесь это оценка по рейтингу и K/D.</p>
      <label class="agree" for="pc_ok"><input type="checkbox" id="pc_ok" ${v.ok ? 'checked' : ''}> Это моя статистика, или игрок разрешил взять его данные</label>
      <div class="row"><button class="go" data-club="make" ${v.ok ? '' : 'disabled'}>Сделать карточку</button></div>
      <h3>Карточка друга по коду</h3><p>Друг делает карточку у себя, нажимает «Код» и присылает строку вам.</p><div class="row"><input id="pc_code" autocomplete="off" spellcheck="false" placeholder="DUST1.…" value="${esc(v.code)}"><button data-club="friend">Добавить</button></div>`,
  };
  box.innerHTML = tr`<div class="clubhead"><h1>Карточки игроков</h1><span class="coins"><b>${club.coins}</b> жетонов</span><button data-menu>В меню</button></div>
    <h2>Состав · рейтинг ${CARDS.mean(five)}</h2><div class="pfive">${five.map((c, i) => playerCard(c, 'button', `data-club="slot:${i}" aria-pressed="${v.slot === i}" style="--c:${FIGHTER_COL[i]}"`, tr`<em>боец ${i + 1}</em>`)).join('')}</div>
    <p class="say ${v.bad ? 'bad' : ''}" role="status">${esc(v.say)}</p>
    <div class="row tabs">${tab('mine', tr('Мои карточки'))}${tab('shop', tr('Купить'))}${tab('make', tr('Сделать по статистике'))}</div>${lists[v.tab]()}`;
  $('#overlay').className = 'club'; $('#overlay').hidden = false; box.scrollTop = at;
}
document.addEventListener('input', e => {
  const t = e.target, id = /^pc_(\w+)$/.exec(t.id || ''); if (!id) return;
  if (id[1] === 'ok') { clubView.ok = t.checked; $('[data-club=make]').disabled = !t.checked; } else if (id[1] === 'code') clubView.code = t.value; else { clubView.form[id[1]] = t.value; $('#pcview').innerHTML = previewHTML(); }
});
function clubClick(act) {
  const [a, id] = act.split(':'), v = clubView; let say = '', bad = false;
  if (a === 'open') { showStats(false); clearUnits(); clearReview(); for (const q of ['#ui', '#topbar', '#dock', '#buy', '#wpop', '#draft']) $(q).hidden = true; v.say = ''; return setScene('club'); }
  if (a === 'tab') v.tab = id;
  else if (a === 'slot') v.slot = +id;
  else if (a === 'put') { CARDS.put(club, v.slot, id); say = tr`Боец ${v.slot + 1}: ${CARDS.find(club, id).name}`; }
  else if (a === 'buy') { const c = CARDS.byId(id); if (CARDS.buy(club, id)) { say = tr`${c.name} ваш. Поставьте его в состав.`; v.tab = 'mine'; } }
  else if (a === 'drop') { say = tr`Карточка удалена: ${CARDS.find(club, id).name}`; CARDS.drop(club, id); }
  else if (a === 'code') { const code = CARDS.encode(CARDS.find(club, id)); if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {}); say = tr('Код карточки: ') + code; }
  else if (a === 'make' || a === 'friend') {
    const q = a === 'make' ? formCard() : { card: CARDS.decode(v.code), bad: tr('Код не подходит: скопируйте строку целиком') };
    if (a === 'make' && !v.ok) return;
    if (q.card) { const my = CARDS.add(club, q.card, a === 'make' ? 'stats' : 'friend'); if (!club.five.includes(my)) CARDS.put(club, v.slot, my); say = tr`${q.card.name} в составе, боец ${club.five.indexOf(my) + 1}`; if (a === 'make') { v.form = {}; v.ok = false; } else v.code = ''; v.tab = 'mine'; } else { say = q.bad; bad = true; }
  }
  v.say = say; v.bad = bad; tone(bad ? 160 : 700, 0.07, bad ? 'square' : 'triangle', 0.12); saveClub(); drawClub();
}
const wImg = wIcon; // flat silhouettes in every list (the person's ask, 2026-12-23); the big turning model stays in the shop
