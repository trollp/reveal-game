#!/usr/bin/env node
// Headless tests: run the game logic in Node with a stubbed browser and play
// through it.  Run from the game folder:   node tools/test-game.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..');

function makeEnv(storeInit = {}) {
  const any = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any, apply: () => any, set: () => true });
  const handlers = {}, store = { ...storeInit };
  const canvas = { getContext: () => any, style: {}, classList: { add() { }, remove() { } }, addEventListener() { }, width: 0, height: 0, getBoundingClientRect: () => ({ left: 0, top: 0, width: 768, height: 432 }) };
  const win = {
    innerWidth: 1536, innerHeight: 864,
    addEventListener: (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn),
    document: { getElementById: () => canvas, createElement: () => canvas, documentElement: {}, fullscreenElement: null },
    navigator: {}, location: { search: '' },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
    Image: class { set src(v) { } }, Audio: class { play() { return Promise.resolve(); } pause() { } },
    requestAnimationFrame: () => { }, performance: { now: () => 0 }, setTimeout: () => { }, MouseEvent: class { },
  };
  win.window = win;
  const ctx = vm.createContext(win);
  for (const f of ['config.js', 'level.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  const key = (type, code) => (handlers[type] || []).forEach(h => h({ code, ctrlKey: false, preventDefault() { } }));
  const G = win.__G;
  const held = new Set();
  const hold = (code, on) => { if (on && !held.has(code)) { held.add(code); key('keydown', code); } else if (!on && held.has(code)) { held.delete(code); key('keyup', code); } };
  return { G, key, hold, store, tap: code => { key('keydown', code); G.step(1); key('keyup', code); } };
}

let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const T = 32;

// ---------------------------------------------------------------- safety
let E = makeEnv();
ok(E.G.state === 'title', 'boots to title');
E.tap('Space'); ok(E.G.state === 'title', 'cannot start without a chosen answer');
E.tap('KeyO'); E.G.step(10); ok(E.G.state === 'title', 'quick O tap does not open operator menu');
E.key('keydown', 'KeyO'); E.G.step(120); ok(E.G.state === 'title', 'O held 1s: still title');
E.G.step(125); ok(E.G.state === 'operator', 'O held 2s: operator menu opens');
E.key('keyup', 'KeyO');
E.tap('Escape'); E.tap('F2'); ok(E.G.state === 'title', 'F2 ignored on title screen');
E.key('keydown', 'KeyO'); E.G.step(245); E.key('keyup', 'KeyO');
E.tap('F2'); ok(E.G.state === 'editor', 'F2 opens editor from operator menu');
E.tap('F2'); ok(E.G.state === 'operator', 'leaving editor with no answer goes back to operator');
E.tap('Digit2'); ok(E.store['bigReveal.choice'] === 'B', 'choice saved');
E.tap('Escape'); E.tap('Space'); ok(E.G.state === 'play', 'game starts once answer is set');
E = makeEnv(); E.G.start(); E.G.crateHit(0); E.G.crateHit(1);
ok(E.G.crate.state === 'closed', 'crate stays closed when no answer is set');
E = makeEnv({ 'bigReveal.choice': 'A' });
E.key('keydown', 'KeyO'); E.G.step(245); E.key('keyup', 'KeyO');
E.tap('KeyC'); ok(!('bigReveal.choice' in E.store), 'C clears the saved answer');

// ------------------------------------------------------- full playthrough
E = makeEnv({ 'bigReveal.choice': 'A' });
const G = E.G;
E.tap('Space');
ok(G.state === 'play', 'playthrough: started');
G.step(30);
ok(G.caption && /Hungary/.test(G.caption.text), 'opening caption: Hungary / Ukraine');

// run right, jumping now and then, until both are at the end of the dock
function runRight(untilX, maxSec, label) {
  let t = 0, captions = new Set();
  while (t < maxSec) {
    const jumpNow = Math.floor(t * 120) % 50 < 18;
    for (const c of ['KeyD', 'ArrowRight']) E.hold(c, true);
    for (const c of ['KeyW', 'ArrowUp']) E.hold(c, jumpNow);
    G.step(1); t += 1 / 120;
    if (G.caption) captions.add(G.caption.text);
    if (G.state !== 'play' || G.fade) break;
    if (G.players.every(p => p.x > untilX)) break;
  }
  for (const c of ['KeyD', 'ArrowRight', 'KeyW', 'ArrowUp']) E.hold(c, false);
  return { t, captions };
}
let r = runRight(1e9, 120, 'to the dock');
ok(!!G.fade || G.state === 'sail', `reached the dock and boarded (${r.t.toFixed(0)}s of running)`);
ok([...r.captions].some(c => /Stockholm/.test(c)) && [...r.captions].some(c => /first home/.test(c)) && [...r.captions].some(c => /sailboat/.test(c)), 'story captions shown on the way: Stockholm, first home, sailboat');
G.step(120 * 2);
ok(G.state === 'sail' && G.sail, 'sailing mini-game started');

// autopilot: player 1 steers to waypoints, player 2 keeps the sail in the green
const wps = [];
for (const [gx, gy] of G.GATES) wps.push([gx - 150, gy], [gx + 80, gy]);
wps.push([G.GOAL.x, G.GOAL.y]);
let wi = 0, st = 0, bumps = 0, lastBump = 0;
while (G.state === 'sail' && G.sail.phase === 'sail' && st < 200) {
  const s = G.sail, [wx, wy] = wps[Math.min(wi, wps.length - 1)];
  if (Math.hypot(wx - s.x, wy - s.y) < 70 && wi < wps.length - 1) wi++;
  const err = G.angDiff(Math.atan2(wy - s.y, wx - s.x), s.h);
  E.hold('KeyA', err < -0.05); E.hold('KeyD', err > 0.05);
  E.hold('ArrowLeft', s.sheet > s.ideal + 0.04); E.hold('ArrowRight', s.sheet < s.ideal - 0.04);
  if (s.bumpT > lastBump + 0.1) bumps++;
  lastBump = s.bumpT;
  G.step(1); st += 1 / 120;
}
for (const c of ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']) E.hold(c, false);
ok(G.sail && G.sail.phase === 'anchor', `sailed to Ekholmen in ${st.toFixed(0)}s, all ${G.sail && G.sail.gate} marks passed, ${bumps} bumps`);
ok(st < 75, 'a good crew makes it before the helping current kicks in (75s)');
ok(G.caption && /Ekholmen/.test(G.caption.text), 'caption: Ekholmen');
G.step(120 * 4);
ok(G.sail && G.sail.starP, 'a little star appears at dusk');
G.step(120 * 3);
ok(G.sail && G.sail.starP.landed, 'the star lands on the boat');
let w = 0; while ((G.state === 'sail' || G.fade) && w < 120 * 15) { G.step(1); w++; }
ok(G.state === 'play' && G.sailed, 'arrived in Rönninge');
ok(G.players.every(p => Math.abs(p.x - G.arrive().wx) < 80), 'both players on the Rönninge jetty');
ok(G.lilStar && !G.lilStar.hidden, 'the star follows them on land');

// walk to the crate in the back garden
const cr = G.crate;
r = runRight(cr.x - 40, 60, 'to the crate');
ok(G.players.every(p => p.x > cr.x - 60), `walked from the jetty to the back garden (${r.t.toFixed(0)}s)`);
ok([...r.captions].some(c => /Rönninge/.test(c)), 'caption: Rönninge');
G.step(60);
G.crateHit(0); G.crateHit(1);
ok(cr.state === 'drumroll', 'both bump the crate: drumroll');
G.step(120 * 2);
ok(G.lilStar.hidden, 'the star flies into the crate');
G.step(120 * 2.5);
ok(cr.state === 'open' && G.revealT > 0, 'crate bursts');
G.step(120 * 4);
const [a, b] = G.players, gap = (b.x + b.w / 2) - (a.x + a.w / 2);
ok(Math.abs(Math.abs(gap) - 22) < 3, `they walk together for the hug (gap ${gap.toFixed(0)}px)`);
ok(!G.lilStar.hidden, 'the star comes back to float above them');
G.step(120 * 6);
ok(G.palT === 1, 'world fully in the reveal colours');

// ------------------------------------------------- level sanity
E = makeEnv({ 'bigReveal.choice': 'A' }); E.G.start();
const T0 = E.G.tile;
ok(E.G.groundTop(88) === 9 * T, 'bonus ledge at row 9 (needs stacking)');
ok(E.G.groundTop(87) === 14 * T && E.G.groundTop(93) === 14 * T, 'nothing to climb next to the ledge');
let gapW = 0; for (let x = 147; x < 164; x++) if (!E.G.solid(T0(x, 14))) gapW++;
ok(gapW >= 15, `the sea is too wide to jump (${gapW} tiles)`);

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
