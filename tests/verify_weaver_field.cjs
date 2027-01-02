const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const build=require('../tools/build-weaver-rpg.cjs');
const source=build();
assert(source===fs.readFileSync(path.join(__dirname,'../extensions/libra_game_weaver.js'),'utf8'),'run node tools/build-weaver-rpg.cjs');
const field=build.fieldSource();
const core=require('../tools/game-weaver-core.js');
const api=new Function('isLikelyNpcTitle','GW_CORE_V4',field.slice(0,field.indexOf('// Runs inside'))+
  'return {dateRequest,livingAction,skillInput,parseSkills,applySkills,trainDuos,teamDuos,analyze,generate,route,walk,travel,createState,advance,objectEvent,routine,settle,describe,resolveObject,populate,genres,selected,localJobs,beginJob,fieldSkill,chase,parseEdits,worldData,designOf,editPlan,installDesign,makePreview,fireEvent,checkRoutes};})();return fieldMode;')(()=>false,core);
const {analyze,generate,route,walk,travel}=api;
const w=analyze({name:'아리아',globalLore:[{content:'도서관에서'}]},
  {message:[{name:'세라',role:'char',data:'기숙사에서'}]}, {world:{state:{meta:{lastLoc:'정원'}}}},
  [{packet:{s:'시장에서'}}],'별',[],['세라']);
