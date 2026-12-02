// =====================================================================
//  THE BIG REVEAL – 2 player co-op platformer
//  Keys:  P1 = A/D move, W or Space jump      P2 = ←/→ move, ↑ or Enter jump
//         F = fullscreen   O (title screen) = operator menu   F2 = level editor
//         Esc = back to title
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
function playMusic(src) {
  if (musicEl) { musicEl.pause(); musicEl = null; }
  if (!src) return;
  musicEl = new Audio(src); musicEl.loop = true; musicEl.volume = 0.5;
  musicEl.play().catch(() => { });
}

// --------------------------------------------------------------- sprites
const sprites = C.players.map(p => {
  const s = { base: new Image(), A: null, B: null, ok: false };
  s.base.onload = () => s.ok = true;
  s.base.src = p.sprite;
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
  { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW', 'Space'], down: ['KeyS'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp', 'Enter', 'NumpadEnter'], down: ['ArrowDown'] },
];
const inp = [0, 1].map(() => ({ left: false, right: false, jump: false, jumpP: false, start: false }));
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
}
const tile = (tx, ty) => (tx < 0 || tx >= GW) ? 'S' : (ty < 0 || ty >= GH) ? '.' : grid[ty][tx];
const SOLID = new Set(['#', 'B', '?', 'S', 'U', 'c']);
const solid = c => SOLID.has(c);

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
  if (!crate || !(crate.state === 'drumroll' || (revealT >= 0 && revealT < HUG_END))) return null;
  const cx = crate.x + crate.w / 2, side = p.i === crate.leftIdx ? -1 : 1;
  return cx + side * (revealT >= HUG_AT ? 11 : 34);
}
function updatePlayer(p, dt) {
  const I = inp[p.i];
  const target = cutsceneTarget(p);
  const frozen = target !== null;
  let dir = frozen ? 0 : (I.right ? 1 : 0) - (I.left ? 1 : 0);
  if (frozen) {
    const d = target - (p.x + p.w / 2);
    if (Math.abs(d) > 5) dir = Math.sign(d);
    else { p.vx = 0; p.x += d * 0.15; p.face = p.i === crate.leftIdx ? 1 : -1; }   // ease onto the mark
  }
  const MAX = 210, ACC = p.ground ? 1900 : 1300, FR = 2100;
  if (dir) { p.vx += dir * ACC * dt; p.face = dir; if (Math.sign(p.vx) !== dir) p.vx += dir * FR * dt * 0.6; }
  else { const f = (p.ground ? FR : 500) * dt; p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f; }
  p.vx = clamp(p.vx, -MAX, MAX);

  p.coyote = p.ground ? 0.1 : p.coyote - dt;
  p.buffer = (I.jumpP && !frozen) ? 0.13 : p.buffer - dt;
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = -760; p.buffer = 0; p.coyote = 0; p.ground = false; SFX.jump();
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
  // fell out of the world
  if (p.y > GH * T + 80) respawn(p, p.safe.x, p.safe.y - 8);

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
  if (crate && (crate.state === 'drumroll' || (revealT >= 0 && revealT < 3.5))) tx = crate.x + crate.w / 2 - VW / 2;
  else {
    const [a, b] = players;
    const ca = a.x + a.w / 2, cb = b.x + b.w / 2;
    tx = (ca + cb) / 2 - VW / 2;
    if (Math.abs(ca - cb) > VW - 160) tx = Math.max(ca, cb) - VW * 0.62;
    const top = Math.min(a.y, b.y);
    ty = Math.min(ty, top - 90);
  }
  tx = clamp(tx, 0, Math.max(0, GW * T - VW)); ty = clamp(ty, 0, baseCamY());
  const k = snap ? 1 : 1 - Math.pow(0.002, dt);
  cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k * 0.6);
  // keep stragglers with the group
  for (const p of players) {
    const off = p.x + p.w < cam.x - 4 || p.x > cam.x + VW + 4;
    p.offT = off ? p.offT + dt : 0;
    if (p.offT > 0.5) {
      const o = players[1 - p.i];
      respawn(p, o.x + (o.face > 0 ? -28 : 28), o.y - 60); p.offT = 0;
    }
  }
}

