// Stunt Studio, made by Stockout Studio
// input.js: keys, gamepad, thumbs, mouse, and leaning the phone. What comes out: gas, brake, steer. In the air only the front wheels obey.

export function createInput(el, on) {
  const key = new Set(), fingers = new Map();
  let steer = 0, tilt = 0, tilt0 = null, hold = 0, two = 0, twoMoved = false, padWas = 0, seen = 'none';
  const wake = (kind) => { seen = kind; on.wake(kind); };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.code; if (/^(Arrow|Space)/.test(k)) e.preventDefault();
    if (e.repeat) return;
    if (k === 'KeyR' || k === 'Backspace') { wake('keys'); on.again(); return; }
    if (k === 'KeyM') { on.quiet(); return; }
    if (k === 'KeyC') { on.car(); return; }
    if (k === 'KeyF') { on.full(); return; }
    if (k === 'KeyP') { on.rest(); return; }
    if (e.target && e.target.tagName === 'BUTTON' && (k === 'Enter' || k === 'Space')) return;
    if (/^F\d|Escape|Tab|Meta|Shift|Control|Alt/.test(k)) return;
    key.add(k); wake('keys'); if (/^(KeyW|ArrowUp|Space|Enter)$/.test(k)) on.go();
  });
  addEventListener('keyup', (e) => key.delete(e.code));
  addEventListener('blur', () => { key.clear(); fingers.clear(); });

  // one finger (or the mouse) held down is the gas; sliding it left and right leans the wheels; two fingers: a tap = again, held = brake
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; window.focus();
    fingers.set(e.pointerId, { x0: e.clientX, x: e.clientX, y0: e.clientY, t: e.timeStamp });
    try { el.setPointerCapture(e.pointerId); } catch { /* a finger that is already gone */ }
    if (fingers.size === 2) { two = e.timeStamp; twoMoved = false; }
    wake(e.pointerType === 'mouse' ? 'mouse' : 'touch'); if (fingers.size === 1) on.go();
  });
  el.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (!f) return; f.x = e.clientX; if (Math.hypot(e.clientX - f.x0, e.clientY - f.y0) > 24) twoMoved = true;
    const reach = span(); if (f.x - f.x0 > reach) f.x0 = f.x - reach; else if (f.x0 - f.x > reach) f.x0 = f.x + reach; }); // the middle follows a thumb that went too far
  const up = (e) => { if (fingers.size === 2 && two && e.timeStamp - two < 280 && !twoMoved && e.type === 'pointerup') { two = 0; on.again(); } fingers.delete(e.pointerId); if (fingers.size < 2) two = 0; wake(e.pointerType === 'mouse' ? 'mouse' : 'touch'); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  for (const n of ['contextmenu', 'touchstart', 'touchmove', 'gesturestart']) el.addEventListener(n, (e) => e.preventDefault(), { passive: false });
  const span = () => Math.min(90, Math.max(46, innerWidth * .14));

  // leaning the phone, where the browser gives it without a question; the way it is held at the start counts as straight
  function lean(e) {
    if (e.gamma == null) return;
    const a = (screen.orientation && screen.orientation.angle) || 0, side = a === 90 ? e.beta : a === 270 ? -e.beta : a === 180 ? -e.gamma : e.gamma;
    if (tilt0 == null) tilt0 = side; tilt0 += Math.max(-.02, Math.min(.02, side - tilt0));
    const d = side - tilt0; tilt = Math.abs(d) < 4 ? 0 : Math.max(-1, Math.min(1, (d - Math.sign(d) * 4) / 20));
  }
  const asks = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  if (typeof DeviceOrientationEvent !== 'undefined' && !asks && matchMedia('(pointer: coarse)').matches) addEventListener('deviceorientation', lean);

  function pad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of list) if (p && p.connected && p.mapping === 'standard') return p;
    return null;
  }
  return {
    read(dt) {
      let gas = 0, brake = 0, want = 0, direct = false;
      if (key.has('KeyW') || key.has('ArrowUp') || key.has('Space') || key.has('Enter')) gas = 1;
      if (key.has('KeyS') || key.has('ArrowDown')) brake = 1;
      want = (key.has('KeyD') || key.has('ArrowRight') ? 1 : 0) - (key.has('KeyA') || key.has('ArrowLeft') ? 1 : 0);
      if (fingers.size) {
        const f = fingers.values().next().value; gas = 1;
        want = Math.max(-1, Math.min(1, (f.x - f.x0) / span() + tilt)); want = Math.sign(want) * Math.pow(Math.abs(want), 1.3); direct = true;
        if (fingers.size > 1 && two && performance.now() - two > 280) { gas = 0; brake = 1; }
      } else if (tilt && seen === 'touch') { want = tilt; direct = true; }
      const p = pad();
      if (p) {
        const b = (i) => (p.buttons[i] ? p.buttons[i].value : 0), x = p.axes[0] || 0, g = Math.max(b(7), b(0)), any = (g > .1 ? 1 : 0) | (b(3) > .5 || b(8) > .5 ? 2 : 0) | (Math.abs(x) > .35 ? 4 : 0) | (b(6) > .1 ? 8 : 0) | (b(9) > .5 ? 16 : 0);
        if (any & ~padWas) { wake('pad'); if (any & 1 & ~padWas) on.go(); if (any & 2 & ~padWas) on.again(); if (any & 16 & ~padWas) on.quiet(); }
        padWas = any; if (g > gas) gas = g; if (b(6) > brake) brake = b(6);
        if (Math.abs(x) > .08) { want = Math.sign(x) * Math.pow((Math.abs(x) - .08) / .92, 1.5); direct = true; }
      }
      const d = want - steer, rate = direct ? 14 : 30; steer += Math.abs(d) < rate * dt ? d : Math.sign(d) * rate * dt; // the physics itself lets the wheels take their time
      hold = gas > .3 ? hold + dt : 0;
      return { gas, brake, steer, pitch: 0, roll: 0, yaw: 0 };
    },
    get held() { return hold; },
    get kind() { return seen; },
    canAskTilt: asks,
    async askTilt() { try { if (await DeviceOrientationEvent.requestPermission() === 'granted') { tilt0 = null; addEventListener('deviceorientation', lean); return true; } } catch { /* then without */ } return false; },
    straighten() { tilt0 = null; },
  };
}
