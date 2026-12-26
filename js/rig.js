// Puts the ride into the world: where the board lies and how it leans, what the body does about it, what the rail throws up,
// the foam it leaves, the leash behind it, and the camera that follows.
import { norm, add, sub, mul, mad, dot, cross, len, mix3, reject, clamp, lerp, smooth } from './math.js';
import { Pose } from './pose.js';
import { deckAt } from './board.js';
import { PUFF, MIST, DROPS, FAN, breakSpray } from './spray.js';

const { sin, cos, min, max, abs, exp, sqrt, PI, atan2, random } = Math, WUP = [0, 1, 0];
const r1 = (a = 1) => (random() - 0.5) * 2 * a;

export class Rig {
  constructor(ride) { this.pose = new Pose(); this.board = new Float32Array(16); this.body = new Float32Array(16); this.cord = []; this.ride = ride; this.reset(); }
  reset(ride = this.ride) { this.ride = ride; this.last = null; this.landed = 0; this.cheer = 0; this.sun = 1; this.fly = null; this.pose.snapTo('pop'); this.cord.length = 0; this.roll = 0; this.mark = null; this.N = [0, 1, 0]; this.F = [1, 0, 0]; }
  // Everything that hangs on the state of the ride, once a frame.
  update(dt, S) {
    const r = this.ride, R = r.R, w = r.wave, c = w.sec(R.s), k = w.K; let pos, N, U, f = R.f, T; const air = R.air;
    if (air) {
      const a = air, t = a.t / a.T, A = w.at(R.s, a.lip, c), B = w.at(R.s, a.land, c), h = 9.4 * a.T * a.T * 0.5 * t * (1 - t); pos = [R.s, lerp(A[1], B[1], t) + h, lerp(A[2], B[2], t) + 0.8 * sin(PI * t)];
      const tilt = lerp(lerp(a.lip, 0.25, smooth(0, 0.34, t)), a.land, smooth(0.60, 1, t)); T = [1, 0, 0]; U = [0, sin(tilt), -cos(tilt)]; N = [0, cos(tilt), sin(tilt)]; f = lerp(a.f0, -0.50, smooth(0, 1, t)) + a.spin;
    } else {
      pos = w.at(R.s, R.p, c); const e = 0.5, c1 = w.sec(R.s + e), y = pos[1], p1 = R.p < 0 ? [R.s + e, 0, c1.zc - R.p] : w.at(R.s + e, w.angleOf(c1, min(y, c1.H * 0.995)), c1), th = max(R.p, 0); T = norm([e, 0, clamp(p1[2] - pos[2], -0.6, 0.6) * 0.7]); U = norm([0, c.r * sin(th), -c.w * cos(th)]); N = norm(cross(T, U)); U = cross(N, T);
    }
    // The nose, and a deck that stands between square to the water and level with the world: that is what buries the inside rail.
    const F = norm(add(mul(T, cos(f)), mul(U, sin(f)))), side = norm(cross(F, N)); const steep = smooth(1.15, 1.9, R.p); let up = norm(reject(mix3(N, WUP, air ? 0.25 : 0.40 + 0.38 * steep), F)); const wob = R.wob * sin(r.t * 23) * 0.16 + (R.foam > 0 ? 0.10 * sin(r.t * 31) : 0), want = R.lean * 0.78 + wob + (air ? -clamp(air.w / 7, -1, 1) * -0.25 : 0); this.roll = lerp(this.roll, want, 1 - exp(-dt * 14)); const s0 = cross(F, up); up = norm(add(mul(up, cos(this.roll)), mul(s0, -sin(this.roll)))); if (!air && up[1] < 0.30) up = norm(reject(mix3(up, WUP, clamp((0.30 - up[1]) * 0.9, 0, 0.8)), F)); // never head down
    // Weight back lifts the nose, and so does the lip on the way out.
    const pitch = 0.045 + R.stall * 0.16 + (R.snap > 0 ? 0.10 : 0) + (air ? 0.10 * cos(air.t / air.T * PI) + (air.now ? 0.12 : 0) : 0), X = norm(add(mul(F, cos(pitch)), mul(up, sin(pitch)))), Y = norm(cross(cross(X, up), X)), Z = cross(X, Y);
    const dip = air ? 0 : 0.014 + 0.05 * abs(sin(this.roll)) - 0.03 * R.stall; pos = mad(pos, N, dip + (R.foam > 0 ? 0.06 + 0.05 * sin(r.t * 17) : 0)); const at = mad(pos, X, 0.18); // the surfer stands behind the middle: carry the board so that he is over the point the ride knows
    const m = this.board; let crash = R.crash; if (!crash) { m.set([...X, 0, ...Y, 0, ...Z, 0, ...at, 1]); this.fly = null; }
    this.N = N; this.F = X; this.Y = Y; this.Z = Z; this.pos = pos; this.U = U;
    // ---- stance ----
    const W = { trim: 1, fast: R.trim * 0.9 + clamp((R.v - r.b.v * 1.25) / 4, 0, 0.7), rise: clamp(R.w / 3.2, 0, 1.3) * 1.7 + (R.p < 0.45 && R.f > 0.2 ? 0.7 : 0), drop: clamp(-R.w / 3.2, 0, 1.3) * 1.5, snap: R.snap > 0 ? 3.4 : 0, tube: R.tube > 0 ? 3.2 : 0, stall: R.stall * (R.tube > 0 ? 0.9 : 2.2), deep: max(R.ch * 2.4, this.landed * 3.4), air: air ? 4.5 : 0, pop: R.since < 0.42 ? 5 * (1 - R.since / 0.42) : 0, tall: this.cheer > 0 ? min(1, this.cheer) * 3 : 0 }; this.landed = max(0, this.landed - dt * 2.6); this.cheer = max(0, this.cheer - dt);
    // The body balances between gravity, the slope and the pull of the turn.
    const pull = clamp((R.w * R.v) / 9.8 * 0.34, -1.25, 1.25), bw = norm(add(add(mul(WUP, 0.95 + 0.6 * steep), mul(N, 0.55)), mul(side, -pull * (1 - 0.45 * steep)))), inB = (v) => [dot(v, X), dot(v, Y), dot(v, Z)], ub = air ? [0.05, 1, 0] : inB(bw); const toB = (p) => inB(sub(p, at)); let touch = [null, null];
    if (air && air.now) touch = air.now === 1 ? [null, { p: [-0.18, 0.075, -0.235], n: [0, -0.4, 1], d: [0.2, -0.5, 0.4] }] : air.now === 2 ? [{ p: [0.02, 0.08, 0.235], n: [0, -0.4, -1], d: [0, -0.5, -0.4] }, null] : [null, { p: [-0.90, 0.085, -0.04], n: [1, -0.2, 0], d: [-0.4, -0.6, 0] }];
    else if (!air && !crash && R.p > 0) { // a hand on the wall: behind for the tube, in front for a hard turn off the bottom
      const reach = (ds, up1) => { const cc = w.sec(R.s + ds), th = w.angleOf(cc, min(pos[1], cc.H * 0.99)) + up1 / ((cc.r + cc.w) / 2), p = w.at(R.s + ds, th, cc), q = mix3(p, [p[0], cc.r, cc.zc], 0.02); return { p: toB(q), n: inB([0, -cos(th), -sin(th)]), d: inB([-0.8, 0, 0]) }; };
      if (R.tube > 0 || (R.stall > 0.35 && R.p > 0.5)) { const h = reach(-0.42, 0.98); if (len(sub(h.p, this.pose.P ? this.pose.P.armL : [0, 1, 0])) < 0.80) { touch[1] = h; this.drag = h.p; } } else if (R.w > 2 && this.roll > 0.45) { const h = reach(0.35, 0.80); if (len(sub(h.p, this.pose.P ? this.pose.P.armR : [0, 1, 0])) < 0.72) touch[0] = h; }
    }
    this.touching = !!touch[1] && !air;
    let bm = m, free = 0, speed = R.v; if (crash) { // thrown: board one way, surfer the other
      const t = crash.t; if (!this.fly) this.fly = { p: [...(this.lastAt || at)], v: [1.5, 2.6 + random() * 1.5, 2.2], b: [...(this.lastAt || at)], bv: [2.4, 3.6 + random() * 2, 3.4], a: 0, X: [...(this.lastX || X)], Y: [...(this.lastY || Y)] }; const q = this.fly, g = 9.4; for (const [p, v, dr] of [[q.p, q.v, 1.6], [q.b, q.bv, 1.0]]) { v[1] -= g * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt; const cc = w.sec(p[0]), floor = p[2] > cc.zc ? 0 : max(0, cc.r * (1 - sqrt(max(0, 1 - ((cc.zc - p[2]) / cc.w) ** 2)))); if (p[1] < floor - 0.1) { v[1] = max(v[1], 0) + (floor + (p === q.b ? 0.05 : -0.9 - t * 0.5) - p[1]) * 9 * dt; v[0] *= 1 - dr * dt * 2; v[2] *= 1 - dr * dt * 2; } }
      q.a += dt * (5.5 - t * 1.6); const spin = (A, B, a) => add(mul(A, cos(a)), mul(B, sin(a))), Q = cross(q.X, q.Y), x1 = norm(spin(q.X, Q, q.a * 0.8)), y1 = norm(reject(spin(q.Y, Q, q.a), x1)), z1 = cross(x1, y1); this.body.set([...x1, 0, ...y1, 0, ...z1, 0, ...mad(q.p, y1, -0.75), 1]); bm = this.body; free = 1; const x2 = norm(spin(q.X, q.Y, q.a * 1.3)), y2 = norm(reject(spin(q.Y, Q, q.a * 0.6), x2)), z2 = cross(x2, y2); m.set([...x2, 0, ...y2, 0, ...z2, 0, ...q.b, 1]); this.pos = q.p; this.hidden = t > 0.75 && q.p[1] < 0.3; }
    else { this.lastAt = at; this.lastX = X; this.lastY = Y; this.hidden = false; }
    this.bones = this.pose.update(dt, W, ub, bm, { touch, free, speed });
    // ---- light on the surfer ----
    const eye = mad(this.pos, WUP, 0.9), sun = w.sunAt(eye, S.light.S); this.sun = lerp(this.sun, sun, 1 - exp(-dt * 8)); const L = S.light, sea = r.b.sea, near = clamp(R.tube > 0 ? 0.62 : max(R.p, 0) * 0.22, 0, 0.62); this.fill = [0, 1, 2].map((i) => sea.glow[i] * (L.sun[i] * (0.10 + 0.16 * (1 - this.sun)) + L.up[i] * 0.55) + sea.deep[i] * L.up[i] * 1.5); this.fill.push(air ? near * 0.4 : near);
    this.leash(dt, m, R); return this;
  }
  leash(dt, m, R) {
    const n = 15, A = this.pose.ankleL, bm = R.crash ? this.body : m, wm = (M, p) => [0, 1, 2].map((i) => M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i]), a = wm(bm, [A[0], A[1] + 0.04, A[2] + 0.03]), b = wm(m, [-0.87, deckAt(-0.87) + 0.012, 0]), c = this.cord, seg = (R.crash ? 0.20 : 0.135); if (c.length !== n) { c.length = 0; for (let i = 0; i < n; i++) { const p = mix3(a, b, i / (n - 1)); p.o = [...p]; c.push(p); } }
    const h = min(dt, 1 / 30), dv = [-5 - this.F[0] * 5, -5, -this.F[2] * 5]; for (let i = 1; i < n - 1; i++) { const p = c[i], o = p.o; for (let j = 0; j < 3; j++) { const v = (p[j] - o[j]) * 0.96; o[j] = p[j]; p[j] += v + dv[j] * h * h * 6; } }
    for (let it = 0; it < 5; it++) { for (let j = 0; j < 3; j++) { c[0][j] = a[j]; c[n - 1][j] = b[j]; } for (let i = 0; i < n - 1; i++) { const p = c[i], q = c[i + 1], d = sub(q, p), l = len(d) || 1e-4, e = (l - seg) / l; if (l < seg) continue; const wa = i === 0 ? 0 : i === n - 2 ? 1 : 0.5, wb = i === n - 2 ? 0 : i === 0 ? 1 : 0.5; for (let j = 0; j < 3; j++) { p[j] += d[j] * e * wa; q[j] -= d[j] * e * wb; } } }
  }
  // Spray and foam: the wave's own, and the surfer's.
  splash(dt, sp, wake) {
    const r = this.ride, R = r.R, w = r.wave, k = w.K; sp.xb = w.xb; breakSpray(sp, w, dt, r.b.c, r.b.id === 'uluwatu' ? 1.3 : 1); const n = sp.rate, blow = r.blow(); let q = n * dt * 60;
    if (blow > 0.02) { const m = q * 8 * blow; for (let i = 0; i < m; i++) { const s = lerp(-w.L * 0.85, -0.4 * k, random()), c = w.sec(s), a = random() * 6.283, d = random() * 0.62; sp.add(random() < 0.8 ? MIST : DROPS, s, c.r * (1 + cos(a) * d), c.zc + c.w * sin(a) * d * 0.9, R.vb + 14 + random() * 12, r1(1.2), r1(1.6) + 0.6, (0.25 + random() * 0.55) * k, 0.6 + random() * 0.7, 0.20 + random() * 0.28, 1.5 * k, 0.5, 0.05); } }
    const c = w.sec(R.s), X = R.s + w.xb, f = w.run(c, R.p) - r.run;
    if (R.crash) { const t = R.crash.t, p = this.pos; if (!this.burst) { this.burst = true; for (let i = 0; i < 95 * n; i++) { const a = random() * 6.283, v = 1 + random() * 5, u = random(), k = u < 0.42 ? DROPS : u < 0.70 ? MIST : u < 0.88 ? PUFF : FAN; sp.add(k, p[0] + r1(1.0), max(0.15, p[1] - 0.3) + r1(0.25), p[2] + r1(0.7), cos(a) * v + 2, 1.0 + random() * random() * 8, sin(a) * v + 1.5, 0.12 + random() * 0.30, 0.5 + random() * 0.8, k === DROPS ? 0.85 : 0.40, k === MIST ? 1.5 : 0.9, 0.8, k === MIST ? 0.4 : 1); } } if (t < 1.2 && random() < q * 0.7) sp.add(PUFF, p[0] + r1(0.7), max(0.1, p[1]), p[2] + r1(0.7), r1(1), 1 + random() * 2, r1(1), 0.25 + random() * 0.3, 0.8, 0.7, 0.7, 0.8, 0.7); wake.mark(p[0] + w.xb, f + r1(0.8), 0.8, 0.8, random() * 3, 0.25, 0, 0.3); this.mark = null; return; } this.burst = false;
    if (R.air) { const a = R.air; if (a.t < 0.32) for (let i = 0; i < 3 * q; i++) { const p = mad(this.pos, this.F, -0.75); sp.add(DROPS, p[0] + r1(0.15), p[1], p[2] + r1(0.15), R.vb * 0.35 + r1(1), 0.5 + random(), r1(1), 0.12 + random() * 0.16, 0.45, 0.8, 0.3, 0.5, 1); } this.mark = null; return; }
    // Foam behind the board, laid down in pieces from where it was to where it is.
    if (R.p < w.top(c)) { const l = this.mark; if (l) { const dx = X - l[0], df = f - l[1], d = Math.hypot(dx, df); if (d < 3 && d > 0.02) wake.mark((X + l[0]) / 2, (f + l[1]) / 2, d / 2 + 0.16, 0.15 + abs(R.lean) * 0.22 + (R.foam > 0 ? 0.2 : 0), atan2(df, dx), clamp(0.40 + abs(R.lean) * 0.75, 0, 1) * 0.72, 0.30 + abs(R.lean) * 0.35, 0.5); } if (!l || Math.hypot(X - l[0], f - l[1]) > 0.02) this.mark = [X, f]; }
    // The rail throws water to the outside of the turn, as a sheet that breaks up into drops.
    const load = abs(R.w) * R.v, out = R.w > 0 ? 1 : -1, sun = this.sun; if (load > 11 && R.p > -8) { const g = clamp((load - 11) / 34, 0, 1), m = q * (1.4 + 7 * g); for (let i = 0; i < m; i++) { const u = random(), e = mad(mad(this.pos, this.F, -0.15 - u * 0.75), this.Z, out * 0.16), v = 2.0 + 7.5 * g * random(), y = 1.2 + 5.2 * g * random(); const vx = this.F[0] * R.v * 0.38 + this.Z[0] * out * v + r1(0.5), vy = this.F[1] * R.v * 0.3 + this.Z[1] * out * v + this.N[1] * y + 0.6, vz = this.F[2] * R.v * 0.38 + this.Z[2] * out * v + this.N[2] * y * 0.6 + r1(0.5), t = random(); if (t < 0.20) sp.add(FAN, e[0], e[1] + 0.05, e[2], vx, vy, vz, 0.18 + 0.40 * g, 0.30 + random() * 0.3, 0.30 + 0.22 * g, 1.4 + g, 1.0, 1); else if (t < 0.27) sp.add(PUFF, e[0], e[1] + 0.05, e[2], vx * 0.9, vy * 0.9, vz * 0.9, 0.10 + 0.16 * g, 0.35 + random() * 0.35, 0.38, 0.9 + g, 1.0, 1); else if (t < 0.74) sp.add(DROPS, e[0], e[1] + 0.05, e[2], vx * 1.15, vy * 1.2, vz * 1.15, 0.13 + random() * 0.24, 0.45 + random() * 0.5, 0.9, 0.45, 0.45, 1); else sp.add(MIST, e[0], e[1], e[2], vx * 0.8, vy * 0.7, vz * 0.8, 0.22 + random() * 0.35, 0.5 + random() * 0.6, 0.22 + 0.2 * g, 1.1, 1.4, 0.35); } }
    // A little water always runs off the tail and the rail that is in the wave.
    if (random() < q * 0.9) { const e = mad(this.pos, this.F, -0.72); sp.add(DROPS, e[0], e[1] + 0.03, e[2], this.F[0] * 2 + r1(0.5), 0.8 + random() * 1.4, this.F[2] * 2 + r1(0.6), 0.09 + random() * 0.13, 0.30 + random() * 0.25, 0.75, 0.25, 0.6, 1); }
    if (this.touching && random() < q * 1.6) { const P = this.pose.hB, M = this.board; if (P) { const h = [0, 1, 2].map((i) => M[i] * P[0] + M[4 + i] * P[1] + M[8 + i] * P[2] + M[12 + i]); sp.add(DROPS, h[0] - 0.12, h[1], h[2] + 0.04, R.vb * 0.4 + r1(0.6), r1(0.7) + 0.4, 0.8 + random(), 0.07 + random() * 0.12, 0.3 + random() * 0.25, 0.8, 0.3, 0.6, 0.9); const cc = w.sec(h[0]), th = w.angleOf(cc, clamp(h[1], 0, cc.H * 0.99)), g = th > 0 ? w.run(cc, h[2] > cc.zc ? PI - th : th) - r.run : f; wake.mark(h[0] + w.xb, g, 0.22, 0.07, 0, 0.35, 0.3, 0.2); } }
  }
  // Water thrown when something hits something. where: along the wave, up, out; n pieces, how hard
  throwUp(sp, n, hard, wake) { const p = this.pos || [0, 1, 0], N = this.N; for (let i = 0; i < n * sp.rate; i++) { const t = random(), v = hard * (0.4 + random()); const k = t < 0.16 ? FAN : t < 0.62 ? DROPS : t < 0.88 ? MIST : PUFF; sp.add(k, p[0] + r1(0.6), p[1] + 0.05, p[2] + r1(0.3), r1(3) + 2, N[1] * v + 1 + random() * 2, N[2] * v + r1(2), 0.14 + random() * 0.28, 0.4 + random() * 0.6, k === MIST ? 0.34 : k === DROPS ? 0.85 : 0.42, k === MIST ? 1.5 : 0.9, k === MIST ? 1.2 : 0.7, k === MIST ? 0.4 : 1); } }
}

