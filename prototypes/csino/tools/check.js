// PROTOTYPE - NOT FOR PRODUCTION
// Quick check after any change (not part of the game): cheap drawing, no pictures, one line per screen, only failures in full.
// Usage: node tools/check.js [rounds=2] [folder for pictures]  - presses the real buttons on a computer, an upright phone and a phone on its side. Exit code 1 if anything failed.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&fighters=old&scene=title&lang=ru';
const SCREENS = { computer: [1440, 860], upright: [390, 844], sideways: [844, 390] };
(async () => {
  const rounds = +process.argv[2] || 2, dir = process.argv[3];
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async ([name, [width, height]]) => {
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: name !== 'computer', isMobile: name !== 'computer' }), p = await ctx.newPage(), bad = [], score = [];
    const shot = n => dir && p.screenshot({ path: path.join(dir, `${name}-${n}.png`) });
    p.setDefaultTimeout(30000); p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error') bad.push(m.text()); });
    try {
      await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
      await p.click(`#menu [data-act=${name === 'sideways' ? 'def' : 'atk'}]`);
      for (let r = 0; r < rounds; r++) {
        if (r) await p.click('[data-next]');
        await p.click('[data-bet=red]'); await p.click('[data-bet=n17]'); if (!r) await shot('bets'); await p.click('[data-wheel=turn]'); if (!r) await shot('wheel'); await p.click('[data-wheel=next]');
        for (let k = 0; await p.evaluate(() => document.body.classList.contains('drafting')); k++) {
          await p.click('.go2'); if (!r) await shot('machine' + k);
          if (k === 0 && await p.isEnabled('.go2')) { await p.click('[data-hold="1"]'); if (await p.isEnabled('.go2')) await p.click('.go2'); }
          await p.click('[data-machine]');
        }
        if (!r) await shot('shop'); if (await p.isEnabled('[data-buy="0:smoke"]')) await p.click('[data-buy="0:smoke"]'); await p.click('[data-step=plan]'); if (!r) await shot('plan');
        const end = await p.evaluate(() => { game.ready(); game.step(120); return game.scene; }); if (!r) await shot('fight');
        const done = await p.evaluate(() => { for (let k = 0; k < 400 && game.scene === 'play'; k++) game.step(30, false); game.step(1); return { scene: game.scene, score: game.match.players.map(q => q.score).join(':') }; });
        if (!r) await shot('result'); if (done.scene === 'play') bad.push('round ' + (r + 1) + ' never ended, began as ' + end); score.push(done.score);
      }
    } catch (e) { bad.push(e.message.split('\n').slice(0, 4).join(' ')); }
    console.log(`${name}: ${bad.length ? 'FAILED ' + [...new Set(bad)].slice(0, 5).join(' | ') : 'ok'}, score ${score.join(' ')}`); await ctx.close(); return bad.length;
  };
  const failed = (await Promise.all(Object.entries(SCREENS).map(run))).reduce((a, n) => a + n, 0);
  await b.close(); process.exit(failed ? 1 : 0);
})();
