const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../extensions/libra_game_weaver.js'),'utf8');
function section(from,to){
  const i=src.indexOf(from),j=src.indexOf(to,i);
  assert(i>=0 && j>i,from);
  return src.slice(i,j);
}
const textOf=x=>String(x??'').trim(),ensureArray=x=>Array.isArray(x)?x:[];
const settings=()=>({removeWhiteBackground:false,assetCompositing:false});
const uniqueTexts=a=>[...new Set(a.filter(Boolean))], gwNormNameToken=x=>textOf(x).toLowerCase();
const loadFullAsset=async a=>a.key, imageSizeOf=async()=>null, getDocSafe=()=>null;
const {parse,pick,match,rules,resolve,stage,categories,complete,profile}=eval('(()=>{'+
  section('  const NSFW_CATEGORY_RE','  const pickNpcNameFromEntities')+
  section('  const GW_ROM_INITIALS','  const GW_LORE_ALIAS_STOPWORDS')+
  section('  const SEX_CATEGORY_RULES','  const preferredSexKeywords')+
  section('    const resolveCharacterAssets =','    const readScene =')+
  'class Stage {'+section('    setWardrobe(state,','    setIntimacy(motion = {}, name')+'}'+
  'return {complete:completeActorCatalogs,profile:preferredSexProfile,parse:parseSceneImageTags,pick:pickActorImageTag,match:matchImageAsset,rules:imageDisplayRules,resolve:resolveCharacterAssets,stage:new Stage(),categories:classifySexAssetCategories}})()');
