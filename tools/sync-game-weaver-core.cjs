#!/usr/bin/env node
'use strict';

/*
 * Inline the unified scene core into the single-file Game Weaver RisuAI plugin.
 * Source of truth: tools/game-weaver-core.js
 * Target: extensions/libra_game_weaver.js
 *
 * Usage: node tools/sync-game-weaver-core.cjs
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const targetPath = path.join(root, 'extensions', 'libra_game_weaver.js');
const corePath = path.join(root, 'tools', 'game-weaver-core.js');
const PREFIX = '// <libra-game-weaver-core version=';
const CLOSE = '// </libra-game-weaver-core>';

const target = fs.readFileSync(targetPath, 'utf8');
const core = fs.readFileSync(corePath, 'utf8').replace(/\r?\n/g, '\r\n');
const version = core.match(/const VERSION = '([^']+)'/)[1];
const OPEN = PREFIX + '"' + version + '">';
const block = `${OPEN}\r\n// Source of truth: tools/game-weaver-core.js (inlined for the single-file RisuAI plugin).\r\n${core}\r\n${CLOSE}`;

let next;
const start = target.indexOf(PREFIX);
if (start >= 0) {
  const end = target.indexOf(CLOSE, start);
  if (end < 0) throw new Error('core close marker not found');
  next = target.slice(0, start) + block + target.slice(end + CLOSE.length);
} else {
  const marker = "(() => {\r\n  'use strict';";
  const index = target.indexOf(marker);
  if (index < 0) throw new Error('extension IIFE not found');
  next = target.slice(0, index) + block + '\r\n\r\n' + target.slice(index);
}

fs.writeFileSync(targetPath, next, 'utf8');
console.log(`synced ${path.relative(root, corePath)} -> ${path.relative(root, targetPath)} (${core.length} chars)`);
