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
const KEYS = [{ l: 'KeyA', r: 'KeyD', j: 'KeyW' }, { l: 'ArrowLeft', r: 'ArrowRight', j: 'ArrowUp' }];
const ctr = p => p.x + p.w / 2;
const release = () => { for (const k of KEYS) for (const c of Object.values(k)) E.hold(c, false); };
const allCaptions = new Set();
const step = n => { for (let i = 0; i < n; i++) { G.step(1); if (G.caption) allCaptions.add(G.caption.text); } };

// both run right, jumping now and then, until they get past untilX or stop making progress
function runRight(untilX, maxSec) {
  let t = 0, best = -1, stuck = 0;
  while (t < maxSec) {
    const jumpNow = Math.floor(t * 120) % 50 < 18;
    for (const k of KEYS) { E.hold(k.r, true); E.hold(k.j, jumpNow); }
    step(1); t += 1 / 120;
    if (G.state !== 'play' || G.fade) break;
    const lead = Math.min(...G.players.map(ctr));
    if (lead > best + 2) { best = lead; stuck = 0; } else if ((stuck += 1 / 120) > 3) break;
    if (G.players.every(p => p.x > untilX)) break;
  }
  release();
  return t;
}
// one player walks to x (centre); optional jump on the way
function walkTo(i, x, maxSec = 8) {
  const p = G.players[i], k = KEYS[i];
  for (let t = 0; t < maxSec && Math.abs(ctr(p) - x) > 6; t += 1 / 120) {
    const d = x - ctr(p);
    E.hold(k.r, d > 6 && !(p.vx > 0 && d < 12)); E.hold(k.l, d < -6 && !(p.vx < 0 && d > -12));
    const ahead = Math.floor((d > 0 ? p.x + p.w + 4 : p.x - 4) / T), row = Math.floor((p.y + p.h - 8) / T);
    E.hold(k.j, Math.abs(d) > 20 && G.solid(G.tile(ahead, row)));     // hop up a step in the way
    step(1);
  }
  release(); step(30);
  const good = Math.abs(ctr(p) - x) <= 14;
  if (!good) console.log(`   walkTo(${i}, ${(x / T).toFixed(1)}) ended at ${(ctr(p) / T).toFixed(2)}, y ${(p.y / T).toFixed(2)}, vx ${p.vx | 0}, other at ${(ctr(G.players[1 - i]) / T).toFixed(2)}`);
  return good;
}
// player i climbs onto the other's head and jumps from there towards dir
function boostJump(i, dir) {
  const p = G.players[i], o = G.players[1 - i], k = KEYS[i];
  p.x = o.x; p.y = o.y - p.h - 2; p.vx = 0; p.vy = 0;           // standing on the partner's head
  step(20);
  const onHead = p.onPlayer === o || Math.abs(p.y + p.h - o.y) < 3;
  E.hold(k.j, true); if (dir) E.hold(dir > 0 ? k.r : k.l, true);
  step(70); release(); step(30);
  return onHead;
}
const onTopOf = (p, row) => p.ground && Math.abs(p.y + p.h - row * T) < 2;

// --- puzzle 1: hold the gate
runRight(1e9, 30);
ok(G.players.every(p => p.x < 38 * T), 'puzzle 1: running alone does not get past the gate');
ok(walkTo(1, 34.5 * T), `${'Nika'} steps on the first plate`);
ok(G.gateOpen.Q, 'the gate opens while she stands there');
ok(walkTo(0, 42.5 * T), 'Botond walks through to the plate on the other side');
ok(walkTo(1, 45 * T), 'Nika walks through while he holds it');
walkTo(0, 47 * T); step(60);
ok(!G.gateOpen.Q && G.players.every(p => p.x > 38 * T), 'both through, the gate closes behind them');

// --- puzzle 2: boost onto the wall, hold the plate, the other walks through the tunnel
runRight(1e9, 40);
ok(G.players.every(p => p.x < 88 * T), 'puzzle 2: running alone does not get past the wall');
ok(G.worn.cap === 0 && G.worn.badge === undefined, 'on the way: Botond got his PhD cap');
walkTo(1, 80 * T);
{ // a single jump is not enough
  const p = G.players[0]; walkTo(0, 85.5 * T);
  E.hold('KeyW', true); E.hold('KeyD', true); step(80); release(); step(40);
  ok(!onTopOf(p, 9), 'Botond cannot jump onto the wall on his own');
}
walkTo(0, 83 * T);
ok(walkTo(1, 86.8 * T), 'Nika stands at the foot of the wall');
ok(boostJump(0, 1), 'Botond climbs onto her head');
ok(onTopOf(G.players[0], 9), 'and with the boost jump reaches the top of the wall');
ok(walkTo(0, 90.5 * T), 'Botond stands on the plate on top');
ok(G.gateOpen.R, 'the tunnel gate opens');
ok(walkTo(1, 96.5 * T), 'Nika walks through the tunnel');
ok(walkTo(0, 94.5 * T), 'Botond jumps down on the other side');
ok(G.worn.badge === 1, 'Nika got her new job in front of the concert stage');

