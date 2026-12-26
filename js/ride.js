// The ride: where the surfer is on the wave, how the board turns and runs, tricks and their points. No graphics in here.
//
// You push the way you want to go, and the board turns there at once: up the face, down it, on along the wave, or back towards the foam.
// Pulling straight back stalls. s is metres ahead of the break, p the angle up the face (below zero: metres out on the flat), f the heading:
// 0 along the wave, + up it, - down it, half a turn is back towards the foam.
import { Wave } from './wave.js';

const { sin, cos, min, max, abs, exp, sign, round, PI, sqrt, atan2, hypot } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, wrap = (a) => a - 2 * PI * Math.floor((a + PI) / (2 * PI));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, D = PI / 180;
export const GRABS = [null, 'indy', 'method', 'tail grab'];

export class Ride {
  // help: 0 none, 1 plenty. on(name, data) hears about everything that happens.
  constructor(brk, { help = 1, on = () => {} } = {}) { this.b = brk; this.help = help; this.on = on; this.wave = new Wave(brk.wave); this.R = null; this.begin(); }
  begin() {
    const w = this.wave, b = this.b, k = w.K; w.xb = 0; w.B = b.wave.B; w.L = b.wave.L; this.run = 0; this.t = 0; this.clock = 0;
    this.R = { m: 'ride', s: 6.5 * k, p: 0, f: -55 * D, w: 0, v: 5.2, lean: 0, stall: 0, trim: 0, ch: 0, pop: 0, lock: 0, snap: 0, cut: 0, wob: 0, foam: 0, tube: 0, crouch: 0, since: 0, air: null, crash: null, score: 0, pts: 0, mult: 0, tim: 0, seen: {}, pinch: 0, fat: 0, left: b.time, over: false, list: [], n: { snap: 0, cut: 0, tube: 0, spin: 0, falls: 0, air: 0, spat: 0 }, vb: b.v, spit: { wait: 6, t: -1, haze: 0, hit: false } };
    const c = w.sec(this.R.s); this.R.p = w.top(c) * 0.80; this.c = {};
  }
  // After a tube the wave runs fat for a while: a wall to turn on until the next one throws.
  slack() { return this.b.id === 'skeleton' ? 4 : 7; }
  // How far ahead of the foam, in metres. Behind a hollow lip there is a tube to be in before the foam comes.
  gap(R = this.R) { return R.s + this.reach(); }
  reach() { const w = this.wave; return mix(0.5 * w.K, w.L, ss(1.5, 2.7, w.B)); }
  // Variety pays: only something new in a run of tricks raises what all of them are worth, by half each time, and the same thing again counts for less.
  times(R = this.R) { return R.mult ? 1 + 0.5 * (R.mult - 1) : 0; }
  trick(kind, name, pts) { const R = this.R, key = kind === 'tube' ? kind : name, n = R.seen[key] || 0; R.seen[key] = n + 1; pts = max(10, round((pts * 0.62 ** n) / 10) * 10); R.pts += pts; if (!n) R.mult = min(R.mult + 1, 8); R.tim = 3.2; R.list.push([name, pts]); this.on('trick', { kind, name, pts, mult: this.times() }); }
  bank() { const R = this.R; if (R.pts) { const got = R.pts * this.times(); R.score += got; this.on('bank', { got }); } R.pts = R.mult = 0; R.tim = 0; R.seen = {}; }
  fall(why, how) { const R = this.R; if (R.m === 'crash' || R.over) return; R.m = 'crash'; R.crash = { t: 0, why, how, v: R.v, f: R.f }; R.air = null; const lost = R.pts * this.times(); R.pts = R.mult = 0; R.seen = {}; R.tube = 0; R.n.falls++; this.on('fall', { why, how, lost }); }

