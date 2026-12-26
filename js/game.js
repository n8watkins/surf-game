// The game: builds the world for a break, runs the title, the lesson, the ride and the results, and draws every frame.
import { gl, initGL, caps, pendingPrograms, Target, fmtHDR, fmtDepth, resetProgram } from './gl.js';
import { View } from './view.js';
import { Land } from './land.js';
import { Life } from './life.js';
import { Surfer, LOOKS } from './surfer.js';
import { Spray } from './spray.js';
import { Wake } from './wake.js';
import { Rig, Chase } from './rig.js';
import { Cinema } from './cinema.js';
import { Ride, Bot, met } from './ride.js';
import { Lesson, SCHOOL } from './lesson.js';
import { BREAKS } from './breaks.js';
import { Governor, TIERS, guessTier } from './governor.js';
import { clamp, lerp, smooth } from './math.js';

const { min, max, round, exp, sqrt } = Math;
// Lets the page draw between two steps of loading.
const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const NONE = { x: 0, y: 0, jump: 0, grab: 0 };

export class Game {
  constructor({ box, ui, input, sound, store }) { Object.assign(this, { box, ui, input, sound, store, state: 'load', at: -1, clock: 0, fade: 1, to: 0, flash: 0, slow: 1, frames: 0 }); }
  get set() { return this.store.set; }

  // ---- loading -------------------------------------------------------------------------------------------------------
  // Everything for one level of detail, on a canvas of its own: a level is changed by starting over.
  async boot() {
    const run = (this.run = (this.run || 0) + 1), cv = document.createElement('canvas'), old = this.cv; if (old) { old.removeEventListener('webglcontextlost', this.lost); gl.getExtension('WEBGL_lose_context')?.loseContext(); old.remove(); } this.box.replaceChildren(cv); this.cv = cv; this.ready = false; if (!initGL(cv)) throw new Error('nogl'); this.lost = (e) => { e.preventDefault(); this.ready = false; this.ui.fail('The graphics driver stopped. Reload the page to go on.'); }; cv.addEventListener('webglcontextlost', this.lost);
    const q = (this.tier = this.set.q === 'auto' ? this.store.auto || guessTier() : this.set.q), step = async (p) => { this.ui.load(p); await breathe(); if (run !== this.run) throw new Error('again'); };
    await step(0.04); const V = (this.V = new View(q)); const SU = (this.SU = new Surfer(q)), SP = (this.SP = new Spray(q)), WK = (this.WK = new Wake(q)), LD = (this.LD = new Land(q)), LF = (this.LF = new Life(q)); await step(0.12);
    // The driver puts the shaders together on its own threads if it can: wait without holding up the page.
    const P = pendingPrograms.slice(), t0 = performance.now(); while (caps.parallel && performance.now() - t0 < 30000) { const n = P.filter((p) => p.compiled()).length; this.ui.load(0.12 + (0.34 * n) / P.length); if (n === P.length) break; await new Promise((r) => setTimeout(r, 30)); if (run !== this.run) throw new Error('again'); }
    for (const p of P) { p.finish(); if (!caps.parallel) await step(0.3); } pendingPrograms.length = 0; await step(0.48); V.water.bake(); SP.bake(); await step(0.56); SU.build(); await step(0.76); LF.build(); await step(0.82);
    V.refl = q === 'low' ? null : new Target(q === 'high' ? 960 : 640, q === 'high' ? 540 : 360, { color: [fmtHDR()], depth: fmtDepth() }); V.casters.push(SU); V.solids.push(LD, SU, LF); V.sheer.push(SP); SU.shadowT = V.shadow; this.gov = new Governor(q === 'low' ? 0.42 : 0.5); this.at = -1; this.rig = null;
    const i = max(0, BREAKS.findIndex((b) => b.id === this.store.last)); this.place(i); await step(1); this.ready = true; this.size();
  }
  // Raise the coast and the sky of a break and put somebody on its wave.
  place(i) { const b = BREAKS[i]; if (this.at !== i) { this.at = i; this.LD.build(b); this.V.place(b, (l) => this.LD.lit(l)); this.SU.env = this.V.sky.env.tex; this.SU.look = LOOKS[b.id === 'skeleton' ? 'suit' : 'vest']; resetProgram(); } this.break = b; this.ride1(b); }
  ride1(b, help = 1) {
    this.ride = new Ride(b, { help, on: (n, d) => this.hear(n, d || {}) }); this.bot = new Bot(this.ride); this.lesson = null; if (!this.rig) { this.rig = new Rig(this.ride); this.cam = new Chase(); this.cine = new Cinema(); } else this.rig.reset(this.ride); this.cam.cut(); this.SP.clear(); this.WK.clear(); this.LF.clear(this.state === 'title' ? 3 : 7); this.slow = 1; this.flash = 0; this.V.post.beads.length = 0; this.ui.fresh();
  }

