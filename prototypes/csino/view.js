'use strict';
// Сцена 3D: камера, свет, загрузка моделей, вид бойцов, фигуры на карте до боя.
// ---- 3D -------------------------------------------------------------------------------
const view = $('#view');
const renderer = new THREE.WebGLRenderer({ antialias: !CHEAP, stencil: true });
renderer.setPixelRatio(CHEAP ? 0.5 : Math.min(devicePixelRatio, TOUCH ? 1.5 : 2)); // a phone draws at 1.5x: sharp enough, and keeps it smooth
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = !CHEAP; renderer.shadowMap.type = THREE.PCFShadowMap;
view.appendChild(renderer.domElement);
const canvas = renderer.domElement;
const scene3 = new THREE.Scene();
scene3.background = new THREE.Color(0x2a2016);
const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 700);
const controls = new THREE.OrbitControls(cam, canvas);
controls.enableDamping = true; controls.maxPolarAngle = 1.35; controls.minDistance = 6; controls.maxDistance = 460;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
canvas.addEventListener('contextmenu', e => e.preventDefault());
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }; // one finger slides, two fingers pinch to zoom and twist to turn
controls.screenSpacePanning = false; controls.zoomToCursor = true;
scene3.add(new THREE.HemisphereLight(0xd6e2fb, 0xb09a80, 1.6)); // blue sky in the shade, warm light back off the ground
const sun = new THREE.DirectionalLight(0xffeccf, 4.4);
sun.castShadow = true; sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, far: 160 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2; // no stripes on walls the sun only grazes
scene3.add(sun, sun.target);
function resize() { layoutMode(); const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (heldRect) holdView(); applyView(); }
// The resize listener is in main.js.
const MAPC = new THREE.Vector3(NX * R / 2, 0, NZ * R / 2 + 2);
/** Colours of the map's rims and of the far land, and the textures of assets/skin.js once they are in. */
const LOOK = { cap: 0xd9cbb4, sky: 0x77695a, tex: {} };
/** The part of the screen the map shows through on a phone: between the header, the open sheet and the footer. */
let pull = null; // the camera drawing back after the start: {t, k: share done, from, target, lens}
let heldRect = null; // before the fight the open part is measured once, when the camera is set: opening a panel or picking a fighter must not shift the picture (the person's rule, 2026-12-24)
const holdView = () => { heldRect = null; topAt = -1; const r = openRect(), m = document.body.classList.contains('m');
  if (m && innerWidth > innerHeight && document.body.classList.contains('buying')) { const t = topEdge(); heldRect = { left: 0, top: t, width: innerWidth, height: innerHeight * 0.55 - t }; return; } // a phone on its side: the purchase covers the map, so what counts is the gap the plan leaves
  heldRect = !m && !(state && state.side === 'def') ? { ...r, left: r.left + 184, width: r.width - 184 } : r; }; // on a computer the radar of the plan would cover the first fighter of the row
function openRect() { if (heldRect && scene === 'plan' && state.phase === 'plan') return heldRect; const B = document.body.classList, t = topEdge(), bot = q => $(q).getBoundingClientRect().top; if (B.contains('buying') && !$('#buy').hidden) { const b = bot('#buy'); if (b - t > 40) return { left: 0, top: t, width: innerWidth, height: b - t }; } // the buy screen: the squad stands above the panel
  if (scene === 'results' && REPLAY.on) { const b = bot('#replay'); if (b - t > 40) return { left: 0, top: t, width: innerWidth, height: b - t }; } // the replay: between the cards and its bar
  if (B.contains('planning') && !B.contains('buying') && !$('#dock').hidden) { const b = bot('#dock'); if (b - t > 40) return { left: 0, top: t, width: innerWidth, height: b - t }; } // planning: between the bar and the cards
  if (!B.contains('m') && scene === 'play' && $('#foot').firstChild) { const b = bot('#foot'), c = t + 44; if (b - c > 40) return { left: 0, top: c, width: innerWidth, height: b - c }; } // the fight on a computer: between the cards and the buttons
  const r = B.contains('m') && !$('#ui').hidden ? $('#mid').getBoundingClientRect() : null; const low = innerWidth > innerHeight ? t + 40 : t; if (r && scene === 'play' && r.bottom - low > 40) return { left: r.left, top: low, width: r.width, height: r.bottom - low }; // under the buttons that hang below the clock
  return r && r.height > 40 ? r : { left: 0, top: 0, width: innerWidth, height: innerHeight }; }
/** Height that fits W x D metres of floor into the open part of the screen (42° lens, seen from above). */
function fitDist(W, D) { const r = openRect(), t = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); return Math.min(450, Math.max(D / (t * r.height / innerHeight), W / (t * cam.aspect * r.width / innerWidth))); }
/** On a phone the lens centre moves to the middle of the open part, so the map is never under a panel. Right after the start it slides there together with the camera. */
let lensAt = { x: 0, y: 0 };
function applyView() {
  const r = openRect(), w = innerWidth, h = innerHeight; let x = w / 2 - (r.left + r.width / 2), y = h / 2 - (r.top + r.height / 2);
  if (pull && scene === 'play') { const k = pull.k; x = pull.lens.x + (x - pull.lens.x) * k; y = pull.lens.y + (y - pull.lens.y) * k; }
  lensAt = { x, y }; if (x || y) cam.setViewOffset(w, h, x, y, w, h); else cam.clearViewOffset();
}
/** Whose end of the map lies near the player: the attack's start or, for the defence, the plant (the person's rule, 2026-12-28). */
const fromT = () => !!state && !(match.spectate && scene !== 'plan') && (state.paused != null ? state.viewSide : state.side) === 'def'; // two players at one screen watch the fight from the attack's end
const nearZ = () => fromT() ? -1 : 1; // where the camera stands from its target: +1 on the attack's side
const toCamera = () => fromT() ? 1.25 + Math.PI : 1.25; // how a fighter turns to face the camera (the rifle stance stands side-on)
let turned = null; const plantSide = []; // what stands behind the plant and hides it from that end: walls, their fittings, houses, palms
/** Turn the things that depend on the end the player looks from. Only the picture: nobody can walk or see past those walls. */
function faceSide() {
  const t = fromT(); if (t === turned) return; turned = t; camOff.z = t ? -18 : 18;
  for (const o of plantSide) o.visible = !t;
  for (const [l, d] of [[plantLab, 3], [spawnLab, 2.6]]) if (l) l.position.z = l.userData.z - nearZ() * d; // the words stand beyond the place, away from the player
}
function frameMap() {
  faceSide();
  const m = document.body.classList.contains('m'); if (scene === 'plan') { holdView(); applyView(); }
  if (state && state.phase === 'plan' && bomb && (state.side === 'def' || planStep === 'plan')) { // planning: every hiding place, for the attack also its starts, in the open part of the screen
    const [x, z, w, d] = state.side === 'def' ? MAPDATA.plan_view : MAPDATA.plan_view_atk, H = fitDist(w, d); controls.target.set(x, 0, z); cam.position.set(x, H, z + nearZ() * H * 0.1); return; }
  const H = m ? fitDist(56, 92) : 132;
  controls.target.copy(MAPC); cam.position.set(MAPC.x, H, MAPC.z + nearZ() * H * 0.16); sun.target.position.copy(MAPC); sun.position.set(MAPC.x + 34, 52, MAPC.z + 20); }

