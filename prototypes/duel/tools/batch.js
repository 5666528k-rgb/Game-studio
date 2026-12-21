// PROTOTYPE - NOT FOR PRODUCTION
// Balance run (not part of the game): whole bot-vs-bot matches in headless Chromium, no drawing.
// Usage: node tools/batch.js [matches=10]  — prints the attack's round win rate and match lengths.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&scene=title';
(async () => {
  const N = +process.argv[2] || 10;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  const res = await p.evaluate(async N => {
    const out = { rounds: 0, atkWins: 0, byHow: {}, matches: [] };
    for (let m = 0; m < N; m++) {
      CONFIG.seed = 1000 + m * 31; game.newMatch('bot', m % 2 ? 'def' : 'atk'); // player 1 is a bot too: both plan at once
      for (let r = 0; r < 30 && !game.match.over; r++) {
        if (r) { game.match.players[0].human = false; game.next(); }
        else { game.match.players[0].human = false; game.ready(); }
        let k = 0; while (game.scene === 'play' && k++ < 4000) game.step(30, false);
        const st = game.state.result; out.rounds++; if (st.winner === 'atk') out.atkWins++; out.byHow[st.title] = (out.byHow[st.title] || 0) + 1;
      }
      out.matches.push(game.match.players.map(q => q.score).join(':'));
    }
    return out;
  }, N);
  console.log(JSON.stringify(res, null, 1), '\natk win rate', (res.atkWins / res.rounds * 100).toFixed(1) + '%');
  console.log(errs.join('\n') || 'no errors'); await b.close();
})();