  // ---- from one state to another ----------------------------------------------------------------------------------------
  // Fade out, do it, fade in. What is asked for meanwhile comes after; of several things only the last.
  async change(f) { if (this.busy) { this.then = f; return; } this.busy = true; this.to = 1; const t = performance.now(); while (this.fade < 0.98 && performance.now() - t < 700) await new Promise((r) => setTimeout(r, 16)); try { await f(); } finally { this.busy = false; const g = this.then; this.then = null; if (g) this.change(g); else this.to = 0; } }
  title() { this.change(() => { this.state = 'title'; this.place(this.at < 0 ? 0 : this.at); this.ride.endless = true; this.cine.first(); this.input.live = false; this.ui.show('title'); }); }
  pick(i) { this.store.last = BREAKS[i].id; this.store.save(); this.ui.breaks(); clearTimeout(this.later); if (i !== this.at) this.later = setTimeout(() => this.change(() => { this.place(i); this.ride.endless = true; this.cine.first(); }), 160); }
  surf(i = this.at) { clearTimeout(this.later); this.change(() => { this.state = 'run'; this.place(i); this.ride1(this.break, this.set.help ? 1 : 0.15); this.live(); this.ui.show('run'); this.ui.say(this.break.name, 1.8); }); }
  learn() { clearTimeout(this.later); this.change(() => { this.state = 'lesson'; this.place(0); this.ride1(SCHOOL); this.lesson = new Lesson(this.ride); this.live(); this.ui.show('lesson'); }); }
  again() { if (this.state === 'lesson' || (this.state === 'pause' && this.from === 'lesson')) this.learn(); else this.surf(); }
  live() { this.input.release(); this.input.live = true; try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* not allowed in here */ } }
  pause() { if (this.state !== 'run' && this.state !== 'lesson') return; this.from = this.state; this.state = 'pause'; this.input.live = false; this.input.release(); this.ui.show('pause', { ride: this.ride, lesson: this.from === 'lesson' }); }
  resume() { if (this.state !== 'pause') return; this.state = this.from; this.live(); this.ui.show(this.state); }
  finish() {
    const r = this.ride, R = r.R, b = this.break, rec = this.store.of(b.id), was = rec.best; r.finish(); const now = b.goals.map((g, i) => (met(g, R) ? i : -1)).filter((i) => i >= 0), fresh = now.filter((i) => !rec.got.includes(i)); rec.got = [...new Set([...rec.got, ...now])]; rec.best = max(was, round(R.score)); this.store.save(); this.state = 'done'; this.input.live = false; this.input.release(); this.cine.first(); this.cine.i = 1; r.endless = true;
    this.sound.hear(now.length ? 'medal' : 'bank'); this.ui.show('done', { b, R, was, now, fresh, next: BREAKS[(this.at + 1) % BREAKS.length] });
  }
  taught() { this.store.taught = 1; this.store.save(); this.state = 'done'; this.input.live = false; this.input.release(); this.cine.first(); this.cine.i = 1; this.sound.hear('medal'); this.ui.show('taught'); }

  // ---- what happens on the wave ------------------------------------------------------------------------------------------------
  hear(n, d) {
    const mine = this.state === 'run' || this.state === 'lesson', { rig, SP, cam, V, ui } = this; this.lesson?.hear(n); if (!rig || rig.ride !== this.ride) return; if (mine) this.sound.hear(n, d); const lens = (k, s) => { if (mine) V.post.splash(k, s); }, feel = { lip: d.good && 12, land: 25, fall: 60, spat: 30 }[n]; if (mine && feel && this.input.device === 'touch') try { navigator.vibrate?.(feel); } catch { /* not in every frame */ }
    if (n === 'lip') { rig.throwUp(SP, d.good ? 60 : 18, 4); cam.shake = max(cam.shake, d.good ? 0.55 : 0.25); if (d.good) lens(5, 0.8); }
    if (n === 'launch') { rig.throwUp(SP, 36, 3); lens(3, 0.7); } if (n === 'land') { rig.landed = 1; rig.throwUp(SP, 55, 3); cam.shake = 0.7; lens(8, 1); }
    if (n === 'fall') { cam.shake = 0.9; lens(30, 1.4); if (mine) { ui.say(d.why === 'foam' ? 'Caught by the foam' : d.why === 'sideways' ? 'Landed sideways' : 'Under the lip', 1.6, 'bad'); ui.combo(null); } }
    if (n === 'back' && mine) { rig.reset(this.ride); cam.cut(); this.fade = 0.85; } if (n === 'spit' && d.in) lens(20, 0.8); if (n === 'spat') { rig.cheer = 1.6; this.flash = 0.25; lens(8, 1); } if (n === 'tube') lens(3, 0.6);
    if (mine && !this.lesson) { if (n === 'trick') ui.trick(d); if (n === 'bank') ui.bank(d); if (n === 'shut') ui.tell('It is closing. Race out', 2); }
  }

  // ---- every frame ---------------------------------------------------------------------------------------------------------------
  size() {
    this.resized = true;
    const d = min(devicePixelRatio || 1, 3), w = innerWidth, h = innerHeight, most = TIERS[this.tier], k = min(d, sqrt((most * 1.5) / (w * h))), W = max(2, round(w * k)), H = max(2, round(h * k)); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } this.W = W; this.H = H; const s = min(1, sqrt(most / (W * H))) * this.gov.scale; this.V.post.resize(W * s, H * s);
  }
  // I: a push to use in place of the player's, for the tests.
  tick(dt, I) {
    const { ride, rig, SP, WK, ui, lesson, state } = this, R = ride.R, mine = state === 'run' || state === 'lesson'; this.fade += clamp(this.to - this.fade, -dt * 3.6, dt * 5.5); if (state === 'pause') return; let push = I || (mine ? this.input.poll(dt, !!R.air) : this.bot.think()); this.clock += dt;
    let k = 1; if (lesson && mine) { k = lesson.update(dt, push); push = lesson.aim(push); if (lesson.over && lesson.gt <= 0) { this.lesson = null; return this.taught(); } } const h = dt * k, n = max(1, Math.ceil(h / 0.0085)); for (let i = 0; i < n; i++) ride.step(h / n, push); this.rate = k;
    rig.update(max(h, 1e-4), { light: this.V.light }); if (h > 1e-4) { rig.splash(h, SP, WK); SP.step(h, -3.4); this.LF.step(h, ride, SP, (a, b) => mine && this.sound.hear(a, b)); WK.update(h); }
    // The picture is moved a little, clear of the words, of the card in the lesson and of the left thumb.
    const asp = innerWidth / innerHeight; this.eye = mine ? this.cam.update(dt, rig, ride, asp) : this.cine.update(dt, rig, ride, asp); { const s = mine ? (this.input.device === 'touch' && asp > 1 ? [-0.15 * (1 - this.cam.in), 0] : [0, 0]) : ui.room(); const low = state === 'lesson' ? (R.air ? 0.34 : 0.10) : 0; this.low = lerp(this.low || 0, low, 1 - exp(-dt * 4)); this.eye.shift = s[0]; this.eye.lift = s[1] + this.low; } this.flash = max(0, this.flash - dt * 0.8);
    this.sound.tick(dt, { ride, inside: mine ? this.cam.in : 0, calm: !mine }); if (state === 'run') { ui.ride(ride, dt); if (R.left <= 0 && !R.air && !R.tube && !R.crash) this.finish(); } if (state === 'lesson') ui.lesson(this.lesson, dt); ui.hands(this.input, ride);
  }
  paint(dt = 0.016) {
    const { V, SU, SP, WK, LF, ride, rig } = this, L = V.light, w = ride.wave, R = ride.R; SU.bones = rig.bones; SU.board = rig.board; SU.hide = rig.hidden; SU.fill = rig.fill; SU.cord = rig.cord; const mist = [0, 1, 2].map((i) => L.up[i] * 1.2 + L.sun[i] * 0.42), q = [0, 0, 0];
    V.frame({ cam: this.eye, wave: w, W: this.W, H: this.H, clock: ride.t, dt, me: { pos: rig.pos, n: rig.N, sun: rig.sun, air: !!R.air || !!R.crash }, run: ride.run, wake: WK.tex, pod: LF, inTube: this.cam.in, mist: this.state === 'run' || this.state === 'lesson' ? R.spit.haze : 0, mistC: mist, fade: this.fade * this.fade, flash: this.flash, sunAt: (i) => { q[0] = SP.x[i] - w.xb; q[1] = SP.y[i]; q[2] = SP.z[i]; return 0.22 + 0.78 * w.sunAt(q, L.S); } });
  }
  loop(now) {
    requestAnimationFrame((t) => this.loop(t)); const dt = (now - (this.prev || now)) / 1000; this.prev = now; if (!this.ready || !(dt > 0) || this.held) return; if (this.input.pads !== 0 && this.state !== 'run' && this.state !== 'lesson') this.input.poll(min(dt, 0.05), false);
    if (dt < 0.5 && !document.hidden && this.state !== 'pause' && this.gov.update(dt)) this.size(); if (this.W !== undefined && (this.iw !== innerWidth || this.ih !== innerHeight || this.dp !== devicePixelRatio)) { this.iw = innerWidth; this.ih = innerHeight; this.dp = devicePixelRatio; this.size(); }
    const still = this.state === 'pause' && this.fade === this.to && this.fade === this.fadeWas && !this.resized; this.fadeWas = this.fade; this.resized = false; this.tick(min(dt, 0.05)); if (still) return; this.gov.begin(); this.paint(min(dt, 0.05)); this.gov.end(); // a paused wave need not be drawn again
    // Still too slow at the smallest size: a lighter picture, for good.
    if (this.gov.stuck > 4 && this.set.q === 'auto' && this.tier !== 'low' && !this.busy && this.state === 'title') this.lighten();
    else if (this.gov.stuck > 9 && this.set.q === 'auto' && this.tier !== 'low' && this.state === 'done') this.lighten();
  }
  async lighten() { this.store.auto = this.tier === 'high' ? 'medium' : 'low'; this.store.save(); await this.reload(); }
  async reload() { const was = this.state === 'pause' ? 'title' : this.state; this.state = 'load'; this.input.live = false; this.ui.show('load'); try { await this.boot(); this.state = 'title'; this.ride.endless = true; this.cine.first(); this.fade = 1; this.to = 0; this.ui.show('title'); } catch (e) { if (e.message !== 'again') this.ui.fail(e.message === 'nogl' ? null : String(e.message || e)); } return was; }
}
