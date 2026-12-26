// Draws the surfer and the board: wet skin, cloth, hair, and a glassed board with its art.
import { gl, Program, Mesh, Tex, FRAME_GLSL } from './gl.js';
import { SKY_GLSL } from './sky.js';
import { buildBody, BONES, J, FRAME } from './body.js';
import { mat4Mul, dot } from './math.js';
import { buildBoard, paintBoard } from './board.js';

const v = (a) => `vec3(${a.map((x) => x.toFixed(5)).join(',')})`;
const SKIN_VS = `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in uvec4 bi; layout(location=3) in vec4 bw; layout(location=4) in vec4 ex; uniform vec4 uB[${BONES.length * 3}];
void rows(out vec4 a,out vec4 b,out vec4 c){ a=vec4(0.0); b=a; c=a; for(int i=0;i<4;i++){ int k=int(bi[i])*3; float w=bw[i]; a+=uB[k]*w; b+=uB[k+1]*w; c+=uB[k+2]*w; } }
vec3 skinned(){ vec4 a,b,c,q=vec4(p,1.0); rows(a,b,c); return vec3(dot(a,q),dot(b,q),dot(c,q)); }
vec3 turned(){ vec4 a,b,c; rows(a,b,c); return normalize(vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n))); }`;
const VS = FRAME_GLSL + SKIN_VS + `centroid out vec3 vP; centroid out vec3 vN; centroid out vec3 vB; centroid out vec4 vE; uniform mat4 uFlip; uniform float uM; void main(){ vP=skinned(); vN=turned(); vB=p; vE=ex; if(uM>0.5){ vec3 q=(uFlip*vec4(vP,1.0)).xyz; vP=q; vN=mat3(uFlip)*vN; } gl_Position=uVP*vec4(vP,1.0); }`;

