// SPDX-License-Identifier: MIT
// Only the portable template code and renderer come from the verified ZIP.
// Build inside designer/ so this page does not depend on a checkout of the app.
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';

const pkg = '../target/wordpress-release/plugin';
const assets = pkg + '/assets/generated';
const json = async name => JSON.parse(await readFile(name, 'utf8'));
const release = await json('../docs/wordpress-directory/publication.json');
const source = await json(pkg + '/source/package.json');
const declared = await json('package.json');
assert.equal(source.version, release.version);
for (const name of ['htmlparser2', 'css-tree']) {
  assert.equal(declared.devDependencies[name], source.dependencies[name]);
}
const site = 'target/site';
await mkdir(site + '/fonts', { recursive: true });
for (const name of ['documents.js', 'templates.js']) {
  await copyFile(pkg + '/source/src/' + name, 'target/' + name);
}
const sample = await json('../fixtures/order.json');
const { metafile } = await build({
  entryPoints: ['app.js'], bundle: true, format: 'esm', minify: true, legalComments: 'eof',
  metafile: true, outfile: site + '/app.js', external: ['./pdf.js'],
  define: { SAMPLE_ORDER: JSON.stringify(sample) },
});

for (const name of ['worker.js', 'engine.wasm', 'fonts/Inter-Variable.ttf',
  'fonts/BebasNeue-Regular.ttf', 'fonts/DMSerifDisplay-Regular.ttf', 'fonts/DMSerifDisplay-Italic.ttf']) {
  await copyFile(assets + '/' + name, site + '/' + name);
}
await copyFile('screen.css', site + '/screen.css');
await copyFile('../.wordpress-org/icon.svg', site + '/icon.svg');
await copyFile('node_modules/pdfjs-dist/build/pdf.min.mjs', site + '/pdf.js');
await copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', site + '/pdf.worker.js');
const page = (await readFile('index.html', 'utf8'))
  .replaceAll('PLUGIN_ZIP', release.archive.url)
  .replaceAll('PLUGIN_VERSION', release.version);
await writeFile(site + '/index.html', page);

const notices = ['../LICENSES/MIT-Fullbleed.txt', 'node_modules/pdfjs-dist/LICENSE',
  ...['FULLBLEED-LICENSE.txt', 'WASI-LICENSE.txt', 'THIRD_PARTY_NOTICES.txt',
    'EDITOR-THIRD-PARTY-NOTICES.txt', 'fonts/BebasNeue-OFL.txt', 'fonts/Inter-OFL.txt',
    'fonts/DMSerifDisplay-OFL.txt'].map(name => assets + '/' + name)];
const text = await Promise.all(notices.map(async path => path.split('/').pop() + '\n\n' + await readFile(path, 'utf8')));
await writeFile(site + '/licenses.txt', text.join('\n\n'));
console.log(`Built Fullbleed Commerce ${release.version} designer, ${Object.keys(metafile.inputs).length} modules.`);
