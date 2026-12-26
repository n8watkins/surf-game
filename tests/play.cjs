// Opens the real page and plays it: the lesson with real keys, then every break with a bot, at desktop and phone sizes.
// Needs Playwright (npm i playwright). Pictures land in shots/. node tests/play.cjs [low|medium|high]
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const Q = process.argv[2] || 'low', PORT = 8123, root = path.join(__dirname, '..'), shots = path.join(root, 'shots'), bad = [], IDS = ['waikiki', 'uluwatu', 'pipeline', 'teahupoo', 'skeleton'];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad.push(what); };

(async () => {
  fs.mkdirSync(shots, { recursive: true }); const server = spawn(process.execPath, [path.join(root, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 500));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (w, h, touch) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(); p.setDefaultTimeout(240000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) p.errors.push(m.text()); }); await p.route(/googleapis|gstatic/, (r) => r.abort());
    await p.goto(`http://localhost:${PORT}/index.html?q=${Q}`); await p.waitForFunction(() => window.offshore?.state === 'title'); await p.evaluate(() => { offshore.held = true; }); return p; // held: the page's own clock stands still and the test drives it
  };
  const to = (p, state) => p.waitForFunction((s) => offshore.state === s && !offshore.busy, state);

  { // The lesson, a third of a second after each prompt, with real keys.
    const p = await open(1280, 720); await p.click('#learn'); await to(p, 'lesson'); const down = new Set(), press = async (want) => { for (const k of [...down]) if (!want.includes(k)) { await p.keyboard.up(k); down.delete(k); } for (const k of want) if (!down.has(k)) { await p.keyboard.down(k); down.add(k); } }; let r, seen = -1, wait = 0;
    for (let i = 0; i < 900; i++) { r = await p.evaluate(() => { for (let k = 0; k < 6; k++) offshore.tick(1 / 60); const L = offshore.lesson; return { state: offshore.state, i: L ? L.i : -1, show: !!(L && L.show), spin: L?.step?.dir === 'spin', keys: L?.step?.keys || [], falls: offshore.ride.R.n.falls }; }); if (r.state !== 'lesson') break; if (r.i !== seen) { seen = r.i; wait = 0; } if (r.show) wait++; await press(r.show && wait > 3 ? (r.spin ? ['a'] : r.keys.map((k) => (k === 'Space' ? k : k.toLowerCase()))) : []); }
    await press([]); check(r.state === 'done' && r.falls === 0, 'the lesson can be finished with the keyboard, without a fall'); check(await p.evaluate(() => offshore.store.taught === 1), 'and is remembered'); check(!p.errors.length, 'no errors ' + p.errors.join(' | ')); await p.context().close();
  }
  for (const [name, w, h, touch] of [['desktop', 1280, 720, 0], ['sideways', 844, 390, 1], ['upright', 390, 844, 1], ['small', 360, 640, 1]]) {
    const p = await open(w, h, touch), pic = (n) => p.screenshot({ path: path.join(shots, `${name}-${n}.png`) }), run = (sec, until) => p.evaluate(([sec, until]) => { const g = offshore, f = until && new Function('R', 'g', 'return ' + until); for (let i = 0; i < sec * 60; i++) { g.tick(1 / 60, g.bot.think()); if (f && f(g.ride.R, g)) break; } g.paint(); return g.state; }, [sec, until]);
    // Nothing may stick out of the screen, and everything to press has to be big enough for a thumb.
    const fits = () => p.evaluate(() => { const o = []; for (const e of document.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (!r.width || e.closest('[hidden]') || e.closest('#breaks')) continue; if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) o.push(e.id + ' sticks out'); if (r.height < 40) o.push(e.id + ' is small'); } if (document.documentElement.scrollWidth > innerWidth) o.push('the page is too wide'); return o; });
    await run(4); await pic('title'); check(!(await fits()).length, `${name}: title fits ${(await fits()).join(', ')}`);
    for (const id of name === 'small' ? ['pipeline'] : IDS) {
      await p.click('#break-' + id); await p.waitForFunction((id) => offshore.break.id === id && !offshore.busy, id); const said = await p.evaluate(() => [document.getElementById('bname').textContent, offshore.break.name, document.querySelector('#breaks [aria-pressed=true]').id]); check(said[0] === said[1] && said[2] === 'break-' + id, `${name}: choosing ${said[1]} says ${said[0]}`); await p.click('#go'); await to(p, 'run'); await run(200, id === 'waikiki' ? 'R.n.snap>1&&R.snap>.1' : 'R.tube>1.4'); await pic(id); if (id === 'pipeline') { check(!(await fits()).length, `${name}: ride fits ${(await fits()).join(', ')}`); await p.evaluate(() => offshore.pause()); await pic('pause'); check(!(await fits()).length, `${name}: pause fits ${(await fits()).join(', ')}`); await p.click('#resume'); await to(p, 'run'); }
      const end = await run(240, 'g.state==="done"'), R = await p.evaluate(() => ({ score: offshore.ride.R.score, n: offshore.ride.R.n, best: offshore.store.of(offshore.break.id).best })); check(end === 'done' && R.score > 0 && R.best === R.score, `${name}: ${id} ridden to the end, ${R.score} points, ${R.n.falls} falls, longest barrel ${R.n.tube.toFixed(1)} s`); await run(2); await pic(id + '-end'); check(!(await fits()).length, `${name}: results fit ${(await fits()).join(', ')}`); await p.click('#beach2'); await to(p, 'title');
    }
    await p.click('#cog'); await pic('settings'); check(!(await fits()).length, `${name}: settings fit ${(await fits()).join(', ')}`); check(!p.errors.length, `${name}: no errors ${p.errors.join(' | ')}`); await p.context().close();
  }
  await b.close(); server.kill(); console.log(bad.length ? `\n${bad.length} failed` : '\nall good'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
