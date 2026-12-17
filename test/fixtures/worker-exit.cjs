// SPDX-License-Identifier: MIT
// The isolated renderer and its worker inherit this test preload. Let the
// worker render normally and post its result, then fail during shutdown.
const { isMainThread } = require('node:worker_threads');
if (!isMainThread) process.once('beforeExit', () => process.exit(17));
