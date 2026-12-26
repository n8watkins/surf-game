// How the surfer moves. Nothing is keyframed: the ride picks a blend of stances, springs give it weight, the feet stay on the deck,
// and arms, legs and back are solved in between.
//
// Working space is the board's: x to the nose, y out of the deck, z to the right. The surfer faces the wave, which is -z: right foot forward.
import { norm, add, sub, mul, mad, dot, cross, len, dist, reject, mix3, clamp, lerp, Spring, qbasis, qslerp, qrot, qmul, qconj, qaxis } from './math.js';
import { J, LEN, FRAME as F, BONES, B } from './body.js';
import { deckAt } from './board.js';

const { sin, cos, abs, min, max, sqrt, PI } = Math, D = PI / 180, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
export const FEET = { front: 0.15, back: -0.57 };

// ---- stances --------------------------------------------------------------------------------------------------
// h: hips above the deck. x: hips towards the nose from the middle of the feet. z: hips behind the heels. hy, cy: how far hips and chest open
// towards the nose, degrees from facing the wave. pitch: back bent forward. side: bent towards the nose. lx, ly: where the eyes go, turned and raised.
// f, b: front and back hand from the middle of the chest [nose, up, right]. kf, kb: which way the knees point. heel: back heel off the deck.
const S = {
  trim: { h: 0.70, x: -0.03, z: 0.11, hy: 34, cy: 50, pitch: 30, side: 2, lx: 78, ly: -4, f: [0.46, -0.13, -0.20], b: [-0.38, -0.10, -0.24], kf: 48, kb: 26, heel: 0.1 },
  fast: { h: 0.60, x: 0.04, z: 0.13, hy: 40, cy: 58, pitch: 42, side: 6, lx: 82, ly: -4, f: [0.50, -0.16, -0.16], b: [-0.42, 0.02, -0.18], kf: 52, kb: 34, heel: 0.35 },
  rise: { h: 0.55, x: -0.02, z: 0.09, hy: 42, cy: 40, pitch: 44, side: -6, lx: 48, ly: 26, f: [0.34, 0.12, -0.44], b: [-0.30, -0.30, -0.36], kf: 44, kb: 40, heel: 0.5 },   // turning up the face: low, over the toes, looking at the lip
  drop: { h: 0.63, x: -0.07, z: 0.16, hy: 48, cy: 96, pitch: 24, side: 4, lx: 118, ly: -20, f: [0.30, -0.02, 0.36], b: [-0.18, 0.24, -0.34], kf: 60, kb: 40, heel: 0.2 },   // turning down it: on the heels, chest thrown round
  snap: { h: 0.66, x: -0.14, z: 0.13, hy: 52, cy: 112, pitch: 34, side: -8, lx: 134, ly: -28, f: [0.12, -0.10, 0.44], b: [-0.02, 0.34, -0.30], kf: 62, kb: 48, heel: 0.1 },
  tube: { h: 0.44, x: -0.02, z: 0.10, hy: 46, cy: 58, pitch: 52, side: 4, lx: 86, ly: 2, f: [0.50, 0.02, -0.12], b: [-0.12, 0.00, -0.50], kf: 56, kb: 52, heel: 0.75 },
  stall: { h: 0.60, x: -0.21, z: 0.07, hy: 36, cy: 42, pitch: 26, side: -10, lx: 76, ly: 0, f: [0.40, 0.10, -0.10], b: [-0.22, -0.18, -0.46], kf: 46, kb: 30, heel: 0 },
  deep: { h: 0.42, x: -0.02, z: 0.12, hy: 40, cy: 52, pitch: 50, side: 2, lx: 80, ly: 2, f: [0.42, -0.12, -0.26], b: [-0.40, -0.02, -0.18], kf: 52, kb: 40, heel: 0.6 },  // loaded, or taking up a landing
  air: { h: 0.45, x: -0.04, z: 0.08, hy: 36, cy: 48, pitch: 36, side: 0, lx: 84, ly: -22, f: [0.44, 0.10, -0.16], b: [-0.42, 0.16, -0.12], kf: 52, kb: 34, heel: 0.2 },
  tall: { h: 0.80, x: -0.03, z: 0.05, hy: 40, cy: 58, pitch: 12, side: 0, lx: 70, ly: 6, f: [0.30, 0.46, -0.10], b: [-0.28, 0.50, -0.06], kf: 40, kb: 20, heel: 0 },
  pop: { h: 0.34, x: 0.02, z: 0.10, hy: 60, cy: 72, pitch: 74, side: 0, lx: 84, ly: 16, f: [0.18, -0.42, 0.10], b: [-0.02, -0.42, -0.24], kf: 62, kb: 58, heel: 0.9 },
};
const FIELDS = ['h', 'x', 'z', 'hy', 'cy', 'pitch', 'side', 'lx', 'ly', 'f0', 'f1', 'f2', 'b0', 'b1', 'b2', 'kf', 'kb', 'heel'];
const flat = (s) => { const o = {}; for (const k of FIELDS) o[k] = k[0] === 'f' && k.length === 2 ? s.f[+k[1]] : k[0] === 'b' && k.length === 2 ? s.b[+k[1]] : s[k]; return o; };
const SH = Object.fromEntries(Object.entries(S).map(([k, s]) => [k, flat(s)]));
// Heavy parts answer slowly, hands and eyes quickly.
const FREQ = { h: 2.6, x: 2.4, z: 2.4, hy: 2.7, cy: 3.0, pitch: 2.6, side: 2.4, lx: 4.2, ly: 4.2, f0: 2.6, f1: 2.5, f2: 2.6, b0: 2.4, b1: 2.3, b2: 2.4, kf: 2.8, kb: 2.8, heel: 3 };

