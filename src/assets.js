// Chargement des assets embarqués (base64) : modèles GLB, sons, textures. Aucun accès réseau.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyDetail, kindOf, detailImage, detailLevel } from './detail.js';

const RAW = window.__LUMEN_ASSETS__ || { models: {}, audio: {}, tex: {} };
export const models = {};   // nom -> { scene, animations, size, center }
export const sounds = {};   // nom -> AudioBuffer
export const textures = {}; // nom -> THREE.Texture

function b64ToBuf(b64) {
  const bin = atob(b64); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

// Tous les modèles reçoivent un matériau éclairé commun : couleurs de sommet ou couleur unie.
function standardize(root, model) {
  root.updateMatrixWorld(true); const va = new THREE.Vector3(), vb = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    // Personnage à squelette : ses sommets sont dans les unités de l'armature. Le rapport entre sa taille une fois posé et sa taille brute donne l'échelle du grain.
    let scale = 1;
    if (o.isSkinnedMesh && detailLevel()) { o.geometry.computeBoundingBox(); o.computeBoundingBox(); const raw = o.geometry.boundingBox.getSize(va).length(), posed = o.boundingBox.getSize(vb).length(); if (raw > 0 && posed > 0) scale = posed / raw; o.userData.dScale = scale; }
    const s = new THREE.MeshStandardMaterial({
      color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
      vertexColors: !!o.geometry.attributes.color,
      roughness: 0.82, metalness: 0.0,
    });
    s.name = m.name; o.material = s; o.castShadow = true; o.receiveShadow = true;
    applyDetail(s, kindOf(model, m.name || '', !!o.isSkinnedMesh), { scale });
  });
}

// Images de détail embarquées (assets/tex/detail_<nom>.*) : elles remplacent le grain dessiné par le code.
function loadDetailImages() {
  const D = RAW.tex.detail || {};
  return Promise.all(Object.keys(D).map(k => new Promise(res => { const img = new Image(); img.onload = () => { detailImage(k, img); res(); }; img.onerror = () => res(); img.src = D[k]; })));
}

export async function loadAll(audioCtx, onProgress) {
  const loader = new GLTFLoader();
  if (detailLevel()) await loadDetailImages();
  const names = Object.keys(RAW.models), anames = Object.keys(RAW.audio);
  const total = names.length + anames.length + 1; let done = 0;
  const tick = () => onProgress && onProgress(++done / total);
  for (const n of names) {
    const gltf = await loader.parseAsync(b64ToBuf(RAW.models[n]), '');
    standardize(gltf.scene, n);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    models[n] = { scene: gltf.scene, animations: gltf.animations, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()), min: box.min.clone() };
    tick();
    if (done % 6 === 0) await new Promise(r => setTimeout(r, 0));
  }
  await Promise.all(anames.map(async n => {
    try { sounds[n] = await audioCtx.decodeAudioData(b64ToBuf(RAW.audio[n])); } catch (e) { console.warn('son illisible', n); }
    tick();
  }));
  await new Promise(res => {
    const img = new Image();
    img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; textures.cloud = t; res(); };
    img.onerror = () => res();
    img.src = 'data:image/webp;base64,' + RAW.tex.cloud;
  });
  tick();
}

// Copie d'un modèle statique, mise à une hauteur cible et posée sur le sol (y = 0 à la base).
export function spawn(name, height) {
  const m = models[name]; const g = new THREE.Group();
  const inner = m.scene.clone(true);
  const s = height ? height / m.size.y : 1;
  inner.scale.setScalar(s);
  inner.position.set(-m.center.x * s, -m.min.y * s, -m.center.z * s);
  g.add(inner); g.userData.model = name;
  return g;
}

// Copie d'un modèle animé (squelette propre) avec son mixeur.
export function spawnAnimated(name, height, clipHint) {
  const m = models[name]; const g = new THREE.Group();
  const inner = SkeletonUtils.clone(m.scene);
  const s = height / m.size.y;
  inner.scale.setScalar(s);
  inner.position.set(-m.center.x * s, -m.min.y * s, -m.center.z * s);
  inner.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  g.add(inner);
  const mixer = new THREE.AnimationMixer(inner);
  const clip = m.animations.find(a => a.name.toLowerCase().includes(clipHint.toLowerCase())) || m.animations[0];
  if (clip) { const act = mixer.clipAction(clip); act.play(); act.time = Math.random() * clip.duration; }
  return { group: g, mixer };
}

// Maillages instanciés : une liste de matrices par modèle, un seul appel de dessin par sous-maillage.
export function instanced(name, matrices, { height, shadow = true } = {}) {
  const m = models[name]; const out = new THREE.Group();
  const s = height ? height / m.size.y : 1;
  const base = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-m.center.x, -m.min.y, -m.center.z));
  m.scene.updateMatrixWorld(true);
  const tmp = new THREE.Matrix4();
  m.scene.traverse(o => {
    if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, matrices.length);
    const local = base.clone().multiply(o.matrixWorld);
    for (let i = 0; i < matrices.length; i++) { tmp.multiplyMatrices(matrices[i], local); im.setMatrixAt(i, tmp); }
    im.instanceMatrix.needsUpdate = true; im.castShadow = shadow; im.receiveShadow = true;
    im.computeBoundingSphere();
    out.add(im);
  });
  return out;
}