// --- puzzle 3: both plates at the same time; one is on a ledge
runRight(1e9, 40);
ok(G.players.every(p => p.x < 130 * T), 'puzzle 3: running alone does not get past the harbour gate');
ok(walkTo(1, 119.2 * T), 'Nika stands next to the ledge');
ok(boostJump(0, 1), 'Botond climbs onto her head');
ok(onTopOf(G.players[0], 9), 'and jumps up onto the ledge');
ok(walkTo(0, 121.5 * T), 'Botond on the ledge plate');
ok(!G.gateOpen.V, 'one plate is not enough');
ok(walkTo(1, 126.5 * T), 'Nika on the ground plate');
ok(G.gateOpen.V, 'both plates at once: the gate unlocks');
walkTo(0, 125 * T); walkTo(1, 128 * T);
ok(G.gateOpen.V, 'and stays open after they step off');

// --- on to the dock
runRight(138 * T, 60);
walkTo(1, 144 * T); walkTo(0, 145.5 * T); step(30);
const tr = 0;
if (!G.fade && G.state !== 'sail') console.log('   stuck at', G.players.map(p => `${(p.x / T).toFixed(2)},${(p.y / T).toFixed(2)} g=${p.ground}`).join(' | '));
ok(!!G.fade || G.state === 'sail', `reached the dock and boarded (${tr.toFixed(0)}s of running)`);
ok(!allCaptions.has('Botond, you came from Hungary.') && [...allCaptions].every(c => !/together\./i.test(c)), 'no Hungary/Ukraine or "Better together" captions');
ok([...allCaptions].some(c => /Stockholm/.test(c)) && [...allCaptions].some(c => /first home/.test(c)) && [...allCaptions].some(c => /sailboat/.test(c)), 'story captions on the way: Stockholm, first home, sailboat');
step(120 * 2);
ok(G.state === 'sail' && G.sail, 'sailing mini-game started');

