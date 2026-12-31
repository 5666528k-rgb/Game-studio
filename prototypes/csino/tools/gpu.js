// PROTOTYPE - NOT FOR PRODUCTION
// What the game takes on the video card and to download: counts every texture storage the page asks for (mips included), and what each file weighs.
// Usage: node tools/gpu.js [desk|phone] [game folder] [query]
const { chromium, devices } = require('playwright'); const path = require('path');
(async () => {
  const mode = process.argv[2] || 'desk', dir = path.resolve(process.argv[3] || path.join(__dirname, '..')), q = process.argv[4] || '';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const ctx = mode === 'desk' ? await b.newContext({ viewport: { width: 1440, height: 860 } }) : await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage(), logs = [], fs = require('fs'); let net = 0;
  p.on('pageerror', e => logs.push('PAGEERROR ' + e.message)); p.on('console', m => /error|warning/.test(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && logs.push(m.text().slice(0, 300)));
  p.on('request', r => { const u = r.url(); if (u.startsWith('file:')) try { net += fs.statSync(new URL(u)).size; } catch (e) { /* not a file */ } });
  await p.addInitScript(() => {
    const T = window.__tex = new Map(), P = WebGL2RenderingContext.prototype, bound = new WeakMap();
    // bits per pixel by internal format; anything not named counts as 32
    const BPP = { 0x8229: 8, 0x822B: 16, 0x81A6: 24, 0x88F0: 32, 0x8CAC: 32, 0x1907: 32, 0x8051: 32, 0x881A: 64, 0x8814: 128, 0x9274: 4, 0x9275: 4, 0x9278: 8, 0x9279: 8, 0x93B0: 8, 0x93D0: 8, 0x83F0: 4, 0x83F1: 4, 0x83F3: 8, 0x8E8C: 8, 0x8E8D: 8, 0x8C4C: 4, 0x8C4F: 8 };
    const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f.call(this, a); return o.apply(this, a); }; };
    const cur = gl => bound.get(gl), put = (gl, fmt, w, h, lv) => { const t = cur(gl); if (!t) return; let px = 0; for (let i = 0; i < lv; i++) px += Math.max(1, w >> i) * Math.max(1, h >> i); const was = T.get(t); if (was && was.kept) return; T.set(t, { w, h, fmt: fmt.toString(16), mb: px * (BPP[fmt] || 32) / 8 / 1048576, ctx: gl.canvas && gl.canvas.isConnected }); };
    wrap('bindTexture', function (a) { bound.set(this, a[1]); }); wrap('deleteTexture', function (a) { T.delete(a[0]); });
    wrap('texStorage2D', function (a) { put(this, a[2], a[3], a[4], a[1]); const t = T.get(cur(this)); if (t) t.kept = 1; });
    wrap('texImage2D', function (a) { if (a[1] === 0 && a.length > 6) put(this, a[2], a[3], a[4], 1); });
  });
  const t0 = Date.now(); await p.goto('file://' + dir + '/index.html?' + q); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 280000 }); const load = Date.now() - t0;
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; game.newMatch('bot', 'atk'); game.card(); game.preset('full'); game.ready(); game.step(5, false); game.look(27, 45); });
  const r = await p.evaluate(() => { const by = {}; let mb = 0; for (const t of __tex.values()) { mb += t.mb; const k = t.w + 'x' + t.h + ' ' + t.fmt; (by[k] = by[k] || [0, 0])[0]++; by[k][1] += t.mb; } return { mb, n: __tex.size, by, info: { ...renderer.info.render, geometries: renderer.info.memory.geometries } }; });
  console.log(mode, 'load', load, 'ms (software drawing), files', (net / 1048576).toFixed(1), 'MB, textures', r.n, r.mb.toFixed(0), 'MB', JSON.stringify(r.info));
  for (const [k, v] of Object.entries(r.by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14)) console.log('  ', k, 'x' + v[0], v[1].toFixed(1), 'MB');
  console.log(logs.join('\n') || 'no errors'); await b.close();
})();