// Shared by body and board: what light does to a wet, glossy thing on this wave.
export const LIT_GLSL = SKY_GLSL + `
uniform sampler2D uEnv; uniform sampler2DShadow uShadowT; uniform vec4 uFill; // light from the water around: colour and share
float shadowAt(vec3 p,vec3 n){ vec3 q=(uShadowM*vec4(p+n*0.006,1.0)).xyz; if(any(greaterThan(abs(q-0.5),vec3(0.5)))) return 1.0; float e=uWakeWin.z*0.8, s=0.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) s+=texture(uShadowT,q+vec3(float(i)*e,float(j)*e,-0.0010)); return s/9.0; }
vec3 around(vec3 n){ vec3 sky=uSkyUp.rgb*mix(0.35,1.05,n.y*0.5+0.5)+uDeep.rgb*uSkyUp.rgb*2.2*(0.5-0.5*n.y); return mix(sky,uFill.rgb*(0.72+0.28*n.y),uFill.w); }
vec3 gloss(vec3 n,vec3 V,float rough,float f0,float sun,float ao){ float nv=max(dot(n,V),0.0), f=f0+(1.0-f0)*pow(1.0-nv,5.0)*(1.0-rough*0.7); vec3 R=reflect(-V,n); vec3 e=textureLod(uEnv,envUV(R),clamp(rough,0.0,1.0)*7.5).rgb; e=mix(e,uFill.rgb*1.1,uFill.w*0.8); vec3 H=normalize(V+uSun.xyz); float a=max(rough*rough,0.0)+0.002, nh=max(dot(n,H),0.0), d=nh*nh*(a*a-1.0)+1.0, D=a*a/(d*d); float nl=max(dot(n,uSun.xyz),0.0); return e*f*ao+uSunCol.rgb*sun*min(D*0.25,40.0)*(f0+(1.0-f0)*pow(1.0-max(dot(V,H),0.0),5.0))*nl; }
float hsh(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float nz(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 airy(vec3 c,vec3 p){ vec3 V=uCam.xyz-p; float d=length(V); return mix(c,uMist.rgb,uMist.w*(1.0-exp(-d*0.16))); }
`;
const FS = FRAME_GLSL + LIT_GLSL + `
centroid in vec3 vP; centroid in vec3 vN; centroid in vec3 vB; centroid in vec4 vE; out vec4 o; uniform vec4 uWear; uniform vec3 uSkin, uHair, uC1, uC2, uC3, uC4; uniform float uAlpha;
// uWear: 1 vest or 2 wetsuit, wetness. uC1, uC2: shorts. uC3, uC4: vest or suit
void main(){
  vec3 N=normalize(vN), V=normalize(uCam.xyz-vP), alb, P=vB; float ao=clamp(vE.x,0.10,1.0), kind=vE.y, rough=0.42, f0=0.028, sss=0.0, thin=0.0; float L=length(uCam.xyz-vP), fine=smoothstep(9.0,2.5,L);
  vec3 h=P-${v(J.head)}; float X=h.x, ax=abs(X), Y=dot(h,${v(FRAME.HUP)})-0.075, Z=dot(h,${v(FRAME.HFR)})-0.012; vec3 bump=vec3(nz(P*vec3(90.0)),nz(P*vec3(90.0)+17.0),nz(P*vec3(90.0)+41.0))-0.5;
  bool suit=uWear.x>1.5; if(suit&&kind>0.5&&kind<1.5) discard; float past=suit?vE.w:vE.z; float cloth=uWear.x>0.5?smoothstep(0.0012,-0.0012,past):0.0;
  if(kind>0.5&&kind<1.5&&dot(N,V)<0.0) N=-N; // cloth has two sides
  if(kind>1.5){ // hair: dark at the root, bleached at the ends
    float an=atan(X,Y*0.69-Z*0.72+0.012), al=Y*0.72+Z*0.69, s=nz(vec3(an*26.0,al*22.0,4.0))*0.45+nz(vec3(an*90.0,al*26.0,9.0))*0.35+nz(vec3(an*210.0,al*34.0,2.0))*0.2*fine; alb=uHair*(0.30+1.2*s)*(0.75+0.5*smoothstep(0.03,-0.09,al)); rough=0.55; f0=0.035; ao*=0.55+0.6*s; N=normalize(N+vec3(nz(vec3(an*90.0,al*20.0,1.0))-0.5,0.0,nz(vec3(an*90.0,al*20.0,5.0))-0.5)*0.40*fine); }
  else if(kind>0.5&&!suit){ // shorts
    vec3 q=P-${v(J.pelvis)}, pl=vec3(ax,P.y,P.z)-${v(J.hip)}; float y=dot(q,${v(FRAME.UP)}), t=dot(pl,${v(FRAME.TH.t)}), wv=0.006*sin(atan(dot(pl,${v(FRAME.TH.s)}),dot(pl,${v(FRAME.TH.f)}))*5.0); float s1=smoothstep(0.0015,0.0,abs(t-0.236-wv)-0.013), s2=smoothstep(0.0015,0.0,abs(t-0.200-wv)-0.0035); alb=mix(uC1,uC2,max(s1,s2)); float wb=smoothstep(0.030,0.033,y); alb=mix(alb,uC1*0.45,wb); float tie=smoothstep(0.0025,0.0015,abs(ax-0.010-0.10*abs(y-0.048)))*step(0.036,y)*step(0.0,q.z); alb=mix(alb,uC2,tie); alb*=0.88+0.16*nz(P*vec3(420.0,380.0,420.0)); rough=0.58; f0=0.035; N=normalize(N+bump*0.10*fine); }
  else {
    // Skin, warmer where blood is near.
    float pore=nz(P*360.0)*0.5+nz(P*140.0)*0.5; alb=uSkin*(0.93+0.14*pore*fine+0.05*nz(P*22.0)); sss=1.0; rough=0.40-0.12*uWear.y; N=normalize(N+bump*0.09*fine);
    float face=smoothstep(0.10,0.06,length(vec3(X,Y+0.02,Z-0.06))); if(face>0.0||ax<0.12&&Y>-0.14&&Z>0.0&&P.y>1.25){
      alb*=mix(vec3(1.0),vec3(1.10,0.90,0.86),0.6*exp(-pow(length(vec2(ax-0.045,Y+0.030))/0.026,2.0))); alb*=mix(vec3(1.0),vec3(1.10,0.88,0.84),0.5*exp(-pow(length(vec2(X,Y+0.032))/0.014,2.0)));
      float st=smoothstep(-0.035,-0.060,Y)*smoothstep(0.0,0.03,Z+0.02); alb*=1.0-0.20*st*(0.7+0.6*nz(P*900.0)*fine);
      float lip=smoothstep(1.0,0.72,length(vec2(X/0.0245,(Y+0.0668)/0.0125)))*step(0.06,Z); alb=mix(alb,uSkin*vec3(0.92,0.52,0.50),lip*0.75); rough=mix(rough,0.26,lip); alb*=1.0-0.62*exp(-pow((Y+0.0665+0.004*X*X/0.0004*0.1)/0.0016,2.0))*smoothstep(0.024,0.018,ax)*step(0.06,Z);
      float bx=(ax-0.034)/0.0205, br=smoothstep(1.0,0.55,length(vec2(bx,(Y-0.0215+0.0035*bx*bx)/0.0052)))*step(0.03,Z); alb=mix(alb,uHair*0.45,br*0.85);
      vec2 e=vec2(ax-0.0312,Y+0.0050); float ey=length(vec2(e.x/0.0122,(e.y+0.0008)/(e.y>-0.0008?0.0034+0.0007*e.x/0.0122:0.0040))); alb*=1.0-0.75*exp(-pow((length(vec2(e.x/0.0128,(e.y+0.0008)/(e.y>0.0?0.0040:0.0050)))-1.0)/0.13,2.0))*step(-0.0012,e.y)*step(0.05,Z); if(ey<1.25&&Z>0.05){ float in1=smoothstep(1.0,0.86,ey), ir=length(vec2(e.x+0.0004,e.y)); vec3 ec=mix(vec3(0.62,0.58,0.55),vec3(0.10,0.065,0.03),smoothstep(0.0058,0.0050,ir)); ec=mix(ec,vec3(0.004),smoothstep(0.0026,0.0020,ir)); alb=mix(alb*mix(0.35,1.0,smoothstep(0.95,1.25,ey)),ec,in1); rough=mix(rough,0.08,in1); sss*=1.0-in1; } }
    if(cloth>0.0){ vec3 q=P-${v(J.chest)}; float ty=dot(q,${v(FRAME.UP)}), tz=dot(q,${v(FRAME.FR)}); vec3 c=uC3; float edge=smoothstep(-0.010,-0.007,past);
      if(suit){ float arm=smoothstep(0.17,0.19,ax); c=mix(uC3,uC4,arm*0.0+smoothstep(0.004,0.0,abs(ty-0.02-0.10*ax)-0.055)*step(ax,0.17)*0.0); float seam=1.0-smoothstep(0.0010,0.0022,min(abs(ax-0.100-0.25*ty*0.4),abs(ty-0.135+0.18*ax))); c=mix(uC3,uC4,smoothstep(0.133,0.137,ty+0.18*ax*-1.0+0.036*0.0)); c+=seam*0.035; }
      else { c=mix(uC3,uC4,smoothstep(0.128,0.131,ty-0.30*ax+0.03)); float mk=length(vec2(X-0.062,ty-0.075)); float w=smoothstep(0.0016,0.0,abs(ty-0.075-0.008*sin((X-0.062)*170.0))-0.0022)*step(mk,0.030); c=mix(c,vec3(0.85,0.80,0.68),w*step(0.0,tz)); }
      c=mix(c,c*0.62,smoothstep(-0.0065,-0.0050,past)); vec3 f=vec3(nz(P*vec3(34.0,46.0,34.0)),nz(P*vec3(34.0,46.0,34.0)+9.0),nz(P*vec3(34.0,46.0,34.0)+21.0))-0.5; N=normalize(mix(N,normalize(vN+f*(suit?0.16:0.11)),cloth)); alb=mix(alb,c*(0.92+0.16*nz(P*700.0)*fine),cloth); sss*=1.0-cloth; rough=mix(rough,suit?0.46:0.50,cloth); f0=mix(f0,0.035,cloth); }
  }
  float sh=shadowAt(vP,normalize(vN))*uMe.w, nl=dot(N,uSun.xyz); vec3 lit=max(nl,0.0)*vec3(sh); if(sss>0.0){ vec3 w=vec3(0.34,0.13,0.07)*sss; lit=mix(lit,clamp((nl+w)/(1.0+w)/(1.0+w),0.0,1.0)*sh,sss); }
  vec3 amb=around(N)*ao; amb=mix(amb,amb*pow(vec3(ao),vec3(-0.25,0.05,0.10)),sss); // light in the folds of skin comes out red
  float back=pow(1.0-max(dot(N,V),0.0),3.0)*pow(max(dot(-V,uSun.xyz),0.0),2.0); vec3 col=alb*(uSunCol.rgb*lit+amb)+uSunCol.rgb*uMe.w*back*0.22*mix(vec3(1.0),alb*3.0,0.6);
  float wet=uWear.y*smoothstep(0.42,0.75,nz(P*vec3(60.0,38.0,60.0))*0.6+nz(P*vec3(170.0,90.0,170.0))*0.4); col+=gloss(N,V,mix(rough,0.16,wet*(kind>1.5?0.25:0.8)),f0,sh,ao);
  o=vec4(airy(col,vP),uAlpha); }`;
