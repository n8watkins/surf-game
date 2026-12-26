// Everything the sea throws into the air: bursts of whitewater, mist torn off the crest, drops, and the fans a board cuts.
// Each piece is a small picture with depth to it, lit by the sun from its own side, and it fades where it meets something solid.
import { gl, Program, Target, FS_VS, FRAME_GLSL, fullscreen, inTiles, fmtLDR } from './gl.js';
import { SKY_GLSL } from './sky.js';

export const PUFF = 0, MIST = 1, DROPS = 2, FAN = 3;

const ATLAS_FS = `
in vec2 vUV; out vec4 o;
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y); }
float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(0.8,0.6,-0.6,0.8)*p*2.03+3.1; a*=0.53; } return s/0.98; }
float cell(vec2 p){ vec2 i=floor(p),f=p-i; float d=9.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), r=g+0.15+0.7*h2(i+g)-f; d=min(d,dot(r,r)); } return sqrt(d); }
vec2 one(int k,vec2 p){ // density, height
  float r=length(p);
  if(k==0){ vec2 q=p*2.1+vec2(fb(p*2.6),fb(p*2.6+9.0))*1.1; float b=1.0-cell(q*1.25+4.0)*0.9, n=fb(p*5.0+2.0), h=sqrt(max(0.0,1.0-r*r)); float g=cell(p*13.0+q)*1.1, d=h*1.05+b*0.42+(n-0.5)*1.25-0.88, a=smoothstep(0.0,0.75,d); a=max(a,smoothstep(0.42,0.20,g)*smoothstep(-0.34,0.10,d)*0.85); return vec2(a*smoothstep(1.0,0.80,r),h*0.85+b*0.20+n*0.20+(1.0-g)*0.05); }
  if(k==1){ float n=fb(p*2.3+vec2(fb(p*1.7+5.0),fb(p*1.9))*1.6), h=max(0.0,1.0-r); return vec2(pow(h,1.25)*smoothstep(0.22,0.86,n)*1.35,h+n*0.45); }
  if(k==2){ float d=0.0,hh=0.0; for(int i=0;i<46;i++){ vec2 j=h2(vec2(float(i)*3.7+1.0,float(i)*1.3)), j2=h2(vec2(float(i)*5.1,9.0+float(i))); float a=j.x*6.2832, q=pow(j.y,0.7)*0.88, R=0.010+0.042*j2.x*j2.x*j2.x+0.009*j2.y; vec2 c=vec2(cos(a),sin(a))*q; float l=length((p-c)*vec2(1.0,0.8)); float e=smoothstep(R,R*0.55,l); if(e>d){ d=e; hh=sqrt(max(0.0,1.0-l*l/(R*R)))*R*6.0; } } return vec2(d,0.4+hh); }
  vec2 w=vec2(fb(p*2.2+3.0),fb(p*2.2+8.0))-0.5; vec2 q=vec2(p.x+w.x*0.5,p.y+1.0+w.y*0.35); float a=atan(q.x,q.y)*2.3, l=length(q)*0.5; float n=fb(vec2(a*2.6,l*2.6)+11.0), m=fb(vec2(a*7.0,l*7.0)+2.0), b=1.0-cell(vec2(a*6.0,l*9.0)); float s=n*0.52+m*0.34+b*0.24; float d=smoothstep(0.34+0.36*l,0.74+0.34*l,s)*smoothstep(1.0,0.55,l)*smoothstep(1.30,0.55,abs(a))*smoothstep(0.02,0.22,l); return vec2(d*0.85,0.35+s*0.7); }
void main(){ vec2 g=vUV*2.0; ivec2 c=ivec2(floor(g)); int k=c.x+c.y*2; vec2 p=(fract(g)*2.0-1.0)*1.03; vec2 e=vec2(0.012,0.0); vec2 a=one(k,p); float hx=one(k,p+e.xy).y-one(k,p-e.xy).y, hy=one(k,p+e.yx).y-one(k,p-e.yx).y;
  vec2 n=-vec2(hx,hy)/(2.0*e.x)*0.55; n/=sqrt(1.0+dot(n,n)); vec2 ed=smoothstep(1.0,0.97,abs(p)); o=vec4(n*0.5+0.5,a.y*0.6,a.x*ed.x*ed.y); }`;

