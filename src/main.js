// LUMEN — Ascension. Point d'entrée : rendu, entrées, états (titre, jeu, pause), options, sauvegarde automatique.
import './compat.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { loadAll, models, spawn } from './assets.js';
import { AudioSys } from './audio.js';
import { buildWorld, worldSpec, roman, SUN_DIR } from './world.js';
import { Player } from './player.js';
import { Particles, Rings, makeMotes } from './fx.js';
import { Game } from './game.js';
import { Save, UI } from './ui.js';
import { setupTouch } from './touch.js';
import { setupMulti } from './multi.js';
import { clamp, damp, fmt, FLUX, LINES, LAWS } from './data.js';
import { setupDetail } from './detail.js';

const $ = id => document.getElementById(id);
const TEST = /[?&]test\b/.test(location.search);

// Niveaux de qualité. Les réglages de rendu s'appliquent tout de suite ; la densité du décor au prochain lancement.
const QUALITY = {
  low: { shadows: 0, bloom: false, msaa: 0, maxPR: 1, clouds: 60, veils: 6, farIslands: 8, debris: 30, decor: 0.6, grass: 0.3, life: true, ships: 2, motes: 80, detail: 0, vie: 0 },
  medium: { shadows: 1024, bloom: true, msaa: 0, maxPR: 1.5, clouds: 90, veils: 10, farIslands: 12, debris: 50, decor: 0.85, grass: 0.7, life: true, ships: 3, motes: 160, detail: 1, vie: 0 },
  high: { shadows: 2048, bloom: true, msaa: 4, maxPR: 2, clouds: 120, veils: 14, farIslands: 16, debris: 70, decor: 1, grass: 1, life: true, ships: 4, motes: 240, detail: 2, vie: 0 },
  ultra: { shadows: 4096, bloom: true, msaa: 4, maxPR: 2, clouds: 180, veils: 20, farIslands: 30, debris: 120, decor: 1.3, grass: 1.8, life: true, ships: 6, motes: 420, detail: 2, vie: 1 },
};
const QNOTE = { low: 'Sans ombres ni halo lumineux. Pour les machines modestes.', medium: 'Ombres 1024, halo lumineux, grain des surfaces, sans anticrénelage.', high: 'Ombres 2048, halo lumineux, grain et relief des surfaces, anticrénelage 4×.', ultra: 'Ombres 4096, anticrénelage 4×, décor plus dense, îles lointaines plus nombreuses, oiseaux et papillons.' };

// ---------- Entrées ----------
class Input {
  constructor(canvas) {
    this.canvas = canvas; this.keys = new Set(); this.fire = false; this.edges = {}; this.lookDX = 0; this.lookDY = 0; this.accX = 0; this.accY = 0; this.locked = false; this.enabled = false; this.wantLock = false; this.axisX = 0; this.axisY = 0; this.touchSprint = false; this.touchMode = false;
    addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) { if (e.code === 'Escape') this.onKey && this.onKey('Escape'); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return; this.keys.add(e.code);
      if (e.code === 'Space') this.edge('jump'); if (e.code === 'KeyE' || e.code === 'Enter') this.edge('interact'); if (e.code === 'KeyF' || e.code === 'KeyC') this.edge('dash'); if (e.code === 'KeyR') this.edge('onde'); if (e.code === 'KeyG') this.edge('grap'); if (e.code === 'KeyT') this.edge('drone');
      this.onKey && this.onKey(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fire = false; });
    canvas.addEventListener('mousedown', e => { if (!this.enabled) return; if (e.button === 0) { this.fire = true; if (!this.locked) this.lock(); } if (e.button === 2) this.edge('dash'); });
    addEventListener('mouseup', e => { if (e.button === 0) this.fire = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.enabled) return; if (this.locked || e.target === canvas) { this.accX += e.movementX || 0; this.accY += e.movementY || 0; } });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (this.locked && !this.enabled) { this.unlock(); return; } // capture accordée après un retour au menu : on la rend
      if (was && !this.locked) { this.fire = false; this.onUnlock && this.onUnlock(); } });
    document.addEventListener('pointerlockerror', () => { this.locked = false; });
  }
  edge(n) { this.edges[n] = performance.now(); }
  key(code) { return code === 'Fire' ? this.fire : this.keys.has(code); }
  consume(n) { const t = this.edges[n]; if (!t) return false; this.edges[n] = 0; return performance.now() - t < 250; }
  // Capture de la souris : toujours depuis un clic, et le refus est toléré (la visée reste possible sans capture).
  lock() { if (this.touchMode) return; try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
  unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } }
  frame() { this.lookDX = this.accX; this.lookDY = this.accY; this.accX = 0; this.accY = 0; }
  clear() { this.keys.clear(); this.fire = false; this.edges = {}; this.accX = this.accY = 0; this.axisX = this.axisY = 0; this.touchSprint = false; this.onClear && this.onClear(); }
}

