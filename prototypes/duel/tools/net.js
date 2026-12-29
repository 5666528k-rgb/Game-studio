// PROTOTYPE - NOT FOR PRODUCTION
// Check of the duel over the network: two pages play whole rounds against each other and must see the same fight.
// Usage: node tools/net.js [ws://127.0.0.1:2567 | patch] [rounds=3]   (start the server with DUEL_RATE=5000, since the check plays faster than life; "patch": both pages share a stand-in for patch.gg's rooms, no server needed)
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const via = process.argv[2] || 'ws://127.0.0.1:2567', rounds = +process.argv[3] || 3, patch = via === 'patch';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }), ctx = await b.newContext({ viewport: { width: 1200, height: 760 } }), logs = [];
  await ctx.addInitScript(patch => {
    if (!patch) return;
    const room = (code, mine) => { const ch = new BroadcastChannel('room' + code), on = {}; ch.onmessage = e => { const m = e.data; if (m.j) (on.join || (() => 0))({ id: 'x' }); else if (m.l) (on.leave || (() => 0))({ id: 'x' }); else on.message(m.m, 'x', 0); }; if (!mine) setTimeout(() => ch.postMessage({ j: 1 }), 50); return { code, on: (t, f) => { on[t] = f; }, send: m => ch.postMessage({ m }), leave: () => ch.postMessage({ l: 1 }), invite: async () => ({ link: '#' }) }; };
    window.patch = { getLaunch: async () => null, rooms: { create: async () => room('ABC123', true), join: async c => room(c, false) } };
  }, patch);
  const url = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?render=' + (process.env.SHOTS ? 'full' : 'cheap') + '&manual=1&scene=title&lang=ru' + (patch ? '' : '&net=' + encodeURIComponent(via));
  const [A, B] = await Promise.all([0, 1].map(async i => { const p = await ctx.newPage(); p.on('pageerror', e => logs.push('page ' + i + ': ' + e.message)); await p.goto(url); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 60000, polling: 100 }); return p; }));
  const both = (f, a) => Promise.all([A, B].map((p, i) => p.evaluate(f, a === undefined ? i : a)));
  // two unequal squads, one with a made card: both pages must fight with the same ten players
  await A.evaluate(() => { CARDS.put(club, 1, CARDS.add(club, { name: 'Дон Фернандо', aim: 78, react: 78, head: 74 }, 'stats')); }); await B.evaluate(() => { club.coins = 9999; CARDS.buy(club, 'comet'); CARDS.put(club, 3, 'comet'); });
  await A.click('#menu [data-act=net]'); await A.click('#menu [data-act=room]'); await A.waitForFunction(() => /Комната/.test(document.querySelector('#obox').textContent), null, { polling: 50, timeout: 15000 }); const code = (await A.textContent('#obox h1')).replace('Комната ', '');
  await B.click('#menu [data-act=net]'); await B.click('#menu [data-act=code]'); await B.fill('#ncode', code); await B.click('[data-net=go]'); await Promise.all([A, B].map(p => p.waitForFunction(() => game.scene === 'plan', null, { polling: 50 })));
  console.log('room', code, 'both plan');
  const run = i => { // turn steps at each page's own uneven pace, with orders on the way
    window.__trace = []; window.__orders = [];
    return new Promise(done => { let k = 0; const id = setInterval(() => {
      const burst = i ? 5 + k % 23 : 9; for (let q = 0; q < burst && game.scene === 'play'; q++) { game.step(1, false); }
      k++; const u = game.scene === 'play' && my().squad.map((f, j) => unitOf(my().k, j)).find(u => u.alive);
      if (game.scene === 'play' && u) {
        const say = c => { if (give(c)) __orders.push(c.c); };
        if (k === 20 + i * 9) say({ c: 'call', type: CALLS[my().side][0][0] });
        if (k === 26 + i * 30) say({ c: 'pause' }); if (k === 32 + i * 30 && paused()) { say(my().side === 'atk' ? { c: 'zone', i: u.i, v: 'mid' } : { c: 'spot', i: u.i, v: slots.find(s => !my().squad.some(f => f.slot === s.name)).name }); say({ c: 'pause' }); }
        const n = u.nades.find(n => !n.thrown); if (n && k % 25 === 12) say({ c: 'throw', i: u.i, t: n.type, at: { x: u.x + 4, y: u.y, z: u.z + 3 } });
      }
      if (game.scene !== 'play' || k > 5000) { clearInterval(id); done({ scene: game.scene, t: +state.t.toFixed(3), res: state.result && state.result.title, score: match.players.map(p => p.score), bank: match.players.map(p => p.bank), units: units.map(u => [u.x, u.z, u.hp]), orders: __orders, late: NET.late, pz: state.paused, say: document.querySelector('#obox').textContent.slice(0, 60) }); }
    }, 8); });
  };
  let bad = 0;
  for (let r = 0; r < rounds; r++) {
    await A.evaluate(() => { game.card(); game.preset('full'); game.ready(); });
    const wait = await A.evaluate(() => game.scene); if (process.env.SHOTS && !r) await A.screenshot({ path: process.env.SHOTS + '/net-wait.jpg', type: 'jpeg' });
    await B.evaluate(() => { game.card(); game.preset('full'); game.ready(); }); await Promise.all([A, B].map(p => p.waitForFunction(() => game.scene === 'play', null, { polling: 50, timeout: 15000 })));
    if (process.env.SHOTS && !r) { await both(() => game.step(12)); for (const [i, p] of [A, B].entries()) await p.screenshot({ path: `${process.env.SHOTS}/net-${i}.jpg`, type: 'jpeg' }); }
    const [a, c] = await both(run), same = JSON.stringify([a.t, a.res, a.score, a.bank, a.units]) === JSON.stringify([c.t, c.res, c.score, c.bank, c.units]); if (!same || a.scene !== 'results') bad++;
    console.log('round', r + 1, same ? 'SAME' : 'DIFFERENT', 'A waited in', wait, JSON.stringify([a.scene, a.t, a.res, a.score, a.orders, c.orders]), same ? '' : JSON.stringify([c.scene, c.t, c.res, c.score, a.say, c.say, a.late, c.late, a.pz, c.pz]));
    if (a.scene !== 'results' || c.scene !== 'results') break; await both(() => game.next());
  }
  await B.evaluate(() => toTitle()); await A.waitForTimeout(300); console.log('B leaves, A sees:', await A.textContent('#obox h1'));
  console.log(logs.join('\n') || 'no errors', bad ? 'FAILED' : 'PASSED'); await b.close(); process.exit(bad || logs.length ? 1 : 0);
})();
