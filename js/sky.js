// The sky: sunlight scattered through real air, and clouds with depth. All of it is slow to work out, so it is done
// once for each break and kept as a picture of the whole dome. A smaller copy, with the sea in its lower half, is what the water mirrors.
import { gl, caps, Program, Target, FS_VS, fullscreen, inTiles, fmtHDR } from './gl.js';
import { norm } from './math.js';

const { exp, sqrt, max, abs, PI } = Math;

// Where a direction lies on the pictures. Rows crowd towards the horizon, where the eye looks for detail.
export const SKY_GLSL = `
vec2 skyUV(vec3 d){ return vec2(atan(d.z,d.x)*0.15915494+0.5, sqrt(max(d.y,0.0))); }
vec2 envUV(vec3 d){ return vec2(atan(d.z,d.x)*0.15915494+0.5, 0.5+0.5*sign(d.y)*sqrt(abs(d.y))); }
`;

const AIR_GLSL = `
const float RE=6360e3, RA=6440e3; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6), BO=vec3(0.65e-6,1.881e-6,0.085e-6);
uniform vec3 uS; uniform float uMie, uI0;
vec2 sph(vec3 o, vec3 d, float r){ float b=dot(o,d), h=b*b-dot(o,o)+r*r; if(h<0.0) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 depthTo(vec3 p, vec3 d){ float s=sph(p,d,RA).y/8.0; vec3 a=vec3(0.0); for(int i=0;i<8;i++){ float h=length(p+d*s*(float(i)+0.5))-RE; a+=vec3(exp(-h/8e3),exp(-h/1.2e3),max(0.0,1.0-abs(h-25e3)/15e3))*s; } return a; }
vec3 through(vec3 a){ return exp(-(BR*a.x+uMie*1.11*a.y+BO*a.z)); }
`;

const AIR_FS = AIR_GLSL + `
in vec2 vUV; out vec4 o;
void main(){
  float az=(vUV.x-0.5)*6.2831853, y=vUV.y*vUV.y, c=sqrt(max(1.0-y*y,0.0)); vec3 rd=normalize(vec3(cos(az)*c,y+0.0004,sin(az)*c));
  vec3 p0=vec3(0.0,RE+30.0,0.0); float t=sph(p0,rd,RA).y; vec3 a=vec3(0.0),R=vec3(0.0),M=vec3(0.0);
  for(int i=0;i<40;i++){ float u=(float(i)+0.5)/40.0, ds=t*2.0*u/40.0; vec3 p=p0+rd*t*u*u; float h=length(p)-RE;
    vec3 d=vec3(exp(-h/8e3),exp(-h/1.2e3),max(0.0,1.0-abs(h-25e3)/15e3))*ds; a+=d*0.5; vec3 l=through(a+depthTo(p,uS)); a+=d*0.5; R+=l*d.x; M+=l*d.y; }
  float mu=dot(rd,uS), pr=0.0597*(1.0+mu*mu), g=0.76, pm=0.1194*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(1.0+g*g-2.0*g*mu,1.5));
  o=vec4((R*BR*(pr+0.035)+M*uMie*(pm+0.03))*uI0,1.0); }`;

