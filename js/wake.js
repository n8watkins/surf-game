// Foam and ruffled water that a rider leaves behind, kept as a picture that lies on the water itself. The water runs up the face and
// takes the picture with it, so tracks climb the wave and go over with the lip without any further help. The picture repeats every 40 m, and what
// it shows has long faded by the time the same place comes round again.
import { gl, Program, Target, FS_VS, fullscreen, fmtHDR } from './gl.js';

export const TILE = 40;
const VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; out vec2 vQ; out vec3 vC; uniform vec2 uOff;
// a: middle, half length, half width. b: turn, foam, ruffle, froth
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; vQ=q; vC=b.yzw; float s=sin(b.x),c=cos(b.x); vec2 p=a.xy+mat2(c,s,-s,c)*(q*a.zw)+uOff; gl_Position=vec4(p*2.0-1.0,0.0,1.0); }`;
const FS = `in vec2 vQ; in vec3 vC; out vec4 o; void main(){ float r=clamp(1.0-dot(vQ,vQ),0.0,1.0), e=smoothstep(1.0,0.30,abs(vQ.y))*smoothstep(1.0,0.6,abs(vQ.x)); float rim=smoothstep(0.25,0.70,abs(vQ.y))*e; o=vec4(vC.x*r*(0.80+0.35*rim),vC.y*(rim*0.7-0.6*r*r),vC.z*r*r,1.0); }`;
const FADE_FS = `in vec2 vUV; out vec4 o; uniform vec4 uK; void main(){ o=uK; }`;

export class Wake {
  constructor(quality) {
    const n = this.n = quality === 'low' ? 512 : 1024; this.rt = new Target(n, n, { color: [{ ...fmtHDR(), wrap: gl.REPEAT }] }); this.p = new Program('wake', VS, FS); this.f = new Program('fade', FS_VS, FADE_FS); this.q = []; this.data = new Float32Array(64 * 8); this.owe = 0;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW); for (let l = 0; l < 2; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, l * 16); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null); this.clear();
  }
  get tex() { return this.rt.tex; }
  clear() { this.rt.bind(); gl.clearColor(0, 0.5, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.q.length = 0; }
  // x, f: place on the water (metres along, metres run). len, wid: half sizes in metres.
  mark(x, f, len, wid, turn, foam, ruffle = 0, froth = 0) { if (this.q.length < 64) this.q.push([x, f, len, wid, turn, foam, ruffle, froth]); }
  update(dt) {
    this.owe += dt; if (this.owe < 1 / 70 && !this.q.length) return; const k = Math.min(this.owe, 0.1); this.owe = 0; this.rt.bind(); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
    // Everything sinks back to calm water: foam and froth to nothing, ruffles to the middle grey.
    this.f.use(); gl.blendFuncSeparate(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.ZERO, gl.ONE); const e = 1 - Math.exp(-k * 0.95); gl.blendColor(0, 0, 0, e); this.f.set({ uK: [0, 0.5, 0, 1] }); fullscreen();
    gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); this.f.set({ uK: [k * 0.10, 0, k * 0.08, 0] }); fullscreen(); gl.blendEquation(gl.FUNC_ADD);
    const n = this.q.length; if (n) { this.q.forEach((q, i) => this.data.set([(((q[0] / TILE) % 1) + 1) % 1, (((q[1] / TILE) % 1) + 1) % 1, q[2] / TILE, q[3] / TILE, q[4], q[5], q[6], q[7]], i * 8)); this.q.length = 0; gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, n * 8); gl.blendFunc(gl.ONE, gl.ONE); this.p.use();
      // Drawn again on the far sides, for marks that lie across the edge of the picture.
      for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { this.p.set({ uOff: [x, y] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } }
    gl.disable(gl.BLEND);
  }
}
