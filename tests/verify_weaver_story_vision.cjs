const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
function section(start,end){
  const i=src.indexOf(start),j=src.indexOf(end,i);
  assert(i>=0 && j>i,start);
  return src.slice(i,j);
}
const textOf=v=>String(v??'').trim(),ensureArray=v=>Array.isArray(v)?v:[];
const isEmoAsset=()=>false,parseSalvageJson=()=>null,nowMs=Date.now,llmText=String;
const setTimeout=(cb,n)=>global.setTimeout(cb,n).unref();
const {analyze,choices,guide,frame}=eval('(()=>{'+
  section('  const callLlmText =','  const setCssVar =')+
  section('  const hash32 =','  const detRoll =')+
  section('  const storyAssetList =','  const storyMarkers =')+
  'return {analyze:analyzeStoryImages,choices:storyImageChoices,guide:storyImageGuide,frame:storyVisionFrame}})()');

(async()=>{
  const {choose,bridge}=new Function('serviceOf','withTimeout','setTimeout',
    section('  const chooseSceneClothing =','  const spokenDialogueGuide =')+
    'return {choose:chooseSceneClothing,bridge:createContextBridge}')(
      sdk=>sdk.entity,async p=>p,cb=>cb());
  const fallback={description:'교복',assetKey:'a',source:'filename'};
  const vision={description:'파란 재킷',assetKey:'a',source:'vision'};
  assert.equal(choose(null,fallback,'흰 셔츠').info,'흰 셔츠');
  assert.equal(choose(fallback,null,'흰 셔츠').source,'lore');
  assert.equal(choose(null,vision,'흰 셔츠').info,'파란 재킷');
  assert.equal(choose({source:'user',description:'코트'},vision,'셔츠').info,'코트');
  assert.equal(choose(null,fallback,'').info,'교복');
  const temporary={ok:true,source:'filename',outfit:fallback,retryable:true};
  const success={ok:true,source:'vision',outfit:vision};
  const runPreview=async (responses,ipc=false)=>{
    let count=0;
    const request=async()=>responses[count++];
    const sdk=ipc?{ipc:{post:async()=>({results:[await request()]})}}:{entity:{previewSceneOutfit:request}};
    const result=await bridge(sdk).previewSceneOutfit('chat','보라','a');
    assert.equal(count,responses.length);
    return result;
  };
  assert.deepEqual(await runPreview([temporary,success]),vision);
  assert.deepEqual(await runPreview([temporary,temporary],true),fallback);
  assert.equal(await runPreview([{...temporary,cancelled:true}]),null);
  assert.equal(await runPreview([{...temporary,outfit:{assetKey:'b'}}]),null);
  assert.equal(await runPreview([null],true),null);
  const canvas={getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,AAAA'};
  const doc={createElement:()=>canvas,defaultView:{Image:class{
    set src(v){this.naturalWidth=1024;this.naturalHeight=768;this.onload();}
  }}};
  assert.equal((await frame('blob:test',doc)).base64,'AAAA');
  assert.deepEqual([canvas.width,canvas.height],[512,384]);
  const db=new Map(),calls=[];
  let model='vision-A',replacement='original',fail=false;
  const sdk={storage:{
    getItem:async(k,s)=>structuredClone(db.get(s+k)),
    setItem:async(k,v,s)=>db.set(s+k,structuredClone(v))
  },llm:{
    getStatus:async()=>({profiles:{aux3:{provider:'openai',model,ready:true}}}),
    call:async(sys,user,opts)=>{
      calls.push(opts);
      if(fail) return 'invalid';
      return JSON.stringify({images:opts.images.map((v,i)=>({index:i+1,
        description:v.base64.endsWith('4')?'식당에서 미소를 짓는다':'길에서 팔짱을 끼고 있다'})).reverse()});
    }
  }};
  const fresh=()=>({storyQuality:'standard',sceneLog:[{assetKey:'0',narration:'식당에서 미소를 짓는다'}],
    registeredAssets:Array.from({length:7},(_,i)=>({name:i+'.png',key:String(i)}))});
  const read=async a=>({mimeType:'image/jpeg',base64:'private-picture-'+(a.key==='2'?replacement:a.key==='6'?'5':a.key)});
  const run=(entry,scope='chat',profile='aux3')=>analyze(sdk,entry,scope,profile,read,()=>{},()=>true);
  await run(fresh(),'chat','off');
  await run({...fresh(),storyQuality:'local'});
  assert.equal(calls.length,0);
  const a=fresh(),b=fresh();
  await Promise.all([run(a),run(b)]);
  assert.deepEqual(calls.map(c=>c.images.length),[4,1]);
  assert.ok(calls.every(c=>c.profile==='aux3' && c.forceProfile==='aux3'));
  assert.equal(choices(b)[0].key,'4');
  assert.match(guide(choices(b)),/실제 이미지 관찰 식당에서 미소/);
  assert.doesNotMatch(JSON.stringify([...db])+guide(choices(a)),/private-picture/);
  replacement='changed';
  await run(fresh());
  assert.equal(calls.length,3);
  assert.equal(calls.at(-1).images.length,1);
  model='vision-B';
  await run(fresh());
  assert.equal(calls.length,5);
  fail=true;
  assert.match(await run(fresh(),'another'),/분석 실패/);
  fail=false;
  await run(fresh(),'another');
  assert.equal(calls.length,8);
  await analyze(sdk,fresh(),'cancelled','aux3',read,()=>{},()=>false);
  assert.equal(calls.length,8);
  sdk.settings={getAll:()=>({storyVisionLimit:'4'})};
  await run(fresh(),'limited');
  assert.equal(calls.length,9);
  assert.equal(calls.at(-1).images.length,4);
  console.log('PASS thumbnail, vision routing, batches, duplicate images, persistent cache, cancellation-safe retry and visual ranking');
})().catch(e=>{console.error(e);process.exitCode=1});