const SHADOW_VS = SKIN_VS + `uniform mat4 uL; void main(){ gl_Position=uL*vec4(skinned(),1.0); }`;
const NONE_FS = `void main(){}`;

const BOARD_VS = FRAME_GLSL + `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 u; uniform mat4 uBoard, uFlip; uniform float uM; out vec3 vP; out vec3 vN; out vec3 vU; out vec3 vL; void main(){ vP=(uBoard*vec4(p,1.0)).xyz; vN=mat3(uBoard)*n; vU=u; vL=p; if(uM>0.5){ vP=(uFlip*vec4(vP,1.0)).xyz; vN=mat3(uFlip)*vN; } gl_Position=uVP*vec4(vP,1.0); }`;
const BOARD_FS = FRAME_GLSL + LIT_GLSL + `
in vec3 vP; in vec3 vN; in vec3 vU; in vec3 vL; out vec4 o; uniform sampler2D uArt; uniform float uAlpha;
// vU: place on the art, z: 0 glass, 1 fin, 2 rubber pad
void main(){ vec3 N=normalize(vN), V=normalize(uCam.xyz-vP); if(dot(N,V)<0.0) N=-N; vec3 a=texture(uArt,vU.xy).rgb; a*=a; float rough=0.10, f0=0.045; float wax=0.0;
  if(vU.z<0.5){ if(vL.y>0.0&&dot(normalize(vN),vec3(0,1,0))>-2.0&&vU.y<0.5){ wax=smoothstep(0.42,0.62,nz(vL*vec3(60.0,1.0,60.0))*0.6+nz(vL*vec3(190.0,1.0,190.0))*0.4)*smoothstep(0.62,0.50,abs(vL.x-0.02))*smoothstep(0.20,0.15,abs(vL.z)); a=mix(a,vec3(0.72,0.70,0.66),wax*0.35); rough=mix(rough,0.55,wax*0.7); } }
  else if(vU.z<1.5){ a=mix(vec3(0.02,0.10,0.12),vec3(0.85,0.12,0.05),smoothstep(0.03,0.0,vL.y+0.10)); rough=0.14; } else { vec2 g=vec2(vL.x*62.0,vL.z*62.0); float gr=abs(fract(g.x+g.y)-0.5)*abs(fract(g.x-g.y)-0.5); a=vec3(0.018,0.022,0.026)*(0.6+5.0*gr); rough=0.6; }
  float sh=shadowAt(vP,N)*uMe.w; vec3 col=a*(uSunCol.rgb*max(dot(N,uSun.xyz),0.0)*sh+around(N))+a*uSunCol.rgb*uMe.w*0.10*max(dot(-V,uSun.xyz),0.0)*step(vU.z,0.5); col+=gloss(N,V,rough,f0,sh,1.0); o=vec4(airy(col,vP),uAlpha); }`;