// Rotations that take the modelled body to where it should be, as three axes.
const fromAxes = (x, y, z) => qbasis(x, y, z), BT = qconj(fromAxes(X, F.UP, F.FR)), BH = qconj(fromAxes(X, F.HUP, F.HFR));
const frameQ = (t, f) => { const n = norm(reject(f, t)); return qbasis(t, n, cross(t, n)); };
const mir = (v) => [-v[0], v[1], v[2]];
const LIMB = [1, -1].map((s) => { const m = s > 0 ? (v) => v : mir, q = (A) => qconj(frameQ(m(A.t), m(A.f))); return { s, hip: m(J.hip), knee: m(J.knee), ankle: m(J.ankle), toe: m(J.toe), clav: m(J.clav), shoulder: m(J.shoulder), elbow: m(J.elbow), wrist: m(J.wrist), th: q(F.TH), sh: q(F.SH), hinge: m(F.hinge), ua: null, fa: null, ha: q(F.HA), foot: qconj(frameQ(m(F.foot.t), Y)), n: s > 0 ? 'L' : 'R' }; });
for (const l of LIMB) { const h = l.s > 0 ? F.hinge : mul(mir(F.hinge), -1), a = l.s > 0 ? F.UA.t : mir(F.UA.t), f = l.s > 0 ? F.FA.t : mir(F.FA.t); l.hinge = h; l.ua = qconj(frameQ(a, cross(h, a))); l.fa = qconj(frameQ(f, cross(h, f))); }

