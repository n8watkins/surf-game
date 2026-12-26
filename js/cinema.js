// Cameras for when nobody is steering: behind the menus and the results. One shot after another, each held for a while.
import { mix3 } from './math.js';
import { keepIn } from './rig.js';

const { sin, max, exp } = Math;
// Each gives a place, what it looks at and how wide, from where the surfer is.
const SHOTS = [
  { T: 11, f: (p, k, H, t) => [[p[0] - 6.5 + t * 0.12, 1.7 + H * 0.34, p[2] + 6.5], [p[0] + 5, 0.9 + p[1] * 0.45, p[2] + 1.2], 0.98] }, // behind, with the coast ahead
  { T: 9, f: (p, k, H, t) => [[p[0] + 9.5 - t * 0.35, 1.3 + H * 0.12, p[2] + 7.5], [p[0] - 1.4, p[1] * 0.7 + 0.9, p[2] - 0.4], 0.72] }, // from the channel, looking into the wave
  { T: 9, f: (p, k, H, t) => [[p[0] - 8 + t * 0.2, H + 4.2, p[2] + 13], [p[0] + 7, 0.3, p[2] + 1], 0.86] }, // from the air
  { T: 8, f: (p, k, H, t) => [[p[0] + 3.4 + t * 0.15, 0.95, p[2] + 5.6 + H * 0.5], [p[0] + 0.4, p[1] * 0.8 + 0.8, p[2] - 0.6], 0.80] }, // low on the water
];

export class Cinema {
  constructor() { this.i = 0; this.t = 0; this.cut = true; this.in = 0; }
  first() { this.i = 0; this.t = 0; this.cut = true; }
  update(dt, rig, ride, aspect) {
    this.t += dt; const S = SHOTS[this.i]; if (this.t > S.T) { this.i = (this.i + 1) % SHOTS.length; this.t = 0; this.cut = true; return this.update(0, rig, ride, aspect); } const w = ride.wave, R = ride.R, p = R.crash ? rig.lastAt || rig.pos : rig.pos, [pos, at, fov] = S.f(p, w.K, w.H, this.t), e = this.cut ? 1 : 1 - exp(-dt * 2.6), e2 = this.cut ? 1 : 1 - exp(-dt * 4.5); this.cut = false;
    const c = w.sec(pos[0]); pos[2] = max(pos[2], c.zc + (c.E > 3.4 ? c.Lz * 0.9 + 1.6 : 1.2)); // never under the lip
    this.p = e === 1 ? pos : mix3(this.p, pos, e); this.a = e2 === 1 ? at : mix3(this.a, at, e2); const b = [sin(ride.t * 0.9) * 0.05, sin(ride.t * 1.3) * 0.07, 0];
    const wide = fov * (aspect < 1 ? 1.28 : 1), from = this.p.map((v, i) => v + b[i]); return { pos: from, at: keepIn(from, this.a, [p[0], p[1] + 0.7, p[2]], wide, aspect, aspect < 1 ? 0.35 : 0.5, 0.4), fov: wide };
  }
}
