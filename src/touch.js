// Commandes tactiles : manette virtuelle sous le pouce gauche, regard au pouce droit, boutons d'action.
// Le module ne fait qu'alimenter Input (axes, regard, touches) : le reste du jeu ne sait pas d'où viennent les entrées.
const $ = id => document.getElementById(id);

export function setupTouch(input, api) {
  const layer = $('touch'), joy = $('joy'), knob = joy.querySelector('i'), prompt = $('prompt'), tip = $('t-look');
  const R = 52;        // course de la manette, en pixels
  const LOOK = 2.3;    // un pixel de doigt vaut 2,3 pixels de souris
  const st = { joy: null, look: null, fire: null, jump: null, ox: 0, oy: 0, lx: 0, ly: 0 };
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`; };
  const btn = name => layer.querySelector(`[data-t="${name}"]`);

  function release() {
    st.joy = st.look = st.fire = st.jump = null; input.axisX = input.axisY = 0; input.touchSprint = false;
    joy.classList.remove('on'); joy.style.left = joy.style.top = joy.style.bottom = ''; setKnob(0, 0);
    for (const b of layer.querySelectorAll('.tb.on')) b.classList.remove('on');
  }
  input.onClear = release;

  function setMode(on) {
    if (input.touchMode === on) return; input.touchMode = on; document.body.classList.toggle('touch', on);
    if (!on) { release(); input.fire = false; input.keys.delete('Space'); }
    api.onMode && api.onMode(on);
  }
  // Un écran tactile seul active les commandes d'emblée ; sur un appareil mixte, le dernier pointeur utilisé décide.
  try { if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) setMode(true); } catch (e) { }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setMode(true); else if (e.pointerType === 'mouse') setMode(false); }, true);
  addEventListener('touchstart', () => setMode(true), { capture: true, passive: true });

  const inPrompt = t => { if (!prompt.classList.contains('on')) return false; const r = prompt.getBoundingClientRect(), m = 14; return t.clientX >= r.left - m && t.clientX <= r.right + m && t.clientY >= r.top - m && t.clientY <= r.bottom + m; };

  layer.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const b = t.target && t.target.closest ? t.target.closest('[data-t]') : null, kind = b ? b.dataset.t : '';
      if (kind === 'pause') { api.pause(); return; }
      if (kind === 'jump') { st.jump = t.identifier; input.keys.add('Space'); input.edge('jump'); b.classList.add('on'); continue; }
      if (kind === 'dash' || kind === 'onde' || kind === 'grap' || kind === 'drone') { input.edge(kind); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 160); continue; }
      if (kind === 'fire') {
        st.fire = t.identifier; input.fire = true; b.classList.add('on');
        // Le doigt posé sur « Récolter » vise aussi : on frappe et on regarde du même pouce.
        if (st.look === null) { st.look = t.identifier; st.lx = t.clientX; st.ly = t.clientY; }
        continue;
      }
      if (inPrompt(t)) { input.edge('interact'); continue; }
      if (t.clientX < innerWidth * 0.42 && st.joy === null) {
        st.joy = t.identifier; st.ox = t.clientX; st.oy = t.clientY;
        joy.style.left = (t.clientX - 62) + 'px'; joy.style.top = (t.clientY - 62) + 'px'; joy.style.bottom = 'auto'; joy.classList.add('on'); setKnob(0, 0);
        continue;
      }
      if (st.look === null) { st.look = t.identifier; st.lx = t.clientX; st.ly = t.clientY; }
    }
  }, { passive: false });

  layer.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === st.joy) {
        let dx = t.clientX - st.ox, dy = t.clientY - st.oy; const d = Math.hypot(dx, dy);
        // Au-delà de la course, le centre suit le doigt : un demi-tour reste immédiat.
        if (d > R) { const k = (d - R) / d; st.ox += dx * k; st.oy += dy * k; dx = t.clientX - st.ox; dy = t.clientY - st.oy; joy.style.left = (st.ox - 62) + 'px'; joy.style.top = (st.oy - 62) + 'px'; }
        const m = Math.min(1, Math.hypot(dx, dy) / R);
        if (m < 0.14) { input.axisX = input.axisY = 0; } else { input.axisX = dx / R; input.axisY = -dy / R; }
        input.touchSprint = m > 0.93; setKnob(dx, dy);
      }
      if (t.identifier === st.look) {
        input.accX += (t.clientX - st.lx) * LOOK; input.accY += (t.clientY - st.ly) * LOOK; st.lx = t.clientX; st.ly = t.clientY;
        if (tip && !tip.classList.contains('off')) tip.classList.add('off');
      }
    }
  }, { passive: false });

  function end(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const id = t.identifier;
      if (id === st.joy) { st.joy = null; input.axisX = input.axisY = 0; input.touchSprint = false; joy.classList.remove('on'); joy.style.left = joy.style.top = joy.style.bottom = ''; setKnob(0, 0); }
      if (id === st.fire) { st.fire = null; input.fire = false; btn('fire').classList.remove('on'); }
      if (id === st.jump) { st.jump = null; input.keys.delete('Space'); btn('jump').classList.remove('on'); }
      if (id === st.look) st.look = null;
    }
  }
  layer.addEventListener('touchend', end, { passive: false });
  layer.addEventListener('touchcancel', end, { passive: false });
  layer.addEventListener('contextmenu', e => e.preventDefault());
  return { setMode, state: st };
}