const BOARD_SVS = `layout(location=0) in vec3 p; uniform mat4 uL, uBoard; void main(){ gl_Position=uL*uBoard*vec4(p,1.0); }`;

// The leash, drawn as a ribbon that always faces the eye and shaded like a cord.
const CORD_VS = FRAME_GLSL + `layout(location=0) in vec4 a; layout(location=1) in vec3 t; out vec3 vP; out float vS; out vec3 vT; void main(){ vec3 V=normalize(uCam.xyz-a.xyz), s=normalize(cross(t,V)); vP=a.xyz+s*a.w*0.0045; vS=a.w; vT=s; gl_Position=uVP*vec4(vP,1.0); }`;
const CORD_FS = FRAME_GLSL + LIT_GLSL + `in vec3 vP; in float vS; in vec3 vT; out vec4 o; void main(){ vec3 V=normalize(uCam.xyz-vP), N=normalize(vT*vS+V*sqrt(max(0.0,1.0-vS*vS))); vec3 c=vec3(0.03,0.04,0.05)*(uSunCol.rgb*uMe.w*max(dot(N,uSun.xyz),0.0)+around(N))+gloss(N,V,0.25,0.05,uMe.w,1.0); o=vec4(airy(c,vP),1.0); }`;

export const LOOKS = {
  vest: { wear: 1, skin: [0.44, 0.255, 0.165], hair: [0.105, 0.052, 0.022], c1: [0.62, 0.105, 0.05], c2: [0.78, 0.66, 0.45], c3: [0.012, 0.075, 0.095], c4: [0.70, 0.60, 0.42] },
  suit: { wear: 2, skin: [0.44, 0.255, 0.165], hair: [0.105, 0.052, 0.022], c1: [0.02, 0.02, 0.022], c2: [0.02, 0.02, 0.022], c3: [0.013, 0.014, 0.016], c4: [0.022, 0.060, 0.066] },
};

