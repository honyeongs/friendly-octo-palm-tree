import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const threeDir = path.resolve(path.dirname(require.resolve('three')), '..');
const runtime = await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['parcel/runtime-entry.js'],
  tsconfigRaw: {},
  bundle: true,
  format: 'esm',
  minify: true,
  write: false,
  legalComments: 'inline',
});
const encoded = Buffer.from(runtime.outputFiles[0].contents).toString('base64');
const license = await readFile(path.join(threeDir, 'LICENSE'), 'utf8');
const read = (name) => readFile(path.join(root, 'parcel', name), 'utf8');
const parts = [
  'world',
  'spatial',
  'graphics',
  'districts',
  'fleet',
  'postoffice',
  'progression',
  'vehicle',
  'traffic',
  'contracts',
  'festival',
  'orders',
  'fuel',
  'save',
  'ui',
  'navigation',
  'audio',
  'school',
  'explore',
  'development',
  'courier',
  'seasons',
  'ledger',
  'sunlight',
  'village',
  'dashboard',
];
// These source sections share a single private module scope in the distributed HTML.
const data = await read('src/data.js');
const core = (await read('src/core.js')).replace('// DATA_BLOCK', () => data);
const gameplay = [
  core,
  ...(await Promise.all(parts.map((name) => read('src/' + name + '.js')))),
  'init();',
  await read('tests/release.js'),
].join('\n');
await esbuild.transform(gameplay, { format: 'esm', target: 'es2022' });
const css = await read('src/presentation.css');
const source = (await read('game.html'))
  .replace('</style>', () => css + '\n</style>')
  .replace('/* PARCEL_SOURCE */', () => gameplay);
const html = source.replace(
  '<!-- PARCEL_RUNTIME -->',
  '<!-- Bundled Three.js 0.169.0. ' +
    license.replaceAll('--', '—') +
    ' -->\n<script id="parcelRuntime" type="application/octet-stream">' +
    encoded +
    '</script>',
);
await writeFile(path.join(root, 'index.html'), html);
console.log(
  JSON.stringify({
    file: 'index.html',
    bytes: Buffer.byteLength(html),
    externalRuntimeRequests: 0,
  }),
);
