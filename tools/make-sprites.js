#!/usr/bin/env node
// =====================================================================
//  Generates the character sprite sheets as PNG files (no dependencies).
//  Run from the game folder:   node tools/make-sprites.js [--preview dir]
//
//  Each sheet: 6 frames of 32x48 side by side, facing right:
//     idle | run A | run B | run C | jump | celebrate
//  Tweak the colours in CHARACTERS below and run it again.
// =====================================================================
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const FW = 32, FH = 48, NF = 6;

const CHARACTERS = {
  // Botond: a bit tall, very dark brown hair swept up, dark brows, short beard,
  // cream knit sweater, blue jeans.
  player1: {
    tall: true, hairStyle: 'quiff', beard: '#22170f', collar: '#9ab6d6',
    hair: '#2a1d15', hairShade: '#1a120c', hairHi: '#4a3527', brow: '#1a120c',
    skin: '#f3cdb0', skinShade: '#ddaa88',
    top: '#7f9cc0', topShade: '#6884a8', topTrim: '#7290b6',          // a blueish shirt
    legs: '#4d73a8', legsShade: '#3a5a86', shoes: '#2c2c30',
  },
  // Nika: long straight strawberry-blonde hair, freckles, big smile,
  // navy hoodie, blue jeans, white sneakers.
  player2: {
    tall: false, hairStyle: 'long', freckles: '#cf8c66', blush: '#f2a88f',
    dress: '#8d9096', dressShade: '#74777d',                         // a long grey one-piece dress
    hair: '#e3a25c', hairShade: '#c27f3e', hairHi: '#f5c98d', brow: '#c9925a',
    skin: '#f7d9c4', skinShade: '#e4b79a',
    top: '#8d9096', topShade: '#74777d', topTrim: '#80838a',
    legs: '#5a80b5', legsShade: '#45679a', shoes: '#efefef',
  },
  // Bálint: full near-black beard with clean lines, thick dark brows, light
  // green-grey eyes, dark hair swept up, broad athletic build, white T-shirt, jeans.
  npc_balint: {
    tall: true, broad: true, hairStyle: 'swept', fullBeard: '#1c140f',
    smile: 'closed', eye: '#8fa894',
    hair: '#3a2819', hairShade: '#24180e', hairHi: '#56402b', brow: '#1c140f',
    skin: '#ecc19c', skinShade: '#d39f78',
    top: '#2f5a3c', topShade: '#244630',                             // a dark green shirt
    legs: '#4d73a8', legsShade: '#3a5a86', shoes: '#3a3a40',
  },
  // Peti: rectangular slate grey-blue glasses, tousled brown hair with
  // receding temples, short beard lighter and redder than his hair,
  // slim, mustard-yellow waffle-knit sweater.
  npc_peti: {
    tall: true, slim: true, hairStyle: 'tousled', beard: '#a8794a', glasses: true, knit: true,
    smile: 'closed', eye: '#3c4c5c',
    hair: '#6e4a2e', hairShade: '#523620', hairHi: '#8e6844', brow: '#5a3c24',
    skin: '#f4cdb3', skinShade: '#dfab8e',
    top: '#7a2333', topShade: '#5e1a27', topTrim: '#6c1f2d', collar: '#ffffff',   // wine-red sweater, white shirt under it
    legs: '#3b3f4a', legsShade: '#2c2f38', shoes: '#5a3a24',
  },
  // Johan: dark blond Swedish guy, short swept hair, clean-shaven, light blue shirt, chinos.
  npc_johan: {
    tall: true, hairStyle: 'swept', smile: 'closed', eye: '#5c7c9a',
    hair: '#a8874e', hairShade: '#86683a', hairHi: '#c4a46a', brow: '#8a6c40',
    skin: '#f4d2bb', skinShade: '#e0b398',
    top: '#ffffff', topShade: '#dfe3e8', collar: '#ffffff',          // white shirt...
    vest: '#2c4a7a', vestShade: '#223a60',                           // ...and an elegant blue waistcoat
    legs: '#c9b48a', legsShade: '#a8936a', shoes: '#4a3424',
  },
  // the rest of the friends at the party (no specific people)
  npc_friend1: {
    tall: false, hairStyle: 'long', knit: true,
    hair: '#4a2e1e', hairShade: '#331f14', hairHi: '#6a4430', brow: '#3a2418',
    skin: '#f1cfb4', skinShade: '#dcae90',
    top: '#4f7a52', topShade: '#3c5e3f', topTrim: '#46704a',
    legs: '#2f3340', legsShade: '#22252f', shoes: '#3a2a20',
  },
  npc_friend2: {
    tall: true, glasses: true, hoodie: true, smile: 'closed',
    hair: '#1e1a18', hairShade: '#100e0d', hairHi: '#3a3330', brow: '#1e1a18',
    skin: '#d9a77f', skinShade: '#bf8a62',
    top: '#7d8188', topShade: '#63666c', topTrim: '#b9bcc2',
    legs: '#3e5d86', legsShade: '#2f4868', shoes: '#ececec',
  },
  // Gábor: brown hair, dark blue shirt with tiny white dots, brown trousers
  npc_gabor: {
    tall: true, hairStyle: 'swept', smile: 'closed', collar: '#26324f', dots: '#f4f4f4',
    hair: '#6a4528', hairShade: '#4c311c', hairHi: '#8a6240', brow: '#4c311c',
    skin: '#efc6a6', skinShade: '#d8a684',
    top: '#26324f', topShade: '#1c2540',
    legs: '#7a5536', legsShade: '#614228', shoes: '#3a2a20',
  },
  // Alexandra: Johan's girlfriend, long blond hair, dark green knit
  npc_alexandra: {
    tall: false, hairStyle: 'long', smile: 'closed',
    hair: '#ecd28a', hairShade: '#cdb26a', hairHi: '#f7e7b0', brow: '#c9ad6a',
    skin: '#f6dac8', skinShade: '#e3baa2',
    top: '#f7f5f0', topShade: '#dcd8cf', dress: '#f7f5f0', dressShade: '#dcd8cf',   // a white dress
    legs: '#2f3340', legsShade: '#22252f', shoes: '#4a3424',
  },
  // Bálint's and Lili's two little boys, 3 and 1 (drawn small in the game)
  npc_kid1: {
    tall: false, hairStyle: 'swept',
    hair: '#6a4a30', hairShade: '#4e3520', hairHi: '#8a6a48', brow: '#5a3e28',
    skin: '#f4d6c0', skinShade: '#e0b89e',
    top: '#6f948e', topShade: '#5a7a75', knit: true, topTrim: '#668a84',   // grey-green teal sweater
    legs: '#4a6a8a', legsShade: '#3a5470', shoes: '#c0392b',
  },
  npc_kid2: {
    tall: false, hairStyle: 'short',
    hair: '#3a2a20', hairShade: '#281c14', hairHi: '#5a4234', brow: '#3a2a20',
    skin: '#f4d6c0', skinShade: '#e0b89e',
    top: '#6f948e', topShade: '#5a7a75', knit: true, topTrim: '#668a84',   // grey-green teal sweater
    legs: '#5a4a6a', legsShade: '#463a54', shoes: '#f2f2f2',
  },
  // two nurses at Södertälje hospital, in teal scrubs
  npc_nurse1: {
    tall: false, hairStyle: 'long', smile: 'closed',
    hair: '#5a3a26', hairShade: '#402818', hairHi: '#7a5238', brow: '#4a3020',
    skin: '#f0cdb2', skinShade: '#dbac8e',
    top: '#4f9e96', topShade: '#3d807a',
    legs: '#4f9e96', legsShade: '#3d807a', shoes: '#f2f2f2',
  },
  npc_nurse2: {
    tall: true, hairStyle: 'swept', glasses: true,
    hair: '#2a2420', hairShade: '#1a1512', hairHi: '#463c34', brow: '#2a2420',
    skin: '#c99a76', skinShade: '#ad7f5c',
    top: '#4f9e96', topShade: '#3d807a',
    legs: '#4f9e96', legsShade: '#3d807a', shoes: '#f2f2f2',
  },
  // the friend on the far right: brown hair, brown sweater, trousers a darker brown
  npc_friend3: {
    tall: true, hairStyle: 'tousled', knit: true, smile: 'closed',
    hair: '#5a3a22', hairShade: '#402816', hairHi: '#7a5434', brow: '#402816',
    skin: '#f1c9aa', skinShade: '#d9a886',
    top: '#8a5a36', topShade: '#6e4628', topTrim: '#7c5030',
    legs: '#4e3626', legsShade: '#3c291c', shoes: '#2a2020',
  },
};