assert.deepEqual(w.places,['정원','기숙사','시장','도서관']);
assert.deepEqual(w.roster.flat(),['아리아']);
for(let seed=0;seed<100;seed++){
  const names=['아리아','리나'],place=seed%2?'도서관':'정원';
  const map=generate(place,names,seed);
  assert.deepEqual(map.tiles,generate(place,names,seed).tiles);
  for(const start of [{x:12,y:8},{x:2,y:8},{x:22,y:8}]){
    for(const npc of map.actors){
      assert(!map.free(npc.x,npc.y));
      assert(route(map,start,npc,true));
    }
    for(const x of [1,23])assert(route(map,start,{x,y:8}));
  }
}
assert.deepEqual(api.genres(['고등학교에서 공부하는 학생']),['학원']);
assert.deepEqual(api.genres(['일상 카페']),['일상']);
assert(!api.selected(api.createState('normal',w),true));
const genreWorld=analyze({name:'리나',desc:'마법 아카데미 탐정 동아리. 숲에 고블린이 있다.'},{message:[{role:'char',data:'아카데미에 고블린이 나타났다. 아카데미에서 사건의 단서를 조사한다.'}]});
const simWorld=api.createState('mix',genreWorld);
assert.deepEqual(simWorld.genres,['추리','학원','판타지']);
const all=api.createState('all',{...w,currentEvent:'정원에 고블린이 나타났다. 정원에서 사건의 단서를 조사한다.',genres:api.genres(['카페 마법 학원 탐정 연인 무협 무림 생존 우주선'])});
assert.equal(all.genres.length,8);
const skills=structuredClone(all);
api.fieldSkill(skills,'학원');api.fieldSkill(skills,'학원');assert.equal(skills.skills.학점,1);
api.fieldSkill(skills,'추리');assert(api.selected(skills).clue);
api.fieldSkill(skills,'SF');assert(api.selected(skills,true).exposed);
api.fieldSkill(skills,'일상');api.fieldSkill(skills,'생존');
assert(skills.inventory.some(i=>i.name==='비상식량'));
for(const j of api.localJobs(all)){
  const scene=core.createScene({objective:j.objective});
  assert(api.beginJob(scene,all,j.key),j.objective);
}
function runJob(s,j,actions){
  const scene=core.createScene({objective:j.objective});
  assert(api.beginJob(scene,s,j.key));
  const session={unified:scene,sceneLog:[],fieldJob:j.key};
  for(const a of actions){
    const r=core.evaluateTurn(scene,typeof a==='string'?{actionId:a,qteResult:'perfect'}:a);
    assert(r.ok,JSON.stringify(r).slice(0,100));
    session.sceneLog.push({kind:'turn',result:{ok:true},location:s.place,speaker:'리나'});
  }
  return api.settle(s,session,{inventory:structuredClone(s.inventory),quests:[]});
}
const reject=runJob(simWorld,api.selected(simWorld,true),[{actionId:'strike',godmod:true}]);
assert.equal(api.selected(reject,true).hp,100);
const damage=runJob(simWorld,api.selected(simWorld,true),['strike']);
assert(api.selected(damage,true).hp<100);
assert.equal(api.selected(simWorld,true).hp,100);
assert.equal(api.selected(damage,true).encounter.enemies.length,1);
let win=damage;
for(let i=0;i<10&&api.selected(win,true);i++)win=runJob(win,api.selected(win,true),['strike']);
assert(!api.selected(win,true));assert.equal(win.xp,75);
assert.equal(win.inventory.find(i=>i.name==='전리품').qty,1);
const evidence=runJob(simWorld,api.selected(simWorld),['inspect','evidence']);
assert.equal(api.selected(evidence).index,2);
const cleared=runJob(evidence,api.selected(evidence),['logic','deduce']);
assert.equal(cleared.skills['증거'],1);
assert.equal(api.selected(cleared),undefined,'학원 설정만으로 다음 의뢰를 만들지 않음');
const demo=api.worldData(require('../docs/weaver-midnight-school.json'));
const demoState=api.createState('demo',w);
for(const m of demo.maps)api.checkRoutes(api.makePreview(demoState,demo,m.name));
const visit=api.makePreview(demoState,demo,demo.maps[0].name);
for(const kind of ['이벤트','출입문','보물상자','출입문','이벤트']){
  const tile=demo.maps.find(m=>m.name===visit.sim.place).cells.find(t=>t.kind===kind);
  api.fireEvent(visit,tile);
}
assert(visit.sim.inventory.some(i=>i.name==='방송부 배지'));
{
const roster=api.analyze({name:'리나',desc:'불꽃',skills:['화염구'],globalLore:[{content:'유나는 궁수다.'}]},{message:[]},{},[{packet:{s:'유나가 검술을 배웠다.'}}],'별');
assert.equal(roster.profile('리나').cards[0][0],'리나 · 화염구');
assert.equal(roster.profile('유나').role,'사격');
assert.equal(roster.profile('유나').passive,'검술');
assert.equal(roster.profile('별').role,'협력');
const raid=core.createScene({objective:'전투 · 호위대'});
const group=raid.objective.enemy;
group.hp=group.maxHp=160;
core.formParty(group,['별','유나','리나'].map(name=>({name,kit:roster.profile(name)})));
core.deployEnemies(group,'SF');
const forecast=()=>core.partyPlan(group);
assert.equal(forecast().intents.length,3);
group.party[0].hand=[0,1,2];group.party[1].hand=[0,1,2];
const weak=['참','관','타'].indexOf(forecast().weak);
assert(core.orderCard(group,0,weak));
assert(core.orderCard(group,1,(weak+1)%3));
assert.match(forecast().links[0],/교차 협공/);
group.party[1].aim=1;
assert.equal(forecast().links.length,0);
group.party[1].aim=0;
core.evaluateTurn(raid,{actionId:'strike'});
assert.equal(forecast().intents[1].intent,'역저격');
assert.equal(forecast().intents[2].intent,'재생');
core.evaluateTurn(raid,{actionId:'strike'});
assert.equal(forecast().intents[0].armor,8);
assert.deepEqual(core.partyPlan(core.restoreScene(raid).objective.enemy).intents,forecast().intents);
core.evaluateTurn(raid,{actionId:'guard'});
group.party[2].hand=[7,9,10];
assert(core.orderCard(group,2,7));
core.evaluateTurn(raid,{actionId:'guard'});
assert.equal(forecast().intents[0].intent,'방어 파쇄');
assert.equal(forecast().intents[1].intent,'회복 차단');
assert.equal(forecast().intents[1].target,2);
group.party.forEach(p=>p.line='후열');
assert(forecast().intents[0].sweep);
}
{
  const lore=api.analyze({name:'유나',skills:['결계'],globalLore:[{content:'별과 유나는 다리에서 서로를 구했다.'}]},{message:[]},{},[{summary:'유나가 얼음을 다뤘다.'}],'별');
  const s=api.createState('duo',lore),names=['별','유나'];
  const input=api.skillInput(s,lore,names);
  assert(input.characters[1].sources.some(([k])=>k==='기억'));
  assert(input.pairs[0].facts[0].includes('다리'));
  const data={kits:names.map((name,i)=>({name,role:'파수꾼',proof:'강을 지켰다',trait:name+'의 서약',when:i?'후열':'전열',gain:'피해',
    cards:['속공','정밀'].map(style=>({title:name+style,type:i?'참':'관',style,when:'고유기',gain:'위력'}))})),
    links:[{names,title:'얼음다리',gain:'지휘',when:'교차',reason:'다리에서 구출',evidence:0}]};
  assert.throws(()=>api.parseSkills({...data,kits:[]},input));
  const bad=structuredClone(data);bad.kits[0].cards[0].gain='무적';
  assert.throws(()=>api.parseSkills(bad,input));
  const result=api.parseSkills(data,input);
  api.applySkills(s,result);api.applySkills(s,result);
  const d=s.duos[0];assert.equal(d.xp,1);assert.equal(d.level,1);
  const reloaded=api.createState('duo',lore,s);
  assert(reloaded.profiles.every(p=>p.kit.generated));
  const scene=core.createScene({objective:'전투 · 대장'}),foe=scene.objective.enemy;
  core.formParty(foe,result.profiles);core.deployEnemies(foe,'SF');foe.duos=s.duos;
  foe.enemies[0].resist='참';
  foe.party.forEach((p,i)=>{p.hand=[9,10,8];assert(core.orderCard(foe,i,9))});
  const plan=core.partyPlan(foe);
  assert.equal(plan.list[0].hit,20);assert.equal(plan.list[0].strength,17);
  assert.equal(plan.pairs[0].skill,'얼음다리');
  const turn=core.evaluateTurn(scene,{actionId:'strike'});
  assert(turn.combat.beats.some(b=>b.kind==='clash'&&b.win));
  assert(turn.combat.beats.some(b=>b.kind==='strike'&&b.label==='얼음다리'));
  assert.equal(turn.combat.beats.filter(b=>b.kind==='strike').reduce((v,b)=>v+b.value,0),turn.combat.damage);
  assert.equal(turn.combat.beats.filter(b=>b.kind==='counter').reduce((v,b)=>v+b.value,0),turn.combat.incoming);
  assert.match(turn.combat.clash,/얼음다리/);assert.equal(foe.points,4);
  api.trainDuos(s,scene.history);assert.equal(d.level,2);
  s.npcs[0].bond=10;api.teamDuos(s,names);api.teamDuos(s,names);assert.equal(d.xp,5);
  api.trainDuos(s,scene.history);assert.equal(d.level,3);
  const locked=api.createState('locked',lore);
  data.links[0].evidence=99;
  api.applySkills(locked,api.parseSkills(data,input));assert.equal(locked.duos[0].level,0);
  locked.npcs[0].bond=3;assert.equal(api.teamDuos(locked,names)[0].level,1);
}
const draftWorld=api.createState('design',w);
const layout=api.designOf(draftWorld);
const ops=api.parseEdits('6,4에 나무를 심어줘; 오른쪽 위에 NPC 유나를 배치해줘; 새 장소 별관을 추가해줘',draftWorld.place);
const maps=api.editPlan(layout,[...ops,{kind:'출입문',x:8,y:4,to:'별관',requires:'열쇠'},{kind:'이벤트',x:7,y:4,item:'열쇠',once:true}],draftWorld.place);
const doc=api.worldData({format:'GameWeaver.World',version:1,maps,assets:[]});
assert.equal(doc.maps[0].cells[1].name,'유나');
const preview=api.makePreview(draftWorld,doc,draftWorld.place);
api.checkRoutes(preview);
assert(!preview.map.free(6,4));
const gate=maps[0].cells[2],event=maps[0].cells[3];
api.fireEvent(preview,gate);assert.equal(preview.sim.place,draftWorld.place);
api.fireEvent(preview,event);api.fireEvent(preview,event);assert.equal(preview.sim.inventory[0].qty,1);
api.fireEvent(preview,gate);assert.equal(preview.sim.place,'별관');
assert.throws(()=>api.worldData({...doc,version:2}));
assert.throws(()=>api.worldData({...doc,assets:[{name:'bad',png:'data:text/html,xx'}]}));
assert.throws(()=>api.editPlan(maps,[{x:12,y:8,kind:'벽'}],draftWorld.place));
const chaseMaps=api.editPlan(layout,[{x:12,y:7,kind:'추격자'}],draftWorld.place);
const pursued=api.makePreview(draftWorld,{maps:chaseMaps},draftWorld.place);
assert(!api.chase(pursued));assert(api.chase(pursued));assert.equal(pursued.sim.energy,85);
const locked=api.editPlan(layout,[{x:11,y:8,kind:'벽'},{x:13,y:8,kind:'벽'},{x:12,y:7,kind:'벽'},{x:12,y:9,kind:'벽'}],draftWorld.place);
assert.throws(()=>api.checkRoutes(api.makePreview(draftWorld,{maps:locked},draftWorld.place)));
const battle=core.createScene({objective:'전투 · 고블린'});
const foe=battle.objective.enemy;
core.formParty(foe,[{name:'영웅'},{name:'유나'}]);
foe.party[0].hand=[0,1,2];foe.party[0].pile=[3,6,8];
foe.party[1].hand=[3,4,6];foe.party[1].pile=[0,1,2];
const weakness=['참','관','타'].indexOf(core.partyPlan(foe).weak);
assert(core.orderCard(foe,0,weakness));
assert(core.partyPlan(foe).won);
assert(core.orderCard(foe,1,4));
assert.equal(core.partyPlan(foe).points,3);
assert(!core.orderCard(foe,1,8));
const victory=core.evaluateTurn(battle,{actionId:'strike'});
assert.equal(victory.combat.incoming,0);assert(victory.combat.clash.includes('합 승리'));
assert.equal(foe.points,2);assert.equal(foe.party[0].hand.length,3);
assert.equal(foe.party[0].discard.length,1);
const restored=core.restoreScene(battle);
assert.deepEqual(restored.objective.enemy.party,foe.party);
assert(core.orderCard(foe,0,foe.party[0].hand[0]));
assert(!core.orderCard(foe,1,3));
const real=analyze({name:'세령',desc:'현대 일상물. 직장인. 판타지 소설을 좋아한다.'},{message:[{data:'게임 속 슬라임을 물리쳤다.'}]},{world:{state:{meta:{lastLoc:'오피스텔 1301 현관'}}}});
const flat=real.places[0];
const resident=api.createState('home',real,{id:'home',place:flat,places:[flat,'교실','여행자 여관'],genres:['학원','판타지'],jobs:[{place:flat,id:'판타지',foe:'슬라임'},{place:flat,id:'학원'}],inventory:[{name:'기념품',qty:1}]});
assert.deepEqual(resident.genres,['일상','연애']);
assert(!resident.places.includes('교실'));assert.equal(resident.jobs.length,0);
assert.equal(resident.inventory[0].name,'기념품');
const apartment={world:real,sim:resident,seed:'home'};travel(apartment,0);
assert(apartment.map.room);assert(![...apartment.map.tiles.values()].some(t=>['약초','위협','나무','상자'].includes(t)));
assert(!api.describe(resident).includes('봉인함'));
api.livingAction(resident,'택배');api.livingAction(resident,'택배');
assert.equal(resident.inventory.find(i=>i.name==='간식').qty,1);
for(const job of [api.dateRequest(resident)]){
 resident.jobs.push(job);
 const scene=core.createScene({objective:job.objective});
 assert(api.beginJob(scene,resident,job.key));
 assert.equal(scene.objective.kind,job.id==='일상'?'meal':'date');
}
const lootWorld={...w,genres:['판타지']};
const sim=api.createState('c',lootWorld);
const npc=sim.npcs[0],here=sim.place;
api.objectEvent(sim,here,'봉인함');assert.equal(sim.inventory.length,0);
api.objectEvent(sim,here,'상자');api.objectEvent(sim,here,'상자');
assert.equal(sim.inventory[0].qty,1);
assert(api.describe(sim).includes('황동 열쇠'));
const entry={kind:'turn',player:'같이 가자',dialogue:'그래, 가자',speaker:npc.name,location:here,result:{ok:true},bondDelta:2};
const stage={inventory:structuredClone(sim.inventory)};
const after=api.settle(sim,{sceneLog:[entry]},stage);
assert.equal(api.routine(after,after.npcs[0])[1],'동행');
assert.equal(after.npcs[0].bond,2);
assert(!npc.follow);
const denied=api.settle(sim,{sceneLog:[{...entry,result:{ok:false}}]},stage);
assert(!denied.npcs[0].follow);
const met=api.settle(sim,{sceneLog:[{...entry,player:'오후 2시에 도서관에서 만나자',dialogue:'좋아'}]},stage);
api.advance(met,295);
assert.deepEqual(api.routine(met,met.npcs[0]),['도서관','약속 대기']);
api.advance(met,60);assert(!met.npcs[0].meet);
const unlock=api.settle(sim,{sceneLog:[{...entry,player:'봉인함을 연다'}]},stage);
assert.equal(stage.inventory[0].name,'별빛 원석');
assert(api.describe(unlock).includes('봉인함 처리됨'));
const draft={rpg:{inventory:[]},sceneLog:[]};
const empty=api.createState('d',lootWorld);
for(const action of ['상자를 연다','상자를 연다','봉인함을 연다']){
  const row={...entry,player:action};draft.sceneLog.push(row);
  api.resolveObject(empty,draft,row);
}
assert.deepEqual(draft.rpg.inventory.map(i=>[i.name,i.qty]),[['별빛 원석',1]]);
assert.equal(api.settle(empty,draft,draft.rpg).flags.length,2);
assert.equal(empty.flags.length,0);
const group=structuredClone(empty);
group.npcs.push({name:'세라',home:here,bond:0,visits:0},{name:'하나',home:here,bond:0,visits:0,follow:true});
const part=api.settle(group,{sceneLog:[{...entry,location:'어시장',player:'장소 이동',fieldMove:{from:here,followed:['세라'],stayed:['하나']}}]},stage);
assert.equal(api.routine(part,part.npcs[1])[1],'동행');
assert.equal(api.routine(part,part.npcs[2])[0],here);
const moveNpc=api.settle(empty,{sceneLog:[{...entry,npcMoves:[{name:npc.name,place:'본관'}]}]},stage);
assert.equal(api.routine(moveNpc,moveNpc.npcs[0])[0],'본관');
const moved=api.settle(after,{sceneLog:[{...entry,location:'항구',player:'항구로 이동'}]},stage);
assert.equal(moved.place,'항구');
assert.equal(api.routine(moved,moved.npcs[0])[0],'항구');
const onMap={world:{...w,places:moved.places},seed:1,sim:moved};
travel(onMap,moved.places.indexOf('항구'));
assert.equal(onMap.map.actors[0].name,npc.name);
assert(walk(onMap,0));api.populate(onMap);
assert.equal(onMap.map.actors[0].y,onMap.hero.y+1);
api.advance(sim,13*60);assert.equal(api.routine(sim,npc)[1],'수면');
const game={world:w,seed:1};
travel(game,0);
assert(walk(game,3));assert(!walk(game,3));
walk(game,0);
for(const d of route(game.map,game.hero,{x:23,y:8}))assert(walk(game,d));
assert.equal(game.index,1);
walk(game,1);assert.equal(game.index,0);
console.log('Field data, 100 layouts, collision, travel and bundle OK');
if(process.argv[2]){
  // Optional local browser exercise, with the production factory and a mock RisuAI host.
  const fixture=source.replace('session.commitStory = commitStageOutcome;', 'window.stageTest=session;session.commitStory=commitStageOutcome;').replace(/^  LibraLink\.define\(manifest, factory,.*$/m,'window.initFieldTest=factory;');
  const html=`<!doctype html><meta charset="utf-8"><body><pre id="status">WAIT</pre>
  <script>
  const sample=document.createElement('canvas');sample.width=240;sample.height=320;
  const painter=sample.getContext('2d');painter.fillStyle='#24467a';painter.fillRect(0,0,240,320);
  painter.fillStyle='#ffc654';painter.fillRect(40,60,160,160);
  window.risuai={readImage:async key=>key==='assets/yuna.png'?sample.toDataURL():null,getCurrentCharacterIndex:async()=>0,getCurrentChatIndex:async()=>0,
  getCharacterFromIndex:async i=>window.flatMode?{name:'세령',chaId:'res',desc:'현대 일상물. 휴학 중. 판타지 소설을 좋아한다.'}:i===0?{name:'아리아',chaId:'a',additionalAssets:[['유나_attack','assets/yuna.png','png']],desc:'마법 학원의 탐정. 근처에 고블린이 있다.'}:null,
  getChatFromIndex:async()=>window.testChat,setChatToIndex:async(i,j,c)=>window.testChat=c};window.testChat={id:'c',message:[{role:'char',data:'도서관에서 아리아가 기다린다. 도서관에 척후병과 함께 고블린이 나타났다. 도서관에서 단서를 조사해 달라고 한다.'}]};</script>
  <script>${fixture.replace(/<\/script/gi,'<\\/script')}</script>
  <script>
  (async()=>{
    let browserError='';window.addEventListener('error',e=>browserError=e.message);const store=new Map();let app;
    const noop=()=>{},empty=async()=>null;
    const hooks=await initFieldTest({settings:{getAll:()=>({dataContext:false,canonLock:false})},storage:{removeItem:async k=>store.delete(k),getItem:async k=>store.get(k),setItem:async(k,v)=>store.set(k,v)},
    isConnected:()=>!!window.mockOnline,onUnload:noop,ipc:{on:noop,post:empty},memory:{getScope:async()=>({scopeId:'test'})},
    ui:{registerApp:a=>app=a},llm:{call:async(sys,user)=>{if(sys.includes('위버 고유기 설계')){
      const input=JSON.parse(user.slice(0,user.lastIndexOf('}')+1));
      const kits=input.characters.map(({name})=>({name,role:'등불지기',proof:'서고 탐색',trait:name+' 잔광',when:'약점',gain:'균형',
        cards:['등불','새벽'].map(title=>({title:name+title,type:'관',when:'전열',gain:'피해',style:'속공'}))}));
      const links=input.pairs.map(({names},i)=>({names,title:'서가의 약속'+i,gain:'관통',when:'교차',evidence:null}));
      return {text:JSON.stringify({kits,links})};
    }if(sys.includes('JSON 배열만'))return {text:JSON.stringify([{x:4,y:3,kind:'등불'}])};if(sys.includes('수업 중 돌발'))return {text:'교사가 칠판을 가리킨다.'};return null},getStatus:empty},services:{get:noop},log:msg=>window.lastLog=msg});

    const q=s=>document.querySelector(s);

    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const click=selector=>{const b=q(selector);if(!b)throw Error('missing '+selector);b.click()};
    const byLabel=t=>{const b=[...document.querySelectorAll('.gw-desk button')].find(b=>b.textContent===t);if(!b)throw Error('button '+t);b.click()};
    {
      const run=(name,options={})=>app.onAction(name,options,{scopeId:'test'});
      const check=(v,t)=>{if(!v)throw Error(t+' '+browserError)};
      const settle=async pred=>{for(let i=0;i<120;i++){if(pred())return;await wait(50)}throw Error('timeout '+stageTest.turn+' '+stageTest.unified.activity+' '+stageTest.unified.objective.enemy?.hp+' '+[...document.querySelectorAll('[data-battle]')].map(n=>n.dataset.battle+Number(n.disabled))+' '+browserError+' '+window.lastLog+' '+q('.gw-film')?.textContent.slice(-42)+' '+pred)};
      const menu=key=>{click('[data-action=open-menu]');click('[data-action='+key+']')};
      const launch=async opts=>{
        const response=await run('gw3-launch-unified',opts);await wait(200);
        check(window.stageTest&&q('.gw2-overlay'),'start '+response?.toast);
        stageTest.qteAuto=true;
      };
      await launch({freshStart:true});
      await stageTest.submitFreeText('책상 사이를 돌아다니며 교재를 찾는다.');
      click('[data-control-execute]');
      await settle(()=>stageTest.turn===1);
      check(!q('.gw-direct'),'no exploration map');
      await wait(900);
      stageTest.qteAuto=true;
      await stageTest.selectTactic('strike');click('[data-control-execute]');
      check(q('.gw-arena .card'),'combat view');
      byLabel('지시 취소');check(!stageTest.unified.objective.enemy&&stageTest.turn===1,'cancel combat');
      await stageTest.selectTactic('strike');click('[data-control-execute]');
      click('.gw-arena .card');byLabel('작전 확정 · 첫 행동 실행');
      await settle(()=>stageTest.turn===2&&q('[data-battle=escape]')&&!q('[data-battle=escape]').disabled);
      check(stageTest.unified.objective.enemy.enemies.length===1,'invented enemies');
      click('[data-battle=escape]');click('[data-control-execute]');
      await settle(()=>stageTest.turn===3);
      check(!q('.gw-direct'),'no chase map');
      await wait(1500);
      check(!q('[data-action="play-logs"],[data-el="play-select"]'),'archive only before launch');
      menu('pause-play');await settle(()=>!q('.gw2-overlay'));
      const home=document.createElement('div');
      home.innerHTML=(await app.render({scopeId:'test'})).tabs[0].html;
      document.body.append(home);
      let pendingHome;
      home.onclick=e=>{pendingHome=run(e.target.dataset.extAction)};
      const archive=home.querySelector('[data-ext-action="gw-logs"]');
      check(archive&&archive.getClientRects().length&&!archive.closest('details'),'visible before launch');
      archive.click();await pendingHome;await wait(100);
      check(q('.gw-desk').textContent.includes('T3'),'archive');q('.gw-desk button:nth-of-type(2)').click();
      check(q('.gw-desk').textContent.includes('교재'),'log rows');byLabel('닫기');
      check(!q('.gw2-overlay')&&!q('.gw-desk'),'archive closed without starting');
      home.querySelector('[data-ext-action="gw3-launch-unified"]').click();await settle(()=>q('[data-stage-choice=resume]'));click('[data-stage-choice=resume]');await pendingHome;home.remove();await wait(200);stageTest.qteAuto=true;
      const sameStage=stageTest;
      const skip=new MutationObserver(()=>q('.gw-film button')?.click());skip.observe(document.body,{childList:true,subtree:true});
      if(!stageTest.unified.objective.enemy){
        await stageTest.selectTactic('strike');click('[data-control-execute]');byLabel('작전 확정 · 첫 행동 실행');
        await settle(()=>stageTest.turn===4);
      }
      const ready=()=>q('[data-battle=escape]')&&!q('[data-battle=escape]').disabled;
      await settle(()=>!stageTest.unified.objective.enemy||ready());
      check(!q('.gw-direct'),'no pixel field during combat');
      for(let i=0;i<8&&stageTest.unified.objective.enemy;i++){
        const t=stageTest.turn;
        click('[data-battle=strike]');
        await settle(()=>stageTest.turn>t&&(!stageTest.unified.objective.enemy||ready()));
      }
      await wait(900);
      check(stageTest===sameStage&&stageTest.unified.activity==='dialogue'&&!q('[data-battle=strike]'),'victory returned');skip.disconnect();stageTest.close();await wait(100);
      await launch({freshStart:true,sceneMode:'goal',unifiedObjective:'친구의 신뢰를 얻는다',goalTurns:1});
      check(!stageTest.chatFirst&&stageTest.maxTurns===1,'goal setup');
      await stageTest.submitFreeText('이야기를 듣는다.');
      await settle(()=>q('.gw-limits'));
      byLabel('저장하고 중단');await settle(()=>!q('.gw2-overlay'));
      await run('gw-resume');await wait(200);
      check(stageTest.finished&&q('.gw-limits'),'resume goal');
      byLabel('턴 연장 +6');check(stageTest.maxTurns===7&&!stageTest.finished,'extend');
      menu('play-limit');byLabel('무제한 대화로 전환');
      check(stageTest.chatFirst&&stageTest.unified.objective.chat&&stageTest.turn===1,'switch chat');
      await stageTest.submitFreeText('이어서 이야기를 한다.');
      check(stageTest.turn===2&&!stageTest.finished,'continue');
      if(browserError)throw Error(browserError);
      document.querySelector('#status').textContent='PASS interactive explore, pause, resume, combat, escape, return, log, goal, extend, unlimited';
      return;
    }

  })().catch(e=>document.querySelector('#status').textContent='FAIL '+e.stack);
  </script>`;
  fs.writeFileSync(process.argv[2],html);
}
