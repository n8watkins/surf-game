// Thumbs, keys, mouse and gamepad, folded into one push in the direction the surfer should go.
// x: -1 up the wave, +1 down it. y: +1 on ahead, -1 back towards the foam. The wave is always on the left of the picture, so that
// is also where to push on the screen. There is one button: hold it to jump off the lip, press it in the air to grab the board.
import { clamp } from './math.js';

const { abs, hypot, min, max, sign } = Math;
const HOLD = { KeyA: 'up', ArrowLeft: 'up', KeyD: 'down', ArrowRight: 'down', KeyW: 'on', ArrowUp: 'on', KeyS: 'back', ArrowDown: 'back', Space: 'jump', KeyZ: 1, KeyJ: 1, KeyX: 2, KeyK: 2, KeyC: 3, KeyL: 3 };
const MENU = { ArrowLeft: 'prev', KeyA: 'prev', ArrowRight: 'next', KeyD: 'next' };
const TAP = { Escape: 'pause', KeyP: 'pause', KeyR: 'again', KeyM: 'mute' };

export class Input {
  // area: what a thumb can be put down on. button: the one button. tap(name) hears pause, again, mute, and in the menus next, prev, yes, back.
  constructor({ area, button, tap = () => {}, device = () => {} }) {
    Object.assign(this, { area, button, tap, hearDevice: device, held: {}, stick: null, second: null, btn: null, presses: 0, airAt: 0, was: false, kx: 0, ky: 0, live: false, padBits: 0 });
    this.device = matchMedia('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keys'; this.I = { x: 0, y: 0, jump: 0, grab: 0 };
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = HOLD[e.code], t = TAP[e.code]; if (this.live && k) e.preventDefault(); if (e.repeat) return; if (k && this.live) { this.use('keys'); this.held[e.code] = k; if (k === 'jump') this.presses++; } if (t) this.tap(t); if (!this.live && MENU[e.code]) this.tap(MENU[e.code]); });
    addEventListener('keyup', (e) => { delete this.held[e.code]; if (e.key === 'Meta') this.held = {}; });
    addEventListener('blur', () => { this.release(); this.tap('away'); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.release(); this.tap('away'); } });
    // The first finger steers from wherever it lands. A second one anywhere is the button, so nobody has to look for it.
    const down = (e, onButton) => { if (!this.live) return; e.preventDefault(); if (e.pointerType === 'touch') this.use('touch'); else if (e.button) return; try { e.target.setPointerCapture(e.pointerId); } catch { /* a finger that is already gone */ }
      if (onButton || this.stick) { if (this.btn == null) { this.btn = e.pointerId; this.presses++; } return; } this.stick = { id: e.pointerId, bx: e.clientX, by: e.clientY, x: e.clientX, y: e.clientY }; };
    const move = (e) => { const s = this.stick; if (!s || s.id !== e.pointerId) return; s.x = e.clientX; s.y = e.clientY; const r = this.reach() * 1.12, dx = s.x - s.bx, dy = s.y - s.by, d = hypot(dx, dy); if (d > r) { s.bx += dx * (1 - r / d); s.by += dy * (1 - r / d); } }; // the ring comes along, so turning back never takes a long way
    const up = (e) => { if (this.stick && this.stick.id === e.pointerId) this.stick = null; if (this.btn === e.pointerId) this.btn = null; };
    for (const [el, b] of [[area, false], [button, true]]) { el.addEventListener('pointerdown', (e) => down(e, b)); el.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up); el.addEventListener('contextmenu', (e) => e.preventDefault()); }
  }
  reach() { return clamp(min(innerWidth, innerHeight) * 0.13, 38, 62); }
  use(d) { if (d !== this.device) { this.device = d; this.hearDevice(d); } }
  release() { this.held = {}; this.stick = null; this.btn = null; this.kx = this.ky = 0; }
  pad() { try { return [...navigator.getGamepads()].find((p) => p && p.connected && p.mapping === 'standard') || [...navigator.getGamepads()].find(Boolean); } catch { return null; } } // a framed page may be refused gamepads, and that throws
  poll(dt, air) {
    const I = this.I, H = Object.values(this.held), has = (k) => H.includes(k), to = (a, b) => { const r = (b === 0 || b * a < 0 ? 18 : 11) * dt; return a + clamp(b - a, -r, r); };
    this.kx = to(this.kx, (has('down') ? 1 : 0) - (has('up') ? 1 : 0)); this.ky = to(this.ky, (has('on') ? 1 : 0) - (has('back') ? 1 : 0)); let x = this.kx, y = this.ky, jump = has('jump') || this.btn != null, grab = H.find((k) => typeof k === 'number') || 0;
    const s = this.stick; if (s) { const r = this.reach(), dx = (s.x - s.bx) / r, dy = (s.y - s.by) / r, d = hypot(dx, dy), k = d < 0.14 ? 0 : min(1, (d - 0.14) / 0.66) / d; x += dx * k; y -= dy * k; }
    const p = this.pad(); if (p) { const b = (i) => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4), ax = (p.axes[0] || 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), ay = -(p.axes[1] || 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0), d = hypot(ax, ay); if (d > 0.2) { this.use('pad'); const k = min(1, (d - 0.2) / 0.7) / d; x += ax * k; y += ay * k; }
      const bits = (b(0) ? 1 : 0) | (b(9) ? 2 : 0) | (b(1) ? 4 : 0) | (b(2) ? 8 : 0) | (b(3) ? 16 : 0), fresh = bits & ~this.padBits; this.padBits = bits; if (fresh) this.use('pad'); if (fresh & 1) { this.presses++; if (!this.live) this.tap('yes'); } if (fresh & 2) this.tap(this.live ? 'pause' : 'start'); if (fresh & 4 && !this.live) this.tap('back'); const way = this.live || abs(ax) < 0.5 ? 0 : sign(ax); if (way && way !== this.way) this.tap(way < 0 ? 'prev' : 'next'); this.way = way; if (bits & 1) jump = true; if (bits & 8) grab = 1; if (bits & 16) grab = 2; if (bits & 4) grab = 3; }
    const m = max(1, hypot(x, y)); I.x = x / m; I.y = y / m; if (abs(I.x) < 0.02) I.x = 0; if (abs(I.y) < 0.02) I.y = 0;
    // In the air the button is a grab, once it has been let go after the jump. Which grab depends on where the stick is.
    if (air && !this.was) this.airAt = this.presses; this.was = air; if (air) { if (!grab && jump && this.presses > this.airAt) grab = I.x < -0.35 ? 2 : I.y < -0.35 || I.x > 0.35 ? 3 : 1; jump = false; } I.jump = jump ? 1 : 0; I.grab = grab; return I;
  }
}
