// The surfer's body, modelled as distance fields: muscle over bone, in a half crouch, which is halfway between every pose it will be bent into.
// Facing +z, left side on +x, metres. Only the left half is described, the right one mirrors it.
import { norm, add, sub, mul, mad, dot, cross, dist, len, reject, qbasis, qconj } from './math.js';
import { smin, smax, sstep, bump, ellipsoid, box, cone, curve, surfaceNets, simplify } from './sdf.js';

const { sin, cos, abs, min, max, sqrt, exp, atan2, PI } = Math, D = PI / 180;

// ---- bones, as they lie in the modelled pose ------------------------------------------------
const lean = 26 * D, UP = [0, cos(lean), sin(lean)], FR = [0, -sin(lean), cos(lean)], PEL = [0, 0.80, -0.10];
const tor = (x, y, z) => [x + PEL[0], PEL[1] + UP[1] * y + FR[1] * z, PEL[2] + UP[2] * y + FR[2] * z];
const HUP = norm([0, 0.985, 0.17]), HFR = norm(reject([0, 0, 1], HUP));
export const LEN = { thigh: 0.435, shin: 0.425, arm: 0.285, fore: 0.255 };
function bend(a, c, l1, l2, pole) { const d = sub(c, a), L = min(len(d), l1 + l2 - 1e-4), u = norm(d), q = (L * L + l1 * l1 - l2 * l2) / (2 * L); return add(mad(a, u, q), mul(norm(reject(pole, u)), sqrt(max(0, l1 * l1 - q * q)))); }
const hip = tor(0.092, -0.025, -0.005), ankle = [0.335, 0.088, 0.0], knee = bend(hip, ankle, LEN.thigh, LEN.shin, [0.62, 0, 0.78]);
const shoulder = tor(0.168, 0.425, -0.012), armDir = norm(add(add([sin(52 * D), 0, 0], mul(UP, -cos(52 * D))), mul(FR, 0.18))), elbow = mad(shoulder, armDir, LEN.arm);
const foreDir = norm(add(add([0.50, 0, 0], mul(UP, -0.30)), mul(FR, 0.80))), wrist = mad(elbow, foreDir, LEN.fore);
export const J = { pelvis: PEL, belly: tor(0, 0.105, 0.004), chest: tor(0, 0.25, -0.012), neck: tor(0, 0.485, -0.018), head: add(tor(0, 0.485, -0.018), add(mul(HUP, 0.088), mul(HFR, 0.022))), clav: tor(0.03, 0.44, 0.02), shoulder, elbow, wrist, hip, knee, ankle, toe: [0.375, 0.04, 0.135] };

// Limb frames: along the bone, the front of it, and out to the side.
const axes = (a, b, front) => { const t = norm(sub(b, a)), f = norm(reject(front, t)); return { o: a, t, f, s: cross(t, f), L: dist(a, b) }; };
const TH = axes(hip, knee, add([0.62, 0, 0.78], [0, 0.4, 0])), SH = axes(knee, ankle, [0.62, 0.1, 0.78]);
const eh = norm(cross(armDir, foreDir)); // the hinge of the elbow
const UA = axes(shoulder, elbow, cross(eh, armDir)), FA = axes(elbow, wrist, cross(eh, foreDir));
// The hand: fingers along the forearm, a little dropped, palm down.
const HA = (() => { const t = norm(add(foreDir, [0.02, -0.10, 0.02])), n = norm(reject([0.28, -1, 0.1], t)); return { o: wrist, t, f: n, s: cross(t, n), L: 0.18 }; })(); // f: out of the palm, s: towards the little finger or the thumb
const FY = 0.30, FT = { t: norm([sin(FY), 0, cos(FY)]), s: norm([cos(FY), 0, -sin(FY)]) }; // foot, turned out a little
export const FRAME = { TH, SH, UA, FA, HA, UP, FR, HUP, HFR, hinge: eh, foot: FT };

let a = 0, b = 0, c = 0;
const into = (F, x, y, z) => { x -= F.o[0]; y -= F.o[1]; z -= F.o[2]; a = x * F.t[0] + y * F.t[1] + z * F.t[2]; b = x * F.f[0] + y * F.f[1] + z * F.f[2]; c = x * F.s[0] + y * F.s[1] + z * F.s[2]; };
const cap = (a0, b0, c0, a1, b1, c1, r0, r1) => { const p = [a0, b0, c0], q = [a1, b1, c1]; return (x, y, z) => cone(x, y, z, p, q, r0, r1); };

