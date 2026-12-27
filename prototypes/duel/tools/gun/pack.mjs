// node pack.mjs in.glb out.glb.js id shopTris handTris : the baked weapon as a shop model and a light one for the hands that shares its texture. Then ktx.mjs (node --stack-size=8000) on the result
import fs from 'fs'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, textureCompress } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp';
await MeshoptSimplifier.ready; const [,, inp, js, id, a, b] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const tris = d => d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
let out = '';
for (const [key, want, err, size] of [['gun_' + id, +a, .003, 1024], ['gunlod_' + id, +b, .02, 8]]) {
  const d = await io.read(inp), t0 = tris(d); await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: want / t0, error: err }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 97, resize: [size, size] }), dedup(), prune());
  const g = Buffer.from(await io.writeBinary(d)); fs.writeFileSync(inp.replace('.glb', '.' + key + '.glb'), g); console.log(key, t0, '->', tris(d), g.length >> 10, 'k'); out += `window.GLB["${key}"]="${g.toString('base64')}";\n`;
}
fs.writeFileSync(js, 'window.GLB=window.GLB||{};\n' + out);
