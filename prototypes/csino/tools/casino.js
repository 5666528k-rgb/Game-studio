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
    /** Stop the drums of the machine in front on these symbols. */
    const realRoll = rollReels, spun = (pl, syms) => { rollReels = () => syms; const r = spin(pl); rollReels = realRoll; return r; };
    const all3 = (pl, sym) => { const m = machineOf(pl), S = SLOTS[m.kind], old = { ...S }; for (const k in S) S[k] = k === sym ? 100 : 0; const odds = SLOTS.odds; SLOTS.odds = {}; spin(pl); SLOTS.odds = odds; Object.assign(S, old); };
    const fresh = (pl, bank = 20) => { startSpins(pl); pl.bank = bank; return machineOf(pl); };
    let m = fresh(P); spin(P); ok('first spin is free', P.bank === 20); spin(P); ok('the next one costs a coin', P.bank === 19);
    const was = m.reels[1]; holdDrum(P, 1); holdDrum(P, 2); ok('no third held drum', !holdDrum(P, 0)); ok('two held and a spin cost 3', spinCost(m) === 3); spin(P); ok('a held drum stays', m.reels[1] === was && P.bank === 16);
    spin(P); ok('it stays held on the next spin too, a coin each', m.reels[1] === was && m.held[1] && P.bank === 13); holdDrum(P, 1); ok('until it is let go', !m.held[1] && spinCost(m) === 2);
    P.bank = 0; ok('no coins, no spin', !spin(P));
    ok('no coin and no spin on any drum', ['gun', 'armor', 'zone'].every(k => !('coin' in SLOTS[k]) && !('spin' in SLOTS[k])));
    fresh(P); all3(P, 'rifle_a'); ok('three guns alike', P.squad.every(f => f.weapon === 'rifle_a')); spin(P); let lucky = true; while (nextMachine(P)) { spin(P); lucky = lucky && new Set(machineOf(P).reels.map(r => r.sym)).size === 1; } ok('then three in a row on every next machine, though the guns were spun again', lucky);
    fresh(P); all3(P, 'sniper'); ok('three M24 give +20% aim to all', P.squad.every(f => Math.abs(buffMods(P, f).aimK / CARDS.mods(f.card, tune).aimK - 1.2) < 1e-9)); startSpins(P); ok('only for one round', !P.spin.prize);
    m = fresh(P); m.reels = ['rifle_b', 'joker', 'rifle_b'].map(s => drum(P, 'gun', s)); ok('a joker is the third of two alike', threeOf(m) === 'rifle_b'); m.reels[0] = drum(P, 'gun', 'smg'); ok('but not of two different', threeOf(m) === null); ok('a joker alone still gives a thing', !!W(m.reels[1].item));
    // the drums are real strips, and the table beside the machine counts them
    ok('one M24 on the drum', stripOf('gun').filter(s => s === 'sniper').length === 1); ok('more pistols than any other gun', Object.entries(SLOTS.gun).every(([k, n]) => k === 'p_heavy' || n < SLOTS.gun.p_heavy));
    m = fresh(P, 1e6); const say = chance3(m, 'p_heavy'); let hit = 0; const T = 60000; for (let i = 0; i < T; i++) { spin(P); P.bank = 1e6; if (threeOf(m) === 'p_heavy') hit++; } ok('the table tells the true chance', Math.abs(hit / T - say) < 4 * Math.sqrt(say / T), `${(say * 100).toFixed(2)}% said, ${(hit / T * 100).toFixed(2)}% fell`);
    { const n = {}, T2 = 400000, S = SLOTS.odds; m = fresh(P, 1e6); for (let i = 0; i < T2; i++) { const k = threeSyms(rollReels(P, m)); if (k) n[k] = (n[k] || 0) + 1; }
      for (const k in SLOTS.gun) { const c = chance3(m, k), want = c * T2; ok(`three ${k}: 1 in ${Math.round(1 / c)}${S[k] ? ', asked for 1 in ' + S[k] : ''}`, Math.abs((n[k] || 0) - want) < 4 * Math.sqrt(want) && (!S[k] || Math.abs(1 / c - S[k]) < 1e-6), `fell 1 in ${Math.round(T2 / (n[k] || 1))}`); } }
    m.reels = ['rifle_b', 'rifle_b', 'smg'].map(s => drum(P, 'gun', s)); m.held = [true, true, false]; ok('and counts the held drums', Math.abs(chance3(m, 'rifle_b') - (SLOTS.gun.rifle_b + SLOTS.gun.joker) / stripOf('gun').length) < 1e-9 && chance3(m, 'smg') === 0);
    // secrets
    m = fresh(P); spun(P, ['joker', 'smg', 'rifle_a']); const f0 = P.squad[0], html = () => spinHTML(P); ok('what lies under a joker is told nowhere', f0.secret.gun && !html().split('class="who')[1].includes(W(f0.weapon).name + ',') && !shopHTML(P).split('class="col')[1].includes(W(f0.weapon).name)); 
    reveal(P); ok('the plan opens every joker', !P.squad.some(f => f.secret));
    fresh(P); spun(P, ['joker', 'smg', 'smg']); ok('but it is told when it made three in a row', !P.squad[0].secret.gun && P.squad[0].weapon === 'smg');
    // the shop
    fresh(P, 5); finishSpins(P); P.bank = 5; const s0 = P.squad[0]; tradeNade(P, s0, 'smoke'); ok('a grenade costs its price', P.bank === 5 - NADE('smoke').price && s0.util.smoke); tradeNade(P, s0, 'smoke'); ok('and can be given back', P.bank === 5 && !s0.util.smoke); P.bank = 0; ok('no coins, no grenade', tradeNade(P, s0, 'smoke') === false && !s0.util.smoke);
    // where the attackers come in
    let inside = true; for (let i = 0; i < 200; i++) { match.round = i; fresh(P); finishSpins(P); for (const f of P.squad) { inside = inside && !!f.spawn && walkable(cellIdx(f.spawn.x, f.spawn.z)); } } match.round = 1; ok('everybody comes in on open ground', inside);
    for (const pl of [P, D]) { fresh(pl); all3(pl, 'joker'); const f = pl.squad[3]; nextMachine(pl); const j = machineOf(pl).kind; spin(pl); ok(`${pl.side}: three jokers bring a fourth with a machine of his own`, pl.squad.length === 4 && f.name === 'Джокер' && j === 'joker' && !!(pl.side === 'atk' ? f.zone : f.slot) && f.weapon === machineOf(pl).reels[0].item); startSpins(pl); ok(`${pl.side}: he stays one round`, pl.squad.length === 3); }
    fresh(P); Object.assign(P.squad[0].own, { weapon: 'aug', ammo: 40, cond: 'new', armor: 2, pts: 80 }); all3(P, 'smg'); ok('a survivor keeps the dearer gun', P.squad[0].weapon === 'aug' && P.squad[0].ammo === 40 && P.squad[1].weapon === 'smg');
    // the roulette
    game.newMatch('hotseat', 'atk'); const [A, B] = match.players; A.bank = B.bank = 20; placeBet(A, 'n17'); placeBet(A, 'red'); placeBet(B, 'd2'); placeBet(B, 'black'); ok('a bet costs a coin', A.bank === 18 && B.bank === 18); state.wheel.num = 17; settleWheel(); ok('17 pays 35, 2 and 1 to one, and the bet comes back', A.bank === 18 + 36 && B.bank === 18 + 3 + 2 || A.bank === tune.max_bank && B.bank === 23, `${A.bank} and ${B.bank}`); ok('17 seconds to the bomb', state.plantAt === 17);
    game.newMatch('hotseat', 'atk'); { const Q = match.players[0]; Q.bank = 20; for (const id of ['red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'c1']) placeBet(Q, id); state.wheel.num = 0; settleWheel(); ok('zero takes every bet but its own', Q.bank === 12); }
    let nums = new Set(); for (let i = 0; i < 800; i++) { match.round = i; newWheel(); nums.add(state.wheel.num); } ok('all 37 numbers come up', nums.size === 37 && Math.min(...nums) === 0 && Math.max(...nums) === 36);
    // out of ammo: the pistol comes out and shoots on
    game.newMatch('bot', 'atk'); game.machines(); const F = match.players[0].squad; Object.assign(F[0], { weapon: 'rifle_a', ammo: 1 }); game.ready(); if (game.scene !== 'play') game.ready(); const u = units.find(u => u.ref === F[0]); u.mag = u.stock = 0; startReload(u); ok('an empty gun is dropped for M9', weaponOf(u).id === STARTER && rounds(u) > 0 && u.ref.weapon === STARTER);
    // the tempo in the fight: a press over the card, for one fighter
    { const u = units.find(u => u.owner === 0 && u.alive), mate = units.find(m => m.owner === 0 && m !== u && m.alive), was = [u.fall, mate.fall], b = document.querySelector(`#avatars [data-tempo="0:${u.i}"]`); b.click(); ok('a press in the fight turns one fighter to the other tempo', u.fall !== was[0] && u.move === (u.fall === 'save' ? 'walk' : 'run') && mate.fall === was[1]); game.step(60, false); document.querySelector(`#avatars [data-tempo="0:${u.i}"]`).click(); ok('and back', u.fall === was[0]); ok('no pause, no speed, no calls', !document.querySelector('[data-pause],[data-speed],[data-call]')); }
    // how often, free spins only
    game.newMatch('hotseat', 'atk'); const n = { four: 0, chain: 0, prize: 0, m24: 0, drums: 0 }; for (let i = 0; i < N; i++) { match.round = i; match.seed = 1 + i * 13; const pl = match.players[0]; startSpins(pl); do { spin(pl); const q = machineOf(pl); if (q.kind === 'gun') { n.drums += 3; n.m24 += q.reels.filter(r => r.item === 'sniper').length; } } while (nextMachine(pl)); n.four += pl.spin.extra; n.chain += pl.spin.lucky; n.prize += pl.spin.prize; }
    res.push(`in ${N} attack rounds with free spins only: fourth fighter ${(n.four / N * 100).toFixed(2)}%, three things in a row ${(n.chain / N * 100).toFixed(1)}%, three M24 ${(n.prize / N * 100).toFixed(3)}%, M24 ${(n.m24 / n.drums * 100).toFixed(2)}% of drums`);
    return res;
  }, +process.argv[2] || 20000);
  console.log([...out, ...errs.map(e => 'FAIL page error: ' + e)].join('\n')); await b.close(); process.exit(errs.length || out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