// ---- legs ---------------------------------------------------------------------------------------
const T = LEN.thigh, S = LEN.shin;
// Which side of the frame points away from the body.
const oT = TH.s[0] > 0 ? 1 : -1, oS = SH.s[0] > 0 ? 1 : -1, oU = UA.s[0] > 0 ? 1 : -1;
const thighBone = cap(-0.01, 0, 0, T, 0, 0, 0.078, 0.047), quadM = cap(0.08, 0.030, 0.004 * oT, T - 0.075, 0.026, 0, 0.056, 0.036), quadL = cap(0.09, 0.012, 0.034 * oT, T - 0.085, 0.012, 0.026 * oT, 0.050, 0.030);
const vmo = cap(T * 0.62, 0.016, -0.026 * oT, T - 0.050, 0.018, -0.027 * oT, 0.036, 0.024), ham = cap(0.05, -0.032, 0.010 * oT, T - 0.06, -0.020, 0.016 * oT, 0.054, 0.024), ham2 = cap(0.06, -0.028, -0.020 * oT, T - 0.05, -0.018, -0.020 * oT, 0.050, 0.022), addu = cap(0.0, -0.002, -0.034 * oT, T * 0.55, 0.0, -0.022 * oT, 0.058, 0.036);
const kneeCap = [T - 0.004, 0.036, 0];
const shinBone = cap(0, 0.004, 0, S, 0.0, 0, 0.044, 0.028), tibia = cap(0.03, 0.022, -0.006 * oS, S - 0.05, 0.010, -0.006 * oS, 0.026, 0.021), calfI = cap(0.055, -0.026, -0.018 * oS, S * 0.46, -0.022, -0.014 * oS, 0.040, 0.027), calfO = cap(0.055, -0.024, 0.018 * oS, S * 0.40, -0.020, 0.014 * oS, 0.037, 0.026), sole = cap(S * 0.3, -0.016, 0, S * 0.72, -0.014, 0, 0.036, 0.022), achil = cap(S * 0.6, -0.022, 0, S + 0.02, -0.030, 0, 0.018, 0.012), peron = cap(0.05, 0.004, 0.026 * oS, S * 0.65, 0.0, 0.018 * oS, 0.024, 0.016);
export function leg(x, y, z) {
  into(TH, x, y, z); let d = thighBone(a, b, c); d = smin(d, quadM(a, b, c), 0.030); d = smin(d, quadL(a, b, c), 0.026); d = smin(d, vmo(a, b, c), 0.014); d = smin(d, ham(a, b, c), 0.024); d = smin(d, ham2(a, b, c), 0.022); d = smin(d, addu(a, b, c), 0.034);
  const kc = ellipsoid(a - kneeCap[0], b - kneeCap[1], c, 0.027, 0.018, 0.024);
  into(SH, x, y, z); let e = shinBone(a, b, c); e = smin(e, tibia(a, b, c), 0.014); e = smin(e, sole(a, b, c), 0.018); e = smin(e, calfI(a, b, c), 0.016); e = smin(e, calfO(a, b, c), 0.016); e = smin(e, peron(a, b, c), 0.016); e = smin(e, achil(a, b, c), 0.018);
  // Ankle bones, the outer one a little lower and further back.
  e = smin(e, ellipsoid(a - S + 0.004, b - 0.004, c + 0.027 * oS, 0.016, 0.014, 0.011), 0.010); e = smin(e, ellipsoid(a - S - 0.006, b + 0.006, c - 0.027 * oS, 0.016, 0.013, 0.011), 0.010);
  return smin(smin(d, e, 0.022), kc, 0.018);
}
// Left foot, flat on the deck: heel, arch, ball and five toes.
const toes = [[-0.030, 0.150, 0.0140, 0.176], [-0.0095, 0.150, 0.0108, 0.182], [0.0075, 0.143, 0.0100, 0.172], [0.0225, 0.133, 0.0094, 0.158], [0.0360, 0.118, 0.0092, 0.140]];
export function foot(x, y, z) {
  const px = x - ankle[0], pz = z - ankle[2], l = px * FT.t[0] + pz * FT.t[2], w = -(px * -FT.s[0] + pz * -FT.s[2]), h = y - 0.006; // l: to the toes, w: to the outside
  let d = ellipsoid(l + 0.038, h - 0.030, w, 0.036, 0.034, 0.030);
  d = smin(d, cone(l, h, w, [-0.030, 0.036, 0.004], [0.090, 0.026, 0.018], 0.030, 0.020), 0.022); // outer edge
  d = smin(d, cone(l, h, w, [-0.005, 0.062, -0.004], [0.095, 0.030, -0.016], 0.030, 0.0235), 0.024); // instep
  d = smin(d, ellipsoid(l - 0.106, h - 0.020, w + 0.012, 0.030, 0.0205, 0.036), 0.018); d = smin(d, ellipsoid(l - 0.090, h - 0.018, w - 0.020, 0.032, 0.0175, 0.026), 0.016);
  for (const t of toes) { d = smin(d, cone(l, h, w, [t[1] - 0.045, 0.021, t[0]], [t[1] + 0.004, 0.0165, t[0]], t[2] * 0.96, t[2]), 0.007); d = smin(d, cone(l, h, w, [t[1] + 0.004, 0.0165, t[0]], [t[3], 0.0115, t[0] * 0.97], t[2], t[2] * 0.90), 0.004); }
  return smax(d, -h, 0.006);
}

