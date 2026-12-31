// PROTOTYPE - NOT FOR PRODUCTION
// The dossier on the rival: round by round, only what the player's own fighters saw or heard in the fight
// (lines, places, guns, who fired), never his plan, his bank or his cards. Loads before the game and reads the
// game's own things (match, slots, routeFor, radar ...) when a function runs. It only looks: the round is the same without it.
'use strict';
const DOSSIER = { open: false };
/** The line a place lies on, by the nearest of the three routes; near the bomb it is the plant. */
function lineOf(p) {
  if (farFrom(p, bomb) < tune.dossier_plant) return 'plant'; let best = null, bd = 1e9;
  for (const z of MAPDATA.zones) { const path = routeFor({ zone: z.id }, 2); for (let i = 1; i < path.length; i++) { if (Math.abs(path[i].y - p.y) > 2.5 && Math.abs(path[i - 1].y - p.y) > 2.5) continue; const d = segPointDist(path[i - 1], path[i], p); if (d < bd) { bd = d; best = z.id; } } }
  return best || 'plant';
}
const lineName = id => id === 'plant' ? tr('Плент') : MAPDATA.zones.find(z => z.id === id).name;
/** One of the side's fighters sees (or hears) enemy e now: note the first place, the last one and the gun. */
function dossierNote(side, e, heard) {
  const m = (state.dossier ||= { atk: new Map(), def: new Map() })[side]; let k = m.get(e.id); if (!k) m.set(e.id, k = { i: e.i, name: e.name, seen: false, first: null, last: null, guns: [], kills: 0 });
  if (heard) { if (!k.seen && !k.first) k.first = { x: e.x, y: e.y, z: e.z }; return; }
  if (!k.seen) { k.seen = true; k.first = { x: e.x, y: e.y, z: e.z }; } k.last = { x: e.x, y: e.y, z: e.z }; const g = weaponOf(e).id; if (!k.guns.includes(g)) k.guns.push(g);
}
/** The round is over: put what each player learnt into his dossier. */
function dossierSettle(winner) {
  const D = state.dossier || { atk: new Map(), def: new Map() };
  for (const p of match.players) { const foe = foeOf(p), list = [...D[p.side].values()].sort((a, b) => a.i - b.i);
    for (const k of list) { k.line = lineOf(k.first); k.place = placeName(k.first); const u = units.find(u => u.owner === foe.k && u.i === k.i); k.kills = u ? u.kills : 0; }
    (p.dossier ||= []).unshift({ round: match.round, side: foe.side, won: winner === p.side, title: state.result.title, hand: [...foe.hand], list }); }
}
const tally = a => Object.entries(a.reduce((m, k) => { m[k] = (m[k] || 0) + 1; return m; }, {})).sort((x, y) => y[1] - x[1]);
/** The rival's habits on the side he plays now, in one or two short sentences. */
function dossierSum(p) {
  const foe = foeOf(p), rounds = (p.dossier || []).filter(r => r.side === foe.side), seen = rounds.flatMap(r => r.list.filter(k => k.seen)), out = [];
  if (!rounds.length) return tr`За ${foe.side === 'atk' ? tr('атаку') : tr('защиту')} соперник ещё не играл. После раунда здесь появится, где его заметили ваши бойцы.`;
  if (!seen.length) return tr('Ваши бойцы пока никого не увидели.');
  const guns = tally(seen.flatMap(k => k.guns.slice(0, 1))).slice(0, 3).map(([id, n]) => `${W(id).name} ×${n}`).join(', ');
  if (foe.side === 'atk') out.push(tr('Где встречали его бойцов: ') + tally(seen.map(k => k.line)).map(([id, n]) => `${lineName(id)} ×${n}`).join(', '));
  else out.push(tr('Чаще всего стоял: ') + tally(seen.map(k => k.place)).slice(0, 4).map(([n, c]) => `${n} ×${c}`).join(', '));
  out.push(tr('Оружие: ') + guns); return out.join('. ') + '.';
}
/** Three small cards in a row; mine: the one the player himself took. */
const miniCards = (ids, mine) => `<span class="dcards">${ids.map(id => `<span class="bchip k-${BUFF(id).kind}" title="${esc(BUFF(id).name + ': ' + buffText(BUFF(id)))}"><img src="${cardArt(id)}" alt="${esc(BUFF(id).name)}">${id === mine ? tr('<i>вы</i>') : ''}</span>`).join('')}</span>`;
/** Open or close the dossier (from the cards, the purchase and the plan). */
function showDossier(on) { if (on && (!match || !state || scene !== 'plan')) return; DOSSIER.open = on; $('#dossier').hidden = !on; if (on) drawDossier(); }
function drawDossier() {
  const p = me(), foe = foeOf(p), list = p.dossier || [], taken = p.buff && p.buff.id;
  $('#dossier').innerHTML = tr`<div class="sbox"><button class="dx" data-dossier aria-label="Закрыть">✕</button><h2>Досье на соперника</h2><p class="dsum">${esc(dossierSum(p))}</p>
    <div class="dnow">${miniCards(p.hand, taken)}<span>${taken ? tr('Одну из этих трёх карт в этом раунде взял и соперник. Какую, не видно.') : tr('Соперник выбирает из этих же трёх карт. Что он взял, не видно.')}</span></div>
    ${list.length ? tr`<div class="dgrid"><figure><canvas id="dmap"></canvas><figcaption>Где его видели за ${foe.side === 'atk' ? tr('атаку') : tr('защиту')}: ярче последние раунды, пустой круг — только слышали</figcaption></figure><ol>${list.map(r => { const seen = r.list.filter(k => k.seen), heard = r.list.length - seen.length, lines = tally(seen.map(k => k.line));
      return tr`<li><b class="dr">Раунд ${r.round + 1}</b> <span class="${r.side}">${r.side === 'atk' ? tr('он атаковал') : tr('он защищался')}</span>, ${r.won ? tr('<em class="ok">выиграли вы</em>') : tr('<em class="no">выиграл он</em>')}${r.side === 'atk' && lines.length ? `<div class="dl">${lines.map(([id, n]) => `<span style="--zc:${id === 'plant' ? '#e5302a' : MAPDATA.zones.find(z => z.id === id).color}">${lineName(id)} ${n}</span>`).join('')}</div>` : ''}
        ${seen.length ? `<ul>${seen.map(k => `<li><b>${esc(k.name)}</b> ${esc(k.place)}, ${k.guns.map(g => esc(W(g).name)).join(', ')}${k.kills ? tr`, убил ${k.kills}` : ''}</li>`).join('')}</ul>` : ''}<small>${heard ? tr`Только слышали: ${heard}. ` : ''}${5 - r.list.length ? tr`Не заметили: ${5 - r.list.length}. ` : ''}Выбирал карту из: ${miniCards(r.hand)}</small></li>`; }).join('')}</ol></div>` : ''}</div>`;
  dossierMap(p);
}
/** The small map: a dot where each enemy was first met, over the radar's picture. */
function dossierMap(p) {
  const cv = $('#dmap'); if (!cv || !radar.base) return; const css = cv.clientWidth || 200, dpr = Math.min(devicePixelRatio, 2), k = css * dpr / radar.W; cv.width = css * dpr; cv.height = radar.D * k; cv.style.height = cv.height / dpr + 'px';
  const x = cv.getContext('2d'), foe = foeOf(p); if (nearZ() < 0) { x.translate(cv.width, cv.height); x.rotate(Math.PI); } x.drawImage(radar.base, 0, 0, cv.width, cv.height); x.fillStyle = '#ff3030'; x.fillRect(bomb.x * k - 3 * dpr, bomb.z * k - 3 * dpr, 6 * dpr, 6 * dpr);
  const rounds = (p.dossier || []).filter(r => r.side === foe.side); [...rounds].reverse().forEach((r, n) => { const age = rounds.length - 1 - n; x.globalAlpha = Math.max(0.25, 1 - age * 0.22);
    for (const q of r.list) { x.beginPath(); x.arc(q.first.x * k, q.first.z * k, 4.2 * dpr, 0, 7); x.lineWidth = 1.6 * dpr; if (q.seen) { x.fillStyle = foe.side === 'atk' ? '#5aa0ff' : '#ff8a2a'; x.fill(); x.strokeStyle = '#120c07'; } else x.strokeStyle = foe.side === 'atk' ? '#5aa0ff' : '#ff8a2a'; x.stroke(); } }); x.globalAlpha = 1;
}
