// Draws one moment: gathers what every surface has to know, then the passes in order.
import { gl, caps, initGL, FrameUBO, FRAME_GLSL, Program, Target, Tex, FS_VS, fullscreen, fmtHDR } from './gl.js';
import { perspective, lookAt, mat4Mul, ortho, norm, sub, dot, xform, mul } from './math.js';
import { Sky, SKY_GLSL } from './sky.js';
import { Water } from './water.js';
import { Post } from './post.js';

const DOME_VS = `uniform mat4 uInv; out vec3 vD; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.0-1.0; vec4 a=uInv*vec4(q,1.0,1.0); vD=a.xyz; gl_Position=vec4(q,0.999999,1.0); }`;
const DOME_FS = FRAME_GLSL + SKY_GLSL + `in vec3 vD; out vec4 o; uniform sampler2D uSky, uEnv; void main(){ vec3 d=normalize(vD); vec3 c=textureLod(uSky,skyUV(d),0.0).rgb; float m=dot(d,uSun.xyz); c+=uSunCol.rgb*(smoothstep(0.99990,0.99996,m)*60.0+pow(max(m,0.0),900.0)*1.6); vec3 hz=textureLod(uEnv,envUV(normalize(vec3(d.x,0.020,d.z))),3.0).rgb; c=mix(hz,c,smoothstep(0.0,0.022,d.y)); c=mix(c,uMist.rgb,uMist.w); o=vec4(c,1.0); }`;

const BIAS = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);

export class View {
  constructor(quality) {
    this.quality = quality; this.ubo = new FrameUBO(); this.sky = new Sky(quality); this.water = new Water(quality); this.post = new Post(quality);
    this.dome = new Program('dome', DOME_VS, DOME_FS);
    const n = this.shadowN = quality === 'low' ? 512 : 1024; this.shadow = new Tex({ w: n, h: n, ifmt: gl.DEPTH_COMPONENT24, fmt: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.LINEAR, compare: true });
    this.sfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadow.t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.refl = null; this.empty = new Tex({ w: 1, h: 1, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array(4) });
    this.land1 = new Tex({ w: 256, h: 1, ifmt: gl.RGBA16F, fmt: gl.RGBA, type: gl.HALF_FLOAT, wrap: gl.REPEAT }); this.sm = new Float32Array(16); this.casters = []; this.solids = []; this.sheer = [];
  }
  // Light and water of a break. band: given the light, tells the colour and height of the land around the horizon, 256 of them.
  place(b, band) {
    this.b = b; const L = this.light = this.sky.bake({ ...b.look, sea: mul(b.sea.deep, 1.0) }, this.land1, (l) => { if (band) { gl.bindTexture(gl.TEXTURE_2D, this.land1.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 1, 0, gl.RGBA, gl.FLOAT, band(l)); } }); L.exposure = b.look.exposure; return L;
  }
  frame(st) {
    const { cam, wave, W, H, clock, dt, me } = st, b = this.b, L = this.light, U = this.ubo, P = this.post, w = P.w, h = P.h, asp = w / h;
    const proj = perspective(cam.fov, asp, 0.08, 9000); if (cam.shift) proj[8] = cam.shift; if (cam.lift) proj[9] = cam.lift; const view = lookAt(cam.pos, cam.at, cam.up || [0, 1, 0]), vp = mat4Mul(proj, view), fwd = st.fwd = norm(sub(cam.at, cam.pos)); st.env = this.sky.env.tex; st.foamT = this.water.foam.tex; const S0 = b.shore; st.shore = S0[0] + (S0[1] - S0[0]) * Math.min(1, (st.wave.xb || 0) / (b.v * b.time));
    // The rider's own light: a tight box around him, seen from the sun.
    const lv = lookAt(L.S, [0, 0, 0], [0, 1, 0]), c = xform(lv, me.pos), r = 1.9, lp = ortho(c[0] - r, c[0] + r, c[1] - r, c[1] + r, -(c[2] + 14), -(c[2] - 14)); mat4Mul(lp, lv, this.sm); this.uv = mat4Mul(BIAS, this.sm);
    const sea = b.sea; U.put(0, vp).put(16, view).put(32, this.uv).put(48, [...cam.pos, clock]).put(52, [...L.S, L.S[1]]).put(56, [...L.sun, L.exposure]).put(60, [...L.up, 0]).put(64, [...L.hz, b.look.haze]);
    U.put(68, [wave.H, wave.L, wave.B, wave.K]).put(72, [wave.xb, st.run, b.c, clock]).put(76, [wave.ratio, wave.reach, wave.lip, wave.vary]).put(80, [...sea.deep, this.refl && !st.noRefl ? 1 : 0]).put(84, [...sea.glow, sea.wind]).put(88, [...sea.abs, sea.bed]).put(92, [...sea.sand, sea.reefy]).put(96, [...sea.reef, sea.foam]);
    U.put(100, [...me.pos, me.sun]).put(104, [...(me.n || [0, 1, 0]), me.air ? 1 : 0]).put(108, [...(st.mistC || [1, 1, 1]), st.mist || 0]).put(112, [w, h, 1 / w, 1 / h]).put(116, [...fwd, st.inTube || 0]).put(120, [1 / 40, 1 / 512, 1.2 / this.shadowN, st.shore]); U.upload();
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    // Shadow of the rider.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sfb); gl.viewport(0, 0, this.shadowN, this.shadowN); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const o of this.casters) o.shadow(this.sm); gl.disable(gl.POLYGON_OFFSET_FILL);
    if (this.refl) { this.refl.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!st.noRefl) for (const o of this.casters) o.mirror(vp, me); }
    P.begin(); for (const o of this.solids) o.draw(st);
    this.water.draw({ env: this.sky.env.tex, refl: this.refl ? this.refl.tex : this.empty, wake: st.wake || this.empty, shadow: this.shadow, pod: st.pod });
    this.dome.use().set({ uInv: this.invRot(proj, view), uSky: this.sky.tex, uEnv: this.sky.env.tex }); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3);
    P.resolve(); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); for (const o of this.sheer) o.over(st, P.scene.depth); gl.disable(gl.BLEND);
    // Where the sun stands in the picture, for the shafts.
    const s4 = [0, 1, 2, 3].map((i) => vp[i] * L.S[0] + vp[i + 4] * L.S[1] + vp[i + 8] * L.S[2]), sx = s4[0] / s4[3], sy = s4[1] / s4[3], vis = s4[3] > 0 ? Math.max(0, Math.min(1, (1.7 - Math.max(Math.abs(sx), Math.abs(sy))) * 1.6)) : 0;
    P.finish({ exposure: L.exposure * (st.gain || 1), grade: b.look.grade, tint: b.look.tint, sunUV: [sx * 0.5 + 0.5, sy * 0.5 + 0.5, vis], shaftC: mul(L.sun, L.exposure * (0.05 + (st.mist || 0) * 0.3)), flash: st.flash || 0, fade: st.fade || 0, clock, dt, outW: W, outH: H });
  }
  // Clip space back to directions.
  invRot(p, v) { // rows of the view turned back, scaled by the lens
    const o = new Float32Array(16), ix = 1 / p[0], iy = 1 / p[5]; for (let i = 0; i < 3; i++) { const X = v[i * 4], Y = v[i * 4 + 1], Z = v[i * 4 + 2]; o[i] = X * ix; o[4 + i] = Y * iy; o[12 + i] = -Z + X * ix * p[8] + Y * iy * p[9]; } o[15] = 1; return o;
  }
}
