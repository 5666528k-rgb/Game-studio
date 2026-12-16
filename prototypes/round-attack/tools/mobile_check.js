// local QA driver: iPhone emulation (not part of the game)
const { chromium, devices } = require('/opt/node22/lib/node_modules/playwright');
const URL = 'file:///home/user/game-studio/prototypes/round-attack/index.html';
const O = '/home/user/qa/m/';
async function open(b, land) {
  const d = devices['iPhone 13'];
  const ctx = await b.newContext({ ...d, viewport: land ? { width: 844, height: 390 } : d.viewport, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const logs = [];
  p.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  await p.goto(URL); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  await p.waitForTimeout(800); return { p, logs };
}
const scr = (p, n) => p.screenshot({ path: O + n });
const proj = (p, expr) => p.evaluate(e => { const v = eval(e).clone().project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, expr);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  // portrait, attack
  let { p, logs } = await open(b, false);
  await scr(p, 'p-title.png');
  await p.tap('#title-start'); await p.waitForTimeout(500); await scr(p, 'p-buy.png');
  console.log('m class', await p.evaluate(() => document.body.className));
  await p.tap('[data-step=zones]'); await p.waitForTimeout(1500); console.log('step', await p.evaluate(() => planStep));
  const ids = ['short', 'long', 'mid', 'short', 'long'];
  for (const id of ids) { const q = await proj(p, `(() => { let x = 0, z = 0, n = 0; for (let i = 0; i < 140; i++) for (let k = 0; k < 220; k++) { const zn = zoneAt(i / 2, k / 2); if (zn && zn.id === '${id}') { x += i / 2; z += k / 2; n++; } } return new THREE.Vector3(x / n, 0, z / n); })()`); await p.touchscreen.tap(q.x, q.y); await p.waitForTimeout(250); }
  console.log('sheet', await p.evaluate(() => sheet)); console.log('zones', await p.evaluate(() => state.fighters.map(f => f.zone)));
  await scr(p, 'p-zones.png');
  await p.tap('[data-sheet=left]'); await p.waitForTimeout(300); await scr(p, 'p-fighters.png');
  await p.tap('#start'); await p.waitForTimeout(9000); await scr(p, 'p-live.png');
  console.log('portrait logs', logs.join('\n') || 'none');
  await p.context().close();
  // landscape, defence
  ({ p, logs } = await open(b, true));
  await scr(p, 'l-title.png');
  await p.tap('[data-side=t]'); await p.waitForTimeout(500); await scr(p, 'l-buy.png');
  await p.tap('[data-step=zones]'); await p.waitForTimeout(1500); console.log('step', await p.evaluate(() => planStep));
  for (const n of ['Slot_04', 'Slot_02', 'Slot_06', 'Slot_10', 'Slot_27']) { const q = await proj(p, `(s => new THREE.Vector3(s.x, s.y, s.z))(slots.find(s => s.name === '${n}'))`); await p.touchscreen.tap(q.x, q.y); await p.waitForTimeout(250); }
  console.log('slots', await p.evaluate(() => state.fighters.map(f => f.slot)));
  await scr(p, 'l-zones.png');
  await p.tap('[data-step=orders]'); await p.waitForTimeout(300); await scr(p, 'l-orders.png');
  await p.tap('#start'); await p.waitForTimeout(8000); await scr(p, 'l-live.png');
  console.log('landscape logs', logs.join('\n') || 'none');
  await b.close();
})();
