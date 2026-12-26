// The sea: its mesh, the two pictures of ripples and foam that it is painted with, and the light in it.
import { gl, caps, Program, Target, Mesh, Tex, FS_VS, FRAME_GLSL, fullscreen, inTiles, fmtHDR, fmtLDR } from './gl.js';
import { WAVE_GLSL } from './wave.js';
import { SKY_GLSL } from './sky.js';

// Ripples: a few dozen small waves that fit the tile exactly. Slopes in xy, height in z.
const RIPPLE_FS = `
in vec2 vUV; out vec4 o;
float h1(float n){ return fract(sin(n*127.1+3.7)*43758.5453); }
void main(){ vec3 s=vec3(0.0); float e=0.0;
  for(int i=0;i<64;i++){ float f=float(i), k=2.0+34.0*pow((f+0.5)/64.0,1.7), a=(h1(f)-0.5)*(f<14.0?2.2:4.6)+1.5708; vec2 K=floor(vec2(cos(a),sin(a))*k+0.5); float l=max(length(K),1.0);
    float ph=6.2831853*(dot(K,vUV)+h1(f+91.0)), g=pow(l,-0.42), ex=exp(1.1*(sin(ph)-1.0)); s.xy+=K/l*(cos(ph)*ex*1.1*g); s.z+=(ex-0.45)*g/l; e+=g*g; }
  s/=sqrt(e)*0.38; o=vec4(s.xy, s.z*3.0, 1.0);
#ifdef BYTES
  o=vec4(s.xy*0.125+0.5, clamp(s.z*0.75+0.5,0.0,1.0),1.0);
#endif
}`;

// Foam: r a lace of threads around holes, g thick froth, b small bubbles, a soft lumps.
const FOAM_FS = `
in vec2 vUV; out vec4 o;
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h1(vec2 p){ return h2(p).x; }
vec3 cells(vec2 p,float n,float j){ p*=n; vec2 i=floor(p),f=p-i; float a=9.0,b=9.0,id=0.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,n), r=g+0.5+(h2(c+n)-0.5)*j-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=h1(c+n*3.0); } else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
float vn(vec2 p,float n){ p*=n; vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(h1(mod(i,n)+n),h1(mod(i+vec2(1,0),n)+n),f.x),mix(h1(mod(i+vec2(0,1),n)+n),h1(mod(i+vec2(1,1),n)+n),f.x),f.y); }
float fb(vec2 p,float n){ float a=0.5,s=0.0,w=0.0; for(int i=0;i<6;i++){ s+=a*vn(p,n); w+=a; a*=0.54; n*=2.0; p+=0.137; } return s/w; }
void main(){ vec2 u=vUV; vec2 w=vec2(fb(u,5.0),fb(u+0.37,5.0))-0.5, w2=vec2(fb(u,16.0),fb(u+0.61,16.0))-0.5; vec2 p=u+w*0.17+w2*0.045;
  vec3 A=cells(p,7.0,0.95),B=cells(p+w2*0.03,17.0,0.95),C=cells(u+w2*0.05,41.0,0.9),D=cells(u,97.0,0.9);
  float e1=1.0-smoothstep(0.0,0.42,A.y-A.x), e2=1.0-smoothstep(0.0,0.44,B.y-B.x), e3=1.0-smoothstep(0.0,0.5,C.y-C.x), big=fb(u+0.2,4.0);
  float lace=max(e1*(0.55+0.75*fb(u+0.5,24.0)),e2*(0.18+0.95*smoothstep(0.35,0.68,big))); lace=max(lace,e3*0.62*smoothstep(0.5,0.75,fb(u+0.7,6.0))); lace*=0.72+0.42*fb(u,48.0);
  float puff=1.0-A.x*0.62, puff2=1.0-B.x*0.7, puff3=1.0-C.x*0.8; float froth=0.40*puff+0.27*puff2+0.19*puff3+0.14*fb(u,40.0);
  float bub=(1.0-smoothstep(0.0,0.34,D.x))*0.55+(1.0-smoothstep(0.02,0.30,abs(C.x-0.30)*2.2))*0.45;
  o=vec4(clamp(lace,0.0,1.0),clamp(froth*1.45-0.36,0.0,1.0),clamp(bub,0.0,1.0),fb(u,6.0)); }`;