// Leg poses per frame: knee and foot of the back and front leg (x, y),
// arm pose, and body bob (upper body offset).
const POSES = [
  { back: { k: [14, 39], f: [14, 46] }, front: { k: [17, 39], f: [17, 46] }, arm: 'down', bob: 0 },  // idle
  { back: { k: [12, 39], f: [9, 45] }, front: { k: [19, 39], f: [21, 46] }, arm: 'back', bob: 0 },    // run A
  { back: { k: [16, 37], f: [12, 41] }, front: { k: [16, 39], f: [16, 46] }, arm: 'down', bob: -1 },  // run B
  { back: { k: [18, 39], f: [20, 45] }, front: { k: [13, 39], f: [10, 46] }, arm: 'fwd', bob: 0 },    // run C
  { back: { k: [13, 40], f: [11, 46] }, front: { k: [20, 36], f: [19, 42] }, arm: 'jump', bob: -1 },  // jump
  { back: { k: [14, 39], f: [13, 46] }, front: { k: [17, 39], f: [18, 46] }, arm: 'cheer', bob: 0 },  // celebrate
];
// The hug after the reveal: arms around the other person, eyes closed, leaning in.
const HUG_POSE = { back: { k: [14, 39], f: [13, 46] }, front: { k: [17, 39], f: [18, 46] }, arm: 'hug', bob: 0, closedEyes: true };

