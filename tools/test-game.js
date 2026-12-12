#!/usr/bin/env node
// Headless tests: run the game logic in Node with a stubbed browser and play
// through it.  Run from the game folder:   node tools/test-game.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..');

function makeEnv(storeInit = {}) {
  const any = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any, apply: () => any, set: () => true });
  const handlers = {}, store = { ...storeInit }, padsRef = { list: [] };
  const canvas = { getContext: () => any, style: {}, classList: { add() { }, remove() { } }, addEventListener() { }, width: 0, height: 0, getBoundingClientRect: () => ({ left: 0, top: 0, width: 768, height: 432 }) };
  const win = {
    innerWidth: 1536, innerHeight: 864,
    addEventListener: (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn),
    document: { getElementById: () => canvas, createElement: () => canvas, documentElement: {}, fullscreenElement: null },
    navigator: { getGamepads: () => padsRef.list }, location: { search: '' },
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
  return { G, key, hold, store, padsRef, tap: code => { key('keydown', code); G.step(1); key('keyup', code); } };
}

let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const T = 32;

// ---------------------------------------------------------------- safety
let E = makeEnv();
ok(E.G.state === 'title', 'boots to title');
E.tap('KeyO'); E.G.step(10); ok(E.G.state === 'title', 'quick O tap does not open operator menu');
E.key('keydown', 'KeyO'); E.G.step(120); ok(E.G.state === 'title', 'O held 1s: still title');
E.G.step(125); ok(E.G.state === 'operator', 'O held 2s: operator menu opens');
E.key('keyup', 'KeyO');
E.tap('Escape'); E.tap('F2'); ok(E.G.state === 'title', 'F2 ignored on title screen');
E.key('keydown', 'KeyO'); E.G.step(245); E.key('keyup', 'KeyO');
E.tap('F2'); ok(E.G.state === 'editor', 'F2 opens editor from operator menu');
E.tap('Escape'); E.tap('Escape'); E = makeEnv(); E.tap('Space');
ok(E.G.state === 'play', 'the game starts straight away: nothing to set up, nothing is revealed');
ok(!E.G.crate, 'there is no reveal crate any more');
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

