// slim.mjs in.glb.js out.glb.js : fighters quantized, shop guns simplified (textures untouched)
import fs from 'fs';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, weld, simplify, prune, dedup } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const tris = d => d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
const [,, inp, out] = process.argv; let s = fs.readFileSync(inp, 'utf8'), res = '', at = 0;
for (const m of s.matchAll(/\["(\w+)"\]="/g)) {
  const a = m.index + m[0].length, e = s.indexOf('"', a), d = await io.readBinary(Buffer.from(s.slice(a, e), 'base64')), t0 = tris(d);
  if (/^(attack|defense)/.test(m[1])) await d.transform(dedup(), weld(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }), prune());
  else if (/^gun_/.test(m[1]) && t0 > 14000) await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 14000 / t0, error: 0.002 }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), prune());
  else { continue; }
  const b = Buffer.from(await io.writeBinary(d)); console.log(m[1], (e - a) * .75 / 1024 | 0, '->', b.length / 1024 | 0, 'k; tris', t0, tris(d));
  res += s.slice(at, a) + b.toString('base64'); at = e;
}
fs.writeFileSync(out, res + s.slice(at));