const CLOUD_FS = AIR_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uAir; uniform vec4 uC; uniform vec4 uC2; uniform vec3 uSunHi, uAmb; uniform float uSeed;
// uC: how much of the sky is covered, base, thickness, size. uC2: high thin cloud, bank of fog on the horizon, drift, softness
float h31(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
const mat3 RM=mat3(0.0,0.8,0.6,-0.8,0.36,-0.48,-0.6,-0.48,0.64);
float dens(vec3 p, bool fine){
  float k=(p.y-uC.y)/uC.z; if(k<0.0||k>1.0) return 0.0;
  vec3 q=vec3(p.x,p.y*1.5,p.z)/uC.w+uSeed; float big=n3(q*0.31+5.0);
  float f=n3(q)*0.5; q=RM*q*2.03; f+=n3(q)*0.26; q=RM*q*2.05; f+=n3(q)*0.13;
  if(fine){ q=RM*q*2.1; f+=n3(q)*0.068; q=RM*q*2.2; f+=(0.5-abs(n3(q)-0.5))*0.055; q=RM*q*2.2; f+=(0.5-abs(n3(q)-0.5))*0.028; }
  // Flat at the bottom, heaped at the top.
  float shape=smoothstep(0.0,0.10,k)*mix(1.0,smoothstep(1.0,0.15,k),0.85);
  return clamp((f+0.34*(big-0.5)-mix(0.72,0.34,uC.x)-0.26*k*k)*shape*(8.0-3.5*uC2.w),0.0,1.0); }
float hg(float m,float g){ return 0.0796*(1.0-g*g)/pow(1.0+g*g-2.0*g*m,1.5); }
void main(){
  float az=(vUV.x-0.5)*6.2831853, y=vUV.y*vUV.y, c=sqrt(max(1.0-y*y,0.0)); vec3 rd=vec3(cos(az)*c,y,sin(az)*c);
  vec3 air=texture(uAir,vUV).rgb, col=air; float mu=dot(rd,uS);
  // Ice clouds, very high: streaks combed by the wind.
  if(uC2.x>0.0 && y>0.004){ vec2 p=rd.xz*(7500.0/(y+0.045)); vec2 w=vec2(n3(vec3(p/5200.0,1.0)),n3(vec3(p/5200.0,7.0)))-0.5; vec2 q=mat2(0.86,0.5,-0.5,0.86)*p+w*1500.0; vec3 s=vec3(q.x/11000.0,q.y/2600.0,3.0+uSeed);
    float f=n3(s)*0.5+n3(s*vec3(2.1,2.4,1.0)+3.0)*0.27+n3(s*vec3(4.3,5.6,1.0)+9.0)*0.14+n3(s*vec3(9.0,12.0,1.0))*0.08;
    float a=smoothstep(0.78-0.40*uC2.x,1.10-0.34*uC2.x,f)*0.62*smoothstep(0.004,0.10,y); col=mix(col,uSunHi*(0.16+2.6*hg(mu,0.72)+0.5*hg(mu,-0.2))+uAmb*0.55+air*0.35,a); }
  if(uC.x>0.0 && y>0.0008){
    vec3 p0=vec3(0.0,RE,0.0); float t0=sph(p0,rd,RE+uC.y).y, t1=sph(p0,rd,RE+uC.y+uC.z).y, len=min(t1-t0,16000.0); const int N=64; float ds=len/float(N), T=1.0; vec3 L=vec3(0.0); float dist=0.0,wt=0.0;
    float j=h31(vec3(gl_FragCoord.xy,3.0)); float ph=mix(hg(mu,0.62),hg(mu,-0.25),0.35)*1.0+0.045;
    for(int i=0;i<N;i++){ float t=t0+(float(i)+j)*ds; vec3 w=rd*t; vec3 p=vec3(w.x,length(p0+w)-RE,w.z); float d=dens(p,true);
      if(d>0.004){ float e=d*0.024*ds; float od=0.0, st=uC.z*0.055; vec3 l=p; for(int k=0;k<5;k++){ l+=uS*st; od+=dens(l,k<2)*st; st*=1.75; }
        float k=clamp((p.y-uC.y)/uC.z,0.0,1.0), be=exp(-od*0.020), be2=exp(-od*0.0036)*0.42; vec3 s=uSunHi*(max(be,be2)*ph*9.6*(1.0-0.45*exp(-d*9.0)))+uAmb*(0.95+0.75*k);
        float a=1.0-exp(-e); L+=T*a*s; dist+=T*a*t; wt+=T*a; T*=1.0-a; if(T<0.01) break; } }
    if(wt>0.001){ dist/=wt; vec3 k=exp(-dist*vec3(1.05e-5,1.5e-5,2.5e-5)*(1.0+uMie*3.0e4)); L=L*k+air*(1.0-k)*(1.0-T); col=col*T+L; } }
  // A low bank of fog far out, as on cold coasts.
  if(uC2.y>0.0){ float e=asin(y), n=n3(vec3(az*5.0,e*30.0,uSeed))*0.6+n3(vec3(az*17.0,e*90.0,4.0))*0.3; float a=smoothstep(0.085,0.0,e-0.045*n*uC2.y)*uC2.y; col=mix(col,uAmb*0.62+uSunHi*(0.10+1.1*hg(mu,0.7))+air*0.25,a*0.85); }
  o=vec4(max(col,vec3(0.0)),1.0); }`;

// What the water mirrors: the dome above, and below it the sea as it looks from low down, so that a wave can mirror the water in front of it.
const ENV_FS = SKY_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uSkyT, uLand; uniform vec3 uSea, uS, uSunC;
void main(){ float az=(vUV.x-0.5)*6.2831853, k=vUV.y*2.0-1.0, y=sign(k)*k*k, c=sqrt(max(1.0-y*y,0.0)); vec3 d=vec3(cos(az)*c,y,sin(az)*c); vec3 s;
  if(y>=0.0){ s=vec3(0.0); for(int i=0;i<4;i++) s+=textureLod(uSkyT,skyUV(d)+vec2(float(i&1)-0.5,float(i>>1)-0.5)*vec2(0.0006,0.0012),0.0).rgb*0.25; vec4 l=textureLod(uLand,vec2(vUV.x,0.5),0.0); s=mix(s,l.rgb,smoothstep(l.a+0.006,l.a-0.006,y)); s+=uSunC*0.0*dot(d,uS); }
  else { float f=0.02+0.98*pow(1.0-min(-y*1.6+0.10,1.0),5.0); vec3 r=textureLod(uSkyT,skyUV(normalize(vec3(d.x,-y+0.12,d.z))),0.0).rgb; s=mix(uSea,r,f); }
  o=vec4(min(s,vec3(60.0)),1.0); }`;

// What is left of sunlight after its way down through the air.
const RE = 6360e3, RA = 6440e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], BO = [0.65e-6, 1.881e-6, 0.085e-6];
export function sunThrough(s, mie, alt = 10) {
  const p = [0, RE + alt, 0], b = p[1] * s[1], t = -b + sqrt(b * b - p[1] * p[1] + RA * RA), n = 40; let r = 0, m = 0, z = 0;
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, q = t * u * u, ds = (t * 2 * u) / n, h = Math.hypot(s[0] * q, p[1] + s[1] * q, s[2] * q) - RE; r += exp(-h / 8e3) * ds; m += exp(-h / 1.2e3) * ds; z += max(0, 1 - abs(h - 25e3) / 15e3) * ds; }
  return BR.map((k, i) => exp(-(k * r + mie * 1.11 * m + BO[i] * z)));
}

