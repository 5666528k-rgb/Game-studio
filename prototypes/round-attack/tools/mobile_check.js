// local QA: new plan screen on desktop (not part of the game)
const { chromium, devices } = require('/opt/node22/lib/node_modules/playwright');
const URL = 'file:///home/user/game-studio/prototypes/round-attack/index.html';
const O = '/home/user/qa/p/';
(async () => {
  const mode = process.argv[2] || 'desk';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const ctx = mode === 'desk' ? await b.newContext({ viewport: { width: 1440, height: 860 } }) : await b.newContext({ ...devices['iPhone 13'], viewport: mode === 'land' ? { width: 844, height: 390 } : devices['iPhone 13'].viewport, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const logs = [];
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message)); p.on('console', m => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 }); await p.waitForTimeout(600);
  const click = (sel) => mode === 'desk' ? p.click(sel) : p.tap(sel);
  const side = process.argv[3] || 'ct';
  await click(side === 'ct' ? '#title-start' : '[data-side=t]'); await p.waitForTimeout(800); await p.screenshot({ path: O + mode + side + '-1squad.png' });
  await click('[data-pick="0"]'); await p.waitForTimeout(800); await p.screenshot({ path: O + mode + side + '-2panel.png' });
  await click('[data-shop=primary]'); await p.waitForTimeout(400); await p.screenshot({ path: O + mode + side + '-3shop.png' });
  await click('#shop button.item:not([disabled])').catch(e => logs.push('no buy ' + e.message.slice(0, 80)));
  await p.evaluate(() => { CONFIG.start_money.value = 4750; }); await click('[data-shop=nades]'); await p.waitForTimeout(300); await click('#shop [data-buy="nade:flash"]'); await p.waitForTimeout(300);
  await click('[data-mapmode]'); await p.waitForTimeout(800);
  await click('[data-aim="0:0"]'); await p.waitForTimeout(300);
  const box = await p.evaluate(() => { const r = openRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.62 }; });
  mode === 'desk' ? await p.mouse.click(box.x, box.y) : await p.touchscreen.tap(box.x, box.y); await p.waitForTimeout(600);
  await p.screenshot({ path: O + mode + side + '-4map.png' });
  console.log(await p.evaluate(() => JSON.stringify(state.fighters[0])));
  await click('#start'); await p.waitForTimeout(7000); await p.screenshot({ path: O + mode + side + '-5live.png' });
  console.log(logs.join('\n') || 'no errors'); await b.close();
})();
