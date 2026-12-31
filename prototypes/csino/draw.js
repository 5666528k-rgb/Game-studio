'use strict';
// Отрисовка: раунд, вид карты, оружие и гранаты в 3D, радар, следы.
// ---- Drawing the round -----------------------------------------------------------------------------
const tmpQ = new THREE.Quaternion();
function syncUnits(dt) {
  for (const u of units) {
    const v = u.view;
    v.wrap.visible = state.phase === 'plan' || match.spectate || u.side === state.side || u.seen || !u.alive || state.phase === 'over';
    if (state.phase === 'plan') { v.mixer.update(dt); continue; }
    v.wrap.position.set(u.x, u.y, u.z);
    let dr = u.face - v.wrap.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    v.wrap.rotation.y += dr * Math.min(1, dt * 12);
    if (!u.alive) {
      u.deathT = Math.min(1, (u.deathT || 0) + dt * 2.5);
      v.body.rotation.x = -Math.PI / 2 * u.deathT; v.body.position.y = 0.15 * u.deathT; v.ring.visible = false;
    } else {
      const speedRatio = u.clip === 'run' || u.clip === 'walk' || u.clip === 'crouch_walk' ? Math.max(0.6, moveSpeed(u) / (u.clip === 'run' ? tune.knife_speed * 0.9 : tune.knife_speed * 0.9 * tune.walk_ratio)) : 1;
      play(v, u.clip || 'idle', 0.18, speedRatio);
    }
    v.mixer.update(dt * (u.alive ? 1 : 0));
    drawLabel(u);
  }
}
// "?" marks on every spot a defender may hold, until the attack has looked there
const qGfx = new THREE.Group(); scene3.add(qGfx);
function buildQMarks() {
  return; // the person's rule (2026-12-17): no red dots and no "?" on the map
  for (const s of slots) {
    const g = new THREE.Group(); g.position.set(s.x, s.y, s.z); g.userData.slot = s.name;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshBasicMaterial({ color: 0xe5302a, transparent: true, opacity: 0.85, depthTest: false }));
    dot.rotation.x = -Math.PI / 2; dot.position.y = 0.1; dot.renderOrder = 7; g.add(dot);
    const q = textSprite('?', '#ff5a4a', 120); q.scale.set(7, 1.75, 1); q.position.y = 1.8; g.add(q); qGfx.add(g);
  }
}
// a fading red figure where the squad last saw an enemy, while he is out of sight (the person's rule, 2026-12-23)
const lastGfx = new THREE.Group(); scene3.add(lastGfx);
const ghostShown = k => k.e.alive && !k.e.seen && state.t - k.t < tune.ghost_time;
function drawLastSeen() {
  const known = state.phase === 'live' && !match.spectate && state.intel ? [...state.intel[state.side].values()].filter(ghostShown) : [];
  ghosts.forEach(g => g.m.wrap.visible = false);
  known.forEach((k, i) => { const g = ghostFor(i, lookOf(k.e)); poseGhost(g, k.crouch); g.mat.opacity = 0.2 + 0.6 * (1 - (state.t - k.t) / tune.ghost_time); g.m.wrap.visible = true; g.m.wrap.position.set(k.x, k.y, k.z); g.m.wrap.rotation.y = k.face; });
}
function drawQMarks() {
  drawLastSeen();
  if (plantLab) plantLab.visible = scene === 'plan';
  for (const g of qGfx.children) g.visible = scene === 'plan'; // in the fight the map is clean: only ghosts where an enemy was seen (the person's rule)
}
function drawFx(dt) {
  FX.update(dt);
  drawQMarks(); drawBodies(state.t); drawFires(state.t); updateFog(); moveHens(dt); if (scene === 'play') stepSounds(dt);
  for (let k = tracers.length - 1; k >= 0; k--) { const t = tracers[k]; t.t -= dt; t.m.material.opacity = Math.max(0, t.t / 0.08); if (t.t <= 0) { scene3.remove(t.m); t.m.geometry.dispose(); tracers.splice(k, 1); } }
  for (let k = booms.length - 1; k >= 0; k--) { const b = booms[k]; b.t -= dt; const s = 1 - b.t / b.t0; b.m.scale.setScalar(0.2 + s * b.r); b.m.material.opacity = 0.9 * (1 - s); if (b.t <= 0) { scene3.remove(b.m); booms.splice(k, 1); } }
  if (bombMesh) { bombMesh.visible = !!bomb.planted && !bomb.exploded; bombLight.material.color.set(Math.floor(state.t * (bomb.defuser ? 6 : 2)) % 2 ? 0x400000 : 0xff2020); }
}
let bombMesh = null, bombLight = null;
function buildBomb() {
  bombMesh = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.32), new THREE.MeshStandardMaterial({ color: 0x3b3f2a, roughness: 0.7 }));
  box.position.y = 0.11; box.castShadow = true; bombMesh.add(box);
  bombLight = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  bombLight.position.set(0.12, 0.24, 0.06); bombMesh.add(bombLight);
  const ring = ringMesh(1.2, 0xff4040, 0.1, 0.8); ring.position.y = 0.05; bombMesh.add(ring);
  const lab = textSprite(tr('БОМБА'), '#ff6b5e', 44); lab.scale.set(3.2, 0.8, 1); lab.position.y = 1.6; bombMesh.add(lab);
  bombMesh.position.set(bomb.x, bomb.y, bomb.z); scene3.add(bombMesh);
}

