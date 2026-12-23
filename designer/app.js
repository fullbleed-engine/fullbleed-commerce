// SPDX-License-Identifier: MIT
import { design, documentFor, sampleOrder } from './design.js';
import { TEMPLATE_SCHEMA } from './target/templates.js';

const byId = id => document.getElementById(id);
const selected = name => document.querySelector(`input[name="${name}"]:checked`).value;
const setRadio = (name, value) => {
  document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true;
};
const drafts = new Map();
let kind = selected('kind');
let revision = 0;
let schedule;
let cancelWorker;
let result;
let pdfTask;
let pageNumber = 1;
let drawing = 0;

function colorValue() {
  const raw = byId('hex').value.trim();
  return /^#?[0-9a-f]{6}$/i.test(raw) ? '#' + raw.slice(-6).toLowerCase() : '';
}
function syncColor() {
  const color = colorValue();
  byId('hex').setAttribute('aria-invalid', String(!color));
  if (color) byId('accent').value = color;
  byId('swatch').style.backgroundColor = color || 'transparent';
}
if (byId('accent').type !== 'color') byId('accent').hidden = true;
byId('hex').onblur = () => {
  if (colorValue()) byId('hex').value = colorValue().toUpperCase();
};

function options() {
  return { kind, paper: byId('paper').value, style: selected('style'),
    accent: colorValue(), note: byId('note').value };
}
function source() {
  return { schema: TEMPLATE_SCHEMA, html: byId('html').value, css: byId('css').value, kind };
}
function showSource(template) {
  byId('settings').hidden = !!template;
  byId('source').hidden = !template;
  byId('html').value = template?.html || '';
  byId('css').value = template?.css || '';
}
function message(text, error = false) {
  byId('status').textContent = text;
  byId('status').classList.toggle('error', error);
}
function render({ html, css }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./worker.js');
    const timer = setTimeout(() => finish(new Error('Rendering timed out. Try a shorter template.')), 30000);
    function finish(error, data) {
      clearTimeout(timer);
      worker.terminate();
      cancelWorker = undefined;
      if (error) reject(error);
      else resolve(data);
    }
    cancelWorker = () => finish(new Error('Design changed.'));
    worker.onerror = () => finish(new Error('The PDF engine could not start. Reload to try again.'));
    worker.onmessage = ({ data }) => data.ok ? finish(null, data) : finish(new Error(data.error));
    worker.postMessage({ html, css });
  });
}

