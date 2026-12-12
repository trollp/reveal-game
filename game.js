// =====================================================================
//  THE BIG REVEAL – 2 player co-op platformer
//  Keys:  P1 = A/D move, W or Space jump      P2 = ←/→ move, ↑ or Enter jump
//         F = fullscreen   O (title screen) = operator menu   F2 = level editor
//         Esc = back to title
//  Drive to the hospital: P1 R2/L2 + stick (W/S + A/D), P2 face buttons (arrow keys)
// =====================================================================
(() => {
'use strict';
const C = window.CONFIG;
const T = 32, VW = 768, VH = 432, STEP = 1 / 120;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

// ---------------------------------------------------------------- utils
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const hex2rgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const rgbStr = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

function fit() {
  const s = Math.min(innerWidth / VW, innerHeight / VH);
  cv.style.width = (VW * s) + 'px'; cv.style.height = (VH * s) + 'px';
}
addEventListener('resize', fit); fit();

// ------------------------------------------------------------- palettes
const PAL = {};
for (const k in C.palettes) {
  PAL[k] = {};
  for (const key in C.palettes[k]) {
    const v = C.palettes[k][key];
    PAL[k][key] = Array.isArray(v) ? v : hex2rgb(v);
  }
}
let palFrom = 'N', palTo = 'N', palT = 1;
let P = {};
function buildPalette() {
  const a = PAL[palFrom], b = PAL[palTo], t = palT;
  for (const key in a) {
    if (Array.isArray(a[key][0]) || typeof a[key][0] === 'string') { P[key] = t < 0.5 ? a[key] : b[key]; continue; }
    const x = a[key], y = b[key];
    P[key] = rgbStr(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t));
  }
}
buildPalette();

// ---------------------------------------------------------------- audio
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, dur, type = 'square', vol = 0.08, f2 = null, delay = 0) {
  if (!C.soundEffects || !audio()) return;
  const t0 = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.1, delay = 0, rise = false, lp = 3000) {
  if (!C.soundEffects || !audio()) return;
  const t0 = AC.currentTime + delay, n = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = AC.createBufferSource(); s.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
  const g = AC.createGain();
  if (rise) { g.gain.setValueAtTime(0.001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + dur); }
  else { g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
  s.connect(f).connect(g).connect(AC.destination); s.start(t0);
}
const SFX = {
  jump: () => tone(330, 0.14, 'square', 0.05, 660),
  coin: () => { tone(988, 0.07, 'square', 0.05); tone(1319, 0.22, 'square', 0.05, null, 0.07); },
  bump: () => tone(140, 0.1, 'triangle', 0.15, 90),
  brk: () => { noise(0.18, 0.15, 0, false, 1800); tone(200, 0.12, 'square', 0.04, 80); },
  bounce: () => tone(260, 0.18, 'square', 0.06, 900),
  push: () => tone(180, 0.08, 'triangle', 0.08, 140),
  poof: () => noise(0.25, 0.08, 0, false, 900),
  lamp: () => { tone(660, 0.1, 'square', 0.05); tone(880, 0.25, 'square', 0.05, null, 0.1); },
  drumroll: (dur = 2.6) => {
    const n = Math.floor(dur / 0.065);
    for (let i = 0; i < n; i++) noise(0.05, 0.03 + (i / n) * 0.17, i * 0.065, false, 1200);
  },
  tick: () => tone(880, 0.12, 'square', 0.06, 660),
  lullaby: () => {   // "Twinkle, twinkle" opening, soft
    [523, 523, 784, 784, 880, 880, 784].forEach((f, i) => tone(f, i === 6 ? 1.0 : 0.38, 'triangle', 0.07, null, i * 0.34));
  },
  burst: () => { noise(0.9, 0.35, 0, false, 900); tone(90, 0.8, 'sine', 0.3, 40); },
  fanfare: () => {
    const n = [523, 659, 784, 1047, 784, 1047, 1319];
    n.forEach((f, i) => tone(f, 0.18, 'square', 0.05, null, 0.12 * i));
    [523, 659, 784, 1047].forEach(f => tone(f, 1.2, 'triangle', 0.05, null, 0.9));
  },
  firework: () => { noise(0.4, 0.06, 0, false, 2500); },
};
let musicEl = null;
let musicSrc = '';
function playMusic(src, vol = 0.5) {
  if (musicEl) { musicEl.pause(); musicEl = null; }
  musicSrc = src || '';
  if (!src) return;
  musicEl = new Audio(src); musicEl.loop = true; musicEl.volume = vol;
  musicEl.play().catch(() => { });
}

// --------------------------------------------------------------- sprites
const sprites = C.players.map(p => {
  const s = { base: new Image(), A: null, B: null, hug: null, ok: false };
  s.base.onload = () => s.ok = true;
  s.base.src = p.sprite;
  const hug = new Image(); hug.onload = () => s.hug = hug; hug.src = p.sprite.replace(/\.png$/i, '_hug.png');
  for (const k of ['A', 'B']) {
    const im = new Image();
    im.onload = () => s[k] = im;
    im.src = p.sprite.replace(/\.png$/i, '_' + k + '.png');
  }
  return s;
});
const tintCan = document.createElement('canvas'), tctx = tintCan.getContext('2d');

// ------------------------------------------------------------------ input
const keys = new Set(), pressedKeys = new Set();
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.ctrlKey && e.code === 'KeyS') e.preventDefault();
  if (!keys.has(e.code)) pressedKeys.add(e.code);
  keys.add(e.code); audio();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const padSlot = [null, null];   // gamepad index for player 1 / 2
const padPrev = {};
const KB = [
  { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW', 'Space'], down: ['KeyS'], gas: ['KeyW', 'Space'], brake: ['KeyS'], face: [] },
  // face buttons on the keyboard: the arrows sit where the buttons sit on the pad (↓ ✕, → ○, ← □, ↑ △)
  { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp', 'Enter', 'NumpadEnter'], down: ['ArrowDown'], gas: [], brake: [], face: ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp'] },
];
const inp = [0, 1].map(() => ({ left: false, right: false, jump: false, jumpP: false, start: false, steer: 0, gas: 0, brake: 0, face: [false, false, false, false], faceP: [false, false, false, false] }));
let anyPadPress = false;
function pollInput() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
  anyPadPress = false;
  for (const gp of pads) {
    if (!gp) continue;
    const prev = padPrev[gp.index] || [];
    const now = gp.buttons.map(b => b.pressed);
    const newly = now.some((v, i) => v && !prev[i]);
    if (newly) {
      anyPadPress = true; audio();
      if (!padSlot.includes(gp.index)) { const f = padSlot.indexOf(null); if (f >= 0) padSlot[f] = gp.index; }
    }
    padPrev[gp.index] = now;
  }
  for (let i = 0; i < 2; i++) {
    const k = KB[i], I = inp[i];
    const gp = padSlot[i] != null ? pads[padSlot[i]] : null;
    const b = n => gp && gp.buttons[n] && gp.buttons[n].pressed;
    const ax = gp ? (gp.axes[0] || 0) : 0;
    const prevJump = I.jump;
    I.left = k.left.some(c => keys.has(c)) || ax < -0.4 || b(14);
    I.right = k.right.some(c => keys.has(c)) || ax > 0.4 || b(15);
    I.jump = k.jump.some(c => keys.has(c)) || b(0) || b(1) || b(2) || b(3);
    I.jumpP = I.jump && !prevJump;
    I.start = I.jumpP || b(9);
    // driving: R2 / L2 are analogue (standard mapping: buttons 7 and 6), the left stick steers
    const bv = n => gp && gp.buttons[n] ? (gp.buttons[n].value || (gp.buttons[n].pressed ? 1 : 0)) : 0;
    const kSteer = (k.right.some(c => keys.has(c)) || b(15) ? 1 : 0) - (k.left.some(c => keys.has(c)) || b(14) ? 1 : 0);
    I.steer = kSteer || (Math.abs(ax) < 0.15 ? 0 : (ax - Math.sign(ax) * 0.15) / 0.85);
    I.gas = Math.max(k.gas.some(c => keys.has(c)) ? 1 : 0, bv(7));
    I.brake = Math.max(k.brake.some(c => keys.has(c)) ? 1 : 0, bv(6));
    for (let j = 0; j < 4; j++) {     // 0 cross, 1 circle, 2 square, 3 triangle
      const now = !!((k.face[j] && keys.has(k.face[j])) || b(j));
      I.faceP[j] = now && !I.face[j]; I.face[j] = now;
    }
  }
}

// ------------------------------------------------------------------ world
let mapRows = [];                 // editable source map (array of strings)
let grid = [];                    // live tiles (array of char arrays)
let GW = 0, GH = 0;
let coins = [], enemies = [], particles = [], confetti = [], bumps = [], balloons = [];
const NAMES = C.players.map((p, i) => p.name || 'Player ' + (i + 1));
// finale timing (seconds)
const DRUM = 3.6;      // drumroll / 3-2-1 length
const HUG_AT = 3.6;    // after the burst: the two walk together
const END_AT = 6;      // end banner fades in
const HUG_END = 10;    // players get control back
let crate = null, spawns = [];
let score = 0;
function parseLevel(text) {
  let rows = text.replace(/\r/g, '').split('\n').filter((r, i, a) => r.length || (i > 0 && i < a.length - 1));
  while (rows.length && !rows[0].trim()) rows.shift();
  while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
  const w = Math.max(...rows.map(r => r.length));
  return rows.map(r => r.padEnd(w, '.'));
}
function buildWorld() {
  GH = mapRows.length; GW = mapRows[0].length;
  grid = mapRows.map(r => r.split(''));
  coins = []; enemies = []; particles = []; confetti = []; bumps = []; balloons = []; crate = null; spawns = [];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const c = grid[y][x];
    if (c === 'o') { coins.push({ x: x * T + 8, y: y * T + 4, w: 16, h: 24, got: false }); grid[y][x] = '.'; }
    else if (c === 'e') { enemies.push(makeEnemy(x * T + 3, y * T + 8)); grid[y][x] = '.'; }
    else if (c === '1' || c === '2') { spawns[+c - 1] = { x: x * T + 6, y: y * T + T - 44 }; grid[y][x] = '.'; }
    else if (c === 'C') {
      grid[y][x] = '.';
      crate = { tx: x, ty: y, x: x * T, y: y * T, w: 3 * T, h: 2 * T, hits: [false, false], hitAt: [-99, -99], state: 'closed', t: 0, bump: 0 };
    }
  }
  if (crate) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) if (grid[crate.ty + dy]) grid[crate.ty + dy][crate.tx + dx] = 'c';
  if (!spawns[0]) spawns[0] = { x: 2 * T, y: 0 };
  if (!spawns[1]) spawns[1] = { x: spawns[0].x + 48, y: spawns[0].y };
  buildStory();
}
const tile = (tx, ty) => (tx < 0 || tx >= GW) ? 'S' : (ty < 0 || ty >= GH) ? '.' : grid[ty][tx];
const SOLID = new Set(['#', 'B', '?', 'S', 'U', 'c', '=', 'H', 'F', 'K', 'L']);
// Plates and gates (teamwork): q/Q and r/R - the gate is open while anyone
// stands on one of its plates; v/V - the gate unlocks for good once ALL v
// plates are pressed at the same time.
const GATE_OF = { q: 'Q', r: 'R', v: 'V' }, GATE_COL = { Q: '#ff9f43', R: '#1dd1a1', V: '#b06cf0' };
const gateOpen = { Q: false, R: false, V: false }, gateAnim = { Q: 0, R: 0, V: 0 };
let pressedPlates = new Set();
const solid = c => SOLID.has(c) || (c in gateOpen && !gateOpen[c]);
function updateGates(dt) {
  pressedPlates = new Set();
  const held = { Q: false, R: false, V: false }, vCount = { pressed: 0, total: 0 };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (grid[y][x] === 'v') vCount.total++;
  for (const p of players) {
    if (!p.ground) continue;
    const ty = Math.floor((p.y + p.h - 1) / T);
    for (const fx of [p.x + 3, p.x + p.w - 3]) {
      const tx = Math.floor(fx / T), c = tile(tx, ty);
      if (GATE_OF[c] && !pressedPlates.has(tx + ',' + ty)) {
        pressedPlates.add(tx + ',' + ty);
        held[GATE_OF[c]] = true;
        if (c === 'v') vCount.pressed++;
      }
    }
  }
  for (const g of ['Q', 'R']) {
    // never close a gate on top of someone
    const inside = players.some(p => { for (let ty = Math.floor(p.y / T); ty <= Math.floor((p.y + p.h - 1) / T); ty++) for (let tx = Math.floor(p.x / T); tx <= Math.floor((p.x + p.w - 1) / T); tx++) if (tile(tx, ty) === g) return true; return false; });
    const open = held[g] || (gateOpen[g] && inside);
    if (open !== gateOpen[g]) tone(open ? 520 : 300, 0.12, 'triangle', 0.06, open ? 780 : 200);
    gateOpen[g] = open;
  }
  if (!gateOpen.V && vCount.total && vCount.pressed >= vCount.total) { gateOpen.V = true; SFX.fanfare(); }
  for (const g in gateAnim) gateAnim[g] = clamp(gateAnim[g] + (gateOpen[g] ? 3 : -3) * dt, 0, 1);
}
function resetGates() { for (const g in gateOpen) { gateOpen[g] = false; gateAnim[g] = 0; } pressedPlates = new Set(); }

// --------------------------------------------------------------- physics
const GRAV = 2200, MAXFALL = 900;
function moveBody(b, dt, opts = {}) {
  const res = { wall: 0, head: null, ground: false };
  // X
  b.x += b.vx * dt;
  {
    const y0 = Math.floor((b.y + 1) / T), y1 = Math.floor((b.y + b.h - 1) / T);
    if (b.vx > 0) { const tx = Math.floor((b.x + b.w) / T); for (let ty = y0; ty <= y1; ty++) if (solid(tile(tx, ty))) { b.x = tx * T - b.w - 0.01; b.vx = 0; res.wall = 1; break; } }
    else if (b.vx < 0) { const tx = Math.floor(b.x / T); for (let ty = y0; ty <= y1; ty++) if (solid(tile(tx, ty))) { b.x = (tx + 1) * T + 0.01; b.vx = 0; res.wall = -1; break; } }
  }
  // Y
  const prevBottom = b.y + b.h;
  b.y += b.vy * dt;
  const x0 = Math.floor((b.x + 1) / T), x1 = Math.floor((b.x + b.w - 1) / T);
  if (b.vy >= 0) {
    const ty = Math.floor((b.y + b.h) / T);
    for (let tx = x0; tx <= x1; tx++) {
      const c = tile(tx, ty);
      if (solid(c) || (c === '-' && prevBottom <= ty * T + 1 && !opts.dropThrough)) {
        b.y = ty * T - b.h; b.vy = 0; res.ground = true; break;
      }
    }
  } else {
    const ty = Math.floor(b.y / T);
    let best = null, bestD = 1e9;
    for (let tx = x0; tx <= x1; tx++) if (solid(tile(tx, ty))) {
      const d = Math.abs((tx + 0.5) * T - (b.x + b.w / 2));
      if (d < bestD) { bestD = d; best = tx; }
    }
    if (best !== null) { b.y = (ty + 1) * T; b.vy = 0; res.head = { tx: best, ty }; }
  }
  return res;
}

// ---------------------------------------------------------------- players
function makePlayer(i) {
  const s = spawns[i];
  return {
    i, x: s.x, y: s.y, w: 20, h: 44, vx: 0, vy: 0, face: 1, ground: false, onPlayer: null,
    coyote: 0, buffer: 0, anim: 0, blink: 0, safe: { x: s.x, y: s.y }, offT: 0, dx: 0, landSquash: 0,
  };
}
let players = [];
function respawn(p, x, y) {
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.blink = 1.2;
  puff(p.x + p.w / 2, p.y + p.h / 2); SFX.poof();
}

// During the finale the game walks the characters: either side of the crate
// for the countdown, then together for a hug. Returns a target centre x or null.
function cutsceneTarget(p) {
  if (hospEnd) {
    const h = hospEnd;
    if (h.phase === 'in') return HOSP_DOORS_X + (p.i === 0 ? -8 : 8);
    if (h.phase === 'inside') return p.x + p.w / 2;
    return HOSP_DOORS_X - 150 + (p.i === 0 ? -14 : 14);
  }
  if (!crate || !(crate.state === 'drumroll' || (revealT >= 0 && revealT < HUG_END))) return null;
  const cx = crate.x + crate.w / 2, side = p.i === crate.leftIdx ? -1 : 1;
  return cx + side * (revealT >= HUG_AT ? 7 : 34);
}
function updatePlayer(p, dt) {
  const I = inp[p.i];
  const target = cutsceneTarget(p);
  const frozen = target !== null || !!fade || !!(living && living.active);
  let dir = frozen ? 0 : (I.right ? 1 : 0) - (I.left ? 1 : 0);
  if (target !== null) {
    const d = target - (p.x + p.w / 2);
    if (Math.abs(d) > 5) dir = Math.sign(d);
    else { p.vx = 0; p.x += d * 0.15; p.face = p.i === (hospEnd ? 0 : crate.leftIdx) ? 1 : -1; }   // ease onto the mark
    p.hugging = !hospEnd && revealT >= HUG_AT && Math.abs(d) <= 5;
  } else p.hugging = false;
  const MAX = 210, ACC = p.ground ? 1900 : 1300, FR = 2100;
  if (dir) { p.vx += dir * ACC * dt; p.face = dir; if (Math.sign(p.vx) !== dir) p.vx += dir * FR * dt * 0.6; }
  else { const f = (p.ground ? FR : 500) * dt; p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f; }
  p.vx = clamp(p.vx, -MAX, MAX);

  p.coyote = p.ground ? 0.1 : p.coyote - dt;
  p.buffer = (I.jumpP && !frozen) ? 0.13 : p.buffer - dt;
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = p.onPlayer ? -880 : -760;   // jumping off your partner's head gives a boost
    p.buffer = 0; p.coyote = 0; p.ground = false; SFX.jump();
  }
  const g = (p.vy < 0 && !I.jump) ? GRAV * 2.3 : GRAV;
  p.vy = Math.min(p.vy + g * dt, MAXFALL);

  const ox = p.x, wasGround = p.ground;
  const r = moveBody(p, dt);
  p.ground = r.ground; p.onPlayer = null;
  if (r.head) bumpTile(r.head.tx, r.head.ty, p);
  if (p.ground && !wasGround) p.landSquash = 0.12;
  p.dx = p.x - ox;

  // remember a safe spot (solid under both feet)
  if (p.ground) {
    const ty = Math.floor((p.y + p.h + 2) / T);
    const a = tile(Math.floor((p.x - 6) / T), ty), b = tile(Math.floor((p.x + p.w + 6) / T), ty);
    if ((solid(a) || a === '-') && (solid(b) || b === '-')) { p.safe.x = p.x; p.safe.y = p.y; }
  }
  // splash into the water / fell out of the world
  const wty = Math.floor((p.y + p.h) / T), inW = tile(Math.floor((p.x + p.w / 2) / T), wty) === 'W';
  if (inW && !p.inWater) splash(p.x + p.w / 2, wty * T + 6);
  p.inWater = inW;
  if (p.y > GH * T + 80) {
    const o = players[1 - p.i];
    if (Math.abs(p.safe.x - o.x) < MAX_APART - 40) respawn(p, p.safe.x, p.safe.y - 8);
    else respawn(p, o.x + (o.face > 0 ? -28 : 28), o.y - 60);   // safe spot too far back: pop up by the partner
  }

  p.anim += Math.abs(p.vx) * dt * 0.05;
  p.blink = Math.max(0, p.blink - dt);
  p.landSquash = Math.max(0, p.landSquash - dt);
}

function playerStacking() {
  // a falling player can stand on the other player's head
  for (const a of players) for (const b of players) {
    if (a === b || a.vy < 0) continue;
    const ov = a.x + a.w > b.x + 3 && a.x < b.x + b.w - 3;
    const aB = a.y + a.h;
    if (ov && aB >= b.y && aB - a.vy * STEP - 2 <= b.y + 6) {
      a.y = b.y - a.h; a.vy = 0; a.ground = true; a.onPlayer = b; a.coyote = 0.1;
      // ride along with the player below (unless it would push into a wall)
      const ox = a.x; a.vx += 0; a.x += b.dx;
      const y0 = Math.floor((a.y + 1) / T), y1 = Math.floor((a.y + a.h - 1) / T);
      for (let ty = y0; ty <= y1; ty++) if (solid(tile(Math.floor(a.x / T), ty)) || solid(tile(Math.floor((a.x + a.w) / T), ty))) { a.x = ox; break; }
    }
  }
}

// ------------------------------------------------------------------ tiles
function bumpTile(tx, ty, p) {
  const c = tile(tx, ty);
  // pop enemies standing on the block
  for (const e of enemies) if (Math.abs(e.x + e.w / 2 - (tx + 0.5) * T) < T * 0.8 && Math.abs(e.y + e.h - ty * T) < 4) { e.vy = -420; e.squish = 0; }
  for (const k of coins) if (!k.got && Math.abs(k.x + 8 - (tx + 0.5) * T) < 20 && Math.abs(k.y + k.h - ty * T) < 10) getCoin(k);
  if (c === 'B') {
    grid[ty][tx] = '.'; SFX.brk();
    for (let i = 0; i < 4; i++) particles.push({ x: tx * T + 8 + (i % 2) * 16, y: ty * T + 8 + (i > 1 ? 16 : 0), vx: (i % 2 ? 1 : -1) * rnd(80, 160), vy: -rnd(350, 550), g: 1800, life: 1.2, size: 10, col: 'brick', rot: 0, vr: rnd(-10, 10) });
    score += 1;
  } else if (c === '?') {
    grid[ty][tx] = 'U'; bumps.push({ tx, ty, t: 0 }); SFX.bump(); SFX.coin(); score += 1;
    particles.push({ x: tx * T + 16, y: ty * T - 8, vx: 0, vy: -520, g: 1500, life: 0.6, size: 0, coin: true, rot: 0, vr: 0 });
  } else if (c === 'c') {
    crateHit(p);
  } else {
    bumps.push({ tx, ty, t: 0 }); SFX.bump();
  }
}
function getCoin(k) { k.got = true; score++; SFX.coin(); sparkle(k.x + 8, k.y + 12); }

// ---------------------------------------------------------------- enemies
function makeEnemy(x, y) { return { x, y, w: 26, h: 24, vx: -55, vy: 0, squish: 0, t: rnd(0, 10), ground: false }; }
function updateEnemy(e, dt) {
  e.t += dt;
  if (e.squish > 0) { e.squish -= dt; e.vx = 0; }
  else if (e.vx === 0) e.vx = Math.random() < 0.5 ? -55 : 55;
  e.vy = Math.min(e.vy + GRAV * dt, MAXFALL);
  const r = moveBody(e, dt);
  e.ground = r.ground;
  if (r.wall) e.vx = -r.wall * 55;
  if (e.ground && e.squish <= 0) {
    // turn around at ledges
    const fx = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
    const below = tile(Math.floor(fx / T), Math.floor((e.y + e.h + 4) / T));
    if (!solid(below) && below !== '-') e.vx = -e.vx;
    // and never wander into a teamwork puzzle
    const ahead = tile(Math.floor(fx / T), Math.floor((e.y + e.h - 4) / T));
    if ('qrvQRV'.includes(ahead)) e.vx = -e.vx;
  }
  if (e.y > GH * T + 100) { e.dead = true; }
  // players
  for (const p of players) {
    if (!(p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y)) continue;
    if (e.squish > 0) continue;
    if (p.vy > 0 && p.y + p.h - p.vy * STEP * 2 <= e.y + 10) {
      p.vy = inp[p.i].jump ? -900 : -600; p.y = e.y - p.h;
      e.squish = 1.6; SFX.bounce(); sparkle(e.x + e.w / 2, e.y);
    } else {
      const s = Math.sign((p.x + p.w / 2) - (e.x + e.w / 2)) || 1;
      p.vx = s * 320; if (p.ground) p.vy = -260;
      e.vx = -s * 55; SFX.push();
    }
  }
}

// ------------------------------------------------------------------ crate
function crateHit(p) {
  if (!crate || crate.state !== 'closed' || !reveal) return;   // never open without a chosen answer
  crate.bump = 0.25; SFX.bump();
  const now = time, w = C.crateTogetherWindow || 0;
  if (!crate.hits[p.i]) SFX.lamp();
  crate.hits[p.i] = true; crate.hitAt[p.i] = now;
  if (w > 0) { const o = 1 - p.i; if (crate.hits[o] && now - crate.hitAt[o] > w) crate.hits[o] = false; }
  sparkle(crate.x + (p.i ? crate.w * 0.75 : crate.w * 0.25), crate.y + crate.h);
  if (crate.hits[0] && crate.hits[1]) startReveal();
}
// 'A' | 'B' chosen by the operator. Saved in this browser so an accidental
// reload in front of the guests doesn't need the operator menu again.
const STORE_KEY = 'bigReveal.choice';
let reveal = null;
try { const v = localStorage.getItem(STORE_KEY); if (v === 'A' || v === 'B') reveal = v; } catch (e) { }
function setReveal(v) {
  reveal = v;
  try { if (v) localStorage.setItem(STORE_KEY, v); else localStorage.removeItem(STORE_KEY); } catch (e) { }
}
let revealT = -1;                // time since crate burst
function startReveal() {
  crate.state = 'drumroll'; crate.t = 0; crate.num = -1;
  // whoever is further left takes the left side, so they never walk through each other
  crate.leftIdx = players[0].x <= players[1].x ? 0 : 1;
  SFX.drumroll(DRUM);
  if (musicEl) musicEl.volume = 0.15;
}
function burstCrate() {
  crate.state = 'open'; revealT = 0;
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) grid[crate.ty + dy][crate.tx + dx] = '.';
  palFrom = 'N'; palTo = reveal; palT = 0;
  SFX.burst(); setTimeout(SFX.fanfare, 350);
  if (C.revealMusic) setTimeout(() => playMusic(C.revealMusic), 600);
  const cx = crate.x + crate.w / 2, cy = crate.y + crate.h / 2;
  for (let i = 0; i < 12; i++) particles.push({ x: cx + rnd(-40, 40), y: cy + rnd(-20, 20), vx: rnd(-420, 420), vy: rnd(-700, -200), g: 1600, life: 2, size: rnd(10, 18), col: 'crate', rot: 0, vr: rnd(-12, 12) });
  for (let i = 0; i < 320; i++) addConfetti(cx, cy, true);
  flash = 1; shake = 0.6; heartT = 0; balloonT = 0.8;
}
let flash = 0, fwT = 0, shake = 0, heartT = 0, balloonT = 0;
function addConfetti(x, y, burst) {
  const cols = PAL[palTo].confetti;
  const a = rnd(0, Math.PI * 2), sp = burst ? rnd(150, 750) : rnd(20, 60);
  const r = Math.random();
  confetti.push({
    x, y, vx: burst ? Math.cos(a) * sp : rnd(-30, 30), vy: burst ? Math.sin(a) * sp - 350 : rnd(40, 90),
    col: cols[Math.floor(Math.random() * cols.length)], rot: rnd(0, 6), vr: rnd(-8, 8), w: rnd(4, 8), h: rnd(6, 12), life: burst ? rnd(3, 6) : 12, sway: rnd(0, 6),
    shape: r < 0.22 ? 'heart' : r < 0.36 ? 'star' : 'rect',
  });
}
function addBalloon() {
  const cols = PAL[palTo].confetti.filter(c => c.toLowerCase() !== '#ffffff');
  balloons.push({ x: cam.x + rnd(20, VW - 20), y: cam.y + VH + 40, vy: -rnd(55, 95), r: rnd(12, 17), sway: rnd(0, 6), col: cols[Math.floor(Math.random() * cols.length)] });
}
function spawnHeart() {
  const [a, b] = players;
  const x = (a.x + a.w / 2 + b.x + b.w / 2) / 2, y = Math.min(a.y, b.y) - 16;
  particles.push({ x: x + rnd(-6, 6), y, vx: rnd(-15, 15), vy: -70, g: 0, life: 1.6, size: rnd(9, 13), heart: true, rot: 0, vr: 0 });
}
function firework() {
  const x = cam.x + rnd(80, VW - 80), y = cam.y + rnd(40, 160);
  const cols = PAL[palTo].confetti;
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2, sp = rnd(120, 220);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 200, life: rnd(0.8, 1.3), size: 3, spark: cols[i % cols.length], rot: 0, vr: 0 });
  }
  SFX.firework();
}

// --------------------------------------------------------------- particles
function puff(x, y) { for (let i = 0; i < 14; i++) particles.push({ x, y, vx: rnd(-120, 120), vy: rnd(-120, 60), g: 0, life: 0.5, size: rnd(6, 12), puff: true, rot: 0, vr: 0 }); }
function sparkle(x, y) { for (let i = 0; i < 8; i++) particles.push({ x, y, vx: rnd(-140, 140), vy: rnd(-200, -40), g: 300, life: 0.5, size: 3, spark: '#ffffff', rot: 0, vr: 0 }); }
function updateParticles(dt) {
  for (const q of particles) { q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; q.life -= dt; }
  particles = particles.filter(q => q.life > 0);
  for (const q of confetti) {
    q.vx *= (1 - 1.8 * dt); q.vy = Math.min(q.vy + 500 * dt, 110);
    q.x += (q.vx + Math.sin(time * 3 + q.sway) * 25) * dt; q.y += q.vy * dt; q.rot += q.vr * dt; q.life -= dt;
  }
  confetti = confetti.filter(q => q.life > 0 && q.y < cam.y + VH + 40);
  for (const b of balloons) b.y += b.vy * dt;
  balloons = balloons.filter(b => b.y > cam.y - 90);
}

// ----------------------------------------------------------------- camera
const cam = { x: 0, y: 0 };
function baseCamY() { return Math.max(0, GH * T - VH); }
function updateCamera(dt, snap) {
  let tx, ty = baseCamY();
  const inRoom = (nursery && nursery.active) || (living && living.active);
  if (inRoom) tx = (living && living.active ? LIV.col : NUR.col) * T;
  else if (inHosp) { const [a, b] = players; tx = (a.x + a.w / 2 + b.x + b.w / 2) / 2 - VW / 2; }
  else if (crate && (crate.state === 'drumroll' || (revealT >= 0 && revealT < 3.5))) tx = crate.x + crate.w / 2 - VW / 2;
  else {
    const [a, b] = players;
    const ca = a.x + a.w / 2, cb = b.x + b.w / 2;
    tx = (ca + cb) / 2 - VW / 2;
    const top = Math.min(a.y, b.y);
    ty = Math.min(ty, top - 90);
  }
  if (inRoom || inHosp) ty = baseCamY();
  // each room is its own little stage: the garden can't see into the nursery, the corridor is somewhere else entirely
  if (inHosp) tx = clamp(tx, HOSP_ROOM.x0, GW * T - VW);
  else tx = clamp(tx, 0, inRoom ? HOSP_ROOM.x0 - VW : (NUR.col - 2) * T - VW);
  ty = clamp(ty, 0, baseCamY());
  const k = snap ? 1 : 1 - Math.pow(0.002, dt);
  cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k * 0.6);
}
// Neither player can get more than a screen ahead of the other, so every
// teamwork obstacle really needs both of them.
const MAX_APART = VW - 90;
function keepTogether() {
  const [a, b] = players;
  const lead = a.x > b.x ? a : b, back = lead === a ? b : a;
  if (lead.x - back.x > MAX_APART) { lead.x = back.x + MAX_APART; if (lead.vx > 0) lead.vx = 0; }
}

// ----------------------------------------------------------------- states
let state = 'title', time = 0, playT = 0, opMsg = '', previewOn = false, opHold = 0;
let editor = { tile: '#', dirty: false, hover: null, mouseDown: 0, from: 'title' };
// Operator test shortcuts: start a fresh game and skip ahead (the earlier story counts as done).
function testJump(where) {
  startGame();
  for (const c of captions) c.shown = true;
  sailed = true; worn = { cap: 0, badge: 1 };
  nursery.done = true; nursery.phase = 'done';
  level2 = true;
  if (where === 'garden') exitNursery();
  else if (where === 'drive') { exitNursery(); capCur = null; startDrive(); }
  else { drove = true; enterHospital(); }
}
// Secret test keys on the title screen: a number key starts the game at that part of the story.
// Nothing on screen mentions them (see README).
const SECTIONS = { 1: 44, 2: 82, 3: 117, 4: 'sail', 5: 166, 6: 'nursery', 7: 'living', 8: 'garden', 9: 'drive', 0: 'hospital' };
const SECTION_KEYS = { KeyZ: 'home', KeyX: 'night', KeyC: 'nappy', KeyV: 'pram', KeyB: 'family' };
function jumpLater(where) {           // after the hospital: everything before counts as done
  testJump('hospital');
  ({ home: startDriveHome, night: startNight, nappy: startNappy, pram: startPram, family: () => { leaveDrive(); startFamilySail(); } })[where]();
}
function jumpTo(n) {
  const where = SECTIONS[n];
  if (where === 'garden' || where === 'drive' || where === 'hospital') return testJump(where);
  startGame();
  const col = typeof where === 'number' ? where : where === 'sail' ? 140 : 238;
  for (const c of captions) if (c.wx < col * T) c.shown = true;
  for (const p of props) if (p.type === 'pickup' && p.wx < col * T) { p.taken = true; worn[p.item] = p.who; }
  if (col > 140) sailed = true;
  if (where === 'sail') { sailed = true; startSail(); return; }
  if (where === 'nursery') return enterNursery();
  if (where === 'living') return enterLiving();
  placePlayers(col * T, groundTop(col) / T);
  updateCamera(0, true);
}
function startGame() {
  buildWorld();
  players = [makePlayer(0), makePlayer(1)];
  palFrom = palTo = 'N'; palT = 1; revealT = -1; score = 0; playT = 0;
  resetStory();
  updateCamera(0, true);
  state = 'play';
  playMusic(C.music);
}
function toTitle() {
  engineStop(); drive = null; scene = null;
  resetStory();
  buildWorld(); players = [makePlayer(0), makePlayer(1)];
  palFrom = palTo = 'N'; palT = 1; revealT = -1; state = 'title'; updateCamera(0, true);
  if (musicEl) { musicEl.pause(); musicEl = null; }
}

function update(dt) {
  time += dt;
  pollInput();
  const kp = c => pressedKeys.has(c);
  if (kp('KeyF') && state !== 'editor') { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => { }); else document.exitFullscreen(); }
  // the level editor is only reachable from the operator menu
  if (kp('F2')) { if (state === 'editor') leaveEditor(); else if (state === 'operator') enterEditor(); }

  if (state === 'title') {
    // operator menu: HOLD O for 2 seconds (a stray tap must never show the answer)
    opHold = keys.has('KeyO') ? opHold + dt : 0;
    if (opHold >= 2) { opHold = 0; state = 'operator'; }
    else if (kp('KeyL')) {             // L: straight to level 2, as if the cake had just been cut
      jumpTo(7); startFade(startLevel2, 'Level 2', 'Spring', 2.2); pressedKeys.clear(); return;
    }
    else if (Object.keys(SECTION_KEYS).some(k => kp(k))) { jumpLater(SECTION_KEYS[Object.keys(SECTION_KEYS).find(k => kp(k))]); pressedKeys.clear(); return; }
    else if (Object.keys(SECTIONS).some(n => kp('Digit' + n) || kp('Numpad' + n))) {
      const n = Object.keys(SECTIONS).find(n => kp('Digit' + n) || kp('Numpad' + n));
      jumpTo(+n); pressedKeys.clear(); return;
    }
    else if (inp[0].start || inp[1].start || anyPadPress) startGame();
    for (const p of players) { p.vy = Math.min(p.vy + GRAV * dt, MAXFALL); moveBody(p, dt); }
  } else if (state === 'operator') {
    if (kp('Digit1') || kp('Numpad1')) { setReveal('A'); opMsg = 'Reveal set to A (saved)'; SFX.lamp(); }
    if (kp('Digit2') || kp('Numpad2')) { setReveal('B'); opMsg = 'Reveal set to B (saved)'; SFX.lamp(); }
    if (kp('KeyC')) { setReveal(null); previewOn = false; palFrom = palTo = 'N'; palT = 1; opMsg = 'Reveal cleared'; }
    if (previewOn && reveal) palTo = reveal;
    if (kp('KeyR')) { padSlot[0] = padSlot[1] = null; opMsg = 'Controllers unassigned – press a button on pad 1, then pad 2'; }
    if (kp('KeyP')) { previewOn = !previewOn; palFrom = 'N'; palTo = reveal || 'A'; palT = previewOn ? 1 : 0; }
    // test shortcuts: jump straight to the new part of the story
    for (const [code, where] of [['KeyG', 'garden'], ['KeyD', 'drive'], ['KeyH', 'hospital']]) if (kp(code)) {
      previewOn = false; palFrom = palTo = 'N'; palT = 1; opMsg = '';
      testJump(where); pressedKeys.clear(); return;
    }
    if (kp('Escape') || kp('KeyO')) { previewOn = false; state = 'title'; palFrom = palTo = 'N'; palT = 1; opMsg = ''; }
  } else if (state === 'play') {
    if (kp('Escape')) { toTitle(); pressedKeys.clear(); return; }
    playT += dt;
    for (const p of players) updatePlayer(p, dt);
    playerStacking();
    keepTogether();
    updateGates(dt);
    updateNursery(dt);
    updateLiving(dt);
    updateHospEnd(dt);
    for (const e of enemies) updateEnemy(e, dt);
    enemies = enemies.filter(e => !e.dead);
    for (const k of coins) if (!k.got) for (const p of players)
      if (p.x < k.x + k.w && p.x + p.w > k.x && p.y < k.y + k.h && p.y + p.h > k.y) { getCoin(k); break; }
    if (crate) {
      crate.bump = Math.max(0, crate.bump - dt);
      if (crate.state === 'drumroll') {
        crate.t += dt;
        const n = Math.min(2, Math.floor(crate.t / (DRUM / 3)));
        if (n !== crate.num) { crate.num = n; SFX.tick(); }
        if (crate.t > DRUM) burstCrate();
      }
    }
    if (revealT >= 0) {
      const prevT = revealT;
      revealT += dt; palT = Math.min(1, revealT / 2.5);
      if (Math.random() < dt * 25) addConfetti(cam.x + rnd(0, VW), cam.y - 10, false);
      fwT -= dt; if (fwT <= 0 && revealT > 1.2) { firework(); fwT = rnd(0.6, 1.4); }
      // the hug: hearts float up while they stand together
      const hugT = HUG_AT + 0.6;
      if (prevT < hugT && revealT >= hugT) SFX.lullaby();
      if (revealT >= hugT && revealT < HUG_END) { heartT -= dt; if (heartT <= 0) { spawnHeart(); heartT = 0.6; } }
      balloonT -= dt; if (balloonT <= 0 && balloons.length < 26) { addBalloon(); balloonT = rnd(0.25, 0.7); }
    }
    shake = Math.max(0, shake - dt);
    updateCamera(dt);
    updateStory(dt);
  } else if (state === 'sail') {
    if (kp('Escape')) { toTitle(); pressedKeys.clear(); return; }
    updateSail(dt);
  } else if (state === 'drive') {
    if (kp('Escape')) { toTitle(); pressedKeys.clear(); return; }
    updateDrive(dt);
  } else if (state === 'scene') {
    if (kp('Escape')) { toTitle(); pressedKeys.clear(); return; }
    updateScene(dt); shake = Math.max(0, shake - dt);
  } else if (state === 'editor') {
    updateEditor(dt);
  }
  for (const b of bumps) b.t += dt;
  bumps = bumps.filter(b => b.t < 0.2);
  flash = Math.max(0, flash - dt * 1.5);
  updateFade(dt);
  updateParticles(dt);
  buildPalette();
  pressedKeys.clear();
}

// ================================================================== STORY
// Story decorations and captions come from level.js (window.PROPS).
// "x" is a tile column; things stand on the first solid surface there.
const PROPS_SRC = window.PROPS || [];
let props = [], captions = [], capQueue = [], capCur = null;
let sailed = false, board = null, arrive = null, fade = null;
let drove = false, inHosp = false, car = null, level2 = false, hospEnd = null, l2Hold = 0, nurses = null;          // the drive to the hospital, the hospital corridor
const HOSP_ROOM = { col: 296, x0: 296 * T };              // the corridor: columns 296.. of the level
let worn = {}, pops = [];
// ---- the nursery mini-game: tear off the old wallpaper, then paint the walls
const NUR = { col: 238, x0: 239 * T, y0: 6 * T, cw: 16, nx: 44, ny: 16 };   // back wall: 22 x 8 tiles in 16 px cells
const NUR_WIN = { x0: 248 * T, x1: 252 * T, y0: 7 * T, y1: 9 * T + 16 };     // the window
const SAGE = '#b4c8a5';                  // the new colour: soft sage, gives nothing away
let nursery = null, door = null;
// ---- the ending: the living room at Barrstigen 5, everyone gathered in front of the TV
const LIV = { col: 268, x0: 269 * T, y0: 6 * T, w: 22 * T, h: 8 * T };
const TV = { x: 279.5 * T - 136, y: 14 * T - 64 - 153, w: 272, h: 153 };   // on its feet, on the sideboard
const JOHAN_AT = 284.2 * T, CAKE_AT = 5.4, LINE_AT = 7.2, L2_AFTER = Math.max(0, +(C.level2After ?? 20) || 0);
let living = null;
const TV_DEPTH = 3;   // how many TVs-inside-TVs are drawn
function freshLiving() {
  const guests = [
    { sprite: 'assets/npc_kid1.png', x: 270.75, face: 1, scale: 0.46 },   // Bálint's and Lili's little ones: 3 years old...
    { sprite: 'assets/npc_balint.png', x: 271.4, face: 1 },
    { sprite: 'assets/npc_kid2.png', x: 272.05, face: 1, scale: 0.36 },   // ...and 1 year old, both on their own feet
    { sprite: 'assets/npc_friend1.png', x: 272.9, face: 1 },
    { sprite: 'assets/npc_peti.png', x: 274.4, face: 1 },
    { sprite: 'assets/npc_gabor.png', x: 286.7, face: -1 }, { sprite: 'assets/npc_friend3.png', x: 288.1, face: -1 },
  ].map(g => Object.assign(g, { wx: g.x * T }));
  for (const g of guests.concat([{ sprite: 'assets/npc_johan.png' }, { sprite: 'assets/npc_alexandra.png' }])) if (!npcImgs[g.sprite]) { const im = new Image(); im.src = g.sprite; npcImgs[g.sprite] = im; }
  return { active: false, t: 0, guests, johan: { sprite: 'assets/npc_johan.png', wx: 289 * T, face: -1, walk: false },
    alex: { sprite: 'assets/npc_alexandra.png', wx: 290.1 * T, face: -1, walk: false }, cake: false, magic: false };
}
function freshNursery() {
  const cells = new Uint8Array(NUR.nx * NUR.ny);           // 0 old wallpaper, 1 bare, 2 painted, 3 window
  let total = 0;
  for (let j = 0; j < NUR.ny; j++) for (let i = 0; i < NUR.nx; i++) {
    const x = NUR.x0 + i * NUR.cw + 8, y = NUR.y0 + j * NUR.cw + 8;
    if (x > NUR_WIN.x0 && x < NUR_WIN.x1 && y > NUR_WIN.y0 && y < NUR_WIN.y1) cells[j * NUR.nx + i] = 3; else total++;
  }
  return { active: false, done: false, phase: 'tear', cells, total, left: total, t: 0, sndT: 0 };
}   // what each player picked up (PhD cap, work badge), floating texts
const npcImgs = {};
for (const n of ['balint', 'peti', 'johan', 'alexandra', 'gabor', 'kid1', 'kid2', 'friend1', 'friend2', 'friend3', 'nurse1', 'nurse2']) { const im = new Image(); im.src = `assets/npc_${n}.png`; npcImgs[`assets/npc_${n}.png`] = im; }   // load everyone up front
function groundTop(tx) {
  for (let ty = 0; ty < GH; ty++) { const c = tile(tx, ty); if (solid(c) && c !== 'c') return ty * T; }
  return GH * T;
}
function buildStory() {
  props = []; captions = []; board = null; arrive = null; door = null; car = null;
  for (const s of PROPS_SRC) {
    const p = Object.assign({}, s, { wx: s.x * T });
    if (s.type === 'caption') { p.shown = false; captions.push(p); continue; }
    if (s.type === 'board') { board = p; continue; }
    if (s.type === 'door') { door = p; continue; }
    if (s.type === 'arrive') { arrive = p; continue; }
    if (s.type === 'car') car = p;
    if (s.type === 'pickup') p.taken = false;
    if (s.type === 'pub') p.drunk = false;
    if (s.type === 'npc' && !npcImgs[s.sprite]) { const im = new Image(); im.src = s.sprite; npcImgs[s.sprite] = im; }
    p.gy = groundTop(s.x);
    props.push(p);
  }
}
function resetStory() { nursery = freshNursery(); living = freshLiving(); worn = {}; pops = []; sailed = false; drove = false; inHosp = false; level2 = false; hospEnd = null; l2Hold = 0; nurses = null; fade = null; sail = null; drive = null; capQueue = []; capCur = null; resetGates(); }

// ---- captions: a banner near the top, one at a time
function showCard(text, sub, dur = 4.5) { capQueue = []; capCur = { text, sub, t: 0, dur }; }
function tickCaption(dt) {
  if (capCur) { capCur.t += dt; if (capCur.t > (capCur.dur || 4.5)) capCur = null; }
  if (!capCur && capQueue.length) { const c = capQueue.shift(); capCur = { text: c.text, sub: c.sub, t: 0 }; }
}
function drawCaption() {
  if (!capCur) return;
  const t = capCur.t, a = clamp(Math.min(t / 0.4, ((capCur.dur || 4.5) - t) / 0.6), 0, 1);
  if (a <= 0) return;
  const y = 96 - (1 - Math.min(1, t / 0.4)) * 10;
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, y - 30, VW, capCur.sub ? 64 : 42);
  bigText(capCur.text, VW / 2, y, 22, '#fff', P.textShadow);
  if (capCur.sub) smallText(capCur.sub, VW / 2, y + 25, 15, '#fff', 'center');
  ctx.globalAlpha = 1;
}

// ---- fade to black with an optional story card in the middle
function startFade(mid, text, sub, hold = 1.2) { fade = { t: 0, out: 0.9, hold, inn: 0.9, mid, text, sub, done: false }; }
function updateFade(dt) {
  if (!fade) return;
  fade.t += dt;
  if (!fade.done && fade.t >= fade.out) { fade.done = true; if (fade.mid) fade.mid(); }
  if (fade && fade.t >= fade.out + fade.hold + fade.inn) fade = null;
}
function drawFade() {
  if (!fade) return;
  const { t, out, hold, inn } = fade;
  const a = t < out ? t / out : t < out + hold ? 1 : 1 - (t - out - hold) / inn;
  ctx.fillStyle = `rgba(8,10,24,${clamp(a, 0, 1)})`; ctx.fillRect(0, 0, VW, VH);
  if (fade.text) {
    const ta = clamp(Math.min((t - out * 0.6) / 0.5, (out + hold + inn * 0.4 - t) / 0.5), 0, 1);
    if (ta > 0) {
      ctx.globalAlpha = ta;
      bigText(fade.text, VW / 2, VH / 2 - 8, 26, '#fff', '#22253a');
      if (fade.sub) smallText(fade.sub, VW / 2, VH / 2 + 26, 17, '#ffe9b0', 'center');
      ctx.globalAlpha = 1;
    }
  }
}

// ---- per-frame story logic while playing
function updateStory(dt) {
  const lead = Math.max(...players.map(p => p.x + p.w / 2));
  for (const c of captions) if (!c.shown && lead >= c.wx) { c.shown = true; capQueue.push(c); }
  tickCaption(dt);
  for (const p of props) {
    if (p.type === 'pickup' && !p.taken) {            // only its owner can take it
      const q = players[p.who], ix = p.wx + 16, iy = p.gy - 34;
      if (Math.abs(q.x + q.w / 2 - ix) < 22 && q.y < iy + 14 && q.y + q.h > iy - 30) {
        p.taken = true; worn[p.item] = p.who; sparkle(ix, iy);
        tone(784, 0.1, 'square', 0.06); tone(1047, 0.12, 'square', 0.06, null, 0.09); tone(1568, 0.25, 'triangle', 0.05, null, 0.18);
        pops.push({ x: ix, y: iy - 24, text: p.pop, t: 0 });
      }
    }
    if (p.type === 'pub' && !p.drunk) {                // the third pint is Botond's
      const q = players[0], tx = p.wx + 3.2 * T;
      if (Math.abs(q.x + q.w / 2 - tx) < 30 && q.ground) {
        p.drunk = true; tone(1760, 0.08, 'triangle', 0.06); tone(2349, 0.12, 'triangle', 0.05, null, 0.07); tone(2093, 0.15, 'triangle', 0.04, null, 0.14);
        pops.push({ x: tx, y: p.gy - 80, text: 'Egészségedre!', t: 0 });
      }
    }
    if (p.type === 'stage' && Math.random() < dt * 3 && players.some(q => Math.abs(q.x - p.wx - 4 * T) < 420))
      particles.push({ x: p.wx + rnd(40, 220), y: p.gy - rnd(60, 100), vx: rnd(-20, 20), vy: -40, g: 0, life: 1.6, size: 0, note: true, rot: 0, vr: 0 });
  }
  for (const q of pops) q.t += dt;
  pops = pops.filter(q => q.t < 2.2);
  if (door && nursery && !nursery.done && !nursery.active && !fade && lead >= door.wx) {
    SFX.lamp(); startFade(enterNursery, 'The nursery', null, 1.3);
  }
  // after the nursery: both get into the car, and off to the hospital
  if (car && level2 && !drove && !fade && state === 'play' &&
      players.every(p => p.x + p.w / 2 > car.wx - 16 && p.x + p.w / 2 < car.wx + 5 * T && p.ground)) {
    SFX.lamp();
    startFade(startDrive, 'Seatbelts on!', null, 1.3);
  }
  if (board && !sailed && !fade && players.every(p => p.x + p.w / 2 >= board.wx && p.ground)) {
    SFX.lamp();
    startFade(startSail, 'Cast off!', null, 1.3);
  }
}
function placePlayers(x, row) {
  players.forEach((p, i) => {
    p.x = x + i * 40; p.y = row * T - p.h - 1; p.vx = p.vy = 0; p.face = 1; p.offT = 0; p.onPlayer = null;
    p.safe = { x: p.x, y: p.y };
  });
}
function enterNursery() {
  nursery.active = true; nursery.phase = 'tear'; nursery.t = 0;
  placePlayers(241 * T, 14);
  updateCamera(0, true);
  showCard('Off with the old wallpaper!', 'All of it, right up to the ceiling');
}
function enterLiving() {
  nursery.active = false; nursery.done = true;
  living.active = true; living.t = 0;
  players.forEach((p, i) => {
    p.x = (i ? 281.2 : 278.2) * T - p.w / 2; p.y = 14 * T - p.h - 1; p.vx = p.vy = 0; p.onPlayer = null;
    p.face = i ? -1 : 1; p.safe = { x: p.x, y: p.y };
  });
  updateCamera(0, true);
}
function updateLiving(dt) {
  const L = living;
  if (!L || !L.active || fade) return;   // the scene starts once the room has faded in
  L.t += dt;
  // level 2 comes by itself a while after "Time to cut the cake!" (C.level2After seconds);
  // holding L for 2 seconds starts it straight away
  l2Hold = L.t > LINE_AT && keys.has('KeyL') ? l2Hold + dt : 0;
  if (l2Hold >= 2 || L.t > LINE_AT + L2_AFTER) { l2Hold = 0; SFX.lamp(); startFade(startLevel2, 'Level 2', 'Spring', 2.2); return; }
  const j = L.johan;
  j.walk = L.t > 2.2 && j.wx > JOHAN_AT;
  if (j.walk) j.wx = Math.max(JOHAN_AT, j.wx - 70 * dt);
  const al = L.alex, ALEX_AT = JOHAN_AT + 1.15 * T;               // Alexandra, at his side: the cake is from both of them
  al.walk = L.t > 2.2 && al.wx > ALEX_AT;
  if (al.walk) al.wx = Math.max(ALEX_AT, al.wx - 70 * dt);
  // Johan waves his hands... sparkles gather... and a cake appears out of thin air
  const hx = (j.wx + L.alex.wx) / 2 + 16, hy = 14 * T - 26;
  if (L.t > CAKE_AT - 1.4 && !L.cake) {
    if (!L.magic) { L.magic = true; [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.3, 'triangle', 0.05, null, i * 0.2)); }
    if (Math.random() < dt * 40) { const a = rnd(0, 6.28), r = rnd(30, 60); particles.push({ x: hx + Math.cos(a) * r, y: hy + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.3, vy: -Math.sin(a) * r * 1.3, g: 0, life: 0.7, size: 3, spark: Math.random() < 0.5 ? '#fff6c8' : '#ffffff', rot: 0, vr: 0 }); }
  }
  if (L.t > CAKE_AT && !L.cake) {
    L.cake = true;
    noise(0.35, 0.12, 0, false, 900); SFX.fanfare();
    for (let i = 0; i < 18; i++) particles.push({ x: hx + rnd(-10, 10), y: hy + rnd(-10, 6), vx: rnd(-90, 90), vy: rnd(-90, 40), g: -20, life: 0.9, size: rnd(8, 16), puff: true, rot: 0, vr: 0 });
    for (let i = 0; i < 24; i++) sparkle(hx + rnd(-20, 20), hy + rnd(-20, 10));
  }
  if (L.cake && Math.random() < dt * 30) {           // confetti in gold, cream and green: nothing that hints at anything
    const cols = ['#ffd95a', '#fff3c4', '#9ed49a', '#ffffff', '#f2b05a'];
    particles.push({ x: LIV.x0 + rnd(0, LIV.w), y: LIV.y0 - 4, vx: rnd(-30, 30), vy: rnd(20, 60), g: 60, life: 4, size: rnd(3, 5), spark: cols[Math.floor(rnd(0, cols.length))], rot: 0, vr: 0 });
  }
}
// What the camera sees in the living room, without HUD: used again, smaller, inside the TV.
function drawRoomView(depth) {
  drawLiving(depth);
  drawTiles();
  for (const p of players) drawPlayer(p);
  drawParticles();
  drawLivingFront();
}
function drawLiving(depth = 0) {
  const L = living; if (!L) return;
  const ox = LIV.x0 - cam.x, oy = LIV.y0 - cam.y, W = LIV.w, H = LIV.h, fy = oy + H;
  if (ox > VW || ox + W < 0) return;
  // As the room really is: the hallway with its doors on the left, the grey TV wall between
  // two white posts in the middle, and the dining room with the balcony windows on the right.
  const cx = TV.x + TV.w / 2 - cam.x, rail = fy - 120, pL = cx - 212, pR = cx + 200;
  ctx.fillStyle = '#e8e5df'; ctx.fillRect(ox, oy, W, H);                                   // light walls
  ctx.fillStyle = '#f3f2ee'; ctx.fillRect(ox, oy, W, 9); ctx.fillStyle = 'rgba(0,0,0,0.06)'; for (let x = 0; x < W; x += 22) ctx.fillRect(ox + x, oy, 1, 9);   // white panelled ceiling
  // -- the hallway: a white door, the doorway to the kitchen, a round ceiling light
  ctx.fillStyle = '#fbfbf9'; ctx.fillRect(ox + 6, fy - 150, 52, 150); ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(ox + 6, fy - 150, 52, 2); ctx.fillRect(ox + 56, fy - 150, 2, 150);
  ctx.fillStyle = '#9aa0a6'; ctx.fillRect(ox + 46, fy - 78, 8, 2);
  ctx.fillStyle = '#f7f3ea'; ctx.fillRect(ox + 64, fy - 154, 56, 154);
  ctx.fillStyle = '#efe6d2'; ctx.fillRect(ox + 68, fy - 150, 48, 150);                       // the kitchen beyond
  ctx.fillStyle = '#ffffff'; ctx.fillRect(ox + 68, fy - 112, 48, 30); ctx.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = fy - 112; y < fy - 82; y += 6) ctx.fillRect(ox + 68, y, 48, 1);
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(ox + 68, fy - 150, 48, 30); ctx.fillStyle = '#7a5a3c'; ctx.fillRect(ox + 68, fy - 82, 48, 4);
  ctx.fillStyle = '#c9ccd0'; ctx.fillRect(ox + 82, fy - 78, 28, 50); ctx.fillStyle = '#b4b8bd'; ctx.fillRect(ox + 82, fy - 72, 28, 2);
  ctx.fillStyle = '#b98a5a'; ctx.fillRect(ox + 68, fy - 28, 48, 28);
  ctx.fillStyle = '#fbf6e6'; ctx.beginPath(); ctx.ellipse(ox + 40, oy + 12, 16, 6, 0, 0, Math.PI); ctx.fill();
  { const lg = ctx.createRadialGradient(ox + 40, oy + 14, 0, ox + 40, oy + 14, 70); lg.addColorStop(0, 'rgba(255,236,190,0.45)'); lg.addColorStop(1, 'rgba(255,236,190,0)'); ctx.fillStyle = lg; ctx.fillRect(ox - 30, oy, 140, 90); }
  // the three flags (Hungary, Ukraine, Sweden) in a row above the Courage picture
  const frame = (x, y, w, h) => { ctx.fillStyle = '#5a4632'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6); ctx.fillStyle = '#f6f2ea'; ctx.fillRect(x, y, w, h); };
  const fx = ox + 18, fyy = oy + 26;
  frame(fx, fyy, 22, 15); ctx.fillStyle = '#ce2939'; ctx.fillRect(fx, fyy, 22, 5); ctx.fillStyle = '#477050'; ctx.fillRect(fx, fyy + 10, 22, 5);
  frame(fx + 30, fyy, 22, 15); ctx.fillStyle = '#0057b7'; ctx.fillRect(fx + 30, fyy, 22, 8); ctx.fillStyle = '#ffd700'; ctx.fillRect(fx + 30, fyy + 8, 22, 7);
  frame(fx + 60, fyy, 22, 15); ctx.fillStyle = '#006aa7'; ctx.fillRect(fx + 60, fyy, 22, 15); ctx.fillStyle = '#fecc00'; ctx.fillRect(fx + 67, fyy, 3, 15); ctx.fillRect(fx + 60, fyy + 6, 22, 3);
  const bx = ox + 36, by = oy + 56;
  frame(bx, by, 46, 34);
  ctx.fillStyle = '#7fb3d9'; ctx.fillRect(bx, by + 20, 46, 14);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(bx + 22, by + 4); ctx.lineTo(bx + 22, by + 20); ctx.lineTo(bx + 34, by + 20); ctx.fill();
  ctx.fillStyle = '#c0392b'; ctx.fillRect(bx + 12, by + 20, 26, 4);
  // -- the dining room: balcony windows with snowy trees, a paper star, a trailing plant, the pendant lamp
  const dx = pR + 12, dw = ox + W - dx;
  ctx.fillStyle = '#f2f0eb'; ctx.fillRect(dx, oy + 9, dw, H - 9);
  const wx = dx + 10, wy = oy + 28, ww = dw - 16, wh = 118;
  ctx.fillStyle = '#fbfbf9'; ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
  const sg = ctx.createLinearGradient(0, wy, 0, wy + wh); sg.addColorStop(0, '#c9d3de'); sg.addColorStop(1, '#eef2f6'); ctx.fillStyle = sg; ctx.fillRect(wx, wy, ww, wh);
  ctx.strokeStyle = 'rgba(110,100,95,0.7)'; ctx.lineWidth = 1.5;                            // bare winter trees
  for (let i = 0; i < 4; i++) { const tx0 = wx + 12 + i * (ww - 20) / 3, tb = wy + wh - 30; ctx.beginPath(); ctx.moveTo(tx0, tb); ctx.lineTo(tx0, tb - 60); for (let k = 0; k < 4; k++) { const yy = tb - 20 - k * 12, d = k % 2 ? 1 : -1; ctx.moveTo(tx0, yy); ctx.lineTo(tx0 + d * 14, yy - 12); } ctx.stroke(); }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(wx, wy + wh - 34, ww, 4); ctx.fillRect(wx, wy + wh - 14, ww, 14);   // the balcony railing and snow on it
  for (let x = wx + 4; x < wx + ww; x += 10) ctx.fillRect(x, wy + wh - 30, 3, 16);
  ctx.fillStyle = '#fbfbf9'; ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
  ctx.fillStyle = '#ffffff'; for (let i = 0; i < 14; i++) ctx.fillRect(wx + (hash(i, 3) * ww + time * 6) % ww, wy + (hash(i, 5) * wh + time * 16) % wh, 2, 2);
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(wx - 8, wy - 10); ctx.lineTo(wx + ww + 8, wy - 10); ctx.stroke();   // curtain rod with the trailing plant
  for (let i = 0; i < 16; i++) { const lx = wx - 6 + i * (ww + 12) / 15, ly = wy - 10 + Math.abs(Math.sin(i * 1.3)) * 10 + (i % 3) * 4; ctx.fillStyle = i % 2 ? '#4f8a3c' : '#6aa64a'; ctx.beginPath(); ctx.ellipse(lx, ly, 4, 2.6, i, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#4f8a3c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(wx + ww - 4, wy - 10); ctx.lineTo(wx + ww - 2, wy + 40); ctx.stroke();
  for (let k = 0; k < 4; k++) { ctx.fillStyle = '#5a9a44'; ctx.beginPath(); ctx.ellipse(wx + ww - 2 + (k % 2 ? 3 : -3), wy + 4 + k * 11, 4, 2.5, 0.6, 0, 7); ctx.fill(); }
  { const sx0 = wx + 22, sy0 = wy + 30 + Math.sin(time * 0.8) * 1.5;                        // a golden paper star in the window
    ctx.strokeStyle = '#b8a070'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx0, wy - 10); ctx.lineTo(sx0, sy0 - 10); ctx.stroke();
    ctx.fillStyle = '#e8c45a'; ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 4.5 : 11, a = k * Math.PI / 5 - Math.PI / 2; ctx.lineTo(sx0 + Math.cos(a) * r, sy0 + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
  { const lx = dx + dw / 2 + 8;                                                              // the pendant lamp
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx, oy + 9); ctx.lineTo(lx, oy + 44); ctx.stroke();
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(lx - 5, oy + 9, 10, 4);
    ctx.fillStyle = 'rgba(230,236,240,0.55)'; ctx.fillRect(lx - 9, oy + 44, 18, 20); ctx.strokeStyle = 'rgba(160,170,175,0.8)'; ctx.strokeRect(lx - 9, oy + 44, 18, 20);
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.ellipse(lx, oy + 55, 3, 5, 0, 0, 7); ctx.fill();
    const lg = ctx.createRadialGradient(lx, oy + 55, 0, lx, oy + 55, 80); lg.addColorStop(0, 'rgba(255,214,140,0.45)'); lg.addColorStop(1, 'rgba(255,214,140,0)'); ctx.fillStyle = lg; ctx.fillRect(lx - 80, oy + 9, 160, 140); }
  // the dining table with its white cloth and wooden folding chairs
  ctx.fillStyle = '#c9a06a'; ctx.fillRect(dx + 4, fy - 46, 6, 46); ctx.fillRect(dx + dw - 12, fy - 46, 6, 46);
  ctx.fillStyle = '#f7f5ef'; ctx.fillRect(dx, fy - 54, dw, 12); ctx.fillStyle = '#e8e4da'; ctx.fillRect(dx, fy - 44, dw, 3);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(dx + 20, fy - 60, 14, 6); ctx.fillRect(dx + 60, fy - 59, 10, 5); ctx.fillStyle = '#e8c45a'; ctx.fillRect(dx + 96, fy - 62, 4, 8);
  const chair = (x, f) => { ctx.fillStyle = '#b8864e'; ctx.fillRect(x, fy - 64, 4, 64); ctx.fillRect(x, fy - 30, 22 * f, 4); ctx.fillRect(x + 20 * f, fy - 30, 3, 30); ctx.fillStyle = '#a8784a'; for (let k = 0; k < 3; k++) ctx.fillRect(x - (f < 0 ? 0 : 0), fy - 62 + k * 8, 4, 3); };
  chair(dx + 2, 1); chair(dx + dw - 6, -1);
  // -- the TV wall: grey between the two white posts, with the white dots; white railings beside it
  ctx.fillStyle = '#9a9599'; ctx.fillRect(pL + 12, oy + 9, pR - pL - 12, rail - oy - 9);
  ctx.fillRect(cx - 150, rail, 300, fy - rail);
  ctx.fillStyle = 'rgba(255,240,220,0.08)'; ctx.fillRect(pL + 12, oy + 9, pR - pL - 12, fy - oy - 9);
  ctx.fillStyle = '#f2f1ee'; for (const [ddx, ddy, r] of [[-112, 22, 5], [-8, 24, 5], [-170, 46, 3], [-158, 46, 3]]) { ctx.beginPath(); ctx.arc(cx + ddx, oy + ddy, r, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#f4f3ef';
  for (const [r0, r1] of [[pL + 12, cx - 150], [cx + 150, pR]]) {
    ctx.fillRect(r0, rail, r1 - r0, 6);
    for (let x = r0 + 6; x < r1 - 2; x += 14) ctx.fillRect(x, rail + 6, 4, fy - rail - 6);
  }
  ctx.fillStyle = '#f7f6f2'; ctx.fillRect(pL, oy, 12, H); ctx.fillRect(pR, oy, 12, H);       // the white posts
  ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(pL + 10, oy, 2, H); ctx.fillRect(pR + 10, oy, 2, H);
  const tx = TV.x - cam.x, ty = TV.y - cam.y;
  ctx.fillStyle = '#0d0e11'; ctx.fillRect(tx - 3, ty - 3, TV.w + 6, TV.h + 6);                  // thin bezel
  ctx.fillStyle = '#d4d0c9'; ctx.fillRect(tx, ty, TV.w, TV.h);
  if (L.active && depth < TV_DEPTH) {                    // the TV shows this very room, and in it the TV again...
    ctx.save(); ctx.beginPath(); ctx.rect(tx, ty, TV.w, TV.h); ctx.clip();
    ctx.translate(tx, ty); ctx.scale(TV.w / VW, TV.h / VH);
    drawRoomView(depth + 1);
    ctx.restore();
  } else { ctx.fillStyle = '#1d2230'; ctx.fillRect(tx, ty, TV.w, TV.h); }
  ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(tx, ty, TV.w, TV.h / 2);
  ctx.strokeStyle = '#0d0e11'; ctx.lineWidth = 3; ctx.beginPath();                             // the two splayed feet
  ctx.moveTo(tx + 34, ty + TV.h + 3); ctx.lineTo(tx + 22, fy - 56); ctx.moveTo(tx + 34, ty + TV.h + 3); ctx.lineTo(tx + 46, fy - 56);
  ctx.moveTo(tx + TV.w - 34, ty + TV.h + 3); ctx.lineTo(tx + TV.w - 46, fy - 56); ctx.moveTo(tx + TV.w - 34, ty + TV.h + 3); ctx.lineTo(tx + TV.w - 22, fy - 56); ctx.stroke();
  const sbx = cx - 150, sbt = fy - 56;                                                    // oak sideboard with sliding doors
  ctx.fillStyle = '#d9b583'; ctx.fillRect(sbx, sbt, 300, 42);
  ctx.fillStyle = '#e4c493'; ctx.fillRect(sbx, sbt, 300, 4);
  ctx.fillStyle = '#c9a06c'; ctx.fillRect(sbx + 6, sbt + 8, 142, 30); ctx.fillRect(sbx + 152, sbt + 8, 142, 30);
  ctx.fillStyle = '#d4ad78'; ctx.fillRect(sbx + 8, sbt + 10, 138, 26); ctx.fillRect(sbx + 154, sbt + 10, 138, 26);
  ctx.fillStyle = 'rgba(120,80,40,0.12)'; for (let i = 0; i < 8; i++) ctx.fillRect(sbx + 12 + i * 36, sbt + 12, 18, 1);
  ctx.fillStyle = '#c99d66'; ctx.fillRect(sbx + 28, sbt + 42, 10, 14); ctx.fillRect(sbx + 262, sbt + 42, 10, 14); ctx.fillRect(sbx + 20, fy - 4, 260, 4);   // sled base
  ctx.fillStyle = '#efe9df'; ctx.fillRect(sbx + 14, sbt - 9, 8, 9); ctx.fillRect(sbx + 25, sbt - 7, 7, 7);   // candles and a diffuser
  ctx.fillStyle = '#2a2420'; ctx.fillRect(sbx + 36, sbt - 8, 6, 8); ctx.fillStyle = '#7a6a5a'; ctx.fillRect(sbx + 38, sbt - 20, 1, 12); ctx.fillRect(sbx + 40, sbt - 18, 1, 10);
  ctx.fillStyle = '#2a2420'; ctx.fillRect(sbx + 280, sbt - 12, 9, 12); ctx.fillStyle = `rgba(255,200,110,${0.8 + 0.2 * Math.sin(time * 9)})`; ctx.beginPath(); ctx.ellipse(sbx + 284.5, sbt - 15, 1.8, 3, 0, 0, 7); ctx.fill();   // a lit candle
  const speaker = x => {
    ctx.fillStyle = '#17181c'; ctx.fillRect(x, fy - 112, 32, 112);
    ctx.fillStyle = '#222328'; ctx.fillRect(x + 2, fy - 110, 28, 70);
    ctx.fillStyle = '#2c2d33'; ctx.fillRect(x + 2, fy - 38, 28, 4);
    ctx.fillStyle = '#5a5c63'; ctx.fillRect(x + 13, fy - 30, 6, 1);
  };
  speaker(cx - 188); speaker(cx + 156);
  const sx = cx + 192;                                                                    // subwoofer: cherry wood, grey front
  ctx.fillStyle = '#8a4a2c'; ctx.fillRect(sx, fy - 50, 50, 50); ctx.fillStyle = '#9c5636'; ctx.fillRect(sx, fy - 50, 50, 3);
  ctx.fillStyle = '#3c4552'; ctx.beginPath(); ctx.moveTo(sx + 6, fy - 4); ctx.lineTo(sx + 6, fy - 30); ctx.quadraticCurveTo(sx + 6, fy - 46, sx + 24, fy - 46); ctx.lineTo(sx + 46, fy - 46); ctx.lineTo(sx + 46, fy - 4); ctx.fill();
  // the guests, the little ones (and Johan and Alexandra, coming in with... nothing, yet)
  const cheer = L.cake;
  for (const gst of L.guests) {
    drawNpc(gst.wx - cam.x + 16, fy, gst, gst.carries ? 0 : cheer ? (Math.floor(time * 2 + gst.x) % 2 ? 5 : 0) : 0);
    if (gst.carries) {                                     // the little one sits on dad's arm, bouncing when everyone cheers
      const gx = gst.wx - cam.x + 16, bob = cheer ? Math.abs(Math.sin(time * 5)) * 2 : 0;
      drawNpc(gx + 8 * (gst.face || -1), fy - 17 - bob, { sprite: gst.carries, face: gst.face, scale: 0.34 }, cheer ? 5 : 0);
      ctx.fillStyle = '#f2ece0'; ctx.fillRect(gx + 2 * (gst.face || -1) - 4, fy - 20, 12, 3);   // dad's arm under the little one
    }
  }
  for (const who of [L.alex, L.johan]) {                       // Johan and Alexandra, coming in together
    const wf = who.walk ? [1, 2, 3, 2][Math.floor(time * 8 + (who === L.alex ? 1 : 0)) % 4] : (L.magic && !L.cake) ? 5 : 0;
    drawNpc(who.wx - cam.x + 16, fy, who, wf);
  }
}
function drawCake(x, y) {               // white cake, two tiers, gives nothing away; y = bottom
  ctx.fillStyle = '#d9c7a8'; ctx.fillRect(x - 18, y - 2, 36, 3);              // plate
  ctx.fillStyle = '#fbf8f2'; ctx.fillRect(x - 15, y - 16, 30, 14); ctx.fillRect(x - 10, y - 27, 20, 11);
  ctx.fillStyle = '#efe7d8'; ctx.fillRect(x - 15, y - 6, 30, 4); ctx.fillRect(x - 10, y - 19, 20, 3);
  ctx.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) ctx.beginPath(), ctx.arc(x - 12.5 + i * 5, y - 16, 2.5, 0, 7), ctx.fill();
  const sp = ['#ffd95a', '#9ed49a', '#f2b05a'];
  for (let i = 0; i < 10; i++) { ctx.fillStyle = sp[i % 3]; ctx.fillRect(x - 13 + hash(i, 4) * 26, y - 14 + hash(i, 6) * 10, 2, 1); }
  ctx.fillStyle = '#e8b830'; ctx.font = 'bold 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', x, y - 29); ctx.textAlign = 'left';
}
function drawLivingFront() {            // things in front of the people: the cake, the controllers, the final words
  const L = living; if (!L || !L.active) return;
  const rx = TV.x + TV.w / 2 - cam.x, ry = 14 * T - cam.y;              // the teal rug in front of the TV
  ctx.fillStyle = '#4f8c88'; ctx.beginPath(); ctx.moveTo(rx - 190, ry + 1); ctx.lineTo(rx + 190, ry + 1); ctx.lineTo(rx + 200, ry + 10); ctx.lineTo(rx - 200, ry + 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(rx - 186, ry + 2, 372, 1);
  for (const p of players) {           // Botond and Nika hold their controllers
    const hx = p.x + p.w / 2 + p.face * 7 - cam.x, hy = p.y + 27 - cam.y;
    ctx.fillStyle = '#2b2d33'; ctx.fillRect(hx - 5, hy - 2, 10, 5); ctx.fillStyle = '#c0392b'; ctx.fillRect(hx + 1, hy - 1, 2, 2);
  }
  if (L.cake) drawCake((L.johan.wx + L.alex.wx) / 2 - cam.x + 16, 14 * T - 18 - cam.y);
  if (L.t > LINE_AT) {
    const a = clamp((L.t - LINE_AT) / 0.8, 0, 1), s = 0.85 + 0.15 * easeOutBack(a);
    ctx.globalAlpha = a; ctx.save(); ctx.translate(VW / 2, 70); ctx.scale(s, s);
    bigText('Time to cut the cake!', 0, 0, 44, '#ffffff', '#5a3a20'); ctx.restore();
    if (L.t > LINE_AT + 1.4) { ctx.globalAlpha = clamp((L.t - LINE_AT - 1.4) / 0.8, 0, 1); bigText(C.endText, VW / 2, 112, 20, '#fff', '#5a3a20'); }
    ctx.globalAlpha = 1;
  }
}
function startLevel2() {               // level 2: spring, back in the garden
  if (living) living.active = false;
  level2 = true; particles.length = 0;
  exitNursery();
}
function exitNursery() {
  nursery.active = false; nursery.done = true;
  placePlayers(195 * T, 14);
  updateCamera(0, true);
  showCard("It's time, let's drive to the hospital!", 'Both of you, get in the car', 7);
}
function updateNursery(dt) {
  const n = nursery;
  if (!n || !n.active) return;
  n.t += dt; n.sndT -= dt;
  if (n.phase === 'done') {
    if (n.t > 5.5 && !fade) startFade(enterLiving, 'And today…', null, 1.8);
    return;
  }
  const from = n.phase === 'tear' ? 0 : 1, to = from + 1;
  let changed = 0;
  for (const p of players) {           // hands sweep the wall around the upper body (and a bit above the head)
    const i0 = Math.max(0, Math.floor((p.x - 10 - NUR.x0) / NUR.cw)), i1 = Math.min(NUR.nx - 1, Math.floor((p.x + p.w + 10 - NUR.x0) / NUR.cw));
    const j0 = Math.max(0, Math.floor((p.y - 18 - NUR.y0) / NUR.cw)), j1 = Math.min(NUR.ny - 1, Math.floor((p.y + p.h - 4 - NUR.y0) / NUR.cw));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NUR.nx + i;
      if (n.cells[k] !== from) continue;
      n.cells[k] = to; changed++;
      const cx = NUR.x0 + i * NUR.cw + 8, cy = NUR.y0 + j * NUR.cw + 8;
      if (from === 0 && Math.random() < 0.5)       // scraps of old wallpaper flutter down
        particles.push({ x: cx, y: cy, vx: rnd(-60, 60), vy: rnd(-80, 0), g: 500, life: 1.1, size: rnd(4, 8), spark: hash(i, j) > 0.5 ? '#c9873a' : '#7a4a22', rot: 0, vr: 0 });
      else if (from === 1 && Math.random() < 0.12)
        particles.push({ x: cx, y: cy, vx: rnd(-20, 20), vy: rnd(0, 40), g: 300, life: 0.5, size: 3, spark: SAGE, rot: 0, vr: 0 });
    }
  }
  if (changed) {
    n.left -= changed;
    if (n.sndT <= 0) { n.sndT = 0.09; if (from === 0) noise(0.08, 0.05, 0, false, 1400 + Math.random() * 900); else noise(0.12, 0.025, 0, false, 500); }
  }
  if (n.left <= n.total * 0.02) {                   // close enough: finish the last little bits
    for (let k = 0; k < n.cells.length; k++) if (n.cells[k] === from) n.cells[k] = to;
    if (n.phase === 'tear') { n.phase = 'paint'; n.left = n.total; SFX.coin(); showCard('Now paint the walls!', null); }
    else {
      n.phase = 'done'; n.t = 0; SFX.fanfare();
      for (let i = 0; i < 16; i++) sparkle(256 * T + rnd(-40, 40), 13 * T + rnd(-30, 10));
      showCard('All ready for minivän.', null);
    }
  }
}
function arriveRonninge() {
  sailed = true; sail = null; state = 'play'; playT = 2;
  if (musicSrc !== (C.music || '')) playMusic(C.music);
  const ax = arrive ? arrive.wx : players[0].x, gy = groundTop(Math.floor(ax / T) + 1);
  players.forEach((p, i) => {
    p.x = ax + 4 + i * 30; p.y = gy - p.h - 1; p.vx = p.vy = 0; p.face = 1; p.offT = 0;
    p.safe = { x: p.x, y: p.y };
  });
  updateCamera(0, true);
}

// ---- a star shape with a soft glow
function drawStar(sx, sy, r) {
  const tw = 1 + Math.sin(time * 7) * 0.12;
  ctx.fillStyle = 'rgba(255,226,120,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, r * 2.4 * tw, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd95a'; star(sx, sy, r * 1.15 * tw);
  ctx.fillStyle = '#fff6c8'; star(sx, sy, r * 0.55 * tw);
}

// ---- falling in the water
function splash(x, y) {
  for (let i = 0; i < 12; i++) particles.push({ x: x + rnd(-8, 8), y, vx: rnd(-90, 90), vy: -rnd(120, 300), g: 1400, life: 0.7, size: 3, spark: P.waterLight, rot: 0, vr: 0 });
  noise(0.35, 0.09, 0, false, 1400);
}

// ================================================================ SCENERY
const par = (wx, f) => VW / 2 + (wx - (cam.x + VW / 2)) * f;   // parallax screen x
function drawBackdrop(groundY) {     // far layer: between the far and near hills
  for (const p of props) {
    if (p.type === 'skyline') drawSkyline(par(p.wx, 0.3), groundY - 18);
    else if (p.type === 'forest') drawForest(p, groundY);
  }
}
function drawSkyline(cx, by) {
  if (cx < -400 || cx > VW + 400) return;
  ctx.fillStyle = 'rgba(52,72,130,0.32)';
  for (let i = -9; i <= 9; i++) {                     // city blocks
    const h = 26 + hash(i, 7) * 46, w = 26 + hash(i, 3) * 14;
    ctx.fillRect(cx + i * 30 - w / 2, by - h, w, h);
  }
  // City Hall: tower with a lantern and the three crowns
  ctx.fillRect(cx - 110, by - 64, 80, 64);
  ctx.fillRect(cx - 60, by - 168, 26, 168);
  ctx.fillRect(cx - 55, by - 186, 16, 18);
  ctx.fillRect(cx - 48.5, by - 204, 3, 18);
  ctx.fillStyle = 'rgba(232,194,74,0.8)';
  for (let k = -1; k <= 1; k++) { const x = cx - 47 + k * 4; ctx.fillRect(x - 1.5, by - 210 + (k ? 3 : 0), 3, 3); }
  // Riddarholmen church and its open spire
  ctx.fillStyle = 'rgba(52,72,130,0.32)';
  ctx.fillRect(cx + 60, by - 70, 34, 70);
  ctx.beginPath(); ctx.moveTo(cx + 62, by - 70); ctx.lineTo(cx + 77, by - 175); ctx.lineTo(cx + 92, by - 70); ctx.fill();
  // the Globe
  ctx.beginPath(); ctx.arc(cx + 200, by, 38, Math.PI, 0); ctx.fill();
}
function drawForest(p, groundY) {
  const x0 = p.wx, x1 = (p.x1 || p.x + 60) * T;
  for (let wx = x0, i = 0; wx < x1; wx += 22, i++) {
    const sx = par(wx, 0.6); if (sx < -40 || sx > VW + 40) continue;
    const h = 60 + hash(i, 11) * 50, y = groundY - 6 - hash(i, 5) * 10;
    if (hash(i, 9) > 0.45) {                          // pine, with snow on its branches
      ctx.fillStyle = 'rgba(30,70,52,0.6)';
      ctx.beginPath(); ctx.moveTo(sx - 16, y); ctx.lineTo(sx, y - h); ctx.lineTo(sx + 16, y); ctx.fill();
      if (!level2) {
        ctx.fillStyle = 'rgba(245,249,253,0.85)';
        ctx.beginPath(); ctx.moveTo(sx - 6, y - h * 0.62); ctx.lineTo(sx, y - h); ctx.lineTo(sx + 6, y - h * 0.62); ctx.fill();
        ctx.fillRect(sx - 12, y - h * 0.3, 24, 3);
      }
    } else {                                          // bare winter birch
      ctx.fillStyle = 'rgba(240,240,236,0.8)'; ctx.fillRect(sx - 2, y - h * 0.9, 4, h * 0.9);
      ctx.fillStyle = 'rgba(60,60,60,0.5)'; for (let k = 0; k < 4; k++) ctx.fillRect(sx - 2, y - h * (0.2 + k * 0.18), 3, 2);
      ctx.strokeStyle = 'rgba(90,80,70,0.45)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let k = 0; k < 4; k++) { const by = y - h * (0.45 + k * 0.12), d = k % 2 ? 1 : -1; ctx.moveTo(sx, by); ctx.lineTo(sx + d * 12, by - 10); }
      ctx.stroke();
      if (level2) {                                   // spring: fresh light-green leaves on the birches
        ctx.fillStyle = 'rgba(150,200,95,0.75)';
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(sx + (hash(i, k) - 0.5) * 22, y - h * (0.55 + hash(i, k + 5) * 0.4), 8 + hash(i, k + 9) * 5, 0, 7); ctx.fill(); }
      }
    }
  }
}
function drawProps() {               // world layer, before the tiles
  for (const p of props) {
    const x = Math.round(p.wx - cam.x), gy = Math.round(p.gy - cam.y);
    if (x < -700 || x > VW + 400) continue;
    switch (p.type) {
      case 'flag': drawFlag(x + 16, gy, p.country); break;
      case 'sign': drawSign(x + 16, gy, p.text, p.style); break;
      case 'apartment': drawApartment(x, gy); break;
      case 'university': drawUniversity(x, gy); break;
      case 'nursery': drawNursery(); break;
      case 'living': drawLiving(); break;
      case 'corridor': drawCorridor(); drawNurses(); break;
      case 'car': drawCarSide(x, gy); break;
      case 'office': drawOffice(x, gy); break;
      case 'stage': drawStage(x, gy); break;
      case 'pub': drawPub(x, gy, p); break;
      case 'pickup': if (!p.taken) drawPickup(x + 16, gy - 34 + Math.sin(time * 3) * 3, p.item); break;
      case 'house': drawHouse(x, p); break;
      case 'mailbox': drawMailbox(x + 16, gy); break;
      case 'tree': drawTree(x + 16, gy); break;
      case 'npc': drawNpc(x + 16, gy, p); break;
      case 'boat': if ((p.at === 'jetty') === sailed) drawBoatSide(x, 14 * T + 10 - cam.y); break;
    }
  }
}
function drawFlag(x, gy, country) {
  ctx.fillStyle = '#8d939c'; ctx.fillRect(x - 2, gy - 118, 4, 118);
  ctx.fillStyle = '#e8c24a'; ctx.beginPath(); ctx.arc(x, gy - 120, 4, 0, 7); ctx.fill();
  const cols = country === 'HU' ? ['#ce2939', '#ffffff', '#477050'] : ['#0057b7', '#ffd700'];
  const fw = 46, fh = 30, n = cols.length;
  for (let i = 0; i < fw; i += 2) {
    const wave = Math.sin(time * 4 - i * 0.18) * 2 * (i / fw);
    for (let k = 0; k < n; k++) { ctx.fillStyle = cols[k]; ctx.fillRect(x + 2 + i, gy - 114 + wave + k * fh / n, 2, fh / n + 0.5); }
  }
}
function drawSign(x, gy, text, style) {
  ctx.font = 'bold 11px "Segoe UI", sans-serif';
  const w = ctx.measureText(text).width + 14;
  if (style === 'street') {      // Stockholm street sign: blue, white border
    ctx.fillStyle = '#8d939c'; ctx.fillRect(x - 2, gy - 62, 4, 62);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - w / 2 - 2, gy - 80, w + 4, 22);
    ctx.fillStyle = '#1d4f91'; ctx.fillRect(x - w / 2, gy - 78, w, 18);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.fillText(text, x, gy - 65); ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = P.woodDark; ctx.fillRect(x - 3, gy - 46, 6, 46);
    ctx.fillStyle = P.woodDark; ctx.fillRect(x - w / 2 - 2, gy - 66, w + 4, 24);
    ctx.fillStyle = P.wood; ctx.fillRect(x - w / 2, gy - 64, w, 20);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(text, x, gy - 50); ctx.textAlign = 'left';
  }
  if (x + cam.x >= SNOW_X) snowCap(x - w / 2 - 2, style === 'street' ? gy - 80 : gy - 66, w + 4, 4);
}
function drawApartment(x, gy) {      // a modern Liljeholmen block
  const w = 330, fl = 7, fh = 30, top = gy - fl * fh - 8;
  ctx.fillStyle = '#d9d4ca'; ctx.fillRect(x, top, w, gy - top);
  ctx.fillStyle = '#3e434c'; ctx.fillRect(x - 4, top - 6, w + 8, 8);
  for (let f = 0; f < fl; f++) {
    const y = gy - (f + 1) * fh;
    for (let i = 0; i < 8; i++) {
      const wx = x + 12 + i * 40;
      const lit = f === 3 && i === 5;                 // one warm window
      ctx.fillStyle = lit ? '#ffd77a' : (hash(i, f) > 0.75 ? '#7d93a8' : '#5d7286');
      ctx.fillRect(wx, y + 6, 26, 18);
      if (f > 0 && i % 2 === 0) {                      // glass balconies
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(wx - 4, y + 16, 64, 10);
        ctx.fillStyle = '#3e434c'; ctx.fillRect(wx - 4, y + 15, 64, 2);
      }
    }
  }
  ctx.fillStyle = '#4b5563'; ctx.fillRect(x, gy - 30, w, 30);              // glass ground floor
  ctx.fillStyle = 'rgba(190,220,240,0.55)'; for (let i = 0; i < 6; i++) ctx.fillRect(x + 8 + i * 54, gy - 26, 46, 26);
}
function drawHouse(x0, p) {          // Barrstigen 5: split-level, one storey at the front, two at the back
  const tx = p.x, yS = groundTop(tx) - cam.y, yG = groundTop(tx + 7) - cam.y;
  const dep = 256, split = 160, yR = yS - 86;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(x0, yS); ctx.lineTo(x0, yR); ctx.lineTo(x0 + dep, yR - 3); ctx.lineTo(x0 + dep, yG);
  ctx.lineTo(x0 + split, yG); ctx.lineTo(x0 + split, yS); ctx.closePath();
  ctx.fillStyle = '#e4e7ea'; ctx.fill(); ctx.clip();
  ctx.fillStyle = '#cfd4d9'; for (let y = yR + 6; y < yG; y += 7) ctx.fillRect(x0, y, dep, 1);   // light grey panelling
  ctx.restore();
  // windows with blue-grey trim; patio door on the garden level
  const win = (x, y, w, h) => { ctx.fillStyle = '#7c8ea3'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6); ctx.fillStyle = '#a9c4dc'; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 3, y + 3, 4, h - 6); };
  win(x0 + 22, yR + 26, 22, 22);                 // small frosted window
  win(x0 + 96, yR + 20, 36, 44);
  win(x0 + 196, yR + 20, 40, 44);
  win(x0 + 190, yS + 14, 50, yG - yS - 20);     // patio doors to the back garden
  // flat dark roof, red-brown gable trim, chimney with two dishes, old TV aerial
  ctx.fillStyle = '#3b4250'; ctx.fillRect(x0 - 10, yR - 8, dep + 20, 9);
  ctx.fillStyle = '#b5532f'; ctx.fillRect(x0 - 10, yR - 10, dep + 20, 3);
  ctx.fillStyle = '#5b5f66'; ctx.fillRect(x0 + 40, yR - 34, 18, 26);
  ctx.fillStyle = '#e8eaed'; ctx.beginPath(); ctx.ellipse(x0 + 68, yR - 22, 6, 8, -0.4, 0, 7); ctx.ellipse(x0 + 30, yR - 18, 5, 7, 0.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#555'; ctx.fillRect(x0 + 236, yR - 50, 2, 42); ctx.fillRect(x0 + 226, yR - 46, 22, 2); ctx.fillRect(x0 + 229, yR - 38, 16, 2);
  // entrance canopy on a white post, and the number 5
  ctx.fillStyle = '#2c2f36'; ctx.fillRect(x0 - 40, yR + 16, 40, 5);
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(x0 - 38, yR + 21, 5, yS - yR - 21);
  ctx.fillStyle = '#4a4f57'; ctx.font = '900 18px "Arial Black", sans-serif'; ctx.fillText('5', x0 + 58, yR + 46);
  // wooden deck (porch) on the garden side
  ctx.fillStyle = P.woodDark; ctx.fillRect(x0 + dep, yG - 10, 70, 10);
  ctx.fillStyle = P.wood; ctx.fillRect(x0 + dep, yG - 12, 70, 4);
  for (let i = 0; i <= 70; i += 14) ctx.fillRect(x0 + dep + i, yG - 34, 3, 22);
  ctx.fillRect(x0 + dep, yG - 36, 72, 3);
  // overgrown front garden: honeysuckle, the red-tipped shrub, a round green one, lavender
  const bush = (x, y, r, c1, c2) => { ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(x, y - r, r, 0, 7); ctx.arc(x + r * 0.8, y - r * 0.7, r * 0.8, 0, 7); ctx.arc(x - r * 0.8, y - r * 0.6, r * 0.7, 0, 7); ctx.fill(); if (c2) { ctx.fillStyle = c2; for (let i = 0; i < 6; i++) ctx.fillRect(x - r + hash(i, 1) * r * 2, y - r * 2 + hash(i, 2) * r, 3, 3); } };
  // (winter: the garden sleeps under the snow)
  const snowy = (x, y, r) => {
    if (level2) { for (let i = 0; i < 9; i++) { ctx.fillStyle = ['#ffd84a', '#ffffff', '#e8a4c8', '#b9a3e3'][i % 4]; ctx.beginPath(); ctx.arc(x + (hash(x, i) - 0.5) * r * 2.2, y - r * (0.5 + hash(i, x) * 1.3), 2.2, 0, 7); ctx.fill(); } return; }
    ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.arc(x, y - r * 1.55, r * 0.75, Math.PI, 0); ctx.arc(x + r * 0.7, y - r * 1.25, r * 0.55, Math.PI, 0); ctx.arc(x - r * 0.7, y - r * 1.1, r * 0.5, Math.PI, 0); ctx.fill(); };
  bush(x0 - 70, yS, 20, '#6f8f4a'); snowy(x0 - 70, yS, 20);
  bush(x0 - 22, yS, 15, '#4f6f3a', '#9c4a2e'); snowy(x0 - 22, yS, 15);
  bush(x0 + 14, yS, 22, '#2f5f3a'); snowy(x0 + 14, yS, 22);
  if (level2) { ctx.fillStyle = '#9474c9'; for (let i = 0; i < 12; i++) ctx.fillRect(x0 - 136 + i * 5.5, yS - 10 - (i % 3) * 3, 3, 8); }   // lavender in the flower bed
  else { ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.ellipse(x0 - 105, yS, 34, 6, 0, Math.PI, 0); ctx.fill(); }   // a drift over the flower bed
  // snow on the roof, the chimney, the canopy and the deck railing; warm light in the windows
  snowCap(x0 - 10, yR - 9, dep + 20, 7); snowCap(x0 + 40, yR - 34, 18, 4);
  snowCap(x0 - 40, yR + 16, 40, 4); snowCap(x0 + dep, yG - 36, 72, 4);
  ctx.fillStyle = 'rgba(255,214,140,0.35)'; ctx.fillRect(x0 + 96, yR + 20, 36, 44); ctx.fillRect(x0 + 196, yR + 20, 40, 44);
}
// Their car in the garden, from the side (the colour is CONFIG.drive.carColor)
function drawCarSide(x, gy) {     // a white coupé SUV: sloping roof, black cladding, big two-tone wheels
  const col = DCFG.carColor, y = gy;
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + 80, y - 2, 82, 6, 0, 0, 7); ctx.fill();
  // body: short tail with a lip, long sloping roof, short bonnet
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 16); ctx.lineTo(x + 3, y - 34); ctx.quadraticCurveTo(x + 4, y - 44, x + 12, y - 47);
  ctx.lineTo(x + 18, y - 48); ctx.quadraticCurveTo(x + 46, y - 64, x + 80, y - 66);
  ctx.quadraticCurveTo(x + 98, y - 66, x + 106, y - 60); ctx.lineTo(x + 122, y - 48);
  ctx.quadraticCurveTo(x + 148, y - 45, x + 158, y - 38); ctx.lineTo(x + 160, y - 26); ctx.lineTo(x + 158, y - 16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(x + 6, y - 30, 150, 12);                    // shadow under the shoulder line
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + 14, y - 40, 136, 1.5);
  // tinted windows, black pillars
  ctx.fillStyle = '#23272d';
  ctx.beginPath(); ctx.moveTo(x + 24, y - 47); ctx.quadraticCurveTo(x + 48, y - 60, x + 78, y - 62); ctx.quadraticCurveTo(x + 96, y - 62, x + 103, y - 57); ctx.lineTo(x + 115, y - 47); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(160,190,205,0.35)'; ctx.beginPath(); ctx.moveTo(x + 84, y - 60); ctx.quadraticCurveTo(x + 96, y - 60, x + 102, y - 56); ctx.lineTo(x + 112, y - 48); ctx.lineTo(x + 84, y - 48); ctx.fill();   // front window, a bit lighter
  ctx.fillStyle = '#16181b'; ctx.fillRect(x + 81, y - 61, 3, 14); ctx.fillRect(x + 42, y - 56, 2, 9);
  ctx.fillStyle = '#16181b'; ctx.beginPath(); ctx.moveTo(x + 112, y - 50); ctx.lineTo(x + 121, y - 50); ctx.lineTo(x + 120, y - 44); ctx.lineTo(x + 112, y - 45); ctx.fill();   // mirror
  // door gaps, handles, fuel flap
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(x + 82.5, y - 46); ctx.lineTo(x + 82.5, y - 18); ctx.moveTo(x + 44, y - 46); ctx.quadraticCurveTo(x + 40, y - 30, x + 46, y - 18); ctx.moveTo(x + 118, y - 46); ctx.lineTo(x + 118, y - 26); ctx.stroke();
  ctx.fillStyle = '#c9ccd1'; ctx.fillRect(x + 58, y - 38, 10, 2); ctx.fillRect(x + 96, y - 38, 10, 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.strokeRect(x + 24, y - 39, 8, 6);
  // black cladding along the bottom and round the wheel arches
  ctx.fillStyle = '#202226';
  ctx.fillRect(x + 6, y - 20, 150, 6);
  for (const wx of [x + 36, x + 126]) { ctx.beginPath(); ctx.arc(wx, y - 13, 19, Math.PI, 0); ctx.fill(); }
  ctx.fillRect(x + 140, y - 22, 18, 5);                                                          // front bumper intake
  // lights: slim LED headlight, red tail light
  ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.moveTo(x + 144, y - 42); ctx.lineTo(x + 158, y - 37); ctx.lineTo(x + 157, y - 35); ctx.lineTo(x + 146, y - 39); ctx.fill();
  ctx.fillStyle = '#d23a2c'; ctx.fillRect(x + 3, y - 42, 12, 3);
  // big dark two-tone wheels with twisted spokes
  for (const wx of [x + 36, x + 126]) {
    const cy = y - 13;
    ctx.fillStyle = '#141416'; ctx.beginPath(); ctx.arc(wx, cy, 15, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a4f57'; ctx.beginPath(); ctx.arc(wx, cy, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = '#9aa0a8'; ctx.lineWidth = 1.6;
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(wx + Math.cos(a) * 3, cy + Math.sin(a) * 3); ctx.lineTo(wx + Math.cos(a + 0.6) * 10, cy + Math.sin(a + 0.6) * 10); ctx.stroke(); }
    ctx.fillStyle = '#2a2d33'; ctx.beginPath(); ctx.arc(wx, cy, 3, 0, 7); ctx.fill();
  }
}
// The maternity corridor at Södertälje sjukhus, where level 2 ends
function drawCorridor() {
  const ox = (HOSP_ROOM.col + 2) * T - cam.x, oy = 6 * T - cam.y, W = 22 * T, Hh = 8 * T, fy = oy + Hh;
  if (ox > VW || ox + W < 0) return;
  ctx.fillStyle = '#e3efe9'; ctx.fillRect(ox, oy, W, Hh);                                  // pale mint walls
  ctx.fillStyle = '#c4ddd3'; ctx.fillRect(ox, fy - 78, W, 78);                              // lower panel
  ctx.fillStyle = '#c9a06a'; ctx.fillRect(ox, fy - 84, W, 7); ctx.fillStyle = '#a57c4a'; ctx.fillRect(ox, fy - 78, W, 2);   // handrail
  for (let i = 0; i < 4; i++) {                                                             // ceiling lights
    const lx = ox + 60 + i * 180;
    const g = ctx.createRadialGradient(lx + 40, oy, 4, lx + 40, oy, 120); g.addColorStop(0, 'rgba(255,255,240,0.6)'); g.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = g; ctx.fillRect(lx - 80, oy, 240, 120);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(lx, oy, 80, 8); ctx.fillStyle = '#d8dde0'; ctx.fillRect(lx, oy + 8, 80, 2);
  }
  // a window: spring outside
  const wx = ox + 92, wy = oy + 46, ww = 120, wh = 84;
  ctx.fillStyle = '#f4f6f6'; ctx.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);
  const sg = ctx.createLinearGradient(0, wy, 0, wy + wh); sg.addColorStop(0, '#7fb6e6'); sg.addColorStop(1, '#d7ecfa'); ctx.fillStyle = sg; ctx.fillRect(wx, wy, ww, wh);
  ctx.fillStyle = '#8cc46a'; ctx.beginPath(); ctx.moveTo(wx, wy + wh); for (let i = 0; i <= 6; i++) ctx.lineTo(wx + i * 20, wy + wh - 18 - Math.sin(i * 1.7) * 8); ctx.lineTo(wx + ww, wy + wh); ctx.fill();
  ctx.fillStyle = '#f4f6f6'; ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
  // doors
  const door = (dx, n) => {
    const x = ox + dx;
    ctx.fillStyle = '#b9c6c4'; ctx.fillRect(x - 5, fy - 150, 78, 150);
    ctx.fillStyle = '#e8d3ae'; ctx.fillRect(x, fy - 145, 68, 145);
    ctx.fillStyle = '#a9cbe0'; ctx.fillRect(x + 24, fy - 128, 20, 34);
    ctx.fillStyle = '#7a7f86'; ctx.fillRect(x + 54, fy - 74, 10, 4);
    ctx.fillStyle = '#2c4a6e'; ctx.fillRect(x + 16, fy - 170, 36, 16); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(n, x + 34, fy - 158); ctx.textAlign = 'left';
  };
  door(260, '12'); door(470, '14');
  // double doors to the delivery ward, with a hanging sign
  const dx = ox + W - 112;
  ctx.fillStyle = '#b9c6c4'; ctx.fillRect(dx - 6, fy - 168, 112, 168);
  const od = hospEnd ? clamp(hospEnd.door, 0, 1) : 0, op = od * od * (3 - 2 * od);
  if (op > 0) {                                                                          // the room behind: warm light
    ctx.fillStyle = '#f3e6cf'; ctx.fillRect(dx, fy - 162, 100, 162);
    ctx.fillStyle = 'rgba(255,240,200,0.6)'; ctx.fillRect(dx + 20, fy - 162, 60, 8);
  }
  for (const k of [0, 1]) {
    const lx = dx + k * 51 + (k ? 1 : -1) * op * 40;
    ctx.save(); ctx.beginPath(); ctx.rect(dx - 40, fy - 162, 180, 162); ctx.clip();
    ctx.fillStyle = '#e9eef0'; ctx.fillRect(lx, fy - 162, 49, 162); ctx.fillStyle = '#a9cbe0'; ctx.fillRect(lx + 14, fy - 140, 22, 46);
    ctx.restore();
  }
  ctx.strokeStyle = '#8a8f96'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(dx + 20, oy); ctx.lineTo(dx + 20, oy + 22); ctx.moveTo(dx + 80, oy); ctx.lineTo(dx + 80, oy + 22); ctx.stroke();
  ctx.fillStyle = '#2c4a6e'; ctx.fillRect(dx - 10, oy + 22, 120, 26);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 13px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FÖRLOSSNING  →', dx + 50, oy + 40); ctx.textAlign = 'left';
  // a row of waiting-room chairs, a plant, hand sanitiser
  for (let i = 0; i < 3; i++) { const cx = ox + 40 + i * 34; ctx.fillStyle = '#4f7fb0'; ctx.fillRect(cx, fy - 34, 28, 8); ctx.fillRect(cx + 2, fy - 58, 24, 24); ctx.fillStyle = '#5b6168'; ctx.fillRect(cx + 4, fy - 26, 3, 26); ctx.fillRect(cx + 21, fy - 26, 3, 26); }
  ctx.fillStyle = '#c96f4a'; ctx.fillRect(ox + 220, fy - 30, 22, 30);
  ctx.fillStyle = '#3f8a44'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(ox + 231 + (i - 2) * 7, fy - 44 - (i % 2) * 10, 6, 16, (i - 2) * 0.35, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#f2f2f2'; ctx.fillRect(ox + 370, fy - 140, 16, 26); ctx.fillStyle = '#7fb6d9'; ctx.fillRect(ox + 372, fy - 128, 12, 10);
}
function drawMailbox(x, gy) {
  ctx.save(); ctx.translate(x, gy); ctx.rotate(0.16);
  ctx.fillStyle = '#6b7078'; ctx.fillRect(-2, -38, 4, 38);
  ctx.fillStyle = '#c3c7cc'; ctx.fillRect(-10, -52, 20, 15);
  ctx.fillStyle = '#9aa0a8'; ctx.fillRect(-10, -42, 20, 3);
  snowCap(-11, -52, 22, 5);
  ctx.restore();
}
function drawTree(x, gy) {               // a snowy spruce in the back garden
  ctx.fillStyle = '#5a3e2a'; ctx.fillRect(x - 4, gy - 18, 8, 18);
  for (let k = 0; k < 4; k++) {
    const by = gy - 14 - k * 26, hw = 40 - k * 8;
    ctx.fillStyle = '#24513a'; ctx.beginPath(); ctx.moveTo(x - hw, by); ctx.lineTo(x, by - 40); ctx.lineTo(x + hw, by); ctx.fill();
    if (level2) continue;
    ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.moveTo(x - hw, by); ctx.quadraticCurveTo(x - hw * 0.5, by - 8, x, by - 3); ctx.quadraticCurveTo(x + hw * 0.5, by - 8, x + hw, by); ctx.lineTo(x + hw - 4, by - 4); ctx.lineTo(x - hw + 4, by - 4); ctx.fill();
  }
  if (level2) return;
  ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.moveTo(x - 7, gy - 108); ctx.lineTo(x, gy - 134); ctx.lineTo(x + 7, gy - 108); ctx.fill();
}
// ---- light life milestones: Botond's PhD, Nika's job, concerts, the pub
function drawUniversity(x, gy) {       // red brick, arched entrance, clock tower
  const w = 180, top = gy - 150;
  ctx.fillStyle = '#9c4a36'; ctx.fillRect(x, top, w, gy - top);
  ctx.fillStyle = '#86402f'; for (let y = top + 6; y < gy; y += 8) ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = '#9c4a36'; ctx.fillRect(x + 68, top - 60, 44, 62);                       // tower
  ctx.fillStyle = '#5b2b20'; ctx.beginPath(); ctx.moveTo(x + 62, top - 58); ctx.lineTo(x + 90, top - 92); ctx.lineTo(x + 118, top - 58); ctx.fill();
  ctx.fillStyle = '#f3ead2'; ctx.beginPath(); ctx.arc(x + 90, top - 30, 11, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 90, top - 30); ctx.lineTo(x + 90, top - 38); ctx.moveTo(x + 90, top - 30); ctx.lineTo(x + 96, top - 28); ctx.stroke();
  ctx.fillStyle = '#5b2b20'; ctx.fillRect(x - 4, top - 6, w + 8, 8);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
    if (r === 2 && (i === 2 || i === 3)) continue;
    const wx = x + 12 + i * 28, wy = top + 14 + r * 42;
    ctx.fillStyle = '#e9e1c8'; ctx.fillRect(wx - 2, wy - 2, 18, 30);
    ctx.fillStyle = '#4a6078'; ctx.beginPath(); ctx.moveTo(wx, wy + 28); ctx.lineTo(wx, wy + 7); ctx.arc(wx + 7, wy + 7, 7, Math.PI, 0); ctx.lineTo(wx + 14, wy + 28); ctx.fill();
  }
  ctx.fillStyle = '#e9e1c8'; ctx.beginPath(); ctx.moveTo(x + 66, gy); ctx.lineTo(x + 66, gy - 40); ctx.arc(x + 90, gy - 40, 24, Math.PI, 0); ctx.lineTo(x + 114, gy); ctx.fill();
  ctx.fillStyle = '#3b2a22'; ctx.beginPath(); ctx.moveTo(x + 70, gy); ctx.lineTo(x + 70, gy - 40); ctx.arc(x + 90, gy - 40, 20, Math.PI, 0); ctx.lineTo(x + 110, gy); ctx.fill();
  ctx.fillStyle = '#c8bfa5'; ctx.fillRect(x + 56, gy - 6, 68, 6);
}
function drawOffice(x, gy) {           // glass office building
  const w = 150, top = gy - 200;
  ctx.fillStyle = '#5c7187'; ctx.fillRect(x, top, w, gy - top);
  for (let y = top + 8; y < gy - 34; y += 18) for (let i = 0; i < 7; i++) {
    const lit = hash(i, y) > 0.72;
    ctx.fillStyle = lit ? '#ffe6a8' : '#8fb2cc'; ctx.fillRect(x + 8 + i * 20, y, 16, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x + 8 + i * 20, y, 5, 12);
  }
  ctx.fillStyle = '#3e4a58'; ctx.fillRect(x - 3, top - 5, w + 6, 6); ctx.fillRect(x, gy - 34, w, 4);
  ctx.fillStyle = '#9fc4dd'; ctx.fillRect(x + 50, gy - 30, 50, 30);
  ctx.strokeStyle = '#3e4a58'; ctx.lineWidth = 2; ctx.strokeRect(x + 50, gy - 30, 50, 30); ctx.beginPath(); ctx.moveTo(x + 75, gy - 30); ctx.lineTo(x + 75, gy); ctx.stroke();
}
function drawStage(x, gy) {            // a small open-air concert
  const w = 250, deck = gy - 34, roof = gy - 130;
  for (let i = 0; i < 4; i++) {                                     // light beams
    const a = Math.sin(time * 1.3 + i * 1.7) * 0.5, sx = x + 30 + i * 63;
    ctx.fillStyle = ['rgba(255,80,160,0.16)', 'rgba(90,200,255,0.16)', 'rgba(255,220,90,0.16)', 'rgba(150,110,255,0.16)'][i];
    ctx.beginPath(); ctx.moveTo(sx, roof + 8); ctx.lineTo(sx + Math.sin(a) * 160 - 26, roof - 150); ctx.lineTo(sx + Math.sin(a) * 160 + 26, roof - 150); ctx.fill();
  }
  ctx.fillStyle = '#2b2d36'; ctx.fillRect(x, roof, 8, gy - roof); ctx.fillRect(x + w - 8, roof, 8, gy - roof); ctx.fillRect(x, roof, w, 10);
  ctx.strokeStyle = '#4a4d5a'; ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 10) { ctx.beginPath(); ctx.moveTo(x + i, roof); ctx.lineTo(x + i + 10, roof + 10); ctx.stroke(); }
  ctx.fillStyle = '#1c1d24'; ctx.fillRect(x + 8, roof + 10, w - 16, deck - roof - 10);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = Math.floor(time * 4 + i) % 3 ? '#ffe9a0' : '#ff7ab0'; ctx.fillRect(x + 22 + i * 40, roof + 10, 8, 5); }
  ctx.fillStyle = '#121318';                                       // band
  const b = Math.abs(Math.sin(time * 6)) * 2;
  ctx.fillRect(x + 60, deck - 34 - b, 10, 26); ctx.beginPath(); ctx.arc(x + 65, deck - 40 - b, 6, 0, 7); ctx.fill();
  ctx.fillRect(x + 56, deck - 22, 26, 4);                           // guitar
  ctx.fillRect(x + 120, deck - 36, 10, 28); ctx.beginPath(); ctx.arc(x + 125, deck - 42, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#6a6d7a'; ctx.fillRect(x + 131, deck - 44, 2, 44);  // mic stand
  ctx.fillStyle = '#121318'; ctx.beginPath(); ctx.arc(x + 190, deck - 12, 14, 0, 7); ctx.fill(); ctx.fillRect(x + 186, deck - 44 + b, 10, 20);
  ctx.beginPath(); ctx.arc(x + 191, deck - 49 + b, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a3c48'; ctx.fillRect(x, deck, w, gy - deck);
  ctx.fillStyle = '#20222b';                                        // crowd
  for (let i = 0; i < 12; i++) {
    const cx = x + 10 + i * 21, h = Math.max(0, Math.sin(time * 6 + i * 1.3)) * 4;
    ctx.beginPath(); ctx.arc(cx, gy - 30 - h, 7, 0, 7); ctx.fill(); ctx.fillRect(cx - 8, gy - 24 - h, 16, 24 + h);
    if (i % 3 === 1) ctx.fillRect(cx + 4, gy - 52 - h, 3, 18);
  }
}
function drawPub(x, gy, p) {           // the friends' pub: green front, warm windows, three pints
  const w = 210, top = gy - 120;
  ctx.fillStyle = '#1f4a36'; ctx.fillRect(x, top, w, gy - top);
  ctx.fillStyle = '#163627'; ctx.fillRect(x - 4, top - 4, w + 8, 26);
  ctx.fillStyle = '#e8c25a'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('THE PUB', x + w / 2, top + 13); ctx.textAlign = 'left';
  for (const wx of [x + 14, x + 140]) {
    ctx.fillStyle = '#ffd27a'; ctx.fillRect(wx, top + 34, 56, 50);
    ctx.fillStyle = 'rgba(160,80,20,0.35)'; ctx.fillRect(wx, top + 64, 56, 20);
    ctx.strokeStyle = '#163627'; ctx.lineWidth = 3; ctx.strokeRect(wx, top + 34, 56, 50);
    ctx.beginPath(); ctx.moveTo(wx + 28, top + 34); ctx.lineTo(wx + 28, top + 84); ctx.moveTo(wx, top + 59); ctx.lineTo(wx + 56, top + 59); ctx.stroke();
  }
  ctx.fillStyle = '#5a3a22'; ctx.fillRect(x + 84, top + 36, 42, gy - top - 36);
  ctx.fillStyle = '#e8c25a'; ctx.fillRect(x + 118, gy - 46, 3, 3);
  const tx = x + 3.2 * T;                                         // barrel table with pints
  ctx.fillStyle = '#7a4e2a'; ctx.fillRect(tx - 14, gy - 30, 28, 30); ctx.fillStyle = '#4b2f18'; ctx.fillRect(tx - 14, gy - 22, 28, 3); ctx.fillRect(tx - 14, gy - 10, 28, 3);
  ctx.fillStyle = '#8a5c34'; ctx.fillRect(tx - 18, gy - 33, 36, 4);
  for (let i = 0; i < 3; i++) {
    if (i === 2 && p.drunk) continue;
    const gx = tx - 13 + i * 10;
    ctx.fillStyle = '#d98a1c'; ctx.fillRect(gx, gy - 45, 6, 12); ctx.fillStyle = '#fff6e0'; ctx.fillRect(gx, gy - 47, 6, 3);
  }
}
function drawNursery() {
  const n = nursery; if (!n) return;
  const ox = NUR.x0 - cam.x, oy = NUR.y0 - cam.y, W = NUR.nx * NUR.cw, Hh = NUR.ny * NUR.cw;
  if (ox > VW || ox + W < 0) return;
  ctx.fillStyle = '#e6ddcc'; ctx.fillRect(ox, oy, W, Hh);                         // bare plaster
  for (let k = 0; k < 40; k++) { ctx.fillStyle = 'rgba(150,130,100,0.12)'; ctx.fillRect(ox + hash(k, 3) * W, oy + hash(k, 9) * Hh, 6 + hash(k, 1) * 18, 3 + hash(k, 2) * 8); }
  for (let j = 0; j < NUR.ny; j++) for (let i = 0; i < NUR.nx; i++) {
    const c = n.cells[j * NUR.nx + i], x = ox + i * NUR.cw, y = oy + j * NUR.cw;
    if (c === 0) {                                  // the old 70s wallpaper: orange-brown stripes and flowers
      ctx.fillStyle = (i >> 1) % 2 ? '#c9873a' : '#bf7c30'; ctx.fillRect(x, y, NUR.cw, NUR.cw);
      const fx = (i % 4) * 16, fy = (j % 4) * 16;
      if ((i + j * 3) % 4 === 0) { ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.arc(x + 8, y + 8, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#e8b04a'; ctx.beginPath(); ctx.arc(x + 8, y + 8, 2, 0, 7); ctx.fill(); }
      else if ((i * 7 + j) % 5 === 0) { ctx.fillStyle = '#8c5a2a'; ctx.fillRect(x + 6, y + 3, 3, 10); }
    } else if (c === 2) {
      ctx.fillStyle = SAGE; ctx.fillRect(x, y, NUR.cw, NUR.cw);
      ctx.fillStyle = hash(i, j) > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.04)'; ctx.fillRect(x, y, NUR.cw, NUR.cw);
    }
  }
  // the window with its frame, light coming in
  const wx = NUR_WIN.x0 - cam.x, wy = NUR_WIN.y0 - cam.y, ww = NUR_WIN.x1 - NUR_WIN.x0, wh = NUR_WIN.y1 - NUR_WIN.y0;
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
  const g = ctx.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#9fb3cf'); g.addColorStop(1, '#dde6f0'); ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
  ctx.fillStyle = '#eef3fa'; ctx.fillRect(wx, wy + wh - 14, ww, 14);
  ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();               // snowy spruces, inside the glass
  for (let i = 0; i < 5; i++) {
    const tx = wx + 14 + i * (ww - 28) / 4, base = wy + wh - 10, th = 38 + hash(i, 4) * 20, hw = 10 + hash(i, 6) * 3;
    for (let k = 0; k < 3; k++) {
      const by = base - k * th * 0.28, w = hw * (1 - k * 0.22), h = th * 0.45;
      ctx.fillStyle = '#24513a'; ctx.beginPath(); ctx.moveTo(tx - w, by); ctx.lineTo(tx, by - h); ctx.lineTo(tx + w, by); ctx.fill();
      ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.moveTo(tx - w * 0.45, by - h * 0.55); ctx.lineTo(tx, by - h); ctx.lineTo(tx + w * 0.45, by - h * 0.55); ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffffff'; for (let i = 0; i < 20; i++) ctx.fillRect(wx + (hash(i, 3) * ww + time * 5) % ww, wy + (hash(i, 5) * wh + time * (14 + hash(i, 8) * 12)) % wh, 2, 2);
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh); ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);
  ctx.fillStyle = '#e2ddd2'; ctx.fillRect(wx - 14, wy + wh + 8, ww + 28, 6);                  // sill
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(ox, oy + Hh - 10, W, 10);                           // skirting board
  ctx.fillStyle = '#d8d2c4'; ctx.fillRect(ox, oy + Hh - 10, W, 2);
  ctx.strokeStyle = '#555'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox + W * 0.3, oy); ctx.lineTo(ox + W * 0.3, oy + 26); ctx.stroke();   // ceiling lamp
  ctx.fillStyle = '#f3e3b8'; ctx.beginPath(); ctx.arc(ox + W * 0.3, oy + 34, 10, Math.PI, 0); ctx.fill();
  // paint tin and roller tray (and, when finished, the crib with a little sailboat mobile)
  const fy = oy + Hh;
  ctx.fillStyle = '#9aa1a8'; ctx.fillRect(ox + 20, fy - 22, 18, 22); ctx.fillStyle = SAGE; ctx.fillRect(ox + 20, fy - 22, 18, 5);
  ctx.fillStyle = '#7f868d'; ctx.fillRect(ox + 44, fy - 6, 30, 6);
  if (n.phase === 'done' || n.done) {
    const a = Math.min(1, n.phase === 'done' ? n.t / 0.6 : 1), cx = 256 * T - cam.x;
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 50, fy - 56, 100, 8); ctx.fillRect(cx - 50, fy - 26, 100, 8);
    for (let i = 0; i <= 10; i++) ctx.fillRect(cx - 50 + i * 9.6, fy - 56, 3, 40);
    ctx.fillRect(cx - 54, fy - 64, 6, 64); ctx.fillRect(cx + 48, fy - 64, 6, 64);
    ctx.fillStyle = '#f2ead8'; ctx.fillRect(cx - 46, fy - 30, 92, 6);
    ctx.strokeStyle = '#8a8a8a'; ctx.beginPath(); ctx.moveTo(cx, oy); ctx.lineTo(cx, fy - 120); ctx.stroke();
    ctx.save(); ctx.translate(cx, fy - 120); ctx.rotate(Math.sin(time * 0.8) * 0.15);
    ctx.fillRect(-34, 0, 68, 2);
    for (const [mx, kind] of [[-32, 0], [0, 1], [32, 2]]) {
      ctx.strokeStyle = '#8a8a8a'; ctx.beginPath(); ctx.moveTo(mx, 1); ctx.lineTo(mx, 16); ctx.stroke();
      if (kind === 1) {                              // a little white sailboat with a red bottom
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, 30); ctx.lineTo(10, 30); ctx.fill();
        ctx.fillStyle = '#c0392b'; ctx.fillRect(-8, 31, 18, 4);
      } else if (kind === 0) { ctx.fillStyle = '#f6d77a'; ctx.beginPath(); ctx.arc(mx, 22, 6, 0.6, 5.7); ctx.fill(); }   // moon
      else { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx - 4, 23, 5, 0, 7); ctx.arc(mx + 3, 21, 6, 0, 7); ctx.arc(mx + 8, 24, 4, 0, 7); ctx.fill(); }   // cloud
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
function drawNurseryHud() {
  const n = nursery; if (!n || !n.active || n.phase === 'done') return;
  const tear = n.phase === 'tear', done = 1 - n.left / n.total;
  const w = 220, x = VW / 2 - w / 2, y = VH - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x - 10, y - 20, w + 20, 34);
  smallText(tear ? 'Old wallpaper torn off' : 'Walls painted', VW / 2, y - 6, 12, '#fff', 'center');
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x, y, w, 7);
  ctx.fillStyle = tear ? '#e8b04a' : SAGE; ctx.fillRect(x, y, w * done, 7);
}
function drawRollers() {                 // while painting, each holds a roller up to the wall
  if (!nursery || !nursery.active || nursery.phase !== 'paint') return;
  for (const p of players) {
    const hx = p.x + p.w / 2 + p.face * 9 - cam.x, hy = p.y + 20 - cam.y;
    ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + p.face * 3, hy - 14); ctx.stroke();
    ctx.fillStyle = SAGE; ctx.fillRect(hx + p.face * 3 - 7, hy - 20, 14, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(hx + p.face * 3 - 7, hy - 15, 14, 2);
  }
}
function drawPickup(x, y, item) {
  ctx.fillStyle = 'rgba(255,240,160,0.3)'; ctx.beginPath(); ctx.arc(x, y, 14 + Math.sin(time * 5) * 2, 0, 7); ctx.fill();
  if (item === 'cap') drawCap(x, y + 4, 1.4);
  else drawBadge(x, y, 1.6);
}
function drawCap(x, y, k = 1) {        // graduation cap; y = bottom of the cap
  ctx.fillStyle = '#16171c'; ctx.fillRect(x - 4 * k, y - 3 * k, 8 * k, 3 * k);
  ctx.beginPath(); ctx.moveTo(x - 8 * k, y - 4 * k); ctx.lineTo(x, y - 6.5 * k); ctx.lineTo(x + 8 * k, y - 4 * k); ctx.lineTo(x, y - 1.5 * k); ctx.fill();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(x + 5 * k, y - 4 * k, 1 * k, 5 * k); ctx.fillRect(x + 4.5 * k, y + 1 * k, 2 * k, 1.5 * k);
}
function drawBadge(x, y, k = 1) {      // backstage pass on a lanyard; y = top of the card
  ctx.fillStyle = '#1b1b22'; ctx.fillRect(x - 3 * k, y - 6 * k, 1 * k, 6 * k); ctx.fillRect(x + 2 * k, y - 6 * k, 1 * k, 6 * k);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 2.5 * k, y, 5 * k, 6.5 * k);
  ctx.fillStyle = '#1b1b22'; ctx.fillRect(x - 2.5 * k, y, 5 * k, 1.5 * k); ctx.fillRect(x - 1.5 * k, y + 3 * k, 3 * k, 0.8 * k); ctx.fillRect(x - 1.5 * k, y + 4.6 * k, 2 * k, 0.8 * k);
}
function drawPops() {
  for (const q of pops) {
    const a = clamp(Math.min(q.t / 0.2, (2.2 - q.t) / 0.5), 0, 1);
    ctx.globalAlpha = a; bigText(q.text, q.x - cam.x, q.y - cam.y - q.t * 18, 16, '#fff', P.textShadow); ctx.globalAlpha = 1;
  }
}
function drawNpc(x, gy, p, frame) {
  const im = npcImgs[p.sprite];
  if (im && im.complete && im.naturalWidth) {
    const fw = im.naturalWidth / 6, f = frame !== undefined ? frame : Math.floor(time * 2 + p.x) % 2 ? 5 : 0;
    ctx.save(); ctx.translate(x, gy); ctx.scale(p.face || -1, 1);   // facing the arriving players unless told otherwise
    const k = p.scale || 1;
    ctx.drawImage(im, f * fw, 0, fw, im.naturalHeight, -16 * k, -48 * k, 32 * k, 48 * k);
    ctx.restore();
  }
}
function drawBoatSide(x, wl) {       // "Courage": white hull, red bottom
  const y = wl + Math.sin(time * 1.5) * 1.5;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(x + 4, y - 26); ctx.lineTo(x + 206, y - 32); ctx.lineTo(x + 182, y + 4); ctx.lineTo(x + 22, y + 6); ctx.closePath();
  ctx.fillStyle = '#f7f7f5'; ctx.fill(); ctx.clip();
  ctx.fillStyle = '#c0392b'; ctx.fillRect(x, y - 14, 220, 30);   // red bottom, showing above the waterline
  ctx.restore();
  ctx.fillStyle = '#c0392b'; ctx.font = 'italic 900 11px "Arial Black", sans-serif'; ctx.fillText('COURAGE', x + 28, y - 16);
  ctx.fillStyle = '#f2f2ef'; ctx.fillRect(x + 64, y - 40, 62, 13);                  // cabin
  ctx.fillStyle = '#5d7286'; for (let i = 0; i < 3; i++) ctx.fillRect(x + 72 + i * 18, y - 37, 10, 6);
  ctx.fillStyle = '#cfd4d8'; ctx.fillRect(x + 104, y - 300, 3, 270);                 // mast
  ctx.strokeStyle = 'rgba(80,80,80,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 105, y - 298); ctx.lineTo(x + 204, y - 32); ctx.moveTo(x + 105, y - 298); ctx.lineTo(x + 8, y - 27); ctx.stroke();
  ctx.fillStyle = '#7a7f86'; ctx.fillRect(x + 30, y - 52, 78, 3);                    // boom
  ctx.fillStyle = '#f3ecd8'; ctx.beginPath(); ctx.ellipse(x + 68, y - 55, 38, 5, 0, 0, 7); ctx.fill();   // furled sail
  ctx.fillStyle = '#006aa7'; ctx.fillRect(x + 6, y - 50, 16, 10);                    // Swedish ensign
  ctx.fillStyle = '#fecc00'; ctx.fillRect(x + 11, y - 50, 3, 10); ctx.fillRect(x + 6, y - 46, 16, 3);
  ctx.fillStyle = '#7a7f86'; ctx.fillRect(x + 5, y - 52, 2, 26);
}

// ================================================================ SAILING
// Top-down mini-game with real sailing physics. Player 1 steers, player 2
// trims the sheet. The wind (from the north-west, ~8 knots) shifts slowly
// and gusts sweep across the water as darker "cat's paws".
//  - The sheet only sets how far the boom MAY swing out; the wind pushes the
//    sail out to that limit on the side away from the wind.
//  - What drives the boat is the apparent wind (true wind minus the boat's
//    own motion) meeting the sail at an angle of attack: too small and the
//    sail flaps, about 20 degrees is best, too large and the sail stalls.
//  - Lift and drag on the sail push the boat forward and sideways; the keel
//    resists sideways drift and the boat heels.
const SEA = { w: 4400, h: 1300, windTo: 0.75, tws: 160 };
const ASSIST_AFTER = 150;
const HEEL_K = 0.32;           // heel per unit of sideways sail force   // seconds before the sea starts helping
const ISLES = [
  { parts: [[650, 520, 110], [690, 700, 120], [640, 880, 110], [700, 1060, 120], [650, 1230, 110]] },
  { parts: [[1250, 80, 120], [1220, 260, 120], [1280, 440, 120], [1240, 620, 110], [1270, 780, 100]] },
  { parts: [[1850, 150, 130], [1880, 330, 100]] },
  { parts: [[1880, 860, 90], [1860, 1000, 120], [1830, 1180, 120]] },
  // second half of the archipelago
  { parts: [[2450, 500, 120], [2480, 680, 110], [2430, 860, 120], [2490, 1040, 110], [2450, 1220, 120]] },
  { parts: [[3050, 60, 110], [3080, 240, 120], [3030, 420, 120], [3070, 600, 110], [3040, 780, 100]] },
  { parts: [[3650, 120, 120], [3680, 310, 110]] },
  { parts: [[3670, 880, 100], [3650, 1030, 120], [3690, 1200, 110]] },
  { name: 'Ekholmen', label: [4062, 628], parts: [[4130, 600, 140], [4200, 470, 100], [4190, 770, 110], [4280, 620, 120]] },
  { parts: [[420, 930, 30]] }, { parts: [[960, 420, 36]] }, { parts: [[1000, 1010, 40]] },
  { parts: [[1560, 300, 40]] }, { parts: [[1590, 1010, 32]] }, { parts: [[2160, 300, 42]] }, { parts: [[2160, 1010, 46]] },
  { parts: [[2760, 980, 38]] }, { parts: [[2780, 420, 30]] }, { parts: [[3360, 260, 44]] }, { parts: [[3380, 1120, 34]] },
  { parts: [[3880, 300, 42]] }, { parts: [[3880, 1010, 46]] },
];
const GATES = [[650, 240], [1250, 1070], [1850, 600], [2450, 300], [3050, 1000], [3650, 600]];
const GOAL = { x: 3950, y: 620 };
const SAUNA = { x: 4035, y: 655 };   // on Ekholmen's western shore
const NIGHT_AT = 1, NIGHT_LEN = 2.6, STAR_AT = 4.4, STAR_LEN = 1.7, LEAVE_AT = 7.6;
let sail = null;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
// The wind changes along the way (direction it blows TO, by how far east you are):
// NW reach, then north, a tight NNE leg, a run with the wind from the west, then
// a headwind from the east-north-east (tack!), and a close reach to Ekholmen.
// Each entry: from this x on, the wind blows towards dir (blended over 300 px).
const WIND_COURSE = [[0, 0.75], [1250, 1.45], [1850, 1.95], [2450, 0.15], [3050, 2.75], [3700, 2.2]];
function windCourse(x) {
  let d = WIND_COURSE[0][1];
  for (let i = 1; i < WIND_COURSE.length; i++) {
    const [xi, di] = WIND_COURSE[i], u = clamp((x - xi + 150) / 300, 0, 1);
    if (u <= 0) break;
    d += angDiff(di, d) * u * u * (3 - 2 * u);
  }
  return d;
}
function windAt(x, y, t) {             // true wind: changes along the course, shifts, strength and gusts
  if (sail && sail.family) {            // the family trip: a gentle, steady breeze on the beam
    const dir = 1.45 + 0.1 * Math.sin(t * 0.07);
    return { dir, speed: SEA.tws * (0.72 + 0.06 * Math.sin(t * 0.11)), gust: 0 };
  }
  const dir = windCourse(x) + 0.22 * Math.sin(t * 0.09) + 0.1 * Math.sin(t * 0.31 + 1.3);
  const strength = 0.95 + 0.3 * Math.sin(t * 0.06 + 0.7) + 0.12 * Math.sin(t * 0.17 + x / 700);   // ~5.5 to 11 kn, gusts on top
  const c = Math.cos(dir), sn = Math.sin(dir);
  const along = x * c + y * sn, across = -x * sn + y * c;
  const gust = clamp((Math.sin(along / 210 - t * 0.9) * Math.sin(across / 300 + t * 0.21) - 0.25) / 0.75, 0, 1);
  return { dir, speed: SEA.tws * strength * (1 + 0.45 * gust), gust };
}
function sailCoef(a) {                 // angle of attack -> [lift, drag] coefficients
  a = Math.min(a, Math.PI / 2);
  const cl = a < 0.06 ? a / 0.06 * 0.1 : a < 0.35 ? 0.1 + (a - 0.06) / 0.29 * 1.2 : 1.3 - (a - 0.35) / (Math.PI / 2 - 0.35) * 0.8;
  return [cl, 0.06 + 1.15 * Math.sin(a) ** 2];
}
function nextMark(s) { return s.gate < GATES.length ? { x: GATES[s.gate][0], y: GATES[s.gate][1] } : GOAL; }
function startSail() {
  state = 'sail';
  sail = { x: 210, y: 650, h: -0.75, v: 30, drift: 0, heel: 0, sheet: 0.6, boom: -0.6, ideal: 0.6, awa: 2, aws: 160, aoa: 0.3,
    luff: false, stall: false, irons: false, t: 0, gate: 0, phase: 'sail', at: 0, flapT: 0,
    cam: { x: 0, y: 0 }, bumpT: 0, wakeT: 0, wake: [], fx: [], streaks: [], starP: null, lower: 0, wind: windAt(210, 650, 0) };
  sailCamera(true);
  if (C.sailMusic) playMusic(C.sailMusic, 0.45);
  for (let i = 0; i < 70; i++) sail.streaks.push({ x: sail.cam.x + rnd(0, VW), y: sail.cam.y + rnd(0, VH), life: rnd(0, 2) });
  showCard('Set sail!', `${NAMES[0]} steers  ·  ${NAMES[1]} trims the sail`);
}
function sailCamera(snap) {
  const s = sail;
  const tx = clamp(s.x - VW / 2 + Math.cos(s.h) * 60, 0, SEA.w - VW), ty = clamp(s.y - VH / 2 + Math.sin(s.h) * 40, 0, SEA.h - VH);
  const k = snap ? 1 : 0.06;
  s.cam.x = lerp(s.cam.x, tx, k); s.cam.y = lerp(s.cam.y, ty, k);
}
function updateSail(dt) {
  const s = sail;
  if (fade && s.phase === 'sail') return;   // nothing moves until the screen has faded in
  s.t += dt; s.bumpT -= dt;
  tickCaption(dt);
  const w = windAt(s.x, s.y, s.t); s.wind = w;
  const ch = Math.cos(s.h), sh = Math.sin(s.h);
  // apparent wind = true wind - boat velocity
  const twx = Math.cos(w.dir) * w.speed, twy = Math.sin(w.dir) * w.speed;
  const awx = twx - (ch * s.v - sh * s.drift), awy = twy - (sh * s.v + ch * s.drift);
  const aws = Math.hypot(awx, awy) || 1;
  const awa = angDiff(Math.atan2(-awy, -awx), s.h);      // where it comes from, relative to the bow (+ = starboard)
  const lee = awa >= 0 ? -1 : 1;                          // the sail goes to the other side
  s.awa = awa; s.aws = aws;
  s.ideal = clamp(Math.abs(awa) - 0.35, 0, 1.45);         // sheet setting for ~20 degrees angle of attack
  const assist = s.t > ASSIST_AFTER;                                // after a while the sea gently helps
  if (s.phase === 'sail') {
    const steer = (inp[0].right ? 1 : 0) - (inp[0].left ? 1 : 0);
    const trim = (inp[1].right ? 1 : 0) - (inp[1].left ? 1 : 0);
    let turn = steer * 1.5 * (0.3 + 0.7 * Math.min(1, Math.abs(s.v) / 90));
    if (assist) { const m = nextMark(s); turn += clamp(angDiff(Math.atan2(m.y - s.y, m.x - s.x), s.h), -1, 1) * 0.9; }
    s.h += turn * dt;
    s.sheet = clamp(s.sheet + trim * 0.9 * dt, 0, 1.45);
    if (assist && !trim) s.sheet += (s.ideal - s.sheet) * Math.min(1, dt * 1.5);
  } else {
    // anchored at Ekholmen: head to wind, let the sail go, dusk falls
    s.at += dt;
    s.h += clamp(angDiff(w.dir + Math.PI, s.h), -1, 1) * 0.35 * dt;
    s.lower = Math.min(1, s.at / 2.5);
    s.sheet = 1.45;
  }
  // the wind pushes the boom out to the sheet's limit; it swings across when the wind changes side
  const target = lee * Math.min(s.sheet, Math.abs(awa));
  const crossing = Math.sign(s.boom) !== Math.sign(target) && Math.abs(target) > 0.05;
  const before = s.boom;
  s.boom += clamp(target - s.boom, -(crossing ? 5 : 2.5) * dt, (crossing ? 5 : 2.5) * dt);
  if (Math.sign(before) !== Math.sign(s.boom) && Math.abs(awa) > 2.2 && s.phase === 'sail') { tone(85, 0.18, 'square', 0.12, 60); s.heel *= -0.5; }   // gybe!
  const onLee = Math.sign(s.boom) === lee;
  s.aoa = onLee ? Math.max(0, Math.abs(awa) - Math.abs(s.boom)) : 0;
  const [cl, cd] = sailCoef(s.aoa);
  const q = (aws / SEA.tws) ** 2 * (1 - s.lower);
  // forces: drag along the apparent wind; lift across it, on the sail's downwind face
  const ax = awx / aws, ay = awy / aws;
  const ba = s.h + Math.PI - s.boom, bxw = Math.cos(ba), byw = Math.sin(ba);   // boom direction in the world
  let nxw = -byw, nyw = bxw;
  if (nxw * ax + nyw * ay < 0) { nxw = -nxw; nyw = -nyw; }                    // sail normal facing downwind
  let px = -ay, py = ax;
  if (px * nxw + py * nyw < 0) { px = -px; py = -py; }
  const fx = q * (cl * px + cd * ax), fy = q * (cl * py + cd * ay);
  const fwd = fx * ch + fy * sh, side = -fx * sh + fy * ch;
  s.over = Math.max(0, Math.abs(s.heel) - 0.75) / 0.25;    // heeling too far: the rudder bites less, the boat slows
  s.v += (125 * fwd * (1 - 0.45 * s.over) - 0.25 * s.v - 0.0095 * s.v * Math.abs(s.v)) * dt;
  if (assist && s.phase === 'sail') s.v = Math.max(s.v, 70);
  if (s.phase !== 'sail') s.v *= Math.pow(0.3, dt);
  s.v = Math.max(s.v, -12);
  s.drift += (30 * side - 5 * s.drift) * dt;               // the keel resists sideways drift
  s.heel = lerp(s.heel, clamp(side * HEEL_K, -1, 1), Math.min(1, dt * 2.2));
  if (Math.abs(s.heel) > 0.6 && s.v > 60 && Math.random() < dt * 14 * Math.abs(s.heel)) {   // spray off the windward bow
    const wwd = -Math.sign(s.heel), a = s.h + wwd * 0.5;
    s.fx.push({ x: s.x + Math.cos(s.h) * 36 + Math.cos(a + wwd * 1.2) * 8, y: s.y + Math.sin(s.h) * 36 + Math.sin(a + wwd * 1.2) * 8, vx: Math.cos(a + wwd) * 50 + Math.cos(s.h) * s.v * 0.4, vy: Math.sin(a + wwd) * 50 + Math.sin(s.h) * s.v * 0.4, life: 0.35, col: 'rgba(255,255,255,0.85)' });
  }
  s.luff = s.aoa < 0.1 && s.phase === 'sail';
  s.stall = s.aoa > 0.65 && Math.abs(awa) < 2.3;
  s.irons = Math.abs(awa) < 0.6 && s.phase === 'sail';
  s.flapT -= dt;
  if (s.luff && s.flapT <= 0 && q > 0.3) { noise(0.07, 0.025 * q, 0, false, 2200); s.flapT = 0.11; }
  // move + collide with islands (centre and bow) and the edge of the map
  s.x += (ch * s.v - sh * s.drift) * dt; s.y += (sh * s.v + ch * s.drift) * dt;
  for (const isl of ISLES) for (const [cx, cy, r] of isl.parts) {
    for (const [ox, m] of [[0, r + 22], [26, r + 6]]) {
      const qx = s.x + Math.cos(s.h) * ox, qy = s.y + Math.sin(s.h) * ox;
      const dx = qx - cx, dy = qy - cy, d = Math.hypot(dx, dy);
      if (d < m && d > 0) {
        s.x += dx / d * (m - d); s.y += dy / d * (m - d); s.v *= 0.35; s.drift *= 0.3;
        if (s.bumpT <= 0) { SFX.bump(); s.bumpT = 0.6; }
      }
    }
  }
  s.x = clamp(s.x, 30, SEA.w - 30); s.y = clamp(s.y, 30, SEA.h - 30);
  // marks
  if (s.phase === 'sail') {
    if (s.gate < GATES.length) {
      const [gx, gy] = GATES[s.gate];
      if (s.x > gx && Math.abs(s.y - gy) < 220) {
        s.gate++; score += 3; SFX.coin();
        for (let i = 0; i < 16; i++) s.fx.push({ x: gx, y: gy + rnd(-60, 60), vx: rnd(-80, 80), vy: rnd(-80, 80), life: 0.7, col: '#ffe14a' });
      }
    }
    if (Math.hypot(s.x - GOAL.x, s.y - GOAL.y) < 85) { s.phase = 'anchor'; s.at = 0; SFX.lamp(); }
  } else {
    // day turns to night, the stars come out, and one falls (the sailing music fades away)
    if (musicEl && C.sailMusic && musicSrc === C.sailMusic) {
      musicEl.volume = Math.max(0, musicEl.volume - dt * 0.25);
      if (musicEl.volume <= 0.01) { musicEl.pause(); musicEl = null; musicSrc = ''; }
    }
    s.night = clamp((s.at - NIGHT_AT) / NIGHT_LEN, 0, 1);
    if (s.at > STAR_AT && !s.starP) { s.starP = { x0: VW * 0.86, y0: 50, t: 0 }; tone(2093, 1.2, 'triangle', 0.025, 1568); }
    if (s.starP) s.starP.t += dt;
    if (s.family) { if (s.at > LEAVE_AT && !s.final) { s.final = true; SFX.lullaby(); } }
    else if (s.at > LEAVE_AT && !fade) startFade(arriveRonninge, 'You got your own home.', null, 2.4);
  }
  // wake, wind streaks, effects
  s.wakeT -= dt;
  if (s.wakeT <= 0 && s.v > 20) { s.wakeT = 0.06; s.wake.push({ x: s.x - Math.cos(s.h) * 30, y: s.y - Math.sin(s.h) * 30, h: s.h, life: 1.4 }); }
  for (const wk of s.wake) wk.life -= dt;
  s.wake = s.wake.filter(wk => wk.life > 0);
  for (const st of s.streaks) {
    st.life -= dt; st.x += twx * dt * 0.9; st.y += twy * dt * 0.9;
    if (st.life <= 0 || st.x < s.cam.x - 40 || st.x > s.cam.x + VW + 40 || st.y < s.cam.y - 40 || st.y > s.cam.y + VH + 40) {
      st.x = s.cam.x + rnd(-20, VW + 20); st.y = s.cam.y + rnd(-20, VH + 20); st.life = rnd(1, 2.5);
    }
  }
  for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
  s.fx = s.fx.filter(f => f.life > 0);
  sailCamera(false);
}

function drawSail() {
  const s = sail, cx = s.cam.x, cy = s.cam.y;
  const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#3a86c8'); g.addColorStop(1, '#2d70ae');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  // gusts: darker ruffled patches on the water
  for (let gx = Math.floor(cx / 36) * 36; gx < cx + VW + 36; gx += 36)
    for (let gy = Math.floor(cy / 36) * 36; gy < cy + VH + 36; gy += 36) {
      const gu = windAt(gx, gy, s.t).gust; if (gu < 0.05) continue;
      ctx.fillStyle = `rgba(16,48,110,${0.11 * gu})`; ctx.beginPath(); ctx.arc(gx - cx, gy - cy, 32, 0, 7); ctx.fill();
    }
  ctx.fillStyle = 'rgba(255,255,255,0.14)';                        // glints
  for (let gx = Math.floor(cx / 64) - 1; gx <= Math.floor((cx + VW) / 64) + 1; gx++)
    for (let gy = Math.floor(cy / 64) - 1; gy <= Math.floor((cy + VH) / 64) + 1; gy++) {
      const h = hash(gx, gy); if (h < 0.45) continue;
      ctx.fillRect(gx * 64 + h * 40 - cx + Math.sin(time * 1.3 + h * 6) * 5, gy * 64 + hash(gy, gx) * 40 - cy, 8 + h * 10, 2);
    }
  // wind streaks, moving with the wind
  const wd = s.wind.dir, wcx = Math.cos(wd), wcy = Math.sin(wd);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const st of s.streaks) { const x = st.x - cx, y = st.y - cy, L = 10 + 8 * s.wind.gust; ctx.moveTo(x, y); ctx.lineTo(x - wcx * L, y - wcy * L); }
  ctx.stroke();
  for (const wk of s.wake) {           // the V-shaped wake spreads out behind the stern
    const spread = 4 + (1.4 - wk.life) * 16, nx = -Math.sin(wk.h), ny = Math.cos(wk.h), tx = Math.cos(wk.h) * 3, ty = Math.sin(wk.h) * 3;
    ctx.strokeStyle = `rgba(255,255,255,${wk.life * 0.35})`; ctx.lineWidth = 2;
    ctx.beginPath();
    for (const sg of [-1, 1]) { const px = wk.x - cx + nx * spread * sg, py = wk.y - cy + ny * spread * sg; ctx.moveTo(px - tx, py - ty); ctx.lineTo(px + tx, py + ty); }
    ctx.stroke();
  }
  // islands, in layers so overlapping circles merge into one shape
  const vis = (x, y, r) => x + r > cx - 40 && x - r < cx + VW + 40 && y + r > cy - 40 && y - r < cy + VH + 40;
  for (const [col, d] of [['#62a9da', 24], ['#c8b6a2', 0], ['#a8987f', -6], ['#6ea24f', -14]]) {
    ctx.fillStyle = col;
    for (const isl of ISLES) for (const [x, y, r] of isl.parts) if (vis(x, y, r + d) && r + d > 4) { ctx.beginPath(); ctx.arc(x - cx, y - cy, r + d, 0, 7); ctx.fill(); }
  }
  for (const isl of ISLES) for (const [x, y, r] of isl.parts) {     // pines
    if (!vis(x, y, r) || r < 50) continue;
    const n = Math.floor(r / 9);
    for (let k = 0; k < n; k++) {
      const a = hash(x + k, y) * 6.28, rr = Math.sqrt(hash(y, x + k)) * (r - 26);
      const tx = x + Math.cos(a) * rr - cx, ty = y + Math.sin(a) * rr - cy;
      ctx.fillStyle = '#2f6b35'; ctx.beginPath(); ctx.arc(tx, ty, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f8a44'; ctx.beginPath(); ctx.arc(tx - 2, ty - 2, 4, 0, 7); ctx.fill();
    }
  }
  drawSauna(SAUNA.x - cx, SAUNA.y - cy);
  for (const isl of ISLES) if (isl.name) {
    const [x, y] = isl.label || [isl.parts[0][0], isl.parts[0][1] - 150];   // Ekholmen: just above the sauna
    if (vis(x, y, 200)) { ctx.font = 'italic bold 18px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(isl.name, x - cx + 1, y - cy + 2); ctx.fillStyle = '#fff'; ctx.fillText(isl.name, x - cx, y - cy); ctx.textAlign = 'left'; }
  }
  // channel marks: red and green buoys; the red mooring buoy at Ekholmen
  const buoy = (x, y, col) => { const b = Math.sin(time * 2 + x) * 1.5; ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(x - cx + 2, y - cy + 3 + b, 7, 0, 7); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x - cx, y - cy + b, 7, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x - cx - 2, y - cy - 2 + b, 2.5, 0, 7); ctx.fill(); };
  GATES.forEach(([x, y], i) => { ctx.globalAlpha = i < s.gate ? 0.45 : 1; buoy(x, y - 85, '#d6342c'); buoy(x, y + 85, '#2e9e4f'); ctx.globalAlpha = 1; });
  buoy(GOAL.x, GOAL.y, '#d6342c');
  drawBoatTop(s.x - cx, s.y - cy, s);
  for (const f of s.fx) { ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.col; ctx.fillRect(f.x - cx - 2, f.y - cy - 2, 4, 4); ctx.globalAlpha = 1; }
  if (s.night > 0) drawNight(s, cx, cy);
  else drawSailHUD();
}
function drawSauna(x, y) {           // top-down: wooden hut, gable roof, chimney, little jetty
  if (x < -80 || x > VW + 80 || y < -80 || y > VH + 80) return;
  ctx.fillStyle = '#9a7048'; ctx.fillRect(x - 58, y - 4, 40, 9);                          // jetty
  ctx.fillStyle = '#7a5434'; for (let i = 0; i < 40; i += 5) ctx.fillRect(x - 58 + i, y - 4, 1, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - 15, y - 9, 34, 26);
  ctx.fillStyle = '#6e4428'; ctx.fillRect(x - 18, y - 12, 34, 13);                         // roof, two slopes
  ctx.fillStyle = '#5a3620'; ctx.fillRect(x - 18, y + 1, 34, 13);
  ctx.fillStyle = '#3d2414'; ctx.fillRect(x - 18, y, 34, 2);
  ctx.fillStyle = '#4a4a4a'; ctx.fillRect(x + 6, y - 9, 6, 6);                             // chimney
  for (let i = 0; i < 4; i++) {                                                             // smoke drifting downwind
    const u = (time * 0.35 + i / 4) % 1, d = u * 40;
    ctx.fillStyle = `rgba(230,230,230,${0.45 * (1 - u)})`;
    ctx.beginPath(); ctx.arc(x + 9 + Math.cos(SEA.windTo) * d, y - 6 + Math.sin(SEA.windTo) * d, 3 + u * 6, 0, 7); ctx.fill();
  }
}
// Night at Ekholmen: dark blue, stars, warm windows, and a falling star
const shash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // well-spread
function drawNight(s, cx, cy) {
  const n = s.night, hash = shash;
  ctx.fillStyle = `rgba(5,12,40,${0.74 * n})`; ctx.fillRect(0, 0, VW, VH);
  for (let i = 0; i < 140; i++) {
    const x = hash(i, 91) * VW, y = hash(i, 37) * VH, tw = 0.65 + 0.35 * Math.sin(time * (1.5 + hash(i, 5) * 2) + i);
    ctx.globalAlpha = n * tw * (0.6 + hash(i, 13) * 0.4); ctx.fillStyle = '#fffbe8';
    const r = hash(i, 71) > 0.75 ? 2 : 1; ctx.fillRect(x, y, r, r);
    if (hash(i, 71) > 0.95) { ctx.fillRect(x - 2, y + 0.5, 6, 1); ctx.fillRect(x + 0.5, y - 2, 1, 6); }   // a few bright ones
  }
  ctx.globalAlpha = n;
  const glow = (x, y, r) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,190,100,0.55)'); g.addColorStop(1, 'rgba(255,190,100,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  glow(SAUNA.x - cx - 18, SAUNA.y - cy, 26); ctx.fillStyle = '#ffd38a'; ctx.fillRect(SAUNA.x - cx - 19, SAUNA.y - cy - 3, 2, 6);
  glow(s.x - cx, s.y - cy, 22);
  ctx.globalAlpha = 1;
  if (s.starP && s.starP.t < STAR_LEN) {     // the falling star
    const p = s.starP, u = p.t / STAR_LEN, e = u * (2 - u);
    const x = p.x0 - e * 380, y = p.y0 + e * 150, a = Math.sin(Math.min(1, u * 1.15) * Math.PI);
    const len = 150 * (0.4 + 0.6 * Math.min(1, u * 3));
    ctx.globalAlpha = a;
    const tr = ctx.createLinearGradient(x, y, x + len, y - len * 0.39);
    tr.addColorStop(0, 'rgba(255,250,225,1)'); tr.addColorStop(1, 'rgba(255,250,225,0)');
    ctx.strokeStyle = tr; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - len * 0.39); ctx.stroke(); ctx.lineCap = 'butt';
    const g = ctx.createRadialGradient(x, y, 0, x, y, 14); g.addColorStop(0, 'rgba(255,250,225,0.9)'); g.addColorStop(1, 'rgba(255,250,225,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
}
function drawBoatTop(x, y, s) {
  const hull = k => { ctx.beginPath(); ctx.moveTo(26 * k, 0); ctx.quadraticCurveTo(10 * k, -12 * k, -18 * k, -9 * k); ctx.lineTo(-20 * k, 0); ctx.lineTo(-18 * k, 9 * k); ctx.quadraticCurveTo(10 * k, 12 * k, 26 * k, 0); ctx.closePath(); };
  ctx.save(); ctx.translate(x, y); ctx.rotate(s.h); ctx.scale(1.5, 1.5);
  if (s.v > 30) { ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.7, s.v / 200)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(14, 0, 16, -0.9, 0.9); ctx.stroke(); }
  // heeling: the hull leans to leeward, so its shadow and the red bottom show on the windward side
  // the deck tilts towards leeward, so the red bottom shows on the windward side
  const hl = s.heel, ah = Math.abs(hl), lee = Math.sign(hl) || 1;
  ctx.save(); ctx.translate(0, hl * 7); hull(1.05); ctx.fillStyle = 'rgba(0,20,50,0.25)'; ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(0, -hl * 1.5); ctx.scale(1, 1 + ah * 0.12); hull(1.08); ctx.fillStyle = '#c0392b'; ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(0, hl * 3); ctx.scale(1, 1 - ah * 0.22); hull(1); ctx.fillStyle = '#fbfbf8'; ctx.fill(); ctx.restore();
  const dy = hl * 3;
  ctx.fillStyle = '#c9a57c'; ctx.fillRect(-17, -5 * (1 - ah * 0.22) + dy, 12, 10 * (1 - ah * 0.22));   // cockpit
  ctx.fillStyle = '#e6e6e2'; ctx.fillRect(-4, -6 * (1 - ah * 0.22) + dy, 14, 12 * (1 - ah * 0.22));    // cabin roof
  // crew on the windward side, leaning out further the more she heels
  const ww = s.boom > 0 ? -1 : 1, hike = ah * 3;
  ctx.fillStyle = '#2a1d15'; ctx.beginPath(); ctx.arc(-14, ww * (3 + hike) + dy, 3.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#e3a25c'; ctx.beginPath(); ctx.arc(-8, ww * (4.5 + hike) + dy, 3.6, 0, 7); ctx.fill();
  if (s.family) {                        // minivän in a tiny orange life jacket, between you
    ctx.fillStyle = '#f39c32'; ctx.beginPath(); ctx.arc(-11, ww * (0.5 + hike * 0.5) + dy, 2.8, 0, 7); ctx.fill();
    ctx.fillStyle = '#f7d9c4'; ctx.beginPath(); ctx.arc(-11, ww * (0.5 + hike * 0.5) + dy, 1.5, 0, 7); ctx.fill();
  }
  // heeled mast: seen from above, the masthead leans out to leeward
  const mtx = 6, mty = lee * ah * 20 + dy;
  if (ah > 0.05) { ctx.strokeStyle = 'rgba(200,205,210,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(6, dy); ctx.lineTo(mtx, mty); ctx.stroke(); }
  // boom and sail: drawn where the physics put them
  const ang = Math.PI - s.boom, len = 27;
  const bx = 6 + Math.cos(ang) * len, by = Math.sin(ang) * len + dy + lee * ah * 6;
  const mx = (6 + bx) / 2, my = (dy + by) / 2;
  let nx = -Math.sin(ang), ny = Math.cos(ang);
  if (ny * Math.sign(s.boom || 1) < 0) { nx = -nx; ny = -ny; }          // belly bulges to leeward
  const [cl] = sailCoef(s.aoa), q = (s.aws / SEA.tws) ** 2;
  let belly = Math.min(1, cl * q / 1.6) * 9;
  const flutter = s.luff || s.lower > 0;
  if (flutter) belly = Math.sin(time * 31) * 3.5 + Math.sin(time * 17) * 1.5;
  ctx.fillStyle = flutter ? 'rgba(238,240,244,0.95)' : 'rgba(255,255,255,0.97)';
  ctx.strokeStyle = '#8f99a6'; ctx.lineWidth = 1;
  // the sail spans from the boom up to the (leaning) masthead
  ctx.beginPath(); ctx.moveTo(6, dy);
  if (flutter) {   // a flapping sail ripples along its length
    const n = 5;
    for (let i = 1; i <= n; i++) { const u = i / n, wv = Math.sin(time * 30 + u * 9) * 3 * Math.sin(u * Math.PI); ctx.lineTo(6 + (bx - 6) * u + nx * (belly * Math.sin(u * Math.PI) + wv), dy + (by - dy) * u + ny * (belly * Math.sin(u * Math.PI) + wv)); }
  } else ctx.quadraticCurveTo(mx + nx * belly * 2, my + ny * belly * 2, bx, by);
  ctx.lineTo(mtx, mty); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(6, dy); ctx.lineTo(bx, by); ctx.stroke();
  ctx.fillStyle = '#444'; ctx.beginPath(); ctx.arc(mtx, mty, 2.5, 0, 7); ctx.fill();
  // masthead wind vane: points where the apparent wind blows
  const va = Math.atan2(-Math.sin(s.awa), -Math.cos(s.awa));
  ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mtx, mty); ctx.lineTo(mtx + Math.cos(va) * 11, mty + Math.sin(va) * 11); ctx.stroke();
  ctx.restore();
}
function drawSailHUD() {
  const s = sail, w = s.wind;
  // true wind: direction and strength
  const wx = VW - 50, wy = 50;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(wx, wy, 28, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(w.dir);
  ctx.fillStyle = w.gust > 0.3 ? '#bfe3ff' : '#fff'; ctx.fillRect(-16, -2, 22, 4); ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(4, -8); ctx.lineTo(4, 8); ctx.fill();
  ctx.restore();
  smallText(`WIND ${(w.speed / SEA.tws * 8).toFixed(0)} kn${w.gust > 0.3 ? ' · gust' : ''}`, wx, wy + 44, 11, '#fff', 'center');
  smallText('boat ' + Math.max(0, s.v / 150 * 7).toFixed(1) + ' kn', wx, wy + 60, 11, '#fff', 'center');
  if (s.phase !== 'sail') return;
  // arrow to the next mark when it is off screen
  const m = nextMark(s), dx = m.x - s.cam.x - VW / 2, dy = m.y - s.cam.y - VH / 2;
  if (Math.abs(dx) > VW / 2 - 30 || Math.abs(dy) > VH / 2 - 30) {
    const k = Math.min((VW / 2 - 44) / Math.abs(dx || 1), (VH / 2 - 44) / Math.abs(dy || 1));
    ctx.save(); ctx.translate(VW / 2 + dx * k, VH / 2 + dy * k); ctx.rotate(Math.atan2(dy, dx));
    const pl = 1 + Math.sin(time * 6) * 0.12; ctx.scale(pl, pl);
    ctx.fillStyle = '#ffe14a'; ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // player 1: rudder
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(8, VH - 62, 240, 52);
  smallText(`${NAMES[0]}:  A / D  steer`, 18, VH - 40, 15);
  if (s.irons) smallText('Nose in the wind! Steer away from it', 18, VH - 20, 12, '#ffb3a8');
  // player 2: sheet. Green = the sail meets the wind at a good angle
  const mw = 220, mx = VW - mw - 24, my = VH - 38;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(mx - 12, VH - 82, mw + 24, 72);
  smallText(`${NAMES[1]}:  ← / →  trim the sail`, mx, VH - 62, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(mx, my, mw, 10);
  const zx = mx + (s.ideal - 0.15) / 1.45 * mw, zw = 0.3 / 1.45 * mw;
  ctx.fillStyle = '#5fd35a'; ctx.fillRect(clamp(zx, mx, mx + mw), my, clamp(zx + zw, mx, mx + mw) - clamp(zx, mx, mx + mw), 10);
  const kx = mx + s.sheet / 1.45 * mw, good = !s.luff && !s.stall && Math.abs(s.sheet - s.ideal) < 0.15;
  ctx.fillStyle = good ? '#ffffff' : '#ffb3a8';
  ctx.beginPath(); ctx.moveTo(kx, my - 1); ctx.lineTo(kx - 7, my - 11); ctx.lineTo(kx + 7, my - 11); ctx.fill();
  ctx.fillRect(kx - 1.5, my, 3, 10);
  smallText('IN', mx - 2, my + 21, 9, 'rgba(255,255,255,0.7)');
  smallText('OUT', mx + mw - 18, my + 21, 9, 'rgba(255,255,255,0.7)');
  const msg = s.irons ? '' : s.over > 0.3 ? 'Heeling hard! Let out →' : s.luff ? 'Flapping! Pull in ←' : s.stall ? 'Too tight! Let out →' : good ? 'Perfect trim' : '';
  if (msg) smallText(msg, mx + mw / 2, my + 21, 11, good ? '#9dff9a' : '#ffd27a', 'center');
}

// =================================================================== DRIVE
// "It's time!" Botond drives Nika to Södertälje hospital along the real route
// (OpenStreetMap), top-down like a taxi game, the GPS showing the way.
//   Botond  R2 gas, L2 brake / reverse, left stick (or d-pad) steers
//           keyboard: W gas, S brake / reverse, A / D steer
//   Nika    cramps (5-6 s each) come more and more often and close in on the
//           view; hammer the button that pops up (✕ ○ □ △) to fight the darkness
//           back - fast enough and only the edges stay dark
//           keyboard: ↓ = ✕  → = ○  ← = □  ↑ = △ (the same places as on the pad)
// Coins on the road +1, driving through a red light −2. Timer 1:30.
// At the hospital, park in one of the free spots near the main entrance.
//
// The route, in metres east (x) and south (y) of Barrstigen 5. Each leg goes on
// from where the previous one ended; k = game pixels per metre (the motorway is
// squeezed the most, so the whole drive takes about a minute).
const DRIVE_LEGS = [
  { name: 'Sannadalsvägen', kind: 'town', k: 1.7, pts: [[0, 0], [207, 55], [235, -45]] },
  { name: 'Sandbäcksvägen', kind: 'town', k: 1.7, pts: [[522, -61], [621, -178], [355, -727], [279, -704], [264, -738]] },
  { name: 'Dånviksvägen', kind: 'town', k: 1.7, pts: [[606, -901]] },
  { name: 'Stationsvägen', kind: 'town', k: 1.7, pts: [[529, -937]] },
  { name: 'Salemsvägen', kind: 'town', k: 1.7, pts: [[558, -1079], [394, -1431], [398, -1819], [530, -2166], [571, -2414], [802, -2749], [931, -3017]] },
  { name: 'E4/E20', kind: 'ramp', arc: 236, r: 170, m: 244, to: [848, -2902] },     // the cloverleaf on-ramp
  { name: 'E4/E20', kind: 'motorway', k: 1.05, pts: [[-203, -2756], [-1044, -2733], [-2287, -2260], [-3055, -2238], [-4250, -1630]] },
  { name: 'Exit Södertälje', kind: 'ramp', k: 1.5, pts: [[-4457, -1523], [-4624, -1554]] },
  { name: 'Södertälje C', kind: 'city', k: 2.3, pts: [[-5038, -1881], [-5215, -1943], [-5331, -1917], [-5574, -1770], [-6116, -1651]] },
  { name: 'Erik Dahlbergs väg', kind: 'city', k: 2.3, pts: [[-6064, -1556]] },
  { name: 'Rosenborgsgatan', kind: 'city', k: 2.3, pts: [[-6083, -1504]] },
];
const DRIVE_HW = { town: 62, ramp: 54, motorway: 100, city: 66 };      // half width of the asphalt
const DRIVE_VMAX = { town: 430, ramp: 420, motorway: 800, city: 420, lot: 230 };
const DRIVE_LIMIT = { town: 50, ramp: 70, motorway: 110, city: 40, lot: 10 };
// traffic lights: [leg, how far along it, turns red as you come]
const DRIVE_LIGHTS = [['Sandbäcksvägen', 0.3, true], ['Salemsvägen', 0.24, true], ['Salemsvägen', 0.55, false], ['Salemsvägen', 0.8, true], ['Södertälje C', 0.33, true], ['Södertälje C', 0.72, false]];
const DRIVE_TIME = 90, KMH = 0.135, SIDEWALK = 64, CAR_L = 66, CAR_W = 34;
const RED_LIGHT_COST = 2;
const DCFG = Object.assign({ crampText: 'Cramp!', carColor: '#f4f4f1' }, C.drive || {});
// cramps: how long, how fast the darkness grows (per second, start..end of the drive),
// how much one press pushes it back, and how dark the edges stay even when she keeps up
const CRAMP = { min: 5, max: 6, grow: [0.4, 0.62], push: 0.14, floor: 0.25, wrong: 0.12, gap: [7, 3] };
// the four buttons, standard gamepad order: 0 cross, 1 circle, 2 square, 3 triangle
const BTN = [{ sym: 'cross', col: '#8fb4ff' }, { sym: 'circle', col: '#ff6b6b' }, { sym: 'square', col: '#ff9ad5' }, { sym: 'triangle', col: '#4fe0a8' }];
const BTN_KEY = ['↓', '→', '←', '↑'];
// the hospital car park, in the frame of the last bit of road: u = straight on, w = to the right
const LOT = { u0: -10, u1: 620, w: 200, spot: 62, first: 40, n: 9, depth: 120, aisle: 75, free: [['R', 8], ['L', 7], ['R', 6]] };
const HOSP = { u0: 660, u1: 1160, w: 560 };
let RT = null, drive = null, engine = null;

function buildRoute() {
  let seed = 20261203;
  const rr = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // 1. corners in game pixels
  let x = 0, y = 0, mx = 0, my = 0, h = 0;
  const V = [{ x, y }], segs = [];
  for (const L of DRIVE_LEGS) {
    if (L.arc) {
      const n = 10, da = L.arc * Math.PI / 180 / n, ch = 2 * L.r * Math.sin(da / 2), h0 = h;
      for (let i = 0; i < n; i++) { const hh = h0 + da * (i + 0.5); x += Math.cos(hh) * ch; y += Math.sin(hh) * ch; V.push({ x, y }); segs.push(L); }
      h = h0 + n * da; L.k = ch * n / L.m; [mx, my] = L.to;
      continue;
    }
    for (const [px, py] of L.pts) {
      const dx = (px - mx) * L.k, dy = (py - my) * L.k;
      mx = px; my = py;
      if (Math.hypot(dx, dy) < 1) continue;
      x += dx; y += dy; h = Math.atan2(dy, dx);
      V.push({ x, y }); segs.push(L);
    }
  }
  // 2. round the corners, sample every ~14 px
  const S = [];
  const push = (px, py, leg) => { const l = S[S.length - 1]; if (l && Math.hypot(px - l.x, py - l.y) < 0.5) return; S.push({ x: px, y: py, leg }); };
  const cut = [0];
  for (let i = 1; i < V.length - 1; i++) {
    const a = V[i - 1], b = V[i], c = V[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const th = Math.abs(angDiff(Math.atan2(c.y - b.y, c.x - b.x), Math.atan2(b.y - a.y, b.x - a.x)));
    const R = (segs[i].arc && segs[i - 1].arc) ? 0 : segs[i].kind === 'motorway' ? 900 : 95;
    cut[i] = Math.min(R * Math.tan(th / 2), 0.48 * l1, 0.48 * l2);
  }
  cut[V.length - 1] = 0;
  for (let i = 0; i < V.length - 1; i++) {
    const a = V[i], b = V[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const s1 = L - cut[i + 1];
    for (let s = cut[i]; s < s1; s += 14) push(a.x + ux * s, a.y + uy * s, segs[i]);
    push(a.x + ux * s1, a.y + uy * s1, segs[i]);
    if (i + 1 < V.length - 1 && cut[i + 1] > 0) {
      const c = V[i + 2], L2 = Math.hypot(c.x - b.x, c.y - b.y), vx = (c.x - b.x) / L2, vy = (c.y - b.y) / L2;
      const p0x = b.x - ux * cut[i + 1], p0y = b.y - uy * cut[i + 1], p2x = b.x + vx * cut[i + 1], p2y = b.y + vy * cut[i + 1];
      const n = Math.max(2, Math.ceil(cut[i + 1] * 2 / 14));
      for (let k = 1; k < n; k++) { const t = k / n, u = 1 - t; push(u * u * p0x + 2 * u * t * b.x + t * t * p2x, u * u * p0y + 2 * u * t * b.y + t * t * p2y, k < n / 2 ? segs[i] : segs[i + 1]); }
    }
  }
  let s = 0, m = 0;
  for (let i = 0; i < S.length; i++) {
    const p = S[i], q = S[Math.min(S.length - 1, i + 1)], o = S[Math.max(0, i - 1)];
    if (i) { const ds = Math.hypot(p.x - S[i - 1].x, p.y - S[i - 1].y); s += ds; m += ds / p.leg.k; }
    p.s = s; p.m = m; p.h = Math.atan2(q.y - o.y, q.x - o.x); p.hw = DRIVE_HW[p.leg.kind]; p.kind = p.leg.kind;
    p.nx = -Math.sin(p.h); p.ny = Math.cos(p.h);      // to the right of the road
  }
  const len = s, last = S[S.length - 1];
  const idxAt = s => { let lo = 0, hi = S.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (S[mid].s < s) lo = mid + 1; else hi = mid; } return lo; };
  const bend = (i, r) => Math.abs(angDiff(S[idxAt(S[i].s + r)].h, S[idxAt(S[i].s - r)].h));
  // legs: where each one starts and ends
  const legs = [];
  for (let i = 0; i < S.length; i++) { const L = legs[legs.length - 1]; if (!L || L.leg !== S[i].leg) legs.push({ leg: S[i].leg, name: S[i].leg.name, i0: i, i1: i, s0: S[i].s, s1: S[i].s }); else { L.i1 = i; L.s1 = S[i].s; } }
  const legAt = (name, f) => { const L = legs.filter(l => l.name === name); const a = L[0].s0, b = L[L.length - 1].s1; return a + (b - a) * f; };
  // the car park: frame of the last stretch of road
  const lot = { x: last.x, y: last.y, a: last.h, fx: Math.cos(last.h), fy: Math.sin(last.h), rx: -Math.sin(last.h), ry: Math.cos(last.h) };
  const lotW = (u, w) => ({ x: lot.x + lot.fx * u + lot.rx * w, y: lot.y + lot.fy * u + lot.ry * w });
  // 3. drivable capsules (+ decoration roads), in a grid for quick look-ups
  const caps = [], CELL = 256, grid = new Map();
  const addCap = (ax, ay, bx, by, hw, kind, drive = true) => {
    const c = { ax, ay, bx, by, hw, kind, drive }; caps.push(c);
    const r = hw + SIDEWALK + 10;
    for (let gx = Math.floor((Math.min(ax, bx) - r) / CELL); gx <= Math.floor((Math.max(ax, bx) + r) / CELL); gx++)
      for (let gy = Math.floor((Math.min(ay, by) - r) / CELL); gy <= Math.floor((Math.max(ay, by) + r) / CELL); gy++) {
        const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
      }
    return c;
  };
  for (let i = 0; i < S.length - 1; i++) addCap(S[i].x, S[i].y, S[i + 1].x, S[i + 1].y, Math.min(S[i].hw, S[i + 1].hw), S[i].kind);
  const roadFar = (x, y, from, to, need) => {   // nothing of the route (outside from..to) closer than need?
    for (let i = 0; i < S.length; i += 2) { if (S[i].s > from && S[i].s < to) continue; if (Math.hypot(S[i].x - x, S[i].y - y) < need + S[i].hw) return false; }
    return true;
  };
  // side streets: crossroads at the traffic lights, plus some dead-end ones for the look
  const stubs = [], lights = [];
  const addStub = (i, side, len, hw) => {
    const p = S[i], ex = p.x + p.nx * side * len, ey = p.y + p.ny * side * len;
    for (const f of [0.5, 1]) if (!roadFar(p.x + p.nx * side * len * f, p.y + p.ny * side * len * f, p.s - 300, p.s + 300, hw + 2 * SIDEWALK + 40)) return false;
    stubs.push({ ax: p.x, ay: p.y, bx: ex, by: ey, hw, kind: p.kind, nx: p.ny * side, ny: -p.nx * side, i });
    addCap(p.x, p.y, ex, ey, hw, p.kind);
    return true;
  };
  for (const [name, f, turns] of DRIVE_LIGHTS) {
    let i = idxAt(legAt(name, f));
    while (bend(i, 220) > 0.2 && i < S.length - 60) i += 3;     // only on a straight bit
    addStub(i, 1, 400, 50); addStub(i, -1, 400, 50);
    lights.push({ i, s: S[i].s, stop: S[i].s - 50 - 14, turns });
  }
  {
    let next = 700;
    for (let i = 30; i < S.length - 40; i++) {
      const p = S[i]; if (p.kind === 'motorway' || p.kind === 'ramp' || p.s < next) continue;
      if (bend(i, 200) > 0.15 || lights.some(l => Math.abs(l.s - p.s) < 380) || len - p.s < 600) continue;
      const side = rr() < 0.5 ? 1 : -1;
      if (addStub(i, side, 260 + rr() * 200, 44)) next = p.s + (p.kind === 'city' ? 380 : 620) + rr() * 260;
    }
  }
  // motorway: the other carriageway on the left (behind a barrier), the road on from the east
  const deco = [];
  {
    const mw = S.filter(p => p.kind === 'motorway'), off = -(DRIVE_HW.motorway * 2 + 36);
    deco.push({ pts: mw.map(p => ({ x: p.x + p.nx * off, y: p.y + p.ny * off })), hw: DRIVE_HW.motorway, kind: 'motorway' });
    const a = mw[0], east = { x: a.x - Math.cos(a.h) * 700, y: a.y - Math.sin(a.h) * 700 };
    deco.push({ pts: [{ x: east.x + a.nx * off, y: east.y + a.ny * off }, { x: a.x + a.nx * off, y: a.y + a.ny * off }], hw: DRIVE_HW.motorway, kind: 'motorway' });
    addCap(east.x, east.y, a.x, a.y, DRIVE_HW.motorway, 'motorway');      // traffic joins from here (a dead end for you)
    stubs.push({ ax: a.x, ay: a.y, bx: east.x, by: east.y, hw: DRIVE_HW.motorway, kind: 'motorway', nx: 0, ny: 0, i: S.indexOf(a), noMark: true });
    for (const dd of deco) for (let i = 0; i < dd.pts.length - 1; i++) addCap(dd.pts[i].x, dd.pts[i].y, dd.pts[i + 1].x, dd.pts[i + 1].y, dd.hw, 'motorway', false);
    // Salemsvägen goes on north under the motorway
    const rs = legs.find(l => l.leg.arc), p = S[rs.i0], nx = { x: p.x + Math.cos(p.h) * 520, y: p.y + Math.sin(p.h) * 520 };
    addCap(p.x, p.y, nx.x, nx.y, DRIVE_HW.town, 'town');
    stubs.push({ ax: p.x, ay: p.y, bx: nx.x, by: nx.y, hw: DRIVE_HW.town, kind: 'town', nx: 0, ny: 0, i: rs.i0, noMark: true });
  }
  // 4. coins: little rows on the straights
  const coins = [];
  for (let s0 = 900; s0 < len - 700; s0 += 950 + rr() * 500) {
    let i = idxAt(s0); if (lights.some(l => Math.abs(l.s - S[i].s) < 300)) continue;
    const p0 = S[i], lanes = p0.kind === 'motorway' ? [-0.6, 0, 0.6] : [-0.45, 0.45];
    let lane = lanes[Math.floor(rr() * lanes.length)];
    const slalom = rr() < 0.35;
    for (let k = 0; k < 4; k++) {
      const p = S[idxAt(s0 + k * 75)];
      if (slalom && k === 2) lane = lanes[(lanes.indexOf(lane) + 1) % lanes.length];
      coins.push({ x: p.x + p.nx * lane * p.hw, y: p.y + p.ny * lane * p.hw, s: p.s });
    }
  }
  // 5. the car park and the hospital
  const spots = [], solids = [], parked = [];
  for (const side of ['L', 'R']) for (let k = 0; k < LOT.n; k++) {
    const u = LOT.first + LOT.spot * (k + 0.5), w = (side === 'R' ? 1 : -1) * (LOT.aisle + LOT.depth / 2);
    const c = lotW(u, w), free = LOT.free.some(([sd, kk]) => sd === side && kk === k);
    const sp = { side, k, u, w, x: c.x, y: c.y, free };
    spots.push(sp);
    if (!free) {
      const flip = rr() < 0.5 ? 0 : Math.PI, a = lot.a + Math.PI / 2 + flip;
      const cols = ['#c0392b', '#2c3e50', '#ecf0f1', '#7f8c8d', '#2e86c1', '#d4ac0d', '#1e8449', '#6c3483', '#f0f0f0', '#34495e'];
      const car = { x: c.x + Math.cos(a) * (rr() * 8 - 4), y: c.y + Math.sin(a) * (rr() * 8 - 4), a: a + (rr() - 0.5) * 0.08, col: cols[Math.floor(rr() * cols.length)] };
      parked.push(car); solids.push({ x: car.x, y: car.y, a: car.a, hl: CAR_L / 2, hw: CAR_W / 2 });
    }
  }
  { const c = lotW((HOSP.u0 + HOSP.u1) / 2, 0); solids.push({ x: c.x, y: c.y, a: lot.a, hl: (HOSP.u1 - HOSP.u0) / 2, hw: HOSP.w, hosp: true }); }
  // 6. scenery: houses and gardens, city blocks, forest along the motorway
  const items = [], IC = 128, igrid = new Map();
  const roadD = (x, y) => {   // distance to the nearest road of any kind (and the hospital grounds)
    let best = 1e9;
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const L = grid.get((gx + i) + ',' + (gy + j)); if (!L) continue;
      for (const c of L) best = Math.min(best, segDist(x, y, c.ax, c.ay, c.bx, c.by) - c.hw);
    }
    const u = (x - lot.x) * lot.fx + (y - lot.y) * lot.fy, w = (x - lot.x) * lot.rx + (y - lot.y) * lot.ry;
    best = Math.min(best, Math.hypot(Math.max(LOT.u0 - 60 - u, 0, u - HOSP.u1 - 80), Math.max(Math.abs(w) - HOSP.w - 80, 0)));
    return best;
  };
  const freeAt = (x, y, r) => {
    const gx = Math.floor(x / IC), gy = Math.floor(y / IC);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const L = igrid.get((gx + i) + ',' + (gy + j)); if (L) for (const it of L) if (Math.hypot(it.x - x, it.y - y) < r + it.r) return false; }
    return true;
  };
  const add = it => { items.push(it); const k = Math.floor(it.x / IC) + ',' + Math.floor(it.y / IC); if (!igrid.has(k)) igrid.set(k, []); igrid.get(k).push(it); };
  const ROOF = ['#9a4b3c', '#7d3b30', '#5b5f66', '#8a6e5a', '#a3553f', '#454a52'], WALL = ['#e8dcc4', '#d3c2a4', '#c9d1d6', '#e9e2d6', '#b8c6cf'];
  // their own house: just behind the start
  { const p = S[0], hx = p.x - Math.cos(p.h) * 150, hy = p.y - Math.sin(p.h) * 150; add({ t: 'house', x: hx, y: hy, a: p.h + Math.PI / 2, w: 92, d: 72, r: 60, roof: '#3b4250', home: true }); }
  for (const pass of [0, 1]) for (const side of [-1, 1]) {
    let i = 3;
    while (i < S.length - 3) {
      const p = S[i], kind = p.kind;
      if (kind === 'motorway' || kind === 'ramp') { i += 4; continue; }
      const city = kind === 'city';
      const w = city ? 110 + rr() * 110 : 64 + rr() * 30, d = city ? 90 + rr() * 80 : 54 + rr() * 26;
      const set = p.hw + SIDEWALK + (city ? 10 + rr() * 20 : 40 + rr() * 40) + pass * (city ? 190 : 150);
      const nx = p.nx * side, ny = p.ny * side, cx = p.x + nx * (set + d / 2), cy = p.y + ny * (set + d / 2);
      const ca = Math.cos(p.h), sa = Math.sin(p.h);
      const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([a, b]) => [cx + ca * a * w / 2 - sa * b * d / 2, cy + sa * a * w / 2 + ca * b * d / 2]);
      const r = Math.hypot(w, d) / 2;
      if (corners.every(([qx, qy]) => roadD(qx, qy) > SIDEWALK + 8) && freeAt(cx, cy, r * (city ? 0.8 : 1.05))) {
        add(city ? { t: 'block', x: cx, y: cy, a: p.h, w, d, r: r * 0.8, roof: ['#b9b4ab', '#a7a39c', '#c8bfae', '#9da4ab', '#b5a48f'][Math.floor(rr() * 5)], tall: rr() }
          : { t: 'house', x: cx, y: cy, a: p.h, w, d, r: r * 1.05, roof: ROOF[Math.floor(rr() * ROOF.length)], wall: WALL[Math.floor(rr() * WALL.length)] });
      }
      i += Math.max(2, Math.round((w + (city ? 14 : 50 + rr() * 60)) / 14));
    }
  }
  for (let i = 0; i < S.length; i += 2) for (const side of [-1, 1]) {
    const p = S[i], wood = p.kind === 'motorway' || p.kind === 'ramp';
    const n = wood ? 3 : p.kind === 'town' ? (rr() < 0.45 ? 1 : 0) : (rr() < 0.2 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const off = p.hw + SIDEWALK + 14 + rr() * (wood ? 460 : 300), along = (rr() - 0.5) * 30;
      const x = p.x + p.nx * side * off + Math.cos(p.h) * along, y = p.y + p.ny * side * off + Math.sin(p.h) * along;
      const tr = wood ? 18 + rr() * 16 : 14 + rr() * 12;
      if (roadD(x, y) > SIDEWALK + tr * 0.5 && freeAt(x, y, tr * 0.75)) add({ t: 'tree', x, y, r: tr, pine: wood ? rr() < 0.6 : rr() < 0.25, sh: rr() });
    }
  }
  // a few trees and lawns around the car park
  for (let k = 0; k < 18; k++) {
    const u = LOT.u0 + rr() * (HOSP.u0 - LOT.u0), sd = rr() < 0.5 ? -1 : 1, w = sd * (LOT.w + 50 + rr() * 220);
    const c = lotW(u, w); if (Math.abs(w) < HOSP.w + 40 && u > HOSP.u0 - 40) continue;
    if (roadD(c.x, c.y) > -999 && freeAt(c.x, c.y, 20)) add({ t: 'tree', x: c.x, y: c.y, r: 16 + rr() * 8, pine: false, sh: rr() });
  }
  // chunks of the route for drawing (runs of one kind, at most 40 samples)
  const chunks = [];
  for (let i = 0; i < S.length - 1;) {
    let j = i; const kind = S[i].kind;
    while (j < S.length - 1 && j - i < 40 && S[j + 1].kind === kind) j++;
    if (j === i) j = i + 1;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let k = i; k <= j; k++) { x0 = Math.min(x0, S[k].x); x1 = Math.max(x1, S[k].x); y0 = Math.min(y0, S[k].y); y1 = Math.max(y1, S[k].y); }
    chunks.push({ i0: i, i1: j, kind, x0, x1, y0, y1 });
    i = j;
  }
  // GPS instructions: where the road name changes
  const mans = [];
  for (let k = 1; k < legs.length; k++) {
    const L = legs[k], P = legs[k - 1];
    if (L.name === P.name) continue;
    const i = L.i0, dh = angDiff(S[idxAt(S[i].s + 90)].h, S[idxAt(S[i].s - 90)].h), a = Math.abs(dh), side = dh > 0 ? 'right' : 'left';
    let icon = a < 0.35 ? 'straight' : a < 0.9 ? 'slight-' + side : a < 2.2 ? side : 'sharp-' + side, text;
    if (L.leg.arc) { icon = 'ramp-right'; text = 'Take the ramp onto ' + L.name; }
    else if (L.name.startsWith('Exit')) { icon = 'exit-right'; text = 'Take the exit to Södertälje'; }
    else if (P.name.startsWith('Exit')) { icon = 'slight-left'; text = 'Keep left towards ' + L.name; }
    else text = { straight: 'Continue onto ', 'slight-left': 'Bear left onto ', 'slight-right': 'Bear right onto ', left: 'Turn left onto ', right: 'Turn right onto ', 'sharp-left': 'Sharp left onto ', 'sharp-right': 'Sharp right onto ' }[icon] + L.name;
    mans.push({ s: S[i].s, m: S[i].m, icon, text });
  }
  mans.push({ s: len, m: last.m, icon: 'flag', text: 'Södertälje sjukhus, main entrance', dest: true });
  // street name labels along the road
  const labels = [];
  for (const L of legs) {
    if (L.s1 - L.s0 < 260 || L.leg.arc) continue;
    for (let s = L.s0 + Math.min(500, (L.s1 - L.s0) / 2); s < L.s1 - 120; s += 1700) labels.push({ i: idxAt(s), text: L.name });
  }
  // minimap: the whole route, north up
  let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
  for (const p of S) { bx0 = Math.min(bx0, p.x); bx1 = Math.max(bx1, p.x); by0 = Math.min(by0, p.y); by1 = Math.max(by1, p.y); }
  const mini = { x0: bx0, y0: by0, k: Math.min(140 / (bx1 - bx0), 84 / (by1 - by0)), w: bx1 - bx0, h: by1 - by0 };
  return { S, len, legs, idxAt, caps, grid, CELL, stubs, lights, deco, coins, lot, lotW, spots, solids, parked, items, chunks, mans, labels, mini };
}
function segDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? clamp(((x - ax) * dx + (y - ay) * dy) / L, 0, 1) : 0;
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}
// Where is (x, y) compared to the drivable area? d < 0 on the asphalt (or the car
// park), 0..SIDEWALK on the verge, beyond that the car hits the kerb / fences.
const RQ = { d: 0, nx: 0, ny: 0, kind: 'town' };
function roadAt(x, y) {
  let best = 1e9, px = x, py = y, kind = 'town';
  const gx = Math.floor(x / RT.CELL), gy = Math.floor(y / RT.CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const L = RT.grid.get((gx + i) + ',' + (gy + j)); if (!L) continue;
    for (const c of L) {
      if (!c.drive) continue;
      const dx = c.bx - c.ax, dy = c.by - c.ay, l2 = dx * dx + dy * dy;
      const t = l2 ? clamp(((x - c.ax) * dx + (y - c.ay) * dy) / l2, 0, 1) : 0;
      const qx = c.ax + dx * t, qy = c.ay + dy * t, d = Math.hypot(x - qx, y - qy) - c.hw;
      if (d < best) { best = d; px = qx; py = qy; kind = c.kind; }
    }
  }
  const lt = RT.lot, u = (x - lt.x) * lt.fx + (y - lt.y) * lt.fy, w = (x - lt.x) * lt.rx + (y - lt.y) * lt.ry;
  const du = Math.max(LOT.u0 - u, 0, u - LOT.u1), dw = Math.max(Math.abs(w) - LOT.w, 0);
  const dl = du || dw ? Math.hypot(du, dw) : -Math.min(u - LOT.u0, LOT.u1 - u, LOT.w - Math.abs(w));
  if (dl < best) {
    best = dl; kind = 'lot';
    const cu = clamp(u, LOT.u0, LOT.u1), cw = clamp(w, -LOT.w, LOT.w);
    px = lt.x + lt.fx * cu + lt.rx * cw; py = lt.y + lt.fy * cu + lt.ry * cw;
  }
  const L = Math.hypot(px - x, py - y) || 1;
  RQ.d = best; RQ.nx = (px - x) / L; RQ.ny = (py - y) / L; RQ.kind = kind; RQ.u = u; RQ.w = w;
  return RQ;
}

// ------------------------------------------------------------ engine sound
function engineStart() {
  engineStop();
  if (!C.soundEffects || !audio()) return;
  try {
    const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g).connect(AC.destination); o.start(); o2.start();
    engine = { o, o2, g, f };
  } catch (e) { engine = null; }
}
function engineUpdate(v, gas, on) {
  if (!engine) return;
  const sp = Math.abs(v), gear = sp < 150 ? sp / 150 : sp < 330 ? (sp - 150) / 180 : sp < 560 ? (sp - 330) / 230 : (sp - 560) / 300;
  const f = 38 + gear * 46 + gas * 8 + Math.min(sp, 800) * 0.02, t = AC.currentTime;
  engine.o.frequency.setTargetAtTime(f, t, 0.05); engine.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  engine.g.gain.setTargetAtTime(on ? 0.035 + gas * 0.025 : 0, t, 0.08);
}
function engineStop() {
  if (!engine) return;
  try { engine.g.gain.setTargetAtTime(0, AC.currentTime, 0.05); engine.o.stop(AC.currentTime + 0.3); engine.o2.stop(AC.currentTime + 0.3); } catch (e) { }
  engine = null;
}

// ------------------------------------------------------------------ logic
function startDrive() {
  if (!RT) RT = buildRoute();
  state = 'drive';
  const p0 = RT.S[0];
  drive = {
    x: p0.x, y: p0.y, h: p0.h, v: 0, steer: 0, idx: 0, s: 0, m: 0, t: 0, phase: 'ready', pt: 0,
    cam: { x: p0.x, y: p0.y, a: p0.h, z: 0.95 }, cramp: null, vig: 1, nextCramp: 6, lastBtn: -1, wrongFlash: 0,
    coins: RT.coins.map(c => Object.assign({}, c, { got: false })),
    lights: RT.lights.map(l => Object.assign({}, l, { st: 'green', stT: 0, armed: false, ran: false })),
    pops: [], skid: [], wrongT: 0, parkT: 0, near: null, inLot: false, assist: false, bumpT: 0, tick: 99, brake: 0, gas: 0,
    shake: 0, cramps: 0, reds: 0, coinsGot: 0, endT: 0, fading: false,
  };
  engineStart();
}
function drivePop(text, col, big) { drive.pops.push({ text, col, t: 0, big }); }
function updateDrive(dt) {
  const d = drive, S = RT.S;
  if (fade && d.phase === 'ready') return;          // nothing moves until the screen has faded in
  for (const q of d.pops) q.t += dt;
  d.pops = d.pops.filter(q => q.t < 1.6);
  d.shake = Math.max(0, d.shake - dt); d.bumpT -= dt; d.wrongFlash = Math.max(0, d.wrongFlash - dt);
  if (d.phase === 'ready') {
    const before = Math.floor(d.pt); d.pt += dt;
    if (Math.floor(d.pt) !== before && d.pt < 3) SFX.tick();
    if (d.pt >= 3) { d.phase = 'go'; SFX.lamp(); }
    engineUpdate(0, 0, true); driveCamera(dt);
    return;
  }
  const go = d.phase === 'go';
  if (go) d.t += dt;
  const left = (d.home ? 1e9 : DRIVE_TIME) - d.t;
  if (go && left < 10 && left > 0 && Math.ceil(left) !== d.tick) { d.tick = Math.ceil(left); tone(1046, 0.08, 'square', 0.04); }
  if (go && left <= 0 && !d.assist) { d.assist = true; drivePop('Hurry!', '#ff5a5a', true); tone(392, 0.3, 'square', 0.06); tone(330, 0.4, 'square', 0.06, null, 0.25); }
  // ---- input
  const I = inp[0];
  let steer = go ? I.steer : 0, gas = go ? I.gas : 0, brake = go ? I.brake : 0;
  if (go && d.assist && !d.inLot) {        // time is up: the car helps along the route
    const tgt = S[RT.idxAt(d.s + 160 + Math.max(0, d.v) * 0.3)], err = angDiff(Math.atan2(tgt.y - d.y, tgt.x - d.x), d.h);
    steer = clamp(steer + err * 2.2, -1, 1);
    if (!brake) gas = Math.max(gas, 0.55);
  }
  if (!go) { gas = 0; brake = 0; d.v *= Math.pow(0.001, dt); }
  d.gas = gas; d.brake = brake;
  // ---- the car
  const here = roadAt(d.x, d.y), kind = here.kind, off = here.d > 4;
  d.inLot = kind === 'lot' && here.u > 0;
  const vmax = off ? 170 : DRIVE_VMAX[kind];
  if (gas > 0.05) { if (d.v > -5) d.v += 600 * gas * (1 - 0.6 * clamp(d.v / vmax, 0, 1)) * dt; else d.v += 900 * gas * dt; }
  if (brake > 0.05) {
    if (d.v > 8) d.v -= 1000 * brake * dt;
    else if (gas < 0.05) d.v = Math.max(-170, d.v - 380 * brake * dt);
  }
  const drag = (gas > 0.05 || (brake > 0.05 && d.v <= 8) ? 0 : 110) + 0.00032 * d.v * d.v + (off ? 260 : 0);
  d.v -= Math.sign(d.v) * Math.min(Math.abs(d.v), drag * dt);
  if (d.v > vmax) d.v = Math.max(vmax, d.v - 900 * dt);
  const rate = 2.7 * clamp(Math.abs(d.v) / 80, 0, 1) / (1 + Math.abs(d.v) / 620);
  d.h += steer * rate * Math.sign(d.v) * dt;
  d.steer = lerp(d.steer, steer, Math.min(1, dt * 10));
  if (brake > 0.5 && d.v > 260 && Math.random() < dt * 30)
    for (const sd of [-1, 1]) d.skid.push({ x: d.x - Math.cos(d.h) * 24 - Math.sin(d.h) * sd * 13, y: d.y - Math.sin(d.h) * 24 + Math.cos(d.h) * sd * 13, life: 3 });
  d.x += Math.cos(d.h) * d.v * dt; d.y += Math.sin(d.h) * d.v * dt;
  // kerbs and fences: the car can drive on the verge, but no further
  let hit = 0;
  for (const k of [0, 0.42, -0.42]) {
    const px = d.x + Math.cos(d.h) * CAR_L * k, py = d.y + Math.sin(d.h) * CAR_L * k, q = roadAt(px, py);
    if (q.d > SIDEWALK) { const push = q.d - SIDEWALK; d.x += q.nx * push; d.y += q.ny * push; hit = Math.max(hit, push); }
  }
  // parked cars and the hospital
  for (const o of RT.solids) {
    if (Math.abs(o.x - d.x) > o.hl + o.hw + 60 || Math.abs(o.y - d.y) > o.hl + o.hw + 60) continue;
    const ca = Math.cos(o.a), sa = Math.sin(o.a), ch = Math.cos(d.h), sh = Math.sin(d.h);
    const pts = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]].map(([a, b]) => [d.x + ch * a * CAR_L / 2 - sh * b * CAR_W / 2, d.y + sh * a * CAR_L / 2 + ch * b * CAR_W / 2]);
    for (const [px, py] of pts) {
      const lx = (px - o.x) * ca + (py - o.y) * sa, ly = -(px - o.x) * sa + (py - o.y) * ca;
      if (Math.abs(lx) < o.hl && Math.abs(ly) < o.hw) {
        const ex = o.hl - Math.abs(lx), ey = o.hw - Math.abs(ly);
        if (ex < ey) { d.x += ca * Math.sign(lx) * ex; d.y += sa * Math.sign(lx) * ex; hit = Math.max(hit, ex); }
        else { d.x += -sa * Math.sign(ly) * ey; d.y += ca * Math.sign(ly) * ey; hit = Math.max(hit, ey); }
      }
    }
    // their corners poking into our car
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const px = o.x + ca * a * o.hl - sa * b * o.hw, py = o.y + sa * a * o.hl + ca * b * o.hw;
      const lx = (px - d.x) * ch + (py - d.y) * sh, ly = -(px - d.x) * sh + (py - d.y) * ch;
      if (Math.abs(lx) < CAR_L / 2 && Math.abs(ly) < CAR_W / 2) {
        const ex = CAR_L / 2 - Math.abs(lx), ey = CAR_W / 2 - Math.abs(ly);
        if (ex < ey) { d.x -= ch * Math.sign(lx) * ex; d.y -= sh * Math.sign(lx) * ex; hit = Math.max(hit, ex); }
        else { d.x += sh * Math.sign(ly) * ey; d.y -= ch * Math.sign(ly) * ey; hit = Math.max(hit, ey); }
      }
    }
  }
  if (hit > 0.5) {
    if (Math.abs(d.v) > 70 && d.bumpT <= 0) { SFX.bump(); noise(0.12, 0.08, 0, false, 700); d.bumpT = 0.5; d.bumped = true; d.shake = Math.min(0.35, Math.abs(d.v) / 1200); }
    d.v *= Math.pow(0.02, dt * 4);
    if (Math.abs(d.v) > 120) d.v *= 0.6;
  }
  // ---- progress along the route
  {
    let best = 1e18, bi = d.idx;
    for (let i = Math.max(0, d.idx - 30); i < Math.min(S.length, d.idx + 90); i++) { const q = (S[i].x - d.x) ** 2 + (S[i].y - d.y) ** 2; if (q < best) { best = q; bi = i; } }
    if (best > 400 * 400) for (let i = 0; i < S.length; i++) { const q = (S[i].x - d.x) ** 2 + (S[i].y - d.y) ** 2; if (q < best) { best = q; bi = i; } }
    const prevS = d.s;
    d.idx = bi; d.s = S[bi].s; d.m = S[bi].m;
    const wrong = Math.cos(angDiff(d.h, S[bi].h + (d.home ? Math.PI : 0))) < -0.25 && d.v > 30 && !d.inLot;
    d.wrongT = wrong ? d.wrongT + dt : Math.max(0, d.wrongT - dt * 2);
    // traffic lights
    for (const L of d.lights) {
      if (!L.armed && d.s > L.stop - 560 && d.s < L.stop - 250 && go) { L.armed = true; if (L.turns) { L.st = 'yellow'; L.stT = 0; } }
      L.stT += dt;
      if (L.st === 'yellow' && L.stT > 1.05) { L.st = 'red'; L.stT = 0; }
      else if (L.st === 'red' && L.stT > 3.3) { L.st = 'green'; L.stT = 0; }
      if (prevS < L.stop && d.s >= L.stop && d.s - prevS < 200 && L.st === 'red' && !L.ran && go) {
        L.ran = true; d.reds++; score = Math.max(0, score - RED_LIGHT_COST);
        drivePop('Red light!  −' + RED_LIGHT_COST, '#ff5a5a', true); tone(220, 0.25, 'square', 0.07, 160); tone(180, 0.3, 'square', 0.06, 120, 0.15);
      }
    }
  }
  // coins
  for (const k of d.coins) if (!k.got && Math.abs(k.s - d.s) < 300) {
    const fx = d.x + Math.cos(d.h) * 18, fy = d.y + Math.sin(d.h) * 18;
    if (Math.hypot(k.x - d.x, k.y - d.y) < 34 || Math.hypot(k.x - fx, k.y - fy) < 30) { k.got = true; score++; d.coinsGot++; SFX.coin(); drivePop('+1', '#ffe14a'); }
  }
  // ---- cramps: 5-6 s each, more and more often. The darkness keeps growing (strongest
  // in the middle of the cramp); every press of the right button pushes it back.
  const prog = clamp(d.t / 60, 0, 1);
  if (go && !d.assist && !d.home) {
    if (!d.cramp && d.t >= d.nextCramp) {
      let b; do b = Math.floor(Math.random() * 4); while (b === d.lastBtn);
      d.cramp = { btn: b, t: 0, len: rnd(CRAMP.min, CRAMP.max), hits: 0, hitT: 0 };
      d.lastBtn = b; d.cramps++;
      tone(140, 0.5, 'sawtooth', 0.05, 90); noise(0.4, 0.04, 0, true, 500);
    }
    if (d.cramp) {
      const cr = d.cramp, u = cr.t / cr.len;
      cr.t += dt; cr.hitT = Math.max(0, cr.hitT - dt);
      d.vig -= lerp(CRAMP.grow[0], CRAMP.grow[1], prog) * (0.5 + 0.9 * Math.sin(Math.PI * clamp(u, 0, 1))) * dt;
      const pressed = inp[1].faceP.indexOf(true);
      if (pressed >= 0) {
        if (pressed === cr.btn) { d.vig += CRAMP.push; cr.hits++; cr.hitT = 0.12; tone(520 + Math.min(cr.hits, 30) * 12, 0.05, 'triangle', 0.035); }
        else { d.vig -= CRAMP.wrong; d.wrongFlash = 0.35; tone(110, 0.15, 'square', 0.07, 90); }
      }
      d.vig = clamp(d.vig, 0, 1 - CRAMP.floor * Math.min(1, cr.t / 0.6));   // even at her best the edges stay dark
      if (cr.t >= cr.len) {                                                  // the cramp passes
        d.cramp = null; d.nextCramp = d.t + lerp(CRAMP.gap[0], CRAMP.gap[1], prog) * rnd(0.85, 1.15);
        tone(660, 0.08, 'triangle', 0.06); tone(990, 0.16, 'triangle', 0.05, null, 0.07);
      }
    }
  } else d.cramp = null;
  if (!d.cramp) d.vig = Math.min(1, d.vig + dt * 1.6);
  if (d.home) updateHomeCalm(d, dt, go, steer, brake);
  // ---- parking
  d.near = null;
  if (d.inLot && go && !d.home) {
    const late = left < -20;
    for (const sp of RT.spots) {
      if (!sp.free) continue;
      const du = (d.x - sp.x) * RT.lot.fx + (d.y - sp.y) * RT.lot.fy, dw = (d.x - sp.x) * RT.lot.rx + (d.y - sp.y) * RT.lot.ry;
      if (Math.abs(du) > 60 || Math.abs(dw) > 90) continue;
      const square = Math.abs(Math.sin(angDiff(d.h, RT.lot.a)));
      const posOk = Math.abs(du) < (late ? 30 : 17) && Math.abs(dw) < (late ? 45 : 26), angOk = square > (late ? 0.8 : 0.93);
      d.near = { sp, posOk, angOk };
      if (posOk && angOk && Math.abs(d.v) < 30) {
        d.parkT += dt;
        if (d.parkT > 0.7) {
          d.phase = 'parked'; d.endT = 0; d.v = 0; SFX.fanfare(); drivePop('Parked!', '#9dff9a', true);
          for (let i = 0; i < 30; i++) d.skid.push({ x: sp.x + rnd(-40, 40), y: sp.y + rnd(-40, 40), life: 1.2, spark: true, vx: rnd(-90, 90), vy: rnd(-90, 90) });
        }
      } else d.parkT = 0;
      break;
    }
    if (!d.near) d.parkT = 0;
  }
  if (d.phase === 'parked') {
    d.endT += dt;
    if (d.endT > 1.6 && !fade && !d.fading) { d.fading = true; startFade(d.home ? startNight : enterHospital, d.home ? 'The first night' : 'Södertälje Hospital', null, 1.6); }
  }
  for (const k of d.skid) { k.life -= dt; if (k.spark) { k.x += k.vx * dt; k.y += k.vy * dt; } }
  d.skid = d.skid.filter(k => k.life > 0);
  engineUpdate(d.v, gas, d.phase !== 'parked');
  driveCamera(dt);
}
function driveCamera(dt) {
  const d = drive, c = d.cam;
  const k = Math.min(1, dt * 8);
  c.x = lerp(c.x, d.x, k); c.y = lerp(c.y, d.y, k);
  if (Math.abs(d.v) > 25 || d.phase !== 'go') c.a += angDiff(d.h, c.a) * Math.min(1, dt * 2.6);
  const zt = d.inLot ? 0.85 : clamp(1.05 - Math.abs(d.v) / 1200, 0.64, 1);
  c.z = lerp(c.z, zt, Math.min(1, dt * 1.2));
}
function enterHospital() {
  engineStop();
  drive = null; drove = true; inHosp = true; state = 'play'; playT = 7;
  placePlayers(HOSP_ROOM.x0 + 3 * T, 14);
  updateCamera(0, true);
  nurses = [
    { sprite: 'assets/npc_nurse1.png', x: HOSP_DOORS_X - 78, home: HOSP_DOORS_X - 78, face: -1, a: 1, walk: false },
    { sprite: 'assets/npc_nurse2.png', x: HOSP_DOORS_X + 34, home: HOSP_DOORS_X + 34, face: -1, a: 1, walk: false },
  ];
  showCard('The maternity ward', 'Down the corridor, through the doors', 5);
}
function babyCry() {                  // three little "waaah"s
  for (let k = 0; k < 3; k++) {
    const d = k * 0.8, f = 560 + k * 30;
    tone(f, 0.6, 'sawtooth', 0.03, f - 120, d); tone(f * 2, 0.55, 'triangle', 0.018, f * 2 - 220, d + 0.02);
  }
}
const HOSP_DOORS_X = (HOSP_ROOM.col + 2) * T + 22 * T - 62;      // middle of the FÖRLOSSNING doors
// The end of level 2: the nurses take them in through the delivery ward doors, a baby cries,
// and they come out again holding minivän.
function updateHospEnd(dt) {
  if (!inHosp || fade) return;
  if (!hospEnd) {
    const lead = Math.max(...players.map(p => p.x + p.w / 2));
    if (lead >= HOSP_DOORS_X - 260) { hospEnd = { t: 0, phase: 'in', door: 0, alpha: 1, born: false, cried: false }; capCur = null; capQueue = []; SFX.lamp(); }
    return;
  }
  const h = hospEnd; h.t += dt;
  const at = () => players.every(p => Math.abs(cutsceneTarget(p) - (p.x + p.w / 2)) <= 6);
  const doorTo = v => { h.door += clamp(v - h.door, -dt * 1.6, dt * 1.6); };
  if (h.phase === 'in') {
    doorTo(1);
    nurses[0].face = 1; nurses[1].face = -1;
    if (at()) { h.phase = 'inside'; h.t0 = h.t; }
  } else if (h.phase === 'inside') {
    const u = h.t - h.t0;
    h.alpha = clamp(1 - u / 0.5, 0, 1);
    for (const n of nurses) {                      // the nurses follow them in
      if (u < 0.4) continue;
      n.walk = Math.abs(n.x - HOSP_DOORS_X) > 4;
      if (n.walk) { n.face = n.x < HOSP_DOORS_X ? 1 : -1; n.x += n.face * Math.min(80 * dt, Math.abs(HOSP_DOORS_X - n.x)); }
      else n.a = Math.max(0, n.a - dt * 2);
    }
    if (nurses.every(n => n.a <= 0)) doorTo(0);
    if (u > 4.2 && !h.cried) { h.cried = true; babyCry(); pops.push({ x: HOSP_DOORS_X - 10, y: 14 * T - 120, text: 'Waaah!', t: 0 }); }
    if (u > 5.2 && !h.cried2) { h.cried2 = true; pops.push({ x: HOSP_DOORS_X + 20, y: 14 * T - 100, text: 'Waaah!', t: 0 }); }
    if (u > 8) { h.phase = 'out'; h.t1 = h.t; h.born = true; for (const p of players) p.face = -1; }
  } else {
    const u = h.t - h.t1;
    doorTo(u < 4 ? 1 : 0);
    h.alpha = clamp(u / 0.5, 0, 1);
    for (const n of nurses) {                      // and come back out to see them off
      if (u < 1.2) continue;
      n.a = Math.min(1, n.a + dt * 2);
      n.walk = Math.abs(n.x - n.home) > 4;
      if (n.walk) { n.face = Math.sign(n.home - n.x); n.x += n.face * Math.min(70 * dt, Math.abs(n.home - n.x)); } else n.face = -1;
    }
    if (!h.arrT && at()) { h.arrT = h.t; SFX.lullaby(); }
    if (h.arrT && h.t > h.arrT + 7 && !fade && !h.left) { h.left = true; startFade(startDriveHome, 'Going home', 'All three of you', 1.8); }
    if (h.arrT) {
      heartT -= dt; if (heartT <= 0) { spawnHeart(); heartT = 0.6; }
      if (Math.random() < dt * 30) {               // gold, cream and green: nothing that hints at anything
        const cols = ['#ffd95a', '#fff3c4', '#9ed49a', '#ffffff', '#f2b05a'];
        particles.push({ x: cam.x + rnd(0, VW), y: 6 * T - 4, vx: rnd(-30, 30), vy: rnd(20, 60), g: 60, life: 4, size: rnd(3, 5), spark: cols[Math.floor(rnd(0, cols.length))], rot: 0, vr: 0 });
      }
    }
  }
}
function drawNurses() {
  if (!inHosp || !nurses) return;
  const gy = 14 * T - cam.y;
  for (const n of nurses) {
    if (n.a <= 0) continue;
    ctx.globalAlpha = n.a;
    drawNpc(n.x - cam.x, gy, n, n.walk ? 1 + Math.floor(time * 8) % 3 : 0);
    ctx.globalAlpha = 1;
  }
}
function drawBelly() {                // in sprite space, facing right, feet at 0
  ctx.fillStyle = '#8d9096'; ctx.beginPath(); ctx.ellipse(3, -19, 5.5, 5.5, 0, -Math.PI / 2, Math.PI / 2); ctx.lineTo(0, -14); ctx.lineTo(0, -24); ctx.fill();
  ctx.fillStyle = '#74777d'; ctx.fillRect(1, -14.5, 6, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(5, -22, 2, 2);
}
function drawBaby() {                 // minivän, in a cream blanket, in Nika's arms
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.ellipse(4, -22, 9, 5, -0.15, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8d9a4'; ctx.fillRect(-2, -21, 10, 1.5);
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(11, -25, 4.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7d9c4'; ctx.beginPath(); ctx.arc(11.6, -24.6, 3.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a4030'; ctx.fillRect(11, -25, 1, 1); ctx.fillRect(13, -25, 1, 1);
  ctx.fillStyle = '#f7d9c4'; ctx.fillRect(2, -24, 4, 3);       // her hand holding the bundle
}
function drawHospEnd() {
  const h = hospEnd; if (!h || !h.arrT || h.t < h.arrT + 2) return;
  const a = clamp((h.t - h.arrT - 2) / 0.8, 0, 1), s = 0.85 + 0.15 * easeOutBack(a);
  ctx.globalAlpha = a; ctx.save(); ctx.translate(VW / 2, 70); ctx.scale(s, s);
  bigText('Now you are three!', 0, 0, 40, '#ffffff', '#2c4a6e'); ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- drawing
const CAR_Y = 0.68;   // the car sits a bit below the middle of the screen, the road ahead is in view
function toScreen(x, y) {
  const c = drive.cam, a = -(c.a + Math.PI / 2), dx = x - c.x, dy = y - c.y;
  return [VW / 2 + (dx * Math.cos(a) - dy * Math.sin(a)) * c.z, VH * CAR_Y + (dx * Math.sin(a) + dy * Math.cos(a)) * c.z];
}
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function worldText(txt, x, y, a, size, col, stroke) {    // text on the map that is never upside down (a = null: level on screen)
  ctx.save(); ctx.translate(x, y);
  if (a === null) a = drive.cam.a + Math.PI / 2;
  else if (Math.cos(a - drive.cam.a - Math.PI / 2) < 0) a += Math.PI;
  ctx.rotate(a); ctx.font = `bold ${size}px "Segoe UI", sans-serif`; ctx.textAlign = 'center';
  if (stroke) { ctx.lineWidth = Math.max(3, size / 4); ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.strokeText(txt, 0, size * 0.35); }
  ctx.fillStyle = col; ctx.fillText(txt, 0, size * 0.35); ctx.textAlign = 'left';
  ctx.restore();
}
function drawCarTop(x, y, a, col, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const L = CAR_L, W = CAR_W, ours = !!o.heads;
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; rrect(-L / 2 + 3, -W / 2 + 4, L, W, 9); ctx.fill();
  // wheels (the front ones turn)
  ctx.fillStyle = '#1d1d1f';
  for (const [wx, wy, fr] of [[L * 0.3, -W / 2, 1], [L * 0.3, W / 2, 1], [-L * 0.3, -W / 2, 0], [-L * 0.3, W / 2, 0]]) {
    ctx.save(); ctx.translate(wx, wy); if (fr) ctx.rotate((o.steer || 0) * 0.45); ctx.fillRect(-7, -3, 14, 6); ctx.restore();
  }
  if (ours) {        // black wheel-arch cladding peeking out at the sides
    ctx.fillStyle = '#202226';
    for (const wx of [L * 0.3, -L * 0.3]) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(wx, sd * (W / 2 - 1), 11, 3.5, 0, 0, 7); ctx.fill(); }
  }
  ctx.fillStyle = col; rrect(-L / 2, -W / 2, L, W, ours ? 11 : 9); ctx.fill();
  if (ours) { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rrect(L * 0.18, -W / 2 + 3, L * 0.3, W - 6, 6); ctx.fill();   // bonnet shine
  if (ours) { ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L * 0.2, -W * 0.22); ctx.lineTo(L * 0.46, -W * 0.18); ctx.moveTo(L * 0.2, W * 0.22); ctx.lineTo(L * 0.46, W * 0.18); ctx.stroke(); }
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-L / 2 + 4, W / 2 - 4, L - 8, 3);
  // glass: windscreen, roof, rear window (a long sloping one on the coupé)
  ctx.fillStyle = '#26323f';
  ctx.beginPath(); ctx.moveTo(L * 0.17, -W / 2 + 4); ctx.lineTo(L * 0.05, -W / 2 + 5); ctx.lineTo(L * 0.05, W / 2 - 5); ctx.lineTo(L * 0.17, W / 2 - 4); ctx.closePath(); ctx.fill();
  if (ours) { ctx.beginPath(); ctx.moveTo(-L * 0.27, -W / 2 + 5); ctx.lineTo(-L * 0.43, -W / 2 + 8); ctx.lineTo(-L * 0.43, W / 2 - 8); ctx.lineTo(-L * 0.27, W / 2 - 5); ctx.closePath(); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(-L * 0.3, -W / 2 + 5); ctx.lineTo(-L * 0.38, -W / 2 + 6); ctx.lineTo(-L * 0.38, W / 2 - 6); ctx.lineTo(-L * 0.3, W / 2 - 5); ctx.closePath(); ctx.fill(); }
  if (ours) {     // a glass roof: Botond driving (left seat), Nika next to him
    ctx.fillStyle = 'rgba(38,50,63,0.85)'; rrect(-L * 0.25, -W / 2 + 5, L * 0.28, W - 10, 4); ctx.fill();
    ctx.fillStyle = '#2a1d15'; ctx.beginPath(); ctx.arc(-L * 0.05, -7, 5.2, 0, 7); ctx.fill();
    if (o.cramp > 0) { ctx.fillStyle = `rgba(255,80,80,${0.5 * o.cramp})`; ctx.beginPath(); ctx.arc(-L * 0.05, 7, 9 + Math.sin(time * 14) * 1.5, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#e3a25c'; ctx.beginPath(); ctx.arc(-L * 0.05, 7, 5.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#202226'; ctx.fillRect(-L * 0.47, -W / 2 + 6, 2, W - 12);                     // little spoiler lip
  } else { ctx.fillStyle = 'rgba(255,255,255,0.12)'; rrect(-L * 0.28, -W / 2 + 5, L * 0.31, W - 10, 4); ctx.fill(); }
  // mirrors (black on ours), lights: slim LED headlights, a full-width red tail light
  ctx.fillStyle = ours ? '#16181b' : col; ctx.fillRect(L * 0.06, -W / 2 - 3, 6, 3.5); ctx.fillRect(L * 0.06, W / 2 - 0.5, 6, 3.5);
  ctx.fillStyle = '#eaf6ff';
  if (ours) { ctx.fillRect(L / 2 - 4, -W / 2 + 3, 3, 9); ctx.fillRect(L / 2 - 4, W / 2 - 12, 3, 9); ctx.fillStyle = '#202226'; ctx.fillRect(L / 2 - 2, -W / 2 + 13, 2, W - 26); }
  else { ctx.fillRect(L / 2 - 3, -W / 2 + 4, 3, 7); ctx.fillRect(L / 2 - 3, W / 2 - 11, 3, 7); }
  ctx.fillStyle = o.brake ? '#ff2a2a' : '#8e1b1b';
  if (ours) ctx.fillRect(-L / 2, -W / 2 + 4, 2.5, W - 8); else { ctx.fillRect(-L / 2, -W / 2 + 4, 3, 7); ctx.fillRect(-L / 2, W / 2 - 11, 3, 7); }
  if (o.brake) { ctx.fillStyle = 'rgba(255,40,40,0.35)'; ctx.beginPath(); ctx.arc(-L / 2 - 4, -W / 2 + 7, 8, 0, 7); ctx.arc(-L / 2 - 4, W / 2 - 7, 8, 0, 7); ctx.fill(); }
  if (o.reverse) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-L / 2, -2, 3, 4); }
  ctx.restore();
}
function drawTreeTop(t) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.arc(t.x + 5, t.y + 6, t.r, 0, 7); ctx.fill();
  if (t.pine) {
    ctx.fillStyle = '#2d5e34'; ctx.beginPath();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? t.r * 0.62 : t.r; ctx.lineTo(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r); }
    ctx.fill();
    ctx.fillStyle = '#3c7a43'; ctx.beginPath(); ctx.arc(t.x - t.r * 0.15, t.y - t.r * 0.15, t.r * 0.45, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = t.sh > 0.5 ? '#4f8f3f' : '#5c9a44'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.5, 0, 7); ctx.fill();
  }
}
function drawBuilding(b) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
  const w = b.w, d = b.d;
  if (b.t === 'house') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(-w / 2 + 5, -d / 2 + 6, w, d);
    ctx.fillStyle = b.roof; ctx.fillRect(-w / 2, -d / 2, w, d / 2);                              // gable roof: two slopes
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2, 0, w, d / 2);
    ctx.fillStyle = b.roof; ctx.globalAlpha = 0.75; ctx.fillRect(-w / 2, 0, w, d / 2); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-w / 2, -1.5, w, 3);
    ctx.fillStyle = '#5b5f66'; ctx.fillRect(w * 0.18, -d * 0.32, 9, 9);                         // chimney
    if (b.home) {     // Barrstigen 5: flat dark roof
      ctx.fillStyle = '#3b4250'; ctx.fillRect(-w / 2, -d / 2, w, d); ctx.fillStyle = '#b5532f'; ctx.fillRect(-w / 2, -d / 2, w, 3); ctx.fillRect(-w / 2, d / 2 - 3, w, 3);
      ctx.restore(); worldText('5', b.x, b.y, null, 26, '#ffffff', '#22252b'); return;
    }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2 + 7 + b.tall * 8, -d / 2 + 8 + b.tall * 8, w, d);
    ctx.fillStyle = b.roof; ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-w / 2, -d / 2, w, 4); ctx.fillRect(-w / 2, -d / 2, 4, d);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2; ctx.strokeRect(-w / 2 + 6, -d / 2 + 6, w - 12, d - 12);
    ctx.fillStyle = 'rgba(80,90,100,0.45)'; ctx.fillRect(-w * 0.2, -d * 0.15, 16, 12); ctx.fillRect(w * 0.15, d * 0.05, 12, 12);   // roof units
  }
  ctx.restore();
}
function strokeChunk(ch, off, S) {
  ctx.beginPath();
  for (let i = ch.i0; i <= ch.i1; i++) { const p = S[i], x = p.x + p.nx * off, y = p.y + p.ny * off; if (i === ch.i0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.stroke();
}
const VERGE = { town: '#a7d184', ramp: '#93bd70', motorway: '#93bd70', city: '#d9d3c7' };
const WALK = { town: '#cfc8b8', ramp: '#b5ae9c', motorway: '#b5ae9c', city: '#bdb6a8' };
const ASPH = { town: '#5a5d63', ramp: '#55585e', motorway: '#4f5258', city: '#5d6066' };
function drawDrive() {
  const d = drive, c = d.cam, S = RT.S, z = c.z;
  ctx.fillStyle = '#8cbf68'; ctx.fillRect(0, 0, VW, VH);
  ctx.save();
  if (d.shake > 0) ctx.translate(rnd(-1, 1) * d.shake * 18, rnd(-1, 1) * d.shake * 18);
  ctx.translate(VW / 2, VH * CAR_Y); ctx.scale(z, z); ctx.rotate(-c.a - Math.PI / 2); ctx.translate(-c.x, -c.y);
  const R = 520 / z + 80;
  const vis = (x, y, r) => (x - c.x) ** 2 + (y - c.y) ** 2 < (R + r) ** 2;
  const chVis = (ch, m) => ch.x1 + m > c.x - R && ch.x0 - m < c.x + R && ch.y1 + m > c.y - R && ch.y0 - m < c.y + R;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // zones: forest floor along the motorway, the town of Södertälje
  for (const ch of RT.chunks) {
    if (!chVis(ch, 900)) continue;
    if (ch.kind === 'motorway' || ch.kind === 'ramp') { ctx.strokeStyle = '#7aa95a'; ctx.lineWidth = 1100; strokeChunk(ch, 0, S); }
    else if (ch.kind === 'city') { ctx.strokeStyle = '#cbc5b8'; ctx.lineWidth = 1500; strokeChunk(ch, 0, S); }
  }
  { // the hospital grounds
    const L = RT.lot; ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a);
    ctx.fillStyle = '#9dcc7c'; ctx.fillRect(LOT.u0 - 40, -HOSP.w - 90, HOSP.u1 + 130 - LOT.u0, 2 * HOSP.w + 180);
    ctx.restore();
  }
  for (const it of RT.items) if (it.t === 'house' && vis(it.x, it.y, it.r + 40)) { ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.a); ctx.fillStyle = '#9fcf7f'; ctx.fillRect(-it.w / 2 - 16, -it.d / 2 - 18, it.w + 32, it.d + 36); ctx.restore(); }
  // roads: verge, pavement, asphalt
  const stubVis = st => vis((st.ax + st.bx) / 2, (st.ay + st.by) / 2, Math.hypot(st.bx - st.ax, st.by - st.ay) / 2 + 200);
  const line = (ax, ay, bx, by) => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
  for (const layer of [0, 1, 2]) {
    const wOf = (hw, kind) => layer === 0 ? 2 * (hw + SIDEWALK) : layer === 1 ? 2 * (hw + (kind === 'town' ? 14 : kind === 'city' ? 34 : 20)) : 2 * hw;
    const col = kind => [VERGE, WALK, ASPH][layer][kind];
    for (const dd of RT.deco) { ctx.strokeStyle = col(dd.kind); ctx.lineWidth = wOf(dd.hw, dd.kind); ctx.beginPath(); dd.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
    for (const st of RT.stubs) if (stubVis(st)) { ctx.strokeStyle = col(st.kind); ctx.lineWidth = wOf(st.hw, st.kind); line(st.ax, st.ay, st.bx, st.by); }
    for (const ch of RT.chunks) if (chVis(ch, 300)) { ctx.strokeStyle = col(ch.kind); ctx.lineWidth = wOf(DRIVE_HW[ch.kind], ch.kind); strokeChunk(ch, 0, S); }
    if (layer === 2) {   // the car park
      const L = RT.lot; ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a);
      ctx.fillStyle = '#bdb6a8'; ctx.fillRect(LOT.u0 - 14, -LOT.w - 14, LOT.u1 - LOT.u0 + 28, 2 * LOT.w + 28);
      ctx.fillStyle = '#5f6268'; ctx.fillRect(LOT.u0, -LOT.w, LOT.u1 - LOT.u0, 2 * LOT.w);
      ctx.restore();
    }
  }
  // markings
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4;
  for (const ch of RT.chunks) {
    if (!chVis(ch, 200)) continue;
    const hw = DRIVE_HW[ch.kind];
    ctx.setLineDash([28, 24]); ctx.lineDashOffset = -S[ch.i0].s;
    if (ch.kind === 'motorway') { strokeChunk(ch, -hw / 3, S); strokeChunk(ch, hw / 3, S); }
    else if (ch.kind !== 'ramp') strokeChunk(ch, 0, S);
    ctx.setLineDash([]);
    if (ch.kind === 'motorway' || ch.kind === 'ramp') { strokeChunk(ch, -hw + 8, S); strokeChunk(ch, hw - 8, S); }
  }
  for (const dd of RT.deco) {        // the other carriageway, and the barrier between
    ctx.setLineDash([28, 24]); ctx.beginPath(); for (const o of [-1 / 3, 1 / 3]) dd.pts.forEach((p, i) => { const q = dd.pts[Math.min(i + 1, dd.pts.length - 1)], r = dd.pts[Math.max(i - 1, 0)], a = Math.atan2(q.y - r.y, q.x - r.x), x = p.x - Math.sin(a) * dd.hw * o, y = p.y + Math.cos(a) * dd.hw * o; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.strokeStyle = '#c9ccd1'; ctx.lineWidth = 7;
  for (const ch of RT.chunks) if (ch.kind === 'motorway' && chVis(ch, 200)) strokeChunk(ch, -DRIVE_HW.motorway - 18, S);
  ctx.strokeStyle = '#8d9096'; ctx.lineWidth = 2;
  for (const ch of RT.chunks) if (ch.kind === 'motorway' && chVis(ch, 200)) strokeChunk(ch, -DRIVE_HW.motorway - 18, S);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.setLineDash([22, 20]);
  for (const st of RT.stubs) if (!st.noMark && stubVis(st)) { const L = Math.hypot(st.bx - st.ax, st.by - st.ay), ux = (st.bx - st.ax) / L, uy = (st.by - st.ay) / L, s0 = DRIVE_HW[st.kind] + 20; line(st.ax + ux * s0, st.ay + uy * s0, st.bx, st.by); }
  ctx.setLineDash([]);
  // traffic lights: stop line and zebra crossing
  for (const L of d.lights) {
    const p = S[RT.idxAt(L.stop)]; if (!vis(p.x, p.y, 120)) continue;
    const ux = Math.cos(p.h), uy = Math.sin(p.h);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; line(p.x + p.nx * 4, p.y + p.ny * 4, p.x + p.nx * (p.hw - 4), p.y + p.ny * (p.hw - 4));
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    for (let w = -p.hw + 10; w < p.hw - 6; w += 22) line(p.x + ux * 12 + p.nx * w, p.y + uy * 12 + p.ny * w, p.x + ux * 34 + p.nx * w, p.y + uy * 34 + p.ny * w);
  }
  // the car park: bays, arrows, P
  {
    const L = RT.lot; ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    for (const sd of [-1, 1]) for (let k = 0; k <= LOT.n; k++) { const u = LOT.first + LOT.spot * k; line(u, sd * LOT.aisle, u, sd * (LOT.aisle + LOT.depth)); }
    for (const sp of RT.spots) if (sp.free) {
      const pulse = 0.45 + 0.35 * Math.sin(time * 5);
      ctx.fillStyle = `rgba(80,230,120,${0.22 * pulse + 0.08})`; ctx.fillRect(sp.u - LOT.spot / 2 + 3, sp.w - LOT.depth / 2 + 3, LOT.spot - 6, LOT.depth - 6);
      ctx.strokeStyle = `rgba(120,255,150,${pulse})`; ctx.lineWidth = 3; ctx.strokeRect(sp.u - LOT.spot / 2 + 3, sp.w - LOT.depth / 2 + 3, LOT.spot - 6, LOT.depth - 6);
    }
    ctx.restore();
    const pc = RT.lotW(40, -LOT.w - 30); worldText('P', pc.x, pc.y, null, 30, '#ffffff', '#1f5fbf');
  }
  // GPS: the blue line along the way still to go
  {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = () => {
      ctx.beginPath(); let first = true;
      if (d.home) {                     // on the way home the line runs back towards Barrstigen 5
        for (const ch of RT.chunks) {
          if (ch.i0 > d.idx || !chVis(ch, 100)) { first = true; continue; }
          for (let i = ch.i0; i <= Math.min(ch.i1, d.idx); i++) { if (first) { ctx.moveTo(S[i].x, S[i].y); first = false; } else ctx.lineTo(S[i].x, S[i].y); }
        }
        return;
      }
      for (const ch of RT.chunks) {
        if (ch.i1 < d.idx || !chVis(ch, 100)) { first = true; continue; }
        for (let i = Math.max(ch.i0, d.idx); i <= ch.i1; i++) { if (first) { ctx.moveTo(S[i].x, S[i].y); first = false; } else ctx.lineTo(S[i].x, S[i].y); }
      }
      const e = RT.lotW(LOT.u1 - 80, 0); ctx.lineTo(e.x, e.y);
    };
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#1a56c4'; ctx.lineWidth = 22; path(); ctx.stroke();
    ctx.strokeStyle = '#4d90fe'; ctx.lineWidth = 15; path(); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // coins, skid marks
  for (const k of d.coins) if (!k.got && vis(k.x, k.y, 30)) {
    ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(c.a + Math.PI / 2); drawCoin(-8, -12, time + k.s * 0.01); ctx.restore();
  }
  for (const k of d.skid) {
    if (k.spark) { ctx.fillStyle = `rgba(150,255,170,${k.life})`; ctx.fillRect(k.x - 3, k.y - 3, 6, 6); }
    else { ctx.fillStyle = `rgba(30,30,30,${0.25 * k.life / 3})`; ctx.fillRect(k.x - 3, k.y - 3, 6, 6); }
  }
  // parked cars, our car
  for (const pc of RT.parked) if (vis(pc.x, pc.y, 50)) drawCarTop(pc.x, pc.y, pc.a, pc.col);
  drawCarTop(d.x, d.y, d.h, DCFG.carColor, { heads: true, steer: d.steer, brake: d.brake > 0.1 && d.v > -5, reverse: d.v < -5, cramp: d.cramp ? 1 - d.vig : 0 });
  // buildings, the hospital, trees
  for (const it of RT.items) if (it.t !== 'tree' && vis(it.x, it.y, it.r + 20)) drawBuilding(it);
  drawHospitalTop();
  for (const it of RT.items) if (it.t === 'tree' && vis(it.x, it.y, it.r)) drawTreeTop(it);
  // traffic light poles
  for (const L of d.lights) {
    const p = S[RT.idxAt(L.stop)]; if (!vis(p.x, p.y, 120)) continue;
    const px = p.x + p.nx * (p.hw + 18), py = p.y + p.ny * (p.hw + 18);
    ctx.fillStyle = '#2b2d31'; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
    ctx.fillStyle = L.st === 'red' ? '#ff3b30' : L.st === 'yellow' ? '#ffcc00' : '#34c759';
    ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill();
  }
  // street names on the map
  for (const lb of RT.labels) { const p = S[lb.i]; if (vis(p.x, p.y, 100)) worldText(lb.text, p.x, p.y, p.h, 15, '#ffffff', 'rgba(40,44,52,0.75)'); }
  ctx.restore();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  // traffic lights, upright on the screen so they are easy to read
  for (const L of d.lights) {
    if (L.s < d.s - 150 || L.s > d.s + 1600) continue;
    const p = S[RT.idxAt(L.stop)], [sx, sy] = toScreen(p.x + p.nx * (p.hw + 18), p.y + p.ny * (p.hw + 18));
    if (sx < -30 || sx > VW + 30 || sy < -60 || sy > VH + 30) continue;
    const k = clamp(z * 1.15, 0.75, 1.15);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
    ctx.fillStyle = '#2b2d31'; ctx.fillRect(-2, -18, 4, 18);
    rrect(-10, -62, 20, 46, 5); ctx.fill();
    ['red', 'yellow', 'green'].forEach((st, i) => {
      const on = L.st === st, col = ['#ff3b30', '#ffcc00', '#34c759'][i];
      if (on) { ctx.fillStyle = col + '55'; ctx.beginPath(); ctx.arc(0, -54 + i * 15, 11, 0, 7); ctx.fill(); }
      ctx.fillStyle = on ? col : '#4a4c52'; ctx.beginPath(); ctx.arc(0, -54 + i * 15, 5.5, 0, 7); ctx.fill();
    });
    ctx.restore();
  }
  // the cramp: the view closes in around the car
  const vg = d.vig;
  if (vg < 1) {
    const e = vg * vg * (3 - 2 * vg), r = lerp(46, 760, e), cx = VW / 2, cy = VH * CAR_Y;
    const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.985})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    if (d.cramp) { ctx.fillStyle = `rgba(150,0,30,${(1 - vg) * (0.12 + 0.08 * Math.sin(time * 9))})`; ctx.fillRect(0, 0, VW, VH); }
  }
  drawDriveHUD();
}
function drawHospitalTop() {
  const L = RT.lot, c = RT.lotW((HOSP.u0 + HOSP.u1) / 2, 0), dc = drive.cam;
  if ((c.x - dc.x) ** 2 + (c.y - dc.y) ** 2 > (520 / dc.z + 900) ** 2) return;
  ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a);
  const u0 = HOSP.u0, u1 = HOSP.u1, w = HOSP.w;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(u0 + 14, -w + 16, u1 - u0, 2 * w);
  ctx.fillStyle = '#d9d5ce'; ctx.fillRect(u0, -w, u1 - u0, 2 * w);
  ctx.fillStyle = '#ece9e4'; ctx.fillRect(u0 + 10, -w + 10, u1 - u0 - 20, 2 * w - 20);
  ctx.fillStyle = '#c9c4bb';                                                    // the wings
  ctx.fillRect(u0 + 150, -w + 10, 8, 2 * w - 20); ctx.fillRect(u0 + 10, -w * 0.4, u1 - u0 - 20, 8); ctx.fillRect(u0 + 10, w * 0.4, u1 - u0 - 20, 8);
  for (let i = 0; i < 8; i++) { ctx.fillStyle = 'rgba(120,170,210,0.55)'; ctx.fillRect(u0 + 190 + (i % 4) * 70, -w + 40 + Math.floor(i / 4) * 60, 40, 22); }   // skylights
  ctx.fillStyle = '#9aa0a8'; for (let i = 0; i < 5; i++) ctx.fillRect(u0 + 200 + i * 52, w - 120, 30, 30);    // roof units
  // helipad
  const hx = u1 - 130, hy = w * 0.68;
  ctx.fillStyle = '#6b6f76'; ctx.beginPath(); ctx.arc(hx, hy, 78, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd200'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(hx, hy, 66, 0, 7); ctx.stroke();
  ctx.restore();
  { const p = RT.lotW(u1 - 130, w * 0.68); worldText('H', p.x, p.y, null, 64, '#ffffff', null); }
  ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.a);
  // big red cross on the roof
  const cx = u0 + 320, cy = -w * 0.68;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 70, cy - 70, 140, 140);
  ctx.fillStyle = '#d7263d'; ctx.fillRect(cx - 18, cy - 54, 36, 108); ctx.fillRect(cx - 54, cy - 18, 108, 36);
  // main entrance: glass canopy, a red sign
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(u0 - 46, -100, 50, 214);
  ctx.fillStyle = '#9fd0ea'; ctx.fillRect(u0 - 52, -110, 56, 220);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; for (let i = 0; i < 5; i++) ctx.fillRect(u0 - 52, -110 + i * 44, 56, 3);
  ctx.fillStyle = '#d7263d'; ctx.fillRect(u0 - 58, -60, 8, 120);
  // ambulances on the side
  for (let i = 0; i < 2; i++) {
    ctx.save(); ctx.translate(u0 - 110 + i * 70, w * 0.58 + 120); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#ffffff'; rrect(-40, -19, 80, 38, 6); ctx.fill();
    ctx.fillStyle = '#ffd200'; ctx.fillRect(-40, -19, 80, 6); ctx.fillRect(-40, 13, 80, 6);
    ctx.fillStyle = '#2b9b4b'; ctx.fillRect(-12, -4, 24, 8); ctx.fillRect(-4, -12, 8, 24);
    ctx.fillStyle = '#3a6fd8'; ctx.fillRect(10, -10, 6, 6); ctx.fillStyle = '#d7263d'; ctx.fillRect(10, 4, 6, 6);
    ctx.restore();
  }
  ctx.restore();
  { const p = RT.lotW((u0 + u1) / 2 + 40, -w * 0.15); worldText('SÖDERTÄLJE SJUKHUS', p.x, p.y, L.a - Math.PI / 2, 40, '#2c4a6e', null); }
  { const p = RT.lotW(u0 - 24, 0); worldText('Main entrance', p.x, p.y, L.a - Math.PI / 2, 15, '#ffffff', '#1d3557'); }
}
function drawBtnIcon(x, y, r, b, lit = 1) {
  ctx.fillStyle = `rgba(20,22,28,${0.9 * lit + 0.1})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = BTN[b].col; ctx.globalAlpha = lit; ctx.lineWidth = Math.max(2, r * 0.16);
  const s = r * 0.48;
  ctx.beginPath();
  if (b === 0) { ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); }
  else if (b === 1) ctx.arc(x, y, s, 0, 7);
  else if (b === 2) ctx.rect(x - s * 0.9, y - s * 0.9, s * 1.8, s * 1.8);
  else { ctx.moveTo(x, y - s * 1.05); ctx.lineTo(x + s, y + s * 0.75); ctx.lineTo(x - s, y + s * 0.75); ctx.closePath(); }
  ctx.stroke(); ctx.globalAlpha = 1;
}
function drawNavIcon(icon, x, y) {           // a white arrow like the GPS shows
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const head = (hx, hy, a) => { ctx.save(); ctx.translate(hx, hy); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -9); ctx.lineTo(-5, 9); ctx.closePath(); ctx.fill(); ctx.restore(); };
  const sd = icon.endsWith('left') ? -1 : 1;
  if (icon === 'flag') { ctx.fillRect(-10, -18, 3, 36); ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.moveTo(-7, -18); ctx.lineTo(14, -10); ctx.lineTo(-7, -2); ctx.fill(); }
  else if (icon === 'park') { ctx.font = '900 32px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('P', 0, 12); ctx.textAlign = 'left'; }
  else if (icon === 'uturn') { ctx.beginPath(); ctx.moveTo(8, 16); ctx.lineTo(8, -4); ctx.arc(0, -4, 8, 0, Math.PI, true); ctx.lineTo(-8, 6); ctx.stroke(); head(-8, 8, Math.PI / 2); }
  else if (icon === 'straight') { ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -8); ctx.stroke(); head(0, -12, -Math.PI / 2); }
  else if (icon.startsWith('slight')) { ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, 4); ctx.lineTo(sd * 10, -8); ctx.stroke(); head(sd * 12, -11, -Math.PI / 2 + sd * 0.7); }
  else if (icon.startsWith('sharp')) { ctx.beginPath(); ctx.moveTo(-sd * 6, 18); ctx.lineTo(-sd * 6, -4); ctx.quadraticCurveTo(-sd * 6, -14, sd * 3, -10); ctx.lineTo(sd * 7, 2); ctx.stroke(); head(sd * 8.5, 6, Math.PI / 2 - sd * 0.35); }
  else if (icon.startsWith('ramp') || icon.startsWith('exit')) { ctx.beginPath(); ctx.moveTo(-6, 18); ctx.lineTo(-6, -14); ctx.stroke(); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(-6, 10); ctx.quadraticCurveTo(-6, -2, 9, -8); ctx.stroke(); head(11, -9, -0.4); }
  else { ctx.beginPath(); ctx.moveTo(-sd * 6, 18); ctx.lineTo(-sd * 6, -2); ctx.quadraticCurveTo(-sd * 6, -8, 0, -8); ctx.lineTo(sd * 6, -8); ctx.stroke(); head(sd * 9, -8, sd > 0 ? 0 : Math.PI); }
  ctx.restore();
}
const fmtDist = m => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m >= 100 ? Math.round(m / 50) * 50 + ' m' : Math.max(0, Math.round(m / 10) * 10) + ' m';
function drawDriveHUD() {
  const d = drive, S = RT.S, left = DRIVE_TIME - d.t;
  // coins
  drawCoin(14, 10, time * 2); smallText('× ' + score, 38, 30, 20);
  // timer: orange and blinking under a minute, red under 45 seconds
  if (!d.home) {
    const sec = Math.max(0, Math.ceil(left)), txt = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    const blink = left < 60 && Math.floor(time * (left < 45 ? 4 : 2.5)) % 2 === 0;
    const col = left < 45 ? (blink ? '#ff3b30' : '#ffd0cc') : left < 60 ? (blink ? '#ff9500' : '#ffe0b0') : '#ffffff';
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(VW - 128, 8, 118, 48, 10); ctx.fill();
    bigText(txt, VW - 69, 44, 32, col, left < 60 ? '#3a1500' : '#1b2a5a');
  }
  // the GPS banner
  {
    let man = RT.mans.find(mn => mn.s > d.s + 5) || RT.mans[RT.mans.length - 1], dist = Math.max(0, man.m - d.m), icon = man.icon, text = man.text, top = fmtDist(dist);
    if (d.inLot || d.s > RT.len - 40) { icon = 'park'; top = 'Park'; text = 'in a free spot near the main entrance'; }
    if (d.home) { icon = d.idx < 70 ? 'flag' : 'straight'; top = d.idx < 70 ? 'Stop at home' : fmtDist(Math.max(0, d.m)); text = 'Home: Barrstigen 5, Rönninge'; }
    else if (d.wrongT > 1) { icon = 'uturn'; top = 'Turn around'; text = 'when it is safe'; }
    if (d.home && d.wrongT > 1) { icon = 'uturn'; top = 'Turn around'; text = 'when it is safe'; }
    const bw = 380, bx = VW / 2 - bw / 2, by = 8;
    ctx.fillStyle = '#0f6b42'; rrect(bx, by, bw, 60, 10); ctx.fill();
    ctx.fillStyle = '#0b5534'; rrect(bx, by, 64, 60, 10); ctx.fill(); ctx.fillRect(bx + 50, by, 14, 60);
    drawNavIcon(icon, bx + 32, by + 30);
    smallText(top, bx + 78, by + 28, 22, '#ffffff');
    ctx.font = 'bold 14px "Segoe UI", sans-serif';
    let t2 = text; while (ctx.measureText(t2).width > bw - 90 && t2.length > 4) t2 = t2.slice(0, -2);
    smallText(t2 === text ? text : t2 + '…', bx + 78, by + 50, 14, '#d6f5e3');
    // then...
    const nx = RT.mans[RT.mans.indexOf(man) + 1];
    if (nx && !d.home && !d.inLot && dist < 120 && nx.m - man.m < 300) { ctx.fillStyle = '#0b5534'; rrect(bx, by + 60, 150, 26, 6); ctx.fill(); smallText('Then', bx + 10, by + 78, 13, '#d6f5e3'); drawMini(nx.icon, bx + 70, by + 73); }
  }
  // minimap, north up
  {
    const mm = RT.mini, x0 = VW - 160, y0 = 64;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; rrect(x0, y0, 150, 94, 8); ctx.fill();
    const mp = p => [x0 + 5 + (p.x - mm.x0) * mm.k, y0 + 5 + (p.y - mm.y0) * mm.k];
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); S.forEach((p, i) => { if (i % 4) return; const [x, y] = mp(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
    ctx.strokeStyle = '#4d90fe'; ctx.beginPath(); for (let i = d.idx; d.home ? i >= 0 : i < S.length; i += d.home ? -4 : 4) { const [x, y] = mp(S[i]); i === d.idx ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
    if (d.home) { const [hx0, hy0] = mp(S[0]); ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.moveTo(hx0 - 5, hy0); ctx.lineTo(hx0, hy0 - 5); ctx.lineTo(hx0 + 5, hy0); ctx.fill(); ctx.fillRect(hx0 - 4, hy0, 8, 5); }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    const [hx, hy] = mp(S[S.length - 1]); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(hx - 4, hy - 4, 8, 8); ctx.fillStyle = '#fff'; ctx.fillRect(hx - 1, hy - 3, 2, 6); ctx.fillRect(hx - 3, hy - 1, 6, 2);
    const [cx, cy] = mp(d); ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.arc(cx, cy, 4 + Math.sin(time * 6), 0, 7); ctx.fill();
  }
  // speed, limit, street
  {
    const kind = d.inLot ? 'lot' : S[d.idx].kind, kmh = Math.round(Math.abs(d.v) * KMH), lim = DRIVE_LIMIT[kind];
    const name = d.inLot ? 'Södertälje sjukhus' : S[d.idx].leg.name;
    ctx.font = 'bold 15px "Segoe UI", sans-serif'; const nw = ctx.measureText(name).width;
    const w = 150 + nw, x = VW / 2 - w / 2, y = VH - 44;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(x, y, w, 34, 17); ctx.fill();
    smallText(kmh + ' km/h', x + 52, y + 23, 16, '#ffffff', 'center');
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + 108, y + 17, 13, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d7263d'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x + 108, y + 17, 11.5, 0, 7); ctx.stroke();
    ctx.fillStyle = '#111'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(lim), x + 108, y + 21); ctx.textAlign = 'left';
    smallText(name, x + 130, y + 23, 15, '#ffffff');
  }
  // who does what
  const help = d.phase === 'ready' || d.t < 12 ? 1 : 0.35;
  {
    ctx.globalAlpha = help; ctx.fillStyle = 'rgba(0,0,0,0.4)'; rrect(8, VH - 92, 190, 84, 8); ctx.fill();
    smallText(NAMES[0] + ' drives', 18, VH - 72, 14, '#ffd27a');
    smallText('R2 gas · L2 brake / reverse', 18, VH - 54, 12);
    smallText('stick or d-pad: steer', 18, VH - 38, 12);
    smallText('keys: W gas · S brake · A / D', 18, VH - 20, 11, 'rgba(255,255,255,0.7)');
    ctx.globalAlpha = 1;
    const x0 = VW - 198;
    if (d.home) { ctx.globalAlpha = 1; drawRockMeter(VW - 76, VH - 82, d, NAMES[1] + ': rock minivän'); drawSleepBar(8, 64, d.calm, 'Minivän sleeping'); }
    else {
    ctx.globalAlpha = d.cramp ? 1 : help; ctx.fillStyle = 'rgba(0,0,0,0.4)'; rrect(x0, VH - 92, 190, 84, 8); ctx.fill();
    smallText(NAMES[1] + ': cramps!', x0 + 10, VH - 72, 14, '#ffd27a');
    smallText('hammer the button shown', x0 + 10, VH - 54, 12);
    for (let b = 0; b < 4; b++) { drawBtnIcon(x0 + 26 + b * 44, VH - 30, 12, b, d.cramp && d.cramp.btn === b ? 1 : 0.55); smallText(BTN_KEY[b], x0 + 42 + b * 44, VH - 18, 10, 'rgba(255,255,255,0.7)'); }
    }
    ctx.globalAlpha = 1;
  }
  // the cramp prompt, above the car (visible even when the view is nearly black)
  if (d.cramp) {
    const cx = VW / 2, cy = VH * CAR_Y - 112, pulse = 1 + Math.sin(time * 10) * 0.07, sh = d.wrongFlash > 0 ? Math.sin(time * 80) * 6 : 0;
    bigText(DCFG.crampText, cx, cy - 46, 26, '#ffd0d6', '#5a0012');
    smallText(NAMES[1] + ', keep pressing!', cx, cy - 24, 14, '#ffffff', 'center');
    const cr = d.cramp, hk = 1 + cr.hitT * 1.6;
    ctx.save(); ctx.translate(cx + sh, cy + 14); ctx.scale(pulse * hk, pulse * hk); drawBtnIcon(0, 0, 26, cr.btn); ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx + sh, cy + 14, 33, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#ffd0d6'; ctx.beginPath(); ctx.arc(cx + sh, cy + 14, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - clamp(cr.t / cr.len, 0, 1))); ctx.stroke();   // how long the cramp still lasts
    smallText('(key ' + BTN_KEY[d.cramp.btn] + ')', cx, cy + 62, 11, 'rgba(255,255,255,0.65)', 'center');
  }
  // messages
  if (d.wrongT > 1) bigText('Wrong way!', VW / 2, VH * 0.4, 30, '#ff7a7a', '#3a0000');
  if (d.near && d.phase === 'go') {
    const n = d.near, msg = n.posOk && n.angOk ? (Math.abs(d.v) < 30 ? 'Perfect – hold it…' : 'Stop here!') : !n.angOk ? 'Straighten up in the bay' : 'Pull right into the bay';
    smallText(msg, VW / 2, VH - 58, 16, n.posOk && n.angOk ? '#9dff9a' : '#ffd27a', 'center');
  } else if (d.inLot && d.phase === 'go' && !d.home) smallText('Park in one of the green bays', VW / 2, VH - 58, 15, '#ffd27a', 'center');
  if (d.assist && d.phase === 'go' && !d.inLot) smallText("Time's up – the car helps you along", VW / 2, 96, 13, '#ffb3a8', 'center');
  if (d.phase === 'ready') {
    const n = 3 - Math.floor(d.pt), ph = d.pt % 1, s = 1 + 0.6 * Math.max(0, 1 - ph * 5);
    ctx.save(); ctx.translate(VW / 2, VH * 0.42); ctx.scale(s, s); bigText(String(n), 0, 20, 64, '#fff', '#333'); ctx.restore();
    smallText(d.home ? 'Home to Rönninge · drive gently, minivän is asleep' : 'To Södertälje sjukhus · about 12 km', VW / 2, VH * 0.42 + 54, 15, '#ffffff', 'center');
  } else if (d.t < 0.8 && d.phase === 'go') { ctx.globalAlpha = 1 - d.t / 0.8; bigText('GO!', VW / 2, VH * 0.42 + 20, 64, '#9dff9a', '#14401f'); ctx.globalAlpha = 1; }
  // pops
  for (const q of d.pops) {
    const a = clamp(Math.min(q.t / 0.15, (1.6 - q.t) / 0.4), 0, 1), y = VH * CAR_Y - 60 - q.t * 40;
    ctx.globalAlpha = a;
    if (q.big) bigText(q.text, VW / 2, y - 30, 26, q.col, '#222'); else smallText(q.text, VW / 2 + 24, y, 18, q.col, 'center');
    ctx.globalAlpha = 1;
  }
}
function drawMini(icon, x, y) { ctx.save(); ctx.translate(x, y); ctx.scale(0.45, 0.45); drawNavIcon(icon, 0, 0); ctx.restore(); }

// ======================================================= AT HOME WITH MINIVÄN
// After the hospital: the drive home (in the drive code above, "home" mode), then
// four little scenes of their own: the first night, nappy time, the first walk with
// the pram, and sailing to Ekholmen again, all three of you. Nothing here hints at
// pink or blue: the baby things are cream, yellow, mint and orange.
let scene = null;
const ROCK = 1.3;                  // one swing of the rocking rhythm, there and back (s)
const NIGHT_FLOOR = 372, NURSERY_GY = 372;

// a character in a scene: walks with the player's controls, can jump
function scChar(i, x, gy) { return { i, x, y: gy, gy, vx: 0, vy: 0, face: 1, ground: true, anim: 0, stun: 0, hold: null, cheer: false }; }
function scMove(c, dt, minX, maxX, o = {}) {
  const I = inp[c.i], speed = o.speed || 200;
  c.stun = Math.max(0, c.stun - dt);
  const dir = c.stun > 0 || o.frozen ? 0 : (I.right ? 1 : 0) - (I.left ? 1 : 0);
  c.vx = dir * speed; if (dir) c.face = dir;
  if (o.jump !== false && I.jumpP && c.ground && c.stun <= 0 && !o.frozen) { c.vy = -560; c.ground = false; SFX.jump(); }
  c.vy += 1500 * dt; c.y += c.vy * dt;
  if (c.y >= c.gy) { c.y = c.gy; c.vy = 0; c.ground = true; }
  c.x = clamp(c.x + c.vx * dt, minX, maxX);
  c.anim += Math.abs(c.vx) * dt / 18;
}
function scDraw(c, ox = 0, extra) {
  const S = sprites[c.i];
  let f = 0;
  if (!c.ground) f = 4; else if (Math.abs(c.vx) > 15) f = [1, 2, 3, 2][Math.floor(c.anim) % 4]; else if (c.cheer) f = Math.floor(time * 3 + c.i) % 2 ? 5 : 0;
  ctx.save(); ctx.translate(Math.round(c.x - ox), Math.round(c.y)); if (c.face < 0) ctx.scale(-1, 1);
  if (c.stun > 0) ctx.rotate(Math.sin(time * 30) * 0.07);
  if (S.ok) { const fw = S.base.width / 6; ctx.drawImage(S.base, f * fw, 0, fw, S.base.height, -16, -48, 32, 48); }
  else { ctx.fillStyle = c.i ? '#a066ff' : '#ffaa22'; ctx.fillRect(-12, -44, 24, 44); }
  if (worn.cap === c.i) drawCap(1, -42, 1);
  if (extra) extra();
  ctx.restore();
}
// rocking: press ← when the swing is at the left end, → at the right end
function rockInput(o, I) {
  const ph = (o.rockT % ROCK) / ROCK;
  const press = I.left && !o.pl ? -1 : I.right && !o.pr ? 1 : 0;
  o.pl = I.left; o.pr = I.right;
  if (!press) return 0;
  const want = press > 0 ? 0.25 : 0.75, err = Math.abs(((ph - want + 1.5) % 1) - 0.5);
  if (err < 0.11) { o.rockOk = 0.3; tone(press > 0 ? 659 : 587, 0.14, 'triangle', 0.03); return 1; }
  o.rockBad = 0.3; return -1;
}
function drawRockMeter(x, y, o, label) {             // a little pendulum showing the rhythm
  const ph = (o.rockT % ROCK) / ROCK, a = Math.sin(ph * Math.PI * 2) * 0.95;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(x - 70, y - 14, 140, 66, 10); ctx.fill();
  if (label) smallText(label, x, y + 2, 12, '#ffd27a', 'center');
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y + 6, 36, Math.PI / 2 - 1, Math.PI / 2 + 1); ctx.stroke();
  for (const sd of [-1, 1]) { ctx.fillStyle = (o.rockOk || 0) > 0 ? '#9dff9a' : 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(x + Math.sin(sd * 0.95) * 36, y + 6 + Math.cos(0.95) * 36, 4, 0, 7); ctx.fill(); }
  smallText('←', x - 54, y + 44, 12, '#fff', 'center'); smallText('→', x + 54, y + 44, 12, '#fff', 'center');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + Math.sin(a) * 36, y + 6 + Math.cos(a) * 36); ctx.stroke();
  ctx.fillStyle = (o.rockBad || 0) > 0 ? '#ff8a8a' : '#ffe14a'; ctx.beginPath(); ctx.arc(x + Math.sin(a) * 36, y + 6 + Math.cos(a) * 36, 6, 0, 7); ctx.fill();
}
function drawSleepBar(x, y, v, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(x, y, 170, 34, 8); ctx.fill();
  smallText(label, x + 10, y + 14, 12, '#ffffff');
  ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 10, y + 20, 150, 7);
  ctx.fillStyle = v > 0.5 ? '#9ed49a' : v > 0.25 ? '#ffd95a' : '#ff8a6a'; ctx.fillRect(x + 10, y + 20, 150 * clamp(v, 0, 1), 7);
}
function scPop(text, x, y, col = '#ffffff') { scene.pops.push({ text, x, y, col, t: 0 }); }
function drawScPops(ox = 0) {
  for (const q of scene.pops) {
    ctx.globalAlpha = clamp(Math.min(q.t / 0.15, (1.8 - q.t) / 0.4), 0, 1);
    bigText(q.text, q.x - ox, q.y - q.t * 30, 20, q.col, '#222');
    ctx.globalAlpha = 1;
  }
}
// baby things (no pink, no blue)
function drawThing(kind, x, y, k = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (kind === 'dummy') {
    ctx.fillStyle = '#ffd95a'; ctx.beginPath(); ctx.ellipse(0, -6, 8, 5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f2b05a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -12, 4, 0, 7); ctx.stroke();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(0, -2, 3, 0, 7); ctx.fill();
  } else if (kind === 'bottle') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-5, -20, 10, 20); ctx.fillStyle = '#fff6dc'; ctx.fillRect(-5, -11, 10, 11);
    ctx.fillStyle = '#7fc8a9'; ctx.fillRect(-6, -24, 12, 5); ctx.fillStyle = '#f2d6a8'; ctx.beginPath(); ctx.ellipse(0, -26, 3, 3.5, 0, 0, 7); ctx.fill();
  } else if (kind === 'mobile') {
    ctx.strokeStyle = '#c9a06a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -20); ctx.lineTo(12, -20); ctx.moveTo(0, -26); ctx.lineTo(0, -20); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); for (const dx of [-10, 0, 10]) { ctx.moveTo(dx, -20); ctx.lineTo(dx, -10); } ctx.stroke();
    ctx.fillStyle = '#ffd95a'; ctx.beginPath(); ctx.arc(-10, -7, 4, 0.6, 5.7); ctx.fill();                  // moon
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-1, -7, 3, 0, 7); ctx.arc(2, -8, 3, 0, 7); ctx.fill();   // cloud
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(10, -13); ctx.lineTo(10, -5); ctx.lineTo(15, -5); ctx.fill(); ctx.fillStyle = '#c0392b'; ctx.fillRect(7, -5, 9, 2);   // a little Courage
  } else if (kind === 'wipes') {
    ctx.fillStyle = '#7fc8a9'; rrect(-10, -12, 20, 12, 3); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-5, -12, 10, 3);
  } else if (kind === 'cream') {
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(6, -8); ctx.lineTo(6, 0); ctx.lineTo(-10, -1); ctx.fill();
    ctx.fillStyle = '#f2b05a'; ctx.fillRect(6, -7, 5, 6);
  } else if (kind === 'vest') {
    ctx.fillStyle = '#cfe8d8'; ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(-12, -10); ctx.lineTo(-9, -6); ctx.lineTo(-6, -8); ctx.lineTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(6, -8); ctx.lineTo(9, -6); ctx.lineTo(12, -10); ctx.lineTo(6, -14); ctx.lineTo(2, -12); ctx.lineTo(-2, -12); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -10, 2, 2); ctx.fillRect(-1, -6, 2, 2);
  } else if (kind === 'nappy') {
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(11, -12); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.fill();
    ctx.fillStyle = '#ffd95a'; ctx.fillRect(-12, -12, 4, 3); ctx.fillRect(8, -12, 4, 3);
  }
  ctx.restore();
}
const THING_NAME = { dummy: 'the dummy', bottle: 'the bottle', mobile: 'the mobile', wipes: 'wipes', cream: 'cream', nappy: 'a nappy', vest: 'a clean vest' };
function updateScene(dt) {
  const sc = scene;
  for (const q of sc.pops) q.t += dt;
  sc.pops = sc.pops.filter(q => q.t < 1.8);
  if (fade) return;                                    // nothing moves while the screen fades
  sc.t += dt;
  if (sc.kind === 'night') updateNight(dt);
  else if (sc.kind === 'nappy') updateNappy(dt);
  else if (sc.kind === 'pram') updatePram(dt);
}
function drawScene() {
  if (scene.kind === 'night') drawNightScene();
  else if (scene.kind === 'nappy') drawNappy();
  else if (scene.kind === 'pram') drawPram();
  drawParticles();
}
function leaveDrive() { engineStop(); drive = null; inHosp = false; hospEnd = null; nurses = null; particles.length = 0; capCur = null; capQueue = []; }

// ---------------------------------------------------------------- 1. the drive home
function startDriveHome() {
  leaveDrive();
  startDrive();
  const d = drive, S = RT.S, i0 = S.length - 6, p = S[i0];
  Object.assign(d, { x: p.x, y: p.y, h: p.h + Math.PI, idx: i0, s: p.s, m: p.m, home: true, calm: 1, wakes: 0, lights: [], rockT: 0, pl: false, pr: false, rockOk: 0, rockBad: 0, goodRocks: 0, bumped: false });
  d.cam.x = p.x; d.cam.y = p.y; d.cam.a = d.h;
}
function updateHomeCalm(d, dt, go, steer, brake) {
  d.rockOk = Math.max(0, d.rockOk - dt); d.rockBad = Math.max(0, d.rockBad - dt);
  if (!go) return;
  d.rockT += dt;
  // sharp turns, hard braking, speeding and bumps all disturb the sleeper
  const yaw = steer * 2.7 * clamp(Math.abs(d.v) / 80, 0, 1) / (1 + Math.abs(d.v) / 620), lat = Math.abs(d.v * yaw);
  const kind = d.inLot ? 'lot' : RT.S[d.idx].kind;
  let jolt = Math.max(0, lat - 420) / 500;
  if (brake > 0.6 && d.v > 160) jolt += 0.5;
  if (Math.abs(d.v) * KMH > DRIVE_LIMIT[kind] * 1.15) jolt += 0.15;
  d.calm -= (0.02 + jolt * 0.35) * dt;
  if (d.bumped) { d.bumped = false; d.calm -= 0.25; drivePop('Bump!', '#ffd27a'); }
  const r = rockInput(d, inp[1]);
  if (r > 0) { d.calm = Math.min(1, d.calm + 0.06); d.goodRocks++; } else if (r < 0) d.calm -= 0.015;
  if (d.calm <= 0) { d.wakes++; d.calm = 0.55; babyCry(); drivePop('Waaah!', '#fff3c4', true); d.shake = 0.2; }
  // home: stop in front of Barrstigen 5
  if (d.idx <= 40 && Math.abs(d.v) < 70) {             // anywhere on the street in front of the house
    d.parkT += dt;
    if (d.parkT > 0.4) { d.phase = 'parked'; d.endT = 0; d.v = 0; SFX.fanfare(); drivePop(d.wakes ? 'Home!' : 'Home, still asleep!', '#9dff9a', true); }
  } else d.parkT = 0;
}

// ---------------------------------------------------------------- 2. the first night
const NIGHT_SPOTS = [[96, NIGHT_FLOOR], [64, 236], [258, NIGHT_FLOOR], [322, 262], [446, 306], [492, NIGHT_FLOOR]];
const NIGHT_NEEDS = ['dummy', 'bottle', 'mobile', 'dummy'];
const NIGHT_NAP = 5.5;               // seconds of sleep between wake-ups
const CRIB_X = 612;
function startNight() {
  leaveDrive();
  state = 'scene';
  scene = { kind: 'night', t: 0, pops: [], b: scChar(0, 210, NIGHT_FLOOR), n: scChar(1, 700, NIGHT_FLOOR), wake: 0, awake: false, need: null, fuss: 0, slept: 0,
    items: [], rockT: 0, pl: false, pr: false, rockOk: 0, rockBad: 0, mobile: false, cries: 0, done: false, endT: 0, wrongT: 0, swing: 0 };
  scene.n.face = -1;
  showCard('The first night', 'Shh… minivän is asleep', 4);
}
function nightWake(sc) {
  sc.awake = true; sc.need = NIGHT_NEEDS[sc.wake]; sc.fuss = 0.15;
  const spots = NIGHT_SPOTS.map((s, i) => i).sort(() => Math.random() - 0.5);
  const kinds = ['dummy', 'bottle', 'mobile'].filter(k => k !== sc.need && !(k === 'mobile' && sc.mobile));
  sc.items = [{ kind: sc.need, x: NIGHT_SPOTS[spots[0]][0], y: NIGHT_SPOTS[spots[0]][1] }]
    .concat(kinds.map((k, j) => ({ kind: k, x: NIGHT_SPOTS[spots[j + 1]][0], y: NIGHT_SPOTS[spots[j + 1]][1] })));
  tone(520, 0.4, 'sawtooth', 0.02, 440); scPop('Waaah!', CRIB_X, 250, '#fff3c4');
}
function updateNight(dt) {
  const sc = scene, b = sc.b, n = sc.n;
  sc.rockOk = Math.max(0, sc.rockOk - dt); sc.rockBad = Math.max(0, sc.rockBad - dt); sc.wrongT -= dt;
  if (sc.done) {
    sc.endT += dt; b.cheer = n.cheer = true;
    if (sc.endT > 5 && !fade) startFade(startNappy, 'Nappy time!', null, 1.6);
    return;
  }
  scMove(b, dt, 28, 540);
  n.vx = 0; n.vy = 0;                                   // Nika stays at the crib and rocks it
  sc.rockT += dt;
  const r = rockInput(sc, inp[1]);
  if (r) sc.swing = 1;
  sc.swing = Math.max(0, sc.swing - dt * 0.8);
  if (!sc.awake) {
    sc.slept += dt;
    if (sc.wake >= NIGHT_NEEDS.length && sc.slept >= NIGHT_NAP * (NIGHT_NEEDS.length + 1)) { sc.done = true; SFX.fanfare(); return; }
    if (sc.wake < NIGHT_NEEDS.length && sc.slept >= NIGHT_NAP * (sc.wake + 1)) nightWake(sc);
    return;
  }
  // awake: Nika's rocking keeps it from turning into a big cry; Botond finds what is needed
  if (r > 0) sc.fuss = Math.max(0, sc.fuss - 0.08); else if (r < 0) sc.fuss += 0.02;
  sc.fuss += 0.07 * dt;
  if (sc.fuss >= 1) { sc.cries++; sc.fuss = 0.55; babyCry(); scPop('WAAAH!', CRIB_X, 240, '#ffd27a'); shake = 0.25; }
  for (const it of sc.items) {
    if (it.taken || b.hold || Math.abs(b.x - it.x) > 22 || b.y - 70 > it.y || b.y < it.y - 70) continue;
    if (it.kind === sc.need) { it.taken = true; b.hold = it.kind; SFX.coin(); scPop('Found it!', b.x, b.y - 70, '#9dff9a'); }
    else if (sc.wrongT <= 0) { sc.wrongT = 1.2; scPop('Not ' + THING_NAME[it.kind] + '…', b.x, b.y - 70, '#ffd0a0'); }
  }
  if (b.hold && b.x >= 520) {                           // to the crib
    if (b.hold === 'mobile') { sc.mobile = true; SFX.lullaby(); }
    else tone(784, 0.2, 'triangle', 0.04);
    b.hold = null; sc.awake = false; sc.need = null; sc.items = []; sc.wake++; sc.fuss = 0;
    scPop('Zzz…', CRIB_X, 250, '#ffffff');
  }
}
function nightClock(sc) { return 22 + 8 * clamp(sc.slept / (NIGHT_NAP * (NIGHT_NEEDS.length + 1)), 0, 1); }
let darkCan = null;
function drawNightScene() {
  const sc = scene, b = sc.b, n = sc.n, fy = NIGHT_FLOOR, dawn = sc.done ? clamp(sc.endT / 2.5, 0, 1) : clamp((nightClock(sc) - 29.4) / 0.6, 0, 1);
  // the room
  ctx.fillStyle = '#8fa39a'; ctx.fillRect(0, 0, VW, fy);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; for (let x = 0; x < VW; x += 28) ctx.fillRect(x, 0, 14, fy);
  ctx.fillStyle = '#8a6a4c'; ctx.fillRect(0, fy, VW, VH - fy); ctx.fillStyle = '#7a5c40'; for (let x = 0; x < VW; x += 64) ctx.fillRect(x, fy, 2, VH - fy);
  // window: night, then sunrise
  const wx = 24, wy = 120, ww = 96, wh = 110;
  const sg = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sg.addColorStop(0, dawn > 0 ? `rgb(${lerp(20, 255, dawn) | 0},${lerp(28, 196, dawn) | 0},${lerp(60, 130, dawn) | 0})` : '#141c3c');
  sg.addColorStop(1, dawn > 0 ? `rgb(255,${lerp(60, 230, dawn) | 0},${lerp(90, 170, dawn) | 0})` : '#2a3a6a');
  ctx.fillStyle = '#f4efe6'; ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12); ctx.fillStyle = sg; ctx.fillRect(wx, wy, ww, wh);
  if (dawn < 1) { ctx.globalAlpha = 1 - dawn; ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(wx + 70, wy + 30, 11, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff'; for (let i = 0; i < 9; i++) ctx.fillRect(wx + hash(i, 3) * ww, wy + hash(i, 5) * wh * 0.7, 2, 2); ctx.globalAlpha = 1; }
  else { ctx.fillStyle = '#ffd95a'; ctx.beginPath(); ctx.arc(wx + 40, wy + wh - 10, 16, Math.PI, 0); ctx.fill(); }
  ctx.fillStyle = '#f4efe6'; ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh); ctx.fillRect(wx - 10, wy + wh + 4, ww + 20, 8);   // windowsill
  // their bed, the toy box, the shelf, the dresser, the rug
  ctx.fillStyle = '#5e4632'; ctx.fillRect(30, fy - 64, 10, 64); ctx.fillRect(196, fy - 40, 8, 40);
  ctx.fillStyle = '#efe9df'; ctx.fillRect(36, fy - 52, 168, 20); ctx.fillStyle = '#7d8a77'; ctx.fillRect(90, fy - 56, 114, 22);
  ctx.fillStyle = '#f7f3ea'; ctx.fillRect(42, fy - 62, 40, 12);
  ctx.fillStyle = '#4a3828'; ctx.fillRect(36, fy - 32, 168, 6);
  ctx.fillStyle = '#c9a06a'; ctx.fillRect(228, fy - 44, 62, 44); ctx.fillStyle = '#b08a58'; ctx.fillRect(228, fy - 44, 62, 6);
  ctx.fillStyle = '#5e4632'; ctx.fillRect(296, 262, 56, 6); ctx.fillRect(300, 268, 3, 8); ctx.fillRect(345, 268, 3, 8);
  ctx.fillStyle = '#d8cbb4'; ctx.fillRect(420, 312, 64, fy - 312); ctx.fillStyle = '#c4b59a'; ctx.fillRect(424, 330, 56, 2); ctx.fillRect(424, 350, 56, 2);
  ctx.fillStyle = '#d9c9a0'; ctx.beginPath(); ctx.ellipse(500, fy + 6, 52, 7, 0, 0, 7); ctx.fill();
  // the crib, rocking
  const sw = Math.sin(((sc.rockT % ROCK) / ROCK) * Math.PI * 2) * 0.05 * sc.swing;
  ctx.save(); ctx.translate(CRIB_X, fy); ctx.rotate(sw);
  ctx.fillStyle = '#f4efe6'; ctx.fillRect(-52, -78, 104, 6); ctx.fillRect(-52, -18, 104, 6);
  for (let x = -50; x <= 48; x += 11) ctx.fillRect(x, -78, 4, 66);
  ctx.fillRect(-56, -96, 6, 96); ctx.fillRect(50, -96, 6, 96);
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.ellipse(4, -30, 22, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7d9c4'; ctx.beginPath(); ctx.arc(-18, -32, 6, 0, 7); ctx.fill();
  if (!sc.awake) { ctx.fillStyle = '#5a4030'; ctx.fillRect(-20, -32, 3, 1); ctx.fillRect(-15, -32, 3, 1); }
  else { ctx.fillStyle = '#5a4030'; ctx.beginPath(); ctx.arc(-17, -30, 1.6, 0, 7); ctx.fill(); }
  ctx.restore();
  if (sc.mobile) {                                      // the mobile over the crib, turning
    ctx.strokeStyle = '#f4efe6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(CRIB_X + 52, fy - 96); ctx.lineTo(CRIB_X + 52, fy - 150); ctx.lineTo(CRIB_X, fy - 150); ctx.stroke();
    ctx.save(); ctx.translate(CRIB_X, fy - 124); ctx.scale(Math.cos(time * 0.8) * 0.4 + 0.8, 1); drawThing('mobile', 0, 0, 1.6); ctx.restore();
  }
  for (const it of sc.items) if (!it.taken) drawThing(it.kind, it.x, it.y, 1.1);
  scDraw(n);
  scDraw(b, 0, () => { if (b.hold) drawThing(b.hold, 10, -22, 0.9); ctx.fillStyle = '#3a3d44'; ctx.fillRect(8, -28, 10, 4); ctx.fillStyle = '#fff6c8'; ctx.fillRect(17, -29, 3, 6); });
  // the dark, with Botond's torch, the moon and the little night light
  if (dawn < 1) {
    if (!darkCan) { darkCan = document.createElement('canvas'); darkCan.width = VW; darkCan.height = VH; }
    const dc = darkCan.getContext('2d');
    if (dc && dc.createRadialGradient) {
      dc.globalCompositeOperation = 'source-over'; dc.clearRect(0, 0, VW, VH);
      dc.fillStyle = `rgba(6,8,22,${0.93 * (1 - dawn)})`; dc.fillRect(0, 0, VW, VH);
      dc.globalCompositeOperation = 'destination-out';
      const hole = (x, y, r, a) => { const g = dc.createRadialGradient(x, y, r * 0.2, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); dc.fillStyle = g; dc.fillRect(x - r, y - r, r * 2, r * 2); };
      hole(b.x + b.face * 70, b.y - 26, 105, 1); hole(b.x, b.y - 26, 46, 0.8);
      hole(CRIB_X + 40, fy - 40, 110, 0.55); hole(wx + ww / 2, wy + wh / 2, 80, 0.5);
      dc.globalCompositeOperation = 'source-over';
      ctx.drawImage(darkCan, 0, 0);
    }
    ctx.fillStyle = 'rgba(255,240,190,0.07)'; ctx.beginPath(); ctx.moveTo(b.x + b.face * 18, b.y - 27); ctx.lineTo(b.x + b.face * 170, b.y - 90); ctx.lineTo(b.x + b.face * 170, b.y + 30); ctx.fill();
  }
  // what minivän needs, and how upset it is
  if (sc.awake) {
    const bx = CRIB_X - 10, by = fy - 150 + Math.sin(time * 3) * 3;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(bx, by, 30, 22, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 6, by + 28, 5, 0, 7); ctx.arc(bx + 12, by + 38, 3, 0, 7); ctx.fill();
    drawThing(sc.need, bx, by + 12, 1.3);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(CRIB_X - 50, fy - 196, 100, 8);
    ctx.fillStyle = sc.fuss > 0.7 ? '#ff8a6a' : '#ffd95a'; ctx.fillRect(CRIB_X - 50, fy - 196, 100 * clamp(sc.fuss, 0, 1), 8);
  }
  drawScPops();
  // the clock and who does what
  const h = nightClock(sc) % 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; rrect(VW - 128, 8, 118, 48, 10); ctx.fill();
  bigText(String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), VW - 69, 44, 30, '#fff6c8', '#1b2a5a');
  if (!sc.done) {
    const help = sc.t < 14 || sc.awake ? 1 : 0.4;
    ctx.globalAlpha = help;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(8, 8, 300, 46, 8); ctx.fill();
    smallText(NAMES[0] + ': find it by torchlight, bring it to the crib', 18, 27, 12, '#ffd27a');
    smallText('A / D walk · W jump (some things are up high)', 18, 44, 11);
    ctx.globalAlpha = 1;
    drawRockMeter(VW - 76, 96, sc, NAMES[1] + ': rock the crib');
  }
  if (sc.done) {
    const a = clamp((sc.endT - 0.5) / 0.8, 0, 1);
    ctx.globalAlpha = a; bigText('Good morning!', VW / 2, 90, 40, '#ffffff', '#7a4a20');
    smallText(sc.cries ? `You made it through the night (${sc.cries} big cr${sc.cries > 1 ? 'ies' : 'y'})` : 'Minivän slept like a dream', VW / 2, 124, 16, '#ffffff', 'center');
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- 3. nappy time
const NAPPY_BINS = [['wipes', 66], ['cream', 126], ['nappy', 186], ['vest', 246]];
const NAPPY_COUNTER = 372, NAPPY_TABLE = 612, NAPPY_TIME = 60, NAPPY_GOAL = 3, TICKET_TIME = 20;
// like a kitchen game: every change is a new order ticket – three random things, in a random order
function nappyTicket() {
  const items = NAPPY_BINS.map(b => b[0]).sort(() => Math.random() - 0.5).slice(0, 3);
  return { items, left: TICKET_TIME };
}
function startNappy() {
  state = 'scene'; particles.length = 0; capCur = null;
  scene = { kind: 'nappy', t: 0, pops: [], b: scChar(0, 160, NURSERY_GY), n: scChar(1, 560, NURSERY_GY), counter: null, step: 0, changes: 0, left: NAPPY_TIME, order: nappyTicket(), next: nappyTicket(), quick: 0, missed: 0,
    fT: 5, warn: 0, spray: 0, spot: 0, done: false, endT: 0, splashes: 0 };
  scene.n.face = -1;
  showCard('Nappy time!', 'Follow the order ticket – it changes every time', 4);
}
function updateNappy(dt) {
  const sc = scene, b = sc.b, n = sc.n;
  if (sc.done) { sc.endT += dt; b.cheer = n.cheer = true; if (sc.endT > 4.5 && !fade) startFade(startPram, 'Summer', 'Your first walk together', 2); return; }
  sc.left -= dt;
  if (sc.left <= 0 || sc.changes >= 5) { sc.done = true; SFX.fanfare(); return; }
  sc.order.left -= dt;
  const nextTicket = () => { sc.order = sc.next; sc.next = nappyTicket(); sc.step = 0; sc.warn = 0; sc.spray = 0; sc.fT = rnd(4, 6); };
  if (sc.order.left <= 0) { sc.missed++; scPop('Too slow – next one!', NAPPY_TABLE, 270, '#ffb0a0'); tone(196, 0.3, 'square', 0.05, 150); nextTicket(); }
  scMove(b, dt, 30, 330, { jump: false }); scMove(n, dt, 412, 740, { jump: false });
  // Botond: the shelves and the counter
  if (inp[0].jumpP) {
    const bin = NAPPY_BINS.find(([, x]) => Math.abs(b.x - x) < 30);
    if (bin) { b.hold = bin[0]; SFX.push(); }
    else if (b.x > 296 && b.hold) {
      if (!sc.counter) { sc.counter = b.hold; b.hold = null; SFX.push(); } else scPop('Full!', NAPPY_COUNTER, 300, '#ffd0a0');
    }
  }
  // Nika: the counter and the changing table
  if (inp[1].jumpP) {
    if (n.x < 444 && sc.counter && !n.hold) { n.hold = sc.counter; sc.counter = null; SFX.push(); }
    else if (Math.abs(n.x - NAPPY_TABLE) < 56 && n.hold) {
      const want = sc.order.items[sc.step];
      if (n.hold === want) {
        sc.step++; SFX.coin(); n.hold = null;
        if (sc.step === sc.order.items.length) {
          sc.changes++;
          const fast = sc.order.left > TICKET_TIME / 2; if (fast) sc.quick++;
          scPop(fast ? 'Quick! All fresh!' : 'All fresh!', NAPPY_TABLE, 270, '#9dff9a'); tone(1047, 0.2, 'triangle', 0.05, null, 0.1);
          nextTicket();
        }
      } else { const w = THING_NAME[want]; scPop(w[0].toUpperCase() + w.slice(1) + ' next!', NAPPY_TABLE, 270, '#ffd0a0'); n.hold = null; tone(150, 0.15, 'square', 0.05); }
    }
  }
  // the surprise fountain: only while the nappy is off
  if (sc.step > 0 && !sc.warn && !sc.spray) {
    sc.fT -= dt;
    if (sc.fT <= 0) { sc.warn = 1.1; sc.spot = rnd(440, 720); tone(880, 0.1, 'triangle', 0.04); tone(1175, 0.12, 'triangle', 0.04, null, 0.12); }
  }
  if (sc.warn) {
    sc.warn = Math.max(0, sc.warn - dt);
    if (sc.warn === 0) { sc.spray = 0.8; noise(0.6, 0.05, 0, false, 2500); }
  } else if (sc.spray) {
    const k = 1 - sc.spray / 0.8;
    for (let i = 0; i < 3; i++) particles.push({ x: NAPPY_TABLE - 4, y: NURSERY_GY - 70, vx: (sc.spot - NAPPY_TABLE) * rnd(0.85, 1.1), vy: -rnd(330, 380), g: 760, life: 1.0, size: 3, spark: '#fff6b0', rot: 0, vr: 0 });
    if (k > 0.6 && Math.abs(n.x - sc.spot) < 34 && n.stun <= 0) { n.stun = 1.2; sc.splashes++; scPop('Splash!', n.x, n.y - 70, '#fff6b0'); tone(200, 0.3, 'triangle', 0.06, 120); }
    sc.spray = Math.max(0, sc.spray - dt);
    if (!sc.spray) sc.fT = rnd(4, 7);
  }
}
function drawBabyOnTable(x, y, step, used = []) {
  ctx.fillStyle = '#ffd95a'; ctx.fillRect(x - 46, y, 92, 6);                             // changing mat
  ctx.fillStyle = used.includes('vest') ? '#cfe8d8' : '#fff3c4'; ctx.fillRect(x - 30, y - 12, 34, 12);   // vest (a clean mint one once it's changed)
  ctx.fillStyle = '#f7d9c4'; ctx.beginPath(); ctx.arc(x - 38, y - 7, 8, 0, 7); ctx.fill();  // head
  ctx.fillStyle = '#5a4030'; ctx.fillRect(x - 41, y - 9, 2, 2); ctx.fillRect(x - 36, y - 9, 2, 2);
  ctx.fillStyle = '#f7d9c4'; ctx.fillRect(x + 4, y - 11, 12, 10);                           // bottom
  ctx.save(); ctx.translate(x + 16, y - 6); ctx.rotate(-0.9 + Math.sin(time * 6) * 0.25); ctx.fillRect(0, -3, 20, 6); ctx.restore();   // kicking legs
  ctx.save(); ctx.translate(x + 14, y - 4); ctx.rotate(-0.6 + Math.sin(time * 6 + 1.5) * 0.25); ctx.fillRect(0, -3, 20, 6); ctx.restore();
  if (used.includes('cream')) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x + 6, y - 10, 3, 2); ctx.fillRect(x + 11, y - 6, 3, 2); }
  if (step === 0 || used.includes('nappy')) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 2, y - 13, 16, 13); ctx.fillStyle = '#ffd95a'; ctx.fillRect(x + 2, y - 13, 4, 3); }
}
function drawNappy() {
  const sc = scene, b = sc.b, n = sc.n, fy = NURSERY_GY;
  ctx.fillStyle = SAGE; ctx.fillRect(0, 0, VW, fy);
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let x = 0; x < VW; x += 40) ctx.fillRect(x, 0, 20, fy);
  ctx.fillStyle = '#c9a57c'; ctx.fillRect(0, fy, VW, VH - fy); ctx.fillStyle = '#b8946a'; for (let x = 0; x < VW; x += 64) ctx.fillRect(x, fy, 2, VH - fy);
  ctx.fillStyle = '#f2ead8'; ctx.fillRect(560, 60, 110, 90); ctx.fillStyle = '#aee0f7'; ctx.fillRect(566, 66, 98, 78); ctx.fillStyle = '#f2ead8'; ctx.fillRect(612, 66, 6, 78);   // window
  // the shelves with three baskets
  ctx.fillStyle = '#f4efe6'; ctx.fillRect(40, 200, 236, 8); ctx.fillRect(40, 290, 236, 8); ctx.fillRect(40, 200, 6, fy - 200); ctx.fillRect(270, 200, 6, fy - 200);
  for (const [k, x] of NAPPY_BINS) {
    ctx.fillStyle = '#d9b583'; ctx.fillRect(x - 28, 254, 56, 36); ctx.fillStyle = '#c9a06c'; ctx.fillRect(x - 28, 254, 56, 5);
    drawThing(k, x, 256, 1.3);
    const near = Math.abs(b.x - x) < 30 && !sc.done;
    smallText(k, x, 318, 12, near ? '#ffffff' : 'rgba(255,255,255,0.7)', 'center');
  }
  // the counter in the middle, where things are passed over
  ctx.fillStyle = '#e8dcc6'; ctx.fillRect(NAPPY_COUNTER - 38, fy - 64, 76, 8); ctx.fillStyle = '#cdbfa6'; ctx.fillRect(NAPPY_COUNTER - 32, fy - 56, 6, 56); ctx.fillRect(NAPPY_COUNTER + 26, fy - 56, 6, 56);
  if (sc.counter) drawThing(sc.counter, NAPPY_COUNTER, fy - 64, 1.3);
  // the changing table
  ctx.fillStyle = '#f4efe6'; ctx.fillRect(NAPPY_TABLE - 56, fy - 70, 112, 10); ctx.fillRect(NAPPY_TABLE - 52, fy - 60, 8, 60); ctx.fillRect(NAPPY_TABLE + 44, fy - 60, 8, 60);
  ctx.fillStyle = '#e8e0d0'; ctx.fillRect(NAPPY_TABLE - 52, fy - 30, 104, 6);
  drawBabyOnTable(NAPPY_TABLE, fy - 76, sc.step, sc.order.items.slice(0, sc.step));
  if (sc.warn) { bigText('!', NAPPY_TABLE + 10, fy - 104 + Math.sin(time * 30) * 2, 26, '#ffd95a', '#5a3a20'); ctx.fillStyle = `rgba(255,246,176,${0.4 + 0.3 * Math.sin(time * 20)})`; ctx.beginPath(); ctx.ellipse(sc.spot, fy + 4, 34, 6, 0, 0, 7); ctx.fill(); }
  scDraw(b, 0, () => { if (b.hold) drawThing(b.hold, 12, -20, 0.9); });
  scDraw(n, 0, () => { if (n.hold) drawThing(n.hold, 12, -20, 0.9); });
  drawScPops();
  // the order, the count, the clock
  {                                                     // the order ticket, with its own clock, and the next one
    const tk = sc.order, u = clamp(tk.left / TICKET_TIME, 0, 1), tx0 = VW / 2 - 110;
    ctx.fillStyle = '#fbf6ea'; rrect(tx0, 8, 200, 64, 8); ctx.fill();
    tk.items.forEach((k, i) => {
      const x = tx0 + 38 + i * 62, done = i < sc.step, cur = i === sc.step;
      ctx.fillStyle = cur ? 'rgba(255,200,60,0.45)' : 'rgba(0,0,0,0.06)'; rrect(x - 24, 14, 48, 44, 8); ctx.fill();
      ctx.globalAlpha = done ? 0.35 : 1; drawThing(k, x, 46, 1.2); ctx.globalAlpha = 1;
      if (done) smallText('✓', x + 14, 30, 16, '#2f9a4a', 'center');
      if (i < 2) smallText('›', x + 31, 42, 16, 'rgba(0,0,0,0.35)', 'center');
    });
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(tx0 + 8, 62, 184, 5);
    const blink = u < 0.25 && Math.floor(time * 4) % 2;
    ctx.fillStyle = u > 0.5 ? '#5cbf6a' : u > 0.25 ? '#f2b05a' : (blink ? '#ff8a6a' : '#e0583a'); ctx.fillRect(tx0 + 8, 62, 184 * u, 5);
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#fbf6ea'; rrect(tx0 + 206, 14, 96, 40, 8); ctx.fill();
    smallText('next', tx0 + 214, 28, 10, '#6a5a40');
    sc.next.items.forEach((k, i) => drawThing(k, tx0 + 230 + i * 26, 50, 0.8)); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(8, 8, 150, 48, 10); ctx.fill();
  smallText('Orders done', 18, 26, 12, '#ffd27a'); bigText(sc.changes + ' / ' + NAPPY_GOAL, 70, 50, 20, '#fff', '#333');
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(VW - 128, 8, 118, 48, 10); ctx.fill();
  const sec = Math.max(0, Math.ceil(sc.left)); bigText('0:' + String(sec).padStart(2, '0'), VW - 69, 44, 30, sec <= 10 ? '#ff9a8a' : '#ffffff', '#333');
  if (sc.t < 12 && !sc.done) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(8, VH - 50, VW - 16, 42, 8); ctx.fill();
    smallText(NAMES[0] + ': jump button at a basket takes it, at the counter puts it down. The ticket says what – and in which order', 18, VH - 32, 12, '#ffd27a');
    smallText(NAMES[1] + ': jump button takes it from the counter, and at the table uses it. Watch out for the fountain!', 18, VH - 15, 12, '#ffd27a');
  }
  if (sc.done) {
    const a = clamp((sc.endT - 0.3) / 0.6, 0, 1);
    ctx.globalAlpha = a; bigText(sc.changes >= NAPPY_GOAL ? 'All clean!' : "Time's up!", VW / 2, 150, 40, '#ffffff', '#3d5a3a');
    smallText(`${sc.changes} order${sc.changes === 1 ? '' : 's'} done` + (sc.quick ? ` (${sc.quick} quick)` : '') + (sc.splashes ? `, ${sc.splashes} surprise${sc.splashes > 1 ? 's' : ''} caught` : ', and nobody got wet'), VW / 2, 184, 16, '#ffffff', 'center');
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- 4. the first walk with the pram
const PRAM_END = 4300, PRAM_GY = 372;
const PRAM_KERBS = [700, 1500, 2550, 3350];
const PRAM_PUDDLES = [[1080, 90], [2080, 110], [2980, 90]];
const PRAM_NOISE = [['dog', 1300], ['blower', 2300], ['mower', 3150]];
function startPram() {
  state = 'scene'; particles.length = 0; capCur = null;
  scene = { kind: 'pram', t: 0, pops: [], b: scChar(0, 120, PRAM_GY), n: scChar(1, 60, PRAM_GY), v: 0, tilt: 0, sleep: 1, wakes: 0, cam: 0, kerbDone: [], splashT: 0, slowPop: 0,
    noise: PRAM_NOISE.map(([kind, x]) => ({ kind, x, on: true, t: rnd(0, 2) })), done: false, endT: 0 };
  showCard('Summer in Rönninge', 'Push gently, and keep the noise away', 4);
}
function pramX(sc) { return sc.b.x + 40; }
function updatePram(dt) {
  const sc = scene, b = sc.b, n = sc.n;
  if (sc.done) { sc.endT += dt; b.vx = 0; b.cheer = n.cheer = true; n.vx = 0; if (sc.endT > 4.5 && !fade) startFade(startFamilySail, 'All aboard!', 'All three of you, back to Ekholmen', 2.2); return; }
  // Botond pushes: → walk, ← slow down; the jump button lifts the front wheels for a kerb
  const I = inp[0];
  const want = I.right ? 150 : 0;
  sc.v += clamp(want - sc.v, -260 * dt, 160 * dt);
  if (I.left) sc.v = Math.max(0, sc.v - 300 * dt);
  b.vx = sc.v; b.face = 1; b.x = Math.min(b.x + sc.v * dt, PRAM_END - 120); b.anim += sc.v * dt / 18;
  if (I.jumpP && sc.tilt <= 0) { sc.tilt = 0.6; tone(300, 0.08, 'triangle', 0.04, 420); }
  sc.tilt = Math.max(0, sc.tilt - dt);
  const front = pramX(sc) + 24;
  PRAM_KERBS.forEach((kx, i) => {
    if (sc.kerbDone[i] || front < kx) return;
    sc.kerbDone[i] = true;
    if (sc.tilt > 0) { scPop('Hop!', kx, PRAM_GY - 80, '#9dff9a'); tone(523, 0.1, 'triangle', 0.04); tone(659, 0.12, 'triangle', 0.04, null, 0.08); }
    else { sc.sleep -= 0.25; scPop('Bump!', kx, PRAM_GY - 80, '#ffd27a'); SFX.bump(); shake = 0.15; }
  });
  sc.splashT -= dt; sc.slowPop -= dt;
  for (const [px, pw] of PRAM_PUDDLES) {
    if (Math.abs(pramX(sc) - px) > pw / 2) continue;
    if (sc.v > 90) {
      sc.sleep -= 0.35 * dt;
      if (sc.splashT <= 0) { sc.splashT = 0.12; for (let i = 0; i < 4; i++) particles.push({ x: pramX(sc) + rnd(-10, 10), y: PRAM_GY - 2, vx: rnd(-80, 80), vy: -rnd(120, 220), g: 700, life: 0.6, size: 3, spark: '#9fc6e0', rot: 0, vr: 0 }); }
      if (sc.slowPop <= 0) { sc.slowPop = 2; scPop('Slow down!', px, PRAM_GY - 80, '#ffd27a'); }
    }
  }
  // Nika walks ahead and hushes the noise
  scMove(n, dt, sc.cam + 12, sc.cam + VW - 12);
  for (const s of sc.noise) {
    s.t += dt;
    if (!s.on) continue;
    if (inp[1].jumpP && Math.abs(n.x - s.x) < 70) { s.on = false; scPop('Shh!', s.x, PRAM_GY - 110, '#ffffff'); tone(1200, 0.25, 'sine', 0.02, 900); continue; }
    const dist = Math.abs(pramX(sc) - s.x);
    if (dist < 300) sc.sleep -= 0.17 * dt;
    if (dist < 700 && s.t > (s.kind === 'dog' ? 0.6 : 0.35)) {
      s.t = 0;
      if (s.kind === 'dog') tone(380, 0.08, 'square', 0.03, 300); else if (s.kind === 'blower') noise(0.3, 0.025, 0, false, 1600); else tone(90, 0.3, 'sawtooth', 0.025, 95);
    }
  }
  sc.sleep = Math.min(1, sc.sleep + 0.02 * dt);
  if (sc.sleep <= 0) { sc.wakes++; sc.sleep = 0.5; babyCry(); scPop('Waaah!', pramX(sc), PRAM_GY - 90, '#fff3c4'); }
  sc.cam = clamp(b.x - 220, 0, PRAM_END - VW);
  if (b.x >= PRAM_END - 380) { sc.done = true; SFX.lullaby(); }
}
function drawPramAt(x, gy, tilt) {
  ctx.save(); ctx.translate(x, gy - 10); ctx.rotate(tilt > 0 ? -0.2 : 0);
  ctx.strokeStyle = '#3a3d44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-26, -26); ctx.lineTo(-40, -44); ctx.stroke();   // handle
  ctx.fillStyle = '#4f6b5a'; ctx.beginPath(); ctx.moveTo(-26, -30); ctx.lineTo(26, -30); ctx.quadraticCurveTo(28, -8, 14, -6); ctx.lineTo(-20, -6); ctx.quadraticCurveTo(-28, -10, -26, -30); ctx.fill();
  ctx.fillStyle = '#3d5546'; ctx.beginPath(); ctx.arc(16, -30, 16, Math.PI, Math.PI * 1.95); ctx.lineTo(16, -30); ctx.fill();   // hood
  ctx.fillStyle = '#fff3c4'; ctx.fillRect(-18, -34, 26, 5);                                          // blanket
  ctx.strokeStyle = '#2a2c30'; ctx.lineWidth = 2;
  for (const wx of [-16, 16]) { ctx.beginPath(); ctx.arc(wx, 2, 8, 0, 7); ctx.stroke(); }
  ctx.restore();
}
function drawPram() {
  const sc = scene, b = sc.b, n = sc.n, ox = sc.cam, gy = PRAM_GY;
  const g = ctx.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, '#7fc0ec'); g.addColorStop(1, '#d8eefa'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, gy);
  ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(640, 70, 26, 0, 7); ctx.fill();
  for (let i = -1; i < 6; i++) { const span = 300, base = Math.floor(ox * 0.3 / span) + i; drawCloud(base * span - ox * 0.3 + hash(base, 1) * 90, 40 + hash(base, 2) * 70, 0.7 + hash(base, 3) * 0.4); }
  ctx.fillStyle = '#8fc46a'; ctx.beginPath(); ctx.moveTo(0, gy); for (let x = 0; x <= VW; x += 8) ctx.lineTo(x, gy - 70 - Math.sin((x + ox * 0.4) / 130) * 30); ctx.lineTo(VW, gy); ctx.fill();
  // houses and gardens along the street
  for (let k = Math.floor((ox - 300) / 340); k <= Math.floor((ox + VW) / 340); k++) {
    const hx = k * 340 + 40 - ox; if (k < 0 || k * 340 > PRAM_END - 700) continue;
    const col = ['#b34a3a', '#e8c766', '#f2ece0', '#7a9a8a'][((k % 4) + 4) % 4];
    ctx.fillStyle = col; ctx.fillRect(hx, gy - 150, 170, 120);
    ctx.fillStyle = '#4a4f57'; ctx.beginPath(); ctx.moveTo(hx - 10, gy - 150); ctx.lineTo(hx + 85, gy - 200); ctx.lineTo(hx + 180, gy - 150); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(hx + 22, gy - 126, 34, 30); ctx.fillRect(hx + 112, gy - 126, 34, 30); ctx.fillStyle = '#aee0f7'; ctx.fillRect(hx + 25, gy - 123, 28, 24); ctx.fillRect(hx + 115, gy - 123, 28, 24);
    ctx.fillStyle = '#5a4632'; ctx.fillRect(hx + 72, gy - 92, 26, 62);
    ctx.fillStyle = '#4c8a3c'; ctx.beginPath(); ctx.arc(hx + 250, gy - 90, 40, 0, 7); ctx.fill(); ctx.fillStyle = '#5a3e2a'; ctx.fillRect(hx + 246, gy - 60, 8, 30);
    ctx.fillStyle = '#f4f4f4'; for (let f = -10; f < 330; f += 12) ctx.fillRect(hx + f, gy - 52, 6, 22); ctx.fillRect(hx - 10, gy - 46, 340, 4);
  }
  // the lake at the end, with a bench
  const lx = PRAM_END - 560 - ox;
  ctx.fillStyle = '#5aa0d0'; ctx.fillRect(lx + 140, gy - 20, 600, 22); ctx.fillStyle = 'rgba(255,255,255,0.4)'; for (let i = 0; i < 8; i++) ctx.fillRect(lx + 170 + i * 60 + Math.sin(time + i) * 6, gy - 12, 22, 2);
  ctx.fillStyle = '#7a5a3c'; ctx.fillRect(lx + 40, gy - 30, 70, 6); ctx.fillRect(lx + 40, gy - 46, 70, 5); ctx.fillRect(lx + 46, gy - 24, 5, 24); ctx.fillRect(lx + 100, gy - 24, 5, 24);
  // pavement, kerbs, puddles
  ctx.fillStyle = '#bdb6a8'; ctx.fillRect(0, gy, VW, 16); ctx.fillStyle = '#6fae55'; ctx.fillRect(0, gy + 16, VW, VH - gy - 16);
  for (const kx of PRAM_KERBS) { const x = kx - ox; ctx.fillStyle = '#8f897c'; ctx.fillRect(x - 3, gy - 6, 30, 6); ctx.fillStyle = '#a7a093'; ctx.fillRect(x - 3, gy - 6, 30, 2); }
  for (const [px, pw] of PRAM_PUDDLES) { ctx.fillStyle = '#7ea9c6'; ctx.beginPath(); ctx.ellipse(px - ox, gy + 4, pw / 2, 6, 0, 0, 7); ctx.fill(); }
  // the noise: a dog behind its fence, a leaf blower, the neighbour's mower
  for (const s of sc.noise) {
    const x = s.x - ox; if (x < -120 || x > VW + 120) continue;
    if (s.kind === 'dog') {
      ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - 14, gy - 22, 28, 12); ctx.fillRect(x + 10, gy - 30, 10, 10); ctx.fillRect(x - 12, gy - 10, 4, 10); ctx.fillRect(x + 8, gy - 10, 4, 10);
      ctx.fillStyle = '#5a3a20'; ctx.fillRect(x + 16, gy - 32, 4, 6);
      if (s.on) ctx.fillRect(x - 18, gy - 24 + Math.sin(time * 20) * 2, 6, 3);
    } else {
      const npc = { sprite: s.kind === 'blower' ? 'assets/npc_friend2.png' : 'assets/npc_friend1.png', face: -1 };
      drawNpc(x, gy, npc, s.on ? 0 : 5);
      if (s.kind === 'blower') { ctx.fillStyle = '#e0a020'; ctx.fillRect(x - 26, gy - 26, 14, 6); if (s.on) for (let i = 0; i < 3; i++) { ctx.fillStyle = '#c47a2a'; ctx.fillRect(x - 40 - ((time * 200 + i * 20) % 50), gy - 6 - i * 4, 4, 3); } }
      else { ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 46, gy - 14, 26, 12); ctx.fillStyle = '#222'; ctx.fillRect(x - 44, gy - 3, 6, 3); ctx.fillRect(x - 28, gy - 3, 6, 3); ctx.fillStyle = '#555'; ctx.fillRect(x - 22, gy - 26, 3, 14); }
    }
    if (s.on) { const r = 30 + ((time * 40) % 30); ctx.strokeStyle = 'rgba(255,90,60,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, gy - 40, r, -0.8, 0.8); ctx.stroke(); ctx.beginPath(); ctx.arc(x, gy - 40, r, Math.PI - 0.8, Math.PI + 0.8); ctx.stroke(); }
    else smallText('♪', x + 12, gy - 60, 14, '#ffffff', 'center');
  }
  drawPramAt(pramX(sc) - ox, gy, sc.tilt);
  scDraw(b, ox); scDraw(n, ox);
  drawScPops(ox);
  drawSleepBar(8, 8, sc.sleep, 'Minivän sleeping');
  if (sc.t < 14 && !sc.done) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(8, VH - 50, VW - 16, 42, 8); ctx.fill();
    smallText(NAMES[0] + ': → push the pram · jump button lifts the front wheels over kerbs · go slowly through puddles', 18, VH - 32, 12, '#ffd27a');
    smallText(NAMES[1] + ': run ahead and press jump next to the noise to hush it', 18, VH - 15, 12, '#ffd27a');
  }
  if (sc.done) { const a = clamp((sc.endT - 0.3) / 0.7, 0, 1); ctx.globalAlpha = a; bigText('Down by the lake', VW / 2, 120, 38, '#ffffff', '#2c5a7a'); smallText(sc.wakes ? 'A lovely walk' : 'Minivän slept all the way', VW / 2, 152, 16, '#ffffff', 'center'); ctx.globalAlpha = 1; }
}

// ---------------------------------------------------------------- 5. Ekholmen again, all three of you
function startFamilySail() {
  scene = null; particles.length = 0;
  startSail();
  sail.family = true;
  showCard('Courage, all three of you', `${NAMES[0]} steers  ·  ${NAMES[1]} trims  ·  minivän in a tiny life jacket`, 5);
}
function drawFinalWords(t) {
  const a = clamp(t / 1.2, 0, 1), s = 0.85 + 0.15 * easeOutBack(a);
  ctx.globalAlpha = a; ctx.save(); ctx.translate(VW / 2, 90); ctx.scale(s, s);
  bigText(C.endText, 0, 0, 32, '#ffffff', '#1b2a5a'); ctx.restore(); ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ editor
const ED_TILES = ['#', 'B', '?', 'S', '-', 'o', 'e', 'C', '1', '2', '.', 'W', '='];
const ED_NAMES = { '#': 'ground', 'B': 'brick', '?': 'star block', 'S': 'stone', '-': 'cloud', 'o': 'coin', 'e': 'enemy', 'C': 'crate', '1': 'P1 start', '2': 'P2 start', '.': 'erase', 'W': 'water', '=': 'dock' };
function enterEditor() {
  editor.from = state; state = 'editor'; cv.classList.add('editing');
  palFrom = palTo = 'N'; palT = 1; revealT = -1;
  // show the source map (with coins/enemies as markers)
  GH = mapRows.length; GW = mapRows[0].length; grid = mapRows.map(r => r.split(''));
  coins = []; enemies = []; crate = null; confetti = [];
}
function leaveEditor() {
  cv.classList.remove('editing');
  mapRows = grid.map(r => r.join(''));
  // no answer chosen yet: go back to the operator menu instead of a test run
  state = 'play';
  const cx = cam.x;
  buildWorld();
  players = [makePlayer(0), makePlayer(1)];
  // drop the players into the middle of the current view
  const tx = Math.floor((cx + VW / 2) / T);
  players.forEach((p, i) => { p.x = (tx + i) * T + 6; p.y = cam.y + 10; p.safe = { x: p.x, y: p.y }; });
  revealT = -1; palT = 1; palFrom = palTo = 'N';
}
let mouse = { x: 0, y: 0 };
cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * VW; mouse.y = (e.clientY - r.top) / r.height * VH; });
cv.addEventListener('mousedown', e => { editor.mouseDown = e.button === 2 ? 2 : 1; cv.dispatchEvent(new MouseEvent('mousemove', e)); });
addEventListener('mouseup', () => editor.mouseDown = 0);
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (state === 'editor') { cam.x = clamp(cam.x + (e.deltaY + e.deltaX), 0, Math.max(0, GW * T - VW)); e.preventDefault(); } }, { passive: false });
function updateEditor(dt) {
  const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 1400 : 500;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) cam.x -= sp * dt;
  if (keys.has('ArrowRight') || keys.has('KeyD')) cam.x += sp * dt;
  cam.x = clamp(cam.x, 0, Math.max(0, GW * T - VW)); cam.y = baseCamY();
  ED_TILES.forEach((c, i) => { const code = i < 9 ? 'Digit' + (i + 1) : ['Digit0', 'Minus', 'Equal', 'Backslash'][i - 9]; if (pressedKeys.has(code)) editor.tile = c; });
  if (pressedKeys.has('BracketRight')) { grid.forEach(r => { for (let i = 0; i < 10; i++) r.push('.'); }); GW += 10; editor.dirty = true; }
  if (pressedKeys.has('KeyS') && (keys.has('ControlLeft') || keys.has('ControlRight'))) downloadLevel();
  // toolbar click
  editor.hover = null;
  if (mouse.y < 40) {
    const i = Math.floor((mouse.x - 8) / 40);
    if (editor.mouseDown === 1 && i >= 0 && i < ED_TILES.length) editor.tile = ED_TILES[i];
    return;
  }
  const tx = Math.floor((mouse.x + cam.x) / T), ty = Math.floor((mouse.y + cam.y) / T);
  if (tx < 0 || tx >= GW || ty < 0 || ty >= GH) return;
  editor.hover = { tx, ty };
  if (editor.mouseDown) {
    const c = editor.mouseDown === 2 ? '.' : editor.tile;
    if (c === 'C' || c === '1' || c === '2') for (const r of grid) for (let x = 0; x < r.length; x++) if (r[x] === c) r[x] = '.';
    if (grid[ty][tx] !== c) { grid[ty][tx] = c; editor.dirty = true; }
  }
}
function downloadLevel() {
  const rows = grid.map(r => r.join(''));
  const head = `// LEVEL MAP – made with the built-in editor. Legend:\n//  . sky  # ground  B brick  ? star block  S stone  - cloud  o coin  e enemy  C crate  1/2 starts\n`;
  const propsJs = '\n// story decorations and captions ("x" = tile column)\nwindow.PROPS = [\n' + PROPS_SRC.map(p => '  ' + JSON.stringify(p) + ',\n').join('') + '];\n';
  const blob = new Blob([head + 'window.LEVEL = `\n' + rows.join('\n') + '\n`;\n' + propsJs], { type: 'text/javascript' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'level.js'; a.click();
  editor.dirty = false; opMsg = 'Downloaded level.js – replace the old one in the game folder';
}

// ================================================================= DRAWING
function drawSky() {
  const wi = winterAmt();
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, wcol('skyTop', [146, 168, 206], wi * 0.7)); g.addColorStop(1, wcol('skyBottom', [224, 231, 241], wi * 0.8));
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  const groundY = GH * T - cam.y - 3 * T;
  // far hills (snowy in Rönninge)
  ctx.fillStyle = wcol('hillFar', [206, 218, 232], wi * 0.9);
  ctx.beginPath(); ctx.moveTo(0, VH);
  for (let x = 0; x <= VW; x += 8) { const wx = x + cam.x * 0.2; ctx.lineTo(x, groundY - 70 - Math.sin(wx / 140) * 40 - Math.sin(wx / 53) * 12); }
  ctx.lineTo(VW, VH); ctx.fill();
  // clouds
  for (let i = -1; i < 7; i++) {
    const span = 260, wx = cam.x * 0.35, base = Math.floor(wx / span) + i;
    const x = base * span - wx + hash(base, 1) * 120, y = 30 + hash(base, 2) * 110;
    drawCloud(x, y, 0.8 + hash(base, 3) * 0.6);
  }
  drawBackdrop(groundY);   // Stockholm skyline / Rönninge woods
  // near hills with bushes (snowy in Rönninge)
  ctx.fillStyle = wcol('hillNear', [234, 240, 247], wi * 0.92);
  ctx.beginPath(); ctx.moveTo(0, VH);
  for (let x = 0; x <= VW; x += 8) { const wx = x + cam.x * 0.5; ctx.lineTo(x, groundY - 10 - Math.max(0, Math.sin(wx / 110)) * 55); }
  ctx.lineTo(VW, VH); ctx.fill();
  for (const p of props) if (p.type === 'lake') drawLake(p, groundY);
}
// ---- winter in Rönninge: snow on the ground, roofs and trees, and snow falling
const SNOW_X = 166 * T;
// level 2 is in spring: no snow anywhere
function winterAmt() { return level2 || (nursery && nursery.active) || (living && living.active) ? 0 : clamp((cam.x + VW / 2 - (SNOW_X - 6 * T)) / (10 * T), 0, 1); }
function wcol(key, to, t) { const a = PAL.N[key]; return t <= 0 ? P[key] : rgbStr(lerp(a[0], to[0], t), lerp(a[1], to[1], t), lerp(a[2], to[2], t)); }
function snowCap(x, y, w, h = 5) {      // a soft lump of snow lying on top of something
  if (level2) return;
  ctx.fillStyle = '#f6f9fc'; ctx.beginPath(); ctx.moveTo(x - 1, y + 1);
  for (let i = 0; i <= w; i += 4) ctx.lineTo(x + i, y - h * (0.6 + 0.4 * Math.sin(i * 0.7 + x)));
  ctx.lineTo(x + w + 1, y + 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(170,190,215,0.5)'; ctx.fillRect(x, y, w, 1.5);
}
function drawSnowfall() {
  const w = winterAmt(); if (w <= 0) return;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 90; i++) {
    const sp = 22 + hash(i, 4) * 30, r = hash(i, 7) > 0.7 ? 3 : 2;
    const x = ((hash(i, 1) * (VW + 40) + Math.sin(time * 0.8 + i) * 14 - cam.x * (0.3 + hash(i, 9) * 0.4)) % (VW + 40) + VW + 40) % (VW + 40) - 20;
    const y = (hash(i, 2) * VH + time * sp) % VH;
    ctx.globalAlpha = w * (0.55 + hash(i, 5) * 0.45); ctx.fillRect(x, y, r, r);
  }
  ctx.globalAlpha = 1;
}
// The lake by Liljeholmen: open water behind the houses, the far shore with
// its buildings, a couple of boats.
function drawLake(p, groundY) {
  const f = 0.75, x0 = par(p.wx, f), x1 = par((p.x1 || p.x + 50) * T, f);
  if (x1 < -50 || x0 > VW + 50) return;
  const top = groundY - 40;
  ctx.fillStyle = P.hillFar;                                    // far shore
  ctx.fillRect(x0 + 30, top - 10, x1 - x0 - 60, 12);
  ctx.fillStyle = 'rgba(70,80,110,0.35)';
  for (let i = 0; x0 + 40 + i * 26 < x1 - 50; i++) { const h = 10 + hash(i, 21) * 22; ctx.fillRect(x0 + 40 + i * 26, top - 10 - h, 18, h); }
  const g = ctx.createLinearGradient(0, top, 0, groundY);
  g.addColorStop(0, P.waterLight); g.addColorStop(0.35, P.water); g.addColorStop(1, P.waterDark);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x0, groundY); ctx.quadraticCurveTo(x0 + 20, top, x0 + 60, top); ctx.lineTo(x1 - 60, top);
  ctx.quadraticCurveTo(x1 - 20, top, x1, groundY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';                      // ripples
  for (let i = 0; i < 26; i++) {
    const rx = x0 + 60 + hash(i, 4) * (x1 - x0 - 120), ry = top + 6 + hash(i, 8) * 30;
    ctx.fillRect(rx + Math.sin(time * 1.4 + i) * 4, ry, 6 + hash(i, 2) * 8, 1);
  }
  for (let k = 0; k < 2; k++) {                                   // small sailboats far out
    const bx = x0 + 80 + ((time * (6 + k * 3) + k * 210) % Math.max(1, x1 - x0 - 160)), by = top + 8 + k * 12;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(bx, by - 14); ctx.lineTo(bx, by - 1); ctx.lineTo(bx + 9, by - 1); ctx.fill();
    ctx.fillStyle = '#c0392b'; ctx.fillRect(bx - 4, by, 16, 3);
  }
}
function drawCloud(x, y, s) {
  ctx.fillStyle = P.cloudShade;
  blob(x, y + 6 * s, s); ctx.fillStyle = P.cloud; blob(x, y, s);
}
function blob(x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y + 14 * s, 16 * s, 0, 7); ctx.arc(x + 22 * s, y + 6 * s, 22 * s, 0, 7);
  ctx.arc(x + 46 * s, y + 14 * s, 17 * s, 0, 7); ctx.rect(x, y + 14 * s, 46 * s, 16 * s); ctx.fill();
}
function star(cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function drawTile(c, x, y, tx, ty) {
  switch (c) {
    case '#': {
      ctx.fillStyle = P.ground; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = P.groundSpot;
      if (hash(tx, ty) > 0.4) ctx.fillRect(x + 6 + hash(tx, ty + 9) * 14, y + 10 + hash(tx + 3, ty) * 12, 6, 4);
      ctx.fillStyle = P.groundDark;
      if (hash(tx + 7, ty) > 0.5) ctx.fillRect(x + 18, y + 6 + hash(tx, ty + 2) * 14, 4, 4);
      if (tile(tx, ty - 1) !== '#' && tx * T >= SNOW_X && !level2) {      // winter: a layer of snow
        ctx.fillStyle = '#f4f8fc'; ctx.fillRect(x, y, T, 9);
        ctx.fillStyle = '#d6e2ef'; ctx.fillRect(x, y + 9, T, 2);
        for (let i = 0; i < 4; i++) ctx.fillRect(x + i * 8 + 2, y + 9, 5, 2 + ((tx + i) % 2) * 3);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x + (tx * 7) % 20, y + 2, 6, 2);
      } else if (tile(tx, ty - 1) !== '#') {
        ctx.fillStyle = P.grass; ctx.fillRect(x, y, T, 9);
        ctx.fillStyle = P.grassDark; ctx.fillRect(x, y + 9, T, 3);
        for (let i = 0; i < 4; i++) ctx.fillRect(x + i * 8 + 2, y + 9, 4, 3 + ((tx + i) % 2) * 3);
      }
      break;
    }
    case 'B': {
      ctx.fillStyle = P.brick; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = P.brickDark;
      ctx.fillRect(x, y + 15, T, 2); ctx.fillRect(x, y + T - 2, T, 2);
      ctx.fillRect(x + 15, y, 2, 15); ctx.fillRect(x + 7, y + 17, 2, 13); ctx.fillRect(x + 23, y + 17, 2, 13);
      ctx.fillStyle = P.brickLight; ctx.fillRect(x, y, T, 2); ctx.fillRect(x, y + 17, 7, 2); ctx.fillRect(x + 17, y + 2, 12, 2);
      break;
    }
    case '?': case 'U': {
      const used = c === 'U';
      ctx.fillStyle = used ? P.stoneDark : P.blockDark; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = used ? P.used : P.block; ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
      ctx.fillStyle = used ? P.stoneDark : P.blockDark;
      [[4, 4], [T - 7, 4], [4, T - 7], [T - 7, T - 7]].forEach(([a, b]) => ctx.fillRect(x + a, y + b, 3, 3));
      if (!used) { ctx.fillStyle = P.blockMark; const s = 1 + Math.sin(time * 5 + tx) * 0.08; star(x + 16, y + 17, 9 * s); }
      break;
    }
    case 'S': {
      ctx.fillStyle = P.stoneDark; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = P.stone; ctx.fillRect(x, y, T - 3, T - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, T - 3, 3); ctx.fillRect(x, y, 3, T - 3);
      if (tx * T >= SNOW_X && tile(tx, ty - 1) !== 'S') snowCap(x, y + 2, T, 4);
      break;
    }
    case 'W': {
      const top = tile(tx, ty - 1) !== 'W' && tile(tx, ty - 1) !== '=';
      ctx.globalAlpha = 0.86;
      ctx.fillStyle = P.water; ctx.fillRect(x, y + (top ? 6 : 0), T, T - (top ? 6 : 0));
      ctx.fillStyle = P.waterDark; if (!top) ctx.fillRect(x, y + 20, T, 12);
      ctx.globalAlpha = 1;
      if (top) { ctx.fillStyle = P.waterLight; for (let i = 0; i < T; i += 4) ctx.fillRect(x + i, y + 6 + Math.sin(time * 3 + (tx * T + i) * 0.12) * 1.5, 4, 2); }
      break;
    }
    case 'H': {   // the house's inner walls and ceiling
      ctx.fillStyle = '#efe9de'; ctx.fillRect(x, y, T, T);
      const edge = (dx, dy) => tile(tx + dx, ty + dy) !== 'H' && tile(tx + dx, ty + dy) !== 'F';
      ctx.fillStyle = '#d6ccba';
      if (edge(0, 1)) ctx.fillRect(x, y + T - 6, T, 6);
      if (edge(1, 0)) ctx.fillRect(x + T - 6, y, 6, T);
      if (edge(-1, 0)) ctx.fillRect(x, y, 6, T);
      break;
    }
    case 'F': {   // floorboards
      if (tx >= 266) {          // the living room: light oak parquet, blocks laid crosswise
        ctx.fillStyle = '#cfa36c'; ctx.fillRect(x, y, T, T);
        for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
          const hor = (bx + by + tx) % 2 === 0, px = x + bx * 16, py = y + by * 16;
          ctx.fillStyle = (bx * 3 + by + tx) % 3 === 0 ? '#c4975f' : '#d6ad78'; ctx.fillRect(px, py, 16, 16);
          ctx.fillStyle = 'rgba(120,80,40,0.25)';
          if (hor) { ctx.fillRect(px, py + 5, 16, 1); ctx.fillRect(px, py + 10, 16, 1); } else { ctx.fillRect(px + 5, py, 1, 16); ctx.fillRect(px + 10, py, 1, 16); }
          ctx.fillRect(px, py, 16, 1); ctx.fillRect(px, py, 1, 16);
        }
        break;
      }
      ctx.fillStyle = '#b98a5a'; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = '#a2744a'; ctx.fillRect(x, y + 10, T, 1); ctx.fillRect(x, y + 21, T, 1);
      ctx.fillRect(x + ((tx * 13) % 28), y, 1, 10); ctx.fillRect(x + ((tx * 7 + 9) % 28), y + 11, 1, 10); ctx.fillRect(x + ((tx * 5 + 3) % 28), y + 22, 1, 10);
      ctx.fillStyle = '#d0a273'; ctx.fillRect(x, y, T, 2);
      break;
    }
    case 'K': {   // the hospital's walls and ceiling
      ctx.fillStyle = '#d5dedd'; ctx.fillRect(x, y, T, T);
      const edge = (dx, dy) => tile(tx + dx, ty + dy) !== 'K' && tile(tx + dx, ty + dy) !== 'L';
      ctx.fillStyle = '#b7c4c3';
      if (edge(0, 1)) ctx.fillRect(x, y + T - 6, T, 6);
      if (edge(1, 0)) ctx.fillRect(x + T - 6, y, 6, T);
      if (edge(-1, 0)) ctx.fillRect(x, y, 6, T);
      break;
    }
    case 'L': {   // hospital linoleum
      ctx.fillStyle = '#9fb3b8'; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (let i = 0; i < 5; i++) ctx.fillRect(x + hash(tx, i) * 28, y + 4 + hash(i, tx) * 24, 3, 2);
      ctx.fillStyle = '#c3d2d6'; ctx.fillRect(x, y, T, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.08)'; if (tx % 2) ctx.fillRect(x, y + 3, T, T - 3);
      break;
    }
    case '=': {   // wooden dock over the water
      ctx.globalAlpha = 0.86; ctx.fillStyle = P.water; ctx.fillRect(x, y + 6, T, T - 6); ctx.globalAlpha = 1;
      ctx.fillStyle = P.woodDark; ctx.fillRect(x + 4, y + 8, 5, T - 8); ctx.fillRect(x + 23, y + 8, 5, T - 8);
      ctx.fillStyle = P.wood; ctx.fillRect(x, y, T, 8);
      ctx.fillStyle = P.woodDark; ctx.fillRect(x, y + 8, T, 2); ctx.fillRect(x + 15, y, 1, 8);
      break;
    }
    case 'q': case 'r': case 'v': {           // pressure plate
      const on = pressedPlates.has(tx + ',' + ty), col = GATE_COL[GATE_OF[c]];
      ctx.fillStyle = '#4a4f57'; ctx.fillRect(x + 3, y + T - 5, T - 6, 5);
      ctx.fillStyle = col; ctx.fillRect(x + 7, y + T - (on ? 7 : 10), T - 14, on ? 2 : 5);
      if (on) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 5, y + T - 9, T - 10, 2); }
      break;
    }
    case 'Q': case 'R': case 'V': {           // gate: bars slide down into the ground when open
      const o = gateAnim[c], bottom = tile(tx, ty + 1) !== c;
      ctx.fillStyle = '#3b3f47'; ctx.fillRect(x + 2, y, 4, T); ctx.fillRect(x + T - 6, y, 4, T);
      const hgt = T * (1 - o);
      if (hgt > 0) {
        ctx.fillStyle = '#6c727d';
        for (let i = 0; i < 4; i++) ctx.fillRect(x + 8 + i * 5, y + T - hgt, 3, hgt);
        ctx.fillStyle = GATE_COL[c]; ctx.fillRect(x + 6, y + T - hgt + 12, T - 12, 3);
      }
      if (bottom) { ctx.fillStyle = gateOpen[c] ? GATE_COL[c] : '#2a2d33'; ctx.beginPath(); ctx.arc(x + T / 2, y + T - 3, 4, 0, 7); ctx.fill(); }
      break;
    }
    case '-': {
      ctx.fillStyle = P.platformDark;
      ctx.beginPath(); ctx.arc(x + 8, y + 10, 9, 0, 7); ctx.arc(x + 24, y + 10, 9, 0, 7); ctx.fill();
      ctx.fillStyle = P.platform;
      ctx.beginPath(); ctx.arc(x + 8, y + 7, 9, 0, 7); ctx.arc(x + 24, y + 7, 9, 0, 7); ctx.arc(x + 16, y + 4, 8, 0, 7); ctx.fill();
      break;
    }
  }
}
function drawTiles() {
  const x0 = Math.floor(cam.x / T), x1 = Math.ceil((cam.x + VW) / T);
  const y0 = Math.floor(cam.y / T), y1 = Math.ceil((cam.y + VH) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tx < 0 || tx >= GW || ty < 0 || ty >= GH) continue;
    const c = grid[ty][tx]; if (c === '.' || c === 'c') continue;
    let off = 0; for (const b of bumps) if (b.tx === tx && b.ty === ty) off = -Math.sin(b.t / 0.2 * Math.PI) * 8;
    const x = Math.round(tx * T - cam.x), y = Math.round(ty * T - cam.y + off);
    if (state === 'editor' && 'oe12C'.includes(c)) drawEditorMarker(c, x, y);
    else drawTile(c, x, y, tx, ty);
  }
}
function drawCoin(x, y, t) {
  const w = Math.abs(Math.cos(t * 4)) * 7 + 2;
  ctx.fillStyle = P.coinDark; ctx.beginPath(); ctx.ellipse(x + 9, y + 12, w + 1, 12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = P.coin; ctx.beginPath(); ctx.ellipse(x + 8, y + 11, w, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x + 6, y + 4, 2, 10);
}
function drawEnemy(e) {
  const x = Math.round(e.x - cam.x), y = Math.round(e.y - cam.y);
  const sq = e.squish > 0;
  const hgt = sq ? 10 : 24 + Math.sin(e.t * 10) * 1.5;
  const by = y + e.h - hgt;
  if (!sq) { // feet
    ctx.fillStyle = P.enemyDark;
    const st = Math.sin(e.t * 12) * 3;
    ctx.fillRect(x + 4 + st, y + e.h - 4, 7, 4); ctx.fillRect(x + 15 - st, y + e.h - 4, 7, 4);
  }
  ctx.fillStyle = P.enemyDark; ctx.beginPath(); ctx.ellipse(x + 13, by + hgt / 2 + 1, 15, hgt / 2 + 1, 0, 0, 7); ctx.fill();
  ctx.fillStyle = P.enemy; ctx.beginPath(); ctx.ellipse(x + 13, by + hgt / 2, 14, hgt / 2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = P.enemyBelly; ctx.beginPath(); ctx.ellipse(x + 13, by + hgt * 0.7, 8, hgt * 0.22, 0, 0, 7); ctx.fill();
  const d = Math.sign(e.vx) || 1;
  if (sq) {
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('@ @', x + 3, by + 9);
  } else {
    ctx.fillStyle = '#fff'; ctx.fillRect(x + 7, by + 5, 5, 7); ctx.fillRect(x + 15, by + 5, 5, 7);
    ctx.fillStyle = '#222'; ctx.fillRect(x + 8 + (d > 0 ? 2 : 0), by + 7, 2, 4); ctx.fillRect(x + 16 + (d > 0 ? 2 : 0), by + 7, 2, 4);
    ctx.fillStyle = 'rgba(255,120,150,0.6)'; ctx.fillRect(x + 4, by + 13, 4, 2); ctx.fillRect(x + 20, by + 13, 4, 2);
  }
}
function drawCrate() {
  if (!crate || crate.state === 'open') return;
  let sx = 0, sy = 0;
  if (crate.state === 'drumroll') { const k = crate.t / DRUM; sx = rnd(-1, 1) * (2 + k * k * 10); sy = rnd(-1, 1) * (1 + k * k * 6); }
  sy -= Math.sin(crate.bump / 0.25 * Math.PI) * 6;
  const x = Math.round(crate.x - cam.x + sx), y = Math.round(crate.y - cam.y + sy), w = crate.w, h = crate.h;
  // glow
  const k = crate.state === 'drumroll' ? crate.t / DRUM : 0;   // glow swells during the countdown
  const glow = 0.25 + 0.15 * Math.sin(time * (4 + k * 14)) + k * 0.35;
  ctx.fillStyle = `rgba(255,255,200,${glow})`; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * (0.85 + k * 0.6), h * (0.95 + k * 0.8), 0, 0, 7); ctx.fill();
  ctx.fillStyle = P.crateDark; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = P.crate; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  ctx.fillStyle = P.crateDark;
  for (let i = 1; i < 4; i++) ctx.fillRect(x + 3, y + 3 + i * 14, w - 6, 2);
  ctx.fillStyle = P.crateBand; ctx.fillRect(x + w / 2 - 6, y, 12, h); ctx.fillRect(x, y + h / 2 - 5, w, 10);
  // bow
  ctx.beginPath(); ctx.ellipse(x + w / 2 - 12, y - 4, 12, 7, -0.4, 0, 7); ctx.ellipse(x + w / 2 + 12, y - 4, 12, 7, 0.4, 0, 7); ctx.fill();
  ctx.fillStyle = P.crateDark; ctx.fillRect(x + w / 2 - 4, y - 8, 8, 8);
  // big question mark
  ctx.fillStyle = '#fff'; ctx.font = '900 30px "Arial Black", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('?', x + w / 2, y + h / 2 + 12);
  // two lamps
  for (let i = 0; i < 2; i++) {
    const lx = x + (i ? w - 18 : 18), ly = y + h + 14, on = crate.hits[i];
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(lx, ly, 11, 0, 7); ctx.fill();
    ctx.fillStyle = on ? '#fff7a0' : '#6d6d6d'; ctx.beginPath(); ctx.arc(lx, ly, 9, 0, 7); ctx.fill();
    if (on) { ctx.fillStyle = 'rgba(255,250,170,0.35)'; ctx.beginPath(); ctx.arc(lx, ly, 15 + Math.sin(time * 8) * 2, 0, 7); ctx.fill(); }
    ctx.fillStyle = on ? '#6a4a00' : '#ddd'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(String(i + 1), lx, ly + 4);
  }
  ctx.textAlign = 'left';
}
function drawPlayer(p) {
  if (p.blink > 0 && Math.floor(p.blink * 20) % 2) return;
  const S = sprites[p.i];
  let f = 0;
  if (!p.ground) f = 4;
  else if (Math.abs(p.vx) > 15) f = [1, 2, 3, 2][Math.floor(p.anim) % 4];
  else if (revealT > 0.5 || (living && living.cake)) f = Math.floor(time * 3 + p.i) % 2 ? 5 : 0;
  const dw = 32, dh = 48;
  const sqz = p.landSquash > 0 ? p.landSquash / 0.12 : 0;
  const w = dw * (1 + sqz * 0.15), h = dh * (1 - sqz * 0.12);
  const x = Math.round(p.x + p.w / 2 - cam.x), y = Math.round(p.y + p.h - cam.y);
  // shadow marker for player number at the start
  const ha = inHosp && hospEnd ? hospEnd.alpha : 1;
  if (ha <= 0) return;
  ctx.save(); ctx.globalAlpha = ha; ctx.translate(x, y); if (p.face < 0) ctx.scale(-1, 1);
  if (S.ok && p.hugging && S.hug) {
    ctx.drawImage(S.hug, -w / 2, -h, w, h);
  } else if (S.ok) {
    const fw = S.base.width / 6, fh = S.base.height;
    const variant = revealT >= 0 ? S[palTo] : null;
    const t = palT;
    if (variant) {
      ctx.globalAlpha = 1 - t; ctx.drawImage(S.base, f * fw, 0, fw, fh, -w / 2, -h, w, h);
      ctx.globalAlpha = t; ctx.drawImage(variant, f * fw, 0, fw, fh, -w / 2, -h, w, h); ctx.globalAlpha = 1;
    } else if (revealT >= 0 && C.tintPlayers !== false) {
      tintCan.width = fw; tintCan.height = fh;
      tctx.clearRect(0, 0, fw, fh); tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(S.base, f * fw, 0, fw, fh, 0, 0, fw, fh);
      tctx.globalCompositeOperation = 'source-atop'; tctx.globalAlpha = 0.45 * t;
      tctx.fillStyle = C.palettes[palTo].tint; tctx.fillRect(0, 0, fw, fh); tctx.globalAlpha = 1;
      ctx.drawImage(tintCan, -w / 2, -h, w, h);
    } else ctx.drawImage(S.base, f * fw, 0, fw, fh, -w / 2, -h, w, h);
  } else { ctx.fillStyle = p.i ? '#a066ff' : '#ffaa22'; ctx.fillRect(-12, -44, 24, 44); }
  { // things picked up along the way (sprites: head top at y 5 for the tall one; shoulders at 19 / 22)
    const bob = p.hugging ? 0 : (f === 2 || f === 4 ? -1 : 0), k = h / 48;
    if (worn.cap === p.i) drawCap(1 + (p.hugging ? 1 : 0), (-48 + 6 + bob) * k, 1);
    if (worn.badge === p.i && !p.hugging) drawBadge(-1, (-48 + 30 + bob) * k, 1);
    if (p.i === 1 && inHosp) { ctx.save(); ctx.translate(0, bob * k); if (hospEnd && hospEnd.born) drawBaby(); else drawBelly(); ctx.restore(); }
  }
  ctx.restore(); ctx.globalAlpha = 1;
  if (state === 'play' && (playT < 7 || p.blink > 0)) {
    ctx.fillStyle = p.i ? '#b48cff' : '#ffb340';
    ctx.beginPath(); ctx.moveTo(x - 7, y - 62); ctx.lineTo(x + 7, y - 62); ctx.lineTo(x, y - 54); ctx.fill();
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(NAMES[p.i], x, y - 66); ctx.textAlign = 'left';
  }
}
function heart(cx, cy, r) {
  ctx.beginPath();
  ctx.arc(cx - r / 2, cy - r / 4, r / 2, Math.PI, 0);
  ctx.arc(cx + r / 2, cy - r / 4, r / 2, Math.PI, 0);
  ctx.lineTo(cx, cy + r); ctx.closePath(); ctx.fill();
}
function drawBalloons() {
  for (const b of balloons) {
    const x = b.x - cam.x + Math.sin(time * 1.5 + b.sway) * 6, y = b.y - cam.y, ry = b.r * 1.2;
    ctx.strokeStyle = 'rgba(70,70,90,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y + ry + 3); ctx.quadraticCurveTo(x + 7, y + ry + 16, x, y + ry + 32); ctx.stroke();
    ctx.fillStyle = b.col;
    ctx.beginPath(); ctx.ellipse(x, y, b.r, ry, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 3, y + ry + 4); ctx.lineTo(x + 3, y + ry + 4); ctx.lineTo(x, y + ry - 1); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x - b.r * 0.35, y - ry * 0.4, b.r * 0.2, ry * 0.28, -0.5, 0, 7); ctx.fill();
  }
}
function drawParticles() {
  for (const q of particles) {
    const x = q.x - cam.x, y = q.y - cam.y;
    if (q.coin) { drawCoin(x - 8, y - 12, time * 3); continue; }
    if (q.note) { ctx.globalAlpha = Math.min(1, q.life); smallText(q.life > 0.8 ? '♪' : '♫', x, y, 16, '#fff3c4', 'center'); ctx.globalAlpha = 1; continue; }
    if (q.heart) {
      ctx.globalAlpha = Math.min(1, q.life * 1.5); ctx.fillStyle = '#ff4d6d';
      heart(x, y, q.size * (1 + Math.sin(time * 9) * 0.08)); ctx.globalAlpha = 1; continue;
    }
    if (q.puff) { ctx.fillStyle = `rgba(255,255,255,${q.life * 1.6})`; ctx.beginPath(); ctx.arc(x, y, q.size * (1.4 - q.life), 0, 7); ctx.fill(); continue; }
    if (q.spark) { ctx.globalAlpha = Math.min(1, q.life * 2); ctx.fillStyle = q.spark; ctx.fillRect(x - q.size / 2, y - q.size / 2, q.size, q.size); ctx.globalAlpha = 1; continue; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(q.rot);
    ctx.fillStyle = P[q.col]; ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size);
    ctx.fillStyle = P[q.col + 'Dark'] || P.brickDark; ctx.fillRect(-q.size / 2, q.size / 4, q.size, q.size / 4);
    ctx.restore();
  }
  for (const q of confetti) {
    ctx.save(); ctx.translate(q.x - cam.x, q.y - cam.y); ctx.rotate(q.rot);
    ctx.scale(1, Math.cos(time * 6 + q.sway));
    ctx.fillStyle = q.col;
    if (q.shape === 'heart') heart(0, 0, q.w * 0.9);
    else if (q.shape === 'star') star(0, 0, q.w);
    else ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
    ctx.restore();
  }
}
// Draws outlined headline text, shrinking it to fit maxW. Returns the drawn width.
function bigText(txt, x, y, size, fill, stroke, align = 'center', maxW = VW - 48) {
  const font = s => `900 ${s}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
  ctx.font = font(size);
  let w = ctx.measureText(txt).width;
  if (w > maxW) { size = Math.floor(size * maxW / w); ctx.font = font(size); w = maxW; }
  ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size / 5); ctx.strokeStyle = stroke; ctx.strokeText(txt, x, y);
  ctx.fillStyle = fill; ctx.fillText(txt, x, y); ctx.textAlign = 'left';
  return w;
}
function smallText(txt, x, y, size = 14, col = '#fff', align = 'left') {
  ctx.font = `bold ${size}px "Segoe UI", sans-serif`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(txt, x + 1, y + 2);
  ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.textAlign = 'left';
}
function drawHUD() {
  if (state !== 'play' || (living && living.active)) return;
  drawCoin(14, 10, time * 2);
  smallText('× ' + score, 38, 30, 20);
  if (playT < 9) {
    const a = Math.min(1, (9 - playT));
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(VW / 2 - 300, VH - 44, 600, 32);
    smallText(`${NAMES[0]}:  A / D  move,  W  jump        ${NAMES[1]}:  ← / →  move,  ↑  jump        or use a controller`, VW / 2, VH - 23, 13, '#fff', 'center');
    ctx.globalAlpha = 1;
  }
  if (crate && crate.state === 'closed') {
    const near = players.some(p => Math.abs(p.x - crate.x) < 330);
    if (near && !capCur) {
      const n = crate.hits.filter(Boolean).length;
      const msg = n === 0 ? 'Jump into the crate – BOTH of you!' : 'One more! ' + NAMES[crate.hits[0] ? 1 : 0] + ', jump into the crate!';
      bigText(msg, VW / 2, 60, 22, '#fff', P.textShadow);
    }
  }
  if (crate && crate.state === 'drumroll') {
    const k = crate.t / DRUM, seg = DRUM / 3, n = Math.min(2, Math.floor(crate.t / seg));
    const ph = (crate.t - n * seg) / seg;
    ctx.fillStyle = `rgba(0,0,0,${0.45 * k})`; ctx.fillRect(0, 0, VW, VH);
    ctx.save(); ctx.translate(VW / 2, 100); const s = 1 + 0.6 * Math.max(0, 1 - ph * 5); ctx.scale(s, s);
    bigText(['3', '2', '1'][n], 0, 20, 64, '#fff', '#333');
    ctx.restore();
  }
  if (revealT >= 0) {
    const t = clamp((revealT - 0.25) / 0.7, 0, 1);
    if (t > 0) {
      const s = easeOutBack(t);
      const txt = C.revealText[palTo] || palTo;
      ctx.save(); ctx.translate(VW / 2, 120); ctx.scale(s, s); ctx.rotate(Math.sin(time * 2) * 0.03);
      bigText(txt, 0, 0, 78, '#ffffff', P.textShadow);
      ctx.restore();
      const sub = (C.revealSubText || {})[palTo];
      if (sub && revealT > 1.2) {
        ctx.globalAlpha = clamp((revealT - 1.2) / 0.5, 0, 1);
        bigText(sub, VW / 2, 172, 26, '#fff', P.textShadow);
        ctx.globalAlpha = 1;
      }
    }
    if (C.endText && revealT > END_AT) {
      ctx.globalAlpha = clamp((revealT - END_AT) / 1.2, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, VH - 62, VW, 42);
      const w = bigText(C.endText, VW / 2, VH - 32, 22, '#fff', P.textShadow, 'center', VW - 120);
      ctx.fillStyle = '#ff4d6d';
      const b = 1 + Math.sin(time * 6) * 0.1;
      heart(VW / 2 - w / 2 - 24, VH - 44, 9 * b); heart(VW / 2 + w / 2 + 24, VH - 44, 9 * b);
      ctx.globalAlpha = 1;
    }
  }
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash})`; ctx.fillRect(0, 0, VW, VH); }
}
function drawTitle() {
  ctx.fillStyle = 'rgba(0,0,30,0.25)'; ctx.fillRect(0, 0, VW, VH);
  const bob = Math.sin(time * 2) * 4;
  bigText(C.title, VW / 2, 130 + bob, 56, '#fff', P.textShadow);
  smallText(C.subtitle, VW / 2, 170, 18, '#fff', 'center');
  if (Math.floor(time * 2) % 2) bigText('PRESS JUMP TO START', VW / 2, 260, 24, '#ffe14a', '#5a3a00');
  smallText(`${NAMES[0]}: A/D + W      ${NAMES[1]}: ←/→ + ↑      Controllers: press any button to join`, VW / 2, 300, 14, '#fff', 'center');
  smallText('F = fullscreen', 12, VH - 12, 11, 'rgba(255,255,255,0.6)');
}
function drawOperator() {
  ctx.fillStyle = 'rgba(10,10,25,0.88)'; ctx.fillRect(40, 30, VW - 80, VH - 60);
  ctx.strokeStyle = '#888'; ctx.strokeRect(40.5, 30.5, VW - 81, VH - 61);
  let y = 66;
  const line = (t, c = '#fff', s = 15) => { smallText(t, 64, y, s, c); y += s + 10; };
  line('OPERATOR SETUP  (guests should not watch this screen)', '#ffd84a', 17);
  line('Reveal:  ' + (reveal ? (reveal + '  –  "' + C.revealText[reveal] + '"') : 'NOT SET'), reveal ? '#7dff8a' : '#ff7d7d', 16);
  line('Press 1 = A (pink)    2 = B (blue)    P = preview colours    C = clear');
  line('Level 2 (at the party: hold L for 2 s once the cake is out):  G = garden   D = the drive   H = corridor', '#9fd3ff', 13);
  line('On the title screen: 1 Stockholm  2 wall  3 harbour  4 sailing  5 Rönninge  6 nursery  7 living room  8 L2 garden  9 drive  0 hospital', '#9fd3ff', 12);
  line('   L level 2 (from the start)   Z drive home  X first night  C nappy time  V pram walk  B Ekholmen again', '#9fd3ff', 12);
  y += 6;
  line('CONTROLLERS', '#ffd84a');
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (!pads.length) line('No controllers found – press a button on each controller to wake it.', '#bbb', 13);
  for (const gp of pads.slice(0, 4)) {
    const slot = padSlot.indexOf(gp.index);
    const pressed = gp.buttons.map((b, i) => b.pressed ? i : null).filter(v => v !== null);
    line(`#${gp.index}  ${gp.id.slice(0, 48)}   →  ${slot >= 0 ? 'Player ' + (slot + 1) : 'not assigned'}   ${pressed.length ? 'buttons: ' + pressed.join(',') : ''}  ${gp.mapping === 'standard' ? '' : '(non-standard!)'}`, slot >= 0 ? '#fff' : '#aaa', 12);
  }
  line('First controller to press a button = Player 1, second = Player 2.   R = reset assignment', '#bbb', 12);
  y += 6;
  line('Live input test:', '#ffd84a', 14);
  for (let i = 0; i < 2; i++) { const I = inp[i]; line(`Player ${i + 1}:  ${I.left ? '◀ ' : '   '}${I.right ? ' ▶' : '   '}   ${I.jump ? 'JUMP' : ''}   gas ${I.gas.toFixed(2)}  brake ${I.brake.toFixed(2)}  steer ${I.steer.toFixed(2)}   ${['✕', '○', '□', '△'].filter((s, j) => I.face[j]).join(' ')}`, '#fff', 13); }
  y = VH - 46;
  line('Esc / O = back to title (choice stays hidden)     F = fullscreen     F2 = level editor', '#bbb', 12);
  if (opMsg) smallText(opMsg, VW - 64, 66, 13, '#7dff8a', 'right');
}
function drawEditorMarker(c, x, y) {
  if (c === 'o') { drawCoin(x + 8, y + 4, 0); return; }
  if (c === 'e') { drawEnemy({ x: x + cam.x + 3, y: y + cam.y + 8, w: 26, h: 24, vx: -1, squish: 0, t: 0 }); return; }
  ctx.fillStyle = c === 'C' ? P.crate : c === '1' ? '#ffaa22' : '#a066ff';
  ctx.fillRect(x + 2, y + 2, c === 'C' ? 3 * T - 4 : T - 4, c === 'C' ? 2 * T - 4 : T - 4);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(c === 'C' ? 'CRATE' : 'P' + c, x + (c === 'C' ? 48 : 16), y + (c === 'C' ? 36 : 22)); ctx.textAlign = 'left';
}
function drawEditorUI() {
  // grid
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
  for (let x = -(cam.x % T); x < VW; x += T) { ctx.beginPath(); ctx.moveTo(x + 0.5, 40); ctx.lineTo(x + 0.5, VH); ctx.stroke(); }
  for (let y = -(cam.y % T); y < VH; y += T) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(VW, y + 0.5); ctx.stroke(); }
  if (editor.hover) {
    ctx.strokeStyle = '#ffeb3b'; ctx.lineWidth = 2;
    ctx.strokeRect(editor.hover.tx * T - cam.x + 1, editor.hover.ty * T - cam.y + 1, T - 2, T - 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, VW, 40);
  ED_TILES.forEach((c, i) => {
    const x = 8 + i * 40, y = 4;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, 32, 32); ctx.clip();
    if ('#B?S-W='.includes(c)) drawTile(c, x, y, i, 99);
    else if (c === '.') { ctx.fillStyle = P.skyTop; ctx.fillRect(x, y, 32, 32); ctx.strokeStyle = '#f44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + 26, y + 26); ctx.stroke(); }
    else { ctx.save(); ctx.translate(x, y); ctx.scale(c === 'C' ? 0.33 : 1, c === 'C' ? 0.5 : 1); drawEditorMarker(c, 0, 0); ctx.restore(); }
    ctx.restore();
    if (editor.tile === c) { ctx.strokeStyle = '#ffeb3b'; ctx.lineWidth = 3; ctx.strokeRect(x - 1.5, y - 1.5, 35, 35); }
    ctx.fillStyle = '#fff'; ctx.font = '9px sans-serif'; ctx.fillText(i < 9 ? i + 1 : ['0', '-', '=', '\\'][i - 9], x + 1, y + 10);
  });
  smallText('EDITOR  ' + ED_NAMES[editor.tile], 534, 15, 12, '#ffeb3b');
  smallText('L-click paint · R-click erase · A/D scroll', 534, 27, 9, '#fff');
  smallText('] wider · Ctrl+S save · F2 play', 534, 38, 9, '#fff');
  if (editor.dirty) smallText('unsaved changes', VW - 8, VH - 10, 12, '#ff9d9d', 'right');
  if (opMsg && !editor.dirty) smallText(opMsg, VW - 8, VH - 10, 12, '#7dff8a', 'right');
}

function draw() {
  drawFrame();
}
function drawFrame() {
  if (state === 'sail' && sail) { drawSail(); if (sail.final) drawFinalWords(sail.at - LEAVE_AT); drawCaption(); drawFade(); return; }
  if (state === 'scene' && scene) { const sh = shake * 14; ctx.save(); if (sh) ctx.translate(rnd(-sh, sh), rnd(-sh, sh)); drawScene(); ctx.restore(); drawCaption(); drawFade(); return; }
  if (state === 'drive' && drive) { drawDrive(); drawCaption(); drawFade(); return; }
  const s = shake * 14;
  ctx.save(); if (s) ctx.translate(rnd(-s, s), rnd(-s, s));
  drawSky();
  if (!inHosp) drawBalloons();          // behind the ground, so they rise up from behind the hills
  drawProps();             // story scenery: flags, signs, buildings, the boat, the house
  if (inHosp) drawBalloons();           // indoors: in front of the corridor wall
  drawTiles();
  if (state !== 'editor') {
    for (const k of coins) if (!k.got) drawCoin(Math.round(k.x - cam.x), Math.round(k.y - cam.y + Math.sin(time * 3 + k.x) * 2), time + k.x * 0.01);
    drawCrate();
    for (const e of enemies) drawEnemy(e);
    for (const p of players) drawPlayer(p);
    drawRollers();
    drawSnowfall();
    drawLivingFront();
    drawHospEnd();
    drawParticles();
    drawPops();
    drawNurseryHud();
  }
  ctx.restore();
  drawHUD();
  if (state === 'play') drawCaption();
  if (state === 'title') drawTitle();
  if (state === 'operator') { drawTitle(); drawOperator(); }
  if (state === 'editor') drawEditorUI();
  drawFade();
}

// ------------------------------------------------------------------- loop
mapRows = parseLevel(window.LEVEL);
buildWorld();
players = [makePlayer(0), makePlayer(1)];
updateCamera(0, true);

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// hooks for automated testing
window.__G = {
  get state() { return state; }, get players() { return players; }, get crate() { return crate; }, get cam() { return cam; },
  get revealT() { return revealT; }, setReveal, start: startGame, step: n => { for (let i = 0; i < n; i++) update(STEP); draw(); },
  crateHit: i => crateHit(players[i]), keys, tile, solid,
  get sail() { return sail; }, ASSIST_AFTER, get sailed() { return sailed; }, get worn() { return worn; }, get nursery() { return nursery; }, get living() { return living; }, get props() { return props; }, gateOpen, keepTogether, get fade() { return fade; },
  get drive() { return drive; }, get RT() { return RT; }, startDrive, roadAt, testJump, get inHosp() { return inHosp; }, jumpTo, jumpLater, get scene() { return scene; }, startDriveHome, startNight, startNappy, startPram, startFamilySail, NIGHT_NEEDS, NAPPY_BINS, TICKET_TIME, PRAM_END, ROCK, get nurses() { return nurses; }, get hospEnd() { return hospEnd; }, get drove() { return drove; }, inp, LOT, DRIVE_TIME, angDiff2: angDiff,
  get caption() { return capCur; }, GATES, GOAL, SEA, ISLES, windAt, angDiff, board: () => board, arrive: () => arrive, groundTop, get score() { return score; }, get palT() { return palT; },
};
})();