// Turns a camera just far enough to keep p in the picture: mx, my are how far from the middle it may be, 1 being the edge.
export function keepIn(pos, at, p, fov, asp, mx, my) {
  const T = Math.tan(fov / 2); for (let i = 0; i < 3; i++) { const d = sub(at, pos), l = len(d) || 1, f = mul(d, 1 / l), r = norm(cross(f, WUP)), u = cross(r, f), v = sub(p, pos), z = dot(v, f); if (z < 0.3) { at = add(pos, mix3(f, norm(v), 0.6)); continue; } const x = dot(v, r) / (z * T * asp), y = dot(v, u) / (z * T), ex = x - clamp(x, -mx, mx), ey = y - clamp(y, -my, my); if (!ex && !ey) break; at = add(at, add(mul(r, ex * T * asp * l), mul(u, ey * T * l))); }
  return at;
}

// Follows from behind and outside, and in the tube from inside it, looking out.
export class Chase {
  constructor() { this.p = [-6, 3, 9]; this.a = [4, 1, 0]; this.f = 1.05; this.in = 0; this.shake = 0; this.t = 0; }
  cut() { this.fresh = true; }
  update(dt, rig, ride, aspect) {
    const R = ride.R, w = ride.wave, k = w.K, tall = aspect < 1, pos = rig.pos, sm = smooth; this.t += dt; const inside = (R.tube > 0 || (w.B > 2.6 && R.s < 0.5 * k)) && !R.crash ? sm(1.2 * k, -2.2 * k, R.s) : 0; this.in = lerp(this.in, inside, 1 - exp(-dt * 3.2)); const q = this.in;
    const behind = tall ? 5.6 : 4.5, cs = lerp(max(R.s - behind, 0.5 * k), R.s - (tall ? 3.9 : 3.3), q), c = w.sec(cs); let want = [cs, max(1.25, pos[1] * 0.55 + 1.25 + w.H * 0.10), pos[2] + (tall ? 4.6 : 3.3) + w.H * 0.30]; if (q > 0) want = mix3(want, [cs, c.r * 0.92, c.zc + 0.16 * c.w], q); if (R.air) want[1] += 0.7;
    const ahead = tall ? 1.7 : 4.6, at = [pos[0] + lerp(ahead, 4.5, q), lerp(pos[1] * 0.70 + 0.95, pos[1] * 0.80 + 0.62, q), lerp(pos[2] * 0.92 + (tall ? 0.2 : 0.9), pos[2] * 0.62 + c.zc * 0.38, q)];
    const e1 = this.fresh ? 1 : 1 - exp(-dt * 3.8), e2 = this.fresh ? 1 : 1 - exp(-dt * 6.5); this.fresh = false; this.p = mix3(this.p, want, e1); this.a = mix3(this.a, at, e2); this.f = lerp(this.f, (tall ? 1.18 : 0.98) + 0.34 * q + clamp((R.v - ride.b.v * 1.1) / 9, 0, 1) * 0.12, e1);
    const cc = w.sec(this.p[0]); if (cc.E > 3.4) { // stay clear of the roof and the lip
      const dz = (this.p[2] - cc.zc) / cc.w, dy = (this.p[1] - cc.r) / cc.r, d = Math.hypot(dz, dy); if (d < 1.0 && d > 0.74) { this.p[2] = cc.zc + (dz / d) * 0.74 * cc.w; this.p[1] = cc.r + (dy / d) * 0.74 * cc.r; } } if (this.p[1] < 0.55) this.p[1] = 0.55;
    this.shake = max(0, this.shake - dt * 1.8); const s = this.shake * this.shake, j = (a, b) => (sin(this.t * a) * 0.6 + sin(this.t * b) * 0.4), hand = 0.018 + 0.03 * q; const p = [this.p[0] + j(1.3, 2.9) * hand + j(47, 61) * s * 0.10, this.p[1] + j(1.7, 3.7) * hand + j(53, 71) * s * 0.12, this.p[2] + j(1.1, 3.1) * hand]; return { pos: p, at: keepIn(p, this.a, mad(pos, WUP, 0.7), this.f, aspect, tall ? 0.42 : 0.62, 0.55), fov: this.f, up: norm([0, 1, clamp(R.lean, -1, 1) * -0.05 * (1 - q)]) };
  }
}