async function draw(page) {
  const frame = ++drawing;
  const { pdf, pages } = result;
  pageNumber = page;
  byId('prev').disabled = page <= 1;
  byId('next').disabled = page >= pages;
  byId('preview').setAttribute('aria-busy', 'true');
  try {
    const sheet = await pdf.getPage(page);
    if (frame !== drawing) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Page ${page} of ${pages}. Read page text below.`);
    const unit = sheet.getViewport({ scale: 1 });
    const viewport = sheet.getViewport({ scale: Math.min(1600 / unit.width, 2300 / unit.height) });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const [, content] = await Promise.all([
      sheet.render({ canvasContext: canvas.getContext('2d'), viewport }).promise,
      sheet.getTextContent(),
    ]);
    if (frame !== drawing) return;
    const view = byId('paperView');
    view.replaceChildren(canvas);
    view.scrollTo(0, 0);
    byId('reader').querySelector('p').textContent = content.items.map(item => item.str + (item.hasEOL ? '\n' : '')).join('');
    byId('count').textContent = `${page} / ${pages}`;
    sheet.cleanup();
  } catch {
    if (frame === drawing) previewError();
  } finally {
    if (frame === drawing) byId('preview').setAttribute('aria-busy', 'false');
  }
}

function previewError() {
  byId('count').textContent = 'Unavailable';
  byId('preview').setAttribute('aria-busy', 'false');
  byId('paperView').replaceChildren();
  byId('reader').querySelector('p').textContent = '';
  message('Preview unavailable. Download the PDF to see the result.', true);
}

async function refresh(version) {
  try {
    const input = byId('source').hidden ? design(options()) : source();
    const order = sampleOrder(SAMPLE_ORDER, byId('sample').value === 'long');
    const { document, template } = documentFor(order, input, kind);
    const { pdf, pages } = await render(document);
    if (version !== revision) return;
    result = { template, pages, filename: document.filename, blob: new Blob([pdf], { type: 'application/pdf' }) };
    byId('pdf').disabled = byId('template').disabled = false;
    message(`${pages} ${pages === 1 ? 'page' : 'pages'} · Generated in this browser`);
    // Keep both downloads available even in browsers without PDF.js support.
    const viewer = await import('./pdf.js');
    if (version !== revision) return;
    viewer.GlobalWorkerOptions.workerSrc = './pdf.worker.js';
    pdfTask = viewer.getDocument({ data: pdf, useSystemFonts: false, isEvalSupported: false });
    const file = await pdfTask.promise;
    if (version !== revision) return;
    result.pdf = file;
    await draw(1);
  } catch (error) {
    if (version !== revision) return;
    if (result) return previewError();
    message(error.message || 'Check the template and try again.', true);
    byId('preview').setAttribute('aria-busy', 'false');
    byId('count').textContent = 'Check design';
    byId('paperView').replaceChildren();
  }
}

function changed(delay = 250) {
  const version = ++revision;
  drawing++;
  clearTimeout(schedule);
  cancelWorker?.();
  result = null;
  if (pdfTask) pdfTask.destroy().catch(() => {});
  pdfTask = undefined;
  byId('pdf').disabled = byId('template').disabled = true;
  byId('prev').disabled = byId('next').disabled = true;
  syncColor();
  byId('reader').querySelector('p').textContent = '';
  byId('preview').setAttribute('aria-busy', 'true');
  byId('count').textContent = 'Rendering…';
  message('Preparing your PDF…');
  schedule = setTimeout(() => refresh(version), delay);
}

document.querySelector('.panel').addEventListener('input', event => {
  if (event.target.id === 'accent') byId('hex').value = event.target.value.toUpperCase();
  if (event.target.name === 'kind') {
    drafts.set(kind, { ...options(), hex: byId('hex').value, template: byId('source').hidden ? null : source() });
    kind = selected('kind');
    const draft = drafts.get(kind);
    if (draft) {
      byId('paper').value = draft.paper;
      setRadio('style', draft.style);
    }
    byId('hex').value = draft?.hex ?? (colorValue() || '#c5542d').toUpperCase();
    byId('note').value = draft?.note || '';
    showSource(draft?.template);
  }
  changed();
});
byId('customize').onclick = () => {
  try {
    showSource(design(options()));
    byId('html').focus();
  } catch (error) {
    message(error.message, true);
  }
};
byId('back').onclick = () => {
  const original = design(options());
  const current = source();
  if ((original.html !== current.html || original.css !== current.css)
      && !window.confirm('Discard your HTML and CSS edits and return to the previous print style?')) return;
  showSource(null);
  byId('customize').focus();
  changed(0);
};
byId('prev').onclick = () => draw(pageNumber - 1);
byId('next').onclick = () => draw(pageNumber + 1);
byId('zoom').onclick = event => {
  const on = byId('paperView').classList.toggle('large');
  event.currentTarget.setAttribute('aria-pressed', String(on));
  event.currentTarget.textContent = on ? 'Fit page' : 'Zoom in';
};
function download(file, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
byId('pdf').onclick = () => download(result.blob, result.filename);
byId('template').onclick = () => {
  const file = new Blob([JSON.stringify(result.template, null, 2)], { type: 'application/json' });
  download(file, `fullbleed-${kind}-template.json`);
  byId('transfer').open = true;
  message('Open the JSON file with Import template in WooCommerce.');
};
changed(0);
