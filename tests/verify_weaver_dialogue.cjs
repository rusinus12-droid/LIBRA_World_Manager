const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
const textOf=v=>String(v??'').trim(),ensureArray=v=>Array.isArray(v)?v:[];
const {guide,finish}=eval('(()=>{'+src.slice(src.indexOf('  const sceneVoices ='),src.indexOf('  const reconcileSpeech ='))+
  src.slice(src.indexOf('  const spokenDialogueGuide ='),src.indexOf('  const FALLBACK_LINES ='))+
  'return {guide:spokenDialogueGuide,finish:finishSpokenLine}})()');
const session={sceneLog:[{speaker:'유민',dialogue:'내가 할게.',supporting:[{speaker:'보라',dialogue:'진짜야?'}]}]};
assert.match(guide(session,'보라'),/직전 대사가 질문/);
assert.doesNotMatch(guide(session,'유민'),/직전 대사가 질문/);
assert.equal(finish('그만해! …근데, 이거 계속하면 어떻게 될 거 같아?'),'그만해!');
assert.equal(finish('당장 손 떼! 너 지금 상황 파악이 안 되지? …근데, 이거 계속하면 어떻게 될 거 같아?'),'당장 손 떼!');
for(const line of ['괜찮아?','잠깐만. 괜찮아?','여기 앉아. 뭐 먹을래?','이대로 계속하면 어떻게 될 것 같아?','그만해. 손 떼.','']) assert.equal(finish(line),line);
console.log('PASS speaker history, trailing prompt and genuine questions');
const strOr=(s,n)=>s.slice(0,n),sanitizeDisplayText=textOf,stripGwDelta=textOf;
const thought=eval('(()=>{'+src.slice(src.indexOf('  const thoughtGuide ='),src.indexOf('  const sameSpeaker ='))+'return groundedThought})()');
(async()=>{
  const actor={showNpcThoughts:true,place:{name:'파스타집'},intimacy:{}};
  const check=(inner,dialogue='',jev={})=>thought({isConnected:()=>false},actor,'보라',{inner,dialogue},{},jev);
  const line='심장이 터질 것 같아, 여기서 밀리면 정말 지는 거야.';
  assert.equal(await check(line),'');
  assert.equal(await check('사실은 좋았어.','그만해.'),'');
  assert.equal(await check('다들 봤잖아.','',{visibility:{caught:false}}),'');
  const natural='유민이 옆에 있어 줬으면 좋겠다.';
  assert.equal(await check(natural,'당장 손 떼!'),natural);
  actor.unified={objective:{text:'체스 시합에서 이긴다'}};
  assert.equal(await check(line),line);
  actor.intimacy.sleeping=true;
  assert.equal(await check(natural),'');
  actor.intimacy.sleeping=false;
  actor.showNpcThoughts=false;
  assert.equal(await check(natural),'');
  console.log('PASS thought context, refusal, witnesses, competition, sleep and hidden thoughts');
})().catch(error=>{ console.error(error); process.exitCode=1; });
const stopTest=async()=>{
  let response, calls=0;
  const actorProfilePromptBlock=(_,n)=>n+' 말투',recentDialoguePromptBlock=()=> '직전 문맥',
    relationshipSummary=()=>({trust:51}),thoughtGuide=()=>'',finishSpokenLine=finish;
  const callLlmJson=async(_,sys,user)=>{
    calls++;
    assert.match(sys,/보라 말투/);
    assert.match(sys,/직전 문맥/);
    assert.equal(JSON.parse(user).relationship.trust,51);
    if(response instanceof Error) throw response;
    return response;
  };
  const stop=eval('(()=>{'+src.slice(src.indexOf('  const narrateStop ='),src.indexOf('  const dressedState ='))+'return narrateStop})()');
  const base={facts:'직원이 사이를 막았다.',dialogue:'그만해.',choices:[1],supporting:[{speaker:'유민',action:'다가왔다.'}]};
  const actor={place:{name:'파스타집'},intimacy:{}};
  const run=(jev={visibility:{refused:true}},online=true)=>stop({isConnected:()=>online},actor,'보라',{label:'시도'},jev,base);
  const valid={reaction:'보라가 고개를 저으며 물러섰다. 목소리가 낮아졌다.',dialogue:'그만해. 나 지금 정말 불편해.',witnessLine:'괜찮아?',inner:'숨김',choices:[],rpgDelta:{hp:99},emotion:'angry'};
  response=valid;
  assert.equal(await run(undefined,false),base);
  actor.intimacy.sleeping=true;
  assert.equal(await run(),base);
  assert.equal(calls,0);
  actor.intimacy.sleeping=false;
  for(const event of [{visibility:{refused:true}},{visibility:{caught:true}},{intervention:{level:2}},{stealth:{ok:false}}]){
    const out=await run(event);
    assert.equal(out.dialogue,valid.dialogue);
    assert.equal(out.narration,valid.reaction+' '+base.facts);
    assert.equal(out.supporting[0].speaker,'유민');
    assert.equal(out.supporting[0].dialogue,'괜찮아?');
    assert.equal(out.choices,base.choices);
    assert.equal(out.rpgDelta,undefined);
    assert.equal(out.inner,'');
  }
  for(response of [null,new Error('timeout'),{}, {...valid,dialogue:'그만해.'},{...valid,dialogue:'멈추지 마. 계속해.'}]) assert.equal(await run(),base);
  console.log('PASS stop reactions, fixed outcomes, witnesses, offline, sleeping and invalid output');
};
stopTest().catch(e=>{console.error(e);process.exitCode=1});

{
  const {resolve,show}=eval('(()=>{'+src.slice(src.indexOf('  const resolvedContactState ='),src.indexOf('  const contactChecks ='))+'return {resolve:resolvedContactState,show:confirmedTouch}})()');
  const prior={lastPart:'arms',selectedPart:'head',touchMethod:'hand',contacts:{hand:{part:'head'}}};
  const action={part:'head'};
  const failed={ok:false,kind:'touch',contacts:[{method:'hand',part:'head',ok:false}]};
  const after={...prior,...resolve(prior,failed,action),lastResult:failed};
  assert.equal(after.lastPart,'');
  assert.equal(after.selectedPart,'');
  assert.deepEqual(after.contacts,{});
  assert.equal(show({...prior,lastResult:failed},'head','hand'),false);
  const partial={...failed,partial:true,contacts:[...failed.contacts,{method:'tool',part:'arms',ok:true,intensity:'normal'}]};
  const mixed={...prior,...resolve(prior,partial,action),lastResult:partial};
  assert.deepEqual(Object.keys(mixed.contacts),['tool']);
  assert.equal(show(mixed,'arms','tool'),true);
  assert.equal(show(mixed,'head','hand'),false);
  assert.equal(show(mixed,'arms','hand'),false);
  console.log('PASS failed contact cleanup and successful method/part display');
}