const loader = new THREE.GLTFLoader();
/** Pictures in KTX2 stay packed on the video card and take an eighth of the memory. The unpacker comes from vendor/basis.js, not over fetch, so the game also opens from a file. */
const ktx = new THREE.KTX2Loader().detectSupport(renderer).setWorkerLimit(TOUCH ? 2 : 4);
{ const load = THREE.FileLoader.prototype.loadAsync; ktx.init = function () { // its own init, only handed the two files instead of loading them
  if (!this.transcoderPending) { THREE.FileLoader.prototype.loadAsync = u => Promise.resolve(/wasm$/.test(u) ? b64buf(window.BASIS.wasm) : window.BASIS.js); try { THREE.KTX2Loader.prototype.init.call(this); } finally { THREE.FileLoader.prototype.loadAsync = load; } this.transcoderPending.then(() => { delete window.BASIS; }); }
  return this.transcoderPending; }; }
loader.setKTX2Loader(ktx); loader.setMeshoptDecoder(THREE.MeshoptDecoder);
const PACKED = c => c.workerConfig.etc2Supported || c.workerConfig.etc1Supported || c.workerConfig.bptcSupported || c.workerConfig.dxtSupported;
function b64buf(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
/** Load one model and see that every picture in it really came out: a phone short of memory drops some, and a figure without them is white or black. Tried three times. */
async function loadModel(b64, colour = Infinity, rest = Infinity) {
  let g, lost = 1;
  for (let k = 0; k < 3 && lost; k++) {
    if (k) await new Promise(ok => setTimeout(ok, 250 * k));
    g = await loader.parseAsync(b64buf(b64), ''); lost = 0;
    for (const [i, d] of (g.parser.json.materials || []).entries()) { const p = d.pbrMetallicRoughness || {}, m = await g.parser.getDependency('material', i); if (p.baseColorTexture && !m.map || p.metallicRoughnessTexture && !m.roughnessMap || d.normalTexture && !m.normalMap) lost++; }
  }
  if (lost) throw new Error(tr('не раскрылись картинки модели'));
  if (TOUCH) for (const [t, base] of texturesOf(g.scene)) if (!(t.isCompressedTexture && PACKED(ktx))) await shrink(t, base ? colour : rest); // packed pictures are small enough as they are
  return g;
}
/** Every texture under root once, with a mark for the ones that carry colour. */
function texturesOf(root) {
  const all = new Map(); root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) { const t = m[k]; if (t && t.image) all.set(t, all.get(t) || k === 'map'); } }); return all;
}
/** Bring a picture down to `cap` pixels on its long side: on a phone the figures are a finger tall, and every halving frees three quarters of its memory. */
async function shrink(t, cap) {
  const im = t.image, w = im.width, h = im.height, k = cap / Math.max(w, h); if (!(k < 1)) return;
  if (t.isCompressedTexture) { const mips = t.mipmaps.filter(m => Math.max(m.width, m.height) <= cap); if (mips.length) { t.dispose(); t.mipmaps = mips; t.image = { width: mips[0].width, height: mips[0].height }; t.needsUpdate = true; } return; } // a packed picture only drops its largest sizes
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); if (!x) return; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  try { t.image = await createImageBitmap(c); c.width = c.height = 0; } catch (e) { t.image = c; }
  t.needsUpdate = true; if (im.close) im.close();
}
/** Send a figure's pictures to the video card now, not in the middle of a round. If it answers "out of memory", they go again at half the size: a picture that did not fit draws as plain black. */
async function upload(root) {
  const gl = renderer.getContext(); while (gl.getError()) if (gl.isContextLost()) return;
  for (const t of texturesOf(root).keys()) for (let k = 0; k < 3; k++) { renderer.initTexture(t); if (gl.getError() !== gl.OUT_OF_MEMORY) break; console.warn('texture memory', t.image.width); t.dispose(); await shrink(t, t.image.width / 2); }
}
// ---- Light copies: the same model with a quarter of its triangles, drawn into shadows and when it is far, where nobody can tell ----
const LOD_FAR = { fighter: TOUCH ? 17 : 22, prop: TOUCH ? 20 : 28 }; // metres from the camera
/** Put the light copy behind the full one in the same index, so both share their corners; which of the two is drawn is a matter of the draw range. */
function addLight(root, ratio) {
  root.traverse(m => { const g = m.isMesh && m.geometry; if (!g || !g.index || g.userData.light || g.index.count < 1500 || !THREE.MeshoptSimplifier.supported) return;
    const P = g.attributes.position, n = g.index.count, pos = new Float32Array(P.count * 3), ix = new Uint32Array(n); for (let i = 0; i < P.count; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); } for (let i = 0; i < n; i++) ix[i] = g.index.getX(i);
    const [low] = THREE.MeshoptSimplifier.simplify(ix, pos, 3, Math.floor(n * ratio / 3) * 3, 0.03), all = new (P.count > 65535 ? Uint32Array : Uint16Array)(n + low.length); all.set(ix); all.set(low, n);
    g.setIndex(new THREE.BufferAttribute(all, 1)); g.userData.light = { from: n, n: low.length }; g.setDrawRange(0, n); });
}
/** Let the meshes under root use their light copies. */
function useLight(root, far) {
  root.traverse(m => { const g = m.isMesh && m.geometry, L = g && g.userData.light; if (!L) return; const full = () => g.setDrawRange(0, L.from), low = () => g.setDrawRange(L.from, L.n);
    m.onBeforeShadow = low; m.onAfterShadow = m.onAfterRender = full; m.onBeforeRender = (r, s, c) => { const e = m.matrixWorld.elements, p = c.matrixWorld.elements; if (Math.hypot(e[12] - p[12], e[13] - p[13], e[14] - p[14]) > far) low(); }; });
}
function parallelTraverse(a, b, cb) { cb(a, b); for (let i = 0; i < a.children.length; i++) parallelTraverse(a.children[i], b.children[i], cb); }
/** Clone a skinned model so each fighter animates on its own skeleton. */
function cloneSkinned(src) {
  const srcOf = new Map(), cloneOf = new Map(), c = src.clone();
  parallelTraverse(src, c, (s, d) => { srcOf.set(d, s); cloneOf.set(s, d); });
  c.traverse(n => {
    if (!n.isSkinnedMesh) return;
    const s = srcOf.get(n);
    n.skeleton = s.skeleton.clone(); n.bindMatrix.copy(s.bindMatrix);
    n.skeleton.bones = s.skeleton.bones.map(b => cloneOf.get(b)); n.bind(n.skeleton, n.bindMatrix);
  });
  return c;
}
let models = {}, mapRoot = null, floorMeshes = [];
const UNIT_H = 1.8;
// ---- The fighters' looks: three different ones a side, or the earlier single one, which is lighter (looks only, all fighters are equal) ----
const FIGHTERS = { new: ['attack1', 'attack2', 'attack3', 'defense1', 'defense2', 'defense3'], old: ['attack', 'defense'] };
let looks = 'new', looksNote = '';
/** Which model a fighter wears. */
const lookOf = f => (f.side === 'atk' ? 'attack' : 'defense') + (looks === 'new' ? (f.i || 0) % 3 + 1 : '');
const store = { get(k) { try { return localStorage.getItem('csino.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('csino.' + k, v); } catch (e) { /* a page without storage */ } } };
const addScript = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = () => { e.remove(); ok(); }; e.onerror = () => { e.remove(); no(new Error(src)); }; document.head.append(e); });
/** Load one set of fighters; only the chosen set is ever downloaded. */
async function loadFighters(set, tick = () => {}) {
  const got = {};
  for (const [k, id] of FIGHTERS[set].entries()) { tick(k / FIGHTERS[set].length); await addScript(`assets/${id}.glb.js`); const b = window.GLB[id]; delete window.GLB[id]; const g = await loadModel(b, 1024, 512);
    // a fighter's own cloth gives back a little light, or a dark uniform in the shade turns into a black blot from above
    g.scene.traverse(o => { if (o.isMesh && o.material.map) { o.material.emissiveMap = o.material.map; o.material.emissive.set(0xffffff); o.material.emissiveIntensity = tune.fighter_lift; } });
    await upload(g.scene); addLight(g.scene, 0.22); got[id] = prepModel(g); }
  const was = models; models = got; looks = set; for (const id in got) gripFrame(id); if (!CHEAP) makePortraits();
  for (const id in was) { for (const t of texturesOf(was[id].scene).keys()) t.dispose(); was[id].scene.traverse(o => o.isMesh && o.geometry.dispose()); }
}
function makeModel(side) {
  const g = models[side], o = cloneSkinned(g.scene);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
  useLight(o, LOD_FAR.fighter); o.scale.setScalar(g.k); o.position.set(-g.cx, -g.minY, -g.cz);
  const wrap = new THREE.Group(), body = new THREE.Group(); body.add(o); wrap.add(body);
  const mixer = new THREE.AnimationMixer(o), actions = {};
  for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
  const B = n => o.getObjectByName(n), v = { side, wrap, body, mixer, actions, cur: null, curName: '', bones: { hand: B('RightHand'), arm: B('LeftArm'), elbow: B('LeftForeArm'), left: B('LeftHand') } };
  armHold(v); return v;
}
function prepModel(g) {
  g.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g.scene, true), k = UNIT_H / (box.max.y - box.min.y);
  g.k = k; g.minY = box.min.y * k; g.cx = (box.min.x + box.max.x) / 2 * k; g.cz = (box.min.z + box.max.z) / 2 * k;
  for (const c of g.animations) for (const t of c.tracks) {
    if (/position$/.test(t.name) && /hips/i.test(t.name)) { const v = t.values, x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } }
  }
  return g;
}
function play(m, name, fade = 0.2, speed = 1) {
  const a = m.actions[name]; if (!a) return;
  a.timeScale = speed;
  if (m.curName === name) return;
  a.reset().setEffectiveWeight(1).fadeIn(fade).play();
  if (m.cur) m.cur.fadeOut(fade);
  m.cur = a; m.curName = name;
}

