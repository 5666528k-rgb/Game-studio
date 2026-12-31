// PROTOTYPE - NOT FOR PRODUCTION
// Cuts the Meshy row of four grenades into four light models that share one texture.
// Usage: node tools/nades.mjs <row.glb> <out.glb.js>   (needs @gltf-transform/core, functions, extensions, meshoptimizer, sharp)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplify, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
const [src, out] = process.argv.slice(2), TRIS = 2500;
const PARTS = [['he', -9, -0.4], ['flash', -0.4, 0.12], ['smoke', 0.12, 0.63], ['molotov', 0.63, 9]]; // x ranges, from the gaps in the row
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src), root = doc.getRoot();
const scene = root.listScenes()[0], old = scene.listChildren()[0], prim = old.getMesh().listPrimitives()[0], buf = root.listBuffers()[0];
const P = prim.getAttribute('POSITION').getArray(), N = prim.getAttribute('NORMAL').getArray(), T = prim.getAttribute('TEXCOORD_0').getArray(), I = prim.getIndices().getArray();
const mat = prim.getMaterial(); old.getMesh().dispose(); prim.dispose(); old.dispose();
for (const [name, x0, x1] of PARTS) {
  const map = new Map(), idx = [], p = [], n = [], t = [], lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let k = 0; k < I.length; k += 3) {
    const x = P[I[k] * 3]; if (x < x0 || x >= x1) continue;
    for (let c = 0; c < 3; c++) {
      const i = I[k + c]; let j = map.get(i);
      if (j === undefined) { j = map.size; map.set(i, j); for (let a = 0; a < 3; a++) { const v = P[i * 3 + a]; p.push(v); n.push(N[i * 3 + a]); lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } t.push(T[i * 2], T[i * 2 + 1]); }
      idx.push(j);
    }
  }
  for (let k = 0; k < p.length; k++) p[k] -= (lo[k % 3] + hi[k % 3]) / 2;
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const q = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(n))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(t)));
  const mesh = doc.createMesh('nade_' + name).addPrimitive(q); scene.addChild(doc.createNode('nade_' + name).setMesh(mesh));
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS * 3 / idx.length, error: 0.02 }));
  console.log(name, idx.length / 3, '->', mesh.listPrimitives()[0].getIndices().getCount() / 3);
}
root.listMaterials()[0].setDoubleSided(false);
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }), quantize());
const glb = Buffer.from(await io.writeBinary(doc)); fs.writeFileSync(out.replace(/\.js$/, ''), glb);
fs.writeFileSync(out, `// PROTOTYPE - NOT FOR PRODUCTION\nwindow.GLB=window.GLB||{};\nwindow.GLB["nades"]="${glb.toString('base64')}";\n`);
console.log('KB', glb.length >> 10);