// autopilot: player 1 steers to waypoints, player 2 keeps the sail in the green
const wps = [];
for (const [gx, gy] of G.GATES) wps.push([gx - 150, gy], [gx + 80, gy]);
wps.push([G.GOAL.x, G.GOAL.y]);
let wi = 0, st = 0, bumps = 0, lastBump = 0, tack = 0, tacks = 0, maxHeel = 0, irons = 0; const windDirs = [], windKn = [];
while (G.state === 'sail' && G.sail.phase === 'sail' && st < 200) {
  const s = G.sail, [wx, wy] = wps[Math.min(wi, wps.length - 1)];
  if (Math.hypot(wx - s.x, wy - s.y) < 70 && wi < wps.length - 1) { wi++; if (process.env.TRACE) console.log(`   wp ${wi} at ${st.toFixed(0)}s bumps ${bumps} irons ${irons.toFixed(1)} tacks ${tacks}`); }
  // upwind: sail close-hauled and tack when the mark is far enough to the other side
  const brg = Math.atan2(wy - s.y, wx - s.x), from = s.wind.dir + Math.PI, b = G.angDiff(brg, from);
  let want = brg;
  if (Math.abs(b) < 0.9) {
    if (!tack || (Math.sign(b) !== tack && Math.hypot(wx - s.x, wy - s.y) * Math.abs(Math.sin(b)) > 110)) { tack = Math.sign(b) || 1; tacks++; }
    want = from + tack * 0.9;
  } else tack = 0;
  maxHeel = Math.max(maxHeel, Math.abs(s.heel)); if (s.irons) irons += 1 / 120;
  windDirs.push(s.wind.dir); windKn.push(s.wind.speed / G.SEA.tws * 8);
  const err = G.angDiff(want, s.h);
  E.hold('KeyA', err < -0.05); E.hold('KeyD', err > 0.05);
  const goal = s.over > 0.2 ? s.sheet + 0.2 : s.ideal;
  E.hold('ArrowLeft', s.sheet > goal + 0.04); E.hold('ArrowRight', s.sheet < goal - 0.04);
  if (s.bumpT > lastBump + 0.1) bumps++;
  lastBump = s.bumpT;
  G.step(1); st += 1 / 120;
  if (process.env.TRACE && Math.floor(st * 120) % 240 === 0) console.log(`     t${st.toFixed(0)} x${s.x | 0} y${s.y | 0} h${s.h.toFixed(2)} v${s.v | 0} wind->${s.wind.dir.toFixed(2)} ${(s.wind.speed / 20).toFixed(1)}kn awa${s.awa.toFixed(2)} sheet${s.sheet.toFixed(2)}/${s.ideal.toFixed(2)} heel${s.heel.toFixed(2)} wp${wi} tack${tack}`);
}
for (const c of ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']) E.hold(c, false);
ok(G.sail && G.sail.phase === 'anchor', `sailed to Ekholmen in ${st.toFixed(0)}s, all ${G.sail && G.sail.gate} marks passed, ${bumps} bumps`);
{
  const spread = Math.max(...windDirs) - Math.min(...windDirs);
  console.log(`   wind ${Math.min(...windKn).toFixed(1)}-${Math.max(...windKn).toFixed(1)} kn, direction range ${(spread * 57.3).toFixed(0)} deg, ${tacks} tack(s), in irons ${irons.toFixed(1)}s, max heel ${maxHeel.toFixed(2)}`);
  ok(spread > 2 && tacks >= 1, 'the wind changes along the way, with a headwind leg that needs tacking');
  ok(Math.max(...windKn) - Math.min(...windKn) > 5, 'the wind strength changes');
  ok(maxHeel > 0.6, 'the boat heels hard in strong wind');
}
ok(st < G.ASSIST_AFTER, `a good crew makes it before the helping current kicks in (${G.ASSIST_AFTER}s)`);
ok(!G.caption || !/favourite/.test(G.caption.text + (G.caption.sub || '')), 'no caption at Ekholmen');
G.step(120 * 3.8);
ok(G.sail && G.sail.night === 1 && !G.sail.starP && !G.fade, 'night falls at Ekholmen first');
G.step(120 * 1.2);
ok(G.sail && G.sail.starP && !G.fade, 'then a star falls in the starry night, before moving on');
let w = 0; while ((G.state === 'sail' || G.fade) && w < 120 * 15) { G.step(1); w++; }
ok(G.state === 'play' && G.sailed, 'arrived in Rönninge');
ok(G.players.every(p => Math.abs(p.x - G.arrive().wx) < 80), 'both players on the Rönninge jetty');

// walk to the crate in the back garden
const cr = G.crate;
// --- the nursery: in through the front door
runRight(cr.x - 40, 30);
ok(!!G.fade, 'at the house, the front door leads inside');
while (G.fade) step(1);
const N = G.nursery, leftOf = () => N.left / N.total;
ok(N.active && N.phase === 'tear', 'in the nursery: tear off the old wallpaper');
ok(G.players.every(p => p.x > 238 * T && p.x < 262 * T), 'both are in the room');
// alone: one walks and jumps across the whole room
function sweepAlone(i) {
  const k = KEYS[i];
  for (const target of [259.5, 239.5, 259.5]) {
    for (let t = 0; t < 6 * 120 && Math.abs(ctr(G.players[i]) - target * T) > 10; t++) {
      E.hold(target * T > ctr(G.players[i]) ? k.r : k.l, true); E.hold(target * T > ctr(G.players[i]) ? k.l : k.r, false);
      E.hold(k.j, t % 40 < 25); step(1);
    }
    release(); step(30);
  }
}
const topRowLeft = () => { let c = 0; for (let i = 0; i < 44; i++) if (N.cells[i] === (N.phase === 'tear' ? 0 : 1)) c++; return c; };
sweepAlone(0); sweepAlone(1);
ok(N.phase === 'tear' && topRowLeft() > 30 && leftOf() > 0.15, `alone you can't reach the top (${(leftOf() * 100).toFixed(0)}% left, top row untouched)`);
// together: Nika walks along the wall, Botond jumps off her head
function sweepTogether(phase) {
  for (let pass = 0; pass < 3 && N.phase === phase; pass++)
    for (let x = 240; x <= 260 && N.phase === phase; x += 1.25) { walkTo(1, x * T); walkTo(0, (x - 1.5) * T); boostJump(0, 0); }
}
sweepTogether('tear');
ok(N.phase === 'paint', 'together you tear it all off, right up to the ceiling');
sweepAlone(0); sweepAlone(1);
sweepTogether('paint');
ok(N.phase === 'done', 'and paint every wall');
for (let t = 0; t < 120 * 10 && (N.active || G.fade); t++) step(1);
ok(N.done && !N.active && G.players.every(p => p.x > 192 * T && p.x < 200 * T), 'the room is ready; back out into the garden');
ok([...allCaptions].some(c => /littlevän/.test(c)), 'caption: all ready for littlevän');
const tw = runRight(cr.x - 40, 60);
ok(G.players.every(p => p.x > cr.x - 60), `walked from the jetty to the back garden (${tw.toFixed(0)}s)`);
ok([...allCaptions].some(c => /Rönninge/.test(c)), 'caption: Rönninge');
G.step(60);
G.crateHit(0); G.crateHit(1);
ok(cr.state === 'drumroll', 'both bump the crate: drumroll');
G.step(120 * 4.5);
ok(cr.state === 'open' && G.revealT > 0, 'crate bursts');
G.step(120 * 4);
const [a, b] = G.players, gap = (b.x + b.w / 2) - (a.x + a.w / 2);
ok(Math.abs(Math.abs(gap) - 14) < 3, `they walk together for the hug (gap ${gap.toFixed(0)}px)`);
ok(a.hugging && b.hugging, 'and hug');
G.step(120 * 6);
ok(G.palT === 1, 'world fully in the reveal colours');

// ------------------------------------------------- level sanity
E = makeEnv({ 'bigReveal.choice': 'A' }); E.G.start();
const T0 = E.G.tile;
ok(E.G.groundTop(88) === 9 * T && E.G.groundTop(121) === 9 * T, 'wall and ledge tops at row 9 (need stacking)');
ok(E.G.groundTop(87) === 14 * T && E.G.groundTop(119) === 14 * T && E.G.groundTop(123) === 14 * T, 'nothing to climb next to them');
let gapW = 0; for (let x = 147; x < 164; x++) if (!E.G.solid(T0(x, 14))) gapW++;
ok(gapW >= 15, `the sea is too wide to jump (${gapW} tiles)`);

// ------------------------------------------------------- no soft-lock at the wall
{
  const E3 = makeEnv({ 'bigReveal.choice': 'A' }), G3 = E3.G; E3.tap('Space'); G3.step(10);
  const [b, n] = G3.players;
  const put = (q, wx) => { q.x = wx - q.w / 2; q.y = G3.groundTop(Math.floor(wx / T)) - q.h - 1; q.vx = q.vy = 0; };
  put(b, 85 * T); put(n, 93.9 * T); G3.step(30);    // one went over without holding the plate
  ok(!G3.gateOpen.R, 'wall: one on each side, tunnel closed');
  const hold = (keys, n) => { keys.forEach(c => E3.hold(c, true)); G3.step(n); keys.forEach(c => E3.hold(c, false)); };
  E3.hold('ArrowUp', true); G3.step(14); E3.hold('ArrowLeft', true); G3.step(14); E3.hold('ArrowLeft', false); E3.hold('ArrowUp', false); G3.step(40);
  ok(n.ground && Math.abs(n.y + n.h - 11 * T) < 2, 'from the far side, the lower stone can be climbed alone');
  E3.hold('ArrowUp', true); G3.step(10); E3.hold('ArrowLeft', true); G3.step(25); E3.hold('ArrowLeft', false); E3.hold('ArrowUp', false); G3.step(40);
  ok(n.ground && Math.abs(n.y + n.h - 9 * T) < 2, 'and from it, the top of the wall');
  for (let i = 0; i < 300 && Math.abs(n.x + n.w / 2 - 90.5 * T) > 6; i++) { const d = 90.5 * T - (n.x + n.w / 2); E3.hold('ArrowLeft', d < -6); E3.hold('ArrowRight', d > 6); G3.step(1); }
  E3.hold('ArrowLeft', false); E3.hold('ArrowRight', false); G3.step(20);
  ok(G3.gateOpen.R, 'the plate on top opens the tunnel for the one left behind');
  for (let i = 0; i < 240 && b.x < 91.5 * T; i++) { E3.hold('KeyD', true); G3.step(1); }
  E3.hold('KeyD', false);
  ok(b.x > 91 * T, 'and the other walks through: nobody is stuck');
}
// ------------------------------------------------------- milestones
{
  const E2 = makeEnv({ 'bigReveal.choice': 'A' }), G2 = E2.G; E2.tap('Space'); G2.step(10);
  const cap = G2.props.find(p => p.item === 'cap'), [b, n] = G2.players;
  const put = (q, wx) => { q.x = wx - q.w / 2; q.y = G2.groundTop(Math.floor(wx / T)) - q.h - 1; q.vx = q.vy = 0; };
  put(b, cap.wx - 4 * T); put(n, cap.wx + 16); G2.step(20);
  ok(!cap.taken, 'Nika cannot take the PhD cap');
  put(n, cap.wx - 4 * T); put(b, cap.wx + 16); G2.step(20);
  ok(cap.taken && G2.worn.cap === 0, 'Botond can');
  const pub = G2.props.find(p => p.type === 'pub');
  put(n, pub.wx + 3.2 * T); put(b, pub.wx - 3 * T); G2.step(20);
  ok(!pub.drunk, 'the third pint waits for Botond');
  put(b, pub.wx + 3.2 * T); G2.step(30);
  ok(pub.drunk, 'Botond takes it: egészségedre!');
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
