// PROTOTYPE - NOT FOR PRODUCTION
// Checks of the lesson (not part of the game): the game opens with it, three rounds of two against two are played by pressing
// what the helper asks for, "Пропустить" leads to the menu and the next start opens the menu.
// Usage: node tools/learn.js [desk|small|upright|side] [out-dir for screenshots]   or   node tools/learn.js odds [matches]
const { chromium } = require('playwright'); const path = require('path'), assert = require('assert');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html'), mode = process.argv[2] || 'desk', out = mode === 'odds' ? null : process.argv[3];
const SIZE = { desk: [1440, 860], small: [1280, 720], upright: [390, 844], side: [844, 390], odds: [1280, 720] }[mode];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: SIZE[0], height: SIZE[1] } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL + '?manual=1&lang=' + (process.env.GAME_LANG || 'ru') + (out ? '' : '&render=cheap&fighters=old')); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  if (mode === 'odds') { // how often a player who does as he is told wins each round, and how often each reason comes up
    const r = await p.evaluate(N => { const w = [[0, 0], [0, 0], [0, 0]], why = {}, len = [];
      for (let m = 0; m < N; m++) { CONFIG.seed = 77 + m * 13; learnStart(); match.seed = 77 + m * 13;
        for (let k = 0; k < 3; k++) { const q = me(); autoBuff(q); applyPreset(q, k ? 'full' : 'force');
          if (q.side === 'atk') { const z = ['long', 'short', 'mid'][m % 3]; q.squad.forEach(f => { f.zone = z; }); if (k) q.squad[0].fall = 'save'; } else { q.squad[0].slot = 'N4'; q.squad[1].slot = 'N7'; }
          ready(); let n = 0; while (game.scene === 'play' && n++ < 9000) { if (LEARN.live) learnNext(); game.step(1, false); }
          w[k][1]++; len.push(state.t); if (sideOwner(state.result.winner) === my()) w[k][0]++; const o = learnReview().find(l => l.opts); if (o) { why[o.right] = (why[o.right] || 0) + 1; if (o.opts.filter(x => x.ok).length !== 1 || o.opts.length !== 3) throw Error('answers'); }
          if (k < 2) nextRound(); } }
      return { w, why, mean: len.reduce((a, b) => a + b) / len.length }; }, +process.argv[3] || 12);
    console.log(JSON.stringify(r, null, 1), errs.join('\n') || 'no errors'); await b.close(); return; }
  let n = 0; const step = (k = 8) => p.evaluate(k => { game.step(k); learnDraw(true); }, k), shot = async s => { if (out) { await p.evaluate(() => { game.step(1); learnDraw(true); }); await p.screenshot({ path: `${out}/${mode}-${String(++n).padStart(2, '0')}-${s}.png` }); } };
  const say = () => p.evaluate(() => { const e = document.querySelector('#coach'); return e.hidden ? null : e.querySelector('p').innerText; });
  const press = async s => { await p.click(s); await step(); };
  // nothing the helper speaks of may lie under him or off the screen, and "Пропустить" is always there at the right
  const seen = async tag => { const r = await p.evaluate(() => { learnDraw(true); const q = s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; };
      return { coach: q('#coach'), ring: q('#lring'), skip: q('[data-learn=skip]'), w: innerWidth, h: innerHeight, wide: document.querySelector('#coach').scrollHeight - document.querySelector('#coach').clientHeight }; });
    const { coach: c, ring: g, skip: s, w, h } = r; assert(s && s[2] > w - 40 && s[3] < 60, tag + ' skip ' + JSON.stringify(r));
    if (c) { assert(c[0] >= 0 && c[2] <= w && c[3] <= h, tag + ' helper off the screen ' + JSON.stringify(r)); if (g) { const x = Math.min(c[2], g[2]) - Math.max(c[0], g[0]), y = Math.min(c[3], g[3]) - Math.max(c[1], g[1]); if (x > 8 && y > 8) console.log('OVERLAP', tag, JSON.stringify(r)); if (g[1] < -8 || g[3] > h + 12) console.log('RING OFF', tag, JSON.stringify(r)); } } };
  const read = async tag => { for (let i = 0; i < 9; i++) { const t = await say(); if (!t) return; console.log(`  [${tag}]`, t); await seen(tag + i); await shot(tag + i); if (!await p.$('#coach [data-learn=next]')) return; await press('#coach [data-learn=next]'); } };
  await step(); assert.deepEqual(await p.evaluate(() => [match.learn, match.players.map(q => q.squad.length), matchRounds()]), [true, [2, 2], 3]);
  for (let r = 0; r < 3; r++) {
    if (r) { await read('cards' + r); const id = await p.evaluate(() => me().hand[1]); await press(`[data-buff="${id}"]`); }
    if (r === 1) { await press('#coach [data-learn=next]'); const s = await p.$('#coach [data-learn=next]'); assert(s); await seen('sejv'); await shot('sejv'); await press('#buy [data-order="0:save"]'); }
    await read('roles' + r); await press('#buy [data-step=buy]');
    if (r < 1) await press('#coach [data-learn=next]'); await seen('buy' + r); await shot('buy' + r); await press(`#buy [data-preset=${r ? 'full' : 'force'}]`); await read('bought' + r); await press('#buy [data-step=plan]');
    if (r === 2) await p.evaluate(() => { me().squad[0].slot = 'N4'; me().squad[1].slot = 'N7'; drawPlan(); buildUI(); });
    if (r < 2) { await press('[data-whole]'); await step(90); await shot('whole' + r); }
    await read('plan' + r); await press('[data-ready]'); assert.equal(await p.evaluate(() => scene), 'play');
    for (let k = 0; k < 900 && await p.evaluate(() => scene) === 'play'; k++) { await p.evaluate(() => { for (let i = 0; i < 15 && !LEARN.live && scene === 'play'; i++) game.step(1, false); }); if (await say2()) { const t0 = await p.evaluate(() => state.t); await p.evaluate(() => { game.step(200, false); }); assert.equal(await p.evaluate(() => state.t), t0, 'the fight stands still'); await step(1); await read('fight' + r); } }
    await step(30); const res = await p.evaluate(() => ({ t: state.t, title: state.result.title, score: match.players.map(q => q.score), bank: match.players.map(q => q.bank), over: match.over })); console.log('round', r + 1, JSON.stringify(res));
    await seen('res'); await shot('review' + r); await press('#coach [data-learn=next]');
    if (await p.$('#overlay [data-moment]')) { await seen('q1'); await shot('q1-' + r); const hot = await p.evaluate(() => learnNow().line.hot); await press(hot); await step(40); assert(await p.evaluate(() => REPLAY.on)); await seen('replay'); await shot('replay' + r); await press('#replay [data-rback]'); }
    if (await p.$('#coach [data-learn="0"]')) { await seen('q2'); await shot('q2-' + r); assert(!await p.$('#coach [data-learn=next]')); await press('#coach [data-learn="1"]'); await shot('q2b-' + r); await press('#coach [data-learn=next]'); }
    await read('end' + r); assert.equal(res.over, r === 2); if (r < 2) await press('#overlay [data-next]');
  }
  function say2() { return p.evaluate(() => !!LEARN.live); }
  await press('#overlay [data-newmatch]'); assert.deepEqual(await p.evaluate(() => [!!match.learn, match.players[0].squad.length, match.players[0].bank, document.body.classList.contains('learn'), document.querySelector('#lbar').hidden]), [false, 5, 4000, false, true]); await shot('after');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 }); await step(); await press('[data-learn=skip]'); assert.equal(await p.evaluate(() => scene), 'title'); await shot('menu');
  await p.reload(); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 }); assert.equal(await p.evaluate(() => scene), 'title'); await press('#menu [data-act=learn]'); assert.equal(await p.evaluate(() => match.learn), true);
  console.log(errs.join('\n') || 'no errors'); await b.close(); if (errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
