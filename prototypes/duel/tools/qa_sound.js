// Local QA (not part of the game): plays one real-time round against the bot and reports which sounds were started and how loud the mix gets.
// Usage: node tools/qa_sound.js [atk|def] [desk|phone]
const { chromium, devices } = require('playwright'), path = require('path');
(async () => {
  const side = process.argv[2] || 'atk', phone = process.argv[3] === 'phone';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required'] });
  const p = await (await b.newContext(phone ? devices['iPhone 13'] : { viewport: { width: 900, height: 600 } })).newPage(), logs = [];
  p.on('pageerror', e => logs.push('PAGEERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?scene=title&lang=ru&render=cheap'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  await p.click(`#menu [data-act=${side}]`); await p.waitForTimeout(2500);
  const state0 = await p.evaluate(() => ({ ctx: audio.ac.state, takes: Object.fromEntries(Object.entries(SND.buf).map(([k, v]) => [k, v.filter(Boolean).length + '/' + SOUND[k].length])), log: SND.log.slice() }));
  console.log('after the first click', JSON.stringify(state0));
  await p.evaluate(() => { const an = audio.ac.createAnalyser(); an.fftSize = 32768; window.peak = 0; window.pre = an; audio.out.connect(an); const d = new Float32Array(32768); setInterval(() => { an.getFloatTimeDomainData(d); for (const v of d) peak = Math.max(peak, Math.abs(v)); }, 300);
    // the drawing is far too slow without a video card: run the rules by the real clock, draw nothing
    renderer.render = () => {}; window.count = {}; const ps = SND.log.push.bind(SND.log); SND.log.push = k => { count[k] = (count[k] || 0) + 1; return ps(k); }; });
  if (await p.$('[data-buff]')) { const id = await p.evaluate(() => me().hand.find(i => !BUFF(i).pick) || me().hand[0]); await p.click(`[data-buff="${id}"]`); await p.waitForTimeout(300); if (await p.$('[data-give="0"]')) await p.click('[data-give="0"]'); }
  await p.click('[data-step=buy]'); await p.click('[data-preset=full]'); await p.click('[data-step=plan]'); await p.waitForTimeout(300); await p.click('[data-ready]');
  for (let k = 0; k < (+process.argv[4] || 110); k++) { await p.waitForTimeout(1000); if (await p.evaluate(() => scene !== 'play')) break; }
  await p.waitForTimeout(1500);
  console.log(side, JSON.stringify(await p.evaluate(() => ({ scene, t: state.t, count, kills: state.kills.length, heads: state.kills.filter(k => k.head).length, peakBeforeLimiter: +peak.toFixed(2), music: SND.log.filter(k => /^(music|synth)_/.test(k)) }))));
  await p.keyboard.press('KeyM'); await p.waitForTimeout(300); console.log('M mutes:', await p.evaluate(() => muted && audio.out.gain.value === 0));
  console.log(logs.join('\n') || 'no errors'); await b.close();
})();