const VS = FRAME_GLSL + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 vQ; out vec4 vC; out vec3 vP; out vec3 vR; out vec3 vU; flat out float vK;
// a: place, size. b: velocity, opacity. c: which picture, turn, sun, stretch
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; vec3 X=vec3(uView[0].x,uView[1].x,uView[2].x), Y=vec3(uView[0].y,uView[1].y,uView[2].y); vec2 v=vec2(dot(b.xyz,X),dot(b.xyz,Y)); float sp=length(v); float s=sin(c.y), k=cos(c.y); vec2 u=vec2(k,s); float st=1.0;
  if(c.w>0.0){ u=sp>0.05?v/sp:vec2(0,1); u=vec2(u.y,-u.x); st=1.0+min(sp*c.w,3.5); }
  vec3 R=X*u.x+Y*u.y, U=X*-u.y+Y*u.x; vP=a.xyz+(R*q.x+U*q.y*st)*a.w; vQ=(q*0.5+0.5)*0.5+vec2(mod(c.x,2.0),floor(c.x*0.5))*0.5; vK=c.x; vC=vec4(b.w,c.z,a.w,0.0); vR=R; vU=U; gl_Position=uVP*vec4(vP,1.0); }`;
const FS = FRAME_GLSL + SKY_GLSL + `
in vec2 vQ; in vec4 vC; in vec3 vP; in vec3 vR; in vec3 vU; flat in float vK; out vec4 o; uniform sampler2D uAtlas, uDepth, uEnv; uniform vec2 uNF;
float lin(float z){ return 2.0*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.0-1.0)*(uNF.y-uNF.x)); }
void main(){ vec4 t=texture(uAtlas,vQ,-1.2); float al=t.a*vC.x; if(al<0.004) discard; vec3 V=uCam.xyz-vP; float dist=length(V); V/=dist;
  float mine=clamp(dot(uMe.xyz-uCam.xyz,uEye.xyz),1.5,9.0); float z=dot(vP-uCam.xyz,uEye.xyz), d=lin(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r)-z, soft=clamp(vK>1.5&&vK<2.5?0.08:vC.z*0.7,0.04,0.6); al*=clamp(d/soft+(vK>1.5?0.6:0.0),0.0,1.0)*(vK<2.5?smoothstep(0.30*mine,0.92*mine,z):smoothstep(0.35,1.1+vC.z,z)); if(al<0.004) discard;
  vec2 n=t.rg*2.0-1.0; vec3 N=normalize(vR*n.x+vU*n.y+V*sqrt(max(0.05,1.0-dot(n,n)))); vec3 S=uSun.xyz; float wrap=vK<0.5?0.45:0.75, li=clamp((dot(N,S)+wrap)/(1.0+wrap),0.0,1.0), fw=pow(max(dot(-V,S),0.0),5.0);
  vec3 c=uSkyUp.rgb*(0.86+0.24*N.y)*(0.82+0.28*t.b)+uSunCol.rgb*vC.y*(li*(0.72+0.34*t.b)+fw*(vK<0.5?0.6:1.3)*(1.0-0.6*t.a)); c=mix(c,uGlow.rgb*uSkyUp.rgb*1.2,0.10*(1.0-t.b)); if(vK>1.5&&vK<2.5){ vec3 b=textureLod(uEnv,envUV(refract(-V,N,0.75)),4.0).rgb; c=mix(b,c,0.35+0.35*vC.y); al*=0.86; } // a drop is mostly what one sees through it
  vec3 hz=textureLod(uEnv,envUV(normalize(vec3(-V.x,max(-V.y,0.012),-V.z))),2.0).rgb; c=mix(c,hz,1.0-exp(-dist*uSkyHz.w)); c=mix(c,uMist.rgb,uMist.w*(1.0-exp(-dist*0.16))); o=vec4(c*al,al); }`;

export class Spray {
  constructor(quality) {
    const n = this.n = quality === 'low' ? 900 : quality === 'medium' ? 1900 : 3200; this.rate = quality === 'low' ? 0.42 : quality === 'medium' ? 0.75 : 1.15;
    for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 't', 'T', 'r', 'g', 'a', 'k', 'rot', 'w', 'drag', 'fall']) this[k] = new Float32Array(n);
    this.i = 0; this.live = 0; this.out = new Float32Array(n * 12); this.order = new Uint16Array(n); this.key = new Float32Array(n);
    this.atlas = new Target(quality === 'low' ? 512 : 1024, quality === 'low' ? 512 : 1024, { color: [{ ...fmtLDR(), mips: true }] }); this.pa = new Program('atlas', FS_VS, ATLAS_FS); this.prog = new Program('spray', VS, FS);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.out.byteLength, gl.DYNAMIC_DRAW);
    for (let l = 0; l < 3; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, l * 16); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null);
  }
  bake() { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.atlas.bind(); this.pa.use(); inTiles(this.atlas, 2, 2); this.atlas.tex.mipmap(); }
  clear() { this.t.fill(1); this.T.fill(0); }
  // kind, place (x along the crest, from the break), velocity over the ground, radius, seconds, opacity, growth per second, how fast air stops it, weight
  add(kind, x, y, z, vx, vy, vz, r, T, a, grow = 0.6, drag = 0.8, fall = 1) {
    const i = this.i = (this.i + 1) % this.n; this.x[i] = x + this.xb; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.r[i] = r; this.T[i] = T; this.t[i] = 0; this.a[i] = a; this.g[i] = grow; this.k[i] = kind; this.rot[i] = Math.random() * 6.283; this.w[i] = (Math.random() - 0.5) * 1.6; this.drag[i] = drag; this.fall[i] = fall;
  }
  // wind: metres per second out to sea, seen from the wave, which is itself on its way in.
  step(dt, wind) {
    const { x, y, z, vx, vy, vz, t, T, r, g, drag, fall, rot, w } = this;
    for (let i = 0; i < this.n; i++) { if (t[i] >= T[i]) continue; t[i] += dt; const k = Math.min(1, drag[i] * dt); vx[i] -= vx[i] * k; vy[i] -= vy[i] * k * 0.6 + 9.4 * fall[i] * dt; vz[i] += (wind * (1 - fall[i] * 0.55) - vz[i]) * k; x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; r[i] += g[i] * dt; rot[i] += w[i] * dt; if (y[i] < -0.15 && vy[i] < 0) t[i] = T[i]; }
  }
  fill(cam, fwd, sunAt) {
    const { out, order, key, t, T } = this; let n = 0;
    for (let i = 0; i < this.n; i++) { if (t[i] >= T[i]) continue; const z = (this.x[i] - this.xb - cam[0]) * fwd[0] + (this.y[i] - cam[1]) * fwd[1] + (this.z[i] - cam[2]) * fwd[2]; if (z < -this.r[i]) continue; key[i] = -z; order[n++] = i; }
    const o = order.subarray(0, n); o.sort((a, b) => key[a] - key[b]);
    for (let j = 0, q = 0; j < n; j++) { const i = o[j], u = t[i] / T[i], k = this.k[i]; out[q++] = this.x[i] - this.xb; out[q++] = this.y[i]; out[q++] = this.z[i]; out[q++] = this.r[i]; out[q++] = this.vx[i]; out[q++] = this.vy[i]; out[q++] = this.vz[i]; out[q++] = this.a[i] * Math.min(1, u * (k === MIST ? 7 : k === PUFF ? 9 : 16)) * (1 - u) ** (k === PUFF ? 0.8 : 1.15); out[q++] = k; out[q++] = this.rot[i]; out[q++] = sunAt ? sunAt(i) : 1; out[q++] = k === DROPS ? 0.10 : k === FAN ? 0.028 : k === PUFF ? 0.06 : 0; }
    return this.live = n;
  }
  over(st, depth) {
    const n = this.fill(st.cam.pos, st.fwd, st.sunAt); if (!n) return; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.out, 0, n * 12);
    this.prog.use().set({ uAtlas: this.atlas.tex, uDepth: depth, uEnv: st.env, uNF: [0.08, 9000] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
}

// What a breaking wave gives off by itself, every moment.
const R = Math.random, mix = (a, b, t) => a + (b - a) * t;
export function breakSpray(sp, wave, dt, c, windy = 1) {
  const K = wave.K, L = wave.L, H = wave.H, sec = {}, hollow = wave.B > 2.6; let n = sp.rate * dt * 60; const roll = (rate, f) => { let k = n * rate; while (k > 0) { if (k >= 1 || R() < k) f(); k--; } };
  // The lip strikes the water and throws it up in front of itself.
  roll(hollow ? 4.6 : 1.8, () => { const s = mix(hollow ? -4.6 * K : -1.5 * K, -L - 3, R() ** 1.35), q = wave.sec(s, sec); if (q.E < (hollow ? 4.4 : 2.2)) return; const z = hollow ? q.zc + q.Lz * 0.88 : q.zc + q.w * 0.3, p = R(), up = (1.6 + 3.2 * R()) * Math.sqrt(K);
    if (p < 0.40) sp.add(PUFF, s, 0.15 + R() * 0.4 * K, z + (R() - 0.35) * 1.1 * K, (R() - 0.4) * 1.6, up, (R() - 0.25) * 2.4, (0.22 + R() * 0.34) * K, 0.6 + R() * 0.6, 0.30 + 0.28 * R(), 0.85 * K, 0.7, 0.85);
    else if (p < 0.62) sp.add(MIST, s, 0.3 + R() * 0.5 * K, z + (R() - 0.3) * 1.2 * K, (R() - 0.4) * 1.6, up * 0.9, (R() - 0.3) * 2, (0.35 + R() * 0.5) * K, 0.7 + R() * 0.6, 0.15 + 0.14 * R(), 1.0 * K, 1.0, 0.45);
    else sp.add(DROPS, s, 0.3, z + (R() - 0.2) * K, (R() - 0.4) * 2.5, up * 1.35, (R() - 0.2) * 3.4, (0.22 + R() * 0.3) * K, 0.6 + R() * 0.5, 0.85, 0.5, 0.4, 1); });
  // Wind off the land combs mist from the crest and blows it out over the back.
  roll(2.4 * windy, () => { const s = mix(-7 * K, 13 * K, R() ** 1.1), q = wave.sec(s, sec), k = Math.max(0, 1 - Math.abs(s - 1) / (13 * K)), y = q.H * (0.97 + R() * 0.05), z = q.zc - q.w * Math.sin(Math.min(q.E, Math.PI)) * 0.9 - 0.2; if (R() > 0.25 + k) return;
    if (R() < 0.72) sp.add(MIST, s, y, z, 0.6 + R(), 0.5 + R() * 1.5, -1 - R() * 2.5, (0.12 + R() * 0.26) * K, 0.9 + R() * 1.2, 0.14 + 0.26 * k * R(), (0.60 + R() * 0.6) * K, 1.1, 0.10); else sp.add(DROPS, s, y, z, R(), 0.8 + R() * 1.6, -R() * 2, (0.10 + R() * 0.2) * K, 0.5 + R() * 0.5, 0.6 * k, 0.3, 0.7, 0.8); });
  // Beads shaken off the edge of the lip as it falls.
  if (hollow) roll(1.0, () => { const s = mix(3 * K, -5.5 * K, R()), q = wave.sec(s, sec), p = wave.at(s, q.E, q), v = Math.sqrt(Math.max(0, 2 * 9.4 * (q.H - p[1]))); if (q.E < 2.5) return; sp.add(DROPS, s, p[1], p[2] + 0.05, R() * 0.6, -v * 0.75, 1.6 + R() * 1.3, (0.12 + R() * 0.2) * K, 0.35 + R() * 0.35, 0.7, 0.25, 0.3, 1); });
  // The broken part boils along behind.
  roll(hollow ? 2.2 : 2.0, () => { const s = -L - 1 - R() ** 1.4 * 34 * K, q = wave.sec(s, sec), hb = q.H * 0.72, toe = q.zc + q.Lz * 0.88 + 0.8 * K + Math.min(0.2 * (-L - s), 6 * K), a = R() * 1.5708, y = hb * Math.sin(a) ** 0.72, z = toe - 1.75 * hb * (1 - Math.cos(a)); if (q.H < 0.3 * H) return;
    if (R() < 0.8) sp.add(PUFF, s, y, z, 0.5 + R() * 1.5, 0.3 + R() * 2.1, 0.4 + R() * 1.8, (0.24 + R() * 0.40) * K, 0.6 + R() * 0.6, 0.38 + 0.4 * R(), 0.6 * K, 0.8, 0.6); else sp.add(DROPS, s, y + 0.1, z, R() * 1.5, 1.5 + R() * 3, R() * 3, (0.2 + R() * 0.3) * K, 0.6 + R() * 0.4, 0.8, 0.4, 0.4, 1); });
}
