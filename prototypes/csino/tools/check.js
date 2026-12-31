// PROTOTYPE - NOT FOR PRODUCTION
// Quick check after any change (not part of the game): cheap drawing, no pictures, one line per screen, only failures in full.
// Usage: node tools/check.js [rounds=2]   - presses the real buttons on a computer, an upright phone and a phone on its side. Exit code 1 if anything failed.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&fighters=old&scene=title&lang=ru';
const SCREENS = { computer: [1440, 860], upright: [390, 844], sideways: [844, 390] };
(async () => {
  const rounds = +process.argv[2] || 2; let failed = 0;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [name, [width, height]] of Object.entries(SCREENS)) {
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: name !== 'computer', isMobile: name !== 'computer' }), p = await ctx.newPage(), bad = [], score = [];
    p.setDefaultTimeout(15000); p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error') bad.push(m.text()); });
    try {
      await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
      await p.click('#menu [data-act=atk]');
      for (let r = 0; r < rounds; r++) {
        if (r) await p.click('[data-next]');
        await p.evaluate(() => game.card()); await p.click('[data-step=buy]'); await p.click('[data-preset=force]'); await p.click('[data-step=plan]');
        const end = await p.evaluate(() => { game.ready(); for (let k = 0; k < 400 && game.scene === 'play'; k++) game.step(30, false); game.step(1); return { scene: game.scene, score: game.match.players.map(q => q.score).join(':') }; });
        if (end.scene === 'play') bad.push('round ' + (r + 1) + ' never ended'); score.push(end.score);
      }
    } catch (e) { bad.push(e.message.split('\n')[0]); }
    console.log(`${name}: ${bad.length ? 'FAILED ' + [...new Set(bad)].slice(0, 5).join(' | ') : 'ok'}, score ${score.join(' ')}`); failed += bad.length; await ctx.close();
  }
  await b.close(); process.exit(failed ? 1 : 0);
})();
