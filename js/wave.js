// The shape of the wave. It stands still and the world moves past it: x runs along the crest, 0 where it breaks and
// + ahead of the break; y is up from the trough; z is towards the shore. A cut across it at any x is one curve: flat water,
// then a face that bends up from the trough (theta 0) through a vertical wall (90 degrees) to a ceiling (180), and past that
// the lip, which falls the way thrown water does. How far that curve goes, E(x), is what makes a shoulder, a wall or a barrel.
//
// The shader and the ride have to agree about all of this, so everything here exists twice. Change one, change both.

const { sin, cos, min, max, sqrt, acos, PI, abs } = Math;
export const FALL = 1.9; // radians past the ceiling at which the lip meets the trough
const ss = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export const WAVE_GLSL = `
const float PI=3.14159265;
float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.0,1.0); return t*t*(3.0-2.0*t); }
struct Sec { float E,H,kap,rho,r,w,zc,T,Lz; };
float Ef(float s){ float xw=s+uFlow.x; s=(s+uShape.w*(0.8*sin(xw*0.037)+1.1*sin(xw*0.0131+1.3)))/uWave.w;
  return 0.5585+0.7854*ss(55.0,8.0,s)+0.5236*ss(14.0,1.0,s)+uWave.z*ss(3.5,-6.0,s); }
float Hf(float s){ float xw=s+uFlow.x; return uWave.x*(1.0+uShape.w*(0.035*sin(xw*0.043)+0.022*sin(xw*0.097+1.0)))*(0.35+0.65*ss(60.0,4.0,s/uWave.w))*(1.0-0.28*ss(-uWave.y+1.0,-uWave.y-6.0,s))*ss(-190.0,-80.0,s)*ss(210.0,110.0,s); }
Sec sec(float s){ Sec c; c.E=Ef(s); c.H=Hf(s)+0.0001; float Em=min(c.E,PI), hh=c.H/uWave.x; c.kap=ss(2.2,3.0,c.E); c.T=uShape.z*c.H;
  c.rho=mix(mix(2.2,0.42,ss(26.0,1.0,s/uWave.w))*uWave.w*hh,c.T*0.5,c.kap); c.r=c.H/(1.0-cos(Em))-c.rho; c.w=c.r*mix(1.0,uShape.x,ss(1.5,3.0,c.E));
  c.zc=c.w*sin(min(c.E,1.5707963)); c.Lz=uShape.y*c.w; return c; }
// Points of the curve as (y, z), and which way is out of it.
vec2 faceAt(Sec c,float th){ if(th<=PI) return vec2(c.r*(1.0-cos(th)),c.zc-c.w*sin(th)); float k=(th-PI)/${FALL.toFixed(2)}; return vec2(2.0*c.r*(1.0-k*k),c.zc+c.Lz*k*(1.0-0.12*k)); }
vec2 faceOut(Sec c,float th){ vec2 t; if(th<=PI) t=vec2(c.r*sin(th),-c.w*cos(th)); else { float k=(th-PI)/${FALL.toFixed(2)}; t=vec2(-4.0*c.r*k,c.Lz*(1.0-0.24*k)); } return normalize(vec2(t.y,-t.x)); }
// Metres the water has run to get here, slower the higher it climbs: patterns on it bunch up under the crest.
float runAt(Sec c,float th){ float e=1.0-cos(min(c.E,PI)); return -c.zc+c.w*th+0.8*c.r*(1.5*th-2.0*sin(th)+0.25*sin(2.0*th))/(e*e); }
`;

export class Wave {
  // b: { H, L, B, ratio, reach, lip, vary }
  constructor(b) { Object.assign(this, { H: 4, L: 12, B: 3.17, ratio: 1.2, reach: 1.45, lip: 0.13, vary: 1 }, b); this.K = this.H / 4; this.xb = 0; this.o = {}; }
  E(s) {
    const xw = s + this.xb; s = (s + this.vary * (0.8 * sin(xw * 0.037) + 1.1 * sin(xw * 0.0131 + 1.3))) / this.K;
    return 0.5585 + 0.7854 * ss(55, 8, s) + 0.5236 * ss(14, 1, s) + this.B * ss(3.5, -6, s);
  }
  h(s) {
    const xw = s + this.xb;
    return this.H * (1 + this.vary * (0.035 * sin(xw * 0.043) + 0.022 * sin(xw * 0.097 + 1))) * (0.35 + 0.65 * ss(60, 4, s / this.K)) * (1 - 0.28 * ss(-this.L + 1, -this.L - 6, s)) * ss(-190, -80, s) * ss(210, 110, s);
  }
  sec(s, c = {}) {
    c.E = this.E(s); c.H = this.h(s) + 1e-4; const Em = min(c.E, PI), hh = c.H / this.H;
    c.kap = ss(2.2, 3, c.E); c.T = this.lip * c.H;
    c.rho = mix(mix(2.2, 0.42, ss(26, 1, s / this.K)) * this.K * hh, c.T * 0.5, c.kap);
    c.r = c.H / (1 - cos(Em)) - c.rho; c.w = c.r * mix(1, this.ratio, ss(1.5, 3, c.E));
    c.zc = c.w * sin(min(c.E, PI / 2)); c.Lz = this.reach * c.w; return c;
  }
  // p: angle up the face, or, below zero, metres out on the flat in front of it.
  at(s, p, c = this.sec(s, this.o)) {
    if (p < 0) return [s, 0, c.zc - p];
    if (p <= PI) return [s, c.r * (1 - cos(p)), c.zc - c.w * sin(p)];
    const k = (p - PI) / FALL; return [s, 2 * c.r * (1 - k * k), c.zc + c.Lz * k * (1 - 0.12 * k)];
  }
  angleOf(c, y) { return acos(max(-1, min(1, 1 - y / c.r))); }
  run(c, p) { if (p < 0) return -c.zc + p; const e = 1 - cos(min(c.E, PI)); return -c.zc + c.w * p + (0.8 * c.r * (1.5 * p - 2 * sin(p) + 0.25 * sin(2 * p))) / (e * e); }
  // Highest angle one can ride to: the crest of a shoulder, just past the vertical under a lip, and lower where a roof leaves less room to stand.
  top(c) { return min(c.E * 0.985, mix(1.92, 1.30, ss(2.15, 2.8, c.E))); }
  // How much of the direct sun reaches a point on or near the wave: 1 in the open, 0 behind the lip.
  sunAt(p, S) {
    const c = this.sec(p[0], this.o2 || (this.o2 = {})), oz = (p[2] - c.zc) / c.w, oy = (p[1] - c.r) / c.r, dz = S[2] / c.w, dy = S[1] / c.r;
    const a = dz * dz + dy * dy + 1e-5, b = oz * dz + oy * dy, k = oz * oz + oy * oy - 1, h = b * b - a * k;
    if (h < 0) return 1;
    const t = (-b + sqrt(h)) / a; if (t < 0.05) return 1;
    const qz = oz + dz * t, qy = oy + dy * t; let th = Math.atan2(-qz, -qy); if (th < 0) th += 2 * PI;
    let E = this.E(p[0] + S[0] * t); E = mix(E, 6.6, ss(4.2, 4.9, E)); return ss(E - 0.15, E + 0.15, th);
  }
}
