#!/usr/bin/env node
// =====================================================================
//  Builds ONE self-contained HTML file with everything inside it:
//  the game code, the level, the config, every sprite and the music.
//  Double-click it on any computer (Windows: opens in Edge) and play,
//  no folder, no install, no internet needed.
//
//  Run from the game folder:   node tools/make-single.js
//  Output:                     dist/Boti-and-Nika.html
// =====================================================================
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// every file in assets/ becomes a data: URL, keyed by the path the game asks for
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const assets = {};
for (const f of fs.readdirSync(path.join(root, 'assets')).sort()) {
  const mime = MIME[path.extname(f).toLowerCase()];
  if (!mime) continue;
  assets['assets/' + f] = `data:${mime};base64,` + fs.readFileSync(path.join(root, 'assets', f)).toString('base64');
}

// a tiny shim: whenever the game sets img.src / audio.src to "assets/…",
// hand it the embedded copy instead; anything not embedded behaves as before
// (e.g. optional sprites that don't exist still fail quietly, as they would online)
const shim = `
window.__ASSETS = ${JSON.stringify(assets)};
(function () {
  const map = s => (typeof s === 'string' && window.__ASSETS[s.replace(/^\\.\\//, '')]) || s;
  for (const proto of [HTMLImageElement.prototype, HTMLMediaElement.prototype]) {
    const d = Object.getOwnPropertyDescriptor(proto, 'src');
    Object.defineProperty(proto, 'src', { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { d.set.call(this, map(v)); } });
  }
  const A = window.Audio;
  window.Audio = function (src) { return src === undefined ? new A() : new A(map(src)); };
  window.Audio.prototype = A.prototype;
})();
`;

const inline = js => '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>';
let html = read('index.html');
for (const f of ['config.js', 'level.js', 'game.js']) {
  const tag = `<script src="${f}"></script>`;
  if (!html.includes(tag)) throw new Error('index.html no longer has ' + tag);
  html = html.replace(tag, () => (f === 'config.js' ? inline(shim) + '\n' : '') + inline(read(f)));
}
if (/<script src=/.test(html)) throw new Error('an external script is left in index.html');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'Boti-and-Nika.html');
fs.writeFileSync(out, html);
console.log(`wrote dist/Boti-and-Nika.html  (${(html.length / 1048576).toFixed(1)} MB, ${Object.keys(assets).length} assets inside)`);