export class Pose {
  constructor() { this.s = {}; for (const k of FIELDS) this.s[k] = new Spring(SH.trim[k], FREQ[k], 0.78); this.out = new Float32Array(BONES.length * 12); this.t = 0; this.hands = [null, null]; this.up = [0, 1, 0]; this.free = 0; this.reach = [0, 0]; this.jolt = new Spring(0, 5, 0.5); this.ankleL = [0, 0, 0]; }
  snapTo(name) { for (const k of FIELDS) this.s[k].set(SH[name][k]); }
  kick(v) { this.jolt.v += v; }
  // w: how much of each stance. up: which way the body balances, seen from the board. touch: [front, back] hands that hold something: { p, k } in board space.
  // m: the board's place in the world, column major. free: 0 riding, 1 thrown clear and tumbling.
  update(dt, w, up, m, { touch = [null, null], free = 0, speed = 9, tumble = 0 } = {}) {
    this.t += dt; const g = {}; let sum = 0; for (const k in w) sum += max(0, w[k]); for (const f of FIELDS) { let v = 0; for (const k in w) if (w[k] > 0) v += (SH[k][f] * w[k]) / sum; g[f] = v; }
    const t = this.t, n = (a, b) => sin(t * a + b) * 0.6 + sin(t * a * 1.7 + b * 2.3) * 0.4; // never quite still
    g.f1 += 0.030 * n(2.3, 0) + 0.010 * n(9, 1); g.b1 += 0.034 * n(2.0, 2) + 0.010 * n(8, 3); g.f0 += 0.02 * n(1.7, 4); g.b0 += 0.02 * n(1.9, 5); g.cy += 2.5 * n(1.3, 6); g.h += 0.008 * n(6.1, 1) * min(1.3, speed / 9);
    if (free) { g.f0 += 0.35 * sin(t * 9) * free; g.f1 += 0.4 * sin(t * 7 + 1) * free; g.b1 += 0.4 * sin(t * 8 + 2) * free; g.b2 += 0.3 * sin(t * 6) * free; g.cy += 50 * sin(t * 5) * free; g.pitch += 30 * sin(t * 4) * free; }
    const v = {}; for (const f of FIELDS) v[f] = this.s[f].step(g[f], min(dt, 0.05)); this.v = v; const jolt = this.jolt.step(0, min(dt, 0.05));
    const k = 1 - Math.exp(-dt * 9); this.up = norm(mix3(this.up, up, k)); this.free = lerp(this.free, free, 1 - Math.exp(-dt * 12)); let u = this.up; const tilt = Math.acos(clamp(u[1], -1, 1)), lim = 44 * D; if (tilt > lim) { const s = norm([u[0], 0, u[2]]); u = [s[0] * sin(lim), cos(lim), s[2] * sin(lim)]; }
    const y0 = deckAt(-0.2), mid = [(FEET.front + FEET.back) / 2, y0, 0], ax = (deg) => [sin(deg * D), 0, -cos(deg * D)]; // facing the wave, opened towards the nose
    // Hips hang between the feet along the balance line, a little behind it when the back bends forward.
    const hy = v.hy, hf = norm(reject(ax(hy), u)), h = clamp(v.h - jolt * 0.05, 0.30, 0.86); let pel = add(add(mid, mul(u, h)), [v.x, 0, v.z * 1]);
    const lying = v.pitch * D, pt = lying * 0.62, sideAx = norm(cross(u, hf)); // the axis across the hips, to their left
    const bend = (a, side, yawDeg) => { const f0 = norm(reject(ax(yawDeg), u)), l0 = norm(cross(u, f0)); let U = norm(add(mul(u, cos(a)), mul(f0, sin(a)))), f1 = norm(add(mul(f0, cos(a)), mul(u, -sin(a)))); const s = side * D, r = l0; U = norm(add(mul(U, cos(s)), mul(r, -sin(s)))); const L = norm(cross(U, f1)); return qmul(fromAxes(L, U, norm(cross(L, U))), BT); }; // left, up, front
    const Rp = bend(pt, v.side * 0.4, hy), Rc = bend(lying, v.side, v.cy), Rb = qslerp(Rp, Rc, 0.5); const R = {}, P = {};
    P.pelvis = pel; R.pelvis = Rp; P.belly = add(pel, qrot(Rp, sub(J.belly, J.pelvis))); R.belly = Rb; P.chest = add(P.belly, qrot(Rb, sub(J.chest, J.belly))); R.chest = Rc; P.neck = add(P.chest, qrot(Rc, sub(J.neck, J.chest)));
    // The head turns to look, as far as a neck allows.
    const la = v.lx * D, lp = v.ly * D, look = norm([sin(la) * cos(lp), sin(lp), -cos(la) * cos(lp)]), cf = qrot(Rc, F.FR), cu = qrot(Rc, F.UP); let hd = norm(add(mul(look, 1), mul(cf, 0.35))); const a0 = Math.acos(clamp(dot(hd, cf), -1, 1)), mx = 78 * D; if (a0 > mx) hd = norm(add(mul(cf, cos(mx)), mul(norm(reject(hd, cf)), sin(mx)))); const hu = norm(reject(add(mul(u, 1), mul(cu, 0.45)), hd)); const Rh = qmul(fromAxes(norm(cross(hu, hd)), hu, hd), BH); const Rn = qslerp(Rc, Rh, 0.45);
    R.neck = Rn; P.head = add(P.neck, qrot(Rn, sub(J.head, J.neck))); R.head = Rh;
    // Legs. The left one is behind.
    for (const l of LIMB) {
      const back = l.s > 0, q = 'foot' + l.n, hip = add(pel, qrot(Rp, sub(l.hip, J.pelvis))); const fx = back ? FEET.back : FEET.front, turn = back ? 8 : 40, lift = back ? v.heel * 0.055 : 0; let sole = [fx, deckAt(fx) + 0.002, back ? 0.012 : 0.0], toes = [sin(turn * D), 0, -cos(turn * D)], fu = [0, 1, 0];
      if (lift) { const a = lift * 6; fu = norm(add(mul(fu, cos(a)), mul(toes, sin(a)))); toes = norm(add(mul(toes, cos(a)), [0, -sin(a), 0])); sole = add(sole, mul(Y, lift * 0.55)); }
      let ankle = add(sole, add(mul(fu, J.ankle[1]), mul(toes, -0.045)));
      if (this.free > 0.01) { const a = this.t * 5 + (back ? 2 : 0), loose = add(pel, add(mul(u, -0.52 - 0.14 * sin(a)), add([(back ? -0.30 : 0.30) + 0.12 * sin(a * 0.7), 0, 0], mul(hf, 0.16 * cos(a))))); ankle = mix3(ankle, loose, this.free); }
      const dvec = sub(ankle, hip), L = len(dvec), mxl = LEN.thigh + LEN.shin - 0.008; if (L > mxl) { if (this.free < 0.5) { pel = add(pel, mul(dvec, (L - mxl) / L * 0.5)); } ankle = add(hip, mul(dvec, mxl / L)); }
      const kd = back ? v.kb : v.kf, pole = norm(add([sin(kd * D), 0.10, -cos(kd * D)], mul(u, 0.05))); const kn = knee(hip, ankle, LEN.thigh, LEN.shin, pole), t1 = norm(sub(kn, hip)), t2 = norm(sub(ankle, kn)); const Rt = qmul(frameQ(t1, pole), l.th), Rs = qmul(frameQ(t2, pole), l.sh);
      P['thigh' + l.n] = P['glut' + l.n] = hip; R['thigh' + l.n] = Rt; R['glut' + l.n] = qslerp(Rp, Rt, 0.5); P['shin' + l.n] = kn; R['shin' + l.n] = Rs; const Rf = qmul(frameQ(toes, fu), l.foot); P[q] = ankle; R[q] = this.free > 0.5 ? qslerp(Rf, Rs, 0.8) : Rf; const tp = add(ankle, qrot(R[q], sub(l.toe, l.ankle))); P['toes' + l.n] = tp; R['toes' + l.n] = lift ? qslerp(Rf, qmul(frameQ([sin(turn * D), 0, -cos(turn * D)], Y), l.foot), 0.85) : R[q]; if (back) this.ankleL = ankle;
    }
    // Arms. The right one is in front.
    for (const l of LIMB) {
      const back = l.s > 0, i = back ? 1 : 0, aim = add(P.chest, back ? [v.b0, v.b1, v.b2] : [v.f0, v.f1, v.f2]); const c0 = add(P.chest, qrot(Rc, sub(l.clav, J.chest))); let sh = add(c0, qrot(Rc, sub(l.shoulder, l.clav))); let hand = aim; const tc = touch[i]; this.reach[i] = lerp(this.reach[i], tc ? tc.k ?? 1 : 0, 1 - Math.exp(-dt * 11)); if (tc) this.hands[i] = this.hands[i] && this.reach[i] > 0.05 ? mix3(this.hands[i], tc.p, 1 - Math.exp(-dt * 22)) : tc.p; if (this.hands[i] && this.reach[i] > 0.01) hand = mix3(aim, this.hands[i], this.reach[i]);
      // The shoulder follows the hand a little way.
      const pull = sub(hand, sh), pl = len(pull); const Rk = qmul(qbetween(qrot(Rc, norm(sub(l.shoulder, l.clav))), norm(add(qrot(Rc, norm(sub(l.shoulder, l.clav))), mul(pull, clamp((pl - 0.25) * 0.9, 0, 0.42) / pl)))), Rc); sh = add(c0, qrot(Rk, sub(l.shoulder, l.clav))); P['clav' + l.n] = c0; R['clav' + l.n] = Rk;
      const dv = sub(hand, sh), Lh = len(dv), mx2 = LEN.arm + LEN.fore - 0.012, wr = Lh > mx2 ? mad(sh, dv, mx2 / Lh) : hand; // elbows hang down, and away from the body
      const out = qrot(Rc, [l.s, 0, 0]), pole = norm(add(add(mul(u, -0.75), mul(out, 0.55)), mul(cf, -0.35))), el = knee(sh, wr, LEN.arm, LEN.fore, pole), t1 = norm(sub(el, sh)), t2 = norm(sub(wr, el)); let hg = cross(t1, t2); hg = len(hg) < 0.03 ? norm(cross(pole, t1)) : norm(hg); if (dot(hg, cross(pole, t1)) > 0) hg = mul(hg, 1); const Ra = qmul(frameQ(t1, cross(hg, t1)), l.ua), Rf = qmul(frameQ(t2, cross(hg, t2)), l.fa);
      P['arm' + l.n] = P['delt' + l.n] = sh; R['arm' + l.n] = Ra; R['delt' + l.n] = qslerp(Rk, Ra, 0.5); P['fore' + l.n] = el; R['fore' + l.n] = Rf; // palms towards the water, fingers on along the arm
      const rk = this.reach[i], palm = tc && tc.n ? norm(mix3(mul(u, -1), tc.n, rk)) : norm(add(mul(u, -1), mul(out, -0.25))), fd = norm(add(t2, mul(tc && tc.d ? tc.d : [0, 0.10, 0], rk > 0.3 ? 1.2 * rk : 0.6))); const Rw = qmul(frameQ(fd, norm(reject(palm, fd))), l.ha), Rt = qslerp(Rf, Rw, 0.55); P['twist' + l.n] = el; R['twist' + l.n] = Rt; P['hand' + l.n] = wr; R['hand' + l.n] = Rw; const Hb = add(l.wrist, mul(l.s > 0 ? F.HA.t : mir(F.HA.t), 0.095)); P['fingers' + l.n] = add(wr, qrot(Rw, sub(Hb, l.wrist))); R['fingers' + l.n] = Rw; this['fb' + l.n] = Hb; this['h' + (back ? 'B' : 'F')] = wr;
    }
    // Into the world, three rows for each bone.
    const O = this.out, bind = this.bind || (this.bind = this.binds()); for (let i = 0; i < BONES.length; i++) { const n0 = BONES[i], q = R[n0], p = P[n0], b0 = n0.startsWith('fingers') ? this['fb' + n0.slice(-1)] : bind[i]; const r = rows(q), t0 = p[0] - (r[0] * b0[0] + r[1] * b0[1] + r[2] * b0[2]), t1 = p[1] - (r[3] * b0[0] + r[4] * b0[1] + r[5] * b0[2]), t2 = p[2] - (r[6] * b0[0] + r[7] * b0[1] + r[8] * b0[2]);
      for (let a = 0; a < 3; a++) { const m0 = m[a], m1 = m[4 + a], m2 = m[8 + a], o = i * 12 + a * 4; O[o] = m0 * r[0] + m1 * r[3] + m2 * r[6]; O[o + 1] = m0 * r[1] + m1 * r[4] + m2 * r[7]; O[o + 2] = m0 * r[2] + m1 * r[5] + m2 * r[8]; O[o + 3] = m0 * t0 + m1 * t1 + m2 * t2 + m[12 + a]; } }
    this.P = P; return O;
  }
  binds() { return BONES.map((n) => { const s = n.slice(-1), k = n.slice(0, -1), l = s === 'L' ? LIMB[0] : s === 'R' ? LIMB[1] : null; if (l && ['clav', 'arm', 'fore', 'twist', 'hand', 'fingers', 'thigh', 'shin', 'foot', 'toes', 'delt', 'glut'].includes(k)) return { clav: l.clav, arm: l.shoulder, delt: l.shoulder, glut: l.hip, fore: l.elbow, twist: l.elbow, hand: l.wrist, fingers: l.wrist, thigh: l.hip, shin: l.knee, foot: l.ankle, toes: l.toe }[k]; return J[n]; }); }
}
const rows = (q) => { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; };
function knee(a, c, l1, l2, pole) { const d = sub(c, a), L = clamp(len(d), 0.06, l1 + l2 - 1e-3), u = norm(d), q = (L * L + l1 * l1 - l2 * l2) / (2 * L); return add(mad(a, u, q), mul(norm(reject(pole, u)), sqrt(max(0, l1 * l1 - q * q)))); }
function qbetween(a, b) { const c = cross(a, b), w = 1 + dot(a, b); if (w < 1e-4) return [0, 0, 0, 1]; const l = Math.hypot(...c, w); return [c[0] / l, c[1] / l, c[2] / l, w / l]; }
