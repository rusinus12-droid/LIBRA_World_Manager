const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../extensions/libra_game_weaver.js'),'utf8');
function section(a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i);
  assert(i>=0 && j>i,a);
  return src.slice(i,j);
}
const textOf=x=>String(x??'').trim(),ensureArray=x=>Array.isArray(x)?x:[];
const sanitizeDisplayText=textOf,applyDisplayPlaceholders=textOf,stripGwDelta=textOf;
const escapeRe=s=>String(s||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), CARTRIDGES={parley:{label:'대화'}},OUTCOME_LABEL={};
const INTIMACY_POSITIONS=['정상위 (missionary)','후배위 (doggy style)','기승위 (cowgirl)'];
const positionShortLabel=position=>({ '정상위 (missionary)':'정상위','후배위 (doggy style)':'후배위','기승위 (cowgirl)':'기승위' }[position]||position);
const rowAfterLastPlaceMove=()=>true;
const uniqueTexts=a=>[...new Set(a)];
const personaDisplayName=()=> '푸딩';
const koJosa=(word,pair)=>word+(pair==='은/는'?'는':pair==='이/가'?'가':pair==='을/를'?'를':pair==='과/와'?'와':'로');
const isEmoAsset=asset=>/(?:^|[^a-z])emo(?:$|[^a-z])/i.test([asset?.name,asset?.key].join(' '));
const requiresJoined=()=>false,supportText=x=>JSON.stringify(x||[]);
const callLlmText=async(sdk,...args)=>sdk.llm.call(...args);
const {prompt,write,beat,handoff,gap,intimacy,insert,registry,clean,continuity,enforce}=eval('(()=>{'+
  section('          const koJosa =','\n          };')+'\n};\n'+
  section('  const GW_ACTION_UI_PREFIX_RE =','  const sceneActionLines =')+
  section('  const storyTarget =','  // 6-a. LIBRA')+
  'return {prompt:buildSceneStoryPrompt,write:synthesizeSceneStory,beat:storyBeat,handoff:storyHandoff,'+
    'gap:storyLocationGap,intimacy:storyIntimacyGap,insert:insertStoryAssets,registry:registeredStoryAssets,clean:cleanStoryAssetTags,'+
    'continuity:turnContinuity,enforce:enforceTurnContinuity}})()');