  step(dt, I) {
    const R = this.R, w = this.wave, b = this.b, k = w.K, help = this.help; this.t += dt; this.run += b.c * dt; R.since += dt; if (!R.over && !this.endless) R.left -= dt;
    // The wave has slower parts and sections that race, and on some breaks it only barrels now and then.
    const sec = sin(this.t * 0.43) * 0.55 + sin(this.t * 0.171 + 2) * 0.45, d0 = this.gap(); let vb = b.v * (1 + 0.12 * sec); R.fat = max(0, R.fat - dt); let B = this.open ?? b.wave.B; if (this.open == null && b.wave.B > 2.6) { if (b.id === 'uluwatu') B *= mix(0.40, 1, ss(-0.25, 0.45, sin(this.t * 0.36 - 1.0))); if (R.fat > 0) B = min(B, b.wave.B * 0.42); } w.B += (B - w.B) * (1 - exp(-dt * 1.7));
    vb *= 1 - (0.06 + 0.20 * help) * ss(5 * k, 0.4 * k, d0) * (R.m === 'ride' && R.stall < 0.5 ? 1 : 0.4); vb *= 1 + 0.30 * ss(14 * k, 28 * k, R.s);
    // No tube stays open for ever: the longer one hides in it, the more it closes from behind and the faster it runs.
    const hold = b.id === 'skeleton' ? 1.9 : 1; R.pinch = clamp(R.pinch + (R.tube > 0 && !this.safe ? dt / (10 * hold) : -dt / 3), 0, 1); if (R.pinch >= 1 && !R.fat) { R.fat = this.slack(); this.on('shut', {}); } { const L = b.wave.L * (1 - 0.62 * ss(0.22, 1, R.pinch)); w.L = mix(min(3 * k, L), L, ss(1.4, 2.7, w.B)); } vb *= 1 + 0.13 * ss(0.4, 1, R.pinch); R.vb = vb; this.breathe(dt);
    if (R.tim > 0 && !R.air && !R.tube) { R.tim -= dt; if (R.tim <= 0) this.bank(); }
    R.wob = max(0, R.wob - dt * 1.3);
    if (R.m === 'crash') { w.xb += vb * dt * 0.75; R.s -= vb * 0.25 * dt; R.crash.t += dt; if (R.crash.t > 1.7) { const s = 7 * k, c = w.sec(s); Object.assign(R, { m: 'ride', crash: null, s, p: w.top(c) * 0.62, f: -0.6, w: 0, v: vb + 1.5, since: 0, foam: 0, snap: 0, cut: 0, ch: 0, stall: 0, lock: 0, tube: 0 }); this.on('back', {}); } return; }
    w.xb += vb * dt; const c = w.sec(R.s, this.c), top = w.top(c);
    if (R.air) return this.fly(dt, I, vb);

    // ---- which way ------------------------------------------------------------------------------------------------
    const mag = min(1, hypot(I.x, I.y)), a = atan2(-I.x, I.y), A = abs(a) / D, flat = R.p < 0, th = max(R.p, 0), inTube = c.E > 3.9 && R.s < -0.7 * k && R.s > -w.L - 1.5 * k && th < 2.2;
    let want, gain, most; const back = mag > 0.3 && A > 152, mid = inTube ? 0.72 : 0.80; R.stall = mix(R.stall, back ? mag : 0, 1 - exp(-dt * 14)); R.trim = mix(R.trim, I.y > 0.3 ? I.y : 0, 1 - exp(-dt * 8));
    const easy = clamp((mid - (flat ? R.p * 0.4 : th)) * 1.15, -0.65, 0.85);
    if (mag > 0.22 && !back) { want = (A <= 90 ? A * 0.76 : 68.4 + (A - 90) * 1.24) * D * sign(a); if (A < 22) want = mix(easy, want, ss(6, 22, A)); gain = 11; most = (4.4 + 1.5 * min(R.v / 9, 1.2)) * mix(0.55, 1, mag); }
    else { want = easy; gain = 3.4; most = 2.0 + 1.2 * R.stall; }
    // After the lip has been hit the board comes down before it goes up again, whatever is held.
    if (R.lock > 0) { R.lock -= dt; if (th < top * 0.60) R.lock = 0; else if (sin(want) > -0.35) { want = -0.72; gain = 9; most = 6; } }
    if (R.snap > 0) { R.snap -= dt; want = -0.98; gain = 16; most = 9.5; if (wrap(R.f) < -0.72) R.snap = 0; }
    // Under the lip there is no way out through the front, nor through the roof.
    if (c.E > 3.4 && R.s < 1.5 * k && R.p < 0.30 && sin(want) < 0.1) { want = 0.55; gain = 9; most = max(most, 4.5); }
    if (inTube && R.snap <= 0 && abs(R.f) < 1.4) { want = clamp(wrap(want), -0.45, 0.50); if (th > 1.02) want = min(want, (1.22 - th) * 1.6); most = min(most, 3.6); }
    if (c.E > 3.4 && R.s < -0.7 * k && th > 1.45 && sin(want) > 0) { want = -0.35; gain = 8; most = max(most, 4); }
    let turn = clamp(wrap(want - R.f) * gain, -most, most); if (abs(wrap(want - R.f)) > 3.0) turn = most * (want < 0 ? -1 : 1); R.w = mix(R.w, turn, 1 - exp(-dt * 17)); R.f = wrap(R.f + R.w * dt); R.lean = mix(R.lean, clamp(R.w * 0.21, -1.0, 1.0), 1 - exp(-dt * 9));

    // ---- how fast ---------------------------------------------------------------------------------------------------
    const S = R.s / k, sn = sin(th), power = mix(0.14, 1, ss(32, 9, S)) * mix(0.28, 1, ss(0, 0.65, th)) * (inTube ? 1.10 : 1), v0 = b.v * (1.20 + 0.05 * help), drive = 0.031 * v0 * v0 * power; let drag = 0.031 * R.v * R.v * (1 - 0.13 * R.trim) * (1 + abs(R.w) * 0.035) + R.stall * (5.6 + R.v * 0.16);
    if (mag < 0.22 && !inTube) drag += clamp((R.s - 7 * k) * 0.55, -1.2, 3.2) * (d0 > 4 * k ? 1 : 0); // hands off, it settles in the pocket
    if (d0 < 2.2 * k && R.stall < 0.3) drag *= 1 - 0.30 * help; R.v = max(2.6, R.v + (drive - drag - 7.2 * sn * sin(R.f)) * dt);
    if (R.v * cos(R.f) < vb - 2 && R.stall > 0.4) R.v = max(R.v, (vb - 2.6) / max(cos(R.f), 0.4)); // a stall slows the board, it does not stop it
    // Holding jump loads the legs. Let go low on the face it is a pump, let go near the lip it still launches.
    if (I.jump) R.ch = min(1, R.ch + dt * 2.4); else { if (R.ch > 0.3 && th < 0.75 && sin(R.f) > 0.1) { R.v += 1.8 * R.ch; this.on('pump', {}); } if (R.ch > 0.12) R.pop = 0.4; R.ch = 0; } R.pop = max(0, R.pop - dt);

    // ---- moving over the wave -------------------------------------------------------------------------------------------
    const y0 = c.r * (1 - cos(th)), roof = th > PI * 0.52; R.s += (R.v * cos(R.f) - vb) * dt; const c2 = w.sec(R.s, this.c2 || (this.c2 = {})), slide = R.v < 5 ? (5 - R.v) * 0.35 : 0;
    if (flat) R.p += R.v * sin(R.f) * dt; else { R.p = roof ? th : w.angleOf(c2, min(y0, c2.H * 0.999)); R.p += ((R.v * sin(R.f) - slide * sn) * dt) / ((c2.r + c2.w) / 2); }
    const sea = this.safe ? -5 : -16; if (R.p < sea) R.p = sea; if (R.s > 46 * k) R.s = 46 * k;

    // ---- the lip ----------------------------------------------------------------------------------------------------------
    const lip = w.top(c2); if (R.p >= lip) {
      R.p = lip; const up = R.v * sin(R.f); if (up > 0) { if (R.s > -2.4 * k) {
        if ((R.ch > 0.12 || R.pop > 0) && up > 2.6 - 0.8 * help) { const T = clamp(0.66 + up * 0.115, 0.85, 2.0); R.air = { t: 0, T, vx: max(vb * 0.99, R.v * cos(R.f) * 0.92), spin: 0, w: 0, g: 0, gt: 0, land: lip * 0.58, lip, f0: R.f, v: R.v, now: 0, hold: I.x }; R.ch = R.pop = 0; R.m = 'ride'; this.on('launch', { up, T }); return; }
        if (!(R.snap > 0) && !(R.lock > 0)) { R.snap = 0.5; R.lock = 1.1; const good = up > 1.9; if (good) { R.n.snap++; this.trick('snap', up > 7 ? 'Vertical snap' : up > 4.8 ? 'Hack' : 'Snap', 160 + up * up * 9); } this.on('lip', { up, good }); } }
      else { R.f = wrap(R.f) * 0.9; } } }

    // ---- turned to face the foam, and back again ----------------------------------------------------------------------------
    const g = abs(R.f); if (g > 1.95) R.cut = max(R.cut, g); if (R.cut && g < 0.95) { const deep = d0 < 5 * k; if (R.cut > 2.05) { R.n.cut++; this.trick('cut', deep ? 'Roundhouse cutback' : 'Cutback', deep ? 850 : 520); } R.cut = 0; }

    // ---- in the tube -----------------------------------------------------------------------------------------------------------
    if (inTube) { if (!R.tube) this.on('tube', {}); R.tube += dt; R.tim = max(R.tim, 2); R.n.tube = max(R.n.tube, R.tube); }
    else if (R.tube > 0 && (R.s > 0.2 * k || w.B < 2.3)) { if (R.tube > 0.5) this.trick('tube', `Barreled ${R.tube.toFixed(1)} s`, 320 * R.tube + 55 * R.tube ** 2); this.on('out', { t: R.tube }); R.tube = 0; }

    // ---- the foam ----------------------------------------------------------------------------------------------------------------
    const d = this.gap(); if (d < 0) { if (!R.foam) this.on('foam', {}); R.foam += dt; R.wob = max(R.wob, 0.55); R.v = max(R.v, vb * 1.03); if (R.stall < 0.4) R.v += (7 + 9 * help) * dt; if (sin(R.f) < -0.2 || abs(R.f) > 1.3) R.f = wrap(R.f) * exp(-dt * 6); R.s = max(R.s, -this.reach() - 2.5 * k); if (!this.safe && R.foam > mix(0.35, b.wave.L < 5 ? 99 : 2.6, help)) return this.fall('foam', 'under'); }
    else if (d > 1.2 * k) R.foam = max(0, R.foam - dt * 2);
    if (c2.E > 4.3 && R.p < -c2.w * 0.9 && R.s < -2 * k) { if (help > 0.5) { R.p = -c2.w * 0.5; R.f = 0.9; R.wob = 1; } else this.fall('lip', 'hit'); }
  }