// ----------------------------------------------------------------- states
let state = 'title', time = 0, playT = 0, opMsg = '', previewOn = false, opHold = 0;
let editor = { tile: '#', dirty: false, hover: null, mouseDown: 0, from: 'title' };
function startGame() {
  buildWorld();
  players = [makePlayer(0), makePlayer(1)];
  palFrom = palTo = 'N'; palT = 1; revealT = -1; score = 0; playT = 0;
  updateCamera(0, true);
  state = 'play';
  playMusic(C.music);
}
function toTitle() {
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
    else if ((inp[0].start || inp[1].start || anyPadPress) && reveal) startGame();
    for (const p of players) { p.vy = Math.min(p.vy + GRAV * dt, MAXFALL); moveBody(p, dt); }
  } else if (state === 'operator') {
    if (kp('Digit1') || kp('Numpad1')) { setReveal('A'); opMsg = 'Reveal set to A (saved)'; SFX.lamp(); }
    if (kp('Digit2') || kp('Numpad2')) { setReveal('B'); opMsg = 'Reveal set to B (saved)'; SFX.lamp(); }
    if (kp('KeyC')) { setReveal(null); previewOn = false; palFrom = palTo = 'N'; palT = 1; opMsg = 'Reveal cleared'; }
    if (previewOn && reveal) palTo = reveal;
    if (kp('KeyR')) { padSlot[0] = padSlot[1] = null; opMsg = 'Controllers unassigned – press a button on pad 1, then pad 2'; }
    if (kp('KeyP')) { previewOn = !previewOn; palFrom = 'N'; palTo = reveal || 'A'; palT = previewOn ? 1 : 0; }
    if (kp('Escape') || kp('KeyO')) { previewOn = false; state = 'title'; palFrom = palTo = 'N'; palT = 1; opMsg = ''; }
  } else if (state === 'play') {
    if (kp('Escape')) { toTitle(); pressedKeys.clear(); return; }
    playT += dt;
    for (const p of players) updatePlayer(p, dt);
    playerStacking();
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
  } else if (state === 'editor') {
    updateEditor(dt);
  }
  for (const b of bumps) b.t += dt;
  bumps = bumps.filter(b => b.t < 0.2);
  flash = Math.max(0, flash - dt * 1.5);
  updateParticles(dt);
  buildPalette();
  pressedKeys.clear();
}

