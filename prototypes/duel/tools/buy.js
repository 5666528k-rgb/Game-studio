// PROTOTYPE - NOT FOR PRODUCTION
// Check of the one-click buys (not part of the game): what Full, Force and Eco buy at different banks, and that they leave the player's own purchases alone.
// Usage: node tools/buy.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1440, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?render=cheap&manual=1&fighters=old'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 60000 });
  const out = await p.evaluate(() => {
    const noGun = 'kit', res = [], show = f => W(f.weapon).name + (f.armor ? '+бр' : '') + NADES.filter(t => f.util[t]).map(t => ' ' + t).join('');
    const fail = [], edge = f => (f.side === 'atk' ? [0, 4] : [1, 4]).includes(f.i), want = (name, ok) => { if (!ok) fail.push(name); }, press = sel => { document.querySelector(sel).click(); };
    for (const side of ['atk', 'def']) for (const [kind, bank] of [['full', 40000], ['full', 12000], ['force', 40000], ['force', 13000], ['force', 4000], ['eco', 9000], ['eco', 10000], ['eco', 11000], ['eco', 12500]]) {
      game.newMatch('bot', side); const q = me(); q.hand[0] = noGun; game.card(0); q.bank = bank; press(`[data-preset="${kind}"]`); res.push([side, kind, bank, 'left ' + bankLeft(q), ...q.squad.map(show)].join(' | '));
      const S = q.squad, n = t => S.filter(f => f.util[t]).length, guns = id => S.filter(f => f.weapon === id).length, armour = S.filter(f => f.armor).length, key = side + kind + bank; want(key + ' debt', bankLeft(q) >= 0);
      if (kind === 'full' && bank === 40000) want(key, armour === 5 && guns(side === 'atk' ? 'rifle_b' : 'rifle_a') === 5 && S.every(f => NADES.filter(t => f.util[t]).sort().join() === (!edge(f) ? 'flash,he' : 'molotov,smoke')));
      if (kind === 'full' && bank === 12000) want(key, armour === 5);
      if (kind === 'force') want(key, guns('smg') === (bank === 4000 ? 3 : 5) && armour === (bank === 4000 ? 0 : 5) && (bank < 40000 || NADES.every(t => n(t) === 5)));
      if (kind === 'eco') want(key, armour === 0 && n('he') === (bank > 10000 ? 5 : 0) && n('flash') + n('smoke') + n('molotov') === 0 && S.every(f => f.weapon === (bank > 12000 && edge(f) ? 'p_heavy' : STARTER)));
    }
    // the player's own purchase stays under every button; given back, the fighter is bought for again; next round the mark is gone
    game.newMatch('bot', 'atk'); const q = me(); q.hand[0] = noGun; game.card(0); const f = q.squad[1]; q.bank = 40000; const util = document.querySelector('[data-util="1:smoke"]'); want('nade cell', !!util); util.click();
    for (const kind of ['full', 'force', 'eco']) { press(`[data-preset="${kind}"]`); want('own purchase kept: ' + kind, show(f) === 'M9 smoke'); } res.push('by hand | ' + q.squad.map(show).join(' | '));
    press('[data-util="1:smoke"]'); press('[data-preset="full"]'); want('given back, bought again', show(f) === 'M4A1+бр flash he');
    press('[data-util="1:flash"]'); press('[data-preset="eco"]'); want('taking away is no purchase', show(f) === 'M9 he');
    press('[data-util="1:smoke"]'); game.ready(); want('mark cleared by the round', me().squad.every(f => !f.byHand));
    return { res, fail };
  });
  console.log(out.res.join('\n')); console.log(errs.join('\n') || 'no errors', out.fail.length || errs.length ? 'FAILED ' + out.fail.join('; ') : 'PASSED'); await b.close(); process.exit(out.fail.length || errs.length ? 1 : 0);
})();