// Map overlays: zones, routes, markers.
const overlay = new THREE.Group(); scene3.add(overlay);
let spotGeo = null, spotMats = null;
const spotDepth = new THREE.MeshBasicMaterial({ colorWrite: false }); // drawn first, so only the figure's front shows through the glass
/** The real defender with his rifle, posed once and shared by all the hiding places: same model and textures, grey and see-through.
 *  Vertices closer than 1.5 cm (3 cm on a phone, and close on the texture) are merged, so eighteen of them stay light. */
function buildSpotFigure() {
  const m = makeModel(lookOf({ side: 'def' })); holdGun(m, 'rifle_a'); play(m, 'idle', 0); m.mixer.update(0.3); m.wrap.updateMatrixWorld(true);
  const pos = [], uv = [], cell = [], idx = [], v = new THREE.Vector3(), C = TOUCH ? 0.03 : 0.015; spotGeo = new THREE.BufferGeometry(); spotMats = [];
  m.wrap.traverseVisible(o => { if (!o.isMesh) return; if (o.isSkinnedMesh) o.skeleton.update();
    const g = o.geometry, n = g.attributes.position.count, t = g.attributes.uv, id = new Int32Array(n), at = new Map(), start = idx.length;
    for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); const a = t ? t.getX(i) : 0, b = t ? t.getY(i) : 0, p = Math.round(v.x / C) + ',' + Math.round(v.y / C) + ',' + Math.round(v.z / C), k = p + ',' + Math.round(a * 12) + ',' + Math.round(b * 12);
      if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(v.x, v.y, v.z); uv.push(a, b); cell.push(p); } id[i] = at.get(k); }
    const ix = g.index, end = g.userData.light ? g.userData.light.from : ix ? ix.count : n; for (let i = 0; i < end; i += 3) { const [a, b, c] = [0, 1, 2].map(q => id[ix ? ix.getX(i + q) : i + q]); if (cell[a] !== cell[b] && cell[b] !== cell[c] && cell[a] !== cell[c]) idx.push(a, b, c); }
    spotGeo.addGroup(start, idx.length - start, spotMats.length);
    const mat = new THREE.MeshLambertMaterial({ map: [].concat(o.material)[0].map || null, transparent: true, opacity: 0.75, depthWrite: false });
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(0.45 + 0.9 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));'); };
    spotMats.push(mat); });
  spotGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); spotGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); spotGeo.setIndex(idx); spotGeo.computeVertexNormals();
  const N = spotGeo.attributes.normal, sum = new Map(); cell.forEach((p, i) => { const a = sum.get(p) || new THREE.Vector3(); a.x += N.getX(i); a.y += N.getY(i); a.z += N.getZ(i); sum.set(p, a); }); // smooth over the texture's seams
  cell.forEach((p, i) => { v.copy(sum.get(p)).normalize(); N.setXYZ(i, v.x, v.y, v.z); });
}
/** Life size up close; from high above a little larger, and the mark on the chest larger still, or neither would be seen. */
function sizeSpots() {
  const k = THREE.MathUtils.clamp(cam.position.y / 95, 1, 1.5), q = 0.55 * Math.max(1, cam.position.y / 45);
  if (plantLab) plantLab.visible = scene === 'plan' && cam.position.y > 30; // close up the big word only stands in the way
  for (const g of slotGfx.children) { const [fig, deep, mark] = g.children; fig.scale.setScalar(k); deep.scale.setScalar(k); mark.position.set(0, 1.2 * k, 0); mark.scale.set(4 * q, q, 1);
}
}
/** A figure gives way to the player's own fighter who stands there. */
function drawSpots() { slotGfx.children.forEach((g, k) => { const s = slots[k]; g.visible = state.side !== 'def' || !(state.phase === 'plan' ? state.fighters.some(f => f.slot === s.name) : units.some(u => u.alive && u.side === 'def' && u.slot === s.name && Math.hypot(u.x - s.x, u.z - s.z) < 1.5)); }); }
const zoneMeshes = {}, slotGfx = new THREE.Group(); overlay.add(slotGfx);
let plantCells = [], spawnLab = null, spawnSheet = null, plantLab = null;
function buildZones() {
  computeZoneCells();
  for (const zn of MAPDATA.zones) {
    const cells = [];
    for (let i = 0; i < NX * NZ; i++) {
      if (!walkable(i) || bridgeCell[i]) continue;
      const x = ((i % NX) + .5) * R, z = (Math.floor(i / NX) + .5) * R;
      if (zoneAt(x, z) === zn) cells.push([x, NAV.h[i] / 10 + 0.06, z]);
    }
    // one solid sheet: full-size cells, no seams between them
    const pos = new Float32Array(cells.length * 12), idx = [], h = R / 2;
    cells.forEach((c, k) => { pos.set([c[0] - h, c[1], c[2] - h, c[0] + h, c[1], c[2] - h, c[0] + h, c[1], c[2] + h, c[0] - h, c[1], c[2] + h], k * 12); const o = k * 4; idx.push(o, o + 2, o + 1, o, o + 3, o + 2); });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color: zn.color, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
    const im = new THREE.Mesh(sg, mat);
    im.renderOrder = 2; overlay.add(im); zoneMeshes[zn.id] = im;
    const lc = cells.reduce((a, c) => (a[0] += c[0], a[1] = Math.max(a[1], c[1]), a[2] += c[2], a), [0, -9, 0]);
    const lab = textSprite(zn.name.toUpperCase(), zn.color, 96); lab.position.set(lc[0] / cells.length, lc[1] + 2.5, lc[2] / cells.length); lab.scale.set(8, 2, 1);
    overlay.add(lab); zoneMeshes[zn.id].label = lab;
  }
  // one solid sheet for a set of cells: shared look with the zones, no seams
  const sheet = (cells, color, opacity) => { const pos = new Float32Array(cells.length * 12), idx = [], h = R / 2;
    cells.forEach((c, k) => { pos.set([c[0] - h, c[1], c[2] - h, c[0] + h, c[1], c[2] - h, c[0] + h, c[1], c[2] + h, c[0] - h, c[1], c[2] + h], k * 12); const o = k * 4; idx.push(o, o + 2, o + 1, o, o + 3, o + 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.renderOrder = 2; return m; };
  // the plant: red, always on show (also during the round)
  { const pl = MAPDATA.plant, cells = [];
    for (let i = 0; i < NX * NZ; i++) { const x = ((i % NX) + .5) * R, z = (Math.floor(i / NX) + .5) * R; if (walkable(i) && !bridgeCell[i] && NAV.h[i] > 12 && inArea(x, z, pl.area)) cells.push([x, NAV.h[i] / 10 + 0.05, z]); }
    plantCells = cells.map(c => ({ x: c[0], y: c[1] - 0.05, z: c[2] }));
    scene3.add(sheet(cells, pl.color, 0.5));
    const g = areaCentre(pl.area), lab = textSprite(pl.name.toUpperCase(), '#ff6b5e', 80); lab.position.set(g.x, 4.6, g.z - 3); lab.userData.z = g.z; lab.scale.set(8, 2, 1); scene3.add(lab); plantLab = lab; }
  // the defence's hiding places: see-through grey standing figures copies of the real fighter, a grey question mark on the chest, shown to both sides while they plan (the person's rule, 2026-12-22)
  for (const s of slots) { const g = new THREE.Group(); g.position.set(s.x, s.y, s.z);
    const m = new THREE.Mesh(spotGeo, spotMats), deep = new THREE.Mesh(spotGeo, spotDepth), q = textSprite('?', '#585858', 120, 'rgba(0,0,0,0)'); q.material.opacity = 0.85;
    m.rotation.y = deep.rotation.y = s.look[0]; deep.renderOrder = 4; m.renderOrder = 5;
    g.add(m, deep, q); slotGfx.add(g); }
  // the attackers' spawn
  const sp = MAPDATA.spawn, cells = [];
  for (let i = 0; i < NX * NZ; i++) { const x = ((i % NX) + .5) * R, z = (Math.floor(i / NX) + .5) * R; if (walkable(i) && inArea(x, z, sp.area)) cells.push([x, NAV.h[i] / 10 + 0.05, z]); }
  spawnSheet = sheet(cells, sp.color, 0.35); overlay.add(spawnSheet);
  const c = areaCentre(sp.area), lab = textSprite(sp.name.toUpperCase(), '#8cbcff', 62); lab.position.set(c.x, 3, c.z - 2.6); lab.userData.z = c.z; lab.scale.set(10, 2.5, 1); overlay.add(lab); spawnLab = lab;
}
/** The land round the map: level with the highest floor (top), but down at the attack's yard on the open side, so it hides nobody there (the person's rule, 2026-12-27). */
const landY = (z, top) => top * (1 - THREE.MathUtils.smoothstep(z, MAPDATA.open.sand[0], MAPDATA.open.sand[1]));
/** The same land west of the map (x <= 0): where only a kerb closes the map (MAPDATA.open.west) it begins at the floor's height and rises going away. */
const landWest = (x, z, top) => { let y = landY(z, top); for (const [z0, z1, h] of MAPDATA.open.west) { const S = THREE.MathUtils.smoothstep, k = S(z, z0 - 6, z0) * (1 - S(z, z1, z1 + 6)) * (1 - S(-x, 2, 20)); y += (Math.min(y, h) - y) * k; } return y; };
/** Take away the outer wall in front of the attack's start: from the camera it hid the fighters. Only the picture changes: nobody can walk or see past the edge of the walk grid. */
function openStart(root) {
  const { x0, x1, z, thick, top } = MAPDATA.open, v = new THREE.Vector3(); let mat = null; root.updateMatrixWorld(true);
  root.traverse(m => { if (!m.isMesh || !(/^Walls/.test(m.name) || m.parent && /^Walls/.test(m.parent.name))) return; const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, keep = [];
    const front = i => v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).z > z - 0.02;
    for (let k = 0; k < n; k += 3) { const t = [0, 1, 2].map(j => I ? I.getX(k + j) : k + j); if (!t.every(front)) keep.push(...t); }
    m.geometry.setIndex(keep); if (m.material.name === 'sandstone') mat = m.material; });
  for (const x of [x0 - thick / 2, x1 + thick / 2]) { const c = new THREE.Mesh(new THREE.BoxGeometry(thick, top + 0.4, thick), mat); c.name = 'Walls_End'; c.position.set(x, top / 2 - 0.2, z + thick / 2); c.castShadow = c.receiveShadow = true; root.add(c); } // the side walls keep their corners
}
/** The same behind the plant for a player of the defence, who looks from there: those walls and what hangs on them go into plantSide, so that they can be put away for him and stand for the attack. Runs last: the walls have their paint by then. */
function openPlant(root) {
  const v = new THREE.Vector3(), inBox = (x, z) => MAPDATA.open.plant.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1); let mat = null; root.updateMatrixWorld(true);
  const walls = []; root.traverse(m => { if (m.isMesh && m.geometry.index && (/^Walls_\d/.test(m.name) || m.parent && /^Walls/.test(m.parent.name) && m.name !== 'Walls_End')) walls.push(m); });
  for (const m of walls) { const P = m.geometry.attributes.position, I = m.geometry.index, keep = [], off = [];
    for (let k = 0; k < I.count; k += 3) { const t = [0, 1, 2].map(j => I.getX(k + j)); (MAPDATA.open.plant.some(([x0, x1, z0, z1]) => t.every(i => { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); return v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1; })) ? off : keep).push(...t); }
    if (!off.length) continue; const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(m.geometry.attributes)) g.setAttribute(n, a); g.setIndex(off); m.geometry.setIndex(keep);
    const part = new THREE.Mesh(g, m.material); part.name = 'Walls_Plant'; part.castShadow = m.castShadow; part.receiveShadow = m.receiveShadow; part.renderOrder = m.renderOrder; m.parent.add(part); part.position.copy(m.position); part.quaternion.copy(m.quaternion); part.scale.copy(m.scale); plantSide.push(part); }
  for (const o of root.children) if (/^(Wall_|Town)/.test(o.name) && (o.name === 'Town' ? o.position.z < 6 && o.position.x > 20 && o.position.x < 60 : inBox(o.position.x, o.position.z - 0.3))) plantSide.push(o);
}
/** Sand fills every void of the map (solid blocks between corridors and the land around it), level with the
 *  highest floor it touches, so no black gaps show from above. */