// Everything the vertices need: where a point of the sheet lies, and how foam heaps it up.
const SHEET_GLSL = FRAME_GLSL + WAVE_GLSL + `
uniform sampler2D uFoamT;
float lumps(vec2 q,float lod){ return textureLod(uFoamT,q,lod).g; }
// s: metres along the crest. reg: 0 flat, 1 face, 2 lip, 3 back. t: metres out, share of the arc, or metres behind.
vec4 sheet(float s,float reg,float t){
  Sec c=sec(s); float xw=s+uFlow.x, L=uWave.y, K=uWave.w, kb=ss(-L+1.5,-L-5.0,s), rag=(textureLod(uFoamT,vec2(xw*0.052,0.3),0.0).a-0.5)*2.2+(textureLod(uFoamT,vec2(xw*0.17,0.7),0.0).a-0.5)*0.9;
  float E=c.E+rag*0.26*c.kap*ss(5.03,4.6,c.E); vec2 p; float A;
  float zl=c.zc+c.Lz*0.88, toe=zl+0.8*K+min(0.20*max(-L-s,0.0),6.0*K), hb=c.H*(0.72+0.10*sin(xw*0.21)), D=1.75*hb; vec2 q;
  if(reg<0.5){ p=vec2(0.0,c.zc+t); q=vec2(0.0,toe+t); A=-c.zc-t; }
  else if(reg<1.5){ float th=t*E; p=faceAt(c,th); q=vec2(0.0,toe); A=runAt(c,min(th,PI))+c.w*max(th-PI,0.0)*1.2; }
  else {
    vec2 f=faceAt(c,min(c.E,PI)); float Em=min(c.E,PI), ps=Em*(1.0-min(t,1.0)); vec2 C=vec2(-f.y+c.rho*sin(Em),f.x-c.rho*cos(Em))+c.rho*vec2(-sin(ps),cos(ps)); vec2 fil=vec2(C.y,-C.x);
    float tt=reg<2.5?t:1.0, th=mix(E,min(E,2.9),tt); vec2 sh=faceAt(c,th)+faceOut(c,th)*(c.T*pow(tt,0.6)+0.02);
    if(reg>2.5){ C=vec2(-f.y+c.rho*sin(Em),f.x-c.rho*cos(Em)+c.rho); fil=vec2(C.y,-C.x); }
    p=mix(fil,sh,c.kap); A=runAt(c,min(E,PI))+c.w*max(E-PI,0.0)*1.2+tt*c.w*max(E-2.9,0.3); float a=tt*1.5707963; q=vec2(hb*pow(sin(a),0.72),toe-D*(1.0-cos(a)));
    if(reg>2.5){ float l=1.75*uWave.x; p=vec2(p.x/(1.0+t*t/(l*l)),p.y-t); q=vec2(hb*(0.30+0.70/(1.0+t*t/(16.0*hb*hb))),toe-D-t); A+=t; }
  }
  p=mix(p,q,kb);
  // Where the lip comes down it throws water up in front of itself.
  float z=p.y, up=ss(-4.6*K,-9.0*K,s)*(1.0-kb), n=0.0;
  if(kb>0.001||up>0.001){ vec2 g=vec2(xw,mix(A,reg<0.5?-t:reg<1.5?0.0:reg<2.5?t*2.2*hb:2.2*hb+t,kb))*0.115; float k=uFlow.w; n=lumps(g*0.8+vec2(0.0,-0.16*k),5.0)*0.62+lumps(g*2.1+vec2(0.1*k,-0.31*k),4.6)*0.38;
    float b=reg<0.5?kb*exp(-t*0.9):reg<2.5?kb:kb*exp(-t*0.12); b*=(n-0.40)*c.H*0.95; p.x+=b*0.85; p.y+=b*(reg<2.5?0.75:0.0);
    if(reg<0.5){ float d=(z-zl-0.35*K)/(0.95*K); p.x+=up*c.H*(0.12+0.30*ss(-6.0*K,-L,s))*exp(-d*d)*clamp(n*2.3-0.45,0.0,1.6); }
    if(reg>1.5&&reg<2.5){ float o=ss(3.6,4.7,c.E)*(1.0-kb)*(1.0-t); p.x+=o*(n-0.4)*0.5*K; p.y+=o*(n-0.4)*0.7*K; } }
  // Lines of swell behind, and a little life far out.
  if(reg>2.5||reg<0.5){ float far=reg<0.5?ss(30.0,120.0,t):ss(25.0,60.0,t); p.x+=far*(uWave.x*0.42*(exp(-pow((p.y+105.0)/12.0,2.0))+0.8*exp(-pow((p.y+215.0)/13.0,2.0))+0.6*exp(-pow((p.y+335.0)/14.0,2.0)))*(0.7+0.3*sin(xw*0.011))+0.16*sin(xw*0.09+p.y*0.13)*sin(xw*0.031-p.y*0.07)*step(t,900.0)); }
  return vec4(s,p.x,p.y,A); }
`;

