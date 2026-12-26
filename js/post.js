// From the raw scene to the picture: antialiasing, light shafts, bloom, drops on the lens, film curve, sharpening. After Coldsmoke's.
import { gl, caps, Program, Target, MSTarget, Tex, FS_VS, fullscreen, fmtHDR, fmtLDR, fmtDepth } from './gl.js';

const SHAFT_MASK_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uDepth; uniform vec3 uSunUV; uniform float uAspect;
void main(){ vec2 e=1.0/vec2(textureSize(uDepth,0)); float s=0.0; for(int i=0;i<4;i++) s+=step(0.99999,textureLod(uDepth,vUV+vec2(float(i&1)*4.0-2.0,float(i>>1)*4.0-2.0)*e,0.0).r);
  vec2 d=(vUV-uSunUV.xy)*vec2(uAspect,1.0); o=vec4(s*0.25*exp(-dot(d,d)*3.0)*uSunUV.z); }`;
const SHAFT_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec3 uSunUV; uniform float uLen;
void main(){ vec2 d=(uSunUV.xy-vUV)*uLen/12.0, p=vUV+d*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*0.9; float s=0.0,w=0.0,k=1.0;
  for(int i=0;i<12;i++){ s+=textureLod(uSrc,p,0.0).r*k; w+=k; k*=0.955; p+=d; } o=vec4(s/w); }`;
const DOWN_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform float uFirst;
vec3 s(vec2 q){ return min(textureLod(uSrc,q,0.0).rgb,vec3(200.0)); }
float k(vec3 c){ return 1.0/(1.0+max(c.r,max(c.g,c.b))); }
void main(){ vec2 e=1.0/vec2(textureSize(uSrc,0));
  vec3 a=s(vUV+e*vec2(-1,-1)),b=s(vUV+e*vec2(1,-1)),c=s(vUV+e*vec2(-1,1)),d=s(vUV+e*vec2(1,1)),m=s(vUV);
  if(uFirst>0.0){ a*=uFirst; b*=uFirst; c*=uFirst; d*=uFirst; m*=uFirst; float wa=k(a),wb=k(b),wc=k(c),wd=k(d),wm=k(m)*2.0; vec3 r=(a*wa+b*wb+c*wc+d*wd+m*wm)/(wa+wb+wc+wd+wm); o=vec4(r*r/(r+0.9)+max(r-1.3,0.0)*0.35,1.0); return; }
  vec3 f=s(vUV+e*vec2(-2,0)),g=s(vUV+e*vec2(2,0)),h=s(vUV+e*vec2(0,-2)),i=s(vUV+e*vec2(0,2)); o=vec4((a+b+c+d)*0.125+m*0.25+(f+g+h+i)*0.0625,1.0); }`;
const UP_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform float uK;
void main(){ vec2 e=1.0/vec2(textureSize(uSrc,0)); vec3 c=textureLod(uSrc,vUV,0.0).rgb*4.0;
  c+=(textureLod(uSrc,vUV+e*vec2(-1,0),0.0).rgb+textureLod(uSrc,vUV+e*vec2(1,0),0.0).rgb+textureLod(uSrc,vUV+e*vec2(0,-1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(0,1),0.0).rgb)*2.0;
  c+=textureLod(uSrc,vUV+e*vec2(-1,-1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(1,-1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(-1,1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(1,1),0.0).rgb; o=vec4(c/16.0*uK,1.0); }`;

// Drops on the lens: each bends the picture like a small bead of glass.
const DROP_VS = `
layout(location=0) in vec4 a; layout(location=1) in float b; uniform float uAspect; out vec2 vQ; out float vA;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; vQ=q; vA=b; vec2 p=a.xy+q*vec2(a.z,a.z*a.w)*vec2(1.0/uAspect,1.0); gl_Position=vec4(p,0.0,1.0); }`;
const DROP_FS = `in vec2 vQ; in float vA; out vec4 o; void main(){ float r=dot(vQ,vQ); if(r>1.0) discard; float h=sqrt(1.0-r), k=vA*smoothstep(1.0,0.72,r); o=vec4(vQ*k*0.5+0.5,h*k,k); }`;

const FINAL_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uHDR, uBloom, uShaft, uLens; uniform vec4 uGrade; uniform vec4 uFX; uniform vec3 uTint, uShaftC; uniform float uExp, uAspect;
// uGrade: slope, power, saturation, vignette. uFX: white flash, fade to black, drops on the lens, clock
vec3 curve(vec3 x){ vec3 x2=x*x,x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232; }
vec3 agx(vec3 v){
  v=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104)*v;
  v=clamp((log2(max(v,1e-6))+12.47393)/16.5,0.0,1.0); v=curve(v); v=pow(max(v*uGrade.x,0.0),vec3(uGrade.y)); float l=dot(v,vec3(0.2126,0.7152,0.0722)); v=mix(vec3(l),v,uGrade.z);
  return mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116)*v; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
