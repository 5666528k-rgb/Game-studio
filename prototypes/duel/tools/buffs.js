// PROTOTYPE - NOT FOR PRODUCTION
// Balance run for the buff cards (not part of the game): the same bot rounds with one card and without any, no drawing.
// Usage: node tools/buffs.js [rounds=150] [bank=12000] [id,id…] [times=1] [tuning=value]  — times: the same card taken that many times (for those that add up); prints how many points of round win rate each card is worth to its owner.
// Money cards show only what they buy in that one round; what they are worth over a match is not measured here.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&scene=title';
(async () => {
  const N = +process.argv[2] || 150, bank = +process.argv[3] || 12000, set = process.argv[6], only = process.argv[4] && process.argv[4].split(','), times = +process.argv[5] || 1;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log('error', e.message));
  await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  const run = (id, side) => p.evaluate(([id, side, N, bank, times]) => {
    let wins = 0;
    for (let n = 0; n < N; n++) {
      newMatch('bot', side, 5000 + n * 17); match.round = 2;
      const [own, foe] = match.players; own.human = false; own.bank = foe.bank = bank;
      for (const q of match.players) { q.hand = []; q.buff = { id: 'none', f: null }; }
      const none = { id: 'none', name: '', lasts: 'round', text: '' }; if (!BUFF('none')) BUFFS.push(none);
      for (let c = 0; id && c < times; c++) { own.buff = null; own.hand = [id]; takeBuff(own, id, BUFF(id).pick ? buffTarget(own, BUFF(id)) : null); }
      for (const q of match.players) botPlan(q);
      if (id === 'killer') { const k = Object.values(own.killer)[0]; k.points = times; k.cards = 1; } // a killer or a support seen after that many kills or deaths
      if (id === 'support') { const i = Object.keys(own.support)[0]; own.support[i] = 1; own.stats[i].deaths = times; }
      goPlay(); events.length = 0; let k = 0; while (scene === 'play' && k++ < 4000) simStep(1 / 60);
      if (state.result.winner === side) wins++;
    }
    return wins / N * 100;
  }, [id, side, N, bank, times]);
  if (set) await p.evaluate(t => { const [k, v] = t.split('='); CONFIG[k].value = +v; }, set); // e.g. buff_support_react=0.03
  const base = { atk: await run(null, 'atk'), def: await run(null, 'def') };
  console.log(`no card: attack ${base.atk.toFixed(0)}%, defence ${base.def.toFixed(0)}% (${N} rounds each, bank ${bank})`);
  const ids = await p.evaluate(() => BUFFS.filter(b => b.id !== 'none').map(b => [b.id, b.side || '']));
  for (const [id, side] of ids) {
    if (only && !only.includes(id)) continue;
    const out = []; for (const s of ['atk', 'def']) out.push(side && side !== s ? '   —' : (d => (d >= 0 ? '+' : '') + d.toFixed(0))(await run(id, s) - base[s]).padStart(4));
    console.log(id.padEnd(9), 'attack', out[0], ' defence', out[1]);
  }
  await b.close();
})();