const SEA_VS = SHEET_GLSL + `
layout(location=0) in vec3 a; centroid out vec3 vP; centroid out vec3 vN; centroid out vec3 vT; centroid out vec2 vF; centroid out vec4 vI; centroid out vec3 vJ;
void main(){
  float s=a.x, reg=a.y, t=a.z, K=uWave.w; vec4 p=sheet(s,reg,t); float es=0.07+0.004*abs(s); vec3 d1,d0;
  vec3 dx=sheet(s+es,reg,t).xyz-sheet(s-es,reg,t).xyz;
  if(reg<0.5){ float e=0.04+0.03*t; d1=sheet(s,reg,max(t-e,0.0)).xyz; d0=sheet(s,reg,t+e).xyz; }
  else if(reg<2.5){ float e=reg<1.5?0.012:0.035; d1=sheet(s,reg,min(t+e,1.0)).xyz; d0=sheet(s,reg,max(t-e,0.0)).xyz; }
  else { float e=0.05+0.03*t; d1=sheet(s,reg,t+e).xyz; d0=sheet(s,reg,max(t-e,0.0)).xyz; }
  vec3 n=cross(dx,d1-d0); float l=length(n); vN=l>1e-7?n/l:vec3(0,1,0); vT=normalize(dx); vP=p.xyz; vF=vec2(s+uFlow.x,p.w-uFlow.y);
  Sec c=sec(s); float L=uWave.y, kb=ss(-L+1.5,-L-5.0,s), th=reg<1.5&&reg>0.5?t*c.E:0.0, up=clamp(p.y/uWave.x,0.0,1.3), foam=0.0;
  float zl=c.zc+c.Lz*0.88;
  // Foam that the wave makes itself: under the lip, on its edge and outside, where it lands, and all of the broken part.
  float land=ss(4.1,4.9,c.E)*exp(-pow((min(p.z,mix(p.z,c.zc,step(0.5,reg)))-zl-0.6*K)/(1.5*K+0.05*max(-s,0.0)),2.0))*1.25;
  if(reg<0.5){ foam=land; foam=max(foam,max(kb*ss(5.0*K,0.0,t)*1.1,ss(-L+6.0*K,-L,s)*0.75*ss(4.5*K,0.0,t))); }
  else if(reg<1.5){ foam=c.kap*ss(c.E-0.75,c.E-0.02,th)*0.85+land*ss(0.35,0.0,th)+ss(-L+6.0*K,-L,s)*0.75; }
  else if(reg<2.5){ foam=c.kap*(0.95-0.75*ss(0.0,0.75,t))+(1.0-c.kap)*ss(9.0,-0.5,s/K)*0.75*ss(0.0,0.45,t); }
  else { foam=(c.kap*0.35+ss(9.0,0.0,s/K)*0.45)*exp(-t*0.45/K)+kb*exp(-t*0.02); }
  foam=max(foam,kb*(reg<0.5?0.0:1.35));
  // Water between this point and the light behind the wave.
  float hr=clamp(p.y/c.H,0.02,1.0), back=1.75*uWave.x*sqrt(max(1.0/hr-1.0,0.0)), thick=reg<0.5?6.0:reg<1.5?mix(max(back-c.w*0.75*sin(min(th,PI)),0.0)+c.T,c.T*(0.55+0.45*ss(PI+1.2,PI,th)),ss(2.0,2.75,th)):reg<2.5?mix(c.rho*1.4,c.T*(0.3+0.7*t),c.kap):back+c.T; thick=min(thick,6.0);
  // How much of the sky a point on the curve can see: across the wave, plus what comes in at the mouth of the tube.
  float open=1.0-0.159*c.E, dm=max(0.0,-s-1.5*K), mouth=0.5-0.5*dm/sqrt(dm*dm+c.r*c.r+0.01); float ao=reg<0.5?mix(1.0,open+0.25,ss(4.0*K,0.0,t)*c.kap):reg<1.5?mix(mix(1.0,open+0.25,c.kap),mix(1.0,clamp(open+mouth*(1.0-open),0.0,1.0),ss(0.0,0.5,th)),ss(0.0,0.45,th)):1.0;
  vI=vec4(foam,up,thick,ao); vJ=vec3(reg,th,kb); gl_Position=uVP*vec4(vP,1.0); }`;

