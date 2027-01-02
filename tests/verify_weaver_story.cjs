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
  const cafe={storyQuality:'local',personaName:'푸딩',cast:['보라','유민'],place:{name:'골목'},sceneLog:[
    {turn:1,location:'식당',speaker:'유민',dialogue:'보라야, 왜 그렇게 봐?',inner:'눈치챘나?',assetKey:'y',
      narration:'유민이 메뉴판을 접었다.',supporting:[{speaker:'보라',dialogue:'조건이요? 밥 먹자는 데 웬 조건.'}]},
    {turn:2,location:'식당',speaker:'보라',dialogue:'연습 같은 거 안 했어. 그럴 리가.',player:'물을 따른다'},
    {turn:3,location:'골목',speaker:'보라',player:'"둘만 얘기하자"고 문자를 보낸다',
      narration:'유민은 원래 자리에 남았다. 보라와 함께 골목으로 이동했다.'},
    {turn:4,location:'골목',speaker:'보라',player:'"우리 사귀는 거 비밀로 할 필요 있을까?"',narration:'보라는 숨을 삼켰다.'}
  ],registeredAssets:[{key:'y',name:'y.png'}]};
  const cafeOriginal=JSON.stringify(cafe.sceneLog);
  const offline=await write({llm:{call:()=>assert.fail()}},cafe);
  assert.doesNotMatch(offline,/일행은|조건이요|연습 같은|눈치챘나|푸딩은 "우리/);
  assert.match(offline,/문자를 보낸다[\s\S]*남았다[\s\S]*푸딩이 물었다[\s\S]*있을까\?”/);
  assert.doesNotMatch(offline,/\{\{img::/);
  assert.equal(JSON.stringify(cafe.sceneLog),cafeOriginal);
  assert.match(prompt(cafe),/유민 → 보라/);
  assert.match(prompt(cafe),/비공개 속마음/);
  assert.doesNotMatch(prompt({...cafe,includeThoughts:false}),/눈치챘나/);
  assert.match(prompt({...cafe,priorChat:'조건이 있었지.'}),/웬 조건/);
  const longLog=[1,2].map(turn=>({turn,location:'식당',speaker:'보라',narration:'창가에 앉았다. '.repeat(340),
    dialogue:turn===1?'선배, 뭐 먹어요?':'나중에 얘기해요.'}));
  const single=[];
  await write({llm:{call:(_,body)=>{
    single.push(body);
    return '보라는 창가에 앉았다. '.repeat(180);
  }}},{sceneLog:longLog,personaName:'푸딩',storyQuality:'standard'});
  assert.equal(single.length,1);
  assert.match(single[0],/나중에 얘기/);
  longLog.forEach(row=>row.narration=row.narration.repeat(2));
  const segments=[],stages=[];
  await write({llm:{call:(_,body)=>{
    segments.push(body);
    return '보라는 창가에 앉았다. '.repeat(180)+(segments.length===1?'방금 전 문단의 끝.':'마지막 문단.');
  }}},{sceneLog:longLog,personaName:'푸딩',storyQuality:'fast'},{onStage:v=>stages.push(v)});
  assert.equal(segments.length,2);
  assert.doesNotMatch(segments[0],/나중에 얘기/);
  assert.match(segments[1],/앞 구간의 마지막 기록[\s\S]*선배, 뭐 먹어요/); // 구간은 동시에 쓰고 앞 기록을 넘긴다
  assert.match(segments[1],/보라 → 푸딩.*높임 어미/);
  assert.match(stages.at(-1),/2\/2 구간/);
  const draft='푸딩이 물었다.\n\n“우리 사귀는 거 비밀로 할 필요 있을까?”\n\n보라는 숨을 삼켰다.';
  for(const quality of ['fast','standard','precise']){
    const calls=[];
    const testEntry={personaName:'푸딩',storyQuality:quality,sceneLog:[{...cafe.sceneLog.at(-1),location:''}]};
    const sdk={llm:{call:(sys,body,opts)=>{
      calls.push(opts.label);
      if(opts.label.endsWith('director')) return '{"scenes":["공개 제안과 침묵"]}';
      if(opts.label.endsWith('editor')) return '{"patches":[{"from":"숨을 삼켰다","to":"숨을 삼켰다가는 입을 다물었다"}]}';
      if(quality==='precise') assert.match(body,/공개 제안과 침묵/);
      return draft;
    }}};
    const result=await write(sdk,testEntry);
    assert.equal(calls.length,{fast:1,standard:1,precise:3}[quality]);
    assert.equal(result,quality==='precise'?draft.replace('삼켰다','삼켰다가는 입을 다물었다'):draft);
    if(quality==='precise'){
      const invalid={...testEntry,storyText:''};
      const replies=['invalid',draft,'{"patches":[{"from":"우리","to":"너희"}]}'];
      assert.equal(await write({llm:{call:()=>replies.shift()}},invalid),draft);
      assert.match(invalid.storyReason,/구성 생략.*교정본 검증 실패/);
    }
  }
  // 이동과 대상이 빠지면 한 번만 보정한다.
  let once=0;
  const moved={storyQuality:'fast',personaName:'푸딩',priorChat:'2026.05.14 · 13:25 · 후문 식당 · 푸딩, 보라',sceneLog:[{turn:1,location:'옥상',speaker:'보라',narration:'바람을 맞으며 섰다.',dialogue:'시원하다.'}]};
  const fixed='후문 식당을 나선 보라는 옥상에 올라가서 바람을 맞았다. “시원하다.”';
  assert.equal(await write({llm:{call:()=>++once===1?'보라는 바람을 맞으며 난간에 기대어 섰다. “시원하다.”':fixed}},moved),fixed);
  assert.equal(once,2);
  assert.equal(moved.storySource,'model');
  const pairEntry={cast:['유나','보라'],sceneLog:[{turn:1,actionTarget:'유나',speaker:'유나',player:'손을 흔든다',narration:'유나가 고개를 끄덕였다.'}]};
  const callsForTarget=[];
  const targetFallback=await write({llm:{call:(_,body)=>{callsForTarget.push(body);return '보라는 한동안 창밖을 쳐다보았다. 저 멀리 가로등이 켜지기 시작했다.';}}},pairEntry);
  assert.equal(callsForTarget.length,2);
  assert.match(callsForTarget[1],/행동 상대 이름 누락.*유나/);
  assert.equal(pairEntry.storySource,'local');
  assert.match(targetFallback,/유나/);
  let concurrent=0,peak=0;
  const requests=[];
  const series=await write({llm:{call:async(_,body)=>{
    const i=requests.push(body);
    peak=Math.max(peak,++concurrent);
    await new Promise(resolve=>setTimeout(resolve,i%2?15:1));
    concurrent--;
    return '보라는 창가에 앉았다. '.repeat(180)+'마지막 문장 '+i+'.';
  }}},{sceneLog:Array.from({length:5},(_,i)=>({...longLog[0],turn:i+1})),storyQuality:'fast'});
  assert.equal(peak,2);
  assert.equal(requests.length,5);
  assert.match(requests[2],/마지막 문장 2/);
  assert.match(series,/마지막 문장 1[\s\S]*마지막 문장 5/);
  const input=prompt(entry,{pair:true});
  assert.match(input,/행동 대상: 세령/);
  assert.match(input,/행동 대상: 혜연/);
  assert.match(input,/판정: 실패/);
  assert.equal(beat({speaker:'보라',player:'정상위 (missionary)(으)로 결합한다'}),'보라와 정상위로 결합한다');
  assert.equal(beat({stateTarget:'세령',player:'옷을 모두 벗긴다'}),'세령의 옷을 모두 벗긴다');
  const bad='**세령:** "약속은요?"\n혜연 · 고개를 돌렸다.';
  const novel='세령이 뒤를 돌아봤다.\n\n“약속은요?”\n\n푸딩은 문을 연다. 혜연 쪽의 문은 잠겨 있었다. 세령이 고개를 돌렸다.\n\n“기다려.”';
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
    assert.match(local,/문을 연다/);
    assert.doesNotMatch(local,/\*\*| · |판정:|\(으\)/);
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
  const roundTrip={sceneLog:['도서관','정원','도서관'].map((location,i)=>({location,turn:i+1,narration:location+'에 도착했다.'}))};
  assert.equal(gap(roundTrip,'도서관에서 정원으로 갔다가 도서관으로 돌아왔다.'),'');
  assert.match(gap(roundTrip,'도서관에서 정원으로 갔다.'),/이동이 빠졌다/);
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
  assert.deepEqual(registeredOnly.map(a=>a.name),['ok.png']);
  const tagged=insert('첫 문단입니다.\n\n둘째 문단입니다.\n\n셋째 문단입니다.\n\n{{img::fake_key}}',assetEntry);
  assert.doesNotMatch(tagged,/\{\{img::/);
  assert.doesNotMatch(tagged,/fake_key|bora_icon1/);
  const cleaned=clean('문단 {{img::bora_sex_01.png}} {{img::missing.png}} <img src="http://asset.localhost/missing.png">',assetEntry);
  assert.doesNotMatch(cleaned,/\{\{img::bora_sex_01\.png\}\}/);
  const illustrations=await registry({getCharacter:()=>({additionalAssets:[
    ['보라_미소','assets/fresh.webp'],['기존.png','assets/old.png'],['다른별명.png','assets/old.png'],
    ['중복.png','aa.png'],['중복.png','bb.png'],['지난채팅.png','past.png']
  ]})});
  const illustrated={storyQuality:'precise',cast:['보라','유민'],registeredAssets:illustrations,
    priorChat:'{{img::지난채팅.png}}',sceneLog:[{speaker:'보라',assetKey:'assets/old.png',narration:'보라가 미소를 지었다.'}]};
  const novelLine='보라가 가만히 미소를 지었다. 메뉴판 너머로 조용히 눈을 맞췄다.';
  const prompts=[];
  const picture=await write({llm:{call:(_,body,opts)=>{
    prompts.push(body);
    if(opts.label.endsWith('director'))return '{"scenes":["미소"]}';
    if(opts.label.endsWith('editor'))return '{"patches":[]}';
    return '⟦A1⟧\n'+novelLine+'\n⟦A1⟧\n한 번 더.\n⟦A99⟧\n끝.\n{{img::가짜.png}}';
  }}},illustrated);
  assert.match(prompts[1],/⟦A1⟧ 보라_미소/);
  assert.doesNotMatch(prompts[1].split('[삽화 후보').at(-1),/기존|다른별명|중복|지난채팅|assets\//);
  assert.match(picture,/^\{\{img::보라_미소\}\}\s+보라가/);
  assert.equal(picture.match(/img::/g).length,1);
  assert.doesNotMatch(picture,/⟦|가짜/);
  const opened=[];
  const storyAssetExists=async a=>{opened.push(a.key);return a.key!=='bad.png';};
  const verify=eval('(()=>{'+section('  const storyAssetList =','  const SCENE_STORY_SYS =')+
    section('      const verifiedStoryText =','      const finalizeScene =')+'return verifiedStoryText})()');
  const checked=await verify(picture+'\n{{img::손상.png}}\n{{img::삭제.png}}',{...illustrated,
    registeredAssets:[...illustrations,{name:'손상.png',key:'bad.png'},{name:'미선택.png',key:'unused.png'}]});
  assert.equal(checked,picture);
  assert.deepEqual(opened,['assets/fresh.webp','bad.png']);
  assert.doesNotMatch(insert('⟦A1⟧\n유민이 고개를 들었다.',illustrated,[{key:'a',name:'보라.png',actor:'보라'}]),/img::/);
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
  const undressed=continuity({sceneLog:[],turn:4,lastSceneMove:{turn:4,localMove:true},
    intimacy:{penetrated:true,wardrobe:{outerTop:'off',outerBottom:'off',underwearTop:'off',underwearBottom:'off'}}},'보라');
  const moveOut={narration:'보라는 겉옷 앞섶을 한 손으로 여민 채 돌아봤다. 옷매무새를 가다듬었다. 손을 잡았다.'};
  enforce(moveOut,undressed);
  assert.equal(moveOut.narration,'손을 잡았다.');
  assert.equal(undressed.conflict('바닥에 겉옷이 놓였다.'),'');
  assert.doesNotMatch(prompt({sceneLog:[{turn:1,speaker:'보라',state:'전라',narration:'여민 겉옷 위로 손을 얹었다. 눈을 떴다.'}]}),/여민 겉옷/);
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
  const failedBeatEntry={personaName:'푸딩',cast:['보라','유민'],place:{name:'파스타집'},sceneLog:[
    {turn:1,actionTarget:'보라',speaker:'보라',player:'테이블 아래에서 발을 살짝 밀어내며 "발, 무거운데."라고 낮게 말한다.',
      result:{ok:false,kind:'action',text:'발을 밀어낸다 실패'},
      narration:'보라의 운동화 끝이 푸딩의 발등 위에서 멈췄다.',dialogue:'…무거우면, 빼면 되잖아.',
      supporting:[{speaker:'유민',action:'포크를 굴렸다.',dialogue:'아까부터 말이 반 박자씩 늦네.'}],location:'파스타집'}
  ]};
  const droppedStory='보라는 메뉴판을 접었다.\n\n“무거우면, 빼면 되잖아.”';
  const recovered=await write({llm:{call:()=>droppedStory}},failedBeatEntry,{pair:true});
  assert.match(recovered,/발, 무거운데/);
  assert.match(recovered,/보라의 운동화 끝/);
  assert.match(recovered,/무거우면, 빼면 되잖아/);
  const failedPrompt=prompt(failedBeatEntry,{pair:true});
  assert.match(failedPrompt,/\[반드시 본문에 포함 · 실패한 시도도 생략 금지\]/);
  assert.match(failedPrompt,/발, 무거운데/);
  assert.ok(failedPrompt.indexOf('대사(보라') < failedPrompt.indexOf('동석자 유민'),'lead reply must precede the supporting beat');
  console.log('PASS story targets, outcome, retry, preview cache, location move, intimacy, assets, continuity, prose fallback and dialogue');
})().catch(e=>{console.error(e);process.exitCode=1});