  fly(dt, I, vb) {
    const R = this.R, a = R.air, w = this.wave, help = this.help; a.t += dt; R.s += (a.vx - vb) * dt; const left = a.T - a.t, spin = abs(I.x) > 0.3 && !(help && left < 0.24);
    if (a.hold && sign(I.x || 0) !== sign(a.hold)) a.hold = 0; // the push that climbed the wave does not also start a spin
    if (spin && !a.hold) a.w = mix(a.w, -I.x * 7.4, 1 - exp(-dt * 8)); else { const e = round(a.spin / PI) * PI - a.spin; a.w = mix(a.w, clamp(e * 8, -7, 7), 1 - exp(-dt * 13)); }
    a.spin += a.w * dt; a.now = I.grab || 0; if (a.now) { a.g = a.now; a.gt += dt; }
    if (a.t < a.T) return; const err = abs(a.spin - round(a.spin / PI) * PI), h = abs(round(a.spin / PI)); R.air = null; const c = w.sec(R.s, this.c); R.p = min(a.land, w.top(c) * 0.8); R.v = max(vb + 1, a.v * 0.95);
    if (err > mix(1.0, 9, help > 0.5 ? 1 : 0)) return this.fall('sideways', 'hit'); R.f = wrap(-0.55 + (h % 2 ? PI : 0)); R.w = 0; R.cut = 0; R.wob = err > 0.55 ? 1 : 0.25; R.lock = 0; const deg = h * 180, gn = a.gt > 0.18 ? ' ' + GRABS[a.g] : ''; R.n.air++; R.n.spin = max(R.n.spin, deg);
    this.on('land', { err, T: a.T }); this.trick('air', ['Air', 'Air reverse', 'Full rotation', '540', '720'][min(h, 4)] + gn, (350 + a.T * 420 + deg * 3.2 + (gn ? 300 : 0)) * (err > 0.55 ? 0.6 : 1));
  }

