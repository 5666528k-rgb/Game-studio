// Local QA (not part of the game): renders each theme from assets/music.js twice through its joint, as the browser plays it, and
// compares the joint with the rest: a click or a gap would show as a jump or as silence. Then walks the screens and lists the themes.
// Usage: node tools/qa_music.js
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(), logs = [];
  p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?scene=title&lang=ru&render=cheap&manual=1'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  await p.mouse.click(5, 5); await p.waitForTimeout(500);
  console.log(await p.evaluate(async () => { const out = {};
    for (const k in THEMES) { const { at, len, mp3 } = THEMES[k], sr = 44100, ac = new OfflineAudioContext(1, Math.ceil((len + 4) * sr), sr), u = Uint8Array.from(atob(mp3), c => c.charCodeAt(0)), buf = await ac.decodeAudioData(u.buffer);
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = at; s.loopEnd = at + len; s.connect(ac.destination); s.start(0, at); const d = (await ac.startRendering()).getChannelData(0);
      const win = (t, n) => { let r = 0, j = 0; const i = Math.round(t * sr); for (let q = i; q < i + n; q++) { r += d[q] * d[q]; j = Math.max(j, Math.abs(d[q] - d[q - 1])); } return { rms: Math.sqrt(r / n), jump: j }; };
      const w = Math.round(0.05 * sr), all = []; for (let t = 1; t < len - 1; t += 0.05) all.push(win(t, w)); const near = []; for (let t = len - 0.3; t < len + 0.3; t += 0.05) near.push(win(t, w));
      const lo = a => +Math.min(...a.map(x => x.rms)).toFixed(4), hi = a => +Math.max(...a.map(x => x.jump)).toFixed(4);
      out[k] = { seconds: +len.toFixed(2), quietest: lo(all), quietestAtJoint: lo(near), biggestJump: hi(all), jumpAtJoint: hi(near) }; }
    return JSON.stringify(out, null, 1); }));
  const seen = async n => { await p.evaluate(() => game.step(1, false)); await p.waitForTimeout(1200); await p.evaluate(() => game.step(1, false)); console.log(n, await p.evaluate(() => `${scene}: ${MUSIC.now}, decoded: ${Object.keys(SND.buf).filter(k => /^music/.test(k))}`)); };
  await seen('menu'); await p.evaluate(() => { game.newMatch('bot', 'atk'); game.card(); game.preset('full'); }); await seen('buy'); await p.evaluate(() => game.ready()); await seen('fight');
  await p.evaluate(() => { for (let k = 0; k < 120 && scene === 'play'; k++) game.step(60, false); }); await seen('after'); console.log(logs.join('\n') || 'no errors'); await b.close();
})();
