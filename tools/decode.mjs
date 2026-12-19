// Décompresse les GLB meshopt en GLB simples (aucun wasm requis à l'exécution).
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsUnlit, KHRTextureTransform } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs'; import path from 'node:path';
const [,, srcDir, outDir, ...names] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsUnlit, KHRTextureTransform]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const list = names.length ? names.map(n => n + '.glb') : fs.readdirSync(srcDir).filter(f => f.endsWith('.glb'));
for (const f of list) {
  try {
    const doc = await io.read(path.join(srcDir, f));
    for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') ext.dispose();
    await io.write(path.join(outDir, f), doc);
  } catch (e) { console.error('ECHEC', f, e.message); }
}
console.log('ok', list.length);