const SEA_FS = SHEET_GLSL + SKY_GLSL + `
centroid in vec3 vP; centroid in vec3 vN; centroid in vec3 vT; centroid in vec2 vF; centroid in vec4 vI; centroid in vec3 vJ; out vec4 o;
uniform sampler2D uRippleT, uEnv, uReflT, uWakeT, uPodT; uniform vec4 uPod[3]; uniform sampler2DShadow uShadowT;
vec3 rip(vec2 q){ vec3 r=texture(uRippleT,q).xyz;
#ifdef BYTES
  r=vec3(r.xy*8.0-4.0,r.z*1.333-0.667);
#endif
  return r; }
// Follow a ray to where it meets the wave again. x: whether it does, y: height there as a share, z: angle, w: metres. x is 2 when it strikes the outside of the lip.
// own: the point is on the lip itself, whose foot hangs outside the round of the tube and must not be taken for something in its way.
vec4 meet(vec3 P,vec3 D,bool own){ if(P.x>150.0||P.x<-90.0) return vec4(0.0); Sec c=sec(P.x); vec2 q=vec2((P.z-c.zc)/c.w,(P.y-c.r)/c.r), d=vec2(D.z/c.w,D.y/c.r); float a=dot(d,d)+1e-5,b=dot(q,d),k=dot(q,q)-1.0,h=b*b-a*k; if(h<0.0) return vec4(0.0); h=sqrt(h);
  float t0=(-b-h)/a; if(t0>0.15&&!own){ vec2 e=q+d*t0; float th=atan(-e.x,-e.y); if(th<0.0) th+=6.2831853; if(th>PI&&th<Ef(P.x+D.x*t0)) return vec4(2.0,(1.0+e.y)*0.5,th,t0); }
  float t=(-b+h)/a; if(t<0.05) return vec4(0.0); vec2 e=q+d*t; float th=atan(-e.x,-e.y); if(th<0.0) th+=6.2831853; float E=Ef(P.x+D.x*t); E=mix(E,6.6,ss(4.2,4.9,E)); float sf=0.13+0.03*min(t,9.0)+0.004*length(P-uCam.xyz); return vec4(ss(E+sf,E-sf,th),(1.0+e.y)*0.5,th,t); }
vec3 env(vec3 d,float rough){ return textureLod(uEnv,envUV(d),rough*7.0).rgb; }
// Light that has come through the wave: green where it is thin.
vec3 through(float thick,vec3 V){ float f=max(dot(-V,uSun.xyz),0.0); return uGlow.rgb*exp(-uAbs.rgb*thick)*(uSunCol.rgb*(0.16+0.30*max(uSun.y,0.0)+1.25*f*f*f*f*f+0.25*f)+uSkyUp.rgb*0.55); }
void main(){
  vec3 V=uCam.xyz-vP; float dist=length(V); V/=dist; vec3 N0=normalize(vN); if(vJ.z>0.02) N0=normalize(mix(N0*sign(N0.y+0.35*N0.z+0.001),vec3(0.0,0.75,0.66),0.38*vJ.z)); if(dot(N0,V)<0.0&&vJ.z<0.5) N0=-N0;
  vec3 T=normalize(vT-N0*dot(vT,N0)), U=cross(N0,T); float reg=vJ.x, th=vJ.y, K=uWave.w, steep=ss(0.5,1.7,th)*(reg<1.5?1.0:0.0)+(reg>1.5&&reg<2.5?1.0:0.0);
  // Ripples. Up the face the water is stretched, so they turn into long ribs that run with it.
  float t=uCam.w, wind=uGlow.w; vec2 F=vF; vec3 r1=rip(F*vec2(0.105,0.115)+vec2(0.006,-0.012)*t), r2=rip(F*vec2(0.31,0.27)+vec2(-0.013,0.03)*t), g=vec3(0.0);
  float near=1.0/(1.0+dist*0.022); g=r1*mix(0.050,0.072,near)+r2*0.056*near;
#ifndef LOW
  vec3 r3=rip(F.yx*vec2(0.83,0.97)+vec2(0.05,0.02)*t); g.xy+=r3.yx*0.045*near*near; 
#endif
  g.xy*=wind*mix(1.0,0.42,steep); vec3 rb=rip(vec2(F.x*0.36,F.y*0.052+0.3)), rc=rip(vec2(F.x*1.05+0.2*rb.z,F.y*0.13)); g.x+=(rb.x*0.085+rc.x*0.05*near)*steep; g.xy+=rip(F*vec2(1.7,0.62)).xy*0.028*near*near*steep; g.y+=rip(F*vec2(0.045,0.06)).y*0.05*steep;
  // The wake lies on the water and moves with it.
  vec4 wk=vec4(0.0); vec2 wq=F*uWakeWin.x; if(abs(vP.x-uMe.x)<19.0&&dist<60.0){ wk=texture(uWakeT,wq); float e=uWakeWin.y; g.xy+=vec2(texture(uWakeT,wq+vec2(e,0.0)).g-texture(uWakeT,wq-vec2(e,0.0)).g,texture(uWakeT,wq+vec2(0.0,e)).g-texture(uWakeT,wq-vec2(0.0,e)).g)*0.45; }
  vec3 N=normalize(N0-T*g.x-U*g.y); float nv=dot(N,V); if(nv<0.02){ N=normalize(N+V*(0.02-nv)); nv=0.02; }
  // Sun on this point, unless the lip is in the way. What the lip lets through is green.
  vec3 S=uSun.xyz; bool own=reg>0.5&&reg<1.5&&th>2.9; vec4 m=meet(vP+N0*0.04,S,own); float sun=1.0-min(m.x,1.0); vec3 leak=vec3(0.0);
  if(m.x>0.0) leak=uSunCol.rgb*uGlow.rgb*exp(-uAbs.rgb*uShape.z*uWave.x*1.2)*0.75*min(m.x,1.0)*ss(1.5,2.7,m.z);
  if(own) leak=max(leak,uSunCol.rgb*uGlow.rgb*exp(-uAbs.rgb*uShape.z*uWave.x*1.2)*0.75*ss(0.0,-0.35,dot(N0,S))); // the sheet it lies on, lit from outside
  float shade=1.0; if(uMe.w>0.01){ vec3 q=(uShadowM*vec4(vP+N0*0.03,1.0)).xyz; if(all(lessThan(abs(q-0.5),vec3(0.5)))){ float e=uWakeWin.z; shade=0.0; for(int i=0;i<4;i++) shade+=texture(uShadowT,q+vec3((float(i&1)-0.5)*e,(float(i>>1)-0.5)*e,-0.0015)); shade*=0.25; } }
  float ndl=max(dot(N0,S),0.0)*sun*shade, ao=clamp(vI.w,0.0,1.0), thick=max(vI.z,0.02); vec2 toMe=vec2(length(vP-uMe.xyz),0.0); ao*=1.0-0.45*exp(-toMe.x*toMe.x*3.0)*(1.0-uMeN.w);
  thick*=clamp(1.0-0.30*(rb.z+0.5*rc.z*near)*steep,0.35,1.8); vec3 dark=uDeep.rgb*(uSkyUp.rgb*ao*1.1+(uSunCol.rgb*ndl+leak)*0.75), thru=through(thick,V)*mix(1.0,0.22,ss(0.95,0.15,ao)); thru*=reg<0.5?0.35:mix(0.35,1.0,ss(0.0,0.4,max(th,step(1.5,reg)*3.0)));
  vec3 body=dark+thru;
  // Through shallow water in front of the wave the bottom shows.
#ifndef LOW
  if(reg<1.5&&th<1.0&&uAbs.w>0.0&&dist<70.0){ vec3 D=refract(-V,normalize(mix(vec3(0,1,0),N,0.55)),0.75); float dep=uAbs.w+vP.y, len=dep/max(-D.y,0.18); vec2 b=vec2(vP.x+uFlow.x,vP.z-uFlow.y)+D.xz*len; vec4 q=texture(uFoamT,b*0.021), q2=texture(uFoamT,b*0.083+0.4); float reef=ss(0.56-0.35*uSand.w,0.78-0.30*uSand.w,q.a*0.6+q2.a*0.4+0.10*q2.g)*min(uSand.w*3.0,1.0);
    vec3 bed=mix(uSand.rgb*(0.85+0.3*q2.a),uReef.rgb*(0.45+0.9*q2.g),reef); vec3 ca=rip(b*0.16+0.02*t); float cau=pow(clamp(0.62+0.42*rip(b*0.21-0.025*t).z+0.42*ca.z,0.0,1.6),4.0); bed*=uSkyUp.rgb*0.8+uSunCol.rgb*max(S.y,0.0)*(0.45+0.9*cau)*sun*shade; body=mix(body,bed*0.62*exp(-uAbs.rgb*(len+0.8)*1.35)+dark*(1.0-exp(-uAbs.rgb*len*1.3)),ss(70.0,25.0,dist)*(1.0-ss(0.35,1.0,th))*0.85); }
#endif
  // Dolphins riding inside the wave: dark against the light that comes through it.
#ifndef LOW
  if(uPod[0].w>0.0&&reg>0.5&&reg<1.5){ float m1=0.0; for(int i=0;i<3;i++){ vec4 d=uPod[i]; vec2 q=vP.xy-d.xy+(r1.xy*0.05+r2.xy*0.04); float c=cos(d.z),s=sin(d.z); q=vec2(q.x*c+q.y*s,q.y*c-q.x*s)/vec2(2.7,1.35)+0.5; if(d.w>0.0&&all(lessThan(abs(q-0.5),vec2(0.5)))) m1=max(m1,textureLod(uPodT,q,1.6).r*d.w); } body*=1.0-0.66*m1; }
#endif
  // What it mirrors: the sky, or the wave itself, or the lip overhead.
  vec3 R=reflect(-V,N); float rough=0.03+0.26*(1.0-near); R=normalize(R+vec3(0.0,0.15*(1.0-near)*(1.0-steep),0.0)); vec3 mir; vec4 h=meet(vP+N0*0.05,R,own); vec3 sky=env(R,rough+0.02);
  if(h.x>0.0){ float up=clamp(h.y,0.0,1.0), tk=h.z>2.2?uShape.z*uWave.x*0.8:1.75*uWave.x*sqrt(max(1.0/max(up,0.05)-1.0,0.0))+0.3; float dm=max(0.0,-(vP.x+R.x*h.w)), in1=1.0/(1.0+dm*dm*0.02/(K*K)); vec3 w=uDeep.rgb*uSkyUp.rgb*(0.35+0.5*in1)+through(tk,-R)*(0.35+0.65*in1); if(h.x>1.5) w=uSkyUp.rgb*0.55+uSunCol.rgb*0.25; mir=mix(sky,w,min(h.x,1.0)); } else mir=sky;
  if(uDeep.w>0.5&&toMe.x<4.5){ vec4 rf=texture(uReflT,gl_FragCoord.xy*uRes.zw+g.xy*vec2(0.10,0.16)); mir=mix(mir,rf.rgb/max(rf.a,0.01),rf.a*ss(4.5,2.5,toMe.x)); }
  float fr=0.02+0.98*pow(1.0-nv,5.0)*(1.0-0.25*rough); vec3 col=mix(body,mir,fr);
  // Sparkle.
  vec3 Hh=normalize(V+S); float nh=max(dot(N,Hh),0.0), al=0.0008+0.0085*(1.0-near)+0.0016*wind, dn=nh*nh*(al-1.0)+1.0; col+=uSunCol.rgb*sun*shade*min(al/(dn*dn)*0.25,220.0)*(0.02+0.98*pow(1.0-max(dot(V,Hh),0.0),5.0))*max(dot(N,S),0.0)*2.0;
  // Foam: what the wave makes now, what was left by the last one, and the rider's own.
  vec4 f1=texture(uFoamT,F*0.142), f2=texture(uFoamT,F*0.41+0.3), f3=texture(uFoamT,F*vec2(0.9,0.75)+0.1); float pat=f1.r*0.62+f2.r*0.38, big=texture(uFoamT,F*0.027+0.5).a;
  float old=uReef.w*ss(0.50,0.78,big)*(reg<0.5?ss(260.0,60.0,dist):1.0)*(1.0-0.55*ss(1.2,2.6,th)), lace=ss(1.0-0.62*old,1.25-0.45*old,pat+0.10)*step(0.01,old);
  float made=vI.x, thickF=ss(0.95-made,1.35-made*0.9,f1.g*0.55+f2.g*0.30+f1.r*0.32+f3.g*0.10)*ss(0.02,0.2,made); thickF=max(thickF,ss(0.9,1.25,made));
  float wf=ss(1.02-wk.r*1.15,1.30-wk.r*0.85,f2.r*0.45+f3.r*0.35+f2.g*0.35)*ss(0.03,0.2,wk.r); float foam=max(max(lace*0.85,thickF),wf); float sd=uWakeWin.w-vP.z; if(sd<90.0&&reg<0.5){ float q=texture(uFoamT,vec2(F.x*0.006,0.2)).a, q2=texture(uFoamT,vec2(F.x*0.021,0.7)).a, sl=max(max(exp(-pow((sd-3.0-5.0*q2-2.5*sin(t*0.7+q*9.0))/2.6,2.0)),exp(-pow((sd-20.0-14.0*q)/2.8,2.0))*ss(0.42,0.60,q2)),exp(-pow((sd-44.0-18.0*q2)/3.4,2.0))*ss(0.45,0.62,q)); foam=max(foam,sl*(0.45+0.9*f1.g)); }
  float aer=clamp(max(made*0.8,max(wk.r*0.85,wk.b)*(0.25+0.95*f1.g)),0.0,1.0)*(1.0-foam); col=mix(col,(uGlow.rgb*0.55+0.10)*(uSkyUp.rgb*ao+uSunCol.rgb*(0.30*sun*shade+0.10))+leak*0.5,aer*0.45);
  if(foam>0.003){ vec2 e=vec2(0.0045,0.0); float hx=texture(uFoamT,F*0.142+e.xy).g-texture(uFoamT,F*0.142-e.xy).g, hy=texture(uFoamT,F*0.142+e.yx).g-texture(uFoamT,F*0.142-e.yx).g, hx2=texture(uFoamT,F*0.41+0.3+e.xy*2.0).g-texture(uFoamT,F*0.41+0.3-e.xy*2.0).g, hy2=texture(uFoamT,F*0.41+0.3+e.yx*2.0).g-texture(uFoamT,F*0.41+0.3-e.yx*2.0).g; float rel=clamp(made+wk.r,0.0,1.0);
    vec3 M=normalize(N0-T*(hx*3.4+hx2*2.4)*rel-U*(hy*3.4+hy2*2.4)*rel); float d=dot(M,S), li=clamp(d*0.80+0.20,0.0,1.0), pit=mix(1.0,clamp(0.30+0.62*f1.g+0.40*f2.g+0.16*f3.g,0.25,1.12),rel*(1.0-0.5*smoothstep(12.0,60.0,dist)));
    vec3 fc=uSkyUp.rgb*ao*(0.62+0.38*M.y)*vec3(0.94,0.98,1.02)+uSunCol.rgb*li*sun*shade*0.92+leak*0.6+through(thick*0.35+0.4,V)*0.55*max(-d,0.0); fc*=mix(vec3(pit),vec3(pow(pit,1.18),pit,pow(pit,0.86)),0.8)*(0.90+0.18*f3.b); col=mix(col,fc,clamp(foam,0.0,1.0)*(0.80+0.18*rel)); }
  // Air between the eye and the water, thicker low over the sea, and the breath of the tube.
  vec3 hz=textureLod(uEnv,envUV(normalize(vec3(-V.x,max(-V.y,0.012),-V.z))),2.0).rgb; col=mix(col,hz,1.0-exp(-dist*uSkyHz.w)); col=mix(col,uMist.rgb,uMist.w*(1.0-exp(-dist*0.16)));
  if(uRes.x<0.0) o=vec4(0.0);
#ifdef PROBE
  col=any(isnan(col))?vec3(9,0,9):any(greaterThan(col,vec3(200.0)))?vec3(9,9,0):any(lessThan(col,vec3(0.0)))?vec3(0,9,0):col*0.1; if(any(isnan(vP))||any(isnan(vN))) col=vec3(9,0,0);
#endif
  o=vec4(col,1.0); }`;