function buildSand() {
  const N = NX * NZ, lvl = new Float32Array(N).fill(NaN), q = [];
  for (let i = 0; i < N; i++) if (NAV.sight[i] === '1') { lvl[i] = NAV.h[i] / 10; q.push(i); }
  let maxLvl = -9; for (const i of q) maxLvl = Math.max(maxLvl, lvl[i]);
  while (q.length) { // layer by layer; a void cell takes the highest floor among the first it meets
    const next = [], seen = new Map();
    for (const i of q) { const x = i % NX, z = (i - x) / NX;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue;
        const j = nz * NX + nx; if (!Number.isNaN(lvl[j])) continue; const v = seen.get(j); if (v === undefined) { seen.set(j, lvl[i]); next.push(j); } else seen.set(j, Math.max(v, lvl[i])); } }
    for (const j of next) lvl[j] = seen.get(j); q.length = 0; q.push(...next);
  }
  for (let i = 0; i < N; i++) { const x = i % NX, z = (i - x) / NX; if (NAV.sight[i] !== '1' && (x === 0 || z === 0 || x === NX - 1 || z === NZ - 1)) lvl[i] = x ? landY((z + .5) * R, maxLvl) : landWest(0, (z + .5) * R, maxLvl); } // the rim meets the land around
  const pos = [], uv = [], idx = [];
  const quad = (x0, z0, x1, z1, y) => { const k = pos.length / 3; pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1); uv.push(x0 / 8, z0 / 8, x1 / 8, z0 / 8, x1 / 8, z1 / 8, x0 / 8, z1 / 8); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
  const solid = i => NAV.sight[i] !== '1'; // smooth the heights over the voids, then share the corners: slopes, no steps
  for (let pass = 0; pass < 40; pass++) { const l0 = lvl.slice(); for (let i = 0; i < N; i++) { if (!solid(i)) continue; const x = i % NX; let sum = 0, n = 0; for (const j of [x > 0 ? i - 1 : -1, x < NX - 1 ? i + 1 : -1, i - NX, i + NX]) if (j >= 0 && j < N && solid(j)) { sum += l0[j]; n++; } if (n === 4) lvl[i] = sum / 4; } }
  const corner = (x, z) => { let sum = 0, n = 0; for (const [a, b] of [[x - 1, z - 1], [x, z - 1], [x - 1, z], [x, z]]) if (a >= 0 && b >= 0 && a < NX && b < NZ && solid(b * NX + a)) { sum += lvl[b * NX + a]; n++; } return sum / n - 0.02; };
  const vid = new Map(), vert = (x, z) => { const key = z * (NX + 1) + x; let k = vid.get(key); if (k === undefined) { k = pos.length / 3; vid.set(key, k); pos.push(x * R, corner(x, z), z * R); uv.push(x * R / 8, z * R / 8); } return k; };
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (solid(z * NX + x)) { const a = vert(x, z), b = vert(x + 1, z), c = vert(x + 1, z + 1), d = vert(x, z + 1); idx.push(a, c, b, a, d, c); }
  const W = NX * R, D = NZ * R, F = 400, y = maxLvl - 0.02; // the land around the map
  quad(-F, -F, W + F, 0, y); quad(-F, D, W + F, D + F, landY(D, maxLvl) - 0.02);
  const slope = (x0, x1) => { for (let z = 0; z <= NZ; z++) { const k = pos.length / 3, h = x => (x <= 0 ? landWest(x, z * R, maxLvl) : landY(z * R, maxLvl)) - 0.02; pos.push(x0, h(x0), z * R, x1, h(x1), z * R); uv.push(x0 / 8, z * R / 8, x1 / 8, z * R / 8); if (z) idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } };
  const west = [-F, -20, -16, -12, -8, -5, -2, 0]; for (let k = 1; k < west.length; k++) slope(west[k - 1], west[k]); slope(W, W + F);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#8c867c'; x.fillRect(0, 0, 256, 256);
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; // a fixed pattern, not the game's dice
  for (let k = 0; k < 9000; k++) { const l = 46 + r() * 14; x.fillStyle = `hsla(36,${7 + r() * 6}%,${l}%,${0.2 + r() * 0.3})`; x.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 })); m.receiveShadow = true; scene3.add(m);
  m.material.onBeforeCompile = sh => { sh.uniforms.noiseTex = { value: LOOK.tex.noise }; sh.uniforms.skyT = FOG.u.skyT; sh.fragmentShader = 'uniform sampler2D noiseTex; uniform float skyT;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= (0.5 + 0.18 * texture2D(noiseTex, vMapUv / 6.0).r + 0.1 * texture2D(noiseTex, vMapUv / 1.7).g) * vec3(1.06, 1.0, 0.9) * (1.0 - 0.16 * smoothstep(0.5, 0.72, texture2D(noiseTex, vMapUv * 8.0 / 95.0 + skyT * vec2(0.006, 0.0025)).r));\n diffuseColor.rgb += 0.022 * smoothstep(0.55, 0.85, texture2D(noiseTex, mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * vec2(0.3, 0.9) - skyT * vec2(0.03, 0.0)).g) * smoothstep(0.4, 0.7, texture2D(noiseTex, vMapUv / 5.3 - skyT * 0.004).b);'); }; // wide soft patches, so the tile never shows
  scene3.background = new THREE.Color(LOOK.sky);
}
/** Roofs over the closed blocks inside the map. Not built since 2026-12-21: the person found them ugly. Kept for reference: a flat clay roof a little below
 *  the wall tops, so the walls' rims still show when the map is seen from above. */
