// PROTOTYPE - NOT FOR PRODUCTION
// Smoke, fire, muzzle flashes and blasts, drawn with three.quarks (MIT). Only for the look: nothing here is read by the round, and its dice are its own (Math.random),
// so matches play out the same with it and without it.
'use strict';
const FX = { on: false, fires: new Set(), light: null, glow: [] };
/** Pictures of the particles, painted here: a 2x2 sheet of puffs lit from above, a 2x2 sheet of flame tongues, a spark, a ring. */
FX.paint = function () {
  const T = THREE, cv = s => { const c = document.createElement('canvas'); c.width = c.height = s; return c; }, tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; return t; };
  let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const N = 64, grid = Array.from({ length: N * N }, rnd), at = (x, y) => grid[(y & N - 1) * N + (x & N - 1)], fade = t => t * t * (3 - 2 * t);
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1 + 9, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 5) * 0.15 + noise(x * 8.7 + 3, y * 8.7) * 0.08;
  const S = 256, sheet = f => { const c = cv(S), x = c.getContext('2d'), im = x.createImageData(S, S), h = S / 2;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (j < h ? 0 : 2) + (i < h ? 0 : 1), [r, g, b, a] = f((i % h + 0.5) / h * 2 - 1, (j % h + 0.5) / h * 2 - 1, k * 17.3); im.data.set([r * 255, g * 255, b * 255, a * 255], (j * S + i) * 4); }
    x.putImageData(im, 0, 0); return tex(c); };
  const cl = v => Math.max(0, Math.min(1, v));
  const dens = (x, y, o) => { const d = Math.hypot(x, y), n = fbm(x * 2.2 + o, y * 2.2 + o); return cl((1.05 - d - (n - 0.32) * 0.95) * 2.1) * cl((1 - d) * 5); };
  FX.tex = {
    puff: sheet((x, y, o) => { const a = dens(x, y, o), lit = cl(0.8 + (dens(x + 0.05, y + 0.12, o) - dens(x - 0.05, y - 0.12, o)) * 0.55 + (fbm(x * 4 + o, y * 4) - 0.5) * 0.35); return [lit, lit, lit, a]; }), // edges toward the light come out paler
    flame: sheet((x, y, o) => { const up = (1 - y) / 2, w = 0.62 * Math.pow(1 - up, 0.7) * Math.min(1, up * 5 + 0.35), n = (fbm(x * 2.6 + o, y * 2.2 + o) - 0.5) * 1.1 * (0.35 + up), a = cl((w - Math.abs(x + n * 0.7)) * 3.2) * cl((1 - Math.abs(y)) * 4) * cl(1.35 - up + n), v = cl(0.55 + a * 0.6); return [v, v * v, v * v * v, a]; }),
  };
  const c = cv(64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.18, 'rgba(255,255,255,.85)'); g.addColorStop(0.45, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); FX.tex.dot = tex(c);
  const m = cv(128), q = m.getContext('2d'); q.translate(64, 64); for (let k = 0; k < 9; k++) { const a = k * 0.698 + rnd() * 0.4, L = 30 + rnd() * 32; q.rotate(a); const h = q.createLinearGradient(0, 0, L, 0); h.addColorStop(0, '#fff'); h.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = h; q.beginPath(); q.moveTo(0, -7); q.lineTo(L, 0); q.lineTo(0, 7); q.fill(); q.rotate(-a); }
  q.setTransform(1, 0, 0, 1, 0, 0); const sf = q.createRadialGradient(64, 64, 0, 64, 64, 40); sf.addColorStop(0, '#fff'); sf.addColorStop(0.35, 'rgba(255,255,255,.6)'); sf.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = sf; q.fillRect(0, 0, 128, 128); FX.tex.star = tex(m);
  const r = cv(256), z = r.getContext('2d'), e = z.createRadialGradient(128, 128, 60, 128, 128, 127); e.addColorStop(0, 'rgba(255,255,255,0)'); e.addColorStop(0.8, 'rgba(255,255,255,.5)'); e.addColorStop(0.93, '#fff'); e.addColorStop(1, 'rgba(255,255,255,0)'); z.fillStyle = e; z.fillRect(0, 0, 256, 256); FX.tex.ring = tex(r);
};
/** Build the shared particle systems once; every effect is a handful of particles put into them, so a fight costs a fixed number of draw calls. */
FX.init = function (scene, touch) {
  const Q = THREE.QUARKS, T = THREE, V = (x, y, z) => new Q.Vector3(x, y, z); FX.paint(); FX.k = touch ? 0.6 : 1; FX.b = new Q.BatchedRenderer(); scene.add(FX.b); FX.sys = {}; FX.m = new Q.Matrix4();
  const I = (a, b) => new Q.IntervalValue(a, b), C = v => new Q.ConstantValue(v), line = (...p) => new Q.PiecewiseBezier(p.slice(1).map((v, i) => [new Q.Bezier(p[i], p[i] + (v - p[i]) / 3, p[i] + (v - p[i]) * 2 / 3, v), i / (p.length - 1)]));
  const fadeTo = (rgb, a) => new Q.ColorOverLife(new Q.Gradient(rgb.map(([c, t]) => [V(...c), t]), a)), size = (...p) => new Q.SizeOverLife(line(...p)), slow = (...p) => new Q.SpeedOverLife(line(...p)), spin = w => new Q.RotationOverLife(I(-w, w)), up = v => new Q.ApplyForce(V(0, 1, 0), C(v));
  const add = (name, tex, o) => { const { add: glow, tiles = 1, order = 8, through = false, mode = Q.RenderMode.BillBoard, ...rest } = o, s = new Q.ParticleSystem({ duration: 1, looping: true, onlyUsedByOther: true, worldSpace: true, startRotation: I(-3.14, 3.14), startColor: new Q.ConstantColor(new Q.Vector4(1, 1, 1, 1)),
      uTileCount: tiles, vTileCount: tiles, startTileIndex: tiles > 1 ? new Q.IntervalValue(0, tiles * tiles - 0.001) : C(0), renderMode: mode, renderOrder: order, material: new T.MeshBasicMaterial({ map: FX.tex[tex], transparent: true, depthWrite: false, depthTest: !through, blending: glow ? T.AdditiveBlending : T.NormalBlending }), ...rest });
    if (tiles > 1) { const gen = s.startTileIndex.genValue.bind(s.startTileIndex); s.startTileIndex.genValue = m => Math.floor(gen(m)); }
    s.emitter.name = 'fx_' + name; s.normalMatrix.set(1, 0, 0, 0, 0, 1, 0, -1, 0); /* the shapes throw along z: that is up here */ scene.add(s.emitter); FX.b.addSystem(s); FX.sys[name] = s; return s; };
  const W = [1, 1, 1], ball = r => new Q.SphereEmitter({ radius: r, thickness: 1 }), cone = (r, a) => new Q.ConeEmitter({ radius: r, angle: a, thickness: 1 });
  // a smoke grenade's cloud: every puff rolls out from the middle to its own place and stays there
  const roll = { type: 'Roll', initialize() {}, reset() {}, frameUpdate() {}, toJSON() { return { type: 'Roll' }; }, clone() { return this; },
    update(p) { const h = p.home; if (!h) return; const g = 1 - Math.pow(1 - Math.min(1, p.age / 1.2), 3), w = p.age * 0.22 + h.ph, s = 0.25 * g; p.position.set(h.cx + h.x * g + Math.sin(w) * s, h.cy + 0.5 + h.y * g + Math.sin(w * 1.3) * s * 0.6, h.cz + h.z * g + Math.cos(w * 0.9) * s); p.size.copy(p.startSize).multiplyScalar(0.35 + 0.65 * g);
      const left = p.life - p.age, a = Math.min(1, p.age / 0.15, left / 2); p.color.set(h.tone, h.tone * 0.985, h.tone * 0.955, 0.8 * a); } };
  add('cloud', 'puff', { tiles: 2, order: 9, startLife: C(18), startSpeed: C(0), startSize: I(2.9, 4.1), shape: new Q.PointEmitter(), behaviors: [spin(0.12), roll] });
  add('flame', 'flame', { add: true, tiles: 2, order: 7, mode: Q.RenderMode.BillBoard, startRotation: I(-0.25, 0.25), startLife: I(0.45, 0.85), startSpeed: I(0.6, 1.5), startSize: I(1.1, 2.1), shape: cone(0.1, 0.1), behaviors: [size(0.55, 1, 0.75, 0.25), fadeTo([[[1, 0.78, 0.4], 0], [[1, 0.45, 0.12], 0.45], [[0.75, 0.14, 0.03], 1]], [[0, 0], [0.85, 0.18], [0.65, 0.6], [0, 1]])] });
  add('soot', 'puff', { tiles: 2, order: 5 /* under the flames: over them it turns green */, startLife: I(1.2, 2.2), startSpeed: I(0.8, 1.6), startSize: I(0.8, 1.5), shape: cone(0.3, 0.25), behaviors: [size(0.6, 1.4, 2.4), spin(0.7), fadeTo([[[0.16, 0.13, 0.11], 0], [[0.3, 0.28, 0.26], 1]], [[0, 0], [0.34, 0.25], [0, 1]])] });
  add('spark', 'dot', { add: true, order: 10, startLife: I(0.35, 0.9), startSpeed: I(4, 13), startSize: I(0.1, 0.22), shape: ball(0.2), behaviors: [new Q.ApplyForce(V(0, -1, 0), C(11)), size(1, 0.8, 0.1), fadeTo([[[1, 0.92, 0.65], 0], [[1, 0.5, 0.12], 1]], [[1, 0], [1, 0.6], [0, 1]])] });
  add('ember', 'dot', { add: true, order: 10, startLife: I(0.7, 1.6), startSpeed: I(0.8, 2.2), startSize: I(0.06, 0.13), shape: cone(0.2, 0.5), behaviors: [up(0.8), fadeTo([[[1, 0.7, 0.25], 0], [[1, 0.3, 0.05], 1]], [[1, 0], [0.9, 0.6], [0, 1]])] });
  add('ball', 'puff', { add: true, tiles: 2, order: 9, startLife: I(0.3, 0.6), startSpeed: I(3, 7), startSize: I(1.4, 2.6), shape: ball(0.4), behaviors: [slow(1, 0.3, 0.05), size(0.5, 1.3, 1.6), spin(2), fadeTo([[[1, 0.85, 0.5], 0], [[1, 0.42, 0.1], 0.4], [[0.4, 0.08, 0.02], 1]], [[1, 0], [0.8, 0.4], [0, 1]])] });
  add('smog', 'puff', { tiles: 2, order: 8, startLife: I(1.4, 3), startSpeed: I(1.4, 4.2), startSize: I(1.4, 2.6), shape: ball(0.5), behaviors: [slow(1, 0.25, 0.08, 0.05), size(0.5, 1.4, 1.9, 2.3), spin(0.6), fadeTo([[[0.2, 0.165, 0.135], 0], [[0.45, 0.4, 0.35], 1]], [[0, 0], [0.6, 0.1], [0.35, 0.5], [0, 1]])] });
  add('dust', 'puff', { tiles: 2, order: 8, startLife: I(0.5, 1.1), startSpeed: I(0.5, 1.6), startSize: I(0.35, 0.7), shape: new Q.HemisphereEmitter({ radius: 0.1, thickness: 1 }), behaviors: [slow(1, 0.3, 0.1), size(0.6, 1.5, 2), spin(1), fadeTo([[[0.66, 0.55, 0.42], 0], [[0.7, 0.6, 0.48], 1]], [[0.6, 0], [0.35, 0.4], [0, 1]])] });
  add('muzzle', 'star', { add: true, order: 11, startLife: I(0.045, 0.075), startSpeed: C(0), startSize: I(0.55, 0.95), shape: new Q.PointEmitter(), behaviors: [fadeTo([[[1, 0.86, 0.5], 0], [[1, 0.55, 0.15], 1]], [[1, 0], [0.7, 1]])] });
  add('glow', 'dot', { add: true, order: 11, through: true, startLife: C(0.35), startSpeed: C(0), startSize: C(1), shape: new Q.PointEmitter(), behaviors: [size(1, 0.8, 0.45), fadeTo([[W, 0], [[1, 0.85, 0.6], 1]], [[1, 0], [0.55, 0.3], [0, 1]])] });
  add('ring', 'ring', { order: 6, mode: Q.RenderMode.HorizontalBillBoard, startLife: C(0.45), startSpeed: C(0), startSize: C(1), shape: new Q.PointEmitter(), behaviors: [size(0.15, 0.75, 1), fadeTo([[[1, 0.92, 0.78], 0], [[0.8, 0.68, 0.52], 1]], [[0.6, 0], [0.3, 0.5], [0, 1]])] });
  FX.on = true;
};
/** Put n particles of one kind at a point; each(particle, index) may set them up further. */
FX.put = function (name, n, x, y, z, each) {
  if (!FX.on) return; const s = FX.sys[name], from = s.particleNum; FX.m.makeRotationX(-Math.PI / 2).setPosition(x, y, z); s.spawn(Math.max(1, Math.round(n)), s.emissionState, FX.m);
  if (each) for (let i = from; i < s.particleNum; i++) each(s.particles[i], i - from);
};
FX.sized = (name, x, y, z, d, life) => FX.put(name, 1, x, y, z, p => { p.startSize.set(d, d, d); p.size.copy(p.startSize); if (life) p.life = life; });
/** The cloud of a smoke grenade: as wide as the smoke that hides fighters (r metres), for as long as it does. */
FX.smoke = function (x, y, z, r, life) {
  const n = Math.round(54 * FX.k), big = 1 / Math.sqrt(FX.k);
  FX.put('cloud', n, x, y, z, (p, i) => { const a = i * 2.399, up = (i * 0.618) % 1, rr = Math.sqrt((i + 0.5) / n) * (r - 1.15) * (1 - 0.3 * up * up); p.startSize.multiplyScalar(r / 5 * big); p.life = life;
    p.home = { cx: x, cy: y, cz: z, x: Math.cos(a) * rr, y: 0.35 + up * 2.3, z: Math.sin(a) * rr, ph: i * 1.7, tone: 0.6 + 0.24 * up + 0.08 * ((i * 0.37) % 1) }; });
  FX.put('spark', 8 * FX.k, x, y + 0.2, z);
};
/** A burning patch; call FX.douse(it) when it goes out. */
FX.fire = function (x, y, z, r, life) { const f = { x, y, z, r, t: 0, life, w: 0 }; if (FX.on) { FX.fires.add(f); FX.put('ball', 8 * FX.k, x, y + 0.4, z); FX.put('spark', 22 * FX.k, x, y + 0.3, z); } return f; };
FX.douse = f => FX.fires.delete(f);
FX.steam = (x, y, z) => FX.put('dust', 10 * FX.k, x, y + 0.3, z, p => p.startSize.multiplyScalar(2.2));
/** A shot from one point to another: flash and a wisp at the barrel, dust or nothing where it lands. */
FX.shot = function (a, b, dust) {
  const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1, k = 0.95 / d, x = a.x + (b.x - a.x) * k, y = a.y - 0.12 + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k; FX.put('muzzle', 1, x, y, z); FX.put('dust', 1, x, y, z, p => { p.startSize.multiplyScalar(0.5); p.life *= 0.6; }); FX.flare(x, y, z, 0xffc070, 7, 0.06);
  if (dust) { FX.put('dust', 2, b.x, b.y, b.z); FX.put('spark', 2, b.x, b.y, b.z, p => { p.velocity.multiplyScalar(0.35); p.life *= 0.5; }); }
};
FX.flash = function (x, y, z) { FX.sized('glow', x, y + 0.4, z, 13, 0.4); FX.sized('glow', x, y + 0.4, z, 5, 0.55); FX.put('spark', 26 * FX.k, x, y + 0.4, z); FX.put('dust', 6, x, y, z, p => p.startSize.multiplyScalar(1.8)); FX.flare(x, y + 1, z, 0xffffff, 60, 0.3); };
/** A blast: k = 1 is a frag grenade; reach is how far it hurts, drawn as a ring along the ground. */
FX.blast = function (x, y, z, k, reach) {
  const s = p => { p.startSize.multiplyScalar(k); p.velocity.multiplyScalar(k); p.life *= Math.sqrt(k); };
  FX.sized('glow', x, y + 0.5, z, 9 * k, 0.28 * Math.sqrt(k)); FX.put('ball', 16 * FX.k, x, y + 0.4 * k, z, s); FX.put('smog', 16 * FX.k, x, y + 0.5 * k, z, s); FX.put('spark', 40 * FX.k, x, y + 0.4, z, p => p.velocity.multiplyScalar(Math.sqrt(k)));
  FX.put('dust', 14 * FX.k, x, y, z, p => { p.startSize.multiplyScalar(2.4 * k); p.velocity.multiplyScalar(3 * k); }); FX.sized('ring', x, y + 0.12, z, reach * 2, 0.45 * Math.sqrt(k)); FX.flare(x, y + 1.2 * k, z, 0xffa040, 70 * k, 0.45 * Math.sqrt(k));
};
/** One light serves them all (lights that come and go would rebuild every material): the brightest thing now burning has it. */
FX.flare = function (x, y, z, color, power, life) { FX.glow.push({ x, y, z, color, power, life, t: 0 }); };
FX.clear = function () { if (!FX.on) return; for (const s of Object.values(FX.sys)) s.particleNum = 0; FX.fires.clear(); FX.glow.length = 0; if (FX.light) FX.light.intensity = 0; };
/** Move everything on by dt seconds of the round, so a pause freezes it too. */
FX.update = function (dt) {
  if (!FX.on || dt <= 0) return;
  for (const f of FX.fires) { f.t += dt; const hot = Math.min(1, (f.life - f.t) / 1.2), rate = 150 * FX.k * Math.max(0, hot); f.w += rate * dt; const at = () => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * f.r * 0.94; return [f.x + Math.cos(a) * r, f.y + 0.35, f.z + Math.sin(a) * r]; };
    while (f.w >= 1) { f.w--; FX.put('flame', 1, ...at()); if (Math.random() < 0.06) FX.put('soot', 1, ...at()); if (Math.random() < 0.08) FX.put('ember', 1, ...at()); } }
  FX.b.update(dt);
  let best = null; for (let i = FX.glow.length - 1; i >= 0; i--) { const g = FX.glow[i]; g.t += dt; if (g.t >= g.life) { FX.glow.splice(i, 1); continue; } g.now = g.power * (1 - g.t / g.life); if (!best || g.now > best.now) best = g; }
  for (const f of FX.fires) { const now = 26 + 7 * Math.sin(f.t * 17) + 4 * Math.sin(f.t * 41); if (!best || now > best.now) best = { x: f.x, y: f.y + 1.3, z: f.z, color: 0xff7a26, now }; }
  if (FX.light) { FX.light.intensity = best ? best.now : 0; if (best) { FX.light.color.set(best.color); FX.light.position.set(best.x, best.y, best.z); } }
};
