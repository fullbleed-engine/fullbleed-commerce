// SPDX-License-Identifier: MIT
// Retain real PDFs so an independent reader can check page membership and data.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { version, engineVersion, renderPdf } from 'fullbleed';
import { renderOrder } from '../src/node.js';
import { starterTemplate, buildDocument } from '../src/documents.js';
import { designs } from '../pro/designs.js';
import { recordRender } from './pagination-journal.mjs';

const out = process.argv[2] || 'output/pagination';
// GDB must observe the process that owns the WASM worker. This opt-in path is
// only for the synthetic diagnostic harness; Commerce always isolates renders.
const diagnosticWorker = process.argv.includes('--diagnostic-worker');
const render = diagnosticWorker ? async (order, options = {}) => {
  const { previewDpi = 0, ...documentOptions } = options;
  const document = buildDocument(order, documentOptions);
  return renderPdf({ html: document.html, css: document.css, maxPages: 30, timeoutMs: 30000, previewDpi, isolation: 'worker' });
} : renderOrder;
await mkdir(out, { recursive: true });
// Keep a bounded, synchronous journal: a native crash cannot flush JS buffers.
// This runner only accepts checked-in synthetic fixtures, never merchant orders.
const progress = `${out}/progress.jsonl`;
writeFileSync(progress, '');
const started = performance.now();
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (phase, file, details = {}) => appendFileSync(progress, JSON.stringify({
  phase, file, elapsedMs: Math.round(performance.now() - started), rss: process.memoryUsage.rss(), ...details,
}) + '\n');
await writeFile(`${out}/runtime.json`, JSON.stringify({
  schema: 'fullbleed.commerce-pagination-runtime.v1', checkedAt: new Date().toISOString(),
  platform: process.platform, arch: process.arch, versions: process.versions,
  packageVersion: version, engineVersion, isolation: diagnosticWorker ? 'worker' : 'process',
  packageLockSha256: digest(await readFile('package-lock.json')),
  engineManifest: JSON.parse(await readFile(new URL('../dist/build.json', import.meta.resolve('fullbleed')), 'utf8')),
}, null, 2) + '\n');
const fixture = JSON.parse(await readFile('fixtures/order.json', 'utf8'));
const counts = [1, 7, 8, 9, 15, 16, 17, 23, 24, 25, 31, 32, 33, 48, 60];
const documents = [];
function orderFor(count) {
  const order = structuredClone(fixture);
  order.number = 'PAGINATION-13';
  order.items = Array.from({ length: count }, (_, i) => ({
    ...fixture.items[i % fixture.items.length], sku: `CHECK-${String(i + 1).padStart(3, '0')}`,
  }));
  // Merchant-supplied display amounts are intentionally not recalculated.
  order.totals = [{ label: 'Subtotal', amount: '$4,320.00' }, { label: 'Shipping', amount: '$12.00 via Standard delivery' }, { label: 'Total', amount: '$4,332.00', emphasis: true }];
  return order;
}
for (const [name, design] of Object.entries({ studio: undefined, ...designs })) {
  for (const paper of ['A4', 'Letter']) {
    for (const mode of ['built-in', 'starter']) {
      for (const count of counts) {
        const order = orderFor(count);
        const options = { kind: 'order-summary', paper, design };
        if (mode === 'starter') options.template = starterTemplate(options);
        const previewDpi = count === 32 ? 72 : 0;
        const stem = `${name}-${paper}-${mode}-${count}`;
        const result = await recordRender(record, `${stem}.pdf`,
          { design: name, paper, mode, items: count, previewDpi },
          () => render(order, { ...options, previewDpi }));
        assert.equal(result.missingGlyphs, 0);
        await writeFile(`${out}/${stem}.pdf`, result.pdf);
        const preview = result.previews.at(-1);
        if (preview) await writeFile(`${out}/${stem}-last.png`, preview);
        documents.push({ file: `${stem}.pdf`, design: name, paper, mode, items: count, pages: result.pages, missingGlyphs: result.missingGlyphs, engineVersion: result.engineVersion, sha256: createHash('sha256').update(result.pdf).digest('hex') });
        record('retained', `${stem}.pdf`, {
          pages: result.pages, sha256: documents.at(-1).sha256,
          ...(preview ? { previewSha256: digest(preview) } : {}),
        });
      }
      console.log(`${name} ${paper} ${mode}: ${counts.length} PDFs retained`);
    }
  }
}
// An existing merchant template remains authoritative, even when its old
// pagination differs from the new defaults. Retain the historical hash and a
// separately reviewed baseline for each engine's PDF/font serialization.
const saved = JSON.parse(await readFile('fixtures/pagination-saved-template.json', 'utf8'));
const unchanged = await recordRender(record, 'saved-011.pdf',
  { items: 32, mode: 'saved', previewDpi: 0 },
  () => render(orderFor(32), { template: saved.template }));
const expectedSha256 = saved.expectedPdfByEngine[engineVersion];
const savedTemplate = { file: 'saved-011.pdf', engineVersion, sha256: createHash('sha256').update(unchanged.pdf).digest('hex'), expectedSha256: expectedSha256 ?? null };
await writeFile(`${out}/${savedTemplate.file}`, unchanged.pdf);
record('retained', savedTemplate.file, { pages: unchanged.pages, sha256: savedTemplate.sha256 });
await writeFile(`${out}/rendered.json`, JSON.stringify({ schema: 'fullbleed.commerce-pagination.v1', checkedAt: new Date().toISOString(), documents, savedTemplate }, null, 2) + '\n');
// Retain the unapproved output for inspection, while keeping the release gate closed.
assert.ok(expectedSha256, 'Review the saved-template output before adding an engine baseline.');
assert.equal(savedTemplate.sha256, savedTemplate.expectedSha256, 'Existing saved template PDF changed.');
record('complete', null, { documents: documents.length + 1 });
