'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const [eu,ov,gw]=['expanded_universe','overseer','game_weaver'].map(f=>read('extensions/libra_'+f+'.js'));
function part(s,a,b){
  const i=s.indexOf(a),j=s.indexOf(b,i+a.length);
  assert(i>=0&&j>i,a);
  return s.slice(i,j);
}
const C=Function(read('sdk/libra-context.js')+';return LibraContext')();
const compile=(code,bindings={})=>Function('LibraContext',...Object.keys(bindings),code)(C,...Object.values(bindings));
async function main(){
  let count=0;
  const flight=C.flight(),load=()=>++count;
  assert.deepEqual(await Promise.all([flight('a',load),flight('a',load)]),[1,1]);
  assert.equal(await flight('a',load),2);
  const world={meta:{lastLoc:'성'},events:[{text:'왕궁 화재'}],clocks:[{label:'종전',status:'resolved'}],
    ripples:[{region:'성',id:1,text:'먼지'},{region:'성',id:2,text:'침수'}],
    factions:{a:{name:'왕실',regions:['성'],disposition:-22}},book:{items:[{name:'검',owner:'기사',location:'성'}]}};
  const story={state:{ledger:{payoffTracker:[{label:'숨김',secret:true},{label:'완료',status:'paid'},{label:'지도'}]}},
    roadmapInfo:{roadmap:{shortTerm:{beats:['탑 조사']},midTerm:{objective:'길 찾기'},longTerm:{arc:'구출'}}}};
  const [sw,ss]=compile(part(gw,'    const summarizeWorld =','    const summarizeMemory =')+
    part(gw,'    const summarizeStory =','    const entityNameCache')+'return [summarizeWorld,summarizeStory]');
  const text=sw(world,{activeRipples:[2],weather:'겨울'});
  for(const term of ['겨울','왕궁 화재','침수','검','기사','왕실'])assert(text.includes(term));
  assert.doesNotMatch(text,/종전|먼지|object Object/);
  assert.doesNotMatch(ss(story),/완료|숨김|object Object/);
  for(const term of ['탑 조사','길 찾기','구출','지도'])assert(ss(story).includes(term));
  assert(!C.validate({scopeId:'b',state:world},'world','a'));
  assert(!C.validate({state:{entities:{},version:99}},'entity'));
  const [available,conflict,categoryFor]=compile(part(eu,'    const dateKey=','    const buildLoreEntries')+
    part(eu,'  const categoryFor=','  const normalizeEntry =')+'return [available,conflict,categoryFor]',{CAT_MAP:{},LEGACY_CAT_ALIAS:{}});
  const a={id:'a',from:'2026-03-01',until:'2026-03-02',era:'제국'},b={id:'b',requires:'a'};
  assert(available(b,[a,b],'제국 2026-03-01'));
  for(const date of ['제국 2026-03-03','왕국 2026-03-01',''])assert(!available(b,[a,b],date));
  assert(!available(b,[{...a,private:true},b],'제국 2026-03-01'));
  assert(!available(b,[{id:'a',requires:'b'},b],''));
  assert(conflict({content:'왕궁 마법 허용'},{world:{rules:['왕궁 마법 금지']}}));
  assert.equal(categoryFor({subject:'달빛 길드'}),'world');
  assert.equal(categoryFor({subject:'별길'},{places:['별길']}),'place');
  let ack=null,sync=false;
  const st={entries:[{id:'a',category:'world',title:'성',enabled:true}]};
  const promote=compile(part(eu,'    const promoteToCanon =','    const deleteEntry =')+'return promoteToCanon',
    {available,withLock:(_,fn)=>fn(),loadState:()=>st,saveState:async()=>{},deepCopy:structuredClone,now:Date.now,
      safeIpc:async()=>ack,sdk:{isConnected:()=>true},afterEntryChange:async()=>({ok:sync})});
  assert(!(await promote('sid','a')).ok&&st.entries[0].enabled);
  ack={ok:true,target:'worldCore',scopeId:'sid'};
  assert(!(await promote('sid','a')).ok&&st.entries[0].pendingSync);
  sync=true;
  assert((await promote('sid','a')).ok&&!st.entries[0].enabled);
  const audit=compile(part(ov,'    const crossAudit=','    const runSessionAudit =')+'return crossAudit');
  const rows=[];
  audit({eu:{issues:[{id:1}]},game:{pending:true,missing:true},world:{state:world},
    entity:{state:{entities:[{name:'선원',inventory:['검']}]}},
    story:{state:{weave:{actions:[{id:1,phase:'계획',visibility:'공개'},{id:2,secret:true,step:'봉인된 왕국의 이름'}]},author:{nextBeats:['봉인된 왕국의 이름']}}}},
    x=>rows.push(x),9);
  assert.equal(rows.length,6);
  assert(rows.every(x=>!x.safeAuto));assert(!JSON.stringify(rows).includes('봉인된'));
  const mendable=compile(part(ov,'    const autoMendableRipple=','    const crossAudit=')+'return autoMendableRipple');
  const active={version:1,activeRipples:[2]};
  assert(!mendable({id:2,category:'damage',startTurn:1,durationTurns:5},active,30),'active damage ripple must never auto-mend');
  assert(!mendable({id:3,category:'rule',startTurn:1,durationTurns:5},active,30),'curfew/rule ripple is permanent');
  assert(!mendable({id:4,category:'gone',startTurn:1,durationTurns:5},active,30),'death/gone ripple is permanent');
  assert(!mendable({id:5,category:'damage',startTurn:1,durationTurns:5},null,30),'missing validation must disable auto-mend');
  assert(!mendable({id:6,category:'damage',startTurn:1,durationTurns:5},{version:1,activeRipples:[],protectedRipples:[6]},30),'protected ripple is never auto-mended');
  assert(mendable({id:7,category:'damage',startTurn:1,durationTurns:5},{version:1,activeRipples:[]},30),'expired transient damage is mendable');
  assert(!mendable({id:8,category:'damage',startTurn:28,durationTurns:5},{version:1,activeRipples:[]},30),'fresh ripple stays');
  const chat={id:'c',message:[]},data=new Map();
  let fail=true;
  const sdk={storage:{getItem:k=>data.get(k),removeItem:k=>data.delete(k),setItem:(k,v)=>{
    if(k==='state'&&fail)throw Error('interrupted');
    data.set(k,structuredClone(v));
  }}};
  const hash32=s=>s.charCodeAt(0);
  const recover=compile(part(gw,'    const pendingKey=',"    sdk.ipc.on('overseer'")+'return recoverCommit',
    {sdk,hash32,runScopeLock:(_,fn)=>fn(),getHostApi:()=>({getCurrentCharacterIndex:()=>0,getCurrentChatIndex:()=>1,getChatFromIndex:()=>chat}),
      defaultState:()=>({}),sceneCache:new Map(),contextBridge:{clear(){}},STATE_KEY:'state',RPG_STATE_KEY:'rpg'});
  const key='gw_pending_commit',row={sid:'sid',chat:JSON.stringify([0,1,'c']),turn:7,id:'gw_scene_test',hash:hash32('ok'),size:2,rpg:{gold:90}};
  data.set(key,row);assert(await recover('sid'));assert(!data.has('rpg'));
  data.set(key,row);chat.message=[{role:'char',chatId:row.id,data:'edited'}];
  assert(!await recover('sid'));assert(!data.has('rpg'));
  chat.message[0].data='ok';
  assert(await recover('branch'));assert(!data.has('rpg'));
  await assert.rejects(recover('sid'),/interrupted/);assert(data.has(key));
  fail=false;assert(await recover('sid'));assert(!data.has(key));assert.equal(data.get('state').lockedTurnIdx,7);
  assert(await recover('sid'));assert.equal(data.get('rpg').gold,90);
  console.log('PASS context, EU gates and rollback, audit, isolated and idempotent scene recovery');
}
main().catch(e=>{console.error(e);process.exitCode=1});
