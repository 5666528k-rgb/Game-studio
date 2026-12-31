// PROTOTYPE - NOT FOR PRODUCTION. Writes a layout of the hiding places into config.js MAPDATA.spots: node tools/spots/apply.js layout.json
// The layout is what the editor page saves: { spots: [{ id, name, x, z, look, fits, off }] }. The height comes from the map: the floor, or the top of a crate he is put on.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const dir = path.resolve(__dirname, '../..'), cfg = path.join(dir, 'config.js');
(async () => {
  const list = JSON.parse(fs.readFileSync(process.argv[2])).spots.filter(s => !s.off), b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  await p.goto('file://' + dir + '/index.html?render=cheap&manual=1&fighters=old&scene=title'); await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 90000 });
  const out = await p.evaluate(list => { const rc = new THREE.Raycaster(), ms = []; scene3.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.transparent) ms.push(o); });
    return list.map(q => { const was = slots.find(s => s.name === q.id), hint = was ? was.y : 9, i = cellIdx(q.x, q.z), n = nodePos(snap(q.x, q.z, hint)), r = v => Math.round(v * 100) / 100;
      if (i >= 0 && walkable(i)) return { ...q, y: r(groundY(q.x, q.z, hint)) };
      rc.set(new THREE.Vector3(q.x, 30, q.z), new THREE.Vector3(0, -1, 0)); const h = rc.intersectObjects(ms, false)[0], top = h ? h.point.y : 99; // the top of a crate he can stand on, or the floor nearest to a wall
      return top - n.y > 0.3 && top - n.y < 2.7 || /^N34$/.test(q.id) ? { ...q, y: r(top), on: true } : { ...q, x: r(n.x), z: r(n.z), y: r(n.y) }; }); }, list);
  await b.close();
  const rows = out.map(q => `    { id: '${q.id}', label: '${q.name.replace(/['\\]/g, '')}', x: ${q.x}, z: ${q.z}, y: ${q.y}, fits: [${q.fits.map(f => `'${f}'`).join(', ')}], look: [${q.look.join(', ')}]${q.on ? ', on: true' : ''} },`);
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/  spots: \[\n[^]*?\n  \],\n/, () => '  spots: [\n' + rows.join('\n') + '\n  ],\n')); console.log(rows.join('\n'));
})();
