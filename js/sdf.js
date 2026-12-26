// Signed distance fields and the mesher that turns them into triangles. From Coldsmoke.
// A field is just f(x, y, z) -> metres, negative inside.
const { abs, sqrt, min, max, ceil } = Math;

// ---- shaping ----------------------------------------------------------------
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
export const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const bump = (x, c, w) => { const t = (x - c) / w; return t * t >= 1 ? 0 : (1 - t * t) * (1 - t * t); };

export function ellipsoid(x, y, z, a, b, c) {
  const k0 = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
  const k1 = sqrt((x / (a * a)) ** 2 + (y / (b * b)) ** 2 + (z / (c * c)) ** 2);
  return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
}
export function box(x, y, z, a, b, c, r = 0) {
  const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r;
  const ox = max(qx, 0), oy = max(qy, 0), oz = max(qz, 0);
  return sqrt(ox * ox + oy * oy + oz * oz) + min(max(qx, qy, qz), 0) - r;
}
// Tapered capsule from a (radius ra) to b (radius rb).
export function cone(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  let h = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  const dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
  return sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * h;
}

// Smooth curve through [x, value] keys (monotone cubic, so silhouettes never overshoot), tabulated for speed.
export function curve(keys, n = 256) {
  const m = keys.length, x0 = keys[0][0], x1 = keys[m - 1][0];
  const s = [], tan = [];
  for (let i = 0; i < m - 1; i++) s.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 0; i < m; i++) {
    const a = s[max(i - 1, 0)], b = s[min(i, m - 2)];
    tan.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  const T = new Float32Array(n + 2);
  for (let i = 0, k = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    while (k < m - 2 && x > keys[k + 1][0]) k++;
    const w = keys[k + 1][0] - keys[k][0], t = (x - keys[k][0]) / w, t2 = t * t, t3 = t2 * t;
    T[i] = (2 * t3 - 3 * t2 + 1) * keys[k][1] + (t3 - 2 * t2 + t) * w * tan[k] + (3 * t2 - 2 * t3) * keys[k + 1][1] + (t3 - t2) * w * tan[k + 1];
  }
  T[n + 1] = T[n];
  const sc = n / (x1 - x0);
  return (x) => { let t = (x - x0) * sc; t = t < 0 ? 0 : t > n ? n : t; const i = t | 0; return T[i] + (T[i + 1] - T[i]) * (t - i); };
}

// Unit gradient by four taps on a tetrahedron. Returns the mean of the taps, which is the distance itself.
const G = [0, 0, 0];
export function gradient(f, x, y, z, e, out = G) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  const gx = a - b - c + d, gy = c + d - a - b, gz = b + d - a - c;
  const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
  out[3] = l / (4 * e); // slope, 1 for a true distance field
  return (a + b + c + d) * 0.25;
}

// ---- surface nets --------------------------------------------------------------
// One vertex per cell that the surface crosses, one quad per crossed edge. The box is walked in blocks of
// 4^3 cells and a block is only sampled when the distance at its centre says the surface may be near.
const BLOCK = 4;

