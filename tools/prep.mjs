// Prépare les modèles : décompression meshopt, textures cuites en couleurs de sommet, GLB autonome.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs'; import path from 'node:path';
const [,, srcDir, outDir, ...names] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
for (const n of names) {
  const doc = await io.read(path.join(srcDir, n + '.glb'));
  await doc.transform(dequantize());
  const cache = new Map();
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial(); if (!mat) continue;
    const tex = mat.getBaseColorTexture(); if (!tex) continue;
    if (!cache.has(tex)) cache.set(tex, await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
    const { data, info } = cache.get(tex);
    const ti = mat.getBaseColorTextureInfo(); const tt = ti && ti.getExtension('KHR_texture_transform');
    const off = tt ? tt.getOffset() : [0, 0], sc = tt ? tt.getScale() : [1, 1];
    const uv = prim.getAttribute('TEXCOORD_0'); if (!uv) continue;
    const f = mat.getBaseColorFactor(); const cnt = uv.getCount(); const arr = new Float32Array(cnt * 4); const e = [0, 0];
    const old = prim.getAttribute('COLOR_0');
    for (let i = 0; i < cnt; i++) {
      uv.getElement(i, e);
      let u = off[0] + sc[0] * e[0], v = off[1] + sc[1] * e[1]; u -= Math.floor(u); v -= Math.floor(v);
      const x = Math.min(info.width - 1, Math.floor(u * info.width)), y = Math.min(info.height - 1, Math.floor(v * info.height));
      const p = (y * info.width + x) * 4; const o = old ? old.getElement(i, [1, 1, 1, 1]) : [1, 1, 1, 1];
      arr[i * 4] = lin(data[p]) * f[0] * o[0]; arr[i * 4 + 1] = lin(data[p + 1]) * f[1] * o[1]; arr[i * 4 + 2] = lin(data[p + 2]) * f[2] * o[2]; arr[i * 4 + 3] = 1;
    }
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(arr).setBuffer(doc.getRoot().listBuffers()[0]));
    prim.setAttribute('TEXCOORD_0', null);
  }
  for (const mat of doc.getRoot().listMaterials()) { if (mat.getBaseColorTexture()) { mat.setBaseColorTexture(null); mat.setBaseColorFactor([1, 1, 1, 1]); } mat.setExtension('KHR_materials_unlit', null); }
  for (const ext of doc.getRoot().listExtensionsUsed()) if (['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_texture_transform', 'KHR_materials_unlit'].includes(ext.extensionName)) ext.dispose();
  await doc.transform(prune());
  const out = await io.writeBinary(doc);
  fs.writeFileSync(path.join(outDir, n.replace(/^k_/, 'k_') + '.glb'), out);
  console.log(n, (out.length / 1024).toFixed(0) + ' Ko');
}
