const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../LIBRA_World_Manager.js'), 'utf8');

function checkStoryEnhancer() {
  const story = require('node:fs').readFileSync(require.resolve('../extensions/libra_story_author_core.js'), 'utf8');
  const start = story.indexOf('const attachDomEnhancer =');
  const end = story.indexOf('const sourceChip =', start);
  assert.ok(start >= 0 && end > start);
  const listeners = new Map();
  let hostRequests = 0;
  const ctx = {
    document: {body:{}, addEventListener:(type, fn)=>listeners.set(type,fn),
      removeEventListener:type=>listeners.delete(type)},
    getHostApi:()=>({getRootDocument:()=>{hostRequests++;}}),
    stopped:false, detachDomEnhancer:null
  };
  vm.runInNewContext(story.slice(start,end),ctx);
  assert.equal(hostRequests,0);
  assert.deepEqual([...listeners.keys()],['input','change','keydown']);
  ctx.detachDomEnhancer();
  assert.equal(listeners.size,0);
}
checkStoryEnhancer();

async function check(reject) {
  const events = [];
  const root = {
    addEventListener(type) {
      events.push(type);
      if (reject && ['input', 'change'].includes(type)) return Promise.reject(Error('restricted'));
      return Promise.resolve();
    }
  };
  const context = vm.createContext({root, overlayEl: root, onInput() {}, onChange() {}, onOverlayChange() {}, AppShellKit: {}});
  function run(from, to) {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start);
    assert.ok(start >= 0 && end > start);
    vm.runInContext(from.includes('mountedRoot') ? '{' + source.slice(start, end) + '}' : source.slice(start, end), context);
  }
  run('const bindOverlay =', "bindOverlay('click', async");
  run('const onOverlayInput =', 'ensureAppShellStyle(doc)');
  run('const bindSafe =', '// The hub re-renders');
  run('const bindFormFallbacks =', 'const mount =');
  run('const mountedRoot =', "bindSafe(root, 'scroll'");
  await new Promise(resolve => setImmediate(resolve));
  for (const type of ['keyup', 'focusout', 'pointerup', 'click']) {
    assert.equal(events.filter(event => event === type).length, reject ? 2 : 0, type);
  }
}
Promise.all([check(true), check(false)]).then(() => console.log('PASS host form listeners'));


