// Vérifie qu'aucun shader du jeu ne peut produire de valeur invalide sur une carte Apple.
// EMU=1 : toute base négative passée à pow() rend NaN, comme le fait Metal (le rendu logiciel de cet environnement, lui, rend un nombre fini).
// On compte ensuite les pixels anormaux de l'image HDR, vue par vue. SAFE=1 : essai unitaire du garde-fou lumenSafe.
export default async (page, shot, logs) => {
  const ev = (f, a) => page.evaluate(f, a);
  const emu = !!process.env.EMU, quality = process.env.Q || 'high';
  const info = await ev(([emu, quality]) => {
    const L = window.__LUMEN; L.save.opts.quality = quality; L.ui.cb.options && L.ui.cb.options();
    L.play(true); L.step(1 / 60, 30);
    for (const id of ['chapter', 'sub', 'hint']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
    L.game.S.level = 3; L.game.lightPhare(true); L.step(1 / 60, 5); // rampes allumées et Phare rallumé : toutes les colonnes de lumière sont visibles
    let n = 0, pows = 0;
    if (emu) L.scene.traverse(o => {
      const m = o.material; if (!m || !m.isShaderMaterial || m.userData.emu) return; m.userData.emu = true;
      const k = (m.fragmentShader.match(/\bpow\(/g) || []).length; if (!k) return; pows += k; n++;
      m.uniforms.uNaN = { value: NaN };
      m.fragmentShader = 'uniform float uNaN; float lumenPow(float x, float y){ return x < 0.0 ? uNaN : pow(x, y); }\n' + m.fragmentShader.replace(/\bpow\(/g, 'lumenPow(');
      m.needsUpdate = true;
    });
    const ph = L.game.phare, pp = new L.THREE.Vector3(); (ph.g || ph.beam).getWorldPosition(pp);
    return { shaders: n, pows, pads: L.world.anchors.pads.map(p => [p.x, p.y, p.z]), beacon: L.world.anchors.beacon.toArray(), phare: pp.toArray(), bloom: L.composer().passes[2].enabled, samples: L.composer().readBuffer.samples };
  }, [emu, quality]);
  console.log('réglage', quality, JSON.stringify({ shaders: info.shaders, pows: info.pows, halo: info.bloom, msaa: info.samples }));
  const scan = () => ev(() => {
    const L = window.__LUMEN, c = L.composer(), rt = c.writeBuffer, w = rt.width, h = rt.height, buf = new Uint16Array(w * h * 4);
    L.renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    let n = 0, x0 = w, x1 = -1, y0 = h, y1 = -1, na = 0, max = 0;
    for (let i = 0; i < w * h; i++) {
      let bad = false;
      for (let k = 0; k < 3; k++) { const e = (buf[i * 4 + k] >> 10) & 31; if (e >= 30) bad = true; else if (e > max) max = e; } // exposant 30 : ≥ 32768 ; 31 : infini ou NaN
      if (((buf[i * 4 + 3] >> 10) & 31) === 31) na++;
      if (bad) { n++; const x = i % w, y = h - 1 - Math.floor(i / w); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return { anormaux: n, alpha: na, boite: n ? [x0, y0, x1, y1] : null, max: '2^' + (max - 15) };
  });
  // [position du joueur, point visé]
  const b = info.beacon, pad = info.pads[0], ph = info.phare;
  const views = {
    etals_face: [[0, 0.05, 15], [0, 4, -14]], etals_haut: [[0, 0.05, 15], [0, 14, -14]], etals_sol: [[0, 0.05, 15], [0, -6, 8]],
    etal_pres: [[3, 0.05, -6], [-6, 4.1, -12]], etal_pres_sol: [[3, 0.05, -6], [0, 0, -9]], etal_dessous: [[2.2, 0.05, -11], [1.2, 4.1, -13.6]],
    balise_sommet: [[b[0] + 14, 0.05, b[2] + 14], [b[0], 143.6, b[2]]], balise_mi: [[b[0] + 14, 0.05, b[2] + 14], [b[0], 30, b[2]]],
    rampe_sommet: [[pad[0] + 9, pad[1] + 0.05, pad[2] + 6], [pad[0], pad[1] + 26.2, pad[2]]],
    phare_sommet: [[ph[0] + 40, ph[1] + 0.05, ph[2] + 30], [ph[0], ph[1] + 600, ph[2]]], phare_base: [[ph[0] + 12, ph[1] + 0.05, ph[2] + 9], [ph[0], ph[1] + 20, ph[2]]],
    ciel_soleil: [[0, 0.05, 15], [-58, 36.05 + 1.7, -58]], ciel_planete: [[0, 0.05, 15], [62, 42 + 1.7, -51]],
  };
  let total = 0;
  for (const [name, [pos, tgt]] of Object.entries(views)) {
    await ev(([pos, tgt]) => {
      const L = window.__LUMEN, p = L.player; p.teleport({ x: pos[0], y: pos[1], z: pos[2] }, 0);
      const dx = tgt[0] - pos[0], dy = tgt[1] - (pos[1] + 1.7), dz = tgt[2] - pos[2], yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      p.yaw = yaw; p.pitch = pitch; L.step(1 / 60, 1); p.pos.set(pos[0], pos[1], pos[2]); p.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; L.step(1 / 60, 1); L.render();
    }, [pos, tgt]);
    const r = await scan(); total += r.anormaux + r.alpha;
    console.log(name.padEnd(15), JSON.stringify(r));
    await shot('nan_' + (process.env.TAG || '') + (emu ? 'emu_' : '') + quality + '_' + name);
  }
  console.log('TOTAL pixels anormaux :', total);
  if (process.env.SAFE) {
    const r = await ev(() => {
      const L = window.__LUMEN, T = L.THREE, R = L.renderer;
      const mk = () => new T.WebGLRenderTarget(4, 4, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
      const A = mk(), B = mk(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new T.PlaneGeometry(2, 2), vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
      const src = new T.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: vs, fragmentShader: 'uniform float z; varying vec2 vUv; void main(){ gl_FragColor = vUv.x < 0.5 ? vec4(z/z, 1.0/z, -1.0/z, z/z) : vec4(0.5, 100.0, -2.0, 0.3); }' });
      const fix = new T.ShaderMaterial({ uniforms: { t: { value: A.texture } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; varying vec2 vUv;\n' + L.SAFE + 'void main(){ gl_FragColor = lumenSafe(texture2D(t, vUv)); }' });
      const run = (mat, rt) => { const s = new T.Scene(); s.add(new T.Mesh(geo, mat)); R.setRenderTarget(rt); R.render(s, cam); const f = new Float32Array(64); R.readRenderTargetPixels(rt, 0, 0, 4, 4, f); return [Array.from(f.slice(0, 4)).map(String), Array.from(f.slice(12, 16)).map(String)]; };
      const a = run(src, A), bb = run(fix, B); R.setRenderTarget(null); return { source: a, assaini: bb };
    });
    console.log('garde-fou', JSON.stringify(r));
  }
};