// ---- trunk ----------------------------------------------------------------------------------------
function loft(x, z, A, bf, bb, m, sq = 0.35) { const dz = z - m, B = dz > 0 ? bf : bb, u = x / A, v = dz / B, uu = u * u, vv = v * v, r = (1 - sq) * sqrt(uu + vv) + sq * sqrt(sqrt(uu * uu + vv * vv)); return ((r - 1) * r) / (sqrt(uu / (A * A) + vv / (B * B)) + 1e-6); }
const wA = curve([[-0.14, 0.120], [-0.08, 0.158], [-0.02, 0.166], [0.05, 0.158], [0.12, 0.141], [0.17, 0.137], [0.24, 0.148], [0.32, 0.163], [0.40, 0.160], [0.46, 0.122], [0.52, 0.070]]);
const wF = curve([[-0.14, 0.070], [-0.08, 0.096], [-0.02, 0.102], [0.05, 0.098], [0.12, 0.094], [0.20, 0.100], [0.29, 0.112], [0.36, 0.108], [0.43, 0.080], [0.52, 0.050]]);
const wB = curve([[-0.14, 0.085], [-0.08, 0.108], [-0.02, 0.108], [0.05, 0.094], [0.12, 0.082], [0.20, 0.092], [0.30, 0.110], [0.38, 0.108], [0.45, 0.080], [0.52, 0.052]]);
const wC = curve([[-0.14, -0.01], [0, -0.004], [0.12, 0.006], [0.25, -0.004], [0.4, -0.018], [0.52, -0.018]]);
let tx = 0, ty = 0, tz = 0;
const trunkAt = (x, y, z) => { y -= PEL[1]; z -= PEL[2]; tx = x; ty = y * UP[1] + z * UP[2]; tz = y * FR[1] + z * FR[2]; };
const gs = (x, m, w) => { const t = (x - m) / w; return t * t > 9 ? 0 : exp(-t * t); };
export function trunk(x, y, z) {
  trunkAt(x, y, z); const X = tx, Y = ty, Z = tz;
  let d = smax(smax(loft(X, Z, wA(Y), wF(Y), wB(Y), wC(Y)), Y - 0.50, 0.05), -0.13 - Y, 0.06);
  d = smin(d, ellipsoid(X - 0.074, Y + 0.052, Z + 0.076, 0.080, 0.088, 0.070), 0.028); // buttock
  d = smin(d, ellipsoid(X - 0.076, Y - 0.355, Z - 0.066, 0.078, 0.060, 0.034), 0.016); // pectoral
  d = smin(d, ellipsoid(X - 0.120, Y - 0.300, Z + 0.036, 0.046, 0.110, 0.056), 0.030); // latissimus
  d = smin(d, ellipsoid(X - 0.075, Y - 0.375, Z + 0.088, 0.062, 0.070, 0.028), 0.030); // shoulder blade
  d = smin(d, cone(X, Y, Z, [0.0, 0.535, -0.030], [0.135, 0.450, -0.018], 0.046, 0.034), 0.040); // trapezius
  d = smin(d, cone(X, Y, Z, [0.02, 0.440, 0.044], [0.150, 0.452, 0.012], 0.013, 0.013), 0.014); // collar bone
  if (d < 0.03) {
    const f = sstep(0, 0.04, Z), k = 1 - f; // front, back
    d += f * (0.0050 * gs(X, 0, 0.011) * sstep(0.02, 0.08, Y) * sstep(0.36, 0.28, Y) + 0.0036 * gs(X, 0.062, 0.013) * sstep(0.03, 0.09, Y) * sstep(0.29, 0.22, Y) + 0.0030 * (gs(Y, 0.125, 0.009) + gs(Y, 0.180, 0.009) + gs(Y, 0.232, 0.009)) * sstep(0.066, 0.045, X) + 0.0045 * gs(X, 0, 0.012) * sstep(0.30, 0.34, Y) * sstep(0.44, 0.40, Y) + 0.004 * gs(Y, 0.298, 0.012) * sstep(0.13, 0.10, X));
    d += k * (0.0085 * gs(X, 0, 0.016) * sstep(-0.02, 0.04, Y) * sstep(0.48, 0.40, Y) - 0.004 * gs(X, 0.032, 0.018) * sstep(0.0, 0.05, Y) * sstep(0.26, 0.18, Y) + 0.010 * gs(X, 0, 0.012) * sstep(0.02, -0.03, Y));
  }
  return d;
}