export class Surfer {
  constructor(quality) {
    this.q = quality; this.bones = new Float32Array(BONES.length * 12); for (let i = 0; i < BONES.length; i++) this.bones.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * 12); this.board = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); this.flip = new Float32Array(16); this.look = LOOKS.vest; this.wet = 0.7; this.fill = [0, 0, 0, 0]; this.hide = false;
    const D = `#define LOWQ ${quality === 'low' ? 1 : 0}\n`; this.p = new Program('skin', VS, D + FS); this.ps = new Program('skinshadow', SKIN_VS + SHADOW_VS.slice(SKIN_VS.length), NONE_FS); this.pb = new Program('board', BOARD_VS, BOARD_FS); this.pbs = new Program('boardshadow', BOARD_SVS, NONE_FS); this.pc = new Program('cord', CORD_VS, CORD_FS);
  }
  build() {
    const m = buildBody(this.q === 'low' ? 0.72 : this.q === 'medium' ? 0.86 : 1); this.tris = m.idx.length / 3; const nn = new Int8Array(m.nrm.length / 3 * 4); for (let i = 0; i < m.nrm.length / 3; i++) for (let k = 0; k < 3; k++) nn[i * 4 + k] = Math.round(m.nrm[i * 3 + k] * 127);
    this.mesh = new Mesh({ attrs: [{ loc: 0, size: 3, data: m.pos }, { loc: 1, size: 3, type: gl.BYTE, norm: true, stride: 4, data: nn }, { loc: 2, size: 4, int: true, data: m.bi }, { loc: 3, size: 4, type: gl.UNSIGNED_BYTE, norm: true, data: m.bw }, { loc: 4, size: 4, data: m.ex }], index: m.idx });
    const b = buildBoard(); this.bmesh = new Mesh({ attrs: [{ loc: 0, size: 3, data: b.pos }, { loc: 1, size: 3, data: b.nrm }, { loc: 2, size: 3, data: b.uv }], index: b.idx });
    this.art = new Tex({ ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, mips: true, aniso: true, data: paintBoard() });
    this.cn = 28; this.cd = new Float32Array(this.cn * 2 * 7); this.cb = gl.createBuffer(); this.cv = gl.createVertexArray(); gl.bindVertexArray(this.cv); gl.bindBuffer(gl.ARRAY_BUFFER, this.cb); gl.bufferData(gl.ARRAY_BUFFER, this.cd.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); gl.bindVertexArray(null);
  }
  set(P) { const k = this.look; P.use().set({ uB: this.bones, uWear: [k.wear, this.wet, 0, 0], uSkin: k.skin, uHair: k.hair, uC1: k.c1, uC2: k.c2, uC3: k.c3, uC4: k.c4, uEnv: this.env, uShadowT: this.shadowT, uFill: this.fill, uAlpha: 1, uFlip: this.flip, uM: this.m || 0 }); }
  draw() {
    if (this.hide) return; this.m = 0; this.set(this.p); this.mesh.draw(); this.drawBoard();
    if (this.cord && this.cord.length > 3) { const c = this.cord, n = Math.min(this.cn, c.length); let q = 0; for (let i = 0; i < n; i++) { const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; for (const s of [-1, 1]) { this.cd.set([...c[i], s, ...t], q); q += 7; } } gl.bindVertexArray(this.cv); gl.bindBuffer(gl.ARRAY_BUFFER, this.cb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.cd, 0, q); this.pc.use().set({ uEnv: this.env, uShadowT: this.shadowT, uFill: this.fill }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n * 2); }
  }
  drawBoard() { this.pb.use().set({ uBoard: this.board, uArt: this.art, uEnv: this.env, uShadowT: this.shadowT, uFill: this.fill, uAlpha: 1, uFlip: this.flip, uM: this.m || 0 }); this.bmesh.draw(); }
  shadow(L) { if (this.hide) return; this.ps.use().set({ uB: this.bones, uL: L }); this.mesh.draw(); this.pbs.use().set({ uBoard: this.board, uL: L }); this.bmesh.draw(); }
  // The same again, folded over the surface of the water, to be seen in it.
  mirror(vp, me) { if (this.hide) return; const n = me.n, d = -dot(n, me.pos); const F = this.flip; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) F[c * 4 + r] = (r === c ? 1 : 0) - 2 * n[r] * n[c]; for (let r = 0; r < 3; r++) F[12 + r] = -2 * d * n[r]; F[3] = F[7] = F[11] = 0; F[15] = 1; this.m = 1; this.set(this.p); this.mesh.draw(); this.drawBoard(); this.m = 0; }
}
