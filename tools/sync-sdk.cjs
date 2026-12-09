#!/usr/bin/env node
// Keeps the LibraLink SDK in sync across the repository.
//   1) copies LIBRA_APP_SHELL_CSS from LIBRA_World_Manager.js into sdk/libra-link.js
//   2) inlines sdk/libra-link.js into every extensions/*.js between the SDK markers
// Usage: node tools/sync-sdk.cjs           (write)
//        node tools/sync-sdk.cjs --check   (exit 1 when anything is out of date)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CORE = path.join(ROOT, 'LIBRA_World_Manager.js');
const SDK = path.join(ROOT, 'sdk', 'libra-link.js');
const EXT_DIR = path.join(ROOT, 'extensions');
const CHECK = process.argv.includes('--check');

const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const stale = [];
const write = (p, next) => {
    if (read(p) === next) return;
    stale.push(path.relative(ROOT, p));
    if (!CHECK) fs.writeFileSync(p, next, 'utf8');
};

// 1) App shell CSS
const core = read(CORE);
const cssMatch = core.match(/const LIBRA_APP_SHELL_CSS = `([\s\S]*?)`;/);
if (!cssMatch) throw new Error('LIBRA_APP_SHELL_CSS not found in LIBRA_World_Manager.js');
// The shell reads the brand constants (CI colours, type scale, web fonts) by interpolation;
// the SDK has no such constants, so their literal values are inlined here.
const brandConst = (name) => {
    const m = core.match(new RegExp(`const ${name} = \`([^\`]*)\`;`));
    if (!m) throw new Error(`${name} not found in LIBRA_World_Manager.js`);
    if (m[1].includes('${')) throw new Error(`${name} must be a plain literal`);
    return m[1];
};
const BRAND = { LIBRA_WEBFONT_IMPORTS: brandConst('LIBRA_WEBFONT_IMPORTS'), LIBRA_BRAND_TOKENS: brandConst('LIBRA_BRAND_TOKENS') };
cssMatch[1] = cssMatch[1].replace(/\$\{(LIBRA_WEBFONT_IMPORTS|LIBRA_BRAND_TOKENS)\}/g, (_m, k) => BRAND[k]);
if (cssMatch[1].includes('${')) throw new Error('LIBRA_APP_SHELL_CSS may only interpolate LIBRA_WEBFONT_IMPORTS and LIBRA_BRAND_TOKENS');
let sdk = read(SDK);
const cssBlock = /\/\*<app-shell-css>\*\/[\s\S]*?\/\*<\/app-shell-css>\*\//;
if (!cssBlock.test(sdk)) throw new Error('app-shell-css markers missing in sdk/libra-link.js');
sdk = sdk.replace(cssBlock, () => `/*<app-shell-css>*/const APP_SHELL_CSS = \`${cssMatch[1]}\`;/*</app-shell-css>*/`);
write(SDK, sdk);

// 2) Inline into extensions
const sdkBody = sdk.trim();
const marker = /^([ \t]*)\/\/ <libra-link-sdk[^\n]*\n[\s\S]*?^[ \t]*\/\/ <\/libra-link-sdk>[ \t]*$/m;
const files = fs.existsSync(EXT_DIR) ? fs.readdirSync(EXT_DIR).filter(f => f.endsWith('.js')) : [];
let inlined = 0;
for (const f of files) {
    const p = path.join(EXT_DIR, f);
    const src = read(p);
    if (!marker.test(src)) continue;
    const next = src.replace(marker, (_m, indent) => sdkBody.split('\n').map(l => (l ? indent + l : l)).join('\n'));
    write(p, next);
    inlined += 1;
}

if (CHECK) {
    if (stale.length) {
        console.error(`LibraLink SDK out of date in: ${stale.join(', ')}\nRun: node tools/sync-sdk.cjs`);
        process.exit(1);
    }
    console.log(`LibraLink SDK in sync (${inlined} extension file(s)).`);
} else {
    console.log(stale.length ? `Updated: ${stale.join(', ')}` : 'Already in sync.');
}
