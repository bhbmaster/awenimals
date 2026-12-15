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
const css = ['game', 'hud', 'panels'].map((name) => read('src/' + name + '.css', 'utf8')).join('\n');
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
const licenses = [
  'THREE-LICENSE.txt',
  ...readdirSync('fonts')
    .filter((f) => f.endsWith('.txt'))
    .map((f) => 'fonts/' + f),
]
  .map((f) => read(f, 'utf8'))
  .join('\n');
const preload = 'window.files=' + JSON.stringify({ images, models }) + ';';
const js = preload + '\n' + program.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
html = html
  .replace('/*STYLES*/', () => fonts + css)
  .replace('/*GAME*/', () => js)
  .replace('<!--LICENSES-->', () => '<script type="text/plain" id="licenses">' + licenses + '</script>');
mkdirSync('dist', { recursive: true });
save('dist/index.html', html);
console.log('Built offline game in dist/index.html (' + (html.length / 1048576).toFixed(1) + ' MB)');