const assets=(...list)=>list.map(name=>({name,key:'assets/'+name,sourceType:'character'}));
(async()=>{
  const [sr,standard,hy]=parse(String.raw`\<sr-img outfit="nude" emotion="crying" place="home_living"/><img src=Nari_happy smiling>&lt;hy-img outfit='casual4' emotion=exhausted place="river"/&gt;`);
  assert.equal(standard.src,'Nari_happy smiling');
  const list=assets('sr_a_cowgirl_hard.webp','sr_r_bed_nude.webp','hy_casual40_exhausted.webp','hy_casual4_normal.webp','hy_casual4_exhausted.webp','sr_nude_crying.webp','sr_home_living_nude_crying.webp');
  assert.equal(pick([sr,hy],'A',['A','B'],list.slice(0,2)),sr);
  assert.equal(match(sr,list),list[6]);
  assert.equal(match(sr,list.slice(1,2)),list[1]);
  assert.equal(match(hy,list),list[4]);
  assert.equal(match(hy,[list[2]]),null);
  const scripts=await rules({}, {customscript:[{type:'editdisplay',in:'<fox-img outfit="([^"]+)"/>',out:'{{img::fox_pose_$1}}'}]});
  const [fox]=parse('<fox-img outfit="winter"/>',scripts);
  assert.equal(fox.resolved,'fox_pose_winter');
  assert.equal(match(fox,assets('fox_winter','fox_pose_winter')).name,fox.resolved);
  const run=(sceneTag,sceneCatalog=list)=>resolve('actor',{sceneCatalog,sceneTag});
  const first=await run(sr);
  assert.equal(first.layers.baseUrl,list[6].key);
  assert.equal(first.wardrobeUrls.nude,list[6].key);
  assert.equal((await run(sr,list.slice(0,2))).layers.baseUrl,list[1].key);
  assert.equal((await run(hy)).layers.baseUrl,list[4].key);
  assert.deepEqual(categories('sr_a_cowgirl_back_hard.webp').sort(),['back','cowgirl','hard']);
  const shown=[];
  stage.activeName='A';
  const actor={...first,renderer:{setBase:url=>shown.push(url)},sexUrlCache:{}};
  stage.actors=new Map([['A',actor]]);
  stage.setWardrobe('nude');
  assert(await stage.applyImageTags(parse('<sr-img key="bed_nude"/>')));
  assert.equal(shown.at(-1),list[1].key);
  assert.equal(stage.lastAssetEvent.key,list[1].key);
  assert.equal(await stage.setSceneVariant({ranking:['cowgirl']}),false);
  assert(await stage.setSceneVariant({ranking:['cowgirl','hard']}));
  assert.equal(shown.at(-1),list[0].key);
  assert.equal(stage.lastAssetEvent.key,list[0].key);
  assert.equal(stage.lastAssetEvent.assetName,'sr_a_cowgirl_hard.webp');
  const emotes=assets(...'hello love laugh pout touched ok tired nag sorry shy hmm'.split(' ').map(v=>'hy_emo_'+v));
  const [emote]=parse('<hy-img key="hy_emo_shy" emotion="shy"/>');
  assert.equal((await run(emote,emotes)).layers.baseUrl,'');
  const opaque={name:'hy_emo_love',key:'storage-474'};
  const normal=assets('hy_emotion_shy.webp','demo.webp')[0];
  const mixed=await resolve('actor',{sceneCatalog:[opaque,...emotes,normal],sceneTag:emote,
    assets:[{name:'default',key:opaque.key},normal],thumbnail:{key:opaque.key},sceneOutfit:{assetKey:opaque.key},
    ai:{base:opaque.key}});
  assert.equal(mixed.layers.baseUrl,normal.key);
  assert.equal((await run({},assets('fx/EMO/normal.webp','demo.webp'))).layers.baseUrl,'assets/demo.webp');
  assert.equal(await first.resolveTag([emote],'nude'),null);
  assert.equal((await run({},assets('hy_emo_nude.webp','hy_emo_cowgirl.webp'))).layers.baseUrl,'');
  const third=await run(fox,assets('fox_winter','fox_pose_winter'));
  assert.equal(third.baseName,fox.resolved);
  const restricted=await resolve('actor',{sceneCatalog:list,sceneTag:sr,foreignAssetKeys:[list[6].key]});
  assert.equal(restricted.layers.baseUrl,list[5].key);
  const pending=stage.applyImageTags([sr]);
  stage.setWardrobe('clothed','A',true);
  assert.equal(await pending,false);
  const catalog=assets("sr_r_bed_nude.webp",...Array.from({length:79},(_,i)=>'sr_r_default_'+i),
    'sr_a_missionary.webp','sr_a_doggystyle.webp','hy_r_bed_nude.webp','hy_a_cowgirl.webp');
  const cast=[{name:'세령',assets:catalog.slice(0,80),foreignAssetKeys:[]},
    {name:'혜연',assets:[catalog[82]],foreignAssetKeys:[]}];
  const plan=a=>resolve(a.name,{sceneCatalog:catalog,assets:a.assets,strict:true,foreignAssetKeys:a.foreignAssetKeys});
  assert.equal((await plan(cast[0])).sexAssets.some(a=>a.categories.includes('doggystyle')),false);
  complete(cast,catalog);
  const frames={};
  for(const a of cast){
    const entry=await plan(a);
    stage.actors.set(a.name,{...entry,renderer:{setBase:url=>{frames[a.name]=url;}},sexUrlCache:{}});
    stage.setWardrobe('nude',a.name);
  }
  stage.activeName='혜연';
  const move=(name,position)=>stage.setSceneVariant(profile({tactic:'position',label:position},{intimacy:{position,penetrated:true}}),0,name);
  assert(await move('세령','정상위 (missionary)'));
  assert.equal(frames.세령,catalog[80].key);
  assert(await move('세령','엎드린 후배위 (prone bone)'));
  assert.equal(frames.세령,catalog[81].key);
  assert.equal(frames.혜연,catalog[82].key);
  assert(await move('혜연','기승위 (cowgirl)'));
  assert.equal(frames.혜연,catalog[83].key);
  assert.equal(frames.세령,catalog[81].key);
  const partial=stage.actors.get('세령');
  delete partial.wardrobeUrls.underwear;
  stage.setWardrobe('clothed','세령',true);
  assert.equal(stage.setWardrobe('underwear','세령'),false);
  assert(await move('세령','정상위 (missionary)'));
  assert.equal(frames.세령,catalog[80].key);
  const ambiguous=['세령','소라'].map(name=>({name,assets:[],foreignAssetKeys:[]}));
  complete(ambiguous,catalog);
  assert(ambiguous.every(a=>!a.assets.length));
  console.log('PASS Game Weaver custom image tags, display rules, actor scope, wardrobe and variants');
})().catch(e=>{console.error(e);process.exitCode=1});