// ---- arms and hands -----------------------------------------------------------------------------------
const A = LEN.arm, F = LEN.fore;
const humer = cap(0, 0, 0, A, 0, 0, 0.046, 0.033), biceps = cap(A * 0.28, 0.017, 0, A * 0.80, 0.016, 0, 0.034, 0.026), triL = cap(A * 0.10, -0.018, 0.012 * oU, A * 0.70, -0.018, 0.006 * oU, 0.036, 0.024), triM = cap(A * 0.25, -0.012, -0.014 * oU, A * 0.78, -0.014, -0.010 * oU, 0.030, 0.021);
const radius = cap(0, 0.002, 0, F, 0, 0, 0.034, 0.0215), brach = cap(-0.02, 0.018, 0.016 * oU, F * 0.50, 0.006, 0.012 * oU, 0.026, 0.021), flex = cap(0.01, 0.008, -0.018 * oU, F * 0.55, 0.002, -0.010 * oU, 0.028, 0.019), exten = cap(0.02, -0.014, 0.006 * oU, F * 0.6, -0.007, 0.004 * oU, 0.025, 0.017);
export function arm(x, y, z) {
  into(UA, x, y, z); let d = smin(humer(a, b, c), biceps(a, b, c), 0.016); d = smin(d, triL(a, b, c), 0.018); d = smin(d, triM(a, b, c), 0.018);
  d = smin(d, ellipsoid(a - 0.032, b - 0.004, c - 0.010 * oU, 0.078, 0.057, 0.055), 0.020); // deltoid
  into(FA, x, y, z); let e = smin(radius(a, b, c), brach(a, b, c), 0.014); e = smin(e, flex(a, b, c), 0.015); e = smin(e, exten(a, b, c), 0.015); e = smin(e, ellipsoid(a - 0.004, b + 0.026, c, 0.022, 0.016, 0.018), 0.014); // elbow
  e = smin(e, ellipsoid(a - F + 0.002, b * 1.0, c, 0.022, 0.0175, 0.0275), 0.012); return smin(d, e, 0.020);
}
// Fingers, a little apart and curled. [across, reach, thickness, splay]
const sH = HA.s[2] > 0 || HA.s[0] < 0 ? 1 : -1; // towards the thumb
const fingers = [[0.030, 0.080, 0.0088, 0.16], [0.0105, 0.089, 0.0092, 0.05], [-0.0095, 0.083, 0.0088, -0.06], [-0.0285, 0.064, 0.0077, -0.20]];
export function hand(x, y, z) {
  into(HA, x, y, z); const l = a, n = b, w = c * sH;
  let d = box(l - 0.052, n + 0.001 + 1.2 * max(l - 0.05, 0) ** 2 * -8 * 0.02, w - 0.001, 0.044, 0.0135, 0.039 - 0.05 * max(0.03 - l, 0) , 0.0128);
  d = smin(d, ellipsoid(l - 0.036, n - 0.010, w - 0.026, 0.034, 0.014, 0.017), 0.012); d = smin(d, ellipsoid(l - 0.045, n - 0.008, w + 0.024, 0.036, 0.012, 0.014), 0.012); // heels of the hand
  d = smin(d, cone(l, n, w, [-0.02, 0, 0], [0.02, 0, 0], 0.021, 0.021), 0.018);
  for (const f of fingers) { const k = [0.088, 0.000, f[0]], q = [0.088 + f[1] * 0.50, 0.010, f[0] + f[3] * f[1] * 0.5], e = [0.088 + f[1] * 0.96, 0.034, f[0] + f[3] * f[1] * 0.92]; d = smin(d, cone(l, n, w, k, q, f[2] * 1.06, f[2]), 0.007); d = smin(d, cone(l, n, w, q, e, f[2], f[2] * 0.84), 0.003); }
  d = smin(d, cone(l, n, w, [0.022, 0.008, 0.026], [0.060, 0.016, 0.054], 0.0145, 0.0112), 0.012); return smin(d, cone(l, n, w, [0.060, 0.016, 0.054], [0.090, 0.022, 0.064], 0.0110, 0.0088), 0.003);
}

