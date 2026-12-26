// Company: dolphins that come by now and then, leaping along in front of the wave or riding inside it, and birds overhead.
// They look after themselves. Nobody can run into them: a pod that finds the surfer in its way stays under.
import { gl, Program, Mesh, Target, FRAME_GLSL, fmtLDR } from './gl.js';
import { SKY_GLSL } from './sky.js';
import { smin, curve, surfaceNets, simplify } from './sdf.js';
import { DROPS, PUFF, MIST } from './spray.js';
import { clamp, smooth, lerp } from './math.js';

const { sin, cos, abs, max, min, hypot, exp, random, PI, atan2 } = Math;

// ---- sculpting ---------------------------------------------------------------------------------------------------
// Nose at +x. How thick the body is from tail to beak, where its middle runs, and how much wider or narrower than tall it is.
const RAD = curve([[-1.16, 0.016], [-1.02, 0.034], [-0.85, 0.062], [-0.60, 0.115], [-0.30, 0.180], [0, 0.220], [0.30, 0.222], [0.55, 0.196], [0.74, 0.156], [0.87, 0.112], [0.94, 0.070], [1.0, 0.046], [1.10, 0.037], [1.17, 0.016]]);
const MID = curve([[-1.16, 0.030], [-0.60, 0.020], [0, 0], [0.55, -0.004], [0.85, -0.016], [0.96, -0.044], [1.17, -0.056]]);
const WIDE = curve([[-1.16, 0.60], [-0.8, 0.62], [-0.3, 0.88], [0.2, 0.96], [0.7, 0.92], [0.95, 1.15], [1.17, 1.25]]);
const blade = (d, z, t) => { const e = abs(z) - t; return max(d, e); };
function dolphin(x, y, z) {
  const cx = clamp(x, -1.16, 1.17), r = RAD(cx), my = MID(cx), q = abs(z); let d = (hypot(y - my, z / WIDE(cx)) - r) * 0.84; const over = abs(x - cx); if (over > 0) d = hypot(max(d, 0), over);
  // The fin on the back, swept like a wave.
  const h = y - my - r + 0.025; if (h > -0.06 && x > -0.5 && x < 0.25) { const le = 0.055 - 0.95 * h - 1.3 * h * h, te = -0.215 + 0.50 * h - 4.2 * h * h; d = smin(d, blade(max((te - x) * 0.85, (x - le) * 0.72, h - 0.225, -h - 0.04), z, 0.019 * (1 - h * 3.2)), 0.045); }
  // Flippers, out and back.
  if (x > 0.05 && x < 0.62 && y < 0.05 && q > 0.05) { const px = x - 0.49, py = y + 0.105, pz = q - 0.135, t = px * -0.710 + py * -0.410 + pz * 0.572, n = py * 0.814 + pz * 0.582, u = px * 0.705 + (py * -0.413 + pz * 0.577) * 1.0 + 0.55 * t * t; d = smin(d, max((abs(u) - 0.064 * (1 - (max(t, 0) / 0.40) ** 1.7)) * 0.8, abs(n) - 0.017 * (1 - max(t, 0) / 0.5), t - 0.35, -t - 0.03), 0.04); }
  // Flukes, flat on the water where a fish has them upright.
  if (x < -0.88) { const le = -0.985 - 0.42 * q - 1.15 * q * q, te = -1.190 - 0.02 * q - 1.05 * q * q + 0.055 * exp(-((q / 0.035) ** 2)); d = smin(d, blade(max((x - le) * 0.8, (te - x) * 0.85, q - 0.30), y - my, 0.017 * (1 - q * 2.3)), 0.030); }
  return d;
}

