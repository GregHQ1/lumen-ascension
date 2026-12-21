// Prépare un personnage animé : couleurs des matériaux cuites dans les sommets, un seul maillage (un appel de dessin),
// clips utiles seulement, images clés allégées, attributs quantifiés (KHR_mesh_quantization, lu par three.js sans décodeur).
// Usage : node tools/prep_perso.mjs <dossier source> <dossier de sortie> <nom>[=<nom de sortie>] ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune, resample, dedup, weld, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs'; import path from 'node:path';
const [,, srcDir, outDir, ...names] = process.argv;
const KEEP = /(^|\|)(Idle|Walk|Run|Punch|Weapon|HitReact|Death|Jump)$/;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const spec of names) {
  const [n, outName = n] = spec.split('=');
  const doc = await io.read(path.join(srcDir, n + '.glb')); const root = doc.getRoot(), buf = root.listBuffers()[0];
  await doc.transform(dequantize());
  const one = doc.createMaterial('perso').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.82).setMetallicFactor(0);
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial(), f = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1], pos = prim.getAttribute('POSITION'), cnt = pos.getCount();
    const old = prim.getAttribute('COLOR_0'), arr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { const o = old ? old.getElement(i, [1, 1, 1, 1]) : [1, 1, 1, 1]; arr[i * 3] = f[0] * o[0]; arr[i * 3 + 1] = f[1] * o[1]; arr[i * 3 + 2] = f[2] * o[2]; }
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(arr).setBuffer(buf));
    for (const s of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].includes(s)) prim.setAttribute(s, null);
    prim.setMaterial(one);
  }
  for (const a of root.listAnimations()) if (!KEEP.test(a.getName())) a.dispose();
  // Certains fichiers portent chaque clip en double (« Idle » et « CharacterArmature|Idle ») : un seul est gardé.
  const seen = new Set(); for (const a of root.listAnimations()) { const k = a.getName().replace(/^.*\|/, ''); if (seen.has(k)) a.dispose(); else { seen.add(k); a.setName(k); } }
  for (const ext of root.listExtensionsUsed()) if (['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_texture_transform', 'KHR_materials_unlit'].includes(ext.extensionName)) ext.dispose();
  // Toutes les pièces suivent le même squelette : elles sont fondues en une seule primitive, donc un seul appel de dessin.
  // (join() de gltf-transform laisse de côté les maillages à squelette.)
  const groups = new Map(); for (const nd of root.listNodes()) if (nd.getMesh() && nd.getSkin()) { if (!groups.has(nd.getSkin())) groups.set(nd.getSkin(), []); groups.get(nd.getSkin()).push(nd); }
  for (const skinned of groups.values()) {
    const prims = []; for (const nd of skinned) for (const pr of nd.getMesh().listPrimitives()) prims.push(pr);
    const total = prims.reduce((a, pr) => a + pr.getAttribute('POSITION').getCount(), 0);
    const sem = { POSITION: [3, Float32Array, 'VEC3'], NORMAL: [3, Float32Array, 'VEC3'], COLOR_0: [3, Float32Array, 'VEC3'], JOINTS_0: [4, Uint8Array, 'VEC4'], WEIGHTS_0: [4, Float32Array, 'VEC4'] };
    const arrs = {}; for (const k in sem) arrs[k] = new sem[k][1](total * sem[k][0]);
    const idx = []; let base = 0; const e = [];
    for (const pr of prims) {
      const cnt = pr.getAttribute('POSITION').getCount();
      for (const k in sem) { const a = pr.getAttribute(k), n = sem[k][0]; if (!a) throw new Error(outName + ' : attribut ' + k + ' absent'); for (let i = 0; i < cnt; i++) { a.getElement(i, e); for (let j = 0; j < n; j++) arrs[k][(base + i) * n + j] = e[j]; } }
      const ind = pr.getIndices(); if (ind) for (let i = 0; i < ind.getCount(); i++) idx.push(base + ind.getScalar(i)); else for (let i = 0; i < cnt; i++) idx.push(base + i);
      base += cnt;
    }
    const merged = doc.createPrimitive().setMaterial(one).setIndices(doc.createAccessor().setType('SCALAR').setArray(total > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(buf));
    for (const k in sem) merged.setAttribute(k, doc.createAccessor().setType(sem[k][2]).setArray(arrs[k]).setBuffer(buf));
    skinned[0].setMesh(doc.createMesh(skinned[0].getName()).addPrimitive(merged)); for (const nd of skinned.slice(1)) { nd.setMesh(null); nd.setSkin(null); }
  }
  await doc.transform(dedup(), weld(), resample(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8 }), prune());
  const out = await io.writeBinary(doc);
  let tris = 0, prims = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { prims++; const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
  fs.writeFileSync(path.join(outDir, outName + '.glb'), out);
  console.log(outName.padEnd(16), (out.length / 1024).toFixed(0) + ' Ko', tris + ' triangles', prims + ' maillage(s)', root.listAnimations().map(a => a.getName()).join(','));
}
