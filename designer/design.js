// SPDX-License-Identifier: MIT
import { buildDocument, escapeHtml, starterTemplate } from './target/documents.js';
import { validateTemplate } from './target/templates.js';

const styles = {
  studio: '',
  press: `
    .masthead { border-bottom:2pt solid #24334a; }
    .hero { padding:14pt 17pt; background:#24334a; color:white; margin:16pt 0 20pt; }
    .hero .eyebrow, .status { color:#e1e7f2; }
    h1 { font-family:'Bebas Neue'; font-size:49pt; }
    th { background:#24334a; }
    .packing-note { background:#f1f4f8; }
  `,
  line: `
    .hero { padding:0 0 12pt; margin:18pt 0; border:0; border-bottom:2pt solid ACCENT; }
    .brand { font-family:'DM Serif Display'; font-size:18pt; }
    h1 { font-family:Inter; font-weight:650; font-size:32pt; }
    th { color:#292828; background:#f3f1ed; border-bottom:1.5pt solid ACCENT; }
    td { padding:4pt 8pt; }
    .sku { margin-top:1pt; }
    .packing-note { background:#f3f1ed; }
  `,
};

// These settings create editable print CSS, including the chosen paper size.
// Keep every order value dynamic when the design moves to a store.
export function design({ kind, paper, style, accent, note }) {
  if (!Object.hasOwn(styles, style)) throw new Error('Choose a print style.');
  if (!/^#[0-9a-f]{6}$/i.test(accent)) throw new Error('Enter a six-digit hex color such as #C5542D.');
  if (note.includes('{{') || note.length > 120) throw new Error('Use a short closing note without template fields.');
  const template = starterTemplate({ kind, paper, accent });
  const extra = styles[style].replaceAll('ACCENT', accent);
  template.css += extra + `
    .eyebrow { letter-spacing:normal; }
    .packing-note { border-top:2pt solid ${accent}; }
    .packing-closing, .footer { overflow-wrap:anywhere; }
  `;
  if (note.trim()) template.html = template.html.replace('{{document.footer}}', () => escapeHtml(note.trim()));
  return { ...validateTemplate(template, kind), kind };
}

export function documentFor(order, input, kind) {
  if (input.kind && input.kind !== kind) throw new Error('Choose a matching document type.');
  const template = { ...validateTemplate(input, kind), kind };
  const document = buildDocument(order, { kind, template });
  return { template, document };
}

export function sampleOrder(order, long) {
  if (!long) return order;
  const items = Array.from({ length: 36 }, (_, i) => ({
    name: `Linen swatch / Collection ${String(i + 1).padStart(2, '0')}`,
    sku: `SET-${101 + i}`, quantity: '1', total: '$5.00',
  }));
  return { ...order, number: 'CF-1043', items, totals: [
    { label: 'Subtotal', amount: '$180.00' },
    { label: 'Shipping', amount: '$12.00' },
    { label: 'Total', amount: '$192.00', emphasis: true },
  ] };
}
