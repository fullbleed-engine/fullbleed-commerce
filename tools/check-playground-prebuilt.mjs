// SPDX-License-Identifier: MIT
// The WordPress fixture must use the dependency's shipped native binary.
// Loading it directly cannot invoke the install script's node-gyp fallback.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { getPrebuiltPath } = require('fs-ext-extra-prebuilt/load-prebuilt.js');
const selected = getPrebuiltPath();
assert.ok(selected, 'Use a Node version with a bundled Playground filesystem binary.');
require(selected.path);
console.log(JSON.stringify({ node: process.version, platform: process.platform,
  arch: process.arch, prebuilt: selected.name, compilation: false }));