void main(){ vec2 uv=vUV, cc=vUV-0.5; float bead=0.0;
  if(uFX.z>0.0){ vec4 d=texture(uLens,vUV); bead=d.a; uv-=(d.rg-0.5)*d.a*vec2(0.16/uAspect,0.16); uv=clamp(uv,0.001,0.999); }
  vec3 c=texture(uHDR,uv).rgb*uExp; if(bead>0.01){ vec3 b=vec3(0.0); for(int i=0;i<4;i++) b+=texture(uHDR,uv+vec2(float(i&1)-0.5,float(i>>1)-0.5)*0.012).rgb; c=mix(c,b*0.25*uExp*1.06,min(bead,1.0)*0.85); }
  c=c*0.95+texture(uBloom,vUV).rgb*0.10; c+=texture(uShaft,vUV).r*uShaftC;
  c*=uTint; c*=1.0-uGrade.w*pow(dot(cc,cc)*2.0,1.3); c=agx(c); c=mix(c,vec3(1.0),uFX.x); c*=1.0-uFX.y;
  c+=(ign(gl_FragCoord.xy+fract(uFX.w)*61.0)-0.5)/110.0; o=vec4(clamp(c,0.0,1.0),1.0); }`;

const PRESENT_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform float uSharp, uAA;
float L(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
void main(){ vec2 e=1.0/vec2(textureSize(uSrc,0)); vec3 m=textureLod(uSrc,vUV,0.0).rgb;
  vec3 n=textureLod(uSrc,vUV+vec2(0,-e.y),0.0).rgb,s=textureLod(uSrc,vUV+vec2(0,e.y),0.0).rgb,w=textureLod(uSrc,vUV+vec2(-e.x,0),0.0).rgb,a=textureLod(uSrc,vUV+vec2(e.x,0),0.0).rgb;
  if(uAA>0.5){ float lm=L(m),ln=L(n),ls=L(s),lw=L(w),la=L(a),hi=max(lm,max(max(ln,ls),max(lw,la))),lo=min(lm,min(min(ln,ls),min(lw,la)));
    if(hi-lo>max(0.035,hi*0.11)){ vec2 d=vec2(-(ln-ls),lw-la); float k=1.0/(min(abs(d.x),abs(d.y))+0.02); d=clamp(d*k,-6.0,6.0)*e;
      vec3 A=0.5*(textureLod(uSrc,vUV+d*(1.0/3.0-0.5),0.0).rgb+textureLod(uSrc,vUV+d*(2.0/3.0-0.5),0.0).rgb), B=A*0.5+0.25*(textureLod(uSrc,vUV-d*0.5,0.0).rgb+textureLod(uSrc,vUV+d*0.5,0.0).rgb); float lb=L(B); m=(lb<lo||lb>hi)?A:B; } }
  vec3 mn=min(m,min(min(n,s),min(w,a))),mx=max(m,max(max(n,s),max(w,a))); vec3 k=sqrt(clamp(min(mn,1.0-mx)/max(mx,1e-4),0.0,1.0))*-mix(0.0,0.2,uSharp);
  o=vec4(clamp((m+(n+s+w+a)*k)/(1.0+4.0*k),0.0,1.0),1.0); }`;

