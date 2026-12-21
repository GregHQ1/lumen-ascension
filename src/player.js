// Joueur : déplacement à la première personne, sauts (coyote, tampon, double saut), ruée, collisions.
import * as THREE from 'three';
import { clamp, damp } from './data.js';

const G = 26, GLIDE = 3.2, FALL_MULT = 1.35, JUMP = 10, JUMP2 = 9.5, WALK = 7, SPRINT = 10.5, RADIUS = 0.42, HEIGHT = 1.75, EYE = 1.62;

export class Player {
  constructor(world, input, hooks) {
    this.w = world; this.in = input; this.hooks = hooks;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0;
    this.grounded = false; this.coyote = 0; this.jumpBuf = 0; this.jumps = 0; this.dashT = 0; this.dashCd = 0; this.launched = false;
    this.ground = null; this.stepAcc = 0; this.airTime = 0; this.fallStart = 0; this.canDouble = false; this.canDash = false; this.canGlide = false; this.gliding = false;
    this.acc = 0; this.gait = 0; this.stepSide = 1; this.frozen = false; this.dashDir = new THREE.Vector3(); this.speed = 0; this.landDip = 0; this.landVel = 0; this.gravK = 1; // loi « Air léger » : gravité réduite
  }
  teleport(p, yaw) { this.pos.copy(p); this.vel.set(0, 0, 0); if (yaw !== undefined) this.yaw = yaw; this.grounded = false; this.launched = false; this.dashT = 0; }
  // Recul après un coup : court, et le joueur garde la main en l'air pour revenir sur l'île.
  knock(x, y, z) { this.vel.set(x, y, z); this.launched = false; this.grounded = false; this.coyote = 0; this.jumps = Math.max(this.jumps, 1); this.dashT = 0; }
  launch(v) { this.vel.copy(v); this.launched = true; this.grounded = false; this.coyote = 0; this.jumps = 1; }

  // Hauteur du sol sous (x,z) : le plus haut appui situé sous `yMax`.
  support(x, z, yMax) {
    let best = -Infinity, ref = null;
    for (const isl of this.w.islands) { if (isl.y > yMax) continue; const dx = x - isl.x, dz = z - isl.z, d2 = dx * dx + dz * dz; if (d2 > isl.r * isl.r * 1.4) continue; if (Math.sqrt(d2) < isl.radAt(Math.atan2(dz, dx)) && isl.y > best) { best = isl.y; ref = isl; } }
    for (const b of this.w.boxes) { if (b.max.y > yMax || b.max.y <= best) continue; if (x > b.min.x - RADIUS * 0.5 && x < b.max.x + RADIUS * 0.5 && z > b.min.z - RADIUS * 0.5 && z < b.max.z + RADIUS * 0.5) { best = b.max.y; ref = b; } }
    for (const c of this.w.tops || []) { if (c.y > yMax || c.y <= best) continue; if (Math.hypot(x - c.x, z - c.z) < c.r) { best = c.y; ref = c; } }
    return { y: best, ref };
  }

  update(dt) {
    this.acc += Math.min(dt, 0.1); const H = 1 / 120;
    while (this.acc >= H) { this.step(H); this.acc -= H; }
  }

