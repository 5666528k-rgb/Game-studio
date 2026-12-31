// PROTOTYPE - NOT FOR PRODUCTION
// Local QA (not part of the game): opens the duel in headless Chromium, plays rounds and saves screenshots.
// Usage: node tools/qa.js <out-dir> [desk|phone|upright] [bot|hotseat]
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?scene=title&lang=ru';
const O = (process.argv[2] || '/tmp/qa') + '/';
(async () => {
  const mode = process.argv[3] || 'desk', how = process.argv[4] || 'bot';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = mode === 'desk' ? await b.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 }) : await b.newContext({ ...devices['iPhone 13'], viewport: mode === 'upright' ? { width: 390, height: 844 } : { width: 844, height: 390 } });
  const p = await ctx.newPage(); const logs = [];
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message)); p.on('console', m => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 }); await p.waitForTimeout(500);
  const shot = n => p.screenshot({ path: O + mode + '-' + how + '-' + n + '.png' });
  await shot('0title');
  await p.click(how === 'hotseat' ? '#menu [data-act=net]' : '#menu [data-act=atk]'); if (how === 'hotseat') await p.click('#menu [data-act=two]'); await p.waitForTimeout(500);
  if (how === 'hotseat') { await shot('1curtain'); await p.click('[data-open]'); await p.waitForTimeout(400); }
  // the round opens with three cards: take a weapon if there is one, so the "whom" step is seen too
  const card = async () => { if (!await p.$('[data-buff]')) return; await p.waitForTimeout(1200);
    const id = await p.evaluate(() => me().hand.find(i => BUFF(i).pick) || me().hand[0]); await p.click(`[data-buff="${id}"]`); await p.waitForTimeout(200); if (await p.$('[data-give="0"]')) await p.click('[data-give="0"]'); await p.waitForTimeout(200); };
  await p.waitForTimeout(1200); await shot('1cards'); await card();
  await shot('1roles'); await p.click('[data-step=buy]'); await p.waitForTimeout(200); await shot('1buy');
  await p.click('[data-preset=force]'); await p.waitForTimeout(300); await shot('2bought');
  await p.click('[data-step=plan]'); await p.waitForTimeout(300); await shot('1plan');
  console.log('plan', await p.evaluate(() => JSON.stringify({ bank: bankLeft(me()), f0: me().squad[0] })));
  const finish = async () => { for (let k = 0; k < 80; k++) { const sc = await p.evaluate(() => { game.step(60, false); return game.scene; }); if (sc !== 'play') return sc; if (k === 8) { await p.evaluate(() => game.step(1)); await shot('3live'); } } return 'timeout'; };
  for (let r = 0; r < 3; r++) {
    if (r) { await p.click('[data-next]'); await p.waitForTimeout(300); if (how === 'hotseat') await p.click('[data-open]'); await p.waitForTimeout(300); await card(); if (r === 1) await shot('4plan-r2'); }
    const go = async () => { if (await p.$('#buy.roles [data-step=buy]')) { await p.click('[data-step=buy]'); await p.waitForTimeout(200); } if (await p.$('[data-step=plan]')) { await p.click('[data-step=plan]'); await p.waitForTimeout(200); } await p.click('[data-ready]'); };
    await go(); if (how === 'hotseat') { await p.waitForTimeout(200); await p.click('[data-open]'); await p.waitForTimeout(200); await card(); if (r === 0) await shot('1buy-def'); await go(); }
    await p.waitForTimeout(300);
    console.log('round', r + 1, await finish(), await p.evaluate(() => JSON.stringify({ res: state.result && state.result.title, score: match.players.map(q => q.score), bank: match.players.map(q => q.bank), ghosts: match.players.map(q => (q.ghosts[0] || []).length) })));
    await p.evaluate(() => game.step(1)); if (r === 0) await shot('5review');
  }
  console.log(logs.join('\n') || 'no errors'); await b.close();
})();