// ---- head -----------------------------------------------------------------------------------------------
let hx = 0, hy = 0, hz = 0;
export const headAt = (x, y, z) => { x -= J.head[0]; y -= J.head[1]; z -= J.head[2]; hx = x; hy = y * HUP[1] + z * HUP[2]; hz = y * HFR[1] + z * HFR[2]; return [hx, hy, hz]; };
export function head(x, y, z) {
  headAt(x, y, z); const X = hx, Y = hy - 0.075, Z = hz - 0.012; // middle of the skull
  let d = ellipsoid(X, Y - 0.026, Z + 0.016, 0.0765, 0.0900, 0.0980);
  d = smin(d, ellipsoid(X, Y + 0.034, Z - 0.026, 0.0600, 0.0840, 0.0640), 0.030); // face
  d = smin(d, cone(X, Y, Z, [0.050, -0.050, -0.004], [0.020, -0.094, 0.052], 0.020, 0.017), 0.024); // jaw
  d = smin(d, ellipsoid(X, Y + 0.097, Z - 0.064, 0.021, 0.0165, 0.0175), 0.018); // chin
  d = smin(d, ellipsoid(X - 0.046, Y + 0.022, Z - 0.056, 0.022, 0.016, 0.021), 0.022); // cheek bone
  d = smin(d, cone(X, Y, Z, [0.006, 0.0160, 0.0820], [0.046, 0.0175, 0.0620], 0.0110, 0.0100), 0.016); // brow
  d = smax(d, -ellipsoid(X - 0.0315, Y + 0.0045, Z - 0.0935, 0.0190, 0.0125, 0.0165), 0.012); // eye socket
  d = smin(d, ellipsoid(X - 0.0310, Y + 0.0050, Z - 0.0660, 0.0150, 0.0118, 0.0138), 0.004); // eye
  d = smin(d, cone(X, Y, Z, [0, 0.0060, 0.0830], [0, -0.0330, 0.1040], 0.0078, 0.0108), 0.010); d = smin(d, ellipsoid(X - 0.0105, Y + 0.0385, Z - 0.0930, 0.0082, 0.0070, 0.0100), 0.006); // nose
  d = smin(d, ellipsoid(X, Y + 0.0610, Z - 0.0800, 0.0250, 0.0070, 0.0130), 0.008); d = smin(d, ellipsoid(X, Y + 0.0730, Z - 0.0790, 0.0215, 0.0075, 0.0125), 0.007); // lips
  d += 0.0026 * gs(Y, -0.0665, 0.0022) * sstep(0.028, 0.018, X) * sstep(0.06, 0.08, Z); d += 0.0014 * gs(X, 0, 0.0035) * gs(Y, -0.050, 0.006) * sstep(0.06, 0.08, Z);
  const er = ellipsoid(X - 0.0790 - 0.10 * max(0, -(Z + 0.004)) , Y + 0.010, Z + 0.004, 0.0085, 0.0310, 0.0185), ec = ellipsoid(X - 0.0880, Y + 0.008, Z - 0.002, 0.0075, 0.0200, 0.0105); d = smin(d, smax(er, -ec, 0.005), 0.006); // ear
  return d;
}
const nk0 = tor(0, 0.455, -0.022), nk1 = add(J.head, add(mul(HUP, 0.02), mul(HFR, -0.012)));
export const neck = (x, y, z) => { let d = cone(x, y, z, nk0, nk1, 0.062, 0.054); trunkAt(x, y, z); d = smin(d, cone(tx, ty, tz, [0.012, 0.445, 0.050], [0.052, 0.585, 0.020], 0.012, 0.014), 0.018); return d; }; // with the cord from collar bone to ear

// The whole body. Parts are only looked at when they can matter.
const ball = (p, r, f, k) => ({ p, r, f, k });
const parts = [ball(tor(0, 0.18, 0), 0.40, trunk, 0), ball(mad(hip, TH.t, 0.42), 0.55, leg, 0.045), ball([0.35, 0.06, 0.06], 0.20, foot, 0.022), ball(mad(shoulder, armDir, 0.27), 0.38, arm, 0.034), ball(mad(wrist, HA.t, 0.08), 0.15, hand, 0.012), ball(tor(0, 0.53, 0), 0.14, neck, 0.030), ball(add(J.head, mul(HUP, 0.07)), 0.19, head, 0.022)];
export function body(x, y, z) {
  x = abs(x); let d = 1e3;
  for (const q of parts) { const dx = x - q.p[0], dy = y - q.p[1], dz = z - q.p[2], far = sqrt(dx * dx + dy * dy + dz * dz) - q.r; if (far > d + 0.05) continue; if (far > 0.12) { d = min(d, far); continue; } const e = q.f(x, y, z); d = q.k && d < 900 ? smin(d, e, q.k) : min(d, e); }
  return d;
}

