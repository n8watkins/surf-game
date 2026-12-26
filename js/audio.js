// Everything one hears, made here from noise and sums: the sea, the inside of a barrel, the board on the water, and a surf tune
// played on plucked strings. Nothing is loaded.
const { random, sin, cos, PI, min, max, exp, abs, floor, round, tanh, sqrt } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, N = (n) => 440 * 2 ** ((n - 69) / 12);

// ---- raw material ------------------------------------------------------------------------------------------------
// Noise that can go round and round: the end is faded into the start. colour 0 white, 1 pink, 2 brown.
function noise(rate, sec, colour) {
  const n = (rate * sec) | 0, f = (rate * 0.25) | 0, a = new Float32Array(n + f); let b0 = 0, b1 = 0, b2 = 0, b = 0;
  for (let i = 0; i < a.length; i++) { const w = random() * 2 - 1; if (colour === 1) { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; a[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; } else if (colour === 2) { b = 0.992 * b + 0.126 * w; a[i] = b * 0.62; } else a[i] = w * 0.58; }
  for (let i = 0; i < f; i++) { const t = i / f; a[i] = a[i] * sqrt(t) + a[n + i] * sqrt(1 - t); } return a.subarray(0, n);
}
// A plucked string: a burst that runs round a loop as long as the note and loses its edge on the way.
function pluck(rate, f, sec, { pick = 0.14, soft = 0.42, ring = 0.9965, dark = 0.35 } = {}) {
  const n = (rate * sec) | 0, P = rate / f, L = P - soft, m = (L | 0) + 4, y = new Float32Array(n), ex = new Float32Array(Math.ceil(P)); let lp = 0; for (let i = 0; i < ex.length; i++) { lp += ((random() * 2 - 1) - lp) * (1 - dark); ex[i] = lp; }
  const d = max(1, round(P * pick)), k = L | 0, fr = L - k; let peak = 0;
  for (let i = 0; i < n; i++) { let v = i < ex.length ? ex[i] - (i >= d ? ex[i - d] : 0) : 0; if (i > m) { const a = y[i - k], b = y[i - k - 1], c = y[i - k - 2]; v += ring * ((1 - soft) * (a + (b - a) * fr) + soft * (b + (c - b) * fr)); } y[i] = v; if (abs(v) > peak) peak = abs(v); }
  const e = (rate * 0.03) | 0; for (let i = 0; i < n; i++) y[i] = (y[i] / peak) * min(1, (n - i) / e); return y;
}
function drum(rate, kind) {
  const len = { kick: 0.34, snare: 0.30, hat: 0.07, ride: 0.42, tom: 0.40, crash: 1.6 }[kind], n = (rate * len) | 0, y = new Float32Array(n); let ph = 0, h = 0, h2 = 0;
  for (let i = 0; i < n; i++) { const t = i / rate, w = random() * 2 - 1; let v = 0;
    if (kind === 'kick') { const f = 46 + 120 * exp(-t * 42); ph += f / rate; v = sin(ph * 2 * PI) * exp(-t * 11) + w * 0.35 * exp(-t * 420); }
    if (kind === 'snare') { ph += (182 + 60 * exp(-t * 60)) / rate; h += (w - h) * 0.62; v = sin(ph * 2 * PI) * 0.55 * exp(-t * 24) + (w - h * 0.55) * 0.80 * exp(-t * 17); }
    if (kind === 'tom') { ph += (96 + 62 * exp(-t * 18)) / rate; v = sin(ph * 2 * PI) * exp(-t * 8.5) + w * 0.12 * exp(-t * 90); }
    if (kind === 'hat' || kind === 'ride' || kind === 'crash') { h += (w - h) * 0.55; h2 += (w - h - h2) * 0.5; const m = (w - h) * 0.7 + (w - h - h2) * 0.5, tone = (sin(t * 2 * PI * 5230) + sin(t * 2 * PI * 6871) + sin(t * 2 * PI * 8117)) * 0.10; v = kind === 'hat' ? m * exp(-t * 62) : kind === 'ride' ? m * 0.42 * exp(-t * 13) + tone * exp(-t * 7) + m * 0.4 * exp(-t * 300) : m * exp(-t * 3.2) * min(1, t * 400); }
    y[i] = v; }
  return y;
}
// Rooms: a coil spring that drips, for the guitar, and a tunnel of water.
function spring(rate) { const n = (rate * 1.5) | 0, y = new Float32Array(n); for (let k = 0; k < 26; k++) { const t0 = 0.034 * (k + 1) * (1 + 0.03 * random()), a = 0.80 ** k * (k % 2 ? -1 : 1), D = 0.030 + 0.0025 * k; let ph = 0; for (let i = 0; i < rate * D; i++) { const u = i / (rate * D), f = 180 + 3300 * u * u; ph += f / rate; const o = ((t0 * rate) | 0) + i; if (o < n) y[o] += a * 0.16 * sin(ph * 2 * PI) * sin(u * PI); } } for (let i = 0; i < n; i++) y[i] += (random() * 2 - 1) * 0.010 * exp((-i / rate) * 4); return y; }
function tunnel(rate) { const n = (rate * 0.55) | 0, y = new Float32Array(n); let l = 0; for (let i = 0; i < n; i++) { l += ((random() * 2 - 1) - l) * 0.35; y[i] = l * exp((-i / rate) * 9); } for (let k = 1; k < 9; k++) { const o = (k * 0.0131 * rate) | 0; if (o < n) y[o] += 0.75 ** k; } return y; }

// ---- the tune ----------------------------------------------------------------------------------------------------
// Sixteen steps a bar, eight bars round, in E minor. 0 is a rest.
const ROOT = [40, 40, 43, 38, 40, 40, 36, 35];
const LEAD = [[76, 0, 75, 76, 0, 79, 0, 76, 0, 0, 71, 0, 74, 0, 71, 0], [67, 0, 0, 71, 0, 0, 64, 0, 0, 0, 0, 0, 64, 66, 67, 69], [71, 0, 70, 71, 0, 74, 0, 71, 0, 0, 67, 0, 71, 0, 67, 0], [66, 0, 0, 69, 0, 0, 62, 0, 0, 0, 0, 0, 69, 71, 73, 74], [76, 0, 75, 76, 0, 79, 0, 83, 0, 0, 81, 0, 79, 0, 76, 0], [79, 0, 78, 79, 0, 76, 0, 71, 0, 0, 0, 0, 71, 74, 76, 79], [76, 76, 76, 76, 72, 72, 72, 72, 79, 79, 79, 79, 76, 76, 76, 76], [75, 75, 75, 75, 71, 71, 71, 71, 78, 78, 78, 78, 75, 0, 71, 0]];
const LOW = [[52, 0, 0, 55, 0, 0, 59, 0, 0, 0, 57, 55, 0, 0, 52, 0], [52, 0, 0, 55, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0], [55, 0, 0, 59, 0, 0, 62, 0, 0, 0, 60, 59, 0, 0, 55, 0], [54, 0, 0, 57, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0], [52, 0, 0, 55, 0, 0, 59, 0, 0, 0, 62, 60, 0, 0, 59, 0], [59, 0, 0, 55, 0, 0, 52, 0, 0, 0, 0, 0, 0, 0, 0, 0], [48, 0, 52, 0, 55, 0, 60, 0, 59, 0, 55, 0, 52, 0, 48, 0], [47, 0, 51, 0, 54, 0, 59, 0, 57, 0, 54, 0, 51, 0, 47, 0]];
// Which part plays in each eight bars: 0 rhythm alone, 1 the tune, 2 a low answer, 3 the tune with everything.
const FORM = [0, 1, 3, 2, 1, 3, 0, 2];

export class Sound {
  constructor(set) { this.set = set; this.ac = null; this.step = 0; this.next = 0; this.calm = true; this.quiet = false; this.under = 0; this.drip = 0; }
  // Browsers only let sound begin with a press. Call this from one.
  start(ctx) {
    if (this.ac) { if (this.ac.state !== 'running') this.ac.resume?.().catch(() => {}); return; } let ac; try { ac = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch { return; } this.ac = ac; const sr = ac.sampleRate, G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to, gain = 0) => { const l = ac.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; l.gain.value = gain; if (to) l.connect(to); return l; }, buf = (a, b) => { const o = ac.createBuffer(b ? 2 : 1, a.length, sr); o.copyToChannel(a, 0); if (b) o.copyToChannel(b, 1); return o; }; Object.assign(this, { G, F, buf });
    const c = ac.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; c.attack.value = 0.004; c.release.value = 0.18; c.connect(ac.destination); this.out = G(1, c);
    this.low = F('lowpass', 20000, 0.4, this.out); this.world = G(0, this.low); this.music = G(0, this.low); // falling in shuts the filter: that is what being under water sounds like
    this.pink = buf(noise(sr, 5, 1), noise(sr, 5, 1)); this.white = buf(noise(sr, 4, 0), noise(sr, 4, 0)); this.brown = buf(noise(sr, 6, 2), noise(sr, 6, 2));
    const pan = (p, to) => { const n = ac.createStereoPanner ? ac.createStereoPanner() : G(1); if (n.pan) n.pan.value = p; n.connect(to); return n; }, loop = (b, chain) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(chain); s.start(0, random() * 2); return s; };
    // The barrel: what goes in here comes back from all round.
    const room = ac.createConvolver(); room.buffer = buf(tunnel(sr), tunnel(sr)); this.tubeWet = G(0, this.world); room.connect(this.tubeWet); this.room = room;
    const L = (this.L = {}); L.far = G(0.05, this.world); loop(this.pink, F('lowpass', 520, 0.3, L.far)); L.air = G(0.02, this.world); L.airF = F('bandpass', 620, 0.5, L.air); loop(this.pink, L.airF); // sea all round, wind
    L.roar = G(0, pan(-0.35, this.world)); L.roarF = F('lowpass', 900, 0.5, L.roar); loop(this.brown, L.roarF); L.roar.connect(room); L.wash = G(0, pan(-0.45, this.world)); L.washF = F('bandpass', 1500, 0.35, L.wash); loop(this.pink, L.washF); L.wash.connect(room); // the wave breaking, on the left where it is
    L.hiss = G(0, pan(-0.3, this.world)); loop(this.white, F('highpass', 3600, 0.4, L.hiss)); L.hiss.connect(room);
    L.hum = G(0, this.world); { const h = F('bandpass', 148, 2.6, L.hum), h2 = F('bandpass', 296, 3.4, L.hum); loop(this.brown, h); loop(this.brown, h2); } // the hollow note of the tube
    L.rail = G(0, pan(0.1, this.world)); L.railF = F('bandpass', 2600, 0.7, L.rail); loop(this.white, L.railF); L.rail.connect(room); L.slap = G(0, this.world); loop(this.brown, F('bandpass', 210, 0.8, L.slap)); // the board
    // The band.
    const amp = ac.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = tanh(x * 1.7) / tanh(1.7); } amp.curve = curve; const gtr = G(0.62, amp), cab = F('lowpass', 5200, 0.6, G(0.62, this.music)), eq = F('peaking', 2300, 0.8, cab, 5), hp = F('highpass', 170, 0.6, eq); amp.connect(hp); const sp = ac.createConvolver(); sp.normalize = true; sp.buffer = buf(spring(sr), spring(sr)); hp.connect(sp); sp.connect(G(0.85, this.music)); this.gtr = gtr; const trem = G(0.10); const lfo = ac.createOscillator(); lfo.frequency.value = 6.2; lfo.connect(trem); trem.connect(cab.context === ac ? gtr.gain : gtr.gain); lfo.start(); this.bass = F('lowpass', 900, 0.8, G(0.85, this.music)); this.kit = G(0.75, this.music); this.notes = {}; this.drums = {};
    this.next = ac.currentTime + 0.12; if (!ctx) { this.timer = setInterval(() => this.band(this.ac.currentTime + 0.22), 60); } this.levels(0.6);
  }
  // Nobody wants to hear the sea from a page that is put away.
  away(on) { if (this.ac && this.timer) (on ? this.ac.suspend() : this.ac.resume()).catch(() => {}); }
  levels(t = 0.12) { if (!this.ac) return; const now = this.ac.currentTime; this.world.gain.setTargetAtTime(this.set.sound && !this.quiet ? 0.34 : 0, now, t); this.music.gain.setTargetAtTime(this.set.music ? (this.quiet ? 0.12 : this.calm ? 0.30 : 0.27) : 0, now, t * 2); }
  // ---- playing ----
  play(b, t, v, to, rate = 1) { const s = this.ac.createBufferSource(), g = this.G(v, to); s.buffer = b; s.playbackRate.value = rate; s.connect(g); s.start(t); }
  string(n, t, v, low) { const k = low ? 'b' + n : n, b = (this.notes[k] ||= this.buf(low ? pluck(this.ac.sampleRate, N(n), 0.8, { pick: 0.22, soft: 0.5, ring: 0.992, dark: 0.62 }) : pluck(this.ac.sampleRate, N(n), 1.25, { pick: 0.11, soft: 0.30, ring: 0.9962, dark: 0.22 }))); this.play(b, t, v, low ? this.bass : this.gtr); }
  hit(kind, t, v, rate) { this.play((this.drums[kind] ||= this.buf(drum(this.ac.sampleRate, kind))), t, v, this.kit, rate); }
  band(until) {
    if (!this.set.music) { this.next = this.ac.currentTime + 0.05; return; } if (this.next < this.ac.currentTime - 0.3) this.next = this.ac.currentTime + 0.05; const q = 60 / 152 / 4;
    while (this.next < until) {
      const part = FORM[floor(this.step / 128) % FORM.length], bar = floor(this.step / 16) % 8, i = this.step % 16, t = this.next, r = ROOT[bar], last = bar === 7, calm = this.calm; this.step++; this.next += q;
      if (i % 4 === 0 || i === 6 || i === 14) this.string(r + (i === 6 ? 7 : i === 14 ? 12 : 0), t, i % 8 === 0 ? 0.80 : 0.62, true);
      if (!calm) { if (i === 0 || i === 8 || i === 10) this.hit('kick', t, i === 10 ? 0.6 : 0.85); if (i === 4 || i === 6 || i === 12) this.hit('snare', t, i === 6 ? 0.34 : 0.55); if (last && i > 9 && i % 2 === 0) this.hit(i > 12 ? 'tom' : 'snare', t, 0.45, i === 14 ? 0.8 : 1); }
      if (i % 2 === 0) this.hit(part === 3 ? 'ride' : 'hat', t, (i % 4 ? 0.14 : 0.24) * (calm ? 0.6 : 1), 0.98 + random() * 0.04); if (bar === 0 && i === 0 && part > 0 && !calm) this.hit('crash', t, 0.26);
      if (i % 8 === 2 || i % 8 === 6) [12, 19, 24, 27 + (r === 43 || r === 38 || r === 36 ? 1 : 0)].forEach((h, j) => this.string(r + h, t + j * 0.007, calm ? 0.10 : 0.15)); // chopped chords off the beat
      const m = part === 2 ? LOW[bar][i] : part ? LEAD[bar][i] : 0; if (m && (!calm || part === 2 || part === 1)) { const v = (part === 2 ? 0.62 : 0.50) * (0.88 + random() * 0.2); this.string(m, t + random() * 0.004, v); if (part === 3) this.string(m - 12, t + 0.004, v * 0.35); }
    }
  }
  // ---- the ride, once a frame ----
  tick(dt, { ride, inside = 0, quiet = false, calm = false }) {
    if (!this.ac) return; if (quiet !== this.quiet || calm !== this.calm) { this.quiet = quiet; this.calm = calm; this.levels(0.25); }
    const t = this.ac.currentTime, R = ride.R, w = ride.wave, L = this.L, set = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k), big = w.H / 4.5, near = ss(22 * w.K, -1 * w.K, R.s), air = R.air ? 1 : 0, wet = R.crash ? 1 : 0, sw = 0.85 + 0.15 * sin(ride.t * 0.7) + 0.1 * sin(ride.t * 1.9);
    set(L.far.gain, 0.10); set(L.air.gain, 0.035 + 0.10 * air + 0.03 * clamp((R.v - 7) / 6, 0, 1)); set(L.airF.frequency, 560 + 420 * air); set(L.roar.gain, (0.12 + 0.55 * near) * big * sw); set(L.roarF.frequency, 700 + 900 * near - 700 * inside); set(L.wash.gain, (0.08 + 0.34 * near) * (0.7 + 0.3 * big) * (1 - 0.45 * inside) * sw); set(L.washF.frequency, 1500 - 700 * inside); set(L.hiss.gain, (0.012 + 0.075 * near) * (1 - 0.6 * inside)); set(L.hum.gain, 0.95 * inside * big); set(this.tubeWet.gain, 0.05 + 0.75 * inside, 0.15);
    const load = min(1, abs(R.w) * R.v / 34); set(L.rail.gain, air || wet ? 0 : 0.012 + 0.03 * clamp((R.v - 4) / 7, 0, 1) + 0.16 * load, 0.04); set(L.railF.frequency, 1900 + 1700 * load + 90 * R.v, 0.05); set(L.slap.gain, air || wet ? 0 : 0.10 * clamp(R.v / 11, 0, 1) * (0.6 + 0.4 * sin(ride.t * 21) * sin(ride.t * 7.3)), 0.03);
    // Water keeps falling off the lip, piece by piece.
    this.drip -= dt; if (this.drip < 0 && !quiet) { this.drip = 0.10 + random() * 0.32; if (near > 0.1 && this.set.sound) this.burst({ f0: 900 + random() * 2600, f1: 500, q: 0.6, a: 0.02, d: 0.16 + random() * 0.3, v: 0.05 * near * big * (0.4 + random()), pan: -0.6 + random() * 0.7 }); }
    if (this.under > 0) { this.under -= dt; if (this.under <= 0) { this.low.frequency.cancelScheduledValues(t); this.low.frequency.setTargetAtTime(20000, t, 0.22); } }
  }
  // A burst of filtered noise that slides from f0 to f1.
  burst({ f0, f1, q = 0.8, a = 0.01, d = 0.4, v = 0.4, type = 'bandpass', src, pan = 0, at = 0, wet = 0.35, grain = 0 }) {
    v *= 6; const ac = this.ac, t = ac.currentTime + at, s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = src || this.white; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(f1, t + a + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); s.connect(l).connect(g); let o = g;
    if (grain) { const m = ac.createGain(); m.gain.setValueAtTime(1, t); for (let u = 0; u < a + d; u += 0.018 + random() * 0.03) m.gain.linearRampToValueAtTime(1 - grain * random(), t + u); o.connect(m); o = m; } if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; o.connect(p); o = p; } o.connect(this.world); if (wet) { const w = this.G(wet, this.room); o.connect(w); } s.start(t, random() * 2); s.stop(t + a + d + 0.05);
  }
  thump(f0, f1, d, v) { const ac = this.ac, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v * 2.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.world); o.start(t); o.stop(t + d + 0.05); }
  bell(n, at, v, d = 0.7) { const ac = this.ac, t = ac.currentTime + at; for (const [k, a, e] of [[1, 1, 1], [3.93, 0.22, 0.35], [9.6, 0.05, 0.15]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = N(n) * k; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * a * 3.6, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d * e); o.connect(g).connect(this.world); o.start(t); o.stop(t + d * e + 0.05); } }
  hear(name, d = {}) {
    if (!this.ac || !this.set.sound) return; const S = [0, 3, 5, 7, 10, 12, 15, 17];
    if (name === 'lip') { const k = d.good ? 1 : 0.45; this.thump(120, 55, 0.2, 0.45 * k); this.burst({ f0: 5200, f1: 1300, q: 0.5, a: 0.015, d: 0.65, v: 0.42 * k, pan: -0.25, grain: 0.7 }); this.burst({ f0: 1500, f1: 500, q: 0.6, a: 0.01, d: 0.35, v: 0.35 * k, src: this.pink, pan: -0.2 }); }
    if (name === 'launch') this.burst({ f0: 1800, f1: 4200, q: 0.7, a: 0.05, d: 0.45, v: 0.26, grain: 0.6 });
    if (name === 'land') { this.thump(150, 48, 0.28, 0.7); this.burst({ f0: 2600, f1: 600, q: 0.45, a: 0.008, d: 0.7, v: 0.5, grain: 0.5 }); this.burst({ f0: 700, f1: 240, q: 0.5, d: 0.4, v: 0.5, src: this.brown }); }
    if (name === 'pump') this.burst({ f0: 1200, f1: 2400, q: 0.8, a: 0.04, d: 0.2, v: 0.14 });
    if (name === 'fall') { this.thump(110, 34, 0.6, 0.9); this.burst({ f0: 2400, f1: 260, q: 0.4, d: 1.5, v: 0.36, src: this.pink }); this.burst({ f0: 400, f1: 120, q: 0.5, d: 1.7, v: 0.40, src: this.brown }); const t = this.ac.currentTime, f = this.low.frequency; f.cancelScheduledValues(t); f.setValueAtTime(20000, t); f.exponentialRampToValueAtTime(260, t + 0.35); this.under = 1.45; }
    if (name === 'spit') { const v = d.in ? 1 : 0.32; this.burst({ f0: 130, f1: 1900, q: 0.7, a: 0.50, d: 0.95, v: 0.42 * v, src: this.pink, wet: 0.8 }); this.burst({ f0: 900, f1: 5200, q: 0.5, a: 0.42, d: 0.75, v: 0.20 * v, grain: 0.3 }); this.burst({ f0: 70, f1: 220, q: 1.2, a: 0.35, d: 0.9, v: 0.45 * v, src: this.brown }); }
    if (name === 'trick') { const m = clamp(round((d.mult - 1) * 2), 0, 5); this.bell(76 + S[m], 0, 0.10); this.bell(76 + S[m + 2], 0.06, 0.09); }
    if (name === 'bank') [0, 1, 2, 4].forEach((k, i) => this.bell(76 + S[k], i * 0.055, 0.055));
    if (name === 'good') [0, 2, 3].forEach((k, i) => this.bell(76 + S[k], i * 0.09, 0.11, 0.9));
    if (name === 'medal') [0, 2, 3, 5, 7].forEach((k, i) => this.bell(71 + S[k], i * 0.11, 0.13, 1.3));
    if (name === 'press') this.bell(83, 0, 0.05, 0.16);
    if (name === 'dolphin') { this.burst({ f0: 2600, f1: 900, q: 0.6, a: 0.02, d: 0.22, v: 0.10, pan: 0.4, wet: 0 }); const ac = this.ac, t = ac.currentTime + 0.3, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(5200, t); for (let i = 1; i < 9; i++) o.frequency.linearRampToValueAtTime(5200 + 2600 * sin(i * 1.1) * random(), t + i * 0.06); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.016, t + 0.08); g.gain.linearRampToValueAtTime(0.0001, t + 0.5); o.connect(g).connect(this.world); o.start(t); o.stop(t + 0.55); }
  }
}
