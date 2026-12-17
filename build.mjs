import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync as read, writeFileSync as save, mkdirSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pets } from './src/pets.js';
const program = await build({
  entryPoints: ['src/game.js'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2021',
  legalComments: 'none',
});
// The page has a single style sheet, including when opened directly from
// disk. Later rules specialize the base HUD for overlays and practice.
const css = ['game', 'hud', 'panels', 'modes', 'credits', 'training', 'tally', 'stats']
  .map((name) => read('src/' + name + '.css', 'utf8')).join('\n');
const template = read('src/index.html', 'utf8');
const fontNames = {
  anton: 'Title',
  'ibm-plex-mono': 'Mono',
  'barlow-condensed-latin-700': 'Tall',
  'barlow-condensed-latin-800': 'Impact',
  barlow: 'Body',
};
const fonts = readdirSync('fonts')
  .filter((f) => f.endsWith('.woff2'))
  .map((f) => {
    const name = Object.keys(fontNames).find((prefix) => f.startsWith(prefix));
    return (
      '@font-face{font-family:' +
      fontNames[name] +
      ';src:url(data:font/woff2;base64,' +
      read('fonts/' + f).toString('base64') +
      ') format("woff2");font-weight:100 1000}'
    );
  })
  .join('');
const art = readdirSync('art')
  .filter((f) => f.endsWith('.webp'))
  .sort()
  .map((f) => [f, read('art/' + f)]);
const rigs = pets.map(({ id }) => [id, gzipSync(read('models/' + id + '.glb'), { level: 9 })]);
const logo = read('brand/awenimals.webp');
const touchIcon = read('brand/apple-touch-icon.png');
// Short mono WAVs can start on the first gesture. Store the raw 16-bit
// samples so playback needs no network request or asynchronous codec.
const voices = Object.fromEntries(
  readdirSync('audio')
    .filter((f) => f.endsWith('.wav'))
    .sort()
    .map((f) => {
      const wav = read('audio/' + f);
      if (
        wav.length < 46 ||
        wav.toString('ascii', 0, 4) !== 'RIFF' ||
        wav.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
        wav.readUInt32LE(16) !== 16 ||
        wav.readUInt16LE(20) !== 1 ||
        wav.readUInt16LE(22) !== 1 ||
        wav.readUInt32LE(24) !== 24000 ||
        wav.readUInt16LE(34) !== 16 ||
        wav.toString('ascii', 36, 40) !== 'data' ||
        wav.readUInt32LE(40) !== wav.length - 44 ||
        wav.length % 2
      )
        throw new Error('Re-export ' + f + ' as a metadata-free 24 kHz mono PCM16 WAV. See audio/README.md.');
      return [f.slice(0, -4), wav.subarray(44).toString('base64')];
    }),
);
const licenses = [
  'LICENSE',
  'audio/LICENSE.txt',
  'third-party/threejs-MIT.txt',
  'third-party/fflate-MIT.txt',
  ...readdirSync('fonts')
    .filter((f) => f.endsWith('.txt'))
    .map((f) => 'fonts/' + f),
]
  .map((f) => read(f, 'utf8'))
  .join('\n');
const layout = template
  .replace('__ICON__', () => 'data:image/svg+xml;base64,' + read('brand/kitten.svg').toString('base64'))
  .replace('/*FONTS*/', () => fonts)
  .replace('/*STYLES*/', () => css)
  .replace('<!--LICENSES-->', () => '<script type="text/plain" id="licenses">' + licenses + '</script>');

// Keep Credits in both builds tied to the same release as the package.
const { version } = JSON.parse(read('package.json', 'utf8'));
function page(path, logoURL, files, { web = false } = {}) {
  const preload = 'window.files=' + JSON.stringify({ ...files, voices, version }) + ';\n';
  const script = preload + program.outputFiles[0].text;
  // Apple Messages reads the initial HTML with a 1 MB budget. Keep the
  // code and voice samples together in a cacheable file for the web.
  // https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages
  const game = web
    ? `<script src="${asset('game.js', script)}"></script>`
    : `<script>${script.replace(/<\/script/gi, '<\\/script')}</script>`;
  const iconURL = web
    ? asset('apple-touch-icon.png', touchIcon)
    : 'data:image/png;base64,' + touchIcon.toString('base64');
  const html = layout
    .replace('__TOUCH_ICON__', () => iconURL)
    .replace('__LOGO__', () => logoURL)
    .replace('<!--GAME-->', () => game);
  const bytes = Buffer.byteLength(html);
  if (web && bytes > 1_000_000) throw new Error('Web page exceeds the Messages preview budget.');
  save(path, html);
  console.log('Built ' + path + ' (' + (bytes / 1048576).toFixed(1) + ' MB)');
}

// Keep the standalone copy fully playable from a file URL.
mkdirSync('dist/web/assets', { recursive: true });
const inlineImage = (bytes) => 'data:image/webp;base64,' + bytes.toString('base64');
page('dist/index.html', inlineImage(logo), {
  images: Object.fromEntries(art.map(([name, bytes]) => [name, inlineImage(bytes)])),
  models: Object.fromEntries(rigs.map(([id, bytes]) => [id, bytes.toString('base64')])),
});

// Relative paths work both under a Pages project prefix and on a custom domain.
// Hash the actual payload so an updated model never reuses a stale cached URL.
function asset(name, bytes) {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const filename = name.replace(/\.(webp|bin|png|js|wav)$/, '.' + hash + '.$1');
  save('dist/web/assets/' + filename, bytes);
  return 'assets/' + encodeURIComponent(filename);
}

page('dist/web/index.html', asset('awenimals.webp', logo), {
  images: Object.fromEntries(art.map(([name, bytes]) => [name, asset(name, bytes)])),
  modelURLs: Object.fromEntries(rigs.map(([id, bytes]) => [id, asset(id + '.bin', bytes)])),
}, { web: true });

// The comparison uses real frames from both builds. Keep these files out of
// the game's preload. Only opening the gallery should download portraits.
const gallery = read('preview/lab/index.html', 'utf8')
  .replace('/*FONTS*/', () => fonts)
  .replace('<!--LICENSES-->', () => '<script type="text/plain" id="licenses">' + licenses + '</script>')
  .replaceAll('__ICON__', () => 'data:image/png;base64,' + touchIcon.toString('base64'))
  .replace('__LOGO__', () => inlineImage(logo));
const shots = JSON.parse(read('preview/lab/shots.json'));
function compare(path, web) {
  function media(file) {
    const bytes = read('preview/lab/' + file);
    if (web) return '../' + asset('compare-' + file.split('/').pop(), bytes);
    if (file.endsWith('.wav')) return 'data:audio/wav;base64,' + bytes.toString('base64');
    return inlineImage(bytes);
  }
  const animals = shots.map(({ id, stage, face, move, changed }) => ({
    id, name: pets.find(p => p.id === id).name, stage, face, move,
    main: media('frames/' + id + '-main.webp'),
    lab: media('frames/' + id + '-lab.webp'),
    original: media('sounds/' + id + '-main.wav'),
    revised: changed ? media('sounds/' + id + '-lab.wav') : null,
  }));
  save(path, gallery.replace('__ANIMALS__', () => JSON.stringify(animals).replaceAll('<', '\\u003c')));
}
mkdirSync('dist/web/compare', { recursive: true });
compare('dist/web/compare/index.html', true);
compare('dist/compare.html', false);