// ---- clothes and hair --------------------------------------------------------------------------------------
const wob = (x, y, z) => sin(x * 41 + 1.7 * sin(z * 29)) * sin(y * 37 + 1.3 * sin(x * 23)) * sin(z * 33 + y * 11);
// Boardshorts: loose over the thigh, hem above the knee, creased where the hip bends.
export function shorts(x, y, z) {
  const X = abs(x), sd = x < 0 ? 0.7 : 0; trunkAt(X, y, z); const Y = ty, Z = tz, d0 = smin(trunk(X, y, z), smax(loft(X, Z, wA(Y) + 0.010, wF(Y) + 0.006, wB(Y) + 0.040, wC(Y)), -0.10 - Y, 0.05), 0.02); into(TH, X, y, z); const t = a, f = b, s = c, ph = atan2(s, f), r = sqrt(f * f + s * s);
  const legR = 0.099 + 0.016 * sstep(0.08, 0.28, t) - 0.004 * f / max(r, 0.02), dl = smax(r - legR, -0.02 - t, 0.03);
  let d = smin(d0 - 0.008, dl, 0.050); const hem = t - 0.290 + 0.010 * f / max(r, 0.02), waist = Y - 0.066 + 0.02 * Z, cut = max(hem, waist); if (d > 0.05 || cut > 0.05) return max(d, cut);
  const fold = 0.0045 * sin(t * 62 + 2.2 * sin(ph * 2 + sd * 3) + sd * 5) * sstep(0.0, 0.10, t) + 0.006 * gs(t, 0.03, 0.035) * sin(ph * 5 + sd * 7) + 0.0035 * wob(x, y, z) + 0.0035 * sin(ph * 6 + sd * 9) * sstep(0.12, 0.27, t); d -= fold; d = smax(d, waist, 0.006); return smax(d, hem, 0.007);
}
// Wet hair to the nape, combed back by the wind, in locks.
export function hair(x, y, z) {
  headAt(x, y, z); const X = hx, Y = hy - 0.075, Z = hz - 0.012, ax = abs(X); let d = ellipsoid(X, Y - 0.030, Z + 0.020, 0.0840, 0.0945, 0.1050);
  d = smin(d, ellipsoid(ax, Y + 0.040, Z + 0.058, 0.0660, 0.0660, 0.0440), 0.030); d = smin(d, ellipsoid(ax - 0.060, Y + 0.012, Z + 0.030, 0.0260, 0.0480, 0.0360), 0.020); if (d > 0.04) return d;
  // Locks run from the middle of the hairline over the crown and down to the nape.
  const an = atan2(X, Y * 0.69 - Z * 0.72 + 0.012), back = -(Y * 0.72 + Z * 0.69), l = an * 11 + 1.6 * sin(back * 30 + an * 2) + 0.8 * sin(back * 71 + an * 5); d -= 0.0040 * (abs(sin(l)) - 0.55) + 0.0022 * (abs(sin(l * 2.3 + 1)) - 0.5) + 0.0015 * sin(l * 5.1 + back * 60);
  // Hairline: high on the brow, round the temples, in front of the ears.
  const line = Z - 0.060 + 0.55 * max(0, 0.062 - Y) + 1.1 * max(0, 0.020 - Y) * 0.6 - 0.10 * (ax / 0.07) ** 2 * 0.12, nape = -Y - 0.088 + 0.012 * sin(X * 90 + 1) + 0.006 * sin(X * 210);
  return smax(smax(d, line, 0.010), nape, 0.010);
}

// ---- from field to mesh ------------------------------------------------------------------------------------------
// Which bones move a point: the nearest one, shared across a joint with its neighbour. Bones are numbered as in pose.js.
export const BONES = ['pelvis', 'belly', 'chest', 'neck', 'head']; for (const s of 'LR') for (const n of ['clav', 'arm', 'fore', 'twist', 'hand', 'fingers', 'thigh', 'shin', 'foot', 'toes', 'delt', 'glut']) BONES.push(n + s);
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const share = (x, w) => sstep(-w, w, x), collar = (x, Y) => share(Y - 0.37, 0.07) * share(x - 0.080, 0.050) * 0.72; // what the collar bone moves, on trunk and neck alike
function weigh(x, y, z, out) {
  const left = x >= 0, o = left ? 0 : 12; x = abs(x); const w = new Map(), put = (n, v) => { if (v > 0.002) w.set(n, (w.get(n) || 0) + v); }, side = (n) => B[n + 'L'] + o;
  const dT = trunk(x, y, z), dN = neck(x, y, z), dH = head(x, y, z), dL = min(leg(x, y, z), foot(x, y, z)), dA = min(arm(x, y, z), hand(x, y, z)); trunkAt(x, y, z); const Y = ty;
  // Each part has its own say, and where two of them meet they hand over gradually, so nothing can tear.
  const top = min(dH, dN), kH = share(min(dT, dA) - top, 0.020) * share(Y - 0.40, 0.03), kA = (1 - kH) * share(min(dT, dL) - dA, 0.034), kL = (1 - kH - kA) * share(dT - dL, 0.034), kT = max(0, 1 - kH - kA - kL);
  if (kH > 0.002) { headAt(x, y, z); const h = share(hy - 0.005 + 0.25 * hz, 0.040), n = share(Y - 0.495, 0.045), u = kH * (1 - h) * (1 - n), c = collar(x, Y); put(B.head, kH * h); put(B.neck, kH * (1 - h) * n); put(side('clav'), u * c); put(B.chest, u * (1 - c)); }
  if (kA > 0.002) {
    into(UA, x, y, z); const t = a; into(FA, x, y, z); const q = a; into(HA, x, y, z); const l = a, e = share((t - A + q) * 0.5, 0.040), r0 = share(t + 0.004, 0.046), r1 = share(t - 0.078, 0.052), r = r0 * r1, hd = share(l, 0.022), fg = share(l - 0.095, 0.022), tw = sstep(0.35, 0.95, q / F), v = kA * r, f = v * e * (1 - hd);
    put(side('clav'), kA * (1 - r0) * 0.72); put(B.chest, kA * (1 - r0) * 0.28); put(side('delt'), kA * r0 * (1 - r1)); // half way round with the arm, so that the shoulder keeps its shape
    put(side('arm'), v * (1 - e)); put(side('fore'), f * (1 - tw)); put(side('twist'), f * tw); put(side('hand'), v * e * hd * (1 - fg)); put(side('fingers'), v * e * hd * fg);
  }
  if (kL > 0.002) {
    into(TH, x, y, z); const t = a, fr = b; into(SH, x, y, z); const q = a, k = share((t - T + q) * 0.5, 0.045), r0 = share(t - 0.005 - 0.25 * fr, 0.060), r1 = share(t - 0.110 - 0.25 * fr, 0.065), r = r0 * r1, ft = share(q - S + 0.005, 0.030), px = x - ankle[0], pz = z - ankle[2], to = share(px * FT.t[0] + pz * FT.t[2] - 0.105, 0.018) * share(0.09 - y, 0.03), v = kL * r;
    put(B.pelvis, kL * (1 - r0)); put(side('glut'), kL * r0 * (1 - r1)); put(side('thigh'), v * (1 - k)); put(side('shin'), v * k * (1 - ft)); put(side('foot'), v * k * ft * (1 - to)); put(side('toes'), v * k * ft * to);
  }
  if (kT > 0.002) {
    const cl = collar(x, Y), p = share(Y - 0.060, 0.065), c0 = share(Y - 0.185, 0.080), n = share(Y - 0.495, 0.045), v = kT * (1 - cl); into(TH, x, y, z); const th = share(0.03 - (dL - dT), 0.03) * share(0.03 - Y, 0.06) * share(a - 0.04, 0.05);
    put(side('clav'), kT * cl); put(side('glut'), v * th); put(B.pelvis, v * (1 - th) * (1 - p)); put(B.belly, v * (1 - th) * p * (1 - c0)); put(B.chest, v * (1 - th) * c0 * (1 - n)); put(B.neck, v * (1 - th) * n);
  }
  const l = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4); let sum = 0; for (const q of l) sum += q[1]; for (let i = 0; i < 4; i++) { out[i] = l[i] ? l[i][0] : 0; out[i + 4] = l[i] ? l[i][1] / sum : 0; }
}