const NOBODY = new Float32Array(12);

export class Water {
  constructor(quality) {
    this.q = quality; const low = quality === 'low', B = !caps.hdr, n = low ? 256 : 512, wrap = gl.REPEAT;
    this.ripple = new Target(n, n, { color: [{ ...fmtHDR(), wrap, mips: true, aniso: true }] });
    this.foam = new Target(low ? 512 : 1024, low ? 512 : 1024, { color: [{ ...fmtLDR(), wrap, mips: true, aniso: true }] });
    this.pr = new Program('ripple', FS_VS, RIPPLE_FS, { BYTES: B }); this.pf = new Program('foam', FS_VS, FOAM_FS);
    this.prog = new Program('sea', SEA_VS, SEA_FS, { BYTES: B, LOW: low, PROBE: typeof location !== 'undefined' && /probe/.test(location.search) });
    // Columns crowd around the break, rows around the curl. Far out, where a triangle would be thinner than a dot, one column in four is enough.
    const cols = low ? 201 : quality === 'medium' ? 281 : 341, S = []; for (let i = 0; i < cols; i++) { const t = (i / (cols - 1)) * 2 - 1; S.push(27 * t + 55 * t ** 3 + 5200 * t ** 11 - 4); }
    const nf = low ? 38 : quality === 'medium' ? 50 : 60, nl = low ? 11 : quality === 'medium' ? 15 : 18, flat = [21, 16, 12.5, 10, 8.4, 7.2, 6.3, 5.6, 5, 4.4, 3.9, 3.4, 3, 2.6, 2.2, 1.8, 1.45, 1.1, 0.8, 0.5, 0.25, 0], back = [0, 0.3, 0.7, 1.2, 1.8, 2.6, 3.6, 5, 7, 9.5, 13, 18, 25], v = [], ix = [];
    const sheet = (rows, xs) => { const o = v.length / 3, n = xs.length; for (const [r, t] of rows) for (const s of xs) v.push(s, r, t); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = o + j * n + i, b = a + n; ix.push(a, a + 1, b, a + 1, b + 1, b); } }, few = S.filter((_, i) => i % 4 === 0);
    sheet([5200, 2400, 1100, 560, 300, 180, 115, 78, 54, 38, 28, 21].map((d) => [0, d]), few); sheet([...flat.map((d) => [0, d]), ...Array.from({ length: nf + 1 }, (_, i) => [1, i / nf]), ...Array.from({ length: nl + 1 }, (_, i) => [2, (i / nl) ** 1.3]), ...back.map((d) => [3, d])], S);
    sheet([25, 34, 46, 60, 78, 90, 100, 110, 122, 150, 190, 205, 215, 226, 260, 320, 345, 420, 800, 2000, 5200].map((d) => [3, d]), few);
    this.mesh = new Mesh({ attrs: [{ loc: 0, size: 3, data: new Float32Array(v) }], index: new Uint32Array(ix) });
  }
  bake() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    this.ripple.bind(); this.pr.use(); fullscreen(); this.ripple.tex.mipmap();
    this.foam.bind(); this.pf.use(); inTiles(this.foam, 2, 2); this.foam.tex.mipmap();
  }
  draw({ env, refl, wake, shadow, pod }) {
    this.prog.use().set({ uRippleT: this.ripple.tex, uFoamT: this.foam.tex, uEnv: env, uReflT: refl, uWakeT: wake, uShadowT: shadow, uPod: pod ? pod.swim : NOBODY, uPodT: pod ? pod.side.tex : refl }); this.mesh.draw();
  }
}
