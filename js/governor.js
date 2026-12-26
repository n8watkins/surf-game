// Keeps the frame rate up by trading away resolution, and guesses how much a device can take. From Coldsmoke, with less in it.
import { gl, caps } from './gl.js';

export const TIERS = { high: 3.1e6, medium: 1.7e6, low: 0.8e6 }; // most pixels the scene is drawn with

// A first guess from what the browser tells us. The frame rate has the last word.
export function guessTier() {
  const phone = matchMedia('(hover: none) and (pointer: coarse)').matches, r = caps.renderer;
  if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return 'low';
  if (phone) return /apple gpu/i.test(r) || /adreno.*(7[3-9]\d|8\d\d)/i.test(r) || /immortalis|mali-g7[1-9]\d/i.test(r) ? 'medium' : 'low';
  if (/apple gpu/i.test(r) && !gl.getExtension('WEBGL_compressed_texture_etc')) return 'medium'; // an older Mac: only Apple's own chips can read this texture format
  if (/nvidia|geforce|rtx|gtx|radeon (rx|pro)|apple (m\d|gpu)|arc\W*(tm\W*)?(pro\W*)?[ab]\d(?!.*or similar)/i.test(r)) return 'high';
  return 'medium';
}

// Works from the graphics card's own timer where there is one, otherwise from how often frames arrive.
export class Governor {
  constructor(floor = 0.5) { Object.assign(this, { timed: !!caps.timer, floor, scale: 1, top: 1, ms: 12, hold: 1.5, stuck: 0, vain: 0, tried: null, calm: 0, q: [], free: [], quiet: 0 }); }
  begin() { if (!this.timed || this.open || this.q.length > 3) return; const q = this.free.pop() || gl.createQuery(); gl.beginQuery(caps.timer.TIME_ELAPSED_EXT, q); this.open = q; }
  end() { if (this.open) { gl.endQuery(caps.timer.TIME_ELAPSED_EXT); this.q.push(this.open); this.open = null; } }
  read() { if (!this.q.length || !gl.getQueryParameter(this.q[0], gl.QUERY_RESULT_AVAILABLE)) return 0; const q = this.q.shift(), ok = !gl.getParameter(caps.timer.GPU_DISJOINT_EXT); this.free.push(q); return ok ? gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 : 0; }
  // Seconds between frames in. True when the scene should be drawn at another size.
  update(dt) {
    if (this.timed) { const g = this.read(); if (g > 0) { this.ms += (Math.min(g, this.ms * 2.5, 200) - this.ms) * 0.08; this.quiet = 0; } else if ((this.quiet += Math.min(dt, 0.2)) > 4) this.timed = false; } // a timer that never answers is no timer
    else { const d = Math.min(dt * 860, (this.last || dt) * 1290, this.ms * 2.5); this.last = dt; this.ms += (d - this.ms) * 0.05; this.calm = this.ms < 14.9 ? this.calm + Math.min(dt, 0.2) : 0; } // a steady 60 Hz reads as 14.3 ms; one long frame is a hiccup
    this.stuck = this.scale <= this.floor * 1.02 && this.ms > (this.timed ? 16.5 : 20) ? this.stuck + Math.min(dt, 0.2) : 0; this.hold -= dt; if (this.hold > 0) return false; const was = this.scale;
    // A display held at 30 Hz, on a phone that saves power, looks just like a slow card. The difference: fewer pixels do not help.
    if (this.tried) { this.vain = this.ms > this.tried * 0.93 ? this.vain + 1 : 0; this.tried = null; if (this.vain >= 2) { this.vain = 0; this.rest = this.ms; this.scale = this.top = 1; this.hold = 2.5; return true; } }
    if (this.rest && this.ms < this.rest * 1.2) { this.stuck = 0; if (this.ms < this.rest * 0.8) { this.rest = 0; this.hold = 1.5; } return false; } this.rest = 0;
    if (this.ms > 15.2) this.scale = Math.max(this.floor, was * Math.min(0.95, Math.max(0.72, Math.sqrt(13 / this.ms)))); else if (this.ms < (this.timed ? 10.5 : 13.2) && was < this.top) this.scale = Math.min(this.top, was * 1.08); else if (!this.timed && this.calm > 12 && was < 1) { this.scale = this.top = Math.min(1, was * 1.1); this.calm = 0; }
    if (Math.abs(this.scale - was) < 0.012) { this.scale = was; return false; } this.hold = this.scale < was ? 0.9 : 2.5; if (!this.timed && this.scale < was) { if (this.scale < was * 0.9) { this.tried = this.ms; this.hold = 1.6; } this.top = Math.max(this.scale, was * 0.97); } return true;
  }
}