const entry={personaName:'푸딩',cast:['세령','혜연'],sceneLog:[
  {turn:1,actionTarget:'세령',speaker:'세령',player:'옷을 모두 벗긴다',narration:'세령이 뒤를 돌아봤다.',dialogue:'약속은요?',result:{ok:true}},
  {turn:2,actionTarget:'혜연',speaker:'혜연',player:'문을 연다',narration:'문은 잠겨 있었다.',result:{ok:false},supporting:[{speaker:'세령',action:'고개를 돌렸다.',dialogue:'기다려.'}]}
]};
(async()=>{
  const input=prompt(entry,{pair:true});
  assert.match(input,/행동 대상: 세령/);
  assert.match(input,/행동 대상: 혜연/);
  assert.match(input,/판정: 실패/);
  assert.equal(beat({speaker:'보라',player:'정상위 (missionary)(으)로 결합한다'}),'보라와 정상위로 결합한다');
  assert.equal(beat({stateTarget:'세령',player:'옷을 모두 벗긴다'}),'세령의 옷을 모두 벗긴다');
  const bad='**세령:** "약속은요?"\n혜연 · 고개를 돌렸다.';
  const novel='세령이 뒤를 돌아봤다.\n\n“약속은요?”\n\n혜연 쪽의 문은 잠겨 있었다. 세령이 고개를 돌렸다.\n\n“기다려.”';
  let calls=0;
  const context=handoff('<think>비공개</think><sceneheader>광장</sceneheader>출발했다.\n<sceneheader>식당</sceneheader>두 사람은 대각선으로 앉았다.\n'+'주문을 기다렸다.\n'.repeat(120)+'"뭐라고요?"\n발이 완전히 떨어지지는 않았다.\n[날씨][식사]★■');
  assert.match(context,/식당[\s\S]*대각선[\s\S]*완전히 떨어지지는 않았다/);
  assert.doesNotMatch(context,/비공개|광장|날씨/);
  let attempts=0;
  assert.equal(await write({llm:{call:()=>++attempts===1?novel+'\n“...뭐라고요?”':novel}},{...entry,handoff:context},{pair:true}),novel);
  assert.equal(attempts,2);
  const good={...entry,storyText:bad,storyTextPair:true};
  assert.equal(await write({llm:{call:()=>++calls===1?bad:novel}},good,{pair:true}),novel);
  assert.equal(calls,2);
  for(const reply of [()=>bad,()=>'',()=>{throw Error('offline')}]){
    const local=await write({llm:{call:reply}},{...entry},{pair:true});
    assert.match(local,/푸딩이 세령의 옷을 모두 벗기자, 세령이 뒤를 돌아봤다/);
    assert.match(local,/세령은 고개를 돌렸다/);
    assert.match(local,/“기다려.”/);
    assert.doesNotMatch(local,/문을 연다|\*\*| · |판정:|\(으\)/);
  }
  const moveEntry={...entry,place:{name:'푸딩의 집'},cast:['보라','유민'],
    handoff:'2026.05.14 (목) · 13:25 (+20분) · 후문 거리 파스타 집 · 푸딩, 유민, 보라\n보라는 벤치에 앉았다.',
    sceneLog:[
      {turn:0,kind:'opening',speaker:'보라',location:'후문 거리 파스타 집',narration:'보라는 벤치에 앉았다.',dialogue:'찍은 거야?'},
      {turn:1,speaker:'보라',actionTarget:'보라',player:'푸딩의 집',location:'푸딩의 집',narration:'푸딩의 집에 도착했다.',result:{ok:true}},
      {turn:2,speaker:'보라',actionTarget:'보라',player:'보라와 결합한다',location:'푸딩의 집',narration:'보라의 허리를 감쌌다.',joined:true,result:{ok:true}},
      {turn:3,speaker:'보라',actionTarget:'보라',player:'절내에 사정한다',location:'푸딩의 집',narration:'보라는 숨을 몰아쉬었다.',joined:true,result:{ok:true}}
    ]};
  const movePrompt=prompt(moveEntry,{pair:true});
  assert.match(movePrompt,/\[장소 흐름 · 이동 장면 필수\]/);
  assert.match(movePrompt,/T1: 후문 거리 파스타 집 → 푸딩의 집/);
  assert.match(movePrompt,/장소 이동: 후문 거리 파스타 집 → 푸딩의 집/);
  assert.match(gap(moveEntry,'보라는 푸딩의 집에서 숨을 골랐다.'),/장소 이동이 빠졌다/);
  assert.equal(gap(moveEntry,'파스타 집을 나선 두 사람은 푸딩의 집으로 향했다.'),'');
  assert.match(intimacy(moveEntry,'보라는 푸딩의 집에서 숨을 골랐다.'),/결합·정사 장면이 생략됐다/);
  assert.equal(intimacy(moveEntry,'두 사람은 파스타 집을 나서 푸딩의 집으로 향했다. 보라의 허리를 감싸고 결합했으며 절내에 사정했다.'),'');
  const homeOnly='보라는 푸딩의 집에서 숨을 골랐다.';
  const complete='파스타 집을 나선 두 사람은 푸딩의 집으로 향했다.\n\n푸딩은 보라의 허리를 감싸고 결합했다. 보라는 숨을 몰아쉬었고, 마지막에 절내에 사정했다.';
  let fullAttempts=0;
  assert.equal(await write({llm:{call:()=>++fullAttempts===1?homeOnly:complete}},{...moveEntry},{pair:true}),complete);
  assert.equal(fullAttempts,2);
  const localMove=await write({llm:{call:()=>homeOnly}},{...moveEntry},{pair:true});
  assert.match(localMove,/후문 거리 파스타 집을 나선 일행은 푸딩의 집으로 향했다/);
  assert.match(localMove,/보라와 결합한다|보라와 결합/);
  const assetEntry={...moveEntry,storyAssets:[],sceneLog:[
    {turn:1,speaker:'보라',location:'푸딩의 집',assetKey:'bora_sex_01.png',assetName:'bora_sex_01.png',narration:'보라는 문가에 섰다.'},
    {turn:2,speaker:'보라',location:'푸딩의 집',assetKey:'bora_sex_02.png',assetName:'bora_sex_02.png',narration:'보라는 숨을 골랐다.'}
  ]};
  assert.equal(insert('본문\n\n{{img::bora_icon1.png}}',assetEntry),'본문');
  assetEntry.registeredAssets=await registry({getCharacter:()=>({additionalAssets:[
    ['bora_sex_01.png','bora_sex_01.png'],['bora_sex_02.png','bora_sex_02.png']
  ]})});
  assetEntry.sceneLog[0].assetName='bora_icon1.png';
  const registeredOnly=await registry({getCharacter:()=>({additionalAssets:[
    ['ok.png','key_ok.png'],['bad.ogg','bad.ogg'],['emo_hello.png','emo_hello.png'],['noext','noext'],
    ['http://asset.localhost/broken.png','broken_hash.png']
  ]})});
  assert.deepEqual(registeredOnly.map(a=>a.name),['ok.png','broken_hash.png']);
  const tagged=insert('첫 문단입니다.\n\n둘째 문단입니다.\n\n셋째 문단입니다.\n\n{{img::fake_key}}',assetEntry);
  assert.match(tagged,/\{\{img::bora_sex_01\.png\}\}/);
  assert.match(tagged,/\{\{img::bora_sex_02\.png\}\}/);
  assert.doesNotMatch(tagged,/fake_key|bora_icon1/);
  const cleaned=clean('문단 {{img::bora_sex_01.png}} {{img::missing.png}} <img src="http://asset.localhost/missing.png">',assetEntry);
  assert.match(cleaned,/\{\{img::bora_sex_01\.png\}\}/);
  assert.doesNotMatch(cleaned,/missing\.png|<img/);
  assert.equal(await write({}, {...assetEntry,storyText:tagged,storyTextPair:true},{pair:true}),tagged);
  const dinner={...moveEntry,place:{name:'파스타집'},sceneLog:[
    {turn:4,player:'치마를 들추고 애무한다.',speaker:'보라',result:{ok:false,kind:'touch',text:'발각 · 접촉 중단'},narration:'보라는 주변을 살폈다.'},
    {turn:5,speaker:'보라',state:'겉옷 착용',narration:'보라는 치맛자락이 들추어진 채 굳어 있다가, 점원을 불렀다.'},
    {turn:6,speaker:'보라',tactic:'order_meal',result:{ok:true},narration:'보라는 주문을 마무리했다.'},
    {turn:8,speaker:'보라',narration:'보라는 메뉴판을 접었다.',supporting:[{speaker:'유민',dialogue:'그거 접으면 주문 못 하는 거 알지?'}]}
  ].map(e=>({...e,location:'파스타집'}))};
  const original=JSON.stringify(dinner.sceneLog);
  assert.doesNotMatch(prompt(dinner),/장소 이동:|이동 장면 필수|들추어진 채|주문 못|애무한다/);
  assert.equal(intimacy(dinner,'보라는 점원을 불렀다.'),'');
  const fallback=await write({},dinner,{pair:true});
  assert.doesNotMatch(fallback,/나선 일행|들추어진 채|주문 못|애무한다/);
  assert.match(fallback,/닿기 전에/);
  assert.equal(JSON.stringify(dinner.sceneLog),original);
  assert.ok(gap(dinner,'후문 거리 파스타 집을 나선 일행은 파스타집으로 향했다.'));
  assert.equal(gap(dinner,'보라는 메뉴판을 접었다.'),'');
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),detRoll=()=>.5;
  const profile=eval('(()=>{'+section('  const PLACE_DEFAULT_BY_CART =','  const resolveDestinationPlace =')+
    section('  const storyHandoff =','  const repeatedStoryLine =')+
    section('  const storyStartPlace =','  const storyPlaceVariants =')+'return resolvePlaceProfile})()');
  assert.equal(profile({scene:{lastAssistant:'<sceneheader>'+dinner.handoff.split('\n')[0]+'</sceneheader>메뉴판을 펼쳤다.'}}).name,'후문 거리 파스타 집');
  assert.equal(profile({scene:{lastAssistant:'피자집에서 일행을 만났다.'}}).name,'피자집');
  assert.match(gap({...dinner,place:{name:'정문 거리 파스타 집'}},'주문을 마쳤다.'),/이동이 빠졌다/);
  const supportEval=eval('(()=>{'+section('  const supportingCast =','  const supportText =')+
    'return {gap:supportConversationGap,patch:patchSupportReply}})()');
  const supportSession={cast:['보라','유민'],activeNpc:'보라',personaName:'푸딩',actorIntimacy:{}};
  const supportOut={narration:'보라는 메뉴판을 내려다보았다.',dialogue:'…이거, 크림 많이 안 들어간 걸로.',
    supporting:[{speaker:'유민',action:'메뉴판을 살짝 기울였다.',dialogue:'두 사람 손이 왜 이렇게 가까워?'}]};
  assert.match(supportEval.gap(supportOut,'보라',supportSession),/대화로 이어지지 않았/);
  assert.equal(supportEval.gap({...supportOut,narration:'보라는 유민의 말에 고개를 돌렸다.'},'보라',supportSession),'');
  assert.equal(supportEval.gap({...supportOut,dialogue:'유민, 그건 좀 아닌데.'},'보라',supportSession),'');
  const patched={...supportOut,narration:'보라는 메뉴판을 내려다보았다.'};
  supportEval.patch(patched,'보라',supportSession);
  assert.match(patched.narration,/유민의 말에/);
  const cache=eval('(()=>{'+section('  const rememberActorChoices =','  // Single scene adapter')+
    'return {remember:rememberActorChoices,cached:cachedActorChoices}})()');
  const cacheSession={turn:5,actorChoices:{}};
  const boraChoices=[{tactic:'honesty',text:'솔직하게 말한다'},{tactic:'observe',text:'지켜본다'}];
  cache.remember(cacheSession,'보라',boraChoices);
  assert.deepEqual(cache.cached(cacheSession,'보라'),boraChoices);
  cache.remember(cacheSession,'유민',[{tactic:'listen',text:'귀를 기울인다'}]);
  assert.deepEqual(cache.cached(cacheSession,'보라'),boraChoices);
  assert.equal(cache.cached(cacheSession,'유민').length,1);
  cacheSession.turn=6;
  assert.deepEqual(cache.cached(cacheSession,'보라'),[]);
  assert.deepEqual(cache.cached(cacheSession,'유민'),[]);
  cache.remember(cacheSession,'보라',[{tactic:'honesty',text:'새 턴의 선택지'}]);
  assert.equal(cache.cached(cacheSession,'보라')[0].text,'새 턴의 선택지');
  assert.deepEqual(cache.cached(cacheSession,'유민'),[]);
  assert.match(src,/const cached = cachedActorChoices\(session, name\)/);
  assert.match(src,/renderChoices\(cached, \{ restore: true \}\)/);
  const contSession={
    sceneLog:[
      {turn:7,speaker:'보라',actionTarget:'보라',tactic:'position',player:'체위 선택 → 등/후측 (주도+4·위험+3·열기+12)',
        narration:'보라는 자세를 바꾸려 했지만 상대가 움직이지 않았다.',state:'결합 중 · 정상위',location:'푸딩의 집',
        result:{ok:false,kind:'position',text:'체위 변경 실패 · 정상위 유지',stance:'hesitate'}},
      {turn:8,speaker:'보라',actionTarget:'보라',tactic:'internal_ejaculation',player:'절내에 사정한다',
        narration:'보라는 숨을 몰아쉬었다.',state:'결합 중 · 정상위',location:'푸딩의 집',
        result:{ok:true,kind:'finish',text:'사정 성공',stance:'overwhelmed'}}
    ],
    intimacy:{position:'정상위 (missionary)',penetrated:true,joinFailed:false,sleeping:false},
    place:{name:'푸딩의 집'},cast:['보라','유민'],actionTarget:'보라',clothingNote:'상의 벗음 · 하의 착용',
    lastRecordResult:{ok:true,kind:'finish',text:'사정 성공',turn:8,stance:'overwhelmed'}
  };
  const cont=continuity(contSession,'보라',{tactic:'internal_ejaculation',rawText:'절내에 사정한다'});
  assert.match(cont.prompt,/T7 체위 변경\(등\/후측\) 실패/);
  assert.match(cont.prompt,/현재 체위 정상위/);
  assert.match(cont.recentPrompt,/T7/);
  assert.match(cont.recentPrompt,/T8/);
  assert.match(cont.conflict('보라는 등을 보이며 후측 자세로 그를 받아들였다.'),/체위 변경이 실패/);
  assert.equal(cont.conflict('보라는 정상위 자세를 유지한 채 숨을 몰아쉬었다.'),'');
  const badOut={narration:'보라는 등을 보이며 후측 자세로 그를 받아들였다.',dialogue:'더 깊이……',inner:'',supporting:[],choices:[]};
  enforce(badOut,cont);
  assert.doesNotMatch(badOut.narration,/후측/);
  const joinSession={...contSession,sceneLog:[
    {turn:5,speaker:'보라',actionTarget:'보라',tactic:'join',player:'결합을 시도한다',
      narration:'보라는 몸을 굳혔다.',state:'미삽입',location:'푸딩의 집',
      result:{ok:false,kind:'join',text:'결합 실패 · 미삽입',stance:'refuse'}}
  ],intimacy:{position:'정상위 (missionary)',penetrated:false,joinFailed:true,sleeping:false},
    lastRecordResult:{ok:false,kind:'join',text:'결합 실패 · 미삽입',turn:5,stance:'refuse'}};
  const joinCont=continuity(joinSession,'보라',{tactic:'join',rawText:'결합을 시도한다'});
  assert.match(joinCont.prompt,/결합 실패/);
  assert.match(joinCont.conflict('보라는 그를 받아들이며 깊은 곳까지 느꼈다.'),/결합하지 않았다/);
  assert.match(src,/const cached = !regenerate && Boolean\(entry\.storyText\)/);
  assert.match(src,/재생성하기 전까지 이 결과를 유지합니다/);
  assert.match(src,/const storyAssetExists = async \(asset\)/);
  assert.match(src,/img\.onerror = \(\) => done\(false\)/);
  assert.match(src,/storyAssetExists\(asset\)/);
  assert.match(src,/continuity: jevContinuity\.prompt/);
  console.log('PASS story targets, outcome, retry, preview cache, location move, intimacy, assets, continuity, prose fallback and dialogue');
})().catch(e=>{console.error(e);process.exitCode=1});
