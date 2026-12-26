// Stunt Studio, made by Stockout Studio
// input.js: keys, gamepad, thumbs and mouse. What comes out: gas, brake, steer, nitrous, handbrake, and whether time shall run back.
// The keys are the big game's. On a phone a thumb held anywhere is the gas and slides to steer; three faint places at the edge are brake, nitrous
// and time. A thumb that begins on one of them steers by sliding too, so one thumb can do everything.

export function createInput(el, on) {
  const key = new Set(), fingers = new Map(), any = (...k) => k.some((x) => key.has(x)), now = { gas: 0, brake: 0, steer: 0, keys: true, nitro: false, hand: false, back: false, pitch: 0, roll: 0, yaw: 0 };
  let padWas = 0, pads = null;
  const wake = (kind) => on.wake(kind);

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.code; if (/^(Arrow|Space|Backspace)/.test(k)) e.preventDefault();
    if (e.repeat) return;
    const tap = { KeyR: on.again, KeyM: on.quiet, KeyC: on.car, KeyF: on.full, KeyP: on.rest, Escape: on.rest, KeyX: on.clip, KeyN: on.next }[k]; if (tap) { if (k === 'KeyR') wake('keys'); tap(); return; }
    if (e.target && e.target.closest && e.target.closest('button, a') && (k === 'Enter' || k === 'Space')) return;
    if (/^F\d|Tab|Meta|Control|Alt|CapsLock/.test(k)) return;
    key.add(k); wake('keys'); if (/^(KeyW|ArrowUp|Space|Enter)$/.test(k)) on.go();
  });
  addEventListener('keyup', (e) => key.delete(e.code));
  addEventListener('blur', () => { key.clear(); fingers.clear(); on.thumbs(new Set()); });

  // one finger (or the mouse) held down is the gas; sliding it left and right leans the wheels
  const tell = () => on.thumbs(new Set([...fingers.values()].map((f) => f.as)));
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; window.focus(); const mouse = e.pointerType === 'mouse', as = mouse ? 'go' : on.place(e.clientX, e.clientY) || 'go';
    fingers.set(e.pointerId, { x0: e.clientX, x: e.clientX, as });
    try { el.setPointerCapture(e.pointerId); } catch { /* a finger that is already gone */ }
    wake(mouse ? 'mouse' : 'touch'); tell(); if (fingers.size === 1 && as === 'go') on.go();
  });
  el.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (!f) return; f.x = e.clientX; const reach = span(); if (f.x - f.x0 > reach) f.x0 = f.x - reach; else if (f.x0 - f.x > reach) f.x0 = f.x + reach; }); // the middle follows a thumb that went too far
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => { fingers.delete(e.pointerId); tell(); });
  for (const n of ['contextmenu', 'touchstart', 'touchmove', 'gesturestart']) el.addEventListener(n, (e) => e.preventDefault(), { passive: false });
  const span = () => Math.min(90, Math.max(46, innerWidth * .14)), slide = (f) => (f.x - f.x0) / span();

  // one look at the gamepad a picture: it only answers if one asks. A or the right trigger gas, left trigger brake, X handbrake, B nitrous, left shoulder time, right shoulder clip, Y again, Start pause, the cross: another vehicle, up: the next place
  const TAPS = [[1, 'go'], [2, 'again'], [16, 'rest'], [32, 'clip'], [256, 'car'], [512, 'next']];
  function poll() {
    pads = null; const list = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of list) if (p && p.connected && p.mapping === 'standard') { pads = p; break; }
    if (!pads) return; const b = (i) => (pads.buttons[i] ? pads.buttons[i].value : 0), x = pads.axes[0] || 0;
    const m = (Math.max(b(7), b(0)) > .1 ? 1 : 0) | (b(3) > .5 || b(8) > .5 ? 2 : 0) | (Math.abs(x) > .35 ? 4 : 0) | (b(6) > .1 ? 8 : 0) | (b(9) > .5 ? 16 : 0) | (b(5) > .5 ? 32 : 0) | (b(1) > .5 ? 64 : 0) | (b(4) > .5 ? 128 : 0) | (b(14) > .5 || b(15) > .5 ? 256 : 0) | (b(12) > .5 ? 512 : 0), fresh = m & ~padWas; padWas = m;
    if (!fresh) return; if (fresh & ~816) wake('pad'); for (const [bit, what] of TAPS) if (fresh & bit) on[what]();
  }
  return {
    poll,
    /** what the hands do right now */
    read() {
      let gas = any('KeyW', 'ArrowUp') ? 1 : 0, brake = any('KeyS', 'ArrowDown') ? 1 : 0, want = (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0), keys = true, nitro = any('ShiftLeft', 'ShiftRight'), hand = key.has('Space'), back = key.has('Backspace');
      if (fingers.size) {
        let x = 0, go = false, stop = false; for (const f of fingers.values()) { if (f.as === 'time') { back = true; continue; } x += slide(f); if (f.as === 'brake') stop = true; else go = true; if (f.as === 'nitro') nitro = true; }
        if (stop) brake = 1; else if (go) gas = 1; x = Math.max(-1, Math.min(1, x)); if (!want) { want = Math.sign(x) * Math.pow(Math.abs(x), 1.3); keys = false; }
      }
      if (pads) {
        const b = (i) => (pads.buttons[i] ? pads.buttons[i].value : 0), x = pads.axes[0] || 0; gas = Math.max(gas, b(7), b(0)); brake = Math.max(brake, b(6)); if (b(1) > .5) nitro = true; if (b(2) > .5) hand = true; if (b(4) > .5) back = true;
        if (Math.abs(x) > .08) { want = Math.sign(x) * Math.pow((Math.abs(x) - .08) / .92, 1.5); keys = false; }
      }
      now.gas = gas; now.brake = brake; now.steer = want; now.keys = keys; now.nitro = nitro; now.hand = hand; now.back = back; return now;
    },
  };
}