// How deep in a fold a point lies, felt out along its normal.
function hollow(f, p, n) { let o = 0, w = 0.5; for (const h of [0.012, 0.03, 0.065, 0.12]) { o += w * max(0, (h - f(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) / h); w *= 0.72; } return max(0.12, 1 - 0.75 * o); }

// Where cloth ends, in metres past its edge: x for a short-sleeved vest, y for a full wetsuit.
export function edges(x, y, z) {
  x = abs(x); into(UA, x, y, z); const t = a, dA = arm(x, y, z), dT = trunk(x, y, z); into(FA, x, y, z); const q = a; into(SH, x, y, z); const s = a; trunkAt(x, y, z); const Y = ty, Z = tz, onArm = dA < dT + 0.012;
  const ax0 = sub(nk1, nk0), al = len(ax0), collar = ((x - nk0[0]) * ax0[0] + (y - nk0[1]) * ax0[1] + (z - nk0[2]) * ax0[2]) / al - 0.052 + 0.32 * max(0, Z + 0.02), rx = x - nk0[0] - ax0[0] / al * (collar + 0.052), t9 = collar + 0.052 - 0.32 * max(0, Z + 0.02), rd = Math.hypot(x, y - nk0[1] - ax0[1] / al * t9, z - nk0[2] - ax0[2] / al * t9); const up = Y > 0.36 ? max(-0.05, min(collar, 0.10) - 1.6 * max(0, rd - 0.074)) : -0.05, onLeg = min(leg(x, y, z), foot(x, y, z)) < dT - 0.004 && Y < 0.05, sleeve = onArm ? (t < 0.2 && q < 0.05 ? t - 0.150 : 0.2) : onLeg ? 0.2 : -1;
  headAt(x, y, z); const nk = hy + 0.035 + 0.1 * hz; return [max(up, sleeve), onLeg || (Y < -0.05 && !onArm) ? s - S + 0.030 : onArm ? q - F + 0.012 : nk];
}

export function buildBody(detail = 1) {
  // edge: where a finer piece ends. It dives a hair's breadth under the coarser one there, so its rim never shows.
  const out = []; const piece = (f, lo, hi, h, tol, keep, kind, edge, pin) => {
    let m = surfaceNets(f, lo, hi, h, 1.35); if (tol) m = simplify(m, tol, h * 7, 6, pin); const n = m.pos.length / 3, used = new Int32Array(n).fill(-1), idx = []; let k = 0;
    for (let i = 0; i < m.idx.length; i += 3) { const v = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; if (keep && !v.some((q) => keep(m.pos[q * 3], m.pos[q * 3 + 1], m.pos[q * 3 + 2]))) continue; for (const q of v) { if (used[q] < 0) used[q] = k++; idx.push(used[q]); } }
    const pos = new Float32Array(k * 3), nrm = new Float32Array(k * 3), bi = new Uint8Array(k * 4), bw = new Uint8Array(k * 4), ex = new Float32Array(k * 4), w = [];
    for (let i = 0; i < n; i++) { const j = used[i]; if (j < 0) continue; const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], q = [m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]]; if (kind === 1) { let sum = 0; for (let c = 0; c < 4; c++) { const L = w[c] === B.shinL || w[c] === B.thighL, R = w[c] === B.shinR || w[c] === B.thighR; if (L || R) w[c] = L ? B.thighL : B.thighR; else if (w[c] > B.belly && w[c] !== B.glutL && w[c] !== B.glutR) w[c + 4] = 0; sum += w[c + 4]; } for (let c = 4; c < 8; c++) w[c] /= sum || 1; } // cloth hangs on hips and thighs only
      let dip = edge ? 0.0022 * sstep(-0.013, -0.002, edge(p[0], p[1], p[2])) : 0; if (!kind && p[1] > 0.4 && p[1] < 1.0 && shorts(p[0], p[1], p[2]) < 0.002) { into(TH, abs(p[0]), p[1], p[2]); dip = 0.011 * sstep(0.29, 0.22, a) * sstep(0.03, -0.02, ty); } // skin draws back a little under the shorts
      pos.set([p[0] - q[0] * dip, p[1] - q[1] * dip, p[2] - q[2] * dip], j * 3); nrm.set(q, j * 3); weigh(p[0], p[1], p[2], w); if (kind === 2) { w[0] = B.head; w[4] = 1; w[5] = w[6] = w[7] = 0; } let sum = 0; for (let c = 0; c < 4; c++) { bi[j * 4 + c] = w[c]; const v = c < 3 ? Math.round(w[c + 4] * 255) : 255 - sum; bw[j * 4 + c] = max(0, v); sum += v; } const e = kind ? [-1, -1] : edges(p[0], p[1], p[2]); ex.set([hollow(kind === 1 ? (x, y, z) => min(shorts(x, y, z), body(x, y, z) + 0.004) : body, p, q), kind, e[0], e[1]], j * 4); }
    out.push({ pos, nrm, bi, bw, ex, idx: new Uint32Array(idx), kind });
  };
  const h = 0.0115 / detail, inBox = (c, r) => (x, y, z) => max(abs(abs(x) - c[0]) - r[0], abs(y - c[1]) - r[1], abs(z - c[2]) - r[2]);
  const hc = mad(wrist, HA.t, 0.085), hr = [0.13, 0.13, 0.13], fc = [0.36, 0.05, 0.055], fr = [0.13, 0.075, 0.165], kc = add(J.head, mul(HUP, 0.055)), kr = [0.13, 0.135, 0.15], H = inBox(hc, hr), Ft = inBox(fc, fr), K = inBox([0, kc[1], kc[2]], kr);
  const lo = [-0.86, -0.03, -0.42], hi = [0.86, 1.62, 0.52]; piece(body, lo, hi, h, 0.0007, (x, y, z) => min(H(x, y, z), Ft(x, y, z), K(x, y, z)) > -0.016, 0, null, (x, y, z) => min(H(x, y, z) + 0.02, Ft(x, y, z) + 0.02, K(x, y, z)) < 0.055); // fine triangles all along the seams, so that both sides bend alike
  for (const s of [1, -1]) { const bx = (c, r, hh, ed) => { const cx = s * c[0]; piece(body, [cx - r[0], c[1] - r[1], c[2] - r[2]], [cx + r[0], c[1] + r[1], c[2] + r[2]], hh, 0.0003, (x, y, z) => (x * s > 0), 0, ed); }; bx(hc, hr, 0.0052 / detail, H); bx(fc, fr, 0.0062 / detail, Ft); }
  piece(body, [-kr[0], kc[1] - kr[1], kc[2] - kr[2]], [kr[0], kc[1] + kr[1], kc[2] + kr[2]], 0.0044 / detail, 0.00022, null, 0, K);
  piece(shorts, [-0.40, 0.40, -0.36], [0.40, 0.98, 0.46], 0.0085 / detail, 0.0005, null, 1);
  piece(hair, [-0.12, kc[1] - 0.13, kc[2] - 0.17], [0.12, kc[1] + 0.17, kc[2] + 0.14], 0.0048 / detail, 0.0003, null, 2);
  // One mesh of them all.
  let nv = 0, ni = 0; for (const m of out) { nv += m.pos.length / 3; ni += m.idx.length; } const r = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), bi: new Uint8Array(nv * 4), bw: new Uint8Array(nv * 4), ex: new Float32Array(nv * 4), idx: new Uint32Array(ni) }; let v = 0, i = 0;
  for (const m of out) { r.pos.set(m.pos, v * 3); r.nrm.set(m.nrm, v * 3); r.bi.set(m.bi, v * 4); r.bw.set(m.bw, v * 4); r.ex.set(m.ex, v * 4); for (const q of m.idx) r.idx[i++] = q + v; v += m.pos.length / 3; } return r;
}
