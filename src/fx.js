// Effets : particules additives, poussières ambiantes, ondes de choc, faisceaux.
import * as THREE from 'three';

export class Particles {
  constructor(scene, max = 3200) {
    this.max = max; this.i = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 3); this.s = new Float32Array(max); this.a = new Float32Array(max);
    this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.g = new Float32Array(max); this.d = new Float32Array(max); this.s0 = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.s, 1)); geo.setAttribute('alpha', new THREE.BufferAttribute(this.a, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); vA=alpha*smoothstep(0.25,1.3,-mv.z); gl_PointSize = min(size*uScale/max(-mv.z,0.1), uScale*0.09); gl_Position=projectionMatrix*mv; }', // près de l'œil : taille bornée et fondu, pour ne jamais voiler l'écran
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 q=gl_PointCoord-0.5; float d=length(q); float m=1.0-smoothstep(0.0,0.5,d); gl_FragColor=vec4(vC*m*m*vA,1.0); }',
    });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points); this.geo = geo;
  }
  // Émet n particules depuis `pos`. dir : direction privilégiée (optionnelle), spread : ouverture 0..1.
  emit(pos, { n = 10, color = 0xffffff, speed = 4, dir = null, spread = 1, up = 0, life = 0.6, size = 0.18, gravity = 9, drag = 1.5, boost = 2, jitter = 0.1 } = {}) {
    const col = color.isColor ? color : new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % this.max;
      let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      if (dir) { x = dir.x * (1 - spread) + x * spread; y = dir.y * (1 - spread) + y * spread; z = dir.z * (1 - spread) + z * spread; }
      const sp = speed * (0.35 + Math.random() * 0.85);
      this.p[i * 3] = pos.x + (Math.random() - 0.5) * jitter; this.p[i * 3 + 1] = pos.y + (Math.random() - 0.5) * jitter; this.p[i * 3 + 2] = pos.z + (Math.random() - 0.5) * jitter;
      this.v[i * 3] = x * sp; this.v[i * 3 + 1] = y * sp + up; this.v[i * 3 + 2] = z * sp;
      const b = boost * (0.7 + Math.random() * 0.6); this.c[i * 3] = col.r * b; this.c[i * 3 + 1] = col.g * b; this.c[i * 3 + 2] = col.b * b;
      this.ml[i] = this.life[i] = life * (0.6 + Math.random() * 0.8); this.s0[i] = size * (0.6 + Math.random() * 0.8); this.g[i] = gravity; this.d[i] = drag;
    }
  }
  update(dt) {
    const { p, v, life, ml, s, a, s0, g, d, max } = this;
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) { if (a[i] !== 0) { a[i] = 0; s[i] = 0; } continue; }
      life[i] -= dt; const k = Math.exp(-d[i] * dt), j = i * 3;
      v[j] *= k; v[j + 1] = v[j + 1] * k - g[i] * dt; v[j + 2] *= k;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      const t = Math.max(life[i] / ml[i], 0); a[i] = t; s[i] = s0[i] * (0.4 + 0.6 * t);
    }
    const at = this.geo.attributes; at.position.needsUpdate = true; at.size.needsUpdate = true; at.alpha.needsUpdate = true; at.color.needsUpdate = true;
  }
}

// Poussières dorées qui dérivent autour du joueur : elles donnent de l'air et de l'échelle.
export function makeMotes(scene, count) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = Math.random() * 44; pos[i * 3 + 1] = Math.random() * 26; pos[i * 3 + 2] = Math.random() * 44; seed[i] = Math.random() * 100; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uTime: { value: 0 }, uPlayer: { value: new THREE.Vector3() }, uScale: { value: 600 } },
    vertexShader: 'attribute float seed; uniform float uTime; uniform vec3 uPlayer; uniform float uScale; varying float vA; void main(){ vec3 p = position + vec3(sin(uTime*0.21+seed)*1.6 + uTime*0.35, sin(uTime*0.33+seed*1.7)*1.2 + uTime*0.12, cos(uTime*0.27+seed*0.6)*1.6); vec3 b = vec3(44.0,26.0,44.0); p = mod(p - uPlayer + b*0.5, b) - b*0.5 + uPlayer; vec4 mv = modelViewMatrix*vec4(p,1.0); float tw = 0.55+0.45*sin(uTime*1.7+seed*9.0); vA = tw * (1.0-smoothstep(12.0,22.0,length(p-uPlayer))) * smoothstep(0.6,2.5,-mv.z); gl_PointSize = (0.05+0.05*fract(seed))*uScale/max(-mv.z,0.1); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-0.5); float m=1.0-smoothstep(0.0,0.5,d); gl_FragColor=vec4(vec3(1.0,0.86,0.6)*m*m*vA*1.6,1.0); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts);
  return { update(t, playerPos) { mat.uniforms.uTime.value = t; mat.uniforms.uPlayer.value.copy(playerPos); }, mat };
}

// Ondes de choc : anneaux additifs qui s'élargissent puis s'éteignent.
export class Rings {
  constructor(scene, n = 8) {
    this.list = []; const geo = new THREE.RingGeometry(0.86, 1, 48);
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.visible = false; m.rotation.x = -Math.PI / 2; scene.add(m); this.list.push({ m, t: 1, dur: 1, r0: 0, r1: 1 }); }
    this.i = 0;
  }
  spawn(pos, { color = 0xffffff, r0 = 0.3, r1 = 5, dur = 0.5, flat = true, normal = null, boost = 1.5 } = {}) {
    const r = this.list[this.i]; this.i = (this.i + 1) % this.list.length; r.t = 0; r.dur = dur; r.r0 = r0; r.r1 = r1; r.boost = boost;
    r.m.position.copy(pos); r.m.material.color.set(color).multiplyScalar(boost); r.m.visible = true;
    if (normal) r.m.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z); else r.m.rotation.set(-Math.PI / 2, 0, 0);
  }
  update(dt) { for (const r of this.list) { if (!r.m.visible) continue; r.t += dt / r.dur; if (r.t >= 1) { r.m.visible = false; continue; } const e = 1 - Math.pow(1 - r.t, 3); r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e); r.m.material.opacity = (1 - r.t) * 0.9; } }
}

// Colonne de lumière (Balise, Phare, rampes, étals) : cylindre ouvert, dégradé vertical, additif.
// La hauteur h est bornée avant pow() : interpolée, elle dépasse 1 de très peu sur le bord supérieur, et pow() d'une base
// négative rend NaN sur les cartes Apple (Metal). Un seul pixel NaN, étalé par le halo, masquait un grand rectangle de l'écran.
export function lightColumn(radius, height, color, strength = 1) {
  const geo = new THREE.CylinderGeometry(radius, radius * 0.75, height, 24, 1, true); geo.translate(0, height / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uStrength: { value: strength }, uH: { value: height } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; uniform float uTime; uniform float uStrength; uniform float uH; void main(){ float h = clamp(vP.y/uH, 0.0, 1.0); float fade = pow(1.0-h+1e-4, 1.6) * smoothstep(0.0,0.03,h); float rim = pow(abs(dot(vN,vV))+1e-4, 1.5); float flow = 0.75+0.25*sin(vP.y*1.3 - uTime*5.0 + atan(vP.z,vP.x)*3.0); gl_FragColor = vec4(uColor*fade*rim*flow*uStrength, 1.0); }',
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 3; return m;
}