// --- the nursery: in through the front door
runRight(1e9, 30);
ok([...allCaptions].some(c => /Rönninge/.test(c)), 'caption: Rönninge');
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
ok([...allCaptions].some(c => /minivän/.test(c)), 'caption: all ready for minivän');
// --- the ending: the living room, everyone is there, Johan and the cake
for (let t = 0; t < 120 * 10 && (N.active || G.fade); t++) step(1);
const L = G.living;
ok(N.done && L.active, 'then: the living room');
ok(G.players.every(p => p.x > 269 * T && p.x < 291 * T), 'Botond and Nika are in front of the TV');
ok(L.guests.length >= 5, `friends are there too (${L.guests.length} + Johan)`);
step(120 * 2);
const stuck = G.players.map(p => p.x);
for (const k of KEYS) { E.hold(k.r, true); E.hold(k.j, true); } step(120); release();
ok(G.players.every((p, i) => Math.abs(p.x - stuck[i]) < 1), 'they just watch: no walking off');
ok(!L.cake, 'no cake yet');
step(120 * 4);
ok(L.cake, 'Johan pulls the cake out of thin air');
step(120 * 4);
ok(L.t > 7.2, '"Time to cut the cake!"');
ok(G.revealT < 0 && G.palT !== undefined, 'and nothing was revealed: no pink, no blue');
step(120 * 8);
ok(L.active && G.state === 'play' && !G.fade, 'the picture stays a while: now the real cake comes in');
E.hold('KeyL', true); step(120 * 1); E.hold('KeyL', false); step(60);
ok(!G.fade && L.active, 'a short press of L does nothing');
// --- level 2 comes by itself, 20 s after "Time to cut the cake!"
for (let t = 0; t < 120 * 20 && !G.fade; t++) step(1);
ok(!!G.fade && L.t > 7.2 + 19 && L.t < 7.2 + 21, `level 2 starts by itself (${(L.t - 7.2).toFixed(1)} s after the line)`);
for (let t = 0; t < 120 * 10 && G.fade; t++) step(1);
ok(!L.active && G.players.every(p => p.x < 236 * T) && G.fade === null, 'spring: back in the garden');
ok(G.caption && /It's time, let's drive to the hospital!/.test(G.caption.text), 'out in the garden: "It\'s time, let\'s drive to the hospital!"');
ok(!G.crate, 'still no crate anywhere');
const carProp = G.props.find(p => p.type === 'car');
const tw = runRight(carProp.wx + 2 * T, 30);
ok(!!G.fade, `both walk to the car (${tw.toFixed(0)}s)`);
while (G.fade || G.state !== 'drive') { step(1); if (G.state === 'title') break; }
ok(G.state === 'drive' && G.drive, 'the drive to the hospital starts');
const scoreBefore = G.score;
const D = driveToHospital(E, G);
ok(D.parked, `drove to Södertälje sjukhus and parked in ${D.t.toFixed(1)}s (timer ${G.DRIVE_TIME}s): ${D.coins} coins, ${D.reds} red light(s), ${D.cramps} cramps, ${D.bumps} bumps, max ${D.vmax | 0} px/s`);
ok(D.t > 40 && D.t < 80, 'a good drive takes about a minute');
ok(D.cramps >= 5, `the cramps come more and more often (${D.cramps})`);
ok(D.minVig > 0.45, `hammering the button keeps the view open enough (darkest ${D.minVig.toFixed(2)})`);
ok(G.score === scoreBefore + D.coins - 2 * D.reds, 'coins count, red lights cost 2');
for (let t = 0; t < 120 * 10 && (G.state === 'drive' || G.fade); t++) step(1);
ok(G.state === 'play' && G.inHosp, 'cut to the hospital corridor');
ok(G.players.every(p => p.x > 296 * T && p.x < 322 * T), 'both are in the corridor');
ok(G.caption && /maternity ward/.test(G.caption.text), 'caption: the maternity ward');
runRight(304 * T, 10); runRight(318 * T, 10);
ok(!!G.hospEnd, 'near the delivery ward doors the scene takes over');
ok(G.nurses && G.nurses.length === 2, 'two nurses wait at the doors');
{ const H = G.hospEnd;
  for (let t = 0; t < 120 * 10 && H.phase === 'in'; t++) step(1);
  ok(H.phase === 'inside', 'Botond and Nika walk in through the doors');
  step(120 * 2);
  ok(H.alpha === 0 && G.nurses.every(n => n.a === 0), 'the nurses follow them in');
  for (let t = 0; t < 120 * 6 && !H.cried; t++) step(1);
  ok(H.cried, 'a few seconds later: a baby cries');
  for (let t = 0; t < 120 * 6 && H.phase !== 'out'; t++) step(1);
  ok(H.phase === 'out' && H.born, 'they come out holding the baby');
  for (let t = 0; t < 120 * 10 && !H.arrT; t++) step(1);
  ok(!!H.arrT && H.alpha === 1, 'and stop in the corridor');
  step(120 * 3.5);
  ok(G.revealT < 0, '"Now you are three!", and still nothing revealed'); }

