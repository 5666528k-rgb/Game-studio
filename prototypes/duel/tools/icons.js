// PROTOTYPE - NOT FOR PRODUCTION
// Flat weapon silhouettes traced from our own 3D weapon models (assets/guns.glb.js) into assets/icons.js.
// Usage: node tools/icons.js   (needs playwright and potrace)
const { chromium } = require('playwright'), potrace = require('potrace'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  await p.goto('file://' + path.join(root, 'index.html') + '?scene=title'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 180000 });
  const shots = await p.evaluate(() => {
    window.requestAnimationFrame = () => 0; const out = {}, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1);
    for (const [id, g] of Object.entries(gunModels)) { // side view, black on white, 1200 px long
      const s = new THREE.Scene(); s.background = new THREE.Color(0xffffff); const o = g.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
      o.traverse(m => { if (m.isMesh) m.material = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }); }); s.add(o);
      const box = new THREE.Box3().setFromObject(o), z = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), pad = 1.02;
      r.setSize(1200, Math.round(1200 * z.y / z.x)); const cm = new THREE.OrthographicCamera(-z.x / 2 * pad, z.x / 2 * pad, z.y / 2 * pad, -z.y / 2 * pad, -50, 50);
      cm.position.set(c.x, c.y, c.z + 10); cm.lookAt(c); cm.updateMatrixWorld(); r.render(s, cm); out[id] = r.domElement.toDataURL('image/png');
    }
    return out;
  });
  await b.close(); const icons = {};
  for (const [id, url] of Object.entries(shots)) icons[id] = await new Promise((ok, no) => potrace.trace(Buffer.from(url.split(',')[1], 'base64'), { turdSize: 60, alphaMax: 0.9, optTolerance: 1.2, threshold: 128 }, (e, svg) => {
    if (e) return no(e); const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/), d = svg.match(/ d="([^"]+)"/)[1].replace(/-?\d+\.\d+/g, n => String(Math.round(n))).replace(/, /g, ' ').replace(/ ?([MLC]) ?/g, '$1');
    ok(`<svg viewBox="0 0 ${w} ${h}"><path fill-rule="evenodd" d="${d}"/></svg>`); }));
  fs.writeFileSync(path.join(root, 'assets/icons.js'), '// PROTOTYPE - NOT FOR PRODUCTION\n// Weapon silhouettes traced from our own models by tools/icons.js.\nwindow.GUN_ICONS=' + JSON.stringify(icons) + ';\n');
  console.log(Object.entries(icons).map(([k, v]) => k + ' ' + v.length).join(', '));
})();