async function boot() {
  const canvas = $('c'), save = new Save(), audio = new AudioSys(), ui = new UI(save, audio), opts = save.opts;
  if (!QUALITY[opts.quality]) opts.quality = 'high';
  audio.setVolumes({ music: opts.music, sfx: opts.sfx, voice: opts.voice });
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); }
  catch (e) {
    // Deux causes à ne pas confondre : le navigateur refuse le contexte WebGL 2, ou three.js échoue ensuite pour une autre raison
    // (fonction JavaScript absente d'un navigateur ancien, par exemple). Seule la première se dit « pas de WebGL 2 » ; la seconde s'affiche telle quelle.
    const has = n => { try { return !!document.createElement('canvas').getContext(n); } catch (_) { return false; } };
    console.error(e);
    if (has('webgl2')) ui.bootError('Le rendu 3D n\u2019a pas pu démarrer sur ce navigateur : ' + (e && e.message ? e.message : e));
    else ui.bootError(has('webgl') || has('experimental-webgl') ? 'Cet appareil ne gère que WebGL 1 et le jeu demande WebGL 2 : il ne peut pas s\u2019afficher ici. Il fonctionne sur un ordinateur ou un téléphone récent.'
      : 'Ce navigateur n\u2019active pas WebGL : le jeu ne peut pas s\u2019afficher. Sur un ordinateur, essayez Chrome, Edge, Firefox ou Safari à jour, avec l\u2019accélération matérielle.');
    // Sous le message, un bouton ouvre la page de diagnostic embarquée dans ce fichier (web/diag.html) : ce que l'appareil sait afficher et à quelle vitesse.
    // Elle remplace la page en place, sans autre adresse à ouvrir : certains navigateurs filtrés n'autorisent que celle du jeu.
    const diag = window.__LUMEN_DIAG__;
    if (diag) {
      const b = document.createElement('button'); b.className = 'btn primary sm'; b.id = 'b-diag'; b.style.margin = '22px 0 0'; b.textContent = 'Mesurer cet appareil';
      b.addEventListener('click', () => { document.open(); document.write(diag); document.close(); });
      $('boot').appendChild(b);
    }
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor(0x1a1c3a, 1);
  // Sans rendu en demi-flottant (certains téléphones), la chaîne passe en 8 bits au lieu d'afficher du noir.
  const hdr = renderer.capabilities.isWebGL2 !== false && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); const b = $('boot'); b.classList.remove('hidden'); b.style.opacity = 1; ui.bootError('L\u2019affichage 3D a été interrompu par le navigateur. Rechargez la page : la partie est sauvegardée.'); });

  // Grain des surfaces : décidé au lancement d'après la qualité, comme la densité du décor. Rien en qualité basse.
  setupDetail(QUALITY[opts.quality].detail, renderer.capabilities.getMaxAnisotropy());
  await loadAll(audio.ctx, p => ui.bootProgress(p * 0.9));

  // ---------- Scènes ----------
  const Q0 = QUALITY[opts.quality]; let Q = Q0;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xf2a98c, 0.0034);
  const vmScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov, 1, 0.12, 2200), vmCam = new THREE.PerspectiveCamera(52, 1, 0.02, 12);
  camera.rotation.order = 'YXZ';
  const world = buildWorld(scene, Q0);
  save.load();
  // L'archipel affiché est celui de la partie enregistrée : le premier, ou un archipel tiré d'une graine après un Passage.
  const specOf = S => worldSpec(S.world || 1, S.seed || 0);
  world.load(specOf(save.data));
  const input = new Input(canvas);
  const hooks = {};
  const player = new Player(world, input, hooks);
  const particles = new Particles(scene, 3200), rings = new Rings(scene, 10), motes = makeMotes(scene, Q0.motes);
  const game = new Game({ scene, vmScene, camera, world, player, audio, ui, particles, rings, save, sunDir: SUN_DIR, lite: opts.quality === 'low' });
  game.build(); game.ring = 0; game.rescue = 0; game.endT = 0;
  Object.assign(hooks, { onJump: n => game.onJump(n), onLand: (a, b, c) => game.onLand(a, b, c), onStep: () => game.onStep(), onDash: () => game.onDash(), onFall: () => game.onFall() });
  ui.bootProgress(1);

  // ---------- Chaîne de rendu : monde, outil en main par-dessus, halo lumineux, sortie ----------
  let composer = null, bloom = null, W = 1, H = 1, PR = 1, redraw = 3;
  // Une valeur non finie (NaN, infini) dans l'image HDR s'étale en grand rectangle à travers les flous du halo, puis rend le canvas
  // transparent à cet endroit. lumenSafe la remplace par du noir, borne la couleur et force l'opacité. Le test porte sur les bits du
  // nombre, pas sur isnan(), que certains compilateurs de shaders suppriment.
  const SAFE = 'vec4 lumenSafe( vec4 c ) { bvec3 bad = equal( floatBitsToUint( c.rgb ) & uvec3( 0x7F800000u ), uvec3( 0x7F800000u ) ); return vec4( clamp( mix( c.rgb, vec3( 0.0 ), bad ), 0.0, 64.0 ), 1.0 ); }\n';
  function guard(mat, from, to) {
    const fs = mat.fragmentShader; if (!fs.includes(from) || !fs.includes('void main() {')) { console.warn('Garde-fou de rendu non posé'); return; }
    mat.fragmentShader = fs.replace('void main() {', SAFE + 'void main() {').replace(from, to); mat.needsUpdate = true;
  }
  // Dernière passe : courbe de tons et conversion sRGB, comme l'OutputPass de three.js, mais sur une couleur assainie et avec une
  // opacité toujours égale à 1. (L'OutputPass d'origine est compilée en GLSL ES 1, sans accès aux bits d'un nombre.)
  class SafeOutputPass extends Pass {
    constructor() {
      super();
      this.material = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null } }, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv;\n' + SAFE + 'void main() {\n gl_FragColor = lumenSafe( texture2D( tDiffuse, vUv ) );\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n gl_FragColor.a = 1.0;\n}',
      });
      this.quad = new FullScreenQuad(this.material);
    }
    render(renderer, writeBuffer, readBuffer) {
      this.material.uniforms.tDiffuse.value = readBuffer.texture;
      if (this.renderToScreen) renderer.setRenderTarget(null); else { renderer.setRenderTarget(writeBuffer); if (this.clear) renderer.clear(); }
      this.quad.render(renderer);
    }
    dispose() { this.material.dispose(); this.quad.dispose(); }
  }
  function buildComposer() {
    if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer.passes.forEach(p => p.dispose()); }
    const rt = new THREE.WebGLRenderTarget(Math.max(2, Math.floor(W * PR)), Math.max(2, Math.floor(H * PR)), { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: Q.msaa });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    const vmPass = new RenderPass(vmScene, vmCam); vmPass.clear = false; vmPass.clearDepth = true; composer.addPass(vmPass);
    bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.3, 0.55, 1.0); bloom.enabled = Q.bloom; composer.addPass(bloom);
    // Garde-fou : le halo ne lit que des valeurs assainies, et la sortie écrit toujours une couleur finie et opaque.
    guard(bloom.materialHighPassFilter, 'vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = lumenSafe( texture2D( tDiffuse, vUv ) );');
    composer.addPass(new SafeOutputPass());
  }
  function resize() {
    W = Math.max(2, innerWidth); H = Math.max(2, innerHeight); const dpr = Math.min(devicePixelRatio || 1, Q.maxPR); PR = Math.max(0.3, dpr * opts.res);
    renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
    if (!composer) buildComposer(); composer.setPixelRatio(PR); composer.setSize(W, H);
    camera.aspect = vmCam.aspect = W / H; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
    ui.resNote(W * dpr, H * dpr); redraw = 3;
    if (input.touchMode && H > W && state === 'play') pause(); // téléphone tenu à la verticale : le jeu attend
  }
  function applyQuality() {
    Q = QUALITY[opts.quality] || QUALITY.high;
    world.sun.castShadow = Q.shadows > 0;
    if (Q.shadows && world.sun.shadow.mapSize.x !== Q.shadows) { world.sun.shadow.mapSize.set(Q.shadows, Q.shadows); if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; } }
    buildComposer(); resize();
    ui.qualityNote(QNOTE[opts.quality] + (Q !== Q0 ? ' La densité du décor suivra au prochain lancement du jeu.' : ''));
  }
  function applyOptions() { audio.setVolumes({ music: opts.music, sfx: opts.sfx, voice: opts.voice }); resize(); }
  ui.on('options', applyOptions); ui.on('quality', applyQuality);
  // ---------- États ----------
  let state = 'title', t = 0, saveT = 0, optFrom = 'title', audioStarted = false, perfT = 0, perfN = 0, perfDone = false;
  const view = { fov: opts.fov, roll: 0, amp: 0, dip: 0, lookY: 0 };
  const setPlaying = on => document.body.classList.toggle('playing', on);
  addEventListener('resize', resize); if (window.visualViewport) visualViewport.addEventListener('resize', resize); resize(); applyQuality();
  const spawnPos = () => world.anchors.spawn.clone().setY(0.05);
  function startAudio() { audio.resume(); if (audioStarted) return; audioStarted = true; audio.startMusic(); audio.startWind(); }
  function refreshTitle() {
    const d = save.peek(), b = $('b-continue'); b.classList.toggle('hidden', !d);
    if (d) { let when = ''; try { when = new Date(d.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); } catch (e) { } $('continue-info').textContent = `${fmt(d.flux || 0)} ${FLUX}${when ? ' · ' + when : ''}`; }
    $('b-new').textContent = 'Nouvelle partie'; $('b-new').dataset.armed = '';
  }
  function toTitle() { state = 'title'; setPlaying(false); game.vm.pivot.visible = false; input.enabled = false; input.unlock(); input.clear(); game.figure.visible = true; ui.showHud(false); ui.screen('title'); audio.setMenu(true); refreshTitle(); }
  function placePlayer() {
    const S = save.data; let p = spawnPos(), yaw = 0;
    if (Array.isArray(S.pos) && S.pos.length === 3 && S.pos.every(Number.isFinite)) { p = new THREE.Vector3(S.pos[0], S.pos[1] + 0.05, S.pos[2]); yaw = S.yaw || 0; }
    player.teleport(p, yaw); player.pitch = 0; player.acc = 0;
  }
  function ensureWorld(spec) { if (world.spec.key === spec.key) return false; world.load(spec); game.loadWorld(); return true; }
  // Entrée en jeu sur un archipel donné : la partie solo, ou une course en ligne.
  function enter(spec) {
    startAudio(); ensureWorld(spec); game.resync(); placePlayer(); game.figure.visible = false; game.vm.pivot.visible = true;
    state = 'play'; setPlaying(true); input.clear(); input.enabled = true; ui.screen(null); ui.showHud(true); audio.setMenu(false); input.lock();
    ui.setHint(layoutKeys); saveT = 0; perfT = 0; perfN = 0; lawNote();
  }
  // Loi de l'archipel : rappelée à l'arrivée.
  function lawNote() { const l = world.spec.law && LAWS[world.spec.law]; if (l) ui.toast('Loi de l\u2019archipel — ' + l.name + ' : ' + l.desc, 'gold'); }
  function play(fresh) {
    if (fresh) { save.reset(); save.write(); } else save.load();
    enter(specOf(save.data));
    if (fresh) { ui.chapter('', 'LUMEN', 'Dossier L-17 — Archipel des Veilleurs'); game.say('intro'); }
  }
  function writeSave() {
    if (state === 'title') return; const S = save.data;
    if (player.grounded && player.ground && !player.ground.move && game.rescue <= 0) { S.pos = [+player.pos.x.toFixed(2), +player.pos.y.toFixed(2), +player.pos.z.toFixed(2)]; S.yaw = +player.yaw.toFixed(3); }
    save.write();
  }
  const QNAME = { low: 'basse', medium: 'moyenne', high: 'haute', ultra: 'ultra' };
  function pause() { if (state !== 'play') return; redraw = 3; $('p-fps').textContent = fps.v ? 'Fluidité mesurée : ' + Math.round(fps.v) + ' images par seconde, qualité ' + QNAME[opts.quality] + '.' : ''; game.flushSale(); writeSave(); state = 'pause'; setPlaying(false); input.enabled = false; input.clear(); input.unlock(); audio.setMenu(true); audio.stopBeam(); ui.screen('pause'); }
  function resume() { if (state !== 'pause') return; state = 'play'; setPlaying(true); input.clear(); input.enabled = true; ui.screen(null); audio.setMenu(false); audio.resume(); input.lock(); }
  save.onWrite = () => { if (state !== 'title') ui.saveBlink(); };

  // Disposition du clavier : les touches sont lues par position, seul l'affichage change (ZQSD ou WASD).
  let layoutKeys = (navigator.language || '').toLowerCase().startsWith('fr') ? 'ZQSD' : 'WASD';
  try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { const k = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(c => (m.get(c) || '').toUpperCase()).join(''); if (k.length === 4) layoutKeys = k; }).catch(() => { }); } catch (e) { }

  // Multijoueur : salon, course en ligne, avatars.
  const multi = setupMulti({ game, world, save, ui, player, audio, scene, camera, worldSpec, specOf, ensureWorld, enter, toTitle, startAudio, state: () => state, writeSave: () => writeSave(), follow: (w, seed) => follow(w, seed) });

  // Écran tactile : manette, regard et boutons alimentent les mêmes entrées que le clavier et la souris.
  const touch = setupTouch(input, { pause: () => pause() });
  let dashShown = null;

  // Boutons.
  $('b-continue').addEventListener('click', () => play(false));
  $('b-new').addEventListener('click', e => { const b = e.currentTarget; if (save.has() && !b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Effacer la partie en cours ? Cliquez pour confirmer'; return; } play(true); });
  $('b-opt').addEventListener('click', () => { startAudio(); optFrom = 'title'; ui.syncOptions(); ui.screen('options'); });
  $('b-popt').addEventListener('click', () => { optFrom = 'pause'; ui.syncOptions(); ui.screen('options'); });
  $('b-oback').addEventListener('click', () => { ui.screen(optFrom); if (optFrom === 'title') refreshTitle(); });
  $('b-resume').addEventListener('click', resume);
  $('b-save').addEventListener('click', () => ui.openSave());
  $('b-sback').addEventListener('click', () => ui.screen('pause'));
  $('b-quit').addEventListener('click', () => { if (multi.racing() || multi.coop() || multi.M.mode === 'results') { multi.abandon(); return; } writeSave(); game.resync(); toTitle(); });
  $('b-econt').addEventListener('click', () => ui.closeModal());
  ui.on('answer', i => game.answer(i)); ui.on('steleNext', () => game.steleStep());
  ui.on('imported', () => { ensureWorld(specOf(save.data)); game.resync(); placePlayer(); applyOptions(); applyQuality(); ui.syncOptions(); });
  // Passage : fondu au blanc cassé, l'archipel suivant se construit pendant que l'écran est couvert, retour à la Balise.
  // En coopération : l'hôte part (même en pause, pour ne pas faire attendre le groupe) et les invités le suivent sur l'archipel annoncé.
  let travel = 0, travelDone = false, travelTo = null;
  const startTravel = to => { if (travel > 0) return false; if (state === 'pause') { travelTo = to; nextWorld(); return true; } if (state !== 'play') return false; travelTo = to; travel = 1.6; travelDone = false; ui.fade(true); audio.whoosh({ dur: 1.4, f0: 200, f1: 4200, vol: 0.3 }); audio.chord([0, 7, 12, 16], { vol: 0.12, dur: 2.4, stagger: 0.1, base: 50 }); return true; };
  game.onGate = () => { if (state === 'play' || (state === 'pause' && game.coop)) startTravel(null); };
  function follow(w, seed) { return startTravel({ w, seed }); }
  function nextWorld() {
    const to = travelTo; travelTo = null; game.advance(to); ensureWorld(specOf(save.data)); game.resync(); placePlayer(); save.write(); multi.sync();
    const law = world.spec.law && LAWS[world.spec.law]; ui.chapter('', 'ARCHIPEL ' + roman(save.data.world), world.spec.name.replace(/^Archipel /, '') + (law ? ' — ' + law.name : '')); lawNote(); game.say('world2'); game.say('loi');
  }
  // Fenêtres en jeu (terminal, fin) : la souris est rendue le temps de lire, puis reprise.
  let modalOpen = false;
  ui.on('modal', on => { modalOpen = on; if (on) { input.clear(); input.unlock(); } else if (state === 'play') { input.clear(); input.lock(); } });
  input.onUnlock = () => { if (state === 'play' && !modalOpen) pause(); };
  input.onKey = code => {
    if (code === 'Escape' || code === 'KeyP') {
      if (ui.modal === 'results') multi.back(); else if (ui.modal) ui.closeModal(); else if (ui.current === 'lobby') { if (!multi.active()) toTitle(); } else if (ui.current === 'options') $('b-oback').click(); else if (ui.current === 'savepanel') ui.screen('pause'); else if (state === 'play') pause(); else if (state === 'pause' && code !== 'Escape') resume(); else if (state === 'pause') resume();
    } else if ((code === 'KeyE' || code === 'Enter') && ui.modal === 'term') { input.edges.interact = 0; ui.closeModal(); }
    else if (ui.modal === 'stele') { const m = /^(?:Digit|Numpad)([1-4])$/.exec(code); if (m) game.answer(+m[1] - 1); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') pause(); else if (state === 'pause') writeSave(); } });
  addEventListener('pagehide', () => { if (state !== 'title') { game.flushSale(); writeSave(); } });

  // ---------- Boucle ----------
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  function update(dt) {
    input.frame(); multi.update(dt); // le réseau continue pendant la pause
    // En solo, la pause arrête le monde. Pendant une manche ou une histoire à plusieurs, les autres continuent : le monde tourne
    // derrière le menu, le joueur reste sur place et rien ne peut l'atteindre.
    const on = state === 'play'; if (state === 'pause' && !multi.live()) return;
    t += dt;
    if (state === 'title') {
      const a = t * 0.045 + 2.5; eye.set(Math.sin(a) * 30, 9.5 + Math.sin(t * 0.11) * 1.6, 6 + Math.cos(a) * 30); look.set(0, 5.5, -2);
      camera.position.copy(eye); camera.lookAt(look); camera.fov = 58; camera.updateProjectionMatrix();
      world.update(dt, t, eye); game.update(dt, t, input, false); particles.update(dt); rings.update(dt); motes.update(t, eye); ui.frame(dt, 0, save.data.best);
      return;
    }
    // Regard : souris (capturée ou non) et flèches gauche/droite en secours.
    const sens = 0.0021 * opts.sens, turn = (input.key('ArrowRight') ? 1 : 0) - (input.key('ArrowLeft') ? 1 : 0);
    if (!ui.modal && on) { player.yaw -= input.lookDX * sens + turn * 2.4 * dt; player.pitch = clamp(player.pitch - input.lookDY * sens * (opts.invertY ? -1 : 1), -1.5, 1.5); }
    if (game.pitchReset) { game.pitchReset = false; player.pitch = 0; }
    if (travel > 0) { travel -= dt; if (travel <= 0.8 && !travelDone) { travelDone = true; nextWorld(); } if (travel <= 0) { travel = 0; ui.fade(false); } }
    player.frozen = !on || !!ui.modal || travel > 0 || multi.frozen() || game.rescue > 0 && game.rescue < 0.5;
    world.update(dt, t, player.pos); player.update(dt);
    game.update(dt, t, input, on); particles.update(dt); rings.update(dt); motes.update(t, player.pos);

    // Caméra : œil du joueur, balancement de marche, amorti d'atterrissage, inclinaison, secousse, élan.
    // La marche : la vue monte entre deux pas, redescend à la pose du pied et se déporte du côté de l'appui.
    const sp = player.grounded ? player.speed : 0; view.amp = damp(view.amp, Math.min(sp / 7, 1.25) * opts.bob, 9, dt); game.bobAmp = view.amp;
    const sw = Math.sin(player.gait * Math.PI), side = player.stepSide, bobY = (sw - 0.6) * 0.07 * view.amp, bobX = side * sw * 0.028 * view.amp, cyw = Math.cos(player.yaw), syw = Math.sin(player.yaw);
    view.dip = damp(view.dip, 0, 9, dt); if (player.landVel > 0) { view.dip = Math.min(0.32, player.landVel * 0.014); player.landVel = 0; }
    const ex = player.frozen ? 0 : player.acc; // extrapolation entre deux pas de physique
    camera.position.set(player.pos.x + player.vel.x * ex + cyw * bobX, player.pos.y + 1.62 + (player.grounded ? 0 : player.vel.y * ex) - view.dip + bobY, player.pos.z + player.vel.z * ex - syw * bobX);
    const tr = game.trauma * game.trauma * opts.shake, n1 = Math.sin(t * 47.3) + Math.sin(t * 81.7 + 1.3), n2 = Math.sin(t * 53.1 + 2.1) + Math.sin(t * 93.9), n3 = Math.sin(t * 39.7 + 4.2) + Math.sin(t * 71.3 + 0.7);
    view.roll = damp(view.roll, -(player.moveX || 0) * (player.grounded ? 0.014 : 0.008) - clamp(input.lookDX * 0.0004, -0.02, 0.02), 8, dt);
    camera.rotation.set(player.pitch + n1 * 0.011 * tr - Math.sin(player.gait * Math.PI * 2) * 0.004 * view.amp, player.yaw + n2 * 0.011 * tr, view.roll + n3 * 0.014 * tr - side * sw * 0.008 * view.amp);
    const fovT = opts.fov + game.fovKick + (player.sprinting && player.grounded ? 4 : 0) + (player.launched ? 9 : 0) + (player.dashT > 0 ? 6 : 0) + clamp((-player.vel.y - 18) * 0.25, 0, 8);
    view.fov = damp(view.fov, fovT, 9, dt); if (Math.abs(camera.fov - view.fov) > 0.01) { camera.fov = view.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    game.updateLabels(W, H); multi.labels(W, H); ui.frame(dt, Math.max(0, player.pos.y), save.data.best);
    if (dashShown !== player.canDash) { dashShown = player.canDash; document.body.classList.toggle('can-dash', !!player.canDash); }

    // Sauvegarde automatique toutes les cinq secondes.
    if (!on) return;
    saveT += dt; if (saveT >= 5 && !game.selling) { saveT = 0; writeSave(); }
    // Si l'image reste sous 30 par seconde, le jeu le dit une fois.
    if (!perfDone && !TEST) {
      perfT += dt; perfN++;
      if (perfT > 6) {
        const slow = perfN / perfT < 30;
        // Réglage choisi d'office (téléphone, premier lancement) : le jeu descend seul d'un cran. Sinon il se contente de le dire.
        if (slow && opts.auto && (opts.quality !== 'low' || opts.res > 0.7)) {
          if (opts.quality !== 'low') opts.quality = 'low'; else opts.res = 0.67;
          save.writeOpts(); applyQuality(); ui.syncOptions(); ui.toast('Qualité réduite pour garder une image fluide', 'warn'); perfT = 0; perfN = 0;
        } else { if (slow && !opts.auto && opts.quality !== 'low') ui.toast(input.touchMode ? 'Image saccadée : baissez la qualité dans Options' : 'Image saccadée : baissez la qualité ou la résolution dans Options (Échap)', 'warn'); perfDone = true; }
      }
    }
  }
  function render() {
    const sc = H * PR / (2 * Math.tan(camera.fov * Math.PI / 360)); particles.mat.uniforms.uScale.value = sc; motes.mat.uniforms.uScale.value = sc;
    composer.render();
  }
  let last = performance.now();
  const fps = { t: 0, n: 0, v: 0 }; // moyenne sur deux secondes de jeu, affichée dans le menu Pause
  // En pause, l'image est fixe : on ne la redessine que si la fenêtre ou un réglage a changé.
  function frame(now) { requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(raw, 0.1); last = now; if (state === 'play') { fps.t += raw; fps.n++; if (fps.t >= 2) { fps.v = fps.n / fps.t; fps.t = 0; fps.n = 0; } } update(dt); if (state !== 'pause' || redraw > 0 || multi.live()) { render(); if (redraw > 0) redraw--; } }

  toTitle(); update(0.016); render(); ui.bootDone(); multi.boot();
  window.__LUMEN = { THREE, models, spawn, SAFE, worldSpec, ensureWorld, specOf, nextWorld, multi, composer: () => composer, game, player, world, ui, save, input, audio, renderer, camera, scene, particles, touch, view, get state() { return state; }, step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) update(dt); }, render, play, pause, resume, toTitle, writeSave, QUALITY };
  if (!TEST) requestAnimationFrame(frame);
}

boot().catch(e => { console.error(e); const el = document.getElementById('booterr'); if (el) el.textContent = 'Le jeu n\u2019a pas pu démarrer : ' + (e && e.message ? e.message : e); });
