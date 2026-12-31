// PROTOTYPE - NOT FOR PRODUCTION
// Balance run (not part of the game): whole bot-vs-bot matches in headless Chromium, no drawing.
// Usage: node tools/batch.js [matches=10] [first=0] [--full]  — prints one line; --full adds how rounds ended, where fighters died and every score. Run several at once, each with its own first match.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&scene=title';
(async () => {
  const N = +process.argv[2] || 10, from = +process.argv[3] || 0;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  const res = await p.evaluate(async ({ N, from }) => {
    const out = { rounds: 0, atkWins: 0, seconds: 0, byHow: {}, deaths: {}, matches: [] };
    for (let m = from; m < from + N; m++) {
      CONFIG.seed = 1000 + m * 31; game.newMatch('bot', m % 2 ? 'def' : 'atk');
      for (let r = 0; r < 30 && !game.match.over; r++) {
        if (r) game.next();
        game.match.players[0].human = false; game.wheel(); const guns = new Map(game.match.players.flatMap(q => q.squad.map(f => [f, f.weapon]))); if (game.scene !== 'play') game.ready(); // player 1 is a bot too: both plan at once after the roulette
        let k = 0; while (game.scene === 'play' && k++ < 4000) game.step(30, false);
        const st = game.state.result; out.rounds++; const w = st.winner === 'atk' ? 1 : 0, add = (g, k, v = w) => { const q = (out[g] = out[g] || {})[k] = (out[g] || {})[k] || [0, 0]; q[0] += v; q[1]++; }; add('byNumber', Math.floor(state.plantAt / 9) * 9); for (const q of game.match.players) { add('coins', q.side, q.bank); add('fourth', q.side, q.squad.length > 3 ? 1 : 0); for (const f of q.squad) { add('order', q.side + ' ' + f.fall); add('gun', guns.get(f)); } } out.seconds += game.state.t; for (const u of units) if (!u.alive) { const k = u.side === 'def' ? 'def ' + (u.slot || '') : 'atk ' + u.zone; out.deaths[k] = (out.deaths[k] || 0) + 1; } if (st.winner === 'atk') out.atkWins++; out.byHow[st.title] = (out.byHow[st.title] || 0) + 1;
      }
      out.matches.push(game.match.players.map(q => q.score).join(':'));
    }
    return out;
  }, { N, from });
  if (process.argv.includes('--full')) console.log(JSON.stringify(res));
  console.log(`${N} matches, ${res.rounds} rounds, ${(res.seconds / res.rounds).toFixed(0)} s a round, atk win rate ${(res.atkWins / res.rounds * 100).toFixed(1)}%`);
  console.log(errs.join('\n') || 'no errors'); await b.close();
})();