  step(dt) {
    if (this.frozen) return;
    const inp = this.in, p = this.pos, v = this.vel;
    // Direction voulue, dans le repère de la caméra.
    // Clavier (tout ou rien) et manette tactile (dosée) s'additionnent.
    const f = (inp.key('KeyW') || inp.key('ArrowUp') ? 1 : 0) - (inp.key('KeyS') || inp.key('ArrowDown') ? 1 : 0) + (inp.axisY || 0);
    const s = (inp.key('KeyD') ? 1 : 0) - (inp.key('KeyA') ? 1 : 0) + (inp.axisX || 0);
    const mag = Math.min(1, Math.hypot(f, s));
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const wl = Math.hypot(wx, wz); if (wl > 1e-3) { wx /= wl; wz /= wl; }
    const sprint = inp.key('ShiftLeft') || inp.key('ShiftRight') || !!inp.touchSprint; const target = wl > 1e-3 ? (sprint ? SPRINT : WALK) * mag : 0;
    this.moveX = clamp(s, -1, 1); this.moving = wl > 1e-3; this.sprinting = sprint && this.moving;

    // Ruée : courte, horizontale, sans gravité.
    this.dashCd -= dt;
    if (this.canDash && inp.consume('dash') && this.dashCd <= 0) {
      this.dashT = 0.22; this.dashCd = 1.1; if (wl > 1e-3) this.dashDir.set(wx, 0, wz); else this.dashDir.set(-sy, 0, -cy);
      this.hooks.onDash && this.hooks.onDash();
    }
    if (this.dashT > 0) { this.dashT -= dt; v.x = this.dashDir.x * 26; v.z = this.dashDir.z * 26; v.y = Math.max(v.y, 0) * 0.5; if (this.dashT <= 0) { v.x *= 0.5; v.z *= 0.5; } }
    else {
      const ctrl = this.launched ? 5 : (this.grounded ? 62 : 24);
      const hx = v.x, hz = v.z; const tx = wx * target, tz = wz * target;
      if (this.launched && wl < 1e-3) { /* en vol lancé : on garde la trajectoire */ }
      else if (this.grounded || wl > 1e-3) { const dx = tx - hx, dz = tz - hz, dl = Math.hypot(dx, dz), stepv = ctrl * dt; if (dl <= stepv) { v.x = tx; v.z = tz; } else { v.x += dx / dl * stepv; v.z += dz / dl * stepv; } }
      else { const k = Math.exp(-0.6 * dt); v.x *= k; v.z *= k; }
      v.y -= G * this.gravK * (v.y < 0 && !this.launched ? FALL_MULT : 1) * dt; if (v.y < -60) v.y = -60;
      // Plané (don d'un Gardien) : saut maintenu, la chute est retenue.
      this.gliding = !!this.canGlide && !this.grounded && v.y < -GLIDE && inp.key('Space'); if (this.gliding) { v.y = Math.min(-GLIDE, v.y + 120 * dt); this.launched = false; }
    }

    // Saut : tampon d'entrée et délai de grâce après le bord.
    this.jumpBuf -= dt; this.coyote -= dt;
    if (inp.consume('jump')) this.jumpBuf = 0.13;
    if (this.jumpBuf > 0) {
      if (this.coyote > 0) { v.y = JUMP; this.jumpBuf = 0; this.coyote = 0; this.grounded = false; this.jumps = 1; if (this.ground && this.ground.vel) { v.x += this.ground.vel.x; v.z += this.ground.vel.z; } this.hooks.onJump && this.hooks.onJump(1); }
      else if (this.canDouble && this.jumps < 2 && !this.grounded) { v.y = JUMP2; this.jumpBuf = 0; this.jumps = 2; this.launched = false; this.hooks.onJump && this.hooks.onJump(2); }
    }
    if (!inp.key('Space') && v.y > 4 && !this.launched && this.jumps === 1) v.y -= 28 * dt; // saut court si on relâche

    // Déplacement horizontal puis collisions latérales.
    p.x += v.x * dt; p.z += v.z * dt;
    if (this.grounded && this.ground && this.ground.vel) { p.x += this.ground.vel.x * dt; p.z += this.ground.vel.z * dt; }
    this.collideSides();

    // Déplacement vertical : atterrissage sur le plus haut appui franchi.
    const prevY = p.y; p.y += v.y * dt;
    if (v.y <= 0) {
      const sup = this.support(p.x, p.z, prevY + 0.35);
      if (sup.ref && p.y <= sup.y) {
        const impact = -v.y; p.y = sup.y; v.y = 0;
        if (!this.grounded) { this.grounded = true; this.launched = false; this.jumps = 0; this.landVel = impact; this.hooks.onLand && this.hooks.onLand(impact, sup.ref, this.airTime); this.airTime = 0; }
        this.ground = sup.ref; this.coyote = 0.12;
      } else if (this.grounded) { this.grounded = false; this.ground = null; }
    } else {
      this.grounded = false; this.ground = null;
      // Plafonds : dessous des plateformes.
      for (const b of this.w.boxes) if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && prevY + HEIGHT <= b.min.y + 0.05 && p.y + HEIGHT > b.min.y) { p.y = b.min.y - HEIGHT; v.y = 0; }
    }
    if (!this.grounded) this.airTime += dt;

    // Pas : cadence liée à la distance parcourue.
    this.speed = Math.hypot(v.x, v.z);
    if (this.grounded && this.speed > 1) { const L = this.sprinting ? 2.9 : 2.4; this.stepAcc += this.speed * dt; if (this.stepAcc >= L) { this.stepAcc -= L; this.stepSide = -this.stepSide; this.hooks.onStep && this.hooks.onStep(this.stepSide); } this.gait = Math.min(1, this.stepAcc / L); }
    if (p.y < -20) this.hooks.onFall && this.hooks.onFall();
  }

  collideSides() {
    const p = this.pos, feet = p.y, head = p.y + HEIGHT;
    // Corps des îles : sous le plateau, on est repoussé vers l'extérieur.
    for (const isl of this.w.islands) {
      if (feet >= isl.y - 0.3 || head < isl.y - isl.depth) continue;
      const dx = p.x - isl.x, dz = p.z - isl.z, d = Math.hypot(dx, dz); if (d > isl.r * 1.3) continue;
      const a = Math.atan2(dz, dx), rr = isl.rad(a); const yRel = clamp((isl.y - Math.min(head, isl.y)) / isl.depth, 0, 1); const u = Math.pow(yRel, 1 / 1.15); const bodyR = rr * Math.pow(1 - u, 0.75) + RADIUS;
      if (d < bodyR) { const k = bodyR / Math.max(d, 1e-3); p.x = isl.x + dx * k; p.z = isl.z + dz * k; }
    }
    for (const b of this.w.boxes) {
      if (feet >= b.max.y - 0.25 || head <= b.min.y) continue;
      const cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 < RADIUS * RADIUS) { if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (RADIUS - d) / d; p.x += dx * k; p.z += dz * k; } else { const l = p.x - b.min.x, r = b.max.x - p.x, n = p.z - b.min.z, f = b.max.z - p.z, m = Math.min(l, r, n, f); if (m === l) p.x = b.min.x - RADIUS; else if (m === r) p.x = b.max.x + RADIUS; else if (m === n) p.z = b.min.z - RADIUS; else p.z = b.max.z + RADIUS; } }
    }
    for (const c of this.w.cyls) {
      if (feet >= c.y1 - 0.2 || head <= c.y0 || c.off) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), rr = c.r + RADIUS;
      if (d < rr) { const k = rr / Math.max(d, 1e-3); p.x = c.x + dx * k; p.z = c.z + dz * k; }
    }
  }
  eye(out) { return out.set(this.pos.x, this.pos.y + EYE, this.pos.z); }
}
export const PLAYER = { EYE, HEIGHT, RADIUS, G, SPRINT, WALK };