export class Sky {
  constructor(quality) {
    this.q = quality;
    this.air = new Program('air', FS_VS, AIR_FS); this.cloud = new Program('cloud', FS_VS, CLOUD_FS); this.envP = new Program('env', FS_VS, ENV_FS);
    const wrap = gl.REPEAT, F = () => ({ ...fmtHDR(), wrap });
    this.airT = new Target(256, 128, { color: [F()] });
    const W = quality === 'high' ? Math.min(6144, gl.getParameter(gl.MAX_TEXTURE_SIZE)) : quality === 'medium' ? 4096 : 2048;
    this.dome = new Target(W, W / 6, { color: [F()] });
    this.env = new Target(1024, 512, { color: [{ ...F(), mips: true }] });
  }
  get tex() { return this.dome.tex; }
  // look: { sun, mie, light, cloud: { cover, base, deep, size, high, fog, soft, seed }, sea }
  bake(look, land, lit) {
    const S = norm(look.sun), I0 = 20;
    for (const p of [this.airT, this.dome, this.env]) for (const t of p.color) { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    this.airT.bind(); this.air.use().set({ uS: S, uMie: look.mie, uI0: I0 }); fullscreen();
    const T = sunThrough(S, look.mie), hi = sunThrough(S, look.mie, 1500), k = (I0 / PI) * (look.light || 1);
    const sun = T.map((c) => c * k), c = look.cloud || {};
    // Daylight on the clouds from the blue above them.
    const amb = this.mean(this.airT, 0.45);
    this.dome.bind();
    this.cloud.use().set({ uAir: this.airT.tex, uS: S, uMie: look.mie, uI0: I0, uC: [c.cover ?? 0.4, c.base ?? 1100, c.deep ?? 900, c.size ?? 1500], uC2: [c.high ?? 0.3, c.fog ?? 0, 0, c.soft ?? 0.3], uSunHi: hi.map((v) => (v * I0) / PI), uAmb: amb, uSeed: c.seed ?? 3 });
    inTiles(this.dome, 8, 4);
    const up = this.mean(this.dome, 0.5), hz = this.mean(this.dome, 0.0, 0.32); lit?.({ S, sun, up, hz }); gl.disable(gl.DEPTH_TEST);
    this.env.bind();
    this.envP.use().set({ uSkyT: this.dome.tex, uLand: land, uSea: look.sea, uS: S, uSunC: sun }); fullscreen();
    this.env.tex.mipmap();
    return { S, sun, up, hz };
  }
  // Average colour of a band of the dome, weighted the way a level card would collect it.
  mean(t, lo = 0, hi = 1) {
    if (!this.small) { this.small = new Target(32, 16, { color: [{ ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE }] }); this.copy = new Program('mean', FS_VS, `in vec2 vUV; out vec4 o; uniform sampler2D uT; void main(){ vec3 s=vec3(0.0); for(int j=0;j<4;j++) for(int i=0;i<8;i++) s+=textureLod(uT,vUV+(vec2(i,j)+0.5)/vec2(256.0,64.0)-vec2(0.5/32.0,0.5/16.0),0.0).rgb; s/=32.0; float m=max(max(s.r,s.g),max(s.b,0.02)); float e=ceil(log2(m)*8.0)/8.0; o=vec4(s/exp2(e),(e+8.0)/16.0); }`); }
    const S = this.small; S.bind(); this.copy.use().set({ uT: t.tex }); fullscreen();
    const px = new Uint8Array(32 * 16 * 4); gl.readPixels(0, 0, 32, 16, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const a = [0, 0, 0]; let w = 0;
    for (let j = 0; j < 16; j++) { const v = (j + 0.5) / 16; if (v < lo || v > hi) continue; const y = v * v, k = (lo === 0 && hi < 1 ? 1 : y) * 2 * v; // d(solid angle) = dy
      for (let i = 0; i < 32; i++) { const o = (j * 32 + i) * 4, e = 2 ** ((px[o + 3] / 255) * 16 - 8); for (let c = 0; c < 3; c++) a[c] += (px[o + c] / 255) * e * k; w += k; } }
    return a.map((v) => v / w);
  }
}
