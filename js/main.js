// Puts the pieces together and starts them.
import { Game } from './game.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { BREAKS } from './breaks.js';

const KEY = 'offshore-2', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const store = { last: 'waikiki', taught: 0, auto: null, rec: {}, ...read(), save() { const { last, taught, auto, rec, set } = this; try { localStorage.setItem(KEY, JSON.stringify({ last, taught, auto, rec, set })); } catch { /* a private window forgets */ } }, of(id) { const r = (this.rec[id] ||= {}); r.best ||= 0; r.got ||= []; return r; } };
store.set = { q: 'auto', sound: 1, music: 1, help: 1, ...store.set }; const q = new URLSearchParams(location.search).get('q'); if (/^(low|medium|high)$/.test(q)) store.set.q = q;

const $ = (i) => document.getElementById(i), ui = new UI(store), sound = new Sound(store.set);
const input = new Input({
  area: $('area'), button: $('act'), device: (d) => ui.device(d),
  tap(t) {
    const s = game.state, set = !$('set').hidden; if (t === 'away') { if (s === 'run' || s === 'lesson') game.pause(); return; } if (t === 'mute') return ui.mute(); if (set) { if (t === 'pause' || t === 'back' || t === 'yes') ui.settings(false); return; }
    if (t === 'pause') s === 'pause' ? game.resume() : game.pause(); if (t === 'again' && (s === 'run' || s === 'done')) game.surf(); if (t === 'start') s === 'pause' ? game.resume() : s === 'title' ? game.surf() : s === 'done' && game.surf(); if (t === 'yes') { sound.start(); document.activeElement?.click?.(); } if (t === 'back' && (s === 'pause' || s === 'done')) game.title(); if ((t === 'prev' || t === 'next') && s === 'title') game.pick((BREAKS.findIndex((b) => b.id === store.last) + (t === 'next' ? 1 : BREAKS.length - 1)) % BREAKS.length);
  },
});
const game = (window.offshore = new Game({ box: $('view'), ui, input, sound, store })); ui.bind(game); ui.device(input.device);
addEventListener('pointerup', () => sound.start(), { passive: true }); addEventListener('keydown', () => sound.start()); document.addEventListener('visibilitychange', () => sound.away(document.hidden));
game.boot().then(() => { ui.sync(); game.title(); game.loop(performance.now()); }).catch((e) => { if (e.message === 'again') return; console.error(e); ui.fail(e.message === 'nogl' ? null : `Something went wrong while loading. ${e.message || e}`.slice(0, 220)); });
