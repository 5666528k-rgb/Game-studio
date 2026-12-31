// PROTOTYPE - NOT FOR PRODUCTION
// Checks the slot machines (casino.js) with the game's own code: rules one by one, then how often things fall in many rounds.
// Usage: node tools/casino.js [rounds=20000]   - one line per check. Exit code 1 if a rule is broken.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&fighters=old&scene=title&lang=ru'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  const out = await p.evaluate(N => {
    const res = [], ok = (name, on, say = '') => res.push(`${on ? 'ok  ' : 'FAIL'} ${name}${say ? ': ' + say : ''}`);
    game.newMatch('hotseat', 'atk'); const P = match.players[0], D = match.players[1];
    /** Stop the drums of the machine in front on these symbols: drawFrom is asked once for each drum first. */
    const real = drawFrom; const force = syms => { const q = [...syms]; drawFrom = (pl, t) => q.length && q[0] in t ? q.shift() : real(pl, t); };
    const spun = (pl, syms) => { force(syms); const r = spin(pl); drawFrom = real; return r; };
    const all3 = (pl, sym) => { const m = machineOf(pl), S = SLOTS[m.kind], old = { ...S }; for (const k in S) S[k] = k === sym ? 100 : 0; spin(pl); Object.assign(S, old); };
    const fresh = (pl, bank = 20) => { startSpins(pl); pl.bank = bank; return machineOf(pl); };
    let m = fresh(P); spin(P); ok('first spin is free', P.bank === 20); spin(P); ok('the next one costs a coin', P.bank === 19);
    const was = m.reels[1]; holdDrum(P, 1); holdDrum(P, 2); ok('no third held drum', !holdDrum(P, 0)); ok('two held and a spin cost 3', spinCost(m) === 3); spin(P); ok('a held drum stays', m.reels[1] === was && P.bank === 16);
    P.bank = 0; ok('no coins, no spin', !spin(P));
    fresh(P); all3(P, 'coin'); ok('three coins give a coin', P.bank === 21); fresh(P); all3(P, 'spin'); ok('three spins give a free one', machineOf(P).free === 1 && spinCost(machineOf(P)) === 0);
    fresh(P); all3(P, 'rifle_a'); ok('three guns alike', P.squad.every(f => f.weapon === 'rifle_a')); spin(P); let lucky = true; while (nextMachine(P)) { spin(P); lucky = lucky && new Set(machineOf(P).reels.map(r => r.sym)).size === 1; } ok('then three in a row on every next machine, though the guns were spun again', lucky);
    fresh(P); all3(P, 'sniper'); ok('three M24 give +20% aim to all', P.squad.every(f => Math.abs(buffMods(P, f).aimK / CARDS.mods(f.card, tune).aimK - 1.2) < 1e-9)); startSpins(P); ok('only for one round', !P.spin.prize);
    m = fresh(P); m.reels = ['rifle_b', 'joker', 'rifle_b'].map(s => drum(P, 'gun', s)); ok('a joker is the third of two alike', threeOf(m) === 'rifle_b'); m.reels[0] = drum(P, 'gun', 'smg'); ok('but not of two different', threeOf(m) === null); ok('a joker alone still gives a thing', !!W(m.reels[1].item));
    for (const pl of [P, D]) { fresh(pl); all3(pl, 'joker'); const f = pl.squad[3]; nextMachine(pl); const j = machineOf(pl).kind; spin(pl); ok(`${pl.side}: three jokers bring a fourth with a machine of his own`, pl.squad.length === 4 && j === 'joker' && !!(pl.side === 'atk' ? f.zone : f.slot) && f.weapon === machineOf(pl).reels[0].item); startSpins(pl); ok(`${pl.side}: he stays one round`, pl.squad.length === 3); }
    fresh(P); Object.assign(P.squad[0].own, { weapon: 'aug', ammo: 40, cond: 'new', armor: 2, pts: 80 }); all3(P, 'smg'); ok('a survivor keeps the dearer gun', P.squad[0].weapon === 'aug' && P.squad[0].ammo === 40 && P.squad[1].weapon === 'smg');
    for (const kind of ['gun', 'armor', 'zone', 'nade']) ok(kind + ' odds add up to 100', Math.abs(Object.values(SLOTS[kind]).reduce((a, n) => a + n, 0) - 100) < 1e-9);
    // out of ammo: the pistol comes out and shoots on
    P.squad.forEach(f => Object.assign(f, bare(), { own: bare() })); game.newMatch('bot', 'atk'); match.players[0].spin.done = true; Object.assign(match.players[0].squad[0], { weapon: 'rifle_a', ammo: 1, zone: 'mid' }); match.players[0].squad.forEach(f => f.zone = 'mid'); game.ready(); const u = units.find(u => u.ref === match.players[0].squad[0]); u.mag = u.stock = 0; startReload(u); ok('an empty gun is dropped for M9', weaponOf(u).id === STARTER && rounds(u) > 0 && u.ref.weapon === STARTER);
    // how often, free spins only
    game.newMatch('hotseat', 'atk'); const n = { four: 0, chain: 0, prize: 0, m24: 0, drums: 0, coin: 0 }; for (let i = 0; i < N; i++) { match.round = i; match.seed = 1 + i * 13; const pl = match.players[0]; startSpins(pl); do { spin(pl); const q = machineOf(pl); if (q.kind === 'gun') { n.drums += 3; n.m24 += q.reels.filter(r => r.item === 'sniper').length; } if (q.win === 'coin') n.coin++; } while (nextMachine(pl)); n.four += pl.spin.extra; n.chain += pl.spin.lucky; n.prize += pl.spin.prize; }
    res.push(`in ${N} attack rounds with free spins only: fourth fighter ${(n.four / N * 100).toFixed(2)}%, three things in a row ${(n.chain / N * 100).toFixed(1)}%, three M24 ${(n.prize / N * 100).toFixed(3)}%, M24 ${(n.m24 / n.drums * 100).toFixed(2)}% of drums, three coins ${(n.coin / N * 100).toFixed(2)}%`);
    return res;
  }, +process.argv[2] || 20000);
  console.log([...out, ...errs.map(e => 'FAIL page error: ' + e)].join('\n')); await b.close(); process.exit(errs.length || out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