export function surfaceNets(f, lo, hi, h, slack = 1.3) {
  const bx = ceil((hi[0] - lo[0]) / (h * BLOCK)), by = ceil((hi[1] - lo[1]) / (h * BLOCK)), bz = ceil((hi[2] - lo[2]) / (h * BLOCK));
  const nx = bx * BLOCK + 1, ny = by * BLOCK + 1, nz = bz * BLOCK + 1;
  const sy = nx, sz = nx * ny;
  const F = new Float32Array(nx * ny * nz).fill(NaN);
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const half = h * BLOCK * 0.5, reach = half * 1.7321 * slack + h * 0.5;
  const pos = [], nrm = [], cells = [];

  for (let c = 0; c < bz; c++) for (let b = 0; b < by; b++) for (let a = 0; a < bx; a++) {
    const cx = lo[0] + (a * 2 + 1) * half, cy = lo[1] + (b * 2 + 1) * half, cz = lo[2] + (c * 2 + 1) * half;
    if (abs(f(cx, cy, cz)) > reach) continue;
    const i0 = a * BLOCK, j0 = b * BLOCK, k0 = c * BLOCK;
    for (let k = k0; k <= k0 + BLOCK; k++) for (let j = j0; j <= j0 + BLOCK; j++) for (let o = i0 + j * sy + k * sz, end = o + BLOCK; o <= end; o++) {
      if (F[o] === F[o]) continue;
      const d = F[o] = f(lo[0] + (o - end + i0 + BLOCK) * h, lo[1] + j * h, lo[2] + k * h);
      // Far from the surface only the sign matters, and it cannot change for this many samples.
      for (let n = ((abs(d) / (slack * h)) | 0) - 1; n > 0 && o < end; n--) if (F[++o] !== F[o]) F[o] = d;
    }
    for (let k = k0; k < k0 + BLOCK; k++) for (let j = j0; j < j0 + BLOCK; j++) for (let i = i0; i < i0 + BLOCK; i++) {
      const o = i + j * sy + k * sz;
      const v0 = F[o], v1 = F[o + 1], v2 = F[o + sy], v3 = F[o + sy + 1];
      const v4 = F[o + sz], v5 = F[o + sz + 1], v6 = F[o + sz + sy], v7 = F[o + sz + sy + 1];
      const inside = (v0 < 0) + (v1 < 0) + (v2 < 0) + (v3 < 0) + (v4 < 0) + (v5 < 0) + (v6 < 0) + (v7 < 0);
      if (inside === 0 || inside === 8) continue;
      let x = 0, y = 0, z = 0, n = 0;
      if (v0 < 0 !== v1 < 0) { x += v0 / (v0 - v1); n++; }
      if (v2 < 0 !== v3 < 0) { x += v2 / (v2 - v3); y++; n++; }
      if (v4 < 0 !== v5 < 0) { x += v4 / (v4 - v5); z++; n++; }
      if (v6 < 0 !== v7 < 0) { x += v6 / (v6 - v7); y++; z++; n++; }
      if (v0 < 0 !== v2 < 0) { y += v0 / (v0 - v2); n++; }
      if (v1 < 0 !== v3 < 0) { x++; y += v1 / (v1 - v3); n++; }
      if (v4 < 0 !== v6 < 0) { y += v4 / (v4 - v6); z++; n++; }
      if (v5 < 0 !== v7 < 0) { x++; y += v5 / (v5 - v7); z++; n++; }
      if (v0 < 0 !== v4 < 0) { z += v0 / (v0 - v4); n++; }
      if (v1 < 0 !== v5 < 0) { x++; z += v1 / (v1 - v5); n++; }
      if (v2 < 0 !== v6 < 0) { y++; z += v2 / (v2 - v6); n++; }
      if (v3 < 0 !== v7 < 0) { x++; y++; z += v3 / (v3 - v7); n++; }
      id[o] = pos.length / 3;
      cells.push(o);
      pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
      x = v1 + v3 + v5 + v7 - v0 - v2 - v4 - v6; y = v2 + v3 + v6 + v7 - v0 - v1 - v4 - v5; z = v4 + v5 + v6 + v7 - v0 - v1 - v2 - v3;
      n = 1 / (sqrt(x * x + y * y + z * z) || 1); nrm.push(x * n, y * n, z * n); // close enough to slide along
    }
  }

  // Quads around every edge that changes sign, wound to face outward.
  const quads = [];
  const quad = (a, b, c, d, flip) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) flip ? quads.push(a, d, c, b) : quads.push(a, b, c, d); };
  for (const o of cells) {
    const s = F[o] < 0;
    if (s !== F[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
    if (s !== F[o + sy] < 0) quad(id[o - sz - 1], id[o - 1], id[o], id[o - sz], !s);
    if (s !== F[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !s);
  }

  // Even out the quads by sliding vertices along the surface, then drop them exactly onto it.
  const nv = pos.length / 3, g = [0, 0, 0, 1], P = new Float32Array(pos), N = new Float32Array(nrm), A = new Float32Array(nv * 4), e = h * 0.22;
  for (let q = 0; q < quads.length; q += 4) for (let k = 0; k < 4; k++) {
    const a = quads[q + k], b = quads[q + ((k + 1) & 3)], ao = a * 4, bo = b * 4, ap = a * 3, bp = b * 3;
    A[ao] += P[bp]; A[ao + 1] += P[bp + 1]; A[ao + 2] += P[bp + 2]; A[ao + 3]++;
    A[bo] += P[ap]; A[bo + 1] += P[ap + 1]; A[bo + 2] += P[ap + 2]; A[bo + 3]++;
  }
  for (let i = 0; i < nv; i++) {
    const o = i * 3, w = A[i * 4 + 3];
    if (w) {
      const dx = A[i * 4] / w - P[o], dy = A[i * 4 + 1] / w - P[o + 1], dz = A[i * 4 + 2] / w - P[o + 2], t = dx * N[o] + dy * N[o + 1] + dz * N[o + 2];
      P[o] += (dx - N[o] * t) * 0.7; P[o + 1] += (dy - N[o + 1] * t) * 0.7; P[o + 2] += (dz - N[o + 2] * t) * 0.7;
    }
    const m = max(-h, min(h, gradient(f, P[o], P[o + 1], P[o + 2], e, g) / max(g[3], 0.35)));
    for (let k = 0; k < 3; k++) { P[o + k] -= g[k] * m; N[o + k] = g[k]; }
  }

  // Split each quad along the diagonal whose normals agree best, which follows creases.
  const idx = [];
  const agree = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q], b = quads[q + 1], c = quads[q + 2], d = quads[q + 3];
    if (agree(a, c) >= agree(b, d)) idx.push(a, b, c, a, c, d); else idx.push(b, c, d, b, d, a);
  }
  return { pos: P, nrm: N, idx };
}

