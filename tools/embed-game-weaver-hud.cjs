#!/usr/bin/env node
'use strict';
// Inlines assets/game-weaver-hud/*.webp into extensions/libra_game_weaver.js.
// Usage: node tools/embed-game-weaver-hud.cjs
// The HUD ships as a single .js plugin, so the 400x600 body images must be embedded.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ASSET_DIR = path.join(ROOT, 'assets', 'game-weaver-hud');
const TARGET = path.join(ROOT, 'extensions', 'libra_game_weaver.js');
const START = '  // <game-weaver-hud-assets>';
const END = '  // </game-weaver-hud-assets>';

const manifest = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'manifest.json'), 'utf8'));
const groups = { clothed: [], partial: [], underwear: [], nude: [] };
for (const entry of manifest) {
  const group = groups[entry.tier];
  if (!group) throw new Error(`unknown tier: ${entry.tier}`);
  group.push(entry.name);
}

const dataUri = (name) => {
  const file = path.join(ASSET_DIR, `${name}.webp`);
  const bytes = fs.readFileSync(file);
  if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF' || bytes.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`not a WebP file: ${file}`);
  }
  return `data:image/webp;base64,${bytes.toString('base64')}`;
};

const quoteList = (names, indent = '    ') => names.map((n) => `${indent}'${dataUri(n)}'`).join(',\n');
const block = [
  START,
  '  const HUD_BODY_IMAGES_CLOTHED = [',
  quoteList(groups.clothed),
  '  ];',
  '  const HUD_BODY_IMAGES_PARTIAL = [',
  quoteList(groups.partial),
  '  ];',
  `  const HUD_BODY_IMAGE_UNDERWEAR = '${dataUri(groups.underwear[0])}';`,
  `  const HUD_BODY_IMAGE_NUDE = '${dataUri(groups.nude[0])}';`,
  '  const HUD_BODY_IMAGE_CLOTHED = HUD_BODY_IMAGES_CLOTHED[0];',
  END
].join('\n');

const source = fs.readFileSync(TARGET, 'utf8');
const markerRe = new RegExp(`${START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
// First run: replace the legacy constants (3 clothed + underwear + nude PNG data URIs).
const legacyRe = /^ {2}const HUD_BODY_IMAGES_CLOTHED = \[[\s\S]*?^ {2}const HUD_BODY_IMAGE_UNDERWEAR = [^\n]*\n/m;

let next;
if (markerRe.test(source)) {
  next = source.replace(markerRe, block);
} else if (legacyRe.test(source)) {
  next = source.replace(legacyRe, `${block}\n`);
} else {
  throw new Error('HUD asset block not found in the extension');
}

fs.writeFileSync(TARGET, next);
const size = (s) => `${(Buffer.byteLength(s) / 1024).toFixed(0)}KB`;
const delta = Buffer.byteLength(next) - Buffer.byteLength(source);
console.log(`clothed=${groups.clothed.length} partial=${groups.partial.length} underwear=${groups.underwear.length} nude=${groups.nude.length}`);
console.log(`extension ${size(source)} -> ${size(next)} (${delta >= 0 ? '+' : ''}${(delta / 1024).toFixed(0)}KB)`);