  // A hollow wave traps air. When enough has gathered it blows out of the mouth as mist and takes the surfer with it.
  breathe(dt) {
    const s = this.R.spit, R = this.R, w = this.wave; if (w.B < 2.6 || w.L < 6) { s.haze *= exp(-dt * 4); if (s.t >= 0 && (s.t += dt) > 3) s.t = -1; return; }
    if (s.t < 0) { s.wait -= dt * (R.tube > 0 ? 1.6 : 0.8); if (s.wait < 0 && R.m !== 'crash') { s.t = 0; s.hit = s.done = false; this.on('spit', { in: R.tube > 0 }); } }
    else { s.t += dt; const p = this.blow(); if (R.tube > 0 && R.s < 0) { R.v += 8.5 * p * dt; R.s += 4.5 * p * dt; if (p > 0.5 && !s.done) s.hit = true; } if (s.hit && R.s > 0 && !R.crash) { s.hit = false; s.done = true; R.n.spat++; R.fat = this.slack(); this.on('spat', {}); this.trick('spat', 'Spat out', 900); } if (s.t > 3.5) { s.t = -1; s.wait = 6 + Math.random() * 7; } }
    const h = s.t >= 0 && R.tube > 0 ? 0.52 * ss(0.1, 0.45, s.t) * ss(1.5, 0.8, s.t) : 0; s.haze = mix(s.haze, h, 1 - exp(-dt * 7));
  }
  blow() { const t = this.R.spit.t; return t < 0 ? 0 : ss(0, 0.22, t) * ss(1.45, 0.75, t); }
  finish() { const R = this.R; if (R.tube > 0.5) this.trick('tube', `Barreled ${R.tube.toFixed(1)} s`, 320 * R.tube + 55 * R.tube ** 2); R.tube = 0; this.bank(); R.over = true; }
}