const VS = FRAME_GLSL + `layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform vec4 uAt, uBend; out vec3 vP; out vec3 vN; out vec3 vL;
// uAt: place, pitch. uBend: arch of the back, beat of the tail, size, heading
void main(){ float x=p.x, f=clamp((0.45-x)/1.6,0.0,1.0), y=-0.5*uBend.x*x*x+uBend.y*0.42*f*f, sl=-uBend.x*x-uBend.y*0.525*f, c=1.0/sqrt(1.0+sl*sl), s=sl*c; vec3 q=vec3(x-p.y*s,y+p.y*c,p.z), m=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);
  float C=cos(uAt.w), S=sin(uAt.w); q.xy=vec2(q.x*C-q.y*S,q.x*S+q.y*C); m.xy=vec2(m.x*C-m.y*S,m.x*S+m.y*C); C=cos(uBend.w); S=sin(uBend.w); q.xz=vec2(q.x*C-q.z*S,q.x*S+q.z*C); m.xz=vec2(m.x*C-m.z*S,m.x*S+m.z*C); vP=uAt.xyz+q*uBend.z; vN=m; vL=p; gl_Position=uVP*vec4(vP,1.0); }`;
const FS = FRAME_GLSL + SKY_GLSL + `in vec3 vP; in vec3 vN; in vec3 vL; out vec4 o; uniform sampler2D uEnv;
void main(){ vec3 N=normalize(vN), V=uCam.xyz-vP; float d=length(V); V/=d; if(dot(N,V)<0.0) N=-N; vec3 L=vL; float up=(L.y+0.03+0.05*sin(L.x*2.6+0.6))/0.17; vec3 c=mix(vec3(0.42,0.43,0.43),vec3(0.135,0.155,0.175),smoothstep(-0.75,-0.05,up)); c=mix(c,vec3(0.030,0.038,0.046),smoothstep(0.10,0.75,up)); if(abs(L.x-0.1)<2.0&&L.y>0.24||L.x<-0.98||(abs(L.z)>0.19&&L.y<-0.08)) c=vec3(0.034,0.042,0.050);
  c*=1.0-0.9*smoothstep(0.022,0.014,length(vec2(L.x-0.800,(L.y-0.004)*1.3))); c*=1.0-0.6*smoothstep(0.006,0.002,abs(L.y+0.064+0.10*(1.0-L.x)*step(L.x,1.0)*0.18))*step(0.84,L.x);
  float nl=max(dot(N,uSun.xyz),0.0), nv=max(dot(N,V),0.0); vec3 col=c*(uSunCol.rgb*nl+uSkyUp.rgb*(0.60+0.40*N.y)+uDeep.rgb*uSkyUp.rgb*2.0*(0.5-0.5*N.y)); vec3 R=reflect(-V,N); col+=textureLod(uEnv,envUV(R),1.6).rgb*(0.035+0.965*pow(1.0-nv,5.0)*0.8); vec3 H=normalize(V+uSun.xyz); col+=uSunCol.rgb*nl*pow(max(dot(N,H),0.0),240.0)*2.4;
  vec3 hz=textureLod(uEnv,envUV(normalize(vec3(-V.x,max(-V.y,0.012),-V.z))),2.0).rgb; col=mix(col,hz,1.0-exp(-d*uSkyHz.w)); col=mix(col,uMist.rgb,uMist.w*(1.0-exp(-d*0.16))); o=vec4(col,1.0); }`;
// A dolphin from the side as a small picture: the sea uses it to show the ones that swim inside the wave.
const SIDE_VS = `layout(location=0) in vec3 p; void main(){ gl_Position=vec4(p.x/1.35,(p.y+0.32*p.z)/0.675,0.0,1.0); }`, SIDE_FS = `out vec4 o; void main(){ o=vec4(1.0); }`;

// Frigatebirds: long bent wings, a forked tail, hardly ever a beat.
const BIRD_VS = FRAME_GLSL + `layout(location=0) in vec3 p; uniform vec4 uAt, uFly; out vec3 vP; out float vY; void main(){ float w=abs(p.z), a=uFly.x*w, k=uFly.y; vec3 q=vec3(p.x,p.y+0.16*sin(min(w,0.45)*3.4)+a*w*0.55,p.z*(1.0-0.10*abs(a))); q.yz=vec2(q.y*cos(k)-q.z*sin(k),q.y*sin(k)+q.z*cos(k)); float C=cos(uFly.z),S=sin(uFly.z); q.xz=vec2(q.x*C-q.z*S,q.x*S+q.z*C); vP=uAt.xyz+q*uAt.w; vY=w; gl_Position=uVP*vec4(vP,1.0); }`;
const BIRD_FS = FRAME_GLSL + SKY_GLSL + `in vec3 vP; in float vY; out vec4 o; uniform sampler2D uEnv; void main(){ vec3 V=vP-uCam.xyz; float d=length(V); V/=d; vec3 c=vec3(0.018,0.018,0.02)*(uSkyUp.rgb*2.0+uSunCol.rgb*0.4); vec3 hz=textureLod(uEnv,envUV(normalize(vec3(V.x,max(V.y,0.012),V.z))),2.0).rgb; o=vec4(mix(c,hz,1.0-exp(-d*(uSkyHz.w*1.5+0.0012))),1.0); }`;

