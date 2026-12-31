// PROTOTYPE - NOT FOR PRODUCTION
// Check of the routes and of the plan of grenades (not part of the game): the attack walks its lines with nobody in the way.
// It must keep to the drawn line, and every grenade must go off within a second of the time written beside it.
// Usage: node tools/routes.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&lang=ru&fighters=old&scene=title'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 60000 });
  let bad = 0;
  for (const tempo of ['aggr', 'save']) {
    const r = await p.evaluate(tempo => {
      game.newMatch('bot', 'atk'); const q = me(); q.bank = 60000; q.squad.forEach(f => f.fall = tempo); q.past = [['N38', 'N12', 'N4']]; game.wheel(36); for (const f of q.squad) Object.assign(f.own, bare()); finishSpins(q); toShop(); q.squad.forEach(f => { f.weapon = 'rifle_a'; f.ammo = 60; f.secret = { gun: false, armor: false }; for (const t of ['smoke', 'flash']) if (!f.util[t]) tradeNade(q, f, t); });
      const aside = (l, u) => { let d = 99; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], w = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, k = Math.min(1, Math.max(0, ((u.x - a.x) * (b.x - a.x) + (u.z - a.z) * (b.z - a.z)) / w)); if (Math.min(Math.abs(u.y - a.y), Math.abs(u.y - b.y)) < 3) d = Math.min(d, Math.hypot(u.x - a.x - (b.x - a.x) * k, u.z - a.z - (b.z - a.z) * k)); } return d; }; // on the plan: a jump down is not a step aside
      const plan = planNades(q), lines = q.squad.map(f => planLine(q, f, f.zone)), short = q.squad.map(f => pathLen(lineFor(f.zone, f.i))); state.plantAt = 200; tune.round_time = 200; game.ready(); if (game.scene !== 'play') game.ready();
      for (const u of units) if (u.side === 'def') Object.assign(u, { x: -50, z: -50, slot: 'none', nades: [], hidden: false, retook: true, mode: 'hold' });
      const off = [0, 0, 0, 0, 0], reach = [0, 0, 0, 0, 0]; let n0 = events.length;
      for (let k = 0; k < 60 * 70 && game.scene === 'play'; k++) { game.step(1, false); for (const u of units) if (u.side === 'atk' && !u.reached && ['route', 'follow'].includes(u.mode) && u.odo > 8) { off[u.i] = Math.max(off[u.i], aside(lines[u.i], u)); reach[u.i] = state.t; } }
      const thrown = events.slice(n0).filter(e => e.type === 'throw');
      return { len: lines.map((l, i) => [+short[i].toFixed(0), +pathLen(l).toFixed(0)]), off: off.map(v => +v.toFixed(2)), reach: reach.map(v => +v.toFixed(1)), nades: plan.map(n => { const e = thrown.find(e => e.by === q.squad[n.i].name && e.nade === n.t); return [n.i, n.t, +n.at.toFixed(1), e ? +e.t.toFixed(1) : null]; }) };
    }, tempo);
    const late = r.nades.filter(n => n[3] === null || Math.abs(n[3] - n[2]) > 1); if (late.length || r.off.some(v => v > 1)) bad++;
    console.log(tempo, 'short/own line m', JSON.stringify(r.len), 'off the line m', JSON.stringify(r.off), 'at the plant s', JSON.stringify(r.reach), `grenades on time ${r.nades.length - late.length}/${r.nades.length}`, 'not:', JSON.stringify(late));
  }
  console.log(errs.join('\n') || 'no errors', bad ? 'FAILED' : 'PASSED'); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