function buildRoofs() {
  const N = NX * NZ, D = new Int16Array(N).fill(999), q = [];
  for (let i = 0; i < N; i++) if (NAV.sight[i] === '1') { D[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % NX; for (const j of [x > 0 ? i - 1 : -1, x < NX - 1 ? i + 1 : -1, i - NX, i + NX]) if (j >= 0 && j < N && D[j] > D[i] + 1) { D[j] = D[i] + 1; q.push(j); } }
  const T = 3, comp = new Int32Array(N).fill(-1), comps = [];
  for (let s0 = 0; s0 < N; s0++) { if (D[s0] < T || comp[s0] >= 0) continue;
    const cells = [s0], id = comps.length; comp[s0] = id; let border = false;
    for (let h = 0; h < cells.length; h++) { const i = cells[h], x = i % NX, z = (i - x) / NX; if (x === 0 || z === 0 || x === NX - 1 || z === NZ - 1) border = true;
      for (const j of [x > 0 ? i - 1 : -1, x < NX - 1 ? i + 1 : -1, i - NX, i + NX]) if (j >= 0 && j < N && D[j] >= T && comp[j] < 0) { comp[j] = id; cells.push(j); } }
    comps.push({ cells, border }); }
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), pos = [], idx = [];
  for (const c of comps) {
    if (c.border || c.cells.length < 12) continue;
    // grow back toward the walls (under their tops), stopping at the floor
    const set = new Set(c.cells); let front = c.cells.slice();
    for (let k = 0; k < T - 1; k++) { const nf = []; for (const i of front) { const x = i % NX; for (const j of [x > 0 ? i - 1 : -1, x < NX - 1 ? i + 1 : -1, i - NX, i + NX]) if (j >= 0 && j < N && D[j] > 0 && !set.has(j)) { set.add(j); nf.push(j); } } front = nf; }
    // wall top: rays straight down onto the cells next to this block's edge
    const tops = []; for (const i of front.filter((_, k) => k % 3 === 0).slice(0, 40)) { const x = ((i % NX) + .5) * R, z = (Math.floor(i / NX) + .5) * R; ray.set(new THREE.Vector3(x, 40, z), down); const hit = mapRoot && ray.intersectObject(mapRoot, true)[0]; if (hit) tops.push(hit.point.y); }
    if (!tops.length) continue; tops.sort((a, b) => a - b); const y = tops[Math.floor(tops.length * 0.8)] - 0.3;
    for (const i of set) { const x0 = (i % NX) * R, z0 = Math.floor(i / NX) * R, k = pos.length / 3; pos.push(x0, y, z0, x0 + R, y, z0, x0 + R, y, z0 + R, x0, y, z0 + R); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const uv = new Float32Array(pos.length / 3 * 2); for (let k = 0; k < pos.length / 3; k++) { uv[k * 2] = pos[k * 3] / 6; uv[k * 2 + 1] = pos[k * 3 + 2] / 6; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#b07a52'; x.fillRect(0, 0, 256, 256);
  let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 6000; k++) { x.fillStyle = `hsla(22,${35 + r() * 20}%,${38 + r() * 18}%,${0.2 + r() * 0.3})`; x.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  x.strokeStyle = 'rgba(70,40,20,.25)'; x.lineWidth = 2; for (let k = 0; k <= 256; k += 64) { x.beginPath(); x.moveTo(0, k); x.lineTo(256, k); x.moveTo(k, 0); x.lineTo(k, 256); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0 })); m.receiveShadow = true; m.castShadow = false; m.name = 'Roofs'; scene3.add(m);
}
function textSprite(txt, color = '#fff', size = 40, stroke = '#1a130c') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.font = `800 ${size}px Arial Narrow, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = stroke; x.strokeText(txt, 256, 64); x.fillStyle = color; x.fillText(txt, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 10; return s;
}
function ringMesh(r, color, w = 0.12, op = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 5; return m;
}
function lineMesh(pts, color, dashed = false, lift = 0.25) {
  const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p.x, p.y + lift, p.z)));
  const mat = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.8, gapSize: 0.5, depthTest: false, transparent: true })
                     : new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
  const l = new THREE.Line(g, mat); if (dashed) l.computeLineDistances(); l.renderOrder = 6; return l;
}

// ---- Units in 3D (planning and the round) --------------------------------------------------------
let units = []; // live fighters and bots
const spawnPts = [];
function setupSpawn() { // needs plantCells (buildZones) first
  const [c0, r0, c1, r1] = MAPDATA.spawn.area;
  for (let k = 0; k < 5; k++) { const p = gridPos(c0 + (c1 - c0) * (k + 0.5) / 5, (r0 + r1) / 2); spawnPts.push(nodePos(snap(p.x, p.z, 0))); }
  // the bomb in the middle of the plant; defenders start spread over the plant
  const c = plantCells.reduce((a, p) => ({ x: a.x + p.x / plantCells.length, z: a.z + p.z / plantCells.length }), { x: 0, z: 0 });
  bomb.node = snap(c.x, c.z, LVLY(1)); Object.assign(bomb, nodePos(bomb.node));
  const pick = [plantCells.reduce((b, p) => Math.hypot(p.x - bomb.x, p.z - bomb.z) < Math.hypot(b.x - bomb.x, b.z - bomb.z) ? p : b)];
  while (pick.length < 5) pick.push(plantCells.reduce((b, p) => { const d = q => Math.min(...pick.map(s => Math.hypot(s.x - q.x, s.z - q.z))); return d(p) > d(b) ? p : b; }));
  plantPts.push(...pick.map(p => nodePos(snap(p.x, p.z, LVLY(1)))));
  let row = null; const step = 1.9; for (let z = bomb.z - 8; z <= bomb.z + 6; z += 0.5) for (let x = bomb.x - 12; x <= bomb.x + 3; x += 0.5) { // the clear strip nearest to the bomb
    const pts = [0, 1, 2, 3, 4].map(k => ({ x: x + k * step, z })), y = groundY(x, z, bomb.y); if (Math.abs(y - bomb.y) > 1.2) continue;
    let ok = true; for (let q = -0.5; q <= 4 * step + 0.5 && ok; q += 0.5) for (const d of [-0.5, 0, 0.5, 1, 1.5, 2]) { const c = cellIdx(x + q, z + d); if (c < 0 || !walkable(c) || Math.abs(groundY(x + q, z + d, y) - y) > 0.2) { ok = false; break; } }
    const d = Math.hypot(x + 2 * step - bomb.x, z - bomb.z); if (ok && (!row || d < row.d)) row = { d, pts: pts.map(p => ({ x: p.x, y, z: p.z })) }; }
  if (row) rowPts.push(...row.pts);
  setupZoneStarts();
}
const plantPts = [];
/** The attack's starts lie at the beginning of its zones (the person's rule, 2026-12-30): one behind the other along the line, zoneStart[zone][i]. */
const zoneStart = {};
function setupZoneStarts() {
  for (const z of MAPDATA.zones) { const way = lineFrom(spawnPts[2], z.id, null); zoneStart[z.id] = [0, 1, 2, 3, 4].map(i => { const p = pointAt(way, Math.max(0, way.runLen - i * tune.start_gap)); return nodePos(snap(p.x, p.z, p.y)); }); }
}
/** The part of a zone's line where an attacker may come in, metres from its start: up to a little before the first hiding place of the defence beside it (the person's rule, 2026-12-31). */
const spawnRanges = {};
function spawnRange(zone) {
  if (spawnRanges[zone]) return spawnRanges[zone]; const way = lineFor(zone, 2), first = Math.min(...slots.map(q => nearOn(way, q)).filter(n => n.off < 8 && n.s > 2).map(n => n.s));
  return spawnRanges[zone] = [0, Math.max(6, first - tune.spawn_from_spot)];
}
/** The place at share k of that part; a step aside along the line from those already standing there. */
function spawnAt(zone, k, taken = []) {
  const way = lineFor(zone, 2), [a, b] = spawnRange(zone); let best = null;
  for (let n = 0; n < 12; n++) { const s = a + ((b - a) * k + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * tune.start_gap + (b - a) * 4) % (b - a), q = pointAt(way, s), p = { ...nodePos(snap(q.x, q.z, q.y)), s }; best = best || p; if (taken.every(t => Math.hypot(t.x - p.x, t.z - p.z) > tune.start_gap * 0.8)) return p; }
  return best;
}
const startOf = f => f.side === 'atk' ? f.spawn || zoneStart[f.zone][f.i] : plantPts[f.i];
const startPts = side => side === 'atk' ? spawnPts : plantPts;
/** Where the squad stands while it buys: the defence in a row on the plant, close together, so the camera can come near (the person's rule, 2026-12-27); the attack at its start. */
const buyPts = side => side === 'atk' || !rowPts.length ? startPts(side) : rowPts;
const rowPts = [];
function makeUnitView(u) {
  const m = makeModel(lookOf(u));
  u.view = m; scene3.add(m.wrap); m.wearOf = () => u.ref.cond; m.gunOf = () => u.unarmed ? null : u.primary || u.pistol || u.ref.weapon; holdGun(m, m.gunOf());
  const ring = ringMesh(0.55, u.color, 0.14, 0.95); ring.position.y = 0.05; m.wrap.add(ring); m.ring = ring;
  const lab = document.createElement('canvas'); lab.width = 256; lab.height = 72;
  const tex = new THREE.CanvasTexture(lab); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(4.6, 1.3, 1); sp.position.y = 2.9; sp.renderOrder = 11; m.wrap.add(sp); m.label = { lab, tex, sp, key: '' };
  const hitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hitbox.position.y = 1; hitbox.userData.unit = u; m.wrap.add(hitbox); m.hitbox = hitbox;
  drawLabel(u);
}
function drawLabel(u) {
  const L = u.view.label, key = `${u.name}|${u.hp}|${u.alive}|${u.blind > 0}|${u.defusing ? 1 : 0}`;
  if (L.key === key) return; L.key = key;
  const x = L.lab.getContext('2d'); x.clearRect(0, 0, 256, 72);
  x.font = '700 26px Arial, sans-serif'; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = '#1a130c';
  const txt = u.alive ? u.name + (u.blind > 0 ? ' ✶' : '') : u.name + ' ✝';
  x.strokeText(txt, 128, 26); x.fillStyle = u.side === 'atk' ? '#bcd8ff' : '#ffc890'; x.fillText(txt, 128, 26);
  if (u.alive) { x.fillStyle = '#1a130c'; x.fillRect(38, 46, 180, 14); x.fillStyle = u.hp > 50 ? '#6cc46a' : u.hp > 20 ? '#e3b13c' : '#e5534b'; x.fillRect(40, 48, 176 * u.hp / 100, 10); }
  L.tex.needsUpdate = true;
}
function clearUnits() { for (const u of units) { scene3.remove(u.view.wrap); u.view.wrap.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); } units = []; }
function planUnits() {
  clearUnits();
  state.fighters.forEach((f, i) => {
    const p = buyPts(f.side)[i], u = { ...f, unarmed: !!(f.secret && f.secret.gun), ref: f, hp: 100, alive: true, x: p.x, y: p.y, z: p.z, blind: 0 };
    makeUnitView(u); u.view.wrap.position.set(p.x, p.y, p.z); u.view.wrap.rotation.y = toCamera(); play(u.view, 'idle'); units.push(u); // in planning both sides turn to the camera (the rifle stance stands side-on)
  });
}

// Plan overlay: route lines.
const planGfx = new THREE.Group(); overlay.add(planGfx);
const routeCache = {};
/** An attacker's line from where he comes in (f.spawn, or start i of the zone): f.zone, f.looks ('default' or 'none': the shortest way) and, in the fight, state.past. See routes.js. */
const routeFor = (f, i) => lineFor(f.zone, f.spawn || i, f.looks, state.past || new Set());
function fighterRoute(i) {
  const f = state.fighters[i];
  if (f.side === 'def') { if (!f.slot) return null; const k = 'def' + i + ':' + f.slot; if (!routeCache[k]) routeCache[k] = slotPath(plantPts[i], slots.find(s => s.name === f.slot)); return routeCache[k]; }
  if (!f.zone) return null;
  return planLine(me(), f);
}
function drawPlan() {
  drawQMarks(); drawSpots();
  if (state.phase === 'plan' && state.side === 'atk') units.forEach((u, i) => { const f = state.fighters[i], p = f && (planStep === 'plan' ? startOf(f) : buyPts('atk')[i]); if (p) Object.assign(u, { x: p.x, y: p.y, z: p.z }); if (u.view && p) u.view.wrap.position.set(p.x, p.y, p.z); });
  if (state.phase === 'plan' && state.side === 'def') units.forEach((u, i) => { const f = state.fighters[i], sl = planStep === 'plan' && f && f.slot && slots.find(s => s.name === f.slot), p = sl || buyPts('def')[i]; if (u.view && p) u.view.wrap.position.set(p.x, p.y, p.z); });
  for (const c of [...planGfx.children]) { planGfx.remove(c); c.geometry && c.geometry.dispose(); }
  if (state.phase !== 'plan') return;
  drawPastContacts();
  if (state.side === 'def') state.fighters.forEach(f => { const s = f.slot && slots.find(q => q.name === f.slot); if (!s) return; const tip = ringMesh(0.5, f.color, 0.18); tip.position.set(s.x, s.y + 0.1, s.z); planGfx.add(tip);
 });
  drawRoutes();
}

/** "Засветы" (ТЗ 6.1): where the enemy was seen or heard one round ago (a dark figure) and two rounds ago (a faint mark). */
function drawPastContacts() {
  const p = match && me(); if (!p || !match.showGhosts) return;
  const col = foeOf(p).side === 'atk' ? '#4c8fe0' : '#ff6a1a';
  (p.ghosts[1] || []).forEach(c => { const r = ringMesh(1.4, col, 0.25, 0.35); r.position.set(c.x, c.y + 0.07, c.z); planGfx.add(r); });
  (p.ghosts[0] || []).forEach((c, k) => { const g = ghostFor(20 + k, lookOf(c)); poseGhost(g, true); g.mat.opacity = 0.6; g.m.wrap.visible = true; g.m.wrap.position.set(c.x, c.y, c.z); g.m.wrap.rotation.y = c.face;
    const d = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthTest: false })); d.rotation.x = -Math.PI / 2; d.position.set(c.x, c.y + 0.1, c.z); d.renderOrder = 6; planGfx.add(d); });
}