// ---- The interface wears the map's own textures (the person's rule, 2026-12-22: the bottom panel is part of the map, Dota-like) ----
/** Copy the map's sandstone and crate textures into CSS variables, so panels are built of the same stone and planks. */
function worldSkin(root) {
  const want = { sandstone: '--stone', crate: '--wood' }, done = {};
  root.traverse(m => { if (!m.isMesh) return; for (const mat of [].concat(m.material)) { const v = want[mat && mat.name]; if (!v || done[v] || !mat.map || !mat.map.image) continue;
    try { const im = mat.map.image, c = document.createElement('canvas'), s = Math.min(512, im.width || 512); c.width = c.height = s; c.getContext('2d').drawImage(im, 0, 0, s, s);
      document.documentElement.style.setProperty(v, `url(${c.toDataURL('image/jpeg', 0.85)})`); done[v] = 1; } catch (e) { /* stays on the plain colours */ } } });
}
// ---- The look of the map: floors by zone, dark walls with a light rim, cover in strong colours (the person's rule, 2026-12-23) ----
/** Pale crate texture times one of these; named by what the cover should read as from above. */
const PAINTS = { green: 0x4f9a52, red: 0xb84a36, wood: 0xb98a52 };
/** Which cover wears which paint while the Meshy models are missing. */
const COVER_PAINT = [[/^CratePainted/, 'green'], [/^CrateWood/, 'wood'], [/^CrateFruit/, 'red']];
/** A box's texture laid from its own shape: one whole picture on a side, or cut into squares about `cell` metres wide. */
function boxUV(m, cell) {
  const g = m.geometry = m.geometry.clone(); g.computeBoundingBox(); const b = g.boundingBox, s = b.getSize(new THREE.Vector3()), P = g.attributes.position, Q = g.attributes.normal, uv = new Float32Array(P.count * 2);
  const n = a => cell ? Math.max(1, Math.round(s[a] * m.scale[a] / cell)) : 1, at = (i, a) => (P['get' + a.toUpperCase()](i) - b.min[a]) / s[a] * n(a);
  for (let i = 0; i < P.count; i++) { const x = Math.abs(Q.getX(i)), y = Math.abs(Q.getY(i)), z = Math.abs(Q.getZ(i)), [u, v] = y >= x && y >= z ? ['x', 'z'] : x > z ? ['z', 'y'] : ['x', 'y']; uv[i * 2] = at(i, u); uv[i * 2 + 1] = at(i, v); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/** Ribbed steel for the blue container. */
function ribs() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, 256, 256);
  for (let k = 16; k < 240; k += 28) { const g = x.createLinearGradient(k, 0, k + 28, 0); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#d0d0d0'); g.addColorStop(0.6, '#8c8c8c'); g.addColorStop(1, '#d0d0d0'); x.fillStyle = g; x.fillRect(k, 16, 28, 224); }
  x.strokeStyle = '#f4f4f4'; x.lineWidth = 16; x.strokeRect(8, 8, 240, 240); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Dress the map in the textures of assets/skin.js. Shapes, cover and sight stay as they were; the interface keeps its own stone and wood (worldSkin has read them by now). */
async function mapLook(root) {
  for (const [k, src] of Object.entries({ ...window.SKIN, base: window.FLOOR.base, site: window.FLOOR.site })) { let t; if (src.startsWith('ktx2:')) { t = await new Promise((ok, no) => ktx.parse(b64buf(src.slice(5)), ok, no)); await shrink(t, renderer.capabilities.maxTextureSize); }
    else { const im = new Image(); im.src = src; await im.decode(); t = new THREE.Texture(im); }
    LOOK.tex[k] = t; if (TOUCH && !(t.isCompressedTexture && PACKED(ktx))) await shrink(t, k === 'base' ? 3400 : 1024); const data = k === 'shade' || k === 'noise', edge = k === 'shade' || k === 'base' || k === 'site';
    t.flipY = false; t.anisotropy = 8; if (!data) t.colorSpace = THREE.SRGBColorSpace; if (!edge) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; }
  const box4 = new THREE.Vector4(...window.FLOOR.box); delete window.SKIN; delete window.FLOOR; FOG.u.noiseTex.value = LOOK.tex.noise;
  const T = LOOK.tex, std = (look, o, paint) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide, ...o }); m.userData.look = look; m.userData.paint = paint; return m; };
  const put = (sh, uniforms, head, at, body) => { for (const [k, v] of Object.entries(uniforms)) sh.uniforms[k] = { value: v }; sh.fragmentShader = head + sh.fragmentShader.replace(at, body); };
  // the painted floor as it was, without its painted shadows; on the site redrawn finer, and fine grain over all of it
  const floor = std('floor', { map: T.base }, sh => { sh.uniforms.skyT = FOG.u.skyT; put(sh, { shadeTex: T.shade, siteTex: T.site, siteBox: box4 }, 'uniform sampler2D shadeTex, siteTex; uniform vec4 siteBox;\n', '#include <map_fragment>', `
    vec2 w = vFogW.xz, su = (vMapUv - siteBox.xy) / (siteBox.zw - siteBox.xy), sm = smoothstep(vec2(0.0), vec2(0.012), su) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - su);
    vec3 col = mix(texture2D(map, vMapUv).rgb, texture2D(siteTex, su).rgb, sm.x * sm.y);
    float grain = texture2D(noiseTex, w / 1.3).b * 0.6 + texture2D(noiseTex, w.yx / 0.47).b * 0.4;
    col *= vec3(0.75, 0.68, 0.59) * (0.84 + 0.32 * grain) * (0.86 + 0.28 * texture2D(noiseTex, w / 23.0).g);
    float sh0 = texture2D(shadeTex, vMapUv).r, dust = smoothstep(0.97, 0.7, sh0 + (texture2D(noiseTex, w / 7.0).r - 0.5) * 0.35);
    col = mix(col, vec3(0.40, 0.31, 0.215), 0.55 * dust); // sand gathered at the foot of the walls
    float wisp = smoothstep(0.56, 0.86, texture2D(noiseTex, vec2(w.x * 0.8 + w.y * 0.6, w.y * 0.8 - w.x * 0.6) * vec2(0.045, 0.2) - skyT * vec2(0.055, 0.0)).g) * smoothstep(0.35, 0.7, texture2D(noiseTex, w / 31.0 - skyT * 0.012).r);
    diffuseColor.rgb = mix(col, vec3(0.62, 0.52, 0.39), 0.3 * wisp) * sh0;`); }); // dust the wind drags along the ground
  // every wall is its own: which masonry shows, how high, the plaster's colour and the damage come from the wall's place on the map
  const wall = std('wall', { map: T.plaster }, sh => { sh.vertexShader = 'attribute float rimY; varying float vRim; varying vec3 vUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRim = rimY; vUp = mat3(modelMatrix) * normal;');
    put(sh, { stoneTex: T.stone, brickTex: T.brick, groundTex: groundMap(), capCol: new THREE.Color(LOOK.cap) }, 'uniform sampler2D stoneTex, brickTex, groundTex; uniform vec3 capCol; varying float vRim; varying vec3 vUp;\nfloat h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }\n', '#include <map_fragment>', `
    vec3 un = normalize(vUp); un *= dot(un, cameraPosition - vFogW) < 0.0 ? -1.0 : 1.0; bool flat_ = abs(un.y) > 0.7;
    vec2 dir = flat_ ? vec2(1.0, 0.0) : normalize(vec2(-un.z, un.x)); float along = dot(vFogW.xz, dir), y = vFogW.y;
    float id = floor(dot(vFogW.xz, un.xz) * 1.25 + 0.5) + 37.0 * floor(atan(un.z, un.x) * 2.0 + 0.5) + 11.0 * floor(along / 19.0), r1 = h1(id), r2 = h1(id + 7.3), r3 = h1(id + 19.1);
    vec4 gd = texture2D(groundTex, (vFogW.xz + un.xz * 0.6) / fogSize); float up = max(0.0, y - (gd.r * 255.0 / 20.0 - 5.0)); // height over the floor in front of the wall
    vec2 wu = vec2(along * (r3 > 0.5 ? 1.0 : -1.0) + r2 * 40.0, -y + r1 * 6.0) / 6.0;
    vec3 n1 = texture2D(noiseTex, vec2(along, y * 1.6) / 11.0 + r1).rgb, n2 = texture2D(noiseTex, vec2(along, y) / 3.1 + r2).rgb;
    vec3 ston = texture2D(stoneTex, wu).rgb, bri = texture2D(brickTex, wu * 1.1).rgb, mas = r2 > 0.62 ? bri * 0.82 : ston * 0.8;
    vec3 tint = r3 < 0.28 ? vec3(0.62, 0.40, 0.29) : r3 < 0.52 ? vec3(0.66, 0.53, 0.41) : r3 < 0.76 ? vec3(0.46, 0.49, 0.44) : vec3(0.72, 0.61, 0.48); // clay, sand, faded green-grey, lime
    vec3 pla = texture2D(map, wu).rgb * tint * 1.12;
    float line = mix(0.5, 2.3, r1) + (n1.r - 0.5) * 2.2 + (n2.g - 0.5) * 0.7, bare = smoothstep(0.03, -0.03, up - line); // masonry below, plaster above
    bare = max(bare, smoothstep(0.80, 0.815, n1.g + (n2.b - 0.5) * 0.12)); bare = r1 > 0.72 ? 1.0 : bare; // and in patches; some walls are masonry all over
    float lip = r1 > 0.72 ? 0.0 : smoothstep(0.22, 0.0, abs(up - line + 0.12)) * bare;
    vec3 col = mix(pla, mas * (1.0 - 0.35 * lip), bare) * (0.82 + 0.36 * n1.b);
    float run = texture2D(noiseTex, vec2(along / 2.3 + r2, y / 40.0)).b, top = vRim > 0.5 ? vRim - y : 9.0;
    col *= 1.0 - 0.45 * smoothstep(0.55, 0.8, run) * smoothstep(3.4, 0.3, top); // rain marks under the rim
    col = mix(col, vec3(0.40, 0.31, 0.215), 0.7 * smoothstep(0.75, 0.0, up + (n2.r - 0.5) * 0.5)); // sand thrown up at the foot
    col *= 0.62 + 0.38 * smoothstep(0.0, 0.9, up);
    diffuseColor.rgb = col * 0.86;
    float cap = flat_ ? 1.0 : step(0.5, vRim) * step(top, 0.28);
    diffuseColor.rgb = mix(diffuseColor.rgb, capCol * (0.8 + 0.3 * n2.r), cap);`); });
  const cap = std('cap', { color: LOOK.cap }, sh => put(sh, {}, '', '#include <map_fragment>', 'if (vFogW.y < 4.4) diffuseColor.rgb = vec3(0.40, 0.31, 0.215) * (0.8 + 0.4 * texture2D(noiseTex, vFogW.xz / 1.3).b);')), /* pale only as the rim on top; the walls' footings are sand */ box = {}, steel = std('', { map: ribs(), color: 0x2467c4, roughness: 0.6 });
  for (const [k, c] of Object.entries(PAINTS)) box[k] = std('', { map: T.crate, color: c, roughness: 0.8 });
  const barrel = std('', { color: 0xc4452f, roughness: 0.55 }), sack = std('', { color: 0x7c8a58 });
  root.traverse(m => { if (!m.isMesh) return; const old = m.material.name, name = m.name, own = (COVER_PAINT.find(q => q[0].test(name)) || [])[1], up = m.parent && m.parent.name || '';
    if (own) { boxUV(m, 0); m.material = box[own]; }
    else if (old === 'container_blue') { boxUV(m); m.material = steel; }
    else if (/^Barrel/.test(name)) m.material = barrel;
    else if (old === 'sack_burlap') m.material = sack;
    else if (old === 'car_paint_faded') { m.material = m.material.clone(); m.material.userData = {}; m.material.color.set(0x17a3a0); }
    else if (old === 'map_paint') m.material = /^Walls/.test(name) || /^Walls/.test(up) ? cap : floor;
    else if (old === 'sandstone') { m.material = wall;
      if (/^Walls/.test(name) || /^Walls/.test(up)) { // how high the wall stands over each corner, so its rim can be drawn
        const P = m.geometry.attributes.position, top = {}, key = i => P.getX(i).toFixed(2) + ',' + P.getZ(i).toFixed(2), rim = new Float32Array(P.count);
        for (let i = 0; i < P.count; i++) top[key(i)] = Math.max(top[key(i)] ?? -99, P.getY(i)); for (let i = 0; i < P.count; i++) rim[i] = top[key(i)];
        m.geometry.setAttribute('rimY', new THREE.BufferAttribute(rim, 1)); } } });
  await putProps(root); fogMats(root); buildLife(root);
}
/** Floor heights for the walls' shader: one texel per nav cell, spread a few cells into the walls. */
function groundMap() {
  const N = NX * NZ, d = new Uint8Array(N * 4), h = Float32Array.from({ length: N }, (_, i) => NAV.sight[i] === '1' ? NAV.h[i] / 10 : NaN);
  for (let k = 0; k < 3; k++) { const o = h.slice(); for (let i = 0; i < N; i++) if (Number.isNaN(o[i])) for (const j of [i - 1, i + 1, i - NX, i + NX]) if (j >= 0 && j < N && !Number.isNaN(o[j])) { h[i] = o[j]; break; } }
  for (let i = 0; i < N; i++) { d[i * 4] = Number.isNaN(h[i]) ? 0 : Math.round((h[i] + 5) * 20); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, NX, NZ, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
/** Which Meshy model stands in for which shape on the map: model, shapes, colour over its own paint. The old shape stays for size and cover, only unseen. */
const PROP_FOR = [['crate', /^CratePainted/], ['wcrate', /^CrateWood/], ['pallet', /^CrateFruit/], ['barrel', /^Barrel/], ['pickup', /^Car_Long$/], ['sedan', /^Car_OutsideLong$/], ['container', /^Container_Blue$/], ['door', /^MidDoor_/]];
/** Meshy's paints come out very bright; these calm them down to the map. */
const PROP_TONE = { crate: 0xe0dcc8, stack: 0xe6bfa4, barrel: 0xe6bfa8, bags: 0xe0d8c4, pallet: 0xe8e0d0, wcrate: 0xc9a27c, window: 0xe2d6c4, awning: 0xf0d8c0, container: 0xb8d4f4 };
/** What hangs on the walls above the men's heads: model, a point in front of the wall, the way to the wall, middle height, model height. The wall itself is found with a ray. */
const WALL_PROPS = [['window', 28.5, 11, 0, -1, 5.6, 1.9], ['ac', 37.6, 11, 0, -1, 6.1, 0.9], ['window', 40.2, 11, 0, -1, 5.6, 1.9], ['lamp', 50, 3.4, 0, -1, 5.6, 1.0],
  ['window', 36, 51, 0, -1, 3.1, 1.9], ['awning', 44.2, 51, 0, -1, 3.3, 1.7], ['ac', 41, 51, 0, -1, 3.7, 0.9], ['window', 15, 42, 0, -1, 3.1, 1.9], ['lamp', 20.6, 42, 0, -1, 3.2, 1.0],
  ['awning', 17.6, 69.5, 0, -1, 3.3, 1.7], ['window', 22.4, 69.5, 0, -1, 3.1, 1.9], ['ac', 26, 69.5, 0, -1, 3.8, 0.9], ['window', 12.4, 93.4, 0, -1, 3.1, 1.9], ['window', 4.4, 14.6, 0, -1, 1.3, 1.9], ['lamp', 11, 23.4, 0, -1, 0.2, 1.0],
  ['window', 55, 12, 1, 0, 4.4, 1.9], ['ac', 55, 16.5, 1, 0, 4.6, 0.9], ['window', 55, 39.4, 1, 0, 3.1, 1.9], ['lamp', 55, 45.6, 1, 0, 3.2, 1.0], ['window', 55, 49.6, 1, 0, 3.1, 1.9],
  ['awning', 49.4, 33, -1, 0, 3.4, 1.6], ['window', 49.4, 38, -1, 0, 3.1, 1.9], ['ac', 49.4, 43, -1, 0, 3.7, 0.9], ['window', 42, 67.6, -1, 0, 3.1, 1.9], ['lamp', 42, 63, -1, 0, 3.4, 1.0],
  ['window', 12, 53, 1, 0, 3.1, 1.9], ['ac', 12, 58.6, 1, 0, 3.6, 0.9], ['lamp', 24.6, 31, -1, 0, 5.8, 1.0],
  ['window', 5, 88.6, -1, 0, 3.1, 1.9], ['lamp', 33.6, 86.4, 1, 0, 2.5, 1.0]];
/** Houses of the town behind the outer walls: x, z, turn, height. Never on the inner blocks: they would hide the round. They throw no shadow, or Long would lie in the dark. */
const TOWN = [[4, 5.6, 0, 9.5], [15.5, 7.4, 0.05, 8.6], [31, 1.4, 0, 10.5], [48, -4.4, 0, 9], [63, 11, -1.57, 10], [68.6, 28, -1.5, 9], [68, 41, -1.57, 9.6], [68.4, 66, -1.6, 8.6], [61, 84, 3.0, 9.4], [45, 85, 3.14, 8.6], [-4, 47, 1.57, 9]];
/** One Meshy paint for the map: calmer colour, sand lying on what faces up, grime in patches. */
function propMat(mt, tone, id) {
  mt.color.set(tone || PROP_TONE[id] || 0xffffff); mt.side = THREE.FrontSide; mt.metalness = 0.1; mt.metalnessMap = null; mt.roughness = 0.9; mt.userData.look = 'prop';
  if (id === 'lamp') { mt.emissive.set(0xff9a3c); mt.emissiveMap = mt.map; mt.emissiveIntensity = 0.35; }
  mt.userData.paint = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.68) * 1.25 + 0.012;
    vec3 pn = inverseTransformDirection(normalize(vNormal), viewMatrix); vec2 pw = abs(pn.y) > 0.6 ? vFogW.xz : vec2(vFogW.x + vFogW.z, vFogW.y * 0.6);
    float g0 = texture2D(noiseTex, pw / ${id === 'house' ? '9.0' : '1.9'}).g, g1 = texture2D(noiseTex, pw / ${id === 'house' ? '3.0' : '0.6'}).b;
    diffuseColor.rgb *= 0.86 + 0.28 * smoothstep(0.25, 0.7, g0 * 0.65 + g1 * 0.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.31, 0.215), 0.36 * smoothstep(0.35, 0.95, pn.y) * smoothstep(0.3, 0.75, g0 * 0.6 + g1 * 0.4));`); };
}
/** Fit the models of assets/props.glb.js into the shapes' own boxes, so nothing sticks out of what gives cover; then hang the rest on the walls and build the town behind them. */
async function putProps(root) {
  const G = window.PROPS || {}, kit = {}; let n = 0; root.updateMatrixWorld(true);
  for (const id of Object.keys(G)) { try { const o = (await loadModel(G[id], 512, 256)).scene; addLight(o, 0.25); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); kit[id] = { o, b, s: b.getSize(new THREE.Vector3()), c: b.getCenter(new THREE.Vector3()), mats: {} }; } catch (e) { console.warn('prop', id, e); } }
  const copy = (id, tone) => { const k = kit[id], m = k.o.clone(); m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const key = (tone || 0) + o.material.name; if (!k.mats[key]) propMat(k.mats[key] = o.material.clone(), tone, id); o.material = k.mats[key]; }); useLight(m, LOD_FAR.prop); return m; };
  const walls = []; root.traverse(m => { if (m.isMesh && m.material.userData && m.material.userData.look === 'wall') walls.push(m); });
  for (const [id, names, tone] of PROP_FOR) {
    if (!kit[id]) continue; const { b: sb, s: ss, c: sc } = kit[id];
    const old = []; root.traverse(o => { if (o.visible && names.test(o.name)) old.push(o); }); const boxes = old.map(o => { const r = o.rotation.y; o.rotation.y = 0; o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); b.at = o.position; o.rotation.y = r; o.updateMatrixWorld(true); b.turn = r; return b; });
    boxes.forEach(b => { if (b.isEmpty()) return;
      const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), g = new THREE.Group(), m = copy(id, tone), side = Math.abs(Math.log(ss.x / ss.z)) > 0.25 && (ss.x > ss.z) !== (s.x > s.z), q = side ? 1 : id === 'barrel' || id === 'crate' || id === 'wcrate' ? 2 * (n++ % 2) : 0;
      m.position.set(-sc.x, -sb.min.y, -sc.z); const k = new THREE.Group(); k.add(m); k.rotation.y = q * Math.PI / 2; const f = new THREE.Group(); f.add(k); f.scale.set(s.x / (side ? ss.z : ss.x), s.y / ss.y, s.z / (side ? ss.x : ss.z));
      const at = b.at || c; f.position.set(c.x - at.x, 0, c.z - at.z); // a door leaf turns on its hinge, not on its middle
      g.add(f); g.position.set(at.x, b.min.y, at.z); g.rotation.y = b.turn || 0; g.name = 'Prop_' + id; root.add(g); });
    old.forEach(o => { o.visible = false; });
  }
  for (const [id, x, z, dx, dz, y, h] of WALL_PROPS) {
    if (!kit[id]) continue; const d = wallAt(walls, x, y, z, dx, dz); if (d == null) continue; const { b, s, c } = kit[id], g = new THREE.Group(), m = copy(id), t = new THREE.Group(), k = h / s.y, back = id === 'lamp'; // the lamp's bracket is on its +x side, the others' backs on -z
    m.position.set(back ? -b.max.x : -c.x, -c.y, back ? -c.z : -b.min.z); t.add(m); t.rotation.y = back ? Math.PI / 2 : 0; g.add(t); g.scale.setScalar(k); g.rotation.y = Math.atan2(-dx, -dz); g.position.set(x + dx * (d + 0.02), y, z + dz * (d + 0.02)); g.name = 'Wall_' + id; root.add(g);
    if (TOUCH && (id === 'window' || id === 'ac')) m.traverse(o => { o.castShadow = false; }); // a phone draws every shadow thrower twice
  }
  if (kit.house) TOWN.forEach(([x, z, a, h], i) => { const { b, s, c } = kit.house, g = new THREE.Group(), m = copy('house', [0xe6d2b8, 0xd8b592, 0xdcbca6][i % 3]); m.position.set(-c.x, -b.min.y, -c.z); m.traverse(o => { o.castShadow = false; }); g.add(m); g.scale.set(h / s.y * (1 + 0.25 * (i % 2)), h / s.y, h / s.y); g.position.set(x, -0.2, z); g.rotation.y = a; g.name = 'Town'; root.add(g); });
  delete window.PROPS;
}
/** How far the wall is from a point, looking along (dx, dz); null when there is none near. */
function wallAt(walls, x, y, z, dx, dz) { const h = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, 0, dz), 0, 6).intersectObjects(walls, false)[0]; return h ? h.distance : null; }
// ---- Life of the place: only for the look, nothing here touches the round, its dice or who is seen ----
const LIFE = { on: false, puffs: [], k: 0, last: 0, sd: 5 };
const lifeDice = () => (LIFE.sd = LIFE.sd * 16807 % 2147483647) / 2147483647; // its own dice, so matches play out the same
/** A mesh painted per part; bend(x, y, z) in the shader sways it with the wind. */
function swayMat(o, body) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, ...o });
  m.onBeforeCompile = sh => { sh.uniforms.skyT = FOG.u.skyT; sh.vertexShader = 'uniform float skyT; attribute float sway;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body); }; m.customProgramCacheKey = () => 'sway' + body; return m; }
function meshOf(P, C, S, mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
/** Palms outside the walls, cloth along them, birds, dust in the air and under running feet. */
function buildLife(root) {
  if (CHEAP) return; LIFE.on = true; const add = o => { scene3.add(o); return o; }, tri = (P, C, S, pts, col, sw) => pts.forEach((p, i) => { P.push(...p); C.push(...col); S.push(sw[i]); });
  { const P = [], C = [], S = [], mat = swayMat({}, 'float w0 = skyT * 1.3 + position.x * 0.4; transformed.xz += sway * sway * vec2(0.05 * sin(w0) + 0.03 * sin(w0 * 2.3), 0.04 * cos(w0 * 0.8)); transformed.y += sway * 0.05 * sin(w0 * 1.9 + position.z);');
    for (const far of [false, true]) { P.length = C.length = S.length = 0;
    for (const [x, z, h, lean] of [[22, 5.4, 7.2, .5], [38, 3.2, 8.4, -.6], [26.4, 3.6, 6.6, .3], [61.4, 5, 7.8, .5], [62, 17.6, 6.4, -.4], [11.4, 14.6, 6.8, .4], [9.4, 9.6, 7.6, -.4], [60.6, 47.4, 7.4, .4], [53, 80, 8, .4], [40.4, 79.6, 7, -.4]].filter(p => far === (p[1] < 6))) {
      const y0 = z > MAPDATA.open.sand[0] ? 0 : z < 11 || x > 54 && z < 20 ? 2.4 : x > 50 ? 1.5 : 0.6, at = t => [x + lean * t * t * 1.6, y0 + h * t, z + lean * t * 0.5], ring = (t, a) => { const c = at(t), r = 0.2 - 0.08 * t + (Math.round(t * 12) % 2) * 0.025; return [c[0] + r * Math.cos(a), c[1], c[2] + r * Math.sin(a)]; };
      for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) { const t0 = i / 12, t1 = (i + 1) / 12, a0 = j / 7 * 6.283, a1 = (j + 1) / 7 * 6.283, b = i % 2 ? 0.8 : 1; tri(P, C, S, [ring(t0, a0), ring(t1, a0), ring(t1, a1), ring(t0, a0), ring(t1, a1), ring(t0, a1)], [0.27 * b, 0.19 * b, 0.12 * b], [t0, t1, t1, t0, t1, t0]); }
      const top = at(1); for (let k = 0; k < 13; k++) { const a = k * 2.4 + x, len = 2.5 + lifeDice() * 0.8, rise = k < 5 ? 0.9 : 0.25, dx = Math.cos(a), dz = Math.sin(a), p = t => [top[0] + dx * len * t, top[1] + rise * Math.sin(t * 2.2) - t * t * (k < 5 ? 1.3 : 2), top[2] + dz * len * t];
        for (let i = 0; i < 6; i++) { const a0 = p(i / 6), a1 = p((i + 1) / 6), o = 0.028, up = z => [z[0] - dz * o, z[1] + 0.02, z[2] + dx * o], dn = z => [z[0] + dz * o, z[1] + 0.02, z[2] - dx * o]; tri(P, C, S, [dn(a0), up(a0), up(a1), dn(a0), up(a1), dn(a1)], [0.2, 0.25, 0.09], [1 + i / 6, 1 + i / 6, 1 + (i + 1) / 6, 1 + i / 6, 1 + (i + 1) / 6, 1 + (i + 1) / 6]); }
        for (let i = 1; i < 25; i++) for (const sd of [-1, 1]) { const t = i / 25, q = p(t), q2 = p(t + 0.042), l = 0.85 * Math.sin(Math.min(1, t * 1.25 + 0.12) * 2.9), g = 0.75 + lifeDice() * 0.4, e = [q[0] + (dx * 0.45 - dz * sd) * l, q[1] - l * 0.42, q[2] + (dz * 0.45 + dx * sd) * l]; tri(P, C, S, [q, q2, e], [0.13 * g, 0.24 * g, 0.07 * g], [1 + t, 1 + t, 1.5 + t]); } } }
    const m = add(meshOf(P, C, S, mat)); if (far) plantSide.push(m); } }
  { // washing and old rugs on lines along walls that face the camera, flat to them and above a man's head
    const P = [], C = [], S = [], mat = swayMat({}, 'transformed.z += sway * (0.10 + 0.09 * sin(skyT * 1.7 + position.x * 2.1) + 0.04 * sin(skyT * 3.9 + position.x * 5.0 + position.y * 3.0));');
    const walls = []; root.traverse(m => { if (m.isMesh && m.material.userData.look === 'wall') walls.push(m); }); const cols = [[.50, .10, .07], [.09, .24, .36], [.62, .55, .43], [.58, .30, .06], [.10, .30, .24], [.40, .12, .16]];
    const hang = [[29.6, 36.6, 6.5, 11], [33.4, 39.6, 4.4, 51], [16.4, 19.6, 4.3, 42], [19, 21.4, 4.3, 69.5]];
    hang.forEach(([x0, x1, y, z], n) => { P.length = C.length = S.length = 0; const d = wallAt(walls, (x0 + x1) / 2, y - 0.4, z, 0, -1); if (d == null) return; const wz = z - d + 0.06, sag = x => y - 0.28 * Math.sin((x - x0) / (x1 - x0) * Math.PI); let x = x0 + 0.35, k = Math.round(x0);
      for (let i = 0; i < 16; i++) { const a = x0 + (x1 - x0) * i / 16, b = x0 + (x1 - x0) * (i + 1) / 16; tri(P, C, S, [[a, sag(a), wz], [b, sag(b), wz], [b, sag(b) + 0.03, wz], [a, sag(a), wz], [b, sag(b) + 0.03, wz], [a, sag(a) + 0.03, wz]], [.12, .1, .08], [0, 0, 0, 0, 0, 0]); }
      while (x < x1 - 0.9) { const w = 0.55 + lifeDice() * 0.6, h = 0.8 + lifeDice() * 0.55, c = cols[k++ % cols.length], band = k % 2; for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) { const u = [x + w * i / 5, x + w * (i + 1) / 5], v = [j / 6, (j + 1) / 6], q = (a, b) => [u[a], sag(u[a]) - h * v[b], wz + 0.02], m = band && (j === 1 || j === 4) ? 1.7 : 1, cc = c.map(z => Math.min(0.75, z * m + (m > 1 ? 0.12 : 0))); tri(P, C, S, [q(0, 0), q(0, 1), q(1, 1), q(0, 0), q(1, 1), q(1, 0)], cc, [v[0], v[1], v[1], v[0], v[1], v[0]]); } x += w + 0.14 + lifeDice() * 0.4; }
      const m = add(meshOf(P, C, S, mat)); if (!n) plantSide.push(m); }); }
  { // pigeons circling over the site; their shadows run over the floor
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .2, .07, 0, 0, 0, 0, -.24, 0, 0, .2, 0, 0, -.24, -.07, 0, 0, 0, 0, .08, .5, 0, -.1, 0, 0, -.1, 0, 0, .08, 0, 0, -.1, -.5, 0, -.1], 3)); g.computeVertexNormals();
    LIFE.birds = Array.from({ length: 7 }, (_, i) => { const m = add(new THREE.Mesh(g.clone(), new THREE.MeshLambertMaterial({ color: i % 3 ? 0x4d535b : 0x9c968c, side: THREE.DoubleSide }))); m.castShadow = true; m.scale.setScalar(0.9); return { m, a: i * 0.17 + lifeDice() * 0.2, r: 9 + lifeDice() * 3, h: 11 + lifeDice() * 1.6, f: 9 + lifeDice() * 3 }; }); }
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const soft = new THREE.CanvasTexture(c);
  { // specks in the sunlight: a box of them moves along with the camera's target
    const n = TOUCH ? 260 : 520, P = new Float32Array(n * 3).map(() => lifeDice()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    LIFE.moteU = { skyT: FOG.u.skyT, mid: { value: new THREE.Vector3() }, map: { value: soft }, px: { value: 1 } };
    const m = add(new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: LIFE.moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float skyT, px; uniform vec3 mid; varying float a; void main() { vec3 b = vec3(34.0, 6.0, 30.0), p = position * b + skyT * vec3(0.5, 0.08, 0.22) * (0.5 + position.y) + 0.35 * sin(skyT * 0.6 + position.zxy * 40.0); p = mod(p - mid, b) - b * 0.5 + mid; p.y += 3.2; vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; vec3 e = abs(p - mid - vec3(0.0, 3.2, 0.0)) / (b * 0.5); a = (1.0 - max(e.x, max(e.y, e.z))) * (0.5 + 0.5 * sin(skyT * 1.4 + position.x * 90.0)) * smoothstep(75.0, 22.0, -v.z); gl_PointSize = clamp(px * 0.075 / -v.z, 1.5, 9.0); }',
      fragmentShader: 'uniform sampler2D map; varying float a; void main() { gl_FragColor = vec4(vec3(1.0, 0.86, 0.66) * texture2D(map, gl_PointCoord).a * a * 0.75, 1.0); }' }))); m.frustumCulled = false; }
  for (let i = 0; i < 40; i++) { const m = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xb59d7c, transparent: true, opacity: 0, depthWrite: false }))); m.visible = false; LIFE.puffs.push({ m, t: 9 }); }
}
/** Move the living things; called once a drawn frame. */
function drawLife() {
  const t = clock.now(), dt = Math.min(0.1, Math.max(0, t - LIFE.last)); LIFE.last = t; FOG.u.skyT.value = t % 3600; if (!LIFE.on) return;
  LIFE.moteU.mid.value.copy(controls.target); LIFE.moteU.px.value = renderer.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360));
  for (const b of LIFE.birds) { const a = b.a + t * 0.42, y = b.h + Math.sin(t * 0.7 + b.r) * 0.5, P = b.m.geometry.attributes.position, up = Math.sin(t * b.f) * (Math.sin(t * 0.5 + b.r) > -0.3 ? 0.26 : 0.05) + 0.06; b.m.position.set(bomb.x + Math.cos(a) * b.r * 1.5, y, bomb.z + Math.sin(a) * b.r); b.m.rotation.set(0, -a, -0.25); P.setY(7, up); P.setY(11, up); P.needsUpdate = true; }
  if (scene === 'play' && t - LIFE.k > 0.07) { LIFE.k = t; for (const u of units) { const w = u.view && u.view.wrap; if (!u.alive || !w || !w.visible) continue; const o = u.dustAt || (u.dustAt = w.position.clone()), d = o.distanceTo(w.position); if (d < 0.7) continue; o.copy(w.position); if (d > 3) continue; // only a fighter the player can see kicks up dust
      const p = LIFE.puffs.reduce((b, q) => q.t > b.t ? q : b); p.t = 0; p.m.visible = true; p.m.position.set(w.position.x + (lifeDice() - .5) * 0.3, w.position.y + 0.12, w.position.z + (lifeDice() - .5) * 0.3); } }
  for (const p of LIFE.puffs) { if (!p.m.visible) continue; p.t += dt; const k = p.t / 1.1; if (k >= 1) { p.m.visible = false; p.t = 9; continue; } p.m.scale.setScalar(0.35 + k * 1.1); p.m.position.y += dt * 0.25; p.m.position.x += dt * 0.3; p.m.material.opacity = 0.34 * (1 - k) * Math.min(1, k * 6); }
}
// ---- 3D weapons: one textured model per weapon id (Meshy, 2026-12-22), from assets/guns.glb.js ----
const gunModels = {}, gunHeld = {}; // the shop's model and the light one for the hands (same textures)
/** Centre a loaded weapon on the origin with the muzzle toward +x. */
function centreGun(o) {
  const box = new THREE.Box3().setFromObject(o); o.position.sub(box.getCenter(new THREE.Vector3()));
  const turn = new THREE.Group(), g = new THREE.Group(); turn.add(o); turn.rotation.y = Math.PI; g.add(turn); g.userData.size = box.getSize(new THREE.Vector3()); return g;
}
/** Load the weapon models. One that fails to load leaves its drawn icon and the old gun in the hands. */
async function loadGuns(tick) {
  const get = async key => { const o = (await loadModel(window.GLB[key], 512, 256)).scene; delete window.GLB[key]; return o; };
  for (const w of ARMORY.weapons) {
    if (!window.GLB['gun_' + w.id]) continue; tick();
    try { const o = await get('gun_' + w.id); let mat = null; o.traverse(m => { if (m.isMesh) mat = m.material; }); gunModels[w.id] = centreGun(o);
      const l = await get('gunlod_' + w.id); l.traverse(m => { if (m.isMesh) { m.material = mat; m.castShadow = true; } }); gunHeld[w.id] = centreGun(l); } catch (e) { console.warn('weapon model', w.id, e); }
  }
}
// ---- 3D grenades: four light models with one texture (Meshy, 2026-12-23), from assets/nades.glb.js ----
const nadeModels = {}, NADE_SCALE = 0.7;
async function loadNades() {
  try {
    const o = (await loadModel(window.GLB.nades, 512, 256)).scene; delete window.GLB.nades;
    for (const t of NADES) {
      const part = o.getObjectByName('nade_' + t); if (!part) continue;
      part.traverse(m => { if (m.isMesh) m.castShadow = true; }); part.position.multiplyScalar(NADE_SCALE); part.scale.multiplyScalar(NADE_SCALE);
      const g = new THREE.Group(); g.add(part); nadeModels[t] = g;
    }
  } catch (e) { console.warn('grenade models', e); }
}
const _v = Array.from({ length: 8 }, () => new THREE.Vector3()), _q = Array.from({ length: 5 }, () => new THREE.Quaternion());
/** Where the fighter's hand holds a gun: a frame at the grip (x along the barrel, y up) in the right hand's space, read from the aimed idle pose. */
function gripFrame(side) {
  const m = makeModel(side), hand = m.wrap.getObjectByName('RightHand'); play(m, 'idle', 0); m.mixer.update(0); m.wrap.updateMatrixWorld(true);
  const p = hand.getWorldPosition(new THREE.Vector3()).add(looks === 'new' ? new THREE.Vector3(0.035, 0.02, 0.085) : new THREE.Vector3(0, 0.04, 0.1)); // the middle of the fist
  const f = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(p);
  models[side].grip = hand.matrixWorld.clone().invert().multiply(f);
}
const wornMats = new Map();
/** The metal of a used gun is duller, of a worn one rusty. */
function wornMat(mat, cond) {
  const key = mat.uuid + cond; if (!wornMats.has(key)) { const m = mat.clone(); m.color.multiply(new THREE.Color(cond === 'mid' ? 0xc9b79a : 0xb87848)); m.roughness = Math.min(1, m.roughness + (cond === 'mid' ? 0.15 : 0.35)); wornMats.set(key, m); }
  return wornMats.get(key);
}
/** Put a weapon into the right hand, replacing the one held before. */
function holdGun(v, id) {
  const cond = v.wearOf ? v.wearOf() : 'new', key = id + cond; if (v.gunId === key) return; const side = v.side, h = ARMORY.hold[id]; v.gunId = key;
  if (v.gun) { v.gun.removeFromParent(); v.gun = null; }
  const ok = gunHeld[id] && h && models[side].grip; v.wrap.traverse(n => { if (n.name === 'SMG') n.visible = !ok && !!id; }); if (!ok) { v.fore = null; return; }
  const g = new THREE.Group(), k = h.len / gunHeld[id].userData.size.x, c = gunHeld[id].clone(); if (cond !== 'new') c.traverse(m => { if (m.isMesh) m.material = wornMat(m.material, cond); }); c.position.set(-h.grip[0], -h.grip[1], 0); g.add(c); g.applyMatrix4(models[side].grip.clone().multiply(new THREE.Matrix4().makeScale(k, k, k)));
  if (h.fore) { v.fore = new THREE.Object3D(); v.fore.position.set(h.fore[0] - h.grip[0], h.fore[1] - h.grip[1], 0); if (looks === 'new') v.fore.position.add(new THREE.Vector3(-0.08 / k, -0.03 / k, -0.025 / k)); /* the wrist: the palm lies on the forend */ g.add(v.fore); } else v.fore = null;
  v.bones.hand.add(g); v.gun = g;
}
/** Bend the left arm so its hand reaches the forend of a long gun (two-bone IK, after the clip has posed the body). */
function reachFore(v) {
  const { arm, elbow, left } = v.bones; v.wrap.updateMatrixWorld(true);
  const [a, b, c, t, ab, ac, at, ax] = _v, [qa, qb, qc, r0, r1] = _q, ang = (x, y) => Math.acos(THREE.MathUtils.clamp(x.dot(y), -1, 1));
  arm.getWorldPosition(a); elbow.getWorldPosition(b); left.getWorldPosition(c); v.fore.getWorldPosition(t); arm.getWorldQuaternion(qa); elbow.getWorldQuaternion(qb); left.getWorldQuaternion(qc);
  const lab = a.distanceTo(b), lcb = b.distanceTo(c), lat = THREE.MathUtils.clamp(a.distanceTo(t), 0.05, (lab + lcb) * 0.995);
  ab.subVectors(b, a).normalize(); ac.subVectors(c, a).normalize(); at.subVectors(t, a).normalize();
  const a0 = ang(ac, ab), b0 = Math.PI - ang(ab, c.clone().sub(b).normalize()), t0 = ang(ac, at);
  const law = (p, q, r) => Math.acos(THREE.MathUtils.clamp((p * p + q * q - r * r) / (2 * p * q), -1, 1)), a1 = law(lab, lat, lcb), b1 = law(lab, lcb, lat);
  ax.crossVectors(ac, ab); if (ax.lengthSq() < 1e-8) return; ax.normalize();
  const swing = ac.clone().cross(at); qa.invert(); qb.invert();
  r0.setFromAxisAngle(ax.clone().applyQuaternion(qa), a1 - a0); r1.setFromAxisAngle(ax.applyQuaternion(qb), b1 - b0);
  if (swing.lengthSq() > 1e-10) { _q[1].setFromAxisAngle(swing.normalize().applyQuaternion(qa), t0); r0.premultiply(_q[1]); }
  arm.quaternion.multiply(r0); elbow.quaternion.multiply(r1); arm.updateMatrixWorld(true);
  elbow.getWorldQuaternion(qb); left.quaternion.copy(qb.invert().multiply(qc));
}
/** Keep the left hand on the gun: every animation step poses the body first, then the arm is bent. */
function armHold(v) {
  const step = v.mixer.update.bind(v.mixer), B = v.bones, L = [B.arm, B.elbow, B.left], raw = L.map(b => b.quaternion.clone()); let bent = false;
  v.mixer.update = dt => { if (bent) L.forEach((b, i) => b.quaternion.copy(raw[i])); step(dt); if (v.gunOf) holdGun(v, v.gunOf()); bent = !!v.fore; if (bent) { L.forEach((b, i) => raw[i].copy(b.quaternion)); reachFore(v); } return v.mixer; };
}
/** A small lit room for the gun metal to reflect. */
function gunRoom(r) {
  const sc = new THREE.Scene(), box = (w, h, d, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); sc.add(m); };
  box(20, 12, 20, 0, 0, 0, 0x8a7458, 0.55); box(8, 0.2, 5, 0, 5.5, 2, 0xfff4e0, 9); box(0.2, 5, 6, -9, 1, 2, 0xffd9a8, 5); box(0.2, 5, 6, 9, 1, 0, 0xd8e6ff, 4); box(9, 1.2, 0.2, 0, 2, 9.5, 0xffffff, 5);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(sc, 0.03).texture; p.dispose(); return t;
}
let gunR = null; // one small renderer for the weapon pictures and the turning model in the shop
function gunRenderer(w, h) {
  if (!gunR) { const c = document.createElement('canvas'); c.className = 'gunview';
    gunR = { c, r: new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }), sc: new THREE.Scene(), cam: new THREE.PerspectiveCamera(24, 2, 0.1, 100), id: null, obj: null, t: 0 };
    gunR.r.outputColorSpace = THREE.SRGBColorSpace; gunR.r.toneMapping = THREE.ACESFilmicToneMapping; gunR.r.toneMappingExposure = 1.35; gunR.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    gunR.sc.environment = gunRoom(gunR.r); gunR.sc.add(new THREE.HemisphereLight(0xfff1d8, 0x5a3d22, 0.8)); const k = new THREE.DirectionalLight(0xffffff, 2.6); k.position.set(2, 4, 5); gunR.sc.add(k); const r = new THREE.DirectionalLight(0xffc98a, 1.4); r.position.set(-4, 1, -3); gunR.sc.add(r); }
  if (gunR.c.width !== w * gunR.r.getPixelRatio() || gunR.c.height !== h * gunR.r.getPixelRatio()) { gunR.r.setSize(w, h, false); gunR.cam.aspect = w / h; gunR.cam.updateProjectionMatrix(); }
  return gunR;
}
function showGun(R, id, yaw, pitch = 0.18) {
  if (R.id !== id) { if (!gunModels[id]) return false; if (R.obj) R.sc.remove(R.obj); R.obj = gunModels[id]; R.sc.add(R.obj); R.id = id; }
  const s = R.obj.userData.size, d = Math.max(s.x / (2 * Math.tan(THREE.MathUtils.degToRad(R.cam.fov / 2)) * R.cam.aspect), s.y / (2 * Math.tan(THREE.MathUtils.degToRad(R.cam.fov / 2)))) * 1.18 + s.z;
  R.obj.rotation.set(0, yaw, 0); R.cam.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d); R.cam.lookAt(0, 0, 0); R.r.render(R.sc, R.cam); return true;
}

const portrait = f => f.joker ? slotArt('joker-face') : portraits[lookOf(f)] || '';

/** A fighter's grenades in the fight, a cell for each kind: press one and then the map, or drag it onto the map. A thrown one stays as an empty cell. */
const aimed = (k, i, t) => !!aim && aim.k === k && aim.i === i && aim.t === t;
/** A fighter's four grenades in the fight, over his portrait. One already thrown stays as a dark cell. */
function nadeBtns(u) {
  if (!u || !byHand(u)) return '';
  return `<div class="ngrp ${u.alive ? '' : 'dead'}" style="--c:${u.ref.color}"><em>${esc(u.name)}</em>${NADES.map(t => { const n = u.alive && nadeOf(u, t), nm = nadeOn(u.side, t).name;
    return `<button class="nslot n-${t} ${n ? 'has' : ''}" ${n ? `data-gdrag="u:${u.owner}:${u.i}:${t}"` : 'disabled'} aria-pressed="${aimed(u.owner, u.i, t)}" title="${esc(u.name + ', ' + nm + (n ? tr(': нажмите, круг покажет, докуда он добросит, потом укажите точку') : tr(': нет')))}">${nadeImg(t)}</button>`; }).join('')}</div>`;
}
/** The same tray over a fighter's card: bought and sold before the round, thrown and handed over in a pause. */
function nadeCells(p, f, i, un, pz) {
  return `<div class="ngrp ${un && !un.alive ? 'dead' : ''}" data-f="${i}" style="--c:${f.color}">${NADES.map(t => { const g = nadeOn(p.side, t), has = pz ? !!(un && un.alive && nadeOf(un, t)) : !!f.util[t];
    return `<button class="nslot n-${t} ${has ? 'has' : ''}" ${has ? pz ? '' : `data-util="${i}:${t}"` : 'disabled'} ${has ? `data-gdrag="u:${p.k}:${i}:${t}"` : ''} aria-pressed="${pz ? aimed(p.k, i, t) : has}" title="${esc(g.name + (pz ? has ? tr(': нажмите, круг покажет, докуда он добросит, потом укажите точку; или перетащите другому бойцу') : tr(': нет') : has ? tr(': нажмите, чтобы выбрать время броска, перетащите, чтобы отдать другому') : tr(': нет')))}">${nadeImg(t)}</button>`; }).join('')}</div>`;
}
/** What a fighter carries, in shop prices: the squad's bank is common, so his card shows the worth of his gear. */
const gearWorth = (f, u) => price(f.side, (u ? weaponOf(u) : W(f.weapon)).price || 0) + price(f.side, ARMORY.armor[f.armor].price || 0) + NADES.reduce((n, t) => n + ((u ? nadeOf(u, t) : f.util[t]) ? price(f.side, nadeOn(f.side, t).price) : 0), 0);
/** The prize of three M24, while it works. */
const prizeChip = p => p.spin && p.spin.prize ? tr`<span class="prize" title="Три M24 в ряд: до конца раунда все бойцы стреляют точнее">+${Math.round(tune.prize_aim * 100)}%</span>` : '';
/** A fighter's narrow card in the row on top. Everything is shown only for one's own squad (or in a two-player match);
    of an enemy just the name and the face, brighter while he is in sight. Before the fight both squads are short. */
function squadCard(f, i, u, open, tap) {
  const dead = u && !u.alive, w = u ? weaponOf(u) : W(f.weapon), has = NADES.filter(t => u ? nadeOf(u, t) : f.util[t]);
  const tip = open ? `${f.name}: ${w.name}` + (tap ? tr('. Нажмите, и камера пойдёт за ним') : '') : f.name + ': ' + (!u ? tr('план неизвестен') : dead ? tr('погиб') : u.seen ? tr('виден, ') + placeName(u) : u.seenAt ? tr('был: ') + placeName(u.seenAt) : tr('не замечен'));
  return `<${tap ? `button data-fol="${i}" aria-pressed="${follow && followIdx === i}"` : 'div'} class="sqc ${dead ? 'dead' : ''} ${!open && u && u.seen ? 'seen' : ''}" style="--c:${f.color}" title="${esc(tip)}"><b class="nm">${esc(f.name)}</b><span class="pic" style="--img:${portrait(f) ? `url(${portrait(f)})` : 'none'}">${u && open && u.kills ? tr`<i title="убийства">${u.kills}</i>` : ''}</span>${u && open ? `<span class="hp"><i style="width:${u.hp}%"></i><b>${Math.ceil(u.hp)}</b></span>
    <span class="inf">${dead ? '' : tr`<b class="wo" title="стоимость снаряжения">${fmt$(gearWorth(f, u))}</b><span class="gu">${wIcon(w)}</span><em class="am" data-am="${u.id}"></em><span class="nd">${has.map(nadeImg).join('')}</span><span class="ar">${f.armor ? armorIcon(f) : ''}</span>`}</span>` : ''}</${tap ? 'button' : 'div'}>`;
}
/** Rewrite a piece of the page only when it has changed: every rewrite makes the browser lay the page out again. */
function setHTML(el, html) { if (el.htmlWas !== html) el.innerHTML = el.htmlWas = html; }
/** The row on top: player 1's squad, the clock with the score and who is left, the other squad. */
function drawSquads(on, fight) {
  const el = $('#squads'); el.hidden = !on; if (!on) return;
  const two = match.mode === 'hotseat', mine = fight ? my() : me(), team = match.spectate ? 'atk' : state.side;
  const row = p => p.squad.map((f, i) => squadCard(f, i, fight ? unitOf(p.k, i) : null, p === mine || two && fight, fight && p.side === team)).join('');
  const [p1, p2] = pair(), left = p => fight ? units.filter(u => u.owner === p.k && u.alive).length : p.squad.length, side = p => `<span class="${p.side}"><small>${esc(p.name)}</small><b>${p.score}</b><i>${ICON.man}${left(p)}</i></span>`;
  setHTML($('#sqA'), row(p1)); setHTML($('#sqB'), row(p2));
  for (const a of el.querySelectorAll('.am')) { const u = units.find(u => u.id === a.dataset.am); if (!u) continue; const load = u.reload > 0, t = load ? '···' : rounds(u) + '/' + (u.stock === Infinity ? '∞' : u.stock - rounds(u)), c = 'am' + (load ? ' load' : rounds(u) <= weaponOf(u).mag * tune.reload_low ? ' low' : ''); if (a.textContent !== t) a.textContent = t; if (a.className !== c) { a.className = c; a.title = load ? tr('Перезаряжается') : tr('Патроны в магазине и в запасе'); } } // apart from the row: a shot must not redraw it el.classList.toggle('short', !fight);
  setHTML($('#sqS'), `<div class="scr">${side(p1)}${side(p2)}</div>${fight ? tr`<div class="sqx">${two ? '' : prizeChip(p1)}<button data-stats title="Статистика бойцов (держите TAB)">Стат.</button><button data-tomenu class="tomenu" title="Меню" aria-label="Меню">☰</button></div>` : ''}`);
  if (!fight) { $('#timer').className = ''; setHTML($('#timer'), tr`<small>раунд ${match.round + 1} из ${matchRounds()}</small>`); }
}
/** The lower edge of whatever stands on top of the screen: the row of cards, the bar. */
let topWas = 0, topAt = -1; addEventListener('resize', () => { topAt = -1; });
/** Lower edge of what stands on top. In the fight it is asked every frame and measuring makes the browser lay the page out, so there it is measured five times a second. */
function topEdge() {
  const now = performance.now(); if (scene === 'play' && topAt >= 0 && now - topAt < 200) return topWas;
  topAt = scene === 'play' ? now : -1; return topWas = Math.max(0, ...['#squads', '#topbar'].map(q => $(q).hidden ? 0 : $(q).getBoundingClientRect().bottom));
}
/** The top bar (ТЗ 7.1): score, plan timer, the squad's bank, tempo or defence rule, the estimate of the other bank. */
function topbarHTML() {
  const [p1, p2] = pair(), live = state.phase !== 'plan', p = me(), foe = foeOf(p);
  const sc = tr`<div class="score"><span class="${p1.side}">${esc(p1.name)}</span><b>${p1.score} : ${p2.score}</b><span class="${p2.side}">${esc(p2.name)}</span><small>раунд ${match.round + 1} из ${matchRounds()}</small></div>`;
  const st = tr('<button data-dossier title="Что ваши бойцы заметили в прошлых раундах">Досье</button><button data-stats title="Статистика бойцов (держите TAB)">Стат.</button><button data-tomenu class="tomenu" title="Меню" aria-label="Меню">☰</button>');
  if (live) return ''; // the fight and the pause: all of it is in the row on top
  const chips = prizeChip(p);
  const left = state.planLeft, tm = tune.freeze_time ? `<div class="ptimer ${state.foeReady ? 'pulse' : ''} ${left < 5 ? 'hot' : ''}" title="${state.foeReady ? tr('Соперник готов') : tr('Время на план')}">0:${String(Math.max(0, Math.ceil(left))).padStart(2, '0')}</div>` : '';
  if (planStep !== 'plan') return tr`<div class="bl">${sc}</div><div class="bt">${tr('<b>Магазин гранат</b><small>Каждая граната стоит монету</small>')}</div>
    <div class="br"><span class="coins2"><img src="${slotArt('coin')}" alt="Монеты"><b>${p.bank}</b></span>${tm}${chips}${st}</div>`;
  return tr`${sc}${tm}<div class="bank" title="Монеты отряда">${fmt$(bankLeft(p))}</div>${chips}<span class="plantsay" title="Число рулетки">${plantAt() ? tr`Бомба на <b>${plantAt()}</b> с` : tr('Бомба <b>сразу</b>')}</span>
    <div class="intel">${state.foeReady ? tr('Соперник: <b class="rdy">ГОТОВ</b>') : ''}</div>
    <button data-whole title="Показать всю карту (Пробел)">Вся карта</button>${match.round > 1 ? tr`<button data-ghosts aria-pressed="${match.showGhosts}" title="Где врага видели или слышали в прошлых раундах">Прошлый раунд</button>` : ''}${st}
    ${tune.freeze_time ? tr`<button data-timeout ${p.timeout ? 'disabled' : ''} title="Один раз за половину: +${tune.timeout_bonus} с">+${tune.timeout_bonus} с</button>` : ''}`;
}
// ---- Round look: radar, clean map in the fight, ghosts where an enemy was seen, crosses on bodies ----
const radar = { base: null, k: 1, w: 0, h: 0 };
/** Paint the radar's map once from the nav grid: floors shaded by level, walls dark, sand around. */
function buildRadarBase() {
  const W = NX * R, D = NZ * R, K = 5, w = NX * K, h = NZ * K, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
  const layer = f => { const a = Float32Array.from({ length: NX * NZ }, (_, i) => f(i) ? 1 : 0); blurCells(a, new Float32Array(NX * NZ), 1); // soft cells, cut again at a finer scale: smooth outlines
    return (px, pz) => { const gx = Math.max(0, Math.min(NX - 1.001, px / K - 0.5)), gz = Math.max(0, Math.min(NZ - 1.001, pz / K - 0.5)), ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, i = iz * NX + ix; return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fz) + (a[i + NX] * (1 - fx) + a[i + NX + 1] * fx) * fz; }; };
  const see = layer(i => NAV.sight[i] === '1'), up = layer(i => NAV.h[i] > 15), low = layer(i => NAV.h[i] < -10);
  for (let pz = 0; pz < h; pz++) for (let px = 0; px < w; px++) { const v = Math.max(0, Math.min(1, (see(px, pz) - 0.5) * 6 + 0.5)), col = up(px, pz) > 0.5 ? [214, 190, 150] : low(px, pz) > 0.5 ? [120, 104, 84] : [176, 152, 116];
    im.data.set([52 + (col[0] - 52) * v, 40 + (col[1] - 40) * v, 28 + (col[2] - 28) * v, 235], (pz * w + px) * 4); }
  x.putImageData(im, 0, 0); radar.base = c; radar.W = W; radar.D = D;
}
/** The history of the fight, from its first second until the next round begins: the way of every own fighter, of an enemy only where he was in sight; after the round everybody's (the person's rule, 2026-12-31). */
function drawTrails(x, P, dpr) {
  const over = state.phase !== 'live'; x.lineJoin = x.lineCap = 'round'; x.lineWidth = 1.6 * dpr;
  for (const u of units) { const mine = u.side === state.side || match.spectate, pts = mine || over ? [...u.trail, u] : u.seenTrail || []; x.strokeStyle = u.side === 'atk' ? '#5aa0ff' : '#ff8a2a'; x.globalAlpha = u.alive ? 0.75 : 0.5; x.beginPath(); let on = false;
    for (const p of pts) { if (!p) { on = false; continue; } const [a, b] = P(p.x, p.z); if (on) x.lineTo(a, b); else x.moveTo(a, b); on = true; } x.stroke();
    if ((mine || over) && u.trail[0]) { const [a, b] = P(u.trail[0].x, u.trail[0].z); x.beginPath(); x.arc(a, b, 2 * dpr, 0, 7); x.stroke(); } }
  x.globalAlpha = 1;
}
function drawRadar() {
  const cv = $('#radar'); if (!cv || !radar.base || !state) return;
  const show = !$('#ui').hidden && (scene === 'plan' || scene === 'play' || scene === 'results'); cv.hidden = !show; if (!show) return;
  const css = cv.clientWidth, dpr = Math.min(devicePixelRatio, 2), pw = Math.round(css * dpr), ph = Math.round(cv.clientHeight * dpr);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const x = cv.getContext('2d'), k = Math.min(pw / radar.W, ph / radar.D), ox = (pw - radar.W * k) / 2, oz = (ph - radar.D * k) / 2, f = nearZ(), P = (px, pz) => f > 0 ? [ox + px * k, oz + pz * k] : [ox + (radar.W - px) * k, oz + (radar.D - pz) * k]; // turned like the map
  x.clearRect(0, 0, pw, ph); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; if (f < 0) { x.save(); x.translate(pw, ph); x.rotate(Math.PI); } x.drawImage(radar.base, ox, oz, radar.W * k, radar.D * k); if (f < 0) x.restore();
  // plant
  x.fillStyle = 'rgba(229,48,42,.45)'; { const X = plantCells.map(p => p.x), Z = plantCells.map(p => p.z), [a, b] = P(Math.min(...X) - R / 2, Math.min(...Z) - R / 2), [c, d] = P(Math.max(...X) + R / 2, Math.max(...Z) + R / 2); x.fillRect(a, b, c - a, d - b); }
  const [bx, bz] = P(bomb.x, bomb.z); if (bomb.planted) { x.fillStyle = bomb.exploded ? '#555' : '#ff3030'; x.fillRect(bx - 3 * dpr, bz - 3 * dpr, 6 * dpr, 6 * dpr); }
  // camera view centre
  const [cx, cz] = P(controls.target.x, controls.target.z); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = dpr; x.strokeRect(cx - 8 * dpr, cz - 8 * dpr, 16 * dpr, 16 * dpr);
  const live = state.phase !== 'plan'; if (live) drawTrails(x, P, dpr);
  const dot = (u, col, r) => { const [a, b] = P(u.x, u.z); x.beginPath(); x.arc(a, b, r * dpr, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 1.5 * dpr; x.strokeStyle = '#120c07'; x.stroke();
    if (u.face !== undefined && u.alive) { x.beginPath(); x.moveTo(a, b); x.lineTo(a + f * Math.sin(u.face) * r * 2.2 * dpr, b + f * Math.cos(u.face) * r * 2.2 * dpr); x.strokeStyle = col; x.stroke(); } };
  const cross = (px, pz, col) => { const [a, b] = P(px, pz), s = 4 * dpr; x.strokeStyle = col; x.lineWidth = 2.2 * dpr; x.beginPath(); x.moveTo(a - s, b - s); x.lineTo(a + s, b + s); x.moveTo(a + s, b - s); x.lineTo(a - s, b + s); x.stroke(); };
  for (const u of units) {
    const mine = u.side === state.side || match.spectate, col = u.side === 'atk' ? '#5aa0ff' : '#ff8a2a';
    if (!u.alive) { if (mine || u.seenAt || state.phase === 'over') cross(u.x, u.z, mine ? '#2f8cff' : '#ff3030'); continue; }
    if (mine || !live || u.seen || state.phase === 'over') dot(u, col, mine ? 3.6 : 3.2);
    else { const k = state.intel && state.intel[state.side].get(u.id); if (k && ghostShown(k)) { const [a, b] = P(k.x, k.z); x.fillStyle = `rgba(255,80,64,${0.25 + 0.65 * (1 - (state.t - k.t) / tune.ghost_time)})`; x.beginPath(); x.arc(a, b, 3 * dpr, 0, 7); x.fill(); } }
  }
}
const ghostMat = new THREE.MeshLambertMaterial({ color: 0xff4a30, emissive: 0x8a1a0c, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false }); // shows through walls: from a low camera a wall would hide it
const ghosts = [];
/** A see-through red figure where an enemy was last seen; each has its own material, since they fade apart. */
function ghostFor(k, look) {
  if (!ghosts[k] || ghosts[k].look !== look) {
    if (ghosts[k]) scene3.remove(ghosts[k].m.wrap);
    const m = makeModel(look), mat = ghostMat.clone(); m.wrap.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
    scene3.add(m.wrap); ghosts[k] = { m, look, mat, low: null }; poseGhost(ghosts[k], true);
  }
  return ghosts[k];
}
/** Crouching or standing, as he was seen. */
function poseGhost(g, low) { if (g.low === low) return; g.low = low; play(g.m, low ? 'crouch_idle' : 'idle', 0); g.m.mixer.update(0.3); }
/** On a body: a big red cross on the ground and a pulsing red ring. */
function markBody(u) {
  if (u.view.body_x) return;
  // the person's rule: enemies get a red cross, own fighters a blue one; no ring; 10% bolder and half as long as before
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: u.side === state.side ? 0x2f8cff : 0xff2a20, transparent: true, opacity: 0.95, depthTest: false });
  for (const a of [Math.PI / 4, -Math.PI / 4]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.46), mat); b.rotation.set(-Math.PI / 2, 0, a); b.renderOrder = 8; g.add(b); }
  g.position.y = 0.12;
  u.view.wrap.add(g); u.view.body_x = g;
}
function drawBodies(t) {
  for (const u of units) if (!u.alive && u.view.body_x) u.view.body_x.rotation.y = -u.view.wrap.rotation.y;
}

// ---- Footsteps: when a foot lands (the sounds themselves are in snd.js) ----
let stepAcc = new Map();
function stepSounds(dt) {
  for (const u of units) { if (!u.alive || !u.moving || !(u.side === state.side || u.seen)) continue;
    const a = (stepAcc.get(u) || 0) + dt * moveSpeed(u); if (a >= (u.gait === 'run' ? 1.6 : 1.1)) { stepAcc.set(u, 0); stepSound(u); } else stepAcc.set(u, a); }
}
