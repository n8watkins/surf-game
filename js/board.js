// A shortboard: outline, rocker and foil as a shaper would draw them, three fins, a tail pad, and the paint on it.
import { curve } from './sdf.js';
const { sin, cos, abs, max, min, sqrt, PI } = Math;
export const LENGTH = 1.84;
// Along the board from tail (-1) to nose (1): half width, rocker, thickness.
const wide = curve([[-1, 0.066], [-0.985, 0.088], [-0.93, 0.122], [-0.8, 0.163], [-0.6, 0.203], [-0.35, 0.229], [-0.05, 0.240], [0.2, 0.232], [0.45, 0.203], [0.65, 0.158], [0.8, 0.110], [0.9, 0.069], [0.96, 0.037], [0.99, 0.014], [1, 0.002]]);
const rock = curve([[-1, 0.052], [-0.8, 0.027], [-0.5, 0.008], [-0.1, 0], [0.2, 0.004], [0.45, 0.018], [0.7, 0.051], [0.88, 0.092], [1, 0.128]]);
const thick = curve([[-1, 0.010], [-0.9, 0.022], [-0.6, 0.045], [-0.2, 0.060], [0.15, 0.060], [0.5, 0.047], [0.8, 0.029], [0.95, 0.016], [1, 0.006]]);
export const deckAt = (x) => { const u = max(-1, min(1, x / (LENGTH / 2))); return rock(u) + thick(u); };
export function buildBoard() {
  const pos = [], nrm = [], uv = [], idx = [], N = 72, M = 28, H = LENGTH / 2;
  // Ring of the cross-section, from the stringer on the deck round one rail to the bottom and back.
  const ring = (u, k) => { const a = (k / (M * 2)) * 2 * PI, w = wide(u), t = thick(u), r = rock(u), s = sin(a), c = cos(a), z = w * Math.sign(s) * abs(s) ** 0.80, q = abs(z) / max(w, 1e-4); // c > 0: deck
    const y = c >= 0 ? r + t * (0.42 + 0.58 * sqrt(max(0, 1 - q ** 2.6))) * 1 : r + t * 0.42 * (1 - sqrt(max(0, 1 - q ** 7))) + 0.0022 * (1 - q * q) * (u < 0.5 ? 1 : 0); return [u * H, y, z]; };
  for (let i = 0; i <= N; i++) { const t = i / N, u = -1 + 2 * (t < 0.5 ? t : t); const uu = sin((t - 0.5) * PI) * 0.35 + (2 * t - 1) * 0.65; for (let k = 0; k <= M * 2; k++) { const p = ring(uu, k), e = 0.004, a = ring(min(1, uu + e), k), b = ring(max(-1, uu - e), k), c = ring(uu, k + 0.2), d = ring(uu, k - 0.2); const X = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], Y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [Y[1] * X[2] - Y[2] * X[1], Y[2] * X[0] - Y[0] * X[2], Y[0] * X[1] - Y[1] * X[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); const mid = [p[0], rock(uu) + thick(uu) * 0.42, 0], out = (p[1] - mid[1]) * n[1] + p[2] * n[2]; if (out < 0) n = n.map((v) => -v);
    pos.push(...p); nrm.push(...n); const top = k <= M / 2 || k >= M * 1.5; uv.push(uu * 0.5 + 0.5, (top ? 0 : 0.5) + 0.25 + p[2] / 0.5 * 0.5 * 0.98, 0); } }
  const R = M * 2 + 1; for (let i = 0; i < N; i++) for (let k = 0; k < M * 2; k++) { const a = i * R + k, b = a + R; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // Tail closed off.
  { const c = pos.length / 3; pos.push(-H, rock(-1) + 0.005, 0); nrm.push(-1, 0, 0); uv.push(0.001, 0.25, 0); for (let k = 0; k <= M * 2; k++) { pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); nrm.push(-1, 0, 0); uv.push(0.001, 0.25, 0); } for (let k = 0; k < M * 2; k++) idx.push(c, c + 1 + k, c + 2 + k); }
  // Fins, raked and foiled.
  const fin = (x, z, h, base, rake, cant, toe) => { const c = pos.length / 3, n = 9, y0 = rock(x / H) + 0.004; for (let i = 0; i <= n; i++) { const t = i / n, w = base * (1 - t) ** 0.62 * (1 - 0.12 * t), xb = x - rake * t ** 1.45, y = y0 - h * t, zz = z + cant * t; for (const [dx, th] of [[w * 0.55, 0], [w * 0.15, 1], [-w * 0.45, 0]]) for (const s of [1, -1]) { pos.push(xb + dx, y, zz + s * th * 0.0036 * (1 - t) + dx * toe); const l = Math.hypot(1, 0.25); nrm.push(dx > 0 ? 0.25 / l : -0.12, 0, s / l); uv.push(0.5, 0.5, 1); } } for (let i = 0; i < n; i++) for (const [p, q] of [[0, 2], [2, 4]]) for (const s of [0, 1]) { const a = c + i * 6 + p + s, b = c + i * 6 + q + s; idx.push(a, b, a + 6, b, b + 6, a + 6); } };
  fin(-0.80, 0, 0.112, 0.112, 0.085, 0, 0); fin(-0.62, 0.130, 0.112, 0.112, 0.085, 0.014, -0.05); fin(-0.62, -0.130, 0.112, 0.112, 0.085, -0.014, 0.05);
  // Tail pad: three pieces with a kick at the back.
  const pad = (z0, z1) => { const c = pos.length / 3, nx = 12, nz = 6; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = -0.80 + 0.29 * i / nx, z = z0 + (z1 - z0) * j / nz, u = x / H, w = wide(u), q = min(0.97, abs(z) / w), e = i === 0 || i === nx || j === 0 || j === nz ? 0 : 0.006; pos.push(x, rock(u) + thick(u) * (0.42 + 0.58 * sqrt(max(0, 1 - q ** 2.6))) + e + 0.022 * max(0, 1 - i / 2.2), z); nrm.push(0, 1, 0); uv.push(0.5, 0.5, 2); } for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = c + i * (nz + 1) + j, b = a + nz + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }; pad(-0.135, -0.049); pad(-0.044, 0.044); pad(0.049, 0.135);
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}
// Deck above, bottom below, nose to the right.
export function paintBoard() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); const base = '#f4efe2'; g.fillStyle = base; g.fillRect(0, 0, 2048, 1024);
  for (const [y, deck] of [[256, 1], [768, 0]]) { const px = (m) => 1024 + m / (LENGTH / 2) * 1024, py = (m) => y + m * 1004; g.save(); g.beginPath(); g.rect(0, y - 256, 2048, 512); g.clip();
    // Resin tint that fades from the tail up the rails.
    const t = g.createLinearGradient(px(-0.92), 0, px(0.25), 0); t.addColorStop(0, '#0c5c66'); t.addColorStop(0.45, '#1c8a8d'); t.addColorStop(1, 'rgba(120,196,186,0)'); g.fillStyle = t; g.beginPath(); g.moveTo(px(-0.92), y - 256); g.lineTo(px(0.25), y - 256); g.quadraticCurveTo(px(-0.42), y - 60, px(-0.70), y); g.quadraticCurveTo(px(-0.42), y + 60, px(0.25), y + 256); g.lineTo(px(-0.92), y + 256); g.fill();
    // Two bands across the nose.
    for (const [x, w, col] of [[0.44, 0.070, '#ff5a3c'], [0.525, 0.022, '#ffc93d']]) { g.fillStyle = col; g.beginPath(); g.moveTo(px(x), y - 256); g.quadraticCurveTo(px(x + 0.10), y, px(x), y + 256); g.lineTo(px(x + w), y + 256); g.quadraticCurveTo(px(x + w + 0.10), y, px(x + w), y - 256); g.fill(); }
    // The mark: a half sun on three lines of swell.
    const mx = px(deck ? 0.14 : -0.02), k = deck ? 1 : 1.5; g.save(); g.translate(mx, y); g.rotate(-PI / 2); g.scale(k, k); g.fillStyle = '#ff5a3c'; g.beginPath(); g.arc(0, 0, 40, PI, 0); g.fill(); g.strokeStyle = '#0c5c66'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); for (let x = -52 + i * 8; x <= 52 - i * 8; x += 4) { const yy = 13 + i * 15 + 4.5 * sin(x * 0.12 + i); x === -52 + i * 8 ? g.moveTo(x, yy) : g.lineTo(x, yy); } g.stroke(); } g.restore();
    // Stringer, and the shaper's pencil.
    g.fillStyle = '#6e4a26'; g.fillRect(0, y - 2.5, 2048, 5); if (!deck) { g.fillStyle = 'rgba(30,40,46,.75)'; g.font = 'italic 26px Georgia, serif'; g.fillText('6\u20320" \u00d7 18\u00be \u00d7 2\u2153   for good days', px(-0.40), y - 16); } g.restore(); }
  return c;
}