const rgba = c => { c = c.replace('#', ''); return [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16)).concat(255); };

function drawFrame(sheet, f, s, pose) {
  const ox = f * FW;
  const px = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (!c || x < 0 || x >= FW || y < 0 || y >= FH) return;
    const i = (y * sheet.w + ox + x) * 4, v = rgba(c);
    for (let k = 0; k < 4; k++) sheet.buf[i + k] = v[k];
  };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); };
  const limb = (x0, y0, x1, y1, t, c) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) rect(Math.round(x0 + (x1 - x0) * k / n) - (t >> 1), Math.round(y0 + (y1 - y0) * k / n), t, 1, c);
  };

  const b = pose.bob;
  const sh = (s.tall ? 19 : 22) + b;      // shoulder line
  const hip = s.tall ? 32 : 34;           // top of the legs
  const hy = sh - 14;                     // top of the head
  const ky = s.tall ? 0 : 1;              // shorter legs: knees a bit lower
  const arms = {                          // hand position for front / back arm
    down: [[16, sh + 11], [15, sh + 11]], back: [[12, sh + 10], [20, sh + 9]], fwd: [[21, sh + 9], [12, sh + 10]],
    jump: [[25, sh - 4], [11, sh + 7]], cheer: [[25, sh - 8], [8, sh - 8]],
    hug: [[29, sh + 6], [27, sh + 2]],
  }[pose.arm];
  const raised = pose.arm === 'jump' || pose.arm === 'cheer' || pose.arm === 'hug';
  const shF = raised ? [20, sh + 1] : [16, sh + 2], shB = raised ? [12, sh + 1] : [16, sh + 2];   // raised arms go out beside the head
  const longHair = s.hairStyle === 'long';

  // long hair falls behind everything on the back
  if (longHair) {
    const flow = f >= 1 && f <= 3 ? 1 : f === 4 ? 2 : 0;
    rect(9 - flow, hy + 2, 6, 19 - flow, s.hair);
    rect(9 - flow, hy + 4, 1, 15 - flow, s.hairShade);
    rect(10 - flow, hy + 21 - flow, 4, 1, s.hairShade);
  }
  // back arm (in shade)
  limb(shB[0], shB[1], arms[1][0], arms[1][1], 3, s.topShade);
  if (s.shortSleeves) limb((shB[0] * 2 + arms[1][0]) / 3, (shB[1] * 2 + arms[1][1]) / 3, arms[1][0], arms[1][1], 3, s.skinShade);
  rect(arms[1][0] - 1, arms[1][1], 2, 2, s.skinShade);
  // legs: back leg darker
  for (const [leg, col] of [[pose.back, s.legsShade], [pose.front, s.legs]]) {
    const hx = leg === pose.back ? 14 : 17;
    limb(hx, hip, leg.k[0], leg.k[1] + ky, 4, col);
    limb(leg.k[0], leg.k[1] + ky, leg.f[0], leg.f[1] - 1, 4, col);
    rect(leg.f[0] - 2, leg.f[1], 6, 2, s.shoes);
    if (s.shoes === '#efefef') rect(leg.f[0] - 2, leg.f[1] + 1, 6, 1, '#9a9a9a');
  }
  // a long dress: flares out from the hips down to the ankles, over the legs
  if (s.dress) for (let y = hip; y <= 44; y++) { const k = Math.floor((y - hip) / 4); rect(11 - k, y, 11 + 2 * k, 1, y === 44 ? s.dressShade : s.dress); rect(11 - k, y, 1, 1, s.dressShade); }
  // torso
  const tx0 = s.broad ? 10 : 11, tw = s.broad ? 12 : s.slim ? 9 : 10;
  rect(tx0, sh, tw, hip - sh + 1, s.top);
  if (s.broad) rect(9, sh, 14, 5, s.top);              // broad, athletic shoulders
  else if (s.tall && !s.slim) rect(10, sh, 12, 3, s.top);
  rect(tx0, sh, 2, hip - sh + 1, s.topShade);
  rect(tx0, hip - 1, tw, 2, s.topShade);               // hem
  if (s.knit) for (let y = sh + 4; y < hip - 1; y += 3) rect(tx0 + 2, y, tw - 2, 1, s.topTrim);  // knit texture
  if (s.hoodie) rect(17, sh + 1, 1, 5, s.topTrim);                                              // hoodie cord
  if (s.vest) {                                        // a waistcoat over the shirt: the shirt shows at the neck
    rect(tx0 + 1, sh + 1, tw - 1, hip - sh, s.vest); rect(tx0 + 1, sh + 1, 2, hip - sh, s.vestShade);
    rect(16, sh, 2, 4, s.top); px(17, sh + 6, s.vestShade); px(17, sh + 9, s.vestShade);
  }
  if (s.dots) for (let y = sh + 2; y < hip - 1; y += 3) for (let x = tx0 + 3 + (y % 2); x < tx0 + tw; x += 3) px(x, y, s.dots);   // tiny white dots
  if (s.collar) { rect(14, sh, 2, 2, s.collar); rect(18, sh, 2, 2, s.collar); }                 // a shirt collar
  // neck + head
  rect(15, sh - 2, 3, 2, s.skinShade);
  rect(11, hy, 11, 12, s.skin);
  px(11, hy, null); px(21, hy + 11, s.skinShade);
  rect(11, hy + 10, 2, 2, s.skinShade);
  rect(13, hy + 5, 2, 3, s.skinShade);                 // ear
  px(22, hy + 6, s.skin); px(22, hy + 7, s.skinShade); // nose
  // beard
  if (s.beard) {
    rect(12, hy + 7, 3, 3, s.beard);
    rect(13, hy + 10, 9, 2, s.beard);
    rect(18, hy + 8, 4, 1, s.beard);
  }
  if (s.fullBeard) {                    // full, dense, clean cheek line
    rect(12, hy + 6, 4, 4, s.fullBeard);
    rect(15, hy + 8, 7, 4, s.fullBeard);
    rect(14, hy + 11, 8, 2, s.fullBeard);
  }
  // eyes, brows, smile
  if (pose.closedEyes) rect(17, hy + 6, 3, 1, '#2a1a12');   // happy closed eyes
  else { rect(18, hy + 5, 1, 2, '#2a1a12'); if (s.eye) px(18, hy + 5, s.eye); }
  rect(17, hy + 3, s.hairStyle === 'quiff' || s.fullBeard ? 4 : 3, 1, s.brow);
  if (s.smile === 'closed') { const m = s.fullBeard ? '#8a5a48' : '#7a3b2e'; px(17, hy + 9, m); rect(18, hy + 10, 3, 1, m); }
  else {
    px(17, hy + 9, '#7a3b2e'); rect(18, hy + 9, 2, 1, '#ffffff'); px(20, hy + 9, '#7a3b2e');
    rect(18, hy + 10, 2, 1, '#a0493a');
  }
  if (s.glasses) {                      // rectangular slate grey-blue frames
    rect(16, hy + 4, 5, 1, '#4a5d70');
    rect(16, hy + 7, 5, 1, '#6d8296');
    px(16, hy + 5, '#5f7488'); px(16, hy + 6, '#5f7488'); px(20, hy + 5, '#5f7488'); px(20, hy + 6, '#5f7488');
    px(17, hy + 5, '#a9c8e6'); px(19, hy + 5, '#a9c8e6'); px(17, hy + 6, '#bcd6ee'); px(19, hy + 6, '#bcd6ee');
    rect(13, hy + 5, 3, 1, '#5f7488');  // arm to the ear
  }
  if (s.freckles) { px(17, hy + 7, s.freckles); px(19, hy + 7, s.freckles); px(20, hy + 8, s.freckles); }
  if (s.blush) px(16, hy + 8, s.blush);
  // hair
  if (s.hairStyle === 'quiff') {          // short sides, longer top swept up
    rect(11, hy - 1, 11, 4, s.hair);
    rect(11, hy + 3, 3, 3, s.hair);
    rect(14, hy - 3, 8, 2, s.hair);
    rect(17, hy - 4, 5, 1, s.hair);
    rect(15, hy - 3, 5, 1, s.hairHi);
    px(22, hy - 2, s.hair);
  } else if (longHair) {                  // centre part, straight, framing the face
    rect(11, hy - 1, 11, 3, s.hair);
    rect(10, hy, 4, 6, s.hair);
    rect(20, hy + 1, 2, 2, s.hair);
    rect(14, hy - 1, 5, 1, s.hairHi);
    px(16, hy - 1, s.hairShade);
  } else if (s.hairStyle === 'swept') {  // thick, longer on top, swept up and back
    rect(11, hy - 1, 11, 3, s.hair);
    rect(11, hy + 2, 3, 4, s.hair);
    rect(12, hy - 3, 9, 2, s.hair);
    rect(14, hy - 4, 5, 1, s.hair);
    rect(14, hy - 3, 5, 1, s.hairHi);
  } else if (s.hairStyle === 'tousled') { // lots of volume, receding at the temples
    rect(11, hy - 1, 9, 3, s.hair);
    rect(11, hy + 2, 3, 3, s.hair);
    rect(12, hy - 4, 9, 3, s.hair);
    px(13, hy - 5, s.hair); px(16, hy - 5, s.hair); px(19, hy - 5, s.hair); px(21, hy - 3, s.hair);
    rect(14, hy - 3, 5, 1, s.hairHi);
    rect(16, hy + 1, 3, 1, s.hair);      // fuller patch in the middle of the hairline
    px(20, hy - 1, s.skin); px(21, hy - 1, s.skin); px(20, hy, s.skin); px(21, hy, s.skin);   // receding temple
  } else {                                // plain short hair
    rect(11, hy - 1, 11, 3, s.hair);
    rect(11, hy + 2, 3, 4, s.hair);
    rect(13, hy - 1, 6, 1, s.hairHi);
  }
  // front arm on top
  limb(shF[0], shF[1], arms[0][0], arms[0][1], 3, s.top);
  if (s.shortSleeves) limb((shF[0] * 2 + arms[0][0]) / 3, (shF[1] * 2 + arms[0][1]) / 3, arms[0][0], arms[0][1], 3, s.skin);
  rect(arms[0][0] - 1, arms[0][1], 2, 2, s.skin);
}

