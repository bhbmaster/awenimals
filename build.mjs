import { build } from 'esbuild';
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
const css = ['game', 'hud', 'panels', 'modes', 'credits'].map((name) => read('src/' + name + '.css', 'utf8')).join('\n');
let html = read('src/index.html', 'utf8');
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
const images = Object.fromEntries(
  readdirSync('art')
    .filter((f) => f.endsWith('.webp'))
    .map((f) => [f, 'data:image/webp;base64,' + read('art/' + f).toString('base64')]),
);
const models = Object.fromEntries(
  pets.map(({ id }) => [id, gzipSync(read('models/' + id + '.glb'), { level: 9 }).toString('base64')]),
);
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
  'THREE-LICENSE.txt',
  ...readdirSync('fonts')
    .filter((f) => f.endsWith('.txt'))
    .map((f) => 'fonts/' + f),
]
  .map((f) => read(f, 'utf8'))
  .join('\n');
const preload = 'window.files=' + JSON.stringify({ images, models, voices }) + ';';
const js = preload + '\n' + program.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
html = html
  .replace('__ICON__', () => 'data:image/svg+xml;base64,' + read('brand/kitten.svg').toString('base64'))
  .replace('__LOGO__', () => 'data:image/webp;base64,' + read('brand/awenimals.webp').toString('base64'))
  .replace('/*STYLES*/', () => fonts + css)
  .replace('/*GAME*/', () => js)
  .replace('<!--LICENSES-->', () => '<script type="text/plain" id="licenses">' + licenses + '</script>');
mkdirSync('dist', { recursive: true });
save('dist/index.html', html);
console.log('Built offline game in dist/index.html (' + (html.length / 1048576).toFixed(1) + ' MB)');