// ------------------------------------------------- the drive (autopilot)
// Botond: pure pursuit along the route, slowing for bends; Nika: hammers the right
// button about 7 times a second during each cramp. Then parks in the bay nearest the entrance.
function driveToHospital(E, G, opts = {}) {
  const RT = G.RT, S = RT.S, d0 = G.drive;
  const KEY = ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp'];
  const out = { t: 0, parked: false, coins: 0, reds: 0, cramps: 0, bumps: 0, vmax: 0, minVig: 1 };
  let lastBump = 0, crampSeen = 0, phase = 'road', sp = RT.spots.find(s => s.free && s.side === 'R' && s.k === 8);
  const L = RT.lot, toLot = (x, y) => [(x - L.x) * L.fx + (y - L.y) * L.fy, (x - L.x) * L.rx + (y - L.y) * L.ry], fromLot = (u, w) => [L.x + L.fx * u + L.rx * w, L.y + L.fy * u + L.ry * w];
  for (let n = 0; n < 120 * 150; n++) {
    const d = G.drive; if (!d || d.phase === 'parked') break;
    let tx, ty, vt;
    const [cu, cw] = toLot(d.x, d.y);
    if (phase === 'road' && cu > 30 && Math.abs(cw) < 200) phase = 'aisle';
    if (phase === 'road') {
      const look = 90 + Math.max(0, d.v) * 0.28, j = RT.idxAt(d.s + look);
      tx = S[j].x; ty = S[j].y;
      const vm = { town: 430, ramp: 420, motorway: 800, city: 420 }[S[d.idx].kind];
      vt = vm;
      for (let k = d.idx; k < S.length && S[k].s < d.s + 200 + d.v * 0.9; k += 2) {
        const bnd = Math.abs(G.angDiff2(S[Math.min(S.length - 1, k + 8)].h, S[Math.max(0, k - 8)].h));
        if (bnd > 0.22) vt = Math.min(vt, 120 + 1.05 * Math.max(0, S[k].s - d.s) + (1.4 - Math.min(1.4, bnd)) * 160);
      }
      if (S.length - d.idx < 30) vt = Math.min(vt, 180);
    } else if (phase === 'aisle') {
      [tx, ty] = fromLot(sp.u - 40, -40); vt = 150;
      if (Math.hypot(cu - (sp.u - 40), cw + 40) < 26) phase = 'in';
      if (cu > sp.u - 40) phase = 'in';
    } else {
      [tx, ty] = fromLot(sp.u, sp.w + 60); vt = Math.abs(cw - sp.w) < 50 ? 40 : 75;
      if (cw > sp.w - 4) vt = 0;
    }
    const err = G.angDiff2(Math.atan2(ty - d.y, tx - d.x), d.h);
    E.hold('KeyA', err < -0.04); E.hold('KeyD', err > 0.04);
    E.hold('KeyW', d.v < vt - 10); E.hold('KeyS', d.v > vt + 30 || (vt === 0 && d.v > 2));
    // Nika
    if (d.cramp && d.cramp.t > 0.3 && n % 17 === 0 && !opts.noNika) E.tap(KEY[d.cramp.btn]);
    if (d.cramp) out.minVig = Math.min(out.minVig, d.vig);
    if (d.cramps > crampSeen) crampSeen = d.cramps;
    if (d.bumpT > lastBump + 0.1) out.bumps++;
    lastBump = d.bumpT; out.vmax = Math.max(out.vmax, d.v);
    G.step(1);
    if (process.env.TRACE && n % 240 === 0) console.log(`     t${d.t.toFixed(0)} s${d.s | 0}/${RT.len | 0} v${d.v | 0} ${S[d.idx].leg.name} ${phase} lot ${cu | 0},${cw | 0}`);
  }
  for (const k of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) E.hold(k, false);
  const d = G.drive;
  if (d) { out.t = d.t; out.parked = d.phase === 'parked'; out.coins = d.coinsGot; out.reds = d.reds; out.cramps = d.cramps; }
  return out;
}
{
  // skip straight to the drive from the operator menu
  const E4 = makeEnv({ 'bigReveal.choice': 'B' }), G4 = E4.G;
  E4.key('keydown', 'KeyO'); G4.step(245); E4.key('keyup', 'KeyO');
  E4.tap('KeyD');
  ok(G4.state === 'drive' && G4.drive && G4.drive.phase === 'ready', 'operator D: straight to the drive');
  G4.step(120 * 3.2);
  ok(G4.drive.phase === 'go', '3-2-1, go');
  const R = G4.RT;
  console.log(`   route ${(R.len / 1000).toFixed(1)}k px, ${R.S.length} samples, ${R.items.length} houses/trees, ${R.stubs.length} side streets, ${R.lights.length} lights, ${R.coins.length} coins, real ${(R.S[R.S.length - 1].m / 1000).toFixed(1)} km`);
  ok(R.mans.some(m => /Salemsvägen/.test(m.text)) && R.mans.some(m => /E4\/E20/.test(m.text)) && R.mans.some(m => /Rosenborgsgatan/.test(m.text)), 'the GPS names the real streets');
  // a cramp: ignored, the view closes; hammering the right button fights it back but the
  // edges stay dark; a wrong button makes it worse; after 5-6 s it passes
  const d = G4.drive; d.nextCramp = d.t;
  G4.step(2);
  ok(!!d.cramp && d.cramp.len >= 5 && d.cramp.len <= 6, `a cramp comes (${d.cramp && d.cramp.len.toFixed(1)}s)`);
  G4.step(120 * 1.6);
  const v1 = d.vig;
  ok(v1 < 0.6, `ignored, the view closes in (${v1.toFixed(2)})`);
  const KEY = ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp'];
  E4.tap(KEY[(d.cramp.btn + 1) % 4]);
  ok(d.cramp && d.vig < v1 - 0.1, 'the wrong button makes it worse');
  E4.tap(KEY[d.cramp.btn]); G4.step(1);
  ok(d.cramp && d.vig > v1 - 0.06, 'one right press is not the end of it: the cramp goes on');
  let lo = 1, hi = 0;
  for (let k = 0; k < 120 * 2; k++) { if (k % 16 === 0) E4.tap(KEY[d.cramp.btn]); else G4.step(1); if (k > 120) { lo = Math.min(lo, d.vig); hi = Math.max(hi, d.vig); } }
  ok(lo > 0.55 && hi <= 0.76, `pressing fast: the view opens, only the edges stay dark (${lo.toFixed(2)}..${hi.toFixed(2)})`);
  let lo2 = 1;
  for (let k = 0; k < 120 * 1.2 && d.cramp; k++) { if (k % 60 === 0) E4.tap(KEY[d.cramp.btn]); else G4.step(1); lo2 = Math.min(lo2, d.vig); }
  ok(lo2 < lo - 0.15, `too slow: the view narrows (${lo2.toFixed(2)})`);
  for (let k = 0; k < 120 * 4 && d.cramp; k++) G4.step(1);
  ok(!d.cramp && d.cramp === null, 'after 5-6 s the cramp passes');
  G4.step(120 * 1.5);
  ok(d.vig > 0.95, 'and the view opens again');
  // gamepads (standard mapping, as Chrome reports a DualShock 4 / DualSense): R2 / L2 analogue,
  // left stick steers; Nika's pad: 0 cross, 1 circle, 2 square, 3 triangle
  const pad = (i, over = {}) => ({ index: i, id: 'Wireless Controller (STANDARD GAMEPAD)', mapping: 'standard', axes: [over.ax || 0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, n) => ({ pressed: (over.b || {})[n] > 0.1, value: (over.b || {})[n] || 0 })) });
  E4.padsRef.list = [pad(0, { b: { 9: 1 } }), null]; G4.step(1);
  E4.padsRef.list = [pad(0), pad(1, { b: { 9: 1 } })]; G4.step(1);
  E4.padsRef.list = [pad(0, { b: { 7: 0.8, 6: 0.3 }, ax: -0.6 }), pad(1, { b: { 3: 1 } })]; G4.step(1);
  const I0 = G4.inp[0], I1 = G4.inp[1];
  ok(Math.abs(I0.gas - 0.8) < 1e-6 && Math.abs(I0.brake - 0.3) < 1e-6 && I0.steer < -0.5 && I0.steer > -0.6, `pad 1: R2 gas ${I0.gas}, L2 brake ${I0.brake}, stick steer ${I0.steer.toFixed(2)}`);
  ok(I1.faceP[3] && I1.face[3] && !I1.face[0], 'pad 2: triangle pressed');
  G4.step(1);
  ok(!I1.faceP[3] && I1.face[3], 'held: counts once');
  E4.padsRef.list = [pad(0), pad(1)]; G4.step(1);
  // the clock: orange under a minute, red under 45 s; after 1:30 the car helps
  d.t = G4.DRIVE_TIME + 1; G4.step(2);
  ok(d.assist, 'time is up: the car helps you along');
}
{
  // parking: only a free bay, straight, counts
  const E5 = makeEnv({ 'bigReveal.choice': 'A' }), G5 = E5.G;
  E5.key('keydown', 'KeyO'); G5.step(245); E5.key('keyup', 'KeyO'); E5.tap('KeyD'); G5.step(120 * 3.2);
  const d = G5.drive, R = G5.RT, L = R.lot;
  const put = (sp, ang) => { d.x = sp.x; d.y = sp.y; d.h = L.a + ang; d.v = 0; d.idx = R.S.length - 1; };
  const taken = R.spots.find(s => !s.free), free = R.spots.find(s => s.free);
  put(free, 0.9); G5.step(120);
  ok(d.phase === 'go', 'crooked in a free bay: not parked yet');
  put(free, Math.PI / 2); G5.step(120);
  ok(d.phase === 'parked', 'straight in a free bay: parked');
  G5.step(120 * 6);
  ok(G5.state === 'play' && G5.inHosp && R.solids.length > 10, 'then on to the hospital corridor');
}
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
// ------------------------------------------- after the hospital: at home with minivän
{
  const E7 = makeEnv({}), G7 = E7.G, st = n => G7.step(n);
  // the hospital hands over to the drive home
  E7.tap('Digit0'); st(30);
  G7.players.forEach((p, i) => { p.x = (309 + i) * T; });
  for (let t = 0; t < 120 * 40 && G7.state !== 'drive'; t++) st(1);
  ok(G7.state === 'drive' && G7.drive && G7.drive.home, 'after "Now you are three!": the drive home');
  const d = G7.drive, S = G7.RT.S;
  ok(d.idx > S.length - 10 && Math.cos(G7.angDiff(d.h, S[d.idx].h + Math.PI)) > 0.9, 'it starts at the hospital, facing home');
  for (let t = 0; t < 120 * 6 && d.phase !== 'go'; t++) st(1);
  ok(!d.cramp && G7.drive.lights.length === 0, 'no cramps and no red lights on the way home');
  // rocking in time keeps minivän asleep, rocking out of time does not
  const rockOnce = (good) => {
    const ph = (d.rockT % G7.ROCK) / G7.ROCK, wantR = 0.25;
    let wait = ((wantR - ph + 1) % 1) * G7.ROCK + (good ? 0 : G7.ROCK * 0.4);
    st(Math.max(1, Math.round(wait * 120))); E7.hold('ArrowRight', true); st(2); E7.hold('ArrowRight', false);
  };
  d.calm = 0.5; for (let k = 0; k < 4; k++) rockOnce(true);
  ok(d.calm > 0.55, `rocking in time soothes (${d.calm.toFixed(2)})`);
  const c0 = d.calm; for (let k = 0; k < 4; k++) rockOnce(false);
  ok(d.calm < c0, 'rocking out of time does not');
  // a sharp turn at speed wakes the baby
  d.calm = 1; d.v = 380; E7.hold('KeyD', true); st(60); E7.hold('KeyD', false);
  ok(d.calm < 0.9, `swerving at speed disturbs the sleep (${d.calm.toFixed(2)})`);
  d.calm = 0; st(2);
  ok(d.wakes === 1 && d.calm > 0.4, 'when it runs out: a cry, then calmer again');
  // home: stop at Barrstigen 5
  // drive the whole way back: pure pursuit backwards along the route, gentle in the bends, Nika rocking
  d.calm = 1;
  let tt = 0, bumps0 = 0, lastB = 0;
  while (d.phase === 'go' && tt < 200) {
    const look = Math.max(0, d.idx - 12 - Math.round(Math.max(0, d.v) / 40)), tg = S[look];
    const err = G7.angDiff(Math.atan2(tg.y - d.y, tg.x - d.x), d.h);
    const ahead = S[Math.max(0, d.idx - 40)], bend = Math.abs(G7.angDiff(ahead.h, S[d.idx].h));
    const lim = { town: 50, ramp: 70, motorway: 110, city: 40, lot: 10 }[S[d.idx].kind] / 0.135;
    const vt = Math.min(lim * 0.95, bend > 0.6 ? 200 : bend > 0.3 ? 280 : 600, d.idx < 30 ? 120 : 1e9, d.idx < 38 ? 0 : 1e9);
    E7.hold('KeyA', err < -0.06); E7.hold('KeyD', err > 0.06);
    E7.hold('KeyW', d.v < vt - 20); E7.hold('KeyS', d.v > vt + 30);
    const ph = (d.rockT % G7.ROCK) / G7.ROCK;
    E7.hold('ArrowRight', Math.abs(ph - 0.25) < 0.03); E7.hold('ArrowLeft', Math.abs(ph - 0.75) < 0.03);
    if (d.bumpT > lastB + 0.1) bumps0++; lastB = d.bumpT;
    st(1); tt += 1 / 120;
  }
  for (const c of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight']) E7.hold(c, false);
  ok(d.phase === 'parked' && d.idx > 20, `drove all the way home to Barrstigen 5 in ${tt.toFixed(0)}s (${bumps0} bumps, ${d.wakes} wake-up${d.wakes === 1 ? '' : 's'}, calm ${d.calm.toFixed(2)})`);
  for (let t = 0; t < 120 * 8 && G7.state !== 'scene'; t++) st(1);
  // the first night
  const N7 = G7.scene;
  ok(G7.state === 'scene' && N7.kind === 'night', 'then: the first night');
  for (let t = 0; t < 120 * 4 && G7.fade; t++) st(1);
  let rounds = 0;
  for (let t = 0; t < 120 * 120 && !N7.done; t++) {
    if (N7.awake) {
      const b = N7.b, it = N7.items.find(i => i.kind === N7.need && !i.taken);
      if (it) { b.x = it.x; if (it.y < 340) { E7.hold('KeyW', true); st(10); E7.hold('KeyW', false); } }
      else if (b.hold) { b.x = 530; rounds++; }
    }
    st(1);
  }
  ok(rounds === G7.NIGHT_NEEDS.length && N7.mobile, `minivän woke ${rounds} times; the dummy, the bottle and the mobile were found`);
  ok(N7.done, 'and slept through to sunrise: "Good morning!"');
  // nappy time
  for (let t = 0; t < 120 * 10 && G7.scene.kind !== 'nappy'; t++) st(1);
  const P7 = G7.scene;
  ok(P7.kind === 'nappy', 'then: nappy time');
  for (let t = 0; t < 120 * 4 && G7.fade; t++) st(1);
  P7.fT = 99;
  const press = c => { E7.hold(c, true); st(2); E7.hold(c, false); st(2); };
  const give = kind => {
    P7.b.x = G7.NAPPY_BINS.find(b => b[0] === kind)[1]; press('KeyW');
    P7.b.x = 320; press('KeyW');
    P7.n.x = 430; press('ArrowUp');
    P7.n.x = 612; press('ArrowUp');
    P7.fT = 99;
  };
  const orders = [];
  for (let k = 0; k < 3; k++) { orders.push(P7.order.items.join(' ')); for (const kind of P7.order.items.slice()) give(kind); }
  ok(P7.changes === 3 && P7.quick === 3, `three random order tickets, done quickly: ${orders.join(' | ')}`);
  ok(new Set(orders).size > 1 || orders.length < 3, 'the tickets are not all the same');
  const want0 = P7.order.items[0], wrong = G7.NAPPY_BINS.map(b => b[0]).find(k => k !== want0);
  give(wrong);
  ok(P7.step === 0, `the wrong thing (${wrong} instead of ${want0}) does not count`);
  P7.order.left = 0.01; st(3);
  ok(P7.step === 0 && P7.order.left > G7.TICKET_TIME - 1, 'a ticket that runs out is replaced by the next one');
  give(P7.order.items[0]);
  P7.fT = 0.01; st(3); P7.n.x = P7.spot; for (let t = 0; t < 120 * 2 && !P7.splashes; t++) { P7.n.x = P7.spot; st(1); }
  ok(P7.splashes === 1, 'standing in the way of the surprise fountain: splash!');
  for (let t = 0; t < 120 * 90 && G7.scene.kind === 'nappy'; t++) st(1);
  // the pram walk
  const W7 = G7.scene;
  ok(W7 && W7.kind === 'pram', 'then: summer, the first walk with the pram');
  for (let t = 0; t < 120 * 4 && G7.fade; t++) st(1);
  E7.hold('KeyD', true);
  let hushed = 0;
  for (let t = 0; t < 120 * 60 && !W7.done; t++) {
    const front = W7.b.x + 64, kerb = [700, 1500, 2550, 3350].find(k => k > front && k - front < 40);
    if (kerb && W7.tilt <= 0) { E7.hold('KeyW', true); st(1); E7.hold('KeyW', false); }
    const pud = [[1080, 90], [2080, 110], [2980, 90]].some(([px, pw]) => Math.abs(W7.b.x + 40 - px) < pw / 2 + 40);
    E7.hold('KeyD', !pud || W7.v < 60);
    const src = W7.noise.find(s => s.on);
    if (src && src.x - W7.b.x < 600) { W7.n.x = clamp7(src.x, W7.cam + 12, W7.cam + 768 - 12); if (Math.abs(W7.n.x - src.x) < 60) { E7.hold('ArrowUp', true); st(1); E7.hold('ArrowUp', false); hushed++; } }
    st(1);
  }
  E7.hold('KeyD', false);
  ok(W7.done && W7.noise.every(s => !s.on), `walked down to the lake, the dog, the leaf blower and the mower hushed`);
  ok(W7.wakes === 0 && W7.sleep > 0.5, `minivän slept all the way (${W7.sleep.toFixed(2)})`);
  // Ekholmen again
  for (let t = 0; t < 120 * 10 && G7.state !== 'sail'; t++) st(1);
  ok(G7.state === 'sail' && G7.sail.family, 'then: Courage again, all three of you');
  const s7 = G7.sail;
  for (let t = 0; t < 600; t++) { st(1); }
  ok(s7.wind.speed < G7.SEA.tws * 0.8, 'a gentle breeze today');
  s7.x = G7.GOAL.x - 30; s7.y = G7.GOAL.y; st(30);
  ok(s7.phase === 'anchor', 'at Ekholmen');
  for (let t = 0; t < 120 * 12; t++) st(1);
  ok(s7.starP && s7.final && G7.state === 'sail' && !G7.fade, 'night, a falling star, and the last words stay on screen');
}
function clamp7(v, a, b) { return Math.max(a, Math.min(b, v)); }
{
  const E8 = makeEnv({}), G8 = E8.G; G8.step(5);
  E8.tap('KeyL'); for (let t = 0; t < 120 * 8 && G8.fade; t++) G8.step(1);
  ok(G8.state === 'play' && !G8.living.active && G8.caption && /hospital/.test(G8.caption.text) && G8.players.every(p => p.x < 236 * T), 'title screen, L: straight to level 2, the spring garden');
}
// ------------------------------------------- secret section keys on the title screen
{
  const want = { 1: G => G.state === 'play' && G.players[0].x > 40 * T && G.players[0].x < 50 * T,
    2: G => G.players[0].x > 80 * T && G.players[0].x < 86 * T && G.worn.cap === 0,
    3: G => G.players[0].x > 115 * T && G.players[0].x < 120 * T && G.worn.badge === 1,
    4: G => G.state === 'sail', 5: G => G.sailed && G.players[0].x > 164 * T && G.players[0].x < 170 * T,
    6: G => G.nursery.active, 7: G => G.living.active, 8: G => G.caption && /hospital/.test(G.caption.text),
    9: G => G.state === 'drive', 0: G => G.inHosp };
  for (const n of Object.keys(want)) {
    const E9 = makeEnv({}), G9 = E9.G; G9.step(5);
    E9.tap('Digit' + n); G9.step(30);
    ok(want[n](G9), `title screen, key ${n}: jumps to its section`);
    if (G9.state === 'play' && !G9.living.active) ok(G9.players.every(p => p.ground), `  and both stand on the ground`);
  }
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