export const met = (g, R) => ({ snap: () => R.n.snap >= g[1], cut: () => R.n.cut >= g[1], tube: () => R.n.tube >= g[1], spin: () => R.n.spin >= g[1], spat: () => R.n.spat >= g[1], score: () => R.score >= g[1], clean: () => R.n.falls === 0 && R.score >= g[1] })[g[0]]();

// Somebody who can surf, for the title and for the tests.
export class Bot {
  constructor(ride) { this.r = ride; this.I = { x: 0, y: 0, jump: 0, grab: 0 }; this.up = 1; this.run = 0; }
  think() {
    const { r, I } = this, R = r.R, w = r.wave, k = w.K, t = r.t, top = w.top(w.sec(R.s, this.c || (this.c = {}))); I.x = I.y = I.jump = I.grab = 0; if (R.m === 'crash') return I;
    if (R.air) { const a = R.air; if (t % 18 < 9 && a.t < a.T * 0.55 && abs(a.spin) < 5.2) I.x = -1; else if (a.T > 0.95) I.grab = 1 + (Math.floor(t / 9) % 3); return I; }
    const hollow = w.B > 2.6 && w.L > 5, go = hollow && t % 24 > 6 && t % 24 < 17; if (r.gap() < 2.5 * k && !go) this.run = 1; if (R.s > 7 * k) this.run = 0;
    if (go) { const at = -w.L * 0.36, v = R.vb + clamp((at - R.s) * 0.7, -3.2, 2.5); if (R.v > v + 0.3 && R.s > at - 1) I.y = -1; else if (R.v < v) I.y = 1; return I; }
    if (this.run) { I.y = 1; return I; } if (t % 21 > 18 && R.s > 6 * k && !R.cut) { I.x = 0.8; I.y = -0.8; return I; }
    if (R.p < 0.30) this.up = 1; if (R.lock > 0 || R.p > top * 0.95) this.up = 0; if (R.s > 13 * k) { I.y = -1; return I; } I.x = this.up ? -0.9 : 0.75; I.y = 0.42; if (this.up && t % 9 < 4) I.jump = 1; return I;
  }
}
