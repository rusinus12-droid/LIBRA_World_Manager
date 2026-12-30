const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8');
{
  const resolve = vm.runInNewContext(section('  const resolveDocBody =', '  const appendToDoc =') + '\nresolveDocBody');
  const body = { appendChild() {} };
  assert.equal(resolve({ body }), body);
  let calls = 0;
  const proxy = new Proxy({}, { get: () => () => { calls++; return Promise.reject(Error('missing method')); } });
  assert.equal(resolve(proxy), null);
  assert.equal(calls, 0);
}
function section(start, end) {
  const i = src.indexOf(start), j = src.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return src.slice(i, j);
}
const Stage = vm.runInNewContext(section('  class MultiStage', '// 5. 풀스크린') + '\nMultiStage', {nowMs: Date.now, clamp: Math.min});
for (const fallback of [false,true]) {
  let pending, updates = 0;
  const view = {
    requestAnimationFrame(fn) { if (fallback) throw Error(); pending = fn; return 0; },
    cancelAnimationFrame(id) { assert.equal(id,0); pending = null; },
    setTimeout(fn) { pending = fn; return 1; },
    clearTimeout(id) { assert.equal(id,1); pending = null; }
  };
  const doc = {defaultView:view};
  const stage = new Stage(null,doc);
  stage.actors.set('A',{renderer:{update(){updates++;}}});
  stage.start();
  pending();
  doc.hidden = true;
  pending();
  assert.equal(updates,1);
  stage.destroy();
  assert.equal(pending,null);
}
const load = vm.runInNewContext(section('  const isEmoAsset =','  const emoKeysOf =') +
  section('    const bytesToBase64 =','    // Rasterize only') + '\nloadFullAsset', {
  textOf:String, stopped:false, fullAssetCache:new Map(), uniqueTexts:x=>x, btoa,
  getHostApi:()=>({readImage:key=>key==='bytes'?Uint8Array.of(1,2).buffer:key})
});
(async()=>{
  for(const key of ['asset://localhost/a.png','http://asset.localhost/a.png','https://asset.localhost/a.png','blob:local']) {
    assert.equal(await load({key}),key);
  }
  assert.equal(await load({key:'bytes'}),'data:image/png;base64,AQI=');
  assert.equal(await load({key:'bytes',name:'hy_emo_hello'}),'');
  console.log('PASS WebView frame scheduling and asset bridge mocks');
})().catch(e=>{console.error(e);process.exitCode=1;});
