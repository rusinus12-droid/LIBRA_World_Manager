'use strict';

// 에셋 보기: 실제 이미지 썸네일, 자세히 보기, 다운로드 링크, 선택 유지.
// Chrome 화면 없이 플러그인의 에셋 창 코드를 그대로 돌린다.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const plugin = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8').replaceAll('\r', '');
const portion = (a, b) => {
  const i = plugin.indexOf(a), j = plugin.indexOf(b, i + a.length);
  assert.ok(i >= 0 && j > i, 'missing ' + a);
  return plugin.slice(i, j);
};
const desk = portion('const assetDesk = {', '// <rpg-field>');
const loader = portion('const bytesToBase64 =', '// 실제로 로드 가능한 에셋만');
const wiring = portion('const collectPayload =', 'const paintFromInput =');
const css = portion('const APP_SHELL_CSS = ', ';/*</app-shell-css>*/').replace(/@import[^\n]+/g, '');

async function page() {
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const png = (w, h, hue, label) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = 'hsl(' + hue + ',45%,45%)'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'bold ' + Math.round(w / 9) + 'px sans-serif'; g.textAlign = 'center';
    g.fillText(label, w / 2, h / 2);
    return Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]), ch => ch.charCodeAt(0));
  };
  const names = Array.from({ length: 30 }, (_, i) => 'hy_sample_' + String(i + 1).padStart(2, '0'));
  const catalog = names.map((name, i) => ({ key: 'assets/' + name + '.png', name, owner: '혜연', extension: 'png', hue: i * 37 % 360 }));
  catalog[3] = { ...catalog[3], key: 'assets/missing.png' };
  window.getHostApi = () => ({ readImage: async key => {
    const a = catalog.find(x => x.key === key || x.key.endsWith('/' + key));
    return !a || a.key.includes('missing') ? null : png(600, 900, a.hue, a.name);
  } });
  const store = new Map();
  window.sdk = { storage: { getItem: async k => store.get(k), setItem: async (k, v) => { store.set(k, v); } } };
  window.collectAssets = async () => catalog;
  const host = document.querySelector('#body');
  const render = async () => {
    const memo = memoScroll(document.body), html = await assetDeskHtml('chat');
    host.innerHTML = html;
    restoreScroll(document.body, memo);
  };
  let pending = Promise.resolve();
  document.body.addEventListener('click', event => {
    const node = event.target.closest('[data-ext-action]');
    if (!node) return;
    pending = assetDeskAction(node.getAttribute('data-ext-action'), collectPayload(node, document.body), 'chat').then(render);
  });
  const hit = async selector => { const el = document.querySelector(selector); check(el, 'no ' + selector); el.click(); await pending; };
  const action = name => '[data-ext-action=gw3-assets-' + name + ']';

  await render();
  await hit(action('open'));
  const images = [...host.querySelectorAll('img')];
  check(images.length === 23, 'thumbnails ' + images.length);
  check(images.every(img => img.src.startsWith('data:image/')), 'thumbnail source');
  await Promise.all(images.map(img => img.decode()));
  check(images[0].naturalHeight === 240 && images[0].naturalWidth === 160, 'downscale ' + images[0].naturalWidth + 'x' + images[0].naturalHeight);
  check(host.textContent.includes('미리보기 없음'), 'missing placeholder');
  check(fullAssetCache.size === 0, 'stage cache grew');

  document.querySelector('[name=art1]').checked = true;
  document.querySelector('[name=artOwner]').value = '혜연';
  if (location.hash === '#grid') return 'grid';

  await hit('[title="자세히 보기"]');
  let view = document.querySelector('[data-art-detail]');
  check(view, 'detail');
  const big = view.querySelector('img');
  await big.decode();
  check(big.naturalWidth === 600 && big.naturalHeight === 900, 'full size ' + big.naturalWidth);
  const box = big.getBoundingClientRect();
  check(box.height > 400 && box.bottom <= innerHeight && box.right <= innerWidth, 'fits screen ' + box.height);
  const link = view.querySelector('a[data-art-download]');
  check(link.getAttribute('download') === 'hy_sample_01.png' && link.href.startsWith('data:image/png;base64,'), 'download link');
  check(link.getBoundingClientRect().bottom <= innerHeight, 'download visible');
  if (location.hash === '#detail') return 'detail';

  await hit(action('detailNext'));
  check(document.querySelector('[data-art-detail] b').textContent === 'hy_sample_02', 'next');
  await hit(action('detailPrev'));
  await hit(action('detailPrev'));
  check(document.querySelector('[data-art-detail] b').textContent === 'hy_sample_30', 'wrap to last page item');
  await hit(action('zoom'));
  check(document.querySelector('[data-art-detail] img').getBoundingClientRect().height === 900, 'original size');
  await hit(action('detailClose'));
  check(!document.querySelector('[data-art-detail]'), 'closed');
  check(document.querySelector('[name=art1]').checked && document.querySelector('[name=artOwner]').value === '혜연', 'selection kept');
  await hit(action('plan'));
  check(host.textContent.includes('hy_sample_02 → 혜연'), 'plan still works');
  await hit(action('next'));
  check(host.querySelectorAll('[title="자세히 보기"]').length === 6, 'second page');
  return 'flow';
}

// 실제 시작 화면의 스타일 안에서 확인한다.
const launchCss = new Function('return `' + portion('const APP_CSS = `', '`;\n').replace('const APP_CSS = `', '') + '`')();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'weaver-art-'));
const file = path.join(dir, 'art.html');
const script = [
  "const textOf=v=>String(v==null?'':v).trim(), ensureArray=v=>Array.isArray(v)?v:[];",
  "const esc=v=>String(v??'').replace(/[&<>\"']/g,c=>'&#'+c.charCodeAt(0)+';');",
  'const uniqueTexts=(list,n)=>[...new Set(list.filter(Boolean))].slice(0,n);',
  'const fullAssetCache=new Map(), stopped=false, isEmoAsset=()=>false;',
  'let catalogCache=null;',
  wiring, loader, desk,
  '(' + page.toString() + ")().then(r=>{document.querySelector('#status').textContent='PASS '+r}).catch(e=>{document.querySelector('#status').textContent='FAIL '+e.stack});"
].join('\n');
fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><style>' + new Function('return ' + css.replace('const APP_SHELL_CSS = ', ''))() + launchCss +
  '</style><body class="libra-ext-app-overlay"><pre id="status" style="display:none"></pre><div class="ext-app-win"><div class="ext-app-body" data-ext-scroll="@body"><div class="gw-wrap gw-launch"><div class="ext-app-card gw-cast-card" id="body"></div></div></div></div><script>' +
  script.replaceAll('</script', '<\\/script') + '</script>');
console.log(dir);
for (const mode of ['flow', 'grid', 'detail']) {
  const out = execFileSync('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless', '--hide-scrollbars', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(dir, 'profile'),
      '--window-size=' + (process.env.WEAVER_SIZE || '1100,860'), '--virtual-time-budget=20000', '--dump-dom',
      '--screenshot=' + path.join(dir, mode + '.png'), pathToFileURL(file).href + '#' + mode],
    { encoding: 'utf8', maxBuffer: 64000000, timeout: 60000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const result = out.match(/<pre id="status"[^>]*>([^<]*)/)?.[1] || 'missing status';
  assert.equal(result.split('\n')[0], 'PASS ' + mode, result.slice(0, 600));
}
console.log('PASS asset thumbnails, detail view, download link and kept selection');