export class Post {
  constructor(quality) {
    this.p = { mask: new Program('shaftmask', FS_VS, SHAFT_MASK_FS), shaft: new Program('shaft', FS_VS, SHAFT_FS), down: new Program('down', FS_VS, DOWN_FS), up: new Program('up', FS_VS, UP_FS), fin: new Program('final', FS_VS, FINAL_FS), present: new Program('present', FS_VS, PRESENT_FS), drop: new Program('lens', DROP_VS, DROP_FS) };
    // A phone's dots are small enough for the cheaper way of smoothing edges.
    this.samples = quality === 'low' || (quality === 'medium' && matchMedia('(hover: none) and (pointer: coarse)').matches) ? 0 : Math.min(4, caps.maxSamples);
    this.lens = new Target(384, 216); this.beads = []; this.bd = new Float32Array(48 * 5); this.bb = gl.createBuffer(); this.bv = gl.createVertexArray();
    gl.bindVertexArray(this.bv); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb); gl.bufferData(gl.ARRAY_BUFFER, this.bd.byteLength, gl.DYNAMIC_DRAW);
    for (const [l, n, o] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 20, o); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null);
  }
  resize(w, h) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h)); if (this.w === w && this.h === h) return; this.free(); this.w = w; this.h = h;
    this.scene = new Target(w, h, { color: [fmtHDR()], depth: fmtDepth() });
    if (this.samples > 1) { this.ms = new MSTarget(w, h, this.samples); if (!this.ms.ok) { this.ms.free(); this.ms = null; } }
    // The same colours without the depth, so that spray can read how far away things are while it is drawn over them.
    this.over = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.over); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.scene.tex.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.ldr = new Target(w, h, { color: [fmtLDR()] }); this.sm = [0, 1].map(() => new Target(w >> 2, h >> 2, { color: [{ ifmt: gl.R8, fmt: gl.RED, type: gl.UNSIGNED_BYTE }] })); this.mips = [];
    for (let i = 1; i <= 6 && Math.min(w, h) >> i >= 8; i++) this.mips.push(new Target(w >> i, h >> i, { color: [fmtHDR()] }));
  }
  begin() { (this.ms || this.scene).bind(); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  resolve() { if (this.ms) this.ms.resolve(this.scene); gl.bindFramebuffer(gl.FRAMEBUFFER, this.over); gl.viewport(0, 0, this.w, this.h); }
  // Wet the lens with n drops.
  splash(n, big = 1) { for (let i = 0; i < n && this.beads.length < 48; i++) this.beads.push({ x: Math.random() * 2 - 1, y: Math.random() * 2.1 - 0.9, r: (0.012 + Math.random() ** 3 * 0.075) * big, t: 0, T: 0.7 + Math.random() * 1.9, v: 0.02 + Math.random() * 0.16, s: 1 + Math.random() * 0.35 }); }
  drops(dt) {
    let n = 0; this.beads = this.beads.filter((b) => { b.t += dt; b.y -= b.v * dt * (0.4 + b.t); return b.t < b.T; });
    for (const b of this.beads) { this.bd.set([b.x, b.y, b.r, b.s, Math.min(1, b.t * 14) * Math.min(1, (b.T - b.t) * 1.8)], n * 5); n++; } this.wet = n; if (!n) return;
    this.lens.bind(); gl.clearColor(0.5, 0.5, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindVertexArray(this.bv); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bd, 0, n * 5);
    this.p.drop.use().set({ uAspect: this.w / this.h }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  finish({ exposure, grade, tint, sunUV, shaftC, flash = 0, fade = 0, clock = 0, dt = 0.016, outW, outH, sharp = 0.4, fb = null }) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); const { mask, shaft, down, up, fin, present } = this.p, S = this.sm, M = this.mips;
    this.drops(dt); gl.disable(gl.BLEND); S[0].bind();
    if (sunUV[2] > 0.001) { mask.use().set({ uDepth: this.scene.depth, uSunUV: sunUV, uAspect: this.w / this.h }); fullscreen(); S[1].bind(); shaft.use().set({ uSrc: S[0].tex, uSunUV: sunUV, uLen: 0.72 }); fullscreen(); S[0].bind(); shaft.set({ uSrc: S[1].tex, uLen: 0.16 }); fullscreen(); }
    else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    down.use(); for (let i = 0; i < M.length; i++) { M[i].bind(); down.set({ uSrc: i ? M[i - 1].tex : this.scene.tex, uFirst: i ? 0 : exposure }); fullscreen(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); up.use(); for (let i = M.length - 1; i > 0; i--) { M[i - 1].bind(); up.set({ uSrc: M[i].tex, uK: 0.92 }); fullscreen(); } gl.disable(gl.BLEND);
    this.ldr.bind(); fin.use().set({ uHDR: this.scene.tex, uBloom: M[0].tex, uShaft: S[0].tex, uLens: this.lens.tex, uGrade: grade, uFX: [flash, fade, this.wet, clock], uTint: tint, uShaftC: shaftC, uExp: exposure, uAspect: this.w / this.h }); fullscreen();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, outW, outH); present.use().set({ uSrc: this.ldr.tex, uSharp: sharp, uAA: this.ms ? 0 : 1 }); fullscreen();
  }
  free() { for (const k of ['scene', 'ms', 'ldr']) if (this[k]) { this[k].free(); this[k] = null; } for (const t of [...(this.sm || []), ...(this.mips || [])]) t.free(); if (this.over) gl.deleteFramebuffer(this.over); this.over = null; this.sm = this.mips = null; this.w = 0; }
}
