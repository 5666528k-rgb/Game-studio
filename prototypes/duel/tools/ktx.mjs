// Squeezes the game's pictures into KTX2 (ETC1S: they stay packed on the video card, an eighth of the memory) and the shapes with meshopt. Made with glTF Transform.
// Usage: node ktx.mjs <libs folder> <in.js> <out.js>; <in.js> is any of assets/*.glb.js, props.glb.js, skin.js, floor.js
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const [,, lib, inp, out] = process.argv, req = createRequire(path.resolve(lib) + '/'), imp = n => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'), X = await imp('@gltf-transform/extensions'), F = await imp('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await imp('meshoptimizer');
const { encodeToKTX2 } = await import(path.resolve(lib) + '/node_modules/ktx2-encoder/dist/node/index.js'), sharp = req('sharp');
await MeshoptEncoder.ready; await MeshoptDecoder.ready; console.log = () => {}; // the encoder is talkative
const io = new NodeIO().registerExtensions(X.ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const down4 = n => Math.max(4, n - n % 4);
/** The encoder takes at most 12.58 million pixels, hence 4640 for the big floor. kind: colour, normal or data (roughness and the like); cap: longest side. */
async function pack(buf, kind, cap = 1e9) {
  const m = await sharp(buf).metadata(), k = Math.min(1, cap / Math.max(m.width, m.height)), w = down4(Math.round(m.width * k)), h = down4(Math.round(m.height * k));
  const { data } = await sharp(buf).removeAlpha().ensureAlpha().resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  return Buffer.from(await encodeToKTX2(new Uint8Array(data), { isUASTC: false, qualityLevel: kind === 'normal' ? 230 : w * h > 4e6 ? 255 : 200, compressionLevel: 2, generateMipmap: true, isPerceptual: kind === 'colour', isSetKTX2SRGBTransferFunc: kind === 'colour', isNormalMap: kind === 'normal', imageDecoder: async () => ({ data: new Uint8Array(data), width: w, height: h }) }));
}
async function glb(name, b64) {
  const d = await io.readBinary(Buffer.from(b64, 'base64')), done = new Set(), tiny = name.startsWith('gunlod_');
  if (!tiny) { for (const m of d.getRoot().listMaterials()) for (const [t, kind] of [[m.getBaseColorTexture(), 'colour'], [m.getEmissiveTexture(), 'colour'], [m.getNormalTexture(), 'normal'], [m.getMetallicRoughnessTexture(), 'data'], [m.getOcclusionTexture(), 'data']]) {
      if (!t || done.has(t)) continue; done.add(t); t.setImage(new Uint8Array(await pack(t.getImage(), kind, kind === 'data' ? 512 : 1024))).setMimeType('image/ktx2'); }
    if (done.size) d.createExtension(X.KHRTextureBasisu).setRequired(true); for (const e of d.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_texture_webp') e.dispose(); }
  await d.transform(F.resample(), F.prune(), F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
  d.createExtension(X.EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: X.EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return Buffer.from(await io.writeBinary(d)).toString('base64');
}
const s = fs.readFileSync(inp, 'utf8'); let res = '', at = 0;
for (const m of s.matchAll(/"(\w+)"\]?\s*[:=]\s*"(data:image\/\w+;base64,)?([A-Za-z0-9+/=]{200,})"/g)) {
  const [all, name, img, b64] = m; if (img && /^(shade|noise)$/.test(name)) continue; // these two are numbers, not pictures
  const v = img ? 'ktx2:' + (await pack(Buffer.from(b64, 'base64'), 'colour', 4640)).toString('base64') : await glb(name, b64);
  process.stderr.write(`${path.basename(inp)} ${name}: ${b64.length >> 10}k -> ${v.length >> 10}k\n`);
  const from = m.index + all.length - 1 - (img || '').length - b64.length; res += s.slice(at, from) + v; at = m.index + all.length - 1;
}
fs.writeFileSync(out, res + s.slice(at));
