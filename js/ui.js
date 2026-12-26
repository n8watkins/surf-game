// Everything that is words and buttons.
import { BREAKS } from './breaks.js';
import { met } from './ride.js';

const $ = (i) => document.getElementById(i), fmt = (n) => Math.round(n).toLocaleString('en-US'), { min, max, round, hypot } = Math;
const MEDAL = ['', 'Bronze', 'Silver', 'Gold'], BUTTON = { touch: 'Jump', keys: 'Space', pad: 'A' }, SCREENS = ['title', 'pause', 'done', 'set'];
const goalList = (el, b, ok, fresh = []) => el.replaceChildren(...b.goals.map((g, i) => { const li = document.createElement('li'); li.textContent = g[2]; li.className = (ok.includes(i) ? 'ok ' : '') + (fresh.includes(i) ? 'new' : ''); return li; }));

export class UI {
  constructor(store) {
    this.store = store; this.was = {}; this.sayT = 0; this.tellT = 0; this.told = {}; this.state = 'load'; this.mult = 0;
    for (const h of document.querySelectorAll('h1')) h.replaceChildren(...[...'Offshore'].map((c, i) => { const s = document.createElement('span'); s.textContent = c; s.style.setProperty('--i', i); s.setAttribute('aria-hidden', 'true'); return s; }));
    $('breaks').replaceChildren(...BREAKS.map((b, i) => { const e = document.createElement('button'), n = document.createElement('em'), u = document.createElement('u'); e.id = 'break-' + b.id; e.style.backgroundImage = `url(${(globalThis.OFFSHORE_IMG || {})[b.id] || `img/${b.id}.jpg`})`; n.textContent = b.name; for (let k = 0; k < 3; k++) u.append(document.createElement('i')); e.append(n, u); e.onclick = () => this.game.pick(i); return e; }));
  }
  // Wire the buttons to the game.
  bind(game) {
    this.game = game; const press = (id, f) => { $(id).onclick = () => { game.sound.start(); game.sound.hear('press'); f(); }; };
    press('go', () => game.surf()); press('learn', () => game.learn()); press('resume', () => game.resume()); press('again', () => game.again()); press('retry', () => (this.taughtNow ? game.learn() : game.surf())); press('next', () => { if (this.taughtNow) game.surf(0); else { this.game.pick((game.at + 1) % BREAKS.length); clearTimeout(game.later); game.surf((game.at + 1) % BREAKS.length); } }); press('beach', () => game.title()); press('beach2', () => game.title()); press('skip', () => { this.store.taught = 1; this.store.save(); game.title(); }); $('stop').onclick = () => game.pause();
    press('cog', () => this.settings(true)); press('cog2', () => this.settings(true)); press('setok', () => this.settings(false)); $('reload').onclick = () => location.reload();
    const S = this.store.set, sync = () => { for (const b of $('q').children) b.setAttribute('aria-pressed', b.dataset.v === S.q); $('s1').setAttribute('aria-checked', !!S.sound); $('s2').setAttribute('aria-checked', !!S.music); $('s3').setAttribute('aria-checked', !!S.help); $('snd').classList.toggle('mute', !S.sound && !S.music); $('qnote').textContent = S.q === 'auto' ? `Picked for this device: ${game.tier || ''}` : ''; this.store.save(); game.sound.levels(); }; this.sync = sync;
    for (const b of $('q').children) b.onclick = () => { if (S.q === b.dataset.v) return; S.q = b.dataset.v; if (S.q === 'auto') this.store.auto = null; this.dirty = true; sync(); };
    for (const [id, k] of [['s1', 'sound'], ['s2', 'music'], ['s3', 'help']]) $(id).onclick = () => { game.sound.start(); S[k] = S[k] ? 0 : 1; sync(); }; $('snd').onclick = () => { game.sound.start(); this.mute(); };
    if (document.fullscreenEnabled) { $('full').hidden = false; $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } } catch { /* some devices only do one of the two */ } }; } sync();
  }
  mute() { const S = this.store.set, on = !(S.sound || S.music); S.sound = S.music = on ? 1 : 0; this.sync(); }
  settings(on) { $('set').hidden = !on; document.body.classList.toggle('over', on); if (on) { this.sync(); this.under = this.state; $('setok').focus({ preventScroll: true }); } else if (this.dirty) { this.dirty = false; this.game.reload(); } }
  load(p) { $('load').classList.remove('gone'); $('barr').firstElementChild.style.transform = `scaleX(${p})`; }
  fail(msg) { this.load(0); $('barr').hidden = true; $('loadmsg').textContent = msg ?? 'This game needs WebGL 2, which this browser does not offer. A current version of Chrome, Edge, Firefox or Safari does.'; $('reload').hidden = msg == null; }

  show(s, d = {}) {
    this.state = s; const run = s === 'run' || s === 'lesson'; $('load').classList.toggle('gone', s !== 'load'); for (const id of SCREENS) $(id).hidden = id !== (s === 'taught' ? 'done' : s); document.body.classList.remove('over'); $('hud').hidden = !run; $('card').hidden = $('skip').hidden = s !== 'lesson'; document.body.classList.toggle('lesson', s === 'lesson'); $('tally').hidden = $('clock').hidden = $('where').hidden = s === 'lesson'; document.body.classList.remove('teach', 'b', 'sway'); this.taughtNow = s === 'taught'; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (s === 'title') { document.body.classList.toggle('first', !this.store.taught); this.pickd = -1; this.breaks(); $(this.store.taught ? 'go' : 'learn').focus({ preventScroll: true }); }
    if (s === 'pause') { goalList($('pgoals'), this.game.break, d.lesson ? [] : this.game.break.goals.map((g, i) => (met(g, d.ride.R) ? i : -1))); $('pgoals').hidden = !!d.lesson; $('resume').focus({ preventScroll: true }); }
    if (s === 'done') { const { b, R, was, now, fresh, next } = d, best = R.list.slice().sort((a, c) => c[1] - a[1])[0]; $('dtitle').textContent = now.length ? `${MEDAL[now.length]} at ${b.name}` : b.name; $('dscore').hidden = false; $('dscore').textContent = fmt(R.score); $('dbest').textContent = R.score > was ? (was ? 'Your best here yet' : 'First score on the board') : `Best here ${fmt(was)}`; $('dgoals').hidden = false; goalList($('dgoals'), b, now, fresh); $('dtricks').textContent = `${best ? `Best trick: ${best[0]}, ${fmt(best[1])}. ` : ''}${R.n.tube > 0.5 ? `Longest barrel ${R.n.tube.toFixed(1)} s. ` : ''}${R.n.falls ? `${R.n.falls} ${R.n.falls > 1 ? 'falls' : 'fall'}.` : 'No falls.'}`; $('retry').textContent = 'Go again'; $('next').textContent = next.name; $('retry').focus({ preventScroll: true }); }
    if (s === 'taught') { $('dtitle').textContent = 'You can surf'; $('dscore').hidden = $('dgoals').hidden = true; $('dbest').textContent = 'Climb, drop, snap, cut back, get barreled, fly. Mix them up: something new in a row pays more than the same thing twice.'; $('dtricks').textContent = ''; $('retry').textContent = 'Once more'; $('next').textContent = 'Surf Waikiki'; $('next').focus({ preventScroll: true }); }
  }
  // The strip of breaks and what is said about the one that is chosen.
  breaks() { const last = max(0, BREAKS.findIndex((b) => b.id === this.store.last)), b = BREAKS[last], r = this.store.of(b.id); BREAKS.forEach((q, i) => { const e = $('break-' + q.id), got = this.store.of(q.id).got; e.setAttribute('aria-pressed', i === last); [...e.lastElementChild.children].forEach((d, k) => d.classList.toggle('ok', k < got.length)); }); if (this.pickd !== last) { this.pickd = last; const e = $('break-' + b.id), box = $('breaks'); box.scrollTo({ left: e.offsetLeft - box.clientWidth / 2 + e.offsetWidth / 2, behavior: 'smooth' }); } $('bname').textContent = b.name; $('babout').textContent = `${b.where}. ${b.about}.${r.best ? ` Best ${fmt(r.best)}` : ''}`; goalList($('goals'), b, r.got); }
  // How far the title cameras should move the surfer out from under the words: right and up, in halves of the picture.
  room() { const tall = innerWidth < innerHeight; return this.state === 'title' ? (tall ? [0, -0.36] : [-0.16, -0.22]) : this.state === 'done' || this.state === 'taught' ? (tall ? [0, -0.46] : [-0.36, -0.06]) : [0, 0]; }

  // ---- on the wave -------------------------------------------------------------------------------------------------------
  put(id, v) { if (this.was[id] !== v) { this.was[id] = v; $(id).textContent = v; } }
  fresh() { this.sayT = this.tellT = 0; $('say').className = 'off'; this.put('tell', ''); this.combo(null); this.shown = 0; this.put('score', '0'); this.told = {}; }
  say(text, sec = 1.4, kind = '', small = '') { const e = $('say'); e.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; e.append(s); } e.className = kind; this.sayT = sec; }
  tell(text, sec = 2.4) { this.put('tell', text); this.tellT = sec; }
  trick(d) { this.say(d.name, 1.3, '', fmt(d.pts)); this.pts = (this.pts || 0) + d.pts; this.combo(`${fmt(this.pts)}${d.mult > 1 ? ` × ${d.mult}` : ''}`); }
  bank() { this.combo(null); }
  combo(t) { if (t == null) this.pts = 0; this.put('combo', t || ''); }
  ride(ride, dt) {
    const R = ride.R, w = ride.wave, k = w.K; if ((this.sayT -= dt) <= 0) $('say').classList.add('off'); if ((this.tellT -= dt) <= 0) this.put('tell', this.advice(ride)); this.shown += (R.score - this.shown) * min(1, dt * 9); if (R.score - this.shown < 2) this.shown = R.score; this.put('score', fmt(this.shown)); const c = max(0, Math.ceil(R.left)); this.put('clock', String(c)); $('clock').classList.toggle('low', c <= 10);
    const reach = ride.reach(), all = reach + 22 * k, x = min(1, max(0, (R.s + reach) / all)), p = round(((reach + 4 * k) / all) * 50) / 50, W = $('where'); if (this.was.p !== p) { this.was.p = p; W.style.setProperty('--p', p); } this.ww = this.ww && this.iw === innerWidth ? this.ww : ((this.iw = innerWidth), W.clientWidth); W.firstElementChild.style.transform = `translateX(${(x * this.ww).toFixed(1)}px)`;
  }
  // One line, only when it helps.
  advice(ride) { const R = ride.R, k = ride.wave.K, d = ride.gap(); if (R.crash || R.air) return ''; if (R.tube > 0.4) return `Barrel ${R.tube.toFixed(1)} s`; if (R.foam > 0.15) return 'White water. Push up to race ahead'; if (R.s > 21 * k) return 'Too far ahead. Cut back, or pull back and wait'; if (d < 1.5 * k && ride.wave.B < 2.5 && R.v * Math.cos(R.f) < R.vb) return 'The foam is close. Drop for speed'; return ''; }
  lesson(L, dt) {
    if ((this.sayT -= dt) <= 0) $('say').classList.add('off'); if (!L) return; const s = L.step, teach = L.show && s, dir = teach && s.dir; const text = L.gt > 0 && !(teach && L.gt < 0.7) ? L.good : teach ? ((this.dev === 'touch' && s.touch) || s.say).replace('the button', BUTTON[this.dev]).replace('Press again', `Press ${BUTTON[this.dev]} again`) : ''; $('card').hidden = !text; $('card').classList.toggle('good', text !== '' && text === L.good); if (text) this.put('ltext', text); const f = `${round((100 * max(0, L.i)) / L.total)}%`; if (this.was.far !== f) { this.was.far = f; $('far').style.width = f; }
    const key = teach && text !== L.good ? L.i : -1; if (key !== this.was.step) { this.was.step = key; const on = key >= 0; document.body.classList.toggle('teach', !!(on && dir)); document.body.classList.toggle('sway', !!(on && dir === 'spin')); document.body.classList.toggle('b', !!(on && s.button)); if (on && Array.isArray(dir)) { $('ring').style.setProperty('--tx', dir[0]); $('ring').style.setProperty('--ty', -dir[1]); } $('lkeys').replaceChildren(...(on ? s.keys : []).map((k) => { const e = document.createElement('kbd'); e.textContent = this.dev === 'pad' ? (k === 'Space' ? 'A' : { A: '←', D: '→', W: '↑', S: '↓' }[k]) : k; return e; })); }
  }
  // The ring under the left thumb and the button under the right one.
  hands(input, ride) {
    this.device(input.device); if (input.device !== 'touch' || !input.live) return; const s = input.stick, ring = $('ring'), kn = ring.firstElementChild, W = innerWidth, H = innerHeight, tall = W < H, r = input.reach(), hx = tall ? W * 0.27 : max(W * 0.13, 92), hy = tall ? H - 150 : H - max(H * 0.30, 96), x = s ? s.bx : hx, y = s ? s.by : hy; ring.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; ring.classList.toggle('held', !!s);
    if (s) { let dx = s.x - s.bx, dy = s.y - s.by; const d = hypot(dx, dy), m = min(1, r / (d || 1)); kn.style.transform = `translate(${(dx * m).toFixed(1)}px,${(dy * m).toFixed(1)}px)`; } else if (kn.style.transform) kn.style.transform = ''; const air = !!ride.R.air, act = $('act'); act.classList.toggle('held', input.btn != null); act.classList.toggle('air', air); if (this.was.act !== air) { this.was.act = air; act.firstElementChild.textContent = air ? 'Grab' : 'Jump'; }
  }
  device(d) { if (this.dev === d) return; this.dev = d; document.body.classList.toggle('touch', d === 'touch'); this.was.step = null; $('keys').textContent = d === 'touch' ? 'Left thumb: push where you want to go. Right thumb: hold Jump on the way up, press it in the air to grab.' : d === 'pad' ? 'Left stick: push where you want to go. A: jump, and grab in the air. Menu button: pause.' : 'A and D climb and drop, W races ahead, S stalls, S with A or D cuts back. Hold Space to jump, press it in the air to grab. P pauses, R starts again, M mutes.'; }
}