export class Life {
  constructor(quality) { this.q = quality; this.p = new Program('dolphin', VS, FS); this.ps = new Program('side', SIDE_VS, SIDE_FS); this.pb = new Program('bird', BIRD_VS, BIRD_FS); this.swim = new Float32Array(12); this.clear(); }
  build() {
    const h = this.q === 'low' ? 0.019 : 0.0135; let m = surfaceNets(dolphin, [-1.30, -0.36, -0.42], [1.22, 0.48, 0.42], h, 1.5); m = simplify(m, h * 0.09, h * 7, 6); this.tris = m.idx.length / 3; this.mesh = new Mesh({ attrs: [{ loc: 0, size: 3, data: new Float32Array(m.pos) }, { loc: 1, size: 3, data: new Float32Array(m.nrm) }], index: new Uint32Array(m.idx) });
    this.side = new Target(256, 128, { color: [{ ...fmtLDR(), mips: true }] }); this.side.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.ps.use(); this.mesh.draw(); this.side.tex.mipmap();
    const W = [[0, 0.16, -0.10], [0.25, 0.17, -0.05], [0.55, 0.10, -0.06], [0.90, -0.04, -0.13], [1.20, -0.22, -0.23]], p = [], ix = []; for (const s of [-1, 1]) W.forEach(([z, a, b], i) => { p.push(a, 0, z * s, b, 0, z * s); if (i) { const o = p.length / 3; ix.push(o - 4, o - 2, o - 3, o - 3, o - 2, o - 1); } }); const o = p.length / 3; p.push(0.42, -0.02, 0, 0.10, 0.03, 0.05, 0.10, 0.03, -0.05, -0.32, 0, 0.02, -0.32, 0, -0.02, -0.72, 0, 0.13, -0.72, 0, -0.13); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 3, o + 6); this.bird = new Mesh({ attrs: [{ loc: 0, size: 3, data: new Float32Array(p) }], index: new Uint32Array(ix) });
  }
  clear(wait = 5) { this.wait = wait; this.pod = []; this.guests = null; this.swim.fill(0); this.birds = Array.from({ length: 5 }, (_, i) => ({ x: 30 + i * 19 + random() * 16, y: 13 + random() * 15, z: 20 + random() * 60, a: random() * 6, v: 5 + random() * 3, k: random() * 6, s: 0.95 + random() * 0.35 })); this.seen = 0; }
  // Bring a pod now: 'leap' in front of the wave or 'ride' inside it.
  call(how, ride) {
    const w = ride.wave, R = ride.R, n = 2 + (random() * 3 | 0), s0 = max(R.s, 4) + 12 + random() * 6, size = 0.95 + random() * 0.12;
    if (how === 'ride') { this.guests = { t: 0, T: 9 + random() * 4, s: clamp(R.s + 9, 7 * w.K, 13 * w.K), l: Array.from({ length: min(3, n) }, (_, i) => ({ s: i * 2.7 + random() * 0.8, y: 0.34 + 0.13 * i + random() * 0.08, p: random() * 6 })) }; this.seen++; return; }
    const z0 = w.sec(s0).zc + 5.5 + random() * 4; for (let i = 0; i < n; i++) this.pod.push({ x: w.xb + s0 - i * 2.4 - random() * 1.2, z: z0 + (i % 2) * 1.9 + random() * 0.7, t: -0.4 - i * 0.24 - random() * 0.12, T: 1.12 + random() * 0.16, j: 0, n: 3 + (random() * 2 | 0), k: size * (0.92 + random() * 0.16), wet: 0, y: -2, a: 0 }); this.seen++;
  }
  step(dt, ride, sp, hear) {
    const w = ride.wave, R = ride.R, v = R.vb + 1.2; if (!this.pod.length && !this.guests && (this.wait -= dt) < 0) { this.call(w.H > 2.4 && random() < 0.45 && this.seen ? 'ride' : 'leap', ride); this.wait = 11 + random() * 13; }
    this.pod = this.pod.filter((d) => {
      d.t += dt; d.x += v * dt; const u = d.t / d.T, g = 9.4, s = d.x - w.xb; d.y = d.t < -0.35 || u > 1.5 ? -3 : g * 0.5 * d.t * (d.T - d.t) - 0.10; d.a = atan2(g * (d.T * 0.5 - d.t), 7.6); d.arch = 0.34 * smooth(-0.1, 0.35, u) * smooth(1.25, 0.8, u);
      const splash = (n, up) => { for (let i = 0; i < n * sp.rate; i++) sp.add(random() < 0.55 ? DROPS : random() < 0.6 ? PUFF : MIST, s + (random() - 0.5) * 0.9, 0.1, d.z + (random() - 0.5) * 0.7, v * 0.4 + (random() - 0.5) * 2, up * (0.4 + random()), (random() - 0.5) * 2, 0.10 + random() * 0.22, 0.4 + random() * 0.5, 0.55, 0.7, 0.8, 1); };
      if (d.t > 0 && !(d.wet & 1)) { d.wet |= 1; splash(9, 1.7); if (d.j === 0 && d.k) hear?.('dolphin', { s }); } if (u > 0.96 && !(d.wet & 2)) { d.wet |= 2; splash(16, 2.4); }
      if (d.t > d.T + 0.65) { d.j++; const near = hypot(d.x + v * 0.6 - w.xb - R.s, d.z - w.at(R.s, R.p)[2]) < 7.5; if (d.j >= d.n || near) return false; d.t = -0.12 - random() * 0.15; d.T = 1.05 + random() * 0.25; d.wet = 0; } return true; });
    const S = this.swim; S.fill(0); const q = this.guests; if (q) { q.t += dt; q.s += (clamp(R.s + 9.5, 6 * w.K, 14 * w.K) - q.s) * dt * 0.4; const a = smooth(0, 1.4, q.t) * smooth(q.T, q.T - 1.4, q.t); q.l.forEach((d, i) => { const s = q.s + d.s + 0.5 * sin(q.t * 0.9 + d.p), c = w.sec(s), y = c.H * (d.y + 0.07 * sin(q.t * 1.3 + d.p)); S.set([s, y, 0.16 * cos(q.t * 1.3 + d.p) - 0.04, a * smooth(R.s - 1, R.s + 3, s)], i * 4); }); if (q.t > q.T) this.guests = null; }
    for (const b of this.birds) { b.x += (b.v - 0) * dt; b.k += dt; b.a += dt; const s = b.x - w.xb; if (s < -40) b.x += 170 + random() * 30; if (s > 190) b.x -= 200; }
  }
  draw(st) {
    const w = st.wave; if (this.pod.length) { this.p.use().set({ uEnv: st.env }); for (const d of this.pod) { if (d.y < -0.9) continue; this.p.set({ uAt: [d.x - w.xb, d.y, d.z, d.a], uBend: [d.arch, 0.5 * sin(d.t * 13 + d.k * 9) * smooth(0.5, -0.2, d.t / d.T) + 0.10 * sin(d.t * 5), d.k, -0.05] }); this.mesh.draw(); } }
    this.pb.use().set({ uEnv: st.env }); for (const b of this.birds) { const flap = 0.30 + 0.75 * sin(b.k * 7) * smooth(0.55, 0.95, sin(b.k * 0.5)); this.pb.set({ uAt: [b.x - w.xb, b.y + sin(b.a * 0.4) * 1.5, b.z + sin(b.a * 0.23) * 6, b.s], uFly: [flap, 0.25 * sin(b.a * 0.3), 0.25 * cos(b.a * 0.23), 0] }); this.bird.draw(); }
  }
}