// ------------------------------------------------------------------ editor
const ED_TILES = ['#', 'B', '?', 'S', '-', 'o', 'e', 'C', '1', '2', '.'];
const ED_NAMES = { '#': 'ground', 'B': 'brick', '?': 'star block', 'S': 'stone', '-': 'cloud', 'o': 'coin', 'e': 'enemy', 'C': 'crate', '1': 'P1 start', '2': 'P2 start', '.': 'erase' };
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
  if (!reveal) { toTitle(); state = 'operator'; opMsg = 'Choose 1 or 2 before test-playing'; return; }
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
  ED_TILES.forEach((c, i) => { const code = i < 9 ? 'Digit' + (i + 1) : i === 9 ? 'Digit0' : 'Minus'; if (pressedKeys.has(code)) editor.tile = c; });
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
  const blob = new Blob([head + 'window.LEVEL = `\n' + rows.join('\n') + '\n`;\n'], { type: 'text/javascript' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'level.js'; a.click();
  editor.dirty = false; opMsg = 'Downloaded level.js – replace the old one in the game folder';
}

// ================================================================= DRAWING
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, P.skyTop); g.addColorStop(1, P.skyBottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  const groundY = GH * T - cam.y - 3 * T;
  // far hills
  ctx.fillStyle = P.hillFar;
  ctx.beginPath(); ctx.moveTo(0, VH);
  for (let x = 0; x <= VW; x += 8) { const wx = x + cam.x * 0.2; ctx.lineTo(x, groundY - 70 - Math.sin(wx / 140) * 40 - Math.sin(wx / 53) * 12); }
  ctx.lineTo(VW, VH); ctx.fill();
  // clouds
  for (let i = -1; i < 7; i++) {
    const span = 260, wx = cam.x * 0.35, base = Math.floor(wx / span) + i;
    const x = base * span - wx + hash(base, 1) * 120, y = 30 + hash(base, 2) * 110;
    drawCloud(x, y, 0.8 + hash(base, 3) * 0.6);
  }
  // near hills with bushes
  ctx.fillStyle = P.hillNear;
  ctx.beginPath(); ctx.moveTo(0, VH);
  for (let x = 0; x <= VW; x += 8) { const wx = x + cam.x * 0.5; ctx.lineTo(x, groundY - 10 - Math.max(0, Math.sin(wx / 110)) * 55); }
  ctx.lineTo(VW, VH); ctx.fill();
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
      if (tile(tx, ty - 1) !== '#') {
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
  else if (revealT > 0.5) f = Math.floor(time * 3) % 2 ? 5 : 0;
  const dw = 32, dh = 48;
  const sqz = p.landSquash > 0 ? p.landSquash / 0.12 : 0;
  const w = dw * (1 + sqz * 0.15), h = dh * (1 - sqz * 0.12);
  const x = Math.round(p.x + p.w / 2 - cam.x), y = Math.round(p.y + p.h - cam.y);
  // shadow marker for player number at the start
  ctx.save(); ctx.translate(x, y); if (p.face < 0) ctx.scale(-1, 1);
  if (S.ok) {
    const fw = S.base.width / 6, fh = S.base.height;
    const variant = revealT >= 0 ? S[palTo] : null;
    const t = palT;
    if (variant) {
      ctx.globalAlpha = 1 - t; ctx.drawImage(S.base, f * fw, 0, fw, fh, -w / 2, -h, w, h);
      ctx.globalAlpha = t; ctx.drawImage(variant, f * fw, 0, fw, fh, -w / 2, -h, w, h); ctx.globalAlpha = 1;
    } else if (revealT >= 0) {
      tintCan.width = fw; tintCan.height = fh;
      tctx.clearRect(0, 0, fw, fh); tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(S.base, f * fw, 0, fw, fh, 0, 0, fw, fh);
      tctx.globalCompositeOperation = 'source-atop'; tctx.globalAlpha = 0.45 * t;
      tctx.fillStyle = C.palettes[palTo].tint; tctx.fillRect(0, 0, fw, fh); tctx.globalAlpha = 1;
      ctx.drawImage(tintCan, -w / 2, -h, w, h);
    } else ctx.drawImage(S.base, f * fw, 0, fw, fh, -w / 2, -h, w, h);
  } else { ctx.fillStyle = p.i ? '#a066ff' : '#ffaa22'; ctx.fillRect(-12, -44, 24, 44); }
  ctx.restore();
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
  if (state !== 'play') return;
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
    if (near) {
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
  if (reveal) {
    if (Math.floor(time * 2) % 2) bigText('PRESS JUMP TO START', VW / 2, 260, 24, '#ffe14a', '#5a3a00');
  } else smallText('Setup needed – hold O', VW - 12, VH - 12, 12, 'rgba(255,255,255,0.7)', 'right');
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
  for (let i = 0; i < 2; i++) { const I = inp[i]; line(`Player ${i + 1}:  ${I.left ? '◀ ' : '   '}${I.right ? ' ▶' : '   '}   ${I.jump ? 'JUMP' : ''}`, '#fff', 13); }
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
    if ('#B?S-'.includes(c)) drawTile(c, x, y, i, 99);
    else if (c === '.') { ctx.fillStyle = P.skyTop; ctx.fillRect(x, y, 32, 32); ctx.strokeStyle = '#f44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + 26, y + 26); ctx.stroke(); }
    else { ctx.save(); ctx.translate(x, y); ctx.scale(c === 'C' ? 0.33 : 1, c === 'C' ? 0.5 : 1); drawEditorMarker(c, 0, 0); ctx.restore(); }
    ctx.restore();
    if (editor.tile === c) { ctx.strokeStyle = '#ffeb3b'; ctx.lineWidth = 3; ctx.strokeRect(x - 1.5, y - 1.5, 35, 35); }
    ctx.fillStyle = '#fff'; ctx.font = '9px sans-serif'; ctx.fillText(i < 9 ? i + 1 : i === 9 ? '0' : '-', x + 1, y + 10);
  });
  smallText('EDITOR  ' + ED_NAMES[editor.tile], 455, 18, 13, '#ffeb3b');
  smallText('L-click paint · R-click erase · A/D scroll · ] wider · Ctrl+S save · F2 play', 455, 34, 10, '#fff');
  if (editor.dirty) smallText('unsaved changes', VW - 8, VH - 10, 12, '#ff9d9d', 'right');
  if (opMsg && !editor.dirty) smallText(opMsg, VW - 8, VH - 10, 12, '#7dff8a', 'right');
}

function draw() {
  const s = shake * 14;
  ctx.save(); if (s) ctx.translate(rnd(-s, s), rnd(-s, s));
  drawSky();
  drawBalloons();          // behind the ground, so they rise up from behind the hills
  drawTiles();
  if (state !== 'editor') {
    for (const k of coins) if (!k.got) drawCoin(Math.round(k.x - cam.x), Math.round(k.y - cam.y + Math.sin(time * 3 + k.x) * 2), time + k.x * 0.01);
    drawCrate();
    for (const e of enemies) drawEnemy(e);
    for (const p of players) drawPlayer(p);
    drawParticles();
  }
  ctx.restore();
  drawHUD();
  if (state === 'title') drawTitle();
  if (state === 'operator') { drawTitle(); drawOperator(); }
  if (state === 'editor') drawEditorUI();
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
  crateHit: i => crateHit(players[i]), keys, tile, solid, get score() { return score; }, get palT() { return palT; },
};
})();