// ------------------------------------------------------------ PNG encode
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png({ w, h, buf }) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) buf.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function scaled(sheet, k, bg) {   // enlarged copy with a background, for previewing
  const w = sheet.w * k, h = sheet.h * k, buf = Buffer.alloc(w * h * 4), b = rgba(bg);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (Math.floor(y / k) * sheet.w + Math.floor(x / k)) * 4, d = (y * w + x) * 4, a = sheet.buf[s + 3] / 255;
    for (let c = 0; c < 3; c++) buf[d + c] = sheet.buf[s + c] * a + b[c] * (1 - a);
    buf[d + 3] = 255;
  }
  return { w, h, buf };
}

const root = path.join(__dirname, '..');
const pi = process.argv.indexOf('--preview'), previewDir = pi > 0 ? process.argv[pi + 1] : null;
for (const [name, spec] of Object.entries(CHARACTERS)) {
  const sheet = { w: FW * NF, h: FH, buf: Buffer.alloc(FW * NF * FH * 4) };
  POSES.forEach((pose, f) => drawFrame(sheet, f, spec, pose));
  fs.writeFileSync(path.join(root, 'assets', name + '.png'), png(sheet));
  if (name.startsWith('player')) {
    const hug = { w: FW, h: FH, buf: Buffer.alloc(FW * FH * 4) };
    drawFrame(hug, 0, spec, HUG_POSE);
    fs.writeFileSync(path.join(root, 'assets', name + '_hug.png'), png(hug));
    if (previewDir) fs.writeFileSync(path.join(previewDir, name + '_hug_x6.png'), png(scaled(hug, 6, '#a9c6ff')));
  }
  if (previewDir) fs.writeFileSync(path.join(previewDir, name + '_x6.png'), png(scaled(sheet, 6, '#a9c6ff')));
  console.log('wrote assets/' + name + '.png');
}
