'use strict';
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
const section=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)};
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),textOf=String;
const {adjustGameRelationship,relationshipSummary}=eval('(()=>{'+section('  const adjustGameRelationship =','  const supportingCast =')+'return {adjustGameRelationship,relationshipSummary}})()');
const session={activeNpc:'보라',relationship:Object.freeze({trust:50,affinity:50,tension:20}),unified:{moduleState:{}}};
for(let i=0;i<10;i++)adjustGameRelationship(session,{bond:5},false);
assert.equal(relationshipSummary(session).affinity,55);
assert.equal(relationshipSummary(session).trust,55);
assert.equal(relationshipSummary(session).tension,15);
session.activeNpc='유민';
assert.equal(relationshipSummary(session).trust,50);
adjustGameRelationship(session,{},true);
assert.equal(relationshipSummary(session).trust,49);
assert.equal(session.relationship.trust,50);
const scopeId='chat-a',ensureArray=v=>Array.isArray(v)?v:[],cloneData=structuredClone;
const db=new Map(),sdk={storage:{async getItem(k,s){return db.get(s+k)},async setItem(k,v,s){db.set(s+k,v)}}};
let pending=Promise.resolve(),choice='';
const runScopeLock=(k,f)=>pending=pending.then(f),$=()=>({value:choice}),sanitizeDisplayText=String,supportText=()=>'';
const logs=eval('(()=>{'+section('      const playKey=', '      const pushSceneLog =')+section('      const sceneLogText =','      const renderSceneLog =')+
  'return {savePlay,readPlays,sceneLogText,next(i){playId=String(i)}}})()');
(async()=>{
  for(let i=0;i<22;i++){
    logs.next(i);
    session.sceneLog=[{turn:i,speaker:'유민',location:'미술관',dialogue:'대사'+i,inner:'생각',result:{text:'성공'}}];
    logs.savePlay();logs.savePlay();
  }
  await pending;
  const all=await logs.readPlays();
  assert.equal(all.length,20);
  assert.equal(all[0].id,'21');
  assert.equal(all.at(-1).entries[0].dialogue,'대사2');
  assert.ok(!require('fs').readFileSync('extensions/libra_game_weaver.js','utf8').includes('data-el="play-select"'));
  assert.match(logs.sceneLogText(),/미술관[\s\S]*"대사21"[\s\S]*생각[\s\S]*성공/);
  assert.equal(db.size,1);
  console.log('PASS local relationship offsets, play retention, current-only text export');
})().catch(e=>{console.error(e);process.exitCode=1});
const hudBarsEl={},gwEscapeHtml=String;
const renderHud=eval('(()=>{'+section('    function renderHud(', '    function setTargetBadge(')+'return renderHud})()');
renderHud([...Array.from({length:7},(_,key)=>({label:'g'+key,value:10})),{key:'climax',label:'절정',value:87}]);
assert.match(hudBarsEl.innerHTML,/data-gauge="climax"[\s\S]*87%/);

(async()=>{
  const body={prepend(box){this.box=box}},status={};
  const selectedEntries=()=>[{turn:4,player:'시도',result:{ok:false}}],sceneLogText=()=> '원본 기록';
  let value,closed=false;
  const win={showSaveFilePicker:async()=>({createWritable:async()=>({write:x=>value=x,close:()=>closed=true})})};
  const doc={defaultView:win,createElement:()=>({style:{},setAttribute(){},focus(){},select(){}})};
  const $=name=>name==='log-body'?body:status;
  const run=eval('(async ev=>{'+section('        const exportButton=ev.target.closest', "        if (ev.target.closest('[data-act=\"log-close\"]")+'})');
  const click=act=>run({target:{closest:()=>({dataset:{act}})}});
  await click('log-json');
  assert.deepEqual(JSON.parse(value),selectedEntries());
  assert.ok(closed);
  await click('log-txt');
  assert.equal(value,'\uFEFF원본 기록');
  win.showSaveFilePicker=undefined;
  await click('log-json');
  assert.deepEqual(JSON.parse(body.box.value),selectedEntries());
  win.navigator={clipboard:{writeText:async()=>{throw Error('blocked')}}};
  await click('log-copy');
  assert.equal(body.box.value,'원본 기록');
  console.log('PASS raw JSON, TXT, blocked download and blocked clipboard fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
