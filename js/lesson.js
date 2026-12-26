// The first wave: one move at a time. Time all but stops until the move is begun, runs on while it is done, and nobody falls.
import { BREAKS } from './breaks.js';
import { clamp } from './math.js';

const { exp, abs, max } = Math;
// Waikiki, with a barrel in it for when the time comes.
const W = BREAKS[0]; export const SCHOOL = { ...W, id: 'lesson', name: 'First wave', v: 6.7, wave: { ...W.wave, H: 3.1, L: 13, B: 3.17, ratio: 1.15, reach: 1.42, lip: 0.12, vary: 0.35 }, time: 600 };

const pull = (I, x, y) => { const d = Math.hypot(I.x, I.y); return d > 0.4 && (I.x * x + I.y * y) / (d * Math.hypot(x, y)) > 0.60; };
// say: what to do. dir: where to push, for the picture. go: whether it has been begun. done: whether it has been managed. well: what to say then.
const STEPS = [
  { say: 'Push left to climb the wave', dir: [-1, 0.15], keys: ['A'], done: (R, t) => t.top > 0.66, well: 'Up you go' },
  { say: 'Push right to drop. Down is where the speed is', dir: [1, 0.15], keys: ['D'], done: (R) => R.p < 0.36, well: 'Fast' },
  { say: 'Climb again, all the way, and hit the lip', dir: [-1, 0.15], keys: ['A'], done: (R, t) => t.ev.lip, well: "That's a snap" },
  { say: 'Pull back and right to turn around', dir: [0.75, -0.75], keys: ['S', 'D'], done: (R) => R.cut > 2.06, ready: (R) => R.lock <= 0 && R.snap <= 0 },
  { say: 'Let go, and the board comes back by itself', dir: null, keys: [], go: (I) => Math.hypot(I.x, I.y) < 0.25, done: (R) => !R.cut, well: "That's a cutback" },
  { say: 'The lip is throwing. Pull back to stall, and let it cover you', dir: [0, -1], keys: ['S'], begin: (r) => { r.open = 3.17; }, ready: (R, t, r) => r.wave.B > 2.7 && R.s < 7 * r.wave.K, done: (R) => R.tube > 0.9, well: "You're in the barrel" },
  { say: 'Let go to stay in it. Push up to race out', dir: [0, 1], keys: ['W'], begin: (r) => { r.R.spit.wait = 0; }, rest: 0.8, done: (R, t) => t.ev.out, well: 'Out in the light' },
  { say: 'Hold the button while you climb, and the lip launches you', dir: [-1, 0.15], keys: ['Space', 'A'], button: true, begin: (r) => { r.open = 0.95; }, ready: (R, t, r) => r.wave.B < 1.7 && R.s > 0, rest: 0.6, go: (I) => I.jump > 0 && I.x < -0.3, done: (R, t) => t.ev.launch, twice: true },
  { say: 'Push left or right to spin. Press again to grab the board', touch: 'Push left or right to spin. Grab takes hold of the board', dir: 'spin', keys: ['A', 'D', 'Space'], button: true, rest: 0, slow: 0.34, go: () => false, done: (R, t) => t.ev.land, well: 'Landed' },
];

export class Lesson {
  constructor(ride) { this.r = ride; ride.endless = ride.safe = true; ride.open = 0.95; this.i = -1; this.rate = 1; this.want = 1; this.wait = 1.2; this.ev = {}; this.good = ''; this.gt = 0; this.over = false; this.on = false; this.idle = 0; this.best = 0; }
  get step() { return STEPS[this.i]; }
  get total() { return STEPS.length; }
  hear(name) { this.ev[name] = true; if (name === 'launch' && this.i < 7) this.ev.launch = false; }
  next() { const s = this.step; if (s && s.well) { this.good = s.well; this.gt = 1.5; } this.i++; this.ev = {}; this.on = false; this.idle = 0; this.best = 0; if (this.i >= STEPS.length) { this.over = true; this.want = 1; return; } const n = this.step; n.begin?.(this.r); this.wait = n.rest ?? 1.0; if (n.rest === 0) this.show = true; }
  // A push that is nearly right counts as right.
  aim(I) { const s = this.step; if (this.show && s && s.dir && s.dir !== 'spin' && pull(I, s.dir[0], s.dir[1])) { const m = Math.hypot(I.x, I.y) / Math.hypot(...s.dir); I.x = s.dir[0] * m; I.y = s.dir[1] * m; } return I; }
  // dt is real time. Returns how fast the wave should run.
  update(dt, I) {
    const r = this.r, R = r.R, w = r.wave, s = this.step; this.gt = max(0, this.gt - dt); if (this.over) { this.rate += (1 - this.rate) * (1 - exp(-dt * 5)); return this.rate; }
    this.top = R.air ? 1 : max(R.p, 0) / w.top(w.sec(R.s, this.c || (this.c = {})));
    if (!s) { this.show = false; if ((this.wait -= dt) < 0) this.next(); return 1; }
    if (!this.show) { this.want = 1; this.wait -= dt; if (this.wait < 0 && (!s.ready || s.ready(R, this, r)) && (!R.air || s.dir === 'spin')) { this.show = true; this.ev = {}; } }
    else {
      const doing = s.go ? s.go(I) : pull(I, ...s.dir); if (doing) { this.on = true; this.idle = 0; } else this.idle += dt;
      this.want = s.slow ?? (doing || (this.on && this.idle < 0.35) ? 1 : 0.07); // it waits as long as it has to
      if (s.done(R, this, r)) { this.show = false; this.next(); }
    }
    this.rate += (this.want - this.rate) * (1 - exp(-dt * (this.want > this.rate ? 9 : 6))); return clamp(this.rate, 0.03, 1);
  }
}
