// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { design, documentFor, sampleOrder } from './design.js';

const order = JSON.parse(await readFile('../fixtures/order.json', 'utf8'));
const defaults = { style: 'studio', accent: '#c5542d', paper: 'A4', kind: 'order-summary', note: '' };

for (const kind of ['order-summary', 'packing-slip']) {
  for (const style of ['studio', 'press', 'line']) {
    for (const paper of ['A4', 'Letter']) {
      test(`${kind} / ${style} / ${paper} keeps design separate from either order`, () => {
        const template = design({ ...defaults, kind, paper, style, note: 'Thank you <3 & $&' });
        const file = JSON.stringify(template);
        assert.match(file, /{{order\.number}}/);
        assert.doesNotMatch(file, /Alex Morgan|Cedar|CF-104|282\.96|Example Street/);
        const long = sampleOrder(order, true);
        const { document, template: exported } = documentFor(long, JSON.parse(file), kind);
        assert.deepEqual(exported, template);
        assert.equal(order.items.length, 2);
        assert.equal((document.html.match(/Linen swatch/g) || []).length, 36);
        assert.match(document.html, /Thank you &lt;3 &amp; \$&amp;/);
        assert.ok(document.css.includes(`size: ${paper}`));
        assert.ok(document.css.includes(defaults.accent));
        assert.doesNotMatch(document.css, /ACCENT/);
        assert.match(document.html, /CF-1043/);
        if (kind === 'packing-slip') {
          assert.match(file, /shipping\.name/);
          assert.doesNotMatch(file, /customer\.|item\.total|total\.amount/);
          assert.doesNotMatch(document.html, /USD|\$5\.00|\$192\.00/);
        } else {
          assert.match(document.html, /\$192\.00/);
        }
      });
    }
  }
}

test('use plugin validation for edited store templates', () => {
  const template = design(defaults);
  for (const html of ['<script>bad()</script>', '<img src="https://example.org/logo.jpg">', '{{misspelled}}']) {
    assert.throws(() => documentFor(order, { ...template, html }, template.kind));
  }
  assert.throws(() => documentFor(order, { ...template, css: '@import "style.css"' }, template.kind));
  assert.throws(() => documentFor(order, template, 'packing-slip'));
  assert.throws(() => design({ ...defaults, note: '{{customer.address}}' }));
  assert.throws(() => design({ ...defaults, accent: 'red' }));
  assert.match(design(defaults).html, /{{document.footer}}/);
});
