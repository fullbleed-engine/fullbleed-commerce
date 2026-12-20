// SPDX-License-Identifier: MIT
import { constants } from 'node:os';

const codes = new Set([
  'ABORTED', 'TIMEOUT', 'PROCESS_FAILED', 'WORKER_FAILED', 'ENGINE_LOAD_FAILED',
  'MISSING_GLYPHS', 'PAGE_LIMIT', 'PREVIEW_FAILED', 'RENDER_FAILED',
]);

// A child can fail after returning bytes. Only the caller that has written
// the files can record a retained result. Keep the original rejection fatal.
export async function recordRender(record, file, details, render) {
  record('start', file, details);
  try {
    return await render();
  } catch (error) {
    // Never copy an error message, stack, cause or order into the journal.
    const code = codes.has(error?.code) ? error.code : 'UNKNOWN';
    const child = code === 'PROCESS_FAILED';
    record('failed', file, {
      ...details, code,
      // A worker can fail during shutdown even when the enclosing process exits cleanly.
      // Keep the observed thread status separate from the process status and signal.
      ...(code === 'WORKER_FAILED' && Number.isSafeInteger(error.exitCode)
        ? { workerExitCode: error.exitCode } : {}),
      exitCode: child && Number.isSafeInteger(error.exitCode) ? error.exitCode : null,
      signal: child && typeof error.signal === 'string' && Object.hasOwn(constants.signals, error.signal)
        ? error.signal : null,
    });
    throw error;
  }
}