// Thin out vertices wherever the surface is flat enough that nobody will miss them. A vertex goes when its whole
// ring lies within `tol` of its tangent plane; folds keep every vertex they need. Survivors do not move, so they stay
// exactly on the surface with exact normals. pin(x, y, z) tells where to leave everything as it is.
export function simplify({ pos, nrm, idx }, tol, maxEdge, passes = 5, pin = null) {
  const nv = pos.length / 3, nt = idx.length / 3, tri = Int32Array.from(idx), alive = new Uint8Array(nt).fill(1), maxE2 = maxEdge * maxEdge;
  const start = new Int32Array(nv + 1), fill = new Int32Array(nv + 1), list = new Int32Array(nt * 3), lock = new Uint8Array(nv), cost = new Float32Array(nv);
  const held = pin && Uint8Array.from({ length: nv }, (_, i) => (pin(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) ? 1 : 0));
  const STEPS = 32, bin = new Int32Array(STEPS + 1), order = new Int32Array(nv), ring = [], far = [];
  const d2 = (a, b) => { a *= 3; b *= 3; const x = pos[a] - pos[b], y = pos[a + 1] - pos[b + 1], z = pos[a + 2] - pos[b + 2]; return x * x + y * y + z * z; };
  // True when the triangle agrees with the surface normal at its corners, is no sliver and has no edge too long.
  const good = (a, b, c) => {
    a *= 3; b *= 3; c *= 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const u = ux * ux + uy * uy + uz * uz, v = vx * vx + vy * vy + vz * vz, w = (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2, long = u > v ? (u > w ? u : w) : v > w ? v : w;
    if (long > maxE2) return false;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z), least = 0.55 * l;
    return l > 0.22 * long && x * nrm[a] + y * nrm[a + 1] + z * nrm[a + 2] > least && x * nrm[b] + y * nrm[b + 1] + z * nrm[b + 2] > least && x * nrm[c] + y * nrm[c + 1] + z * nrm[c + 2] > least;
  };
  for (let pass = 0; pass < passes; pass++) {
    start.fill(0); cost.fill(0); lock.fill(0); bin.fill(0);
    for (let o = 0, t = 0; t < nt; t++, o += 3) if (alive[t]) { start[tri[o] + 1]++; start[tri[o + 1] + 1]++; start[tri[o + 2] + 1]++; }
    for (let i = 0; i < nv; i++) start[i + 1] += start[i];
    fill.set(start);
    for (let o = 0, t = 0; t < nt; t++, o += 3) if (alive[t]) for (let k = 0; k < 3; k++) {
      const a = tri[o + k], b = tri[o + (k === 2 ? 0 : k + 1)], A = a * 3, C = b * 3;
      list[fill[a]++] = t;
      const dx = pos[C] - pos[A], dy = pos[C + 1] - pos[A + 1], dz = pos[C + 2] - pos[A + 2];
      const e = max(abs(nrm[A] * dx + nrm[A + 1] * dy + nrm[A + 2] * dz), abs(nrm[C] * dx + nrm[C + 1] * dy + nrm[C + 2] * dz)); // how far the arc between them bulges
      if (e > cost[a]) cost[a] = e;
      if (e > cost[b]) cost[b] = e;
    }
    // Flattest first.
    const step = (i) => (start[i + 1] > start[i] && cost[i] < tol && !(held && held[i]) ? ((cost[i] / tol) * STEPS) | 0 : -1);
    for (let i = 0; i < nv; i++) bin[step(i) + 1]++;
    bin[0] = 0; for (let i = 1; i <= STEPS; i++) bin[i] += bin[i - 1];
    const many = bin[STEPS]; for (let i = 0; i < nv; i++) { const q = step(i); if (q >= 0) order[bin[q]++] = i; }
    let removed = 0;
    for (let n = 0; n < many; n++) {
      const v = order[n], s0 = start[v], s1 = start[v + 1];
      if (lock[v]) continue;
      ring.length = far.length = 0;
      for (let q = s0; q < s1; q++) { const t = list[q] * 3, a = tri[t] === v ? tri[t + 1] : tri[t + 1] === v ? tri[t + 2] : tri[t]; ring.push(a); far.push(lock[a] ? Infinity : d2(v, a)); }
      let best = -1;
      for (;;) { // fold v into the nearest neighbour that leaves a sound surface
        let k = -1, near = Infinity; for (let i = 0; i < far.length; i++) if (far[i] < near) { near = far[i]; k = i; }
        if (k < 0) break;
        far[k] = Infinity; const a = ring[k]; let shared = 0, ok = true;
        for (let r = s0; ok && r < s1; r++) {
          const o = list[r] * 3, i = tri[o] === v ? 0 : tri[o + 1] === v ? 1 : 2, b = tri[o + ((i + 1) % 3)], c = tri[o + ((i + 2) % 3)];
          if (b === a || c === a) shared++; else ok = good(a, b, c);
        }
        if (ok && shared === 2) { best = a; break; }
      }
      if (best < 0) continue;
      for (let r = s0; r < s1; r++) {
        const o = list[r] * 3; lock[tri[o]] = lock[tri[o + 1]] = lock[tri[o + 2]] = 1;
        if (tri[o] === best || tri[o + 1] === best || tri[o + 2] === best) alive[list[r]] = 0;
        else for (let k = 0; k < 3; k++) if (tri[o + k] === v) tri[o + k] = best;
      }
      removed++;
    }
    if (removed < nv * 0.01) break;
  }
  return { pos, nrm, idx: tri.filter((_, i) => alive[(i / 3) | 0]) };
}
