const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8');
function part(start, end) {
  const i = source.indexOf(start), j = source.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return source.slice(i, j);
}

const names = ['세령','혜연','언니'];
let state = {selectedCast:[], excludedCast:[], activeConsequences:[]};
const textOf = value => String(value ?? '').trim();
const profiles={writerProfile:'aux2'};
const run = vm.createContext({
  assetDeskHtml:async sid=>{assert.equal(sid,'chat');return '<div data-test-assets></div>';},
  textOf, esc:textOf, profileLabel:textOf, APP_CSS:'', GW_PROFILE_OPTIONS:[],
  gameJudgeProfile:()=> 'primary', gameWriterProfile:()=> 'primary',
  ensureArray:v=>Array.isArray(v)?v:[], uniqueTexts:(v,n)=>[...new Set(v)].slice(0,n),
  pendingQuickEntry:false, GW_CORE_V4:{}, UNIFIED_CART:{}, resolveSeverityPlan:()=>({}), isLikelyNpcTitle:()=>false,
  sdk:{llm:{getStatus:()=>null},isConnected:()=>true,settings:{set:(k,v)=>{profiles[k]=v;}}}, settings:()=>profiles,
  scopeKeyOf:()=> 'chat', loadState:()=>structuredClone(state), saveState:(_,st)=>{state=st;},
  readScene:()=>({cast:names, text:'',lastAssistant:''}),
  contextBridge:{read:()=>({npcName:names[0],presentCast:names.map(name=>({name})),
    sources:{world:true,entity:true,story:true,memory:true,eu:true,risu:true}})}
});
const {render, action} = vm.runInContext(
  part('const storyProfileOf =','const storyStage =') +
  part('const filterExcludedActors =', 'const loadState =') +
  part('const playPreferences =','const campaignOptionsFromPayload =') +
  part('const appRender = async', '\n    };') + '\n};\n' +
  '({render:appRender,action:async(action,payload,ctx={})=>{const st=await loadState(),scopeId="chat";' +
  part("if (action === 'gw3-exclude'", "if (action === 'gw3-launch-unified'") + '}})', run);

(async()=>{
  const html = async()=> (await render()).tabs[0].html;
  assert.match(await html(), /data-test-assets/);
  assert.match(await html(), /data-ext-change="gw-model-story"/);
  await action('gw-model-story',{value:'primary'});
  assert.equal(profiles.storyProfile,'primary');
  assert.equal(profiles.writerProfile,'aux2');
  await action('gw-model-story',{value:'writer'});
  assert.equal(profiles.storyProfile,'writer');
  assert.match(await html(),/data-ext-change="gw-model-vision"/);
  await action('gw-model-vision',{value:'aux3'});
  assert.equal(profiles.storyVisionProfile,'aux3');
  assert.equal(profiles.storyProfile,'writer');
  await action('gw-model-vision',{value:'off'});
  assert.equal(profiles.storyVisionProfile,'off');
  assert.equal((await render()).tabs.some(tab => tab.id === 'history'), false);
  assert.match(await html(), /데이터 연동 \(5\/5\)/);
  await action('gw3-pick-npc',{npc:'혜연'});
  assert.match(await html(), /primary" data-ext-action="gw3-pick-npc" data-npc="혜연"/);
  await action('gw3-exclude',{npc:'언니'});
  assert.doesNotMatch(await html(), /data-ext-action="gw3-pick-npc" data-npc="언니"/);
  assert.match(await html(), /등장: 세령 · 혜연/);
  await action('gw3-toggle-cast',{npc:'세령'});
  assert.match(await html(), /data-ext-action="gw3-toggle-cast" data-npc="혜연"/);
  await action('gw3-restore',{npc:'언니'});
  await action('gw3-clear-cast',{});
  assert.match(await html(), /등장: 세령 · 혜연 · 언니/);
  await action('gw3-exclude',{npc:'혜연'});
  assert.match(await html(), /상대 NPC: 세령/);
  console.log('PASS Game Weaver cast controls and data count');
})();
