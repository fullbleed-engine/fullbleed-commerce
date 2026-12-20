// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { recordRender } from '../tools/pagination-journal.mjs';

const file = 'contrast-A4-starter-32.pdf';
const details = { design: 'contrast', paper: 'A4', mode: 'starter', items: 32, previewDpi: 72 };

test('a render is only a start until the caller has written its output', async () => {
  const events = [];
  const result = { pdf: new Uint8Array([37]) };
  const actual = await recordRender((...args) => events.push(args), file, details, async () => {
    assert.deepEqual(events, [['start', file, details]]);
    return result;
  });
  assert.equal(actual, result);
  assert.deepEqual(events, [['start', file, details]]);
});

for (const [reason, fields, code, exitCode, signal, worker = {}] of [
  ['signal', { code: 'PROCESS_FAILED', exitCode: null, signal: 'SIGSEGV' }, 'PROCESS_FAILED', null, 'SIGSEGV'],
  ['numeric status', { code: 'PROCESS_FAILED', exitCode: 139, signal: null }, 'PROCESS_FAILED', 139, null],
  ['worker without status', { code: 'WORKER_FAILED', signal: 'SIGTERM' }, 'WORKER_FAILED', null, null],
  ['worker shutdown', { code: 'WORKER_FAILED', exitCode: 17, signal: 'SIGTERM' },
    'WORKER_FAILED', null, null, { workerExitCode: 17 }],
  ['worker without a reply', { code: 'WORKER_FAILED', exitCode: 0 },
    'WORKER_FAILED', null, null, { workerExitCode: 0 }],
  ['invalid worker status', { code: 'WORKER_FAILED', exitCode: '17' }, 'WORKER_FAILED', null, null],
  ['unrelated status', { code: 'ABORTED', exitCode: 17 }, 'ABORTED', null, null],
  ['invalid fields', { code: 'PROCESS_FAILED', signal: 'unknown', exitCode: 'unknown' }, 'PROCESS_FAILED', null, null],
  ['unknown code', { code: 'untrusted' }, 'UNKNOWN', null, null],
]) {
  test(`journal preserves the rejection and limits metadata for ${reason}`, async () => {
    const events = [];
    // Synthetic fields only. No process receives a signal in this test.
    const error = Object.assign(new Error('private details', { cause: 'private cause' }), fields);
    const call = recordRender((...args) => events.push(args), file, details, async () => { throw error; });
    await assert.rejects(call, actual => actual === error);
    assert.deepEqual(events, [
      ['start', file, details],
      ['failed', file, { ...details, code, exitCode, signal, ...worker }],
    ]);
  });
}

test('a synchronous failure records the saved fixture without losing the original error', async () => {
  const events = [];
  const saved = { items: 32, mode: 'saved', previewDpi: 0 };
  const error = new Error('synthetic');
  const call = recordRender((...args) => events.push(args), 'saved-011.pdf', saved, () => { throw error; });
  await assert.rejects(call, actual => actual === error);
  assert.deepEqual(events.at(-1), ['failed', 'saved-011.pdf', { ...saved, code: 'UNKNOWN', exitCode: null, signal: null }]);
});
