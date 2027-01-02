const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../extensions/libra_game_weaver.js'),'utf8');
function section(a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i);
  assert(i>=0 && j>i,a);
  return src.slice(i,j);
}
const textOf=x=>String(x??'').trim(),ensureArray=x=>Array.isArray(x)?x:[];
const applyDisplayPlaceholders=(s,session,lead)=>String(s||'').replaceAll('{{char}}',lead);
const requiresJoined=eval(section('  const requiresJoined =',';\n').split(' = ')[1]);
const {choice,turn,focus}=eval('(()=>{'+section('  const castMentions =','  const detectActionTarget =')+
  'return {choice:consistentChoice,turn:consistentTurn,focus:choiceFocus}})()');
const session={cast:['세령','혜연'],activeNpc:'혜연',actionTarget:'혜연',intimacy:{penetrated:true}};
const wrong={dialogue:'응.',speaker:'혜연',narration:'세령이 몸을 움직인다.'};
const correct={dialogue:'응.',speaker:'혜연',narration:'혜연이 고개를 돌린다.',supporting:[{speaker:'세령',action:'바라본다.'}]};
assert(!turn(wrong,session,'혜연'));
assert(!turn({...correct,speaker:'세령'},session,'혜연'));
assert(turn(correct,session,'혜연'));
for(const text of ['혜연의 뺨을 감싸며 세령의 움직임을 관찰한다','세령을 끌어당기며 혜연에게 말을 건다','세령의 목소리를 혜연에게 들려준다','결합된 상태 그대로 세령을 끌어당긴다']){
  assert(!choice({text},session),text);
}
assert(!choice({target:'세령',text:'혜연에게 다가간다'},session));
for(const target of session.cast){
  const c={target,text:target+'에게 말을 건다'};
  assert(choice(c,session));
  assert.equal(focus(c,session),target);
}
assert(choice({text:'결합된 상태 그대로 혜연을 끌어당긴다'},session));
assert(!choice({text:'결합된 상태 그대로 혜연을 끌어당긴다'},{...session,intimacy:{}}));
const consistentTurn=turn,consistentChoice=choice;
const uniqueTexts=a=>[...new Set(a)];
const detectActionTargetDetailed=()=>({});
const {recall}=eval('(()=>{'+section('  const RECALL_ACTION_RE =','  const extractSceneNames =')+
  'return {recall:recallTargetOf}})()');
const recallSession={cast:['유민'],leftBehind:{'보라':'파스타집'},context:{personaName:'푸딩',
  npcCandidates:[{name:'보라'},{name:'유민'}],presentCast:[]}};
assert.equal(recall('보라도 집에 부른다',recallSession),'보라');
assert.equal(recall('보라를 불러와',recallSession),'보라');
assert.equal(recall('보라를 데리고 집으로 간다',recallSession),'');
assert.equal(recall('유민아 뭐 해',recallSession),'');
assert.equal(recall('파스타 먹자',recallSession),'');
assert.equal(recall('보라도 집에 부른다',{...recallSession,leftBehind:{},context:{...recallSession.context,npcCandidates:[]}}),'');
assert.match(src,/const recalledName = textOf\(actionInput\.recallTarget\) \|\|[\s\S]{0,120}recallTargetOf\(actionInput\.rawText/);
assert.match(src,/recallPending && session\.lastRecordResult\?\.ok/);
assert.match(src,/delete session\.leftBehind\[recalledName\]/);
assert.match(src,/action\.recallTarget/);
assert.match(src,/recallArrived/);
const repair=eval(`(async (parsed,callLlmJson,sleeping=false,llmMeta={})=>{
  const user="",sys="",sdk={},targetName="혜연",observers=["세령"];
  const continuity={issue:row=>row.conflict?"장면 모순":""};
  const supportConversationGap=()=>"",patchSupportReply=()=>"";
  ${section('      const validateTurn = row =>','        session.writerDegradation = null;')}
  }
  return parsed;
})`);
(async()=>{
  let attempts=0;
  const fix=async()=>{ attempts++;return correct; };
  assert.equal(await repair(wrong,fix),correct);
  assert.equal(await repair({...correct,choices:[{text:'세령을 보며 혜연에게 말을 건다'}]},fix),correct);
  assert.equal(await repair(correct,fix),correct);
  assert.equal(attempts,2);
  assert.equal(await repair(wrong,async()=>wrong),null);
  for(const invalid of [{dialogue:' '},{dialogue:{}},{narration:''},{speaker:''},{speaker:'세령'},{conflict:true}]){
    const row={...correct,...invalid},meta={};
    assert.equal(await repair(row,fix),correct);
    assert.equal(await repair(row,async()=>row,false,meta),null);
    assert.equal(meta.reason,'invalid');
    assert.equal(await repair(wrong,async()=>row),null);
  }
  assert.equal(await repair(wrong,async()=>{throw Error('timeout')}),null);
  const asleep={...correct,dialogue:'',inner:'속마음'};
  const beforeSleep=attempts;
  assert.equal(await repair(asleep,fix,true),asleep);
  assert.equal(attempts,beforeSleep);
  assert.equal(asleep.inner,'');
  assert.equal((await repair({...correct},fix,true)).dialogue,'');
  assert.equal(await repair(null,fix),null);
  globalThis.jev={receipt:{combat:{hp:5}}};
  assert.equal(await repair({...correct,dialogue:'괴물을 쓰러뜨렸다.'},fix),correct);
  globalThis.jev={receipt:{combat:{hp:0}}};
  assert.equal(await repair({...correct,dialogue:'괴물이 다시 반격했다.'},fix),correct);
  globalThis.jev={receipt:{objectMoves:[{name:'열쇠',from:{owner:'푸딩'},to:{owner:'세령'}}]}};
  assert.equal(await repair({...correct,narration:'혜연이 열쇠를 내 가방에 넣었다.'},fix),correct);
  delete globalThis.jev;
  console.log('PASS Game Weaver two-actor narration, choice targets, repair and receipt contradictions');
})().catch(e=>{console.error(e);process.exitCode=1});
