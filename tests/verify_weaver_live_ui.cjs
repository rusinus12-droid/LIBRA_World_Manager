// Chromium runs the complete plugin with the field test's offline RisuAI host.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'weaver-ui-'));
const file=path.join(dir,'game.html');
execFileSync(process.execPath,[require.resolve('./verify_weaver_field.cjs'),file,'branch']);
let source=fs.readFileSync(file,'utf8').replace('window.stageTest=session;', 'window.stageTest=session;window.testRing=()=>draftRings.get(scopeId);window.testTiming=()=>{CARTRIDGES[session.cartridgeId].hasQte=true;session.qteAuto=false;return runTimingQte()};');
// Optional offline cast assets and deterministic scene text. No production renderer changes.
if(process.env.WEAVER_CAST){
  const html=fs.readFileSync(path.resolve(__dirname,'../dist/weaver-design/cinematic.html'),'utf8');
  const art=html.match(/<button id=portrait[^>]*>(<svg[\s\S]*?<\/svg>)/)[1]
    .replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replace('width="100%" height="100%"','width="680" height="580"');
  const images=['#7485b1','#a15862','#468b83'].map(hue=>'data:image/svg+xml;base64,'+Buffer.from(art.replaceAll('#7485b1',hue)).toString('base64'));
  source=source.replace("sample.toDataURL():null",JSON.stringify(images[0])+":null")
    .replace("additionalAssets:[['유나_attack','assets/yuna.png','png']]","additionalAssets:[]")
    .replace("const npcName = pickedNpc ||","const npcName = '아리아' ||")
    .replace('const actorNames = uniqueTexts(savedCast.length','const actorNames = ["#scoutRumor","#scoutPanel","#scoutWatch","#scoutTrail","#scoutMove","#scoutCaught","#scoutUndo","#scoutResume","#scoutAway","#textHeight","#rumorAsk","#offer","#accept","#decline","#lateTrust","#npcCancel","#gossip","#ties","#gossipUndo","#gossipResume","#meetWarning","#meetTime","#meetTalk","#appointment","#socialNews","#meetLate","#meetMiss","#meetUndo","#meetResume","#meetCancel","#multi","#actorLab","#schedule","#journal","#dream"].includes(location.hash)?["아리아","유나","보라"]:uniqueTexts(savedCast.length')
    .replace('await stage.load(actorAssets);','actorAssets.forEach((a,i)=>a.layers={baseUrl:'+JSON.stringify(images)+'[i]});await stage.load(actorAssets);')
    .replace('window.stageTest=session;','window.stageTest=session;window.showLine=typeDialogue;');
}
source=source.replace("const cells=ensureArray(knownWorld?.maps?",'const cells=location.hash==="#layout"?[{kind:"탁자",x:8,y:5},{kind:"장식",name:"의자",x:7,y:5},{kind:"장식",name:"의자",x:9,y:5},{kind:"책장",x:3,y:1}]:ensureArray(knownWorld?.maps?');
source=source.replace('if(!fieldBefore)return knownWorld;', 'if(location.hash.startsWith("#scout"))return {places:["도서관","카페"],npcs:[{name:"나리",home:"카페",where:"도서관",until:location.hash==="#scoutAway"?0:570}]};if(!fieldBefore)return knownWorld;');
source=source.replace('const knownWorld=fieldData?', 'const knownWorld=location.hash.startsWith("#vault")&&location.hash!=="#vaultEmpty"?{maps:[{name:"도서관",cells:[{kind:"탁자",x:8,y:5},{kind:"의자",x:7,y:5},{kind:"책장",x:3,y:1},{kind:"출입문",x:8,y:6,to:"복도"}]}]}:fieldData?');
// Exercise the embedded SDK's settings generator and window template with local data.
const plugin=fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
function portion(a,b){const i=plugin.indexOf(a),j=plugin.indexOf(b,i+a.length);if(i<0||j<0)throw Error(a);return plugin.slice(i,j)}
const shellCSS=portion('const APP_SHELL_CSS = ',';/*</app-shell-css>*/').replace(/@import[^\n]+/g,'');
const sdkView=portion('const settingsPageHtml =','const settingValueFrom =')+portion('const winButtonsHtml =','const settingsSchema =');
const template=portion('el.innerHTML = '+String.fromCharCode(96)+'\n                      <div class="ext-app-win"', 'restoreScroll(el, scrollMemo)');
source=source.replace('dataContext:false,canonLock:false',"dataContext:false,canonLock:false,compactDialogue:location.hash==='#compact'");
source=source.replace('window.initFieldTest=factory;', 'window.initFieldTest=factory;window.testManifest=manifest;')
  .replace('const openQuickEntry = () => {','const openQuickEntry = window.quick = () => {');
// 이야기 목표 시험용 가짜 AI 응답: 추천 요청과 반응 집필만 대신한다.
source=source.replace("llm:{call:async(sys,user)=>{","llm:{call:async(sys,user)=>{if(window.questFake){const t=window.questFake(sys);if(t)return {text:t}}");
source='<!doctype html><script>window.mountWindow=async(appSpec,settingsOpen)=>{'+shellCSS+';'+sdkView+
  'const manifest=testManifest,view=await appSpec.render({scopeId:"test"}),el=document.createElement("div"),tabs=view.tabs,active=tabs[0].id,badges=view.headerBadges,hasSettings=true,connected=false,liveSnap={active:[]},appState={},aiLiveHtml=()=>"",headerActionsHtml=()=>"",confirmHtml=()=>"",esc=x=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(String.fromCharCode(34),"&quot;"),pageBody=settingsOpen?settingsPageHtml(manifest.settings,{},esc)+(view.settingsFooterHtml||""):tabs[0].html;el.className="libra-ext-app-overlay";document.body.append(el);const style=document.createElement("style");style.textContent=APP_SHELL_CSS;document.head.append(style);'+template+'};<\/script>'+source;
async function exercise(){
  const scenario=location.hash.slice(1);
  const visible=sel=>[...document.querySelectorAll(sel)].find(b=>b.offsetWidth && b.offsetHeight);
  const hit=sel=>{
    const b=visible(sel);
    if(!b||b.disabled)throw Error('unavailable '+sel);
    b.scrollIntoView({block:'nearest'});
    const r=b.getBoundingClientRect();
    if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('covered '+sel);
    b.click();
  };
  const start=async (line,fresh)=>{
    window.testChat.message[0].data=line;
    const home=document.createElement('div');
    home.innerHTML=(await app.render({scopeId:'test'})).tabs[0].html;
    document.body.prepend(home);
    check(!home.querySelector('[data-ext-action=gw-field],[name=sceneMode],[name=campaignMode],[data-ext-action=gw-resume]'),'mode picker');
    let pending;
    home.onclick=e=>{pending=run(e.target.dataset.extAction,{freshStart:fresh})};
    hit('[data-ext-action=gw3-launch-unified]');
    if(!fresh){
      await settle(()=>visible('[data-stage-choice=resume]'));
      if(scenario==='resumePrompt')return;
      hit('[data-stage-choice='+(scenario==='freshChoice'?'fresh':scenario==='cancelChoice'?'cancel':'resume')+']');
    }
    const result=await pending;
    if(scenario==='cancelChoice'&&!fresh){check(!q('.gw2-overlay'),'cancel started');return}
    home.remove();await wait(500);
    check(visible('.gw2-overlay'),result?.toast||'stage');
    stageTest.qteAuto=true;
  };
  const scene=scenario==='date'?'아리아와 둘이 카페에서 데이트를 시작한다.':
    scenario==='dungeon'?'아리아와 함께 던전에 진입한다.':
    ['quest','clue'].includes(scenario)?'아리아와 고대 유적 탐험을 시작한다.':'도서관에서 아리아가 책을 읽고 있다.';
  if(['entry','settings','quick','history'].includes(scenario)){
    if(scenario==='history'){
      await mountWindow(app,false);
      store.set('game-weaver.play-history.v1',[{id:'local',at:Date.UTC(2026,0,1),turn:2,place:'도서관',entries:[{turn:1,speaker:'아리아',narration:'아리아가 등불을 낮췄다.',dialogue:'저 벽부터 볼까요?'},{turn:2,speaker:'아리아',player:'벽에 새겨진 문양을 살펴본다.',dialogue:'여기만 빛이 비치네요.'}]}]);
      await run('gw-logs');hit('.gw-play-history p~button');
      check(q('.gw-play-history').textContent.includes('문양'),'history detail');
    }else if(scenario==='quick'){await mountWindow(app,false);window.quick();await wait(550);check(visible('.gw3-entry-card'),'quick entry')}
    else{
      await mountWindow(app,scenario==='settings');await wait(200);
      if(scenario==='settings')check(document.querySelectorAll('[data-ext-setting]').length===testManifest.settings.filter(f=>f.key&&!f.hidden).length,'missing settings');
      else check(visible('[data-ext-action=gw3-launch-unified]'),'entry');
      const body=q('.ext-app-body');check(body.scrollWidth<=body.clientWidth+1,'shell overflow '+body.scrollWidth+'/'+body.clientWidth);
    }
    q('#status').textContent='PASS '+scenario;return;
  }
  await start(scenario==='room'?'도서관에서 아리아가 책을 읽고 있다. 창가에 놓인 소파와 책장이 있다. 침대는 없다.':scene,true);
  if(['resumePrompt','resumeChoice','cancelChoice','freshChoice'].includes(scenario)){
    const id=stageTest.playId;
    menu('pause-play');await settle(()=>!q('.gw2-overlay'));
    await start(scene,false);
    if(scenario!=='resumePrompt'&&scenario!=='cancelChoice')check((stageTest.playId===id)===(scenario==='resumeChoice'),'wrong saved session');
    q('#status').textContent='PASS '+scenario;return;
  }
  if(scenario.startsWith('vault')){
    const pick=async sel=>{const el=visible(sel);check(el,'missing '+sel);el.scrollIntoView({block:'nearest'});await wait(80);hit(sel);await wait(150)};
    const open=async()=>{await pick('[data-action=open-place]');await pick('[data-room=open]')};
    const room=()=>stageTest.unified.moduleState.roomPuzzles?.[0];
    const act=async kind=>{
      const t=stageTest.turn;
      await pick('[data-room='+kind+']:not(:disabled)');
      await settle(()=>visible('[data-room-status]')&&stageTest.turn===t+1);
      check(stageTest.sceneLog.at(-1).life.puzzle,'record');
    };
    if(scenario==='vaultEmpty')stageTest.rpg.inventory=[];
    else stageTest.rpg.inventory=[{name:'손전등',qty:1}];
    if(scenario==='vaultLow')stageTest.relationship={trust:25};if(scenario==='vaultHigh')stageTest.relationship={trust:75};
    if(scenario==='vaultPrior')stageTest.sceneLog.push({location:'도서관',turn:0,inquiry:{type:'조사',target:'책장'},result:{ok:true}});
    await open();
    check(visible('.gw-lock').scrollWidth<=visible('.gw-lock').clientWidth+1,'lock overflow');
    if(scenario==='vaultHigh'){
      await act('help');check(room().clues.filter(c=>c.found).length===2,'trusted ally');
    }else if(scenario==='vaultPrior')check(q('.gw-lock').textContent.includes('이전 조사'),'prior');
    else if(scenario==='vaultLow')check(visible('[data-room=help]').disabled,'low trust');
    else if(scenario==='vaultEmpty')check(visible('[data-room=tool]').disabled,'no inventory');
    else if(scenario==='vaultStart')check(q('.gw-lock').textContent.includes('의자 방향'),'geometry');
    else{
      await act('tool');
      check(room().clues.filter(c=>c.found).length===2&&stageTest.rpg.inventory[0].qty===1,'tool use');
      if(scenario==='vaultUndo'){
        await pick('[data-action=close-place]');await stageTest.undo();await wait(300);check(!room()&&stageTest.turn===0,'undo');
      }else if(scenario==='vaultReturn'){
        await pick('[data-action=close-place]');
        await stageTest.moveToPlace('복도');await wait(400);
        check(stageTest.place.name==='복도','leave room');
        await stageTest.moveToPlace('도서관');await wait(400);await open();
        check(visible('[data-room-status]').textContent.includes('2/3'),'return progress');
      }else if(scenario==='vaultResume'){
        await pick('[data-action=close-place]');menu('pause-play');await settle(()=>!q('.gw2-overlay'));await start(scene,false);await open();
        check(room().clues.filter(c=>c.found).length===2,'resume');
      }else if(scenario!=='vaultTool'){
        await act(scenario==='vaultHelp'?'help':'search');
        check(room().clues.every(c=>c.found),'missing clues');
        if(scenario==='vaultHelp')check(room().helped,'aid');
        else{
          const keys=[...document.querySelectorAll('[data-room=search]')].sort((a,b)=>a.querySelector('b').textContent.length-b.querySelector('b').textContent.length).map(b=>b.dataset.index);
          const enter=async order=>{for(const i of order)await pick('[data-room=mark][data-index="'+i+'"]');await act('unlock')};
          await enter([...keys].reverse());check(!room().solved&&room().attempts===1,'wrong answer');
          if(scenario!=='vaultWrong'){
            await enter(keys);check(room().solved&&visible('[data-room=exit]'),'escape');
            if(scenario==='vaultExit'){
              await pick('[data-room=exit]');await settle(()=>stageTest.place.name==='복도');await wait(650);check(document.body.innerText.includes('밀실을 빠져나와 복도에 도착했다.'),'stale place');
            }
          }
        }
      }
    }
    q('#status').textContent='PASS '+scenario;return;
  }
  if('scoutRumor scoutPanel scoutWatch scoutTrail scoutMove scoutCaught scoutUndo scoutResume scoutAway textHeight'.split(' ').includes(scenario)){
    if(scenario==='textHeight'){
      const box=q('.gw-vn-box');
      showLine(innerWidth>700?'창문을 타고 흘러내리던 빗줄기가 가늘어졌다. 책장 너머에서 익숙한 목소리가 들렸다. 아리아와 유나는 서로의 일과를 이야기하다가, 복도 쪽을 돌아보며 잠시 말을 멈췄다. 보라는 기다렸다는 듯 책갈피를 접고 자리에서 일어났다.':'아리아와 유나가 책을 덮고 창밖을 바라보았다. 빗소리가 잦아들자 보라가 먼저 자리에서 일어났다.','이제 같이 나갈까요?','fast');
      await wait(600);box.click();await wait(300);
      check(box.scrollHeight<=box.clientHeight+1,'text overflow '+box.scrollHeight+'/'+box.clientHeight);
    }else{
      const pick=async sel=>{const el=visible(sel);check(el,'missing '+sel);el.scrollIntoView({block:'nearest'});await wait(80);hit(sel);await wait(160)};
      const trailing=['scoutTrail','scoutMove','scoutCaught','scoutAway'].includes(scenario);
      const open=async()=>{await pick('[data-action=open-place]');await pick('[data-scout=open]')};
      stageTest.gauges.attention=stageTest.place.attention=stageTest.unified.gauges.attention=scenario==='scoutCaught'?100:5;
      const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h};
      const who=trailing?'나리':'아리아';
      stageTest.seed=1;while(hash(JSON.stringify([stageTest.seed,1,540,who,trailing?'미행':'잠복']))%100<70)stageTest.seed++;
      await open();
      const person=[...document.querySelectorAll('[data-scout=person]')].find(b=>b.textContent===who);
      check(person,'missing '+who);
      await pick('[data-scout=person][data-choice="'+person.dataset.choice+'"]');
      if(trailing)await pick('[data-scout=mode][data-choice="1"]');
      const pop=q('.gw-place-pop');check(pop.scrollWidth<=pop.clientWidth+1,'sheet overflow');
      if(scenario==='scoutAway')check(visible('[data-scout=run]').disabled,'remote trail');
      else if(!['scoutPanel','scoutTrail'].includes(scenario)){
        await pick('[data-scout=run]');
        await settle(()=>stageTest.sceneLog.at(-1)?.life?.scout);await wait(900);
        const row=stageTest.sceneLog.at(-1),r=row.life.scout;
        check(r.name===who&&row.inquiry.target===who&&stageTest.rpg.scene.time.minute===30,'target/time '+JSON.stringify(r));
        check(!!r.caught===(scenario==='scoutCaught'),'risk '+JSON.stringify(r));
        if(scenario==='scoutMove')check(stageTest.place.name==='카페'&&r.ok,'travel '+JSON.stringify(r));
        if(scenario==='scoutCaught')check(stageTest.unified.moduleState.socialBook.people['npc:나리'].exposure===-2&&stageTest.unified.facts.detected,'consequences');
        if(scenario==='scoutWatch')check(r.text.includes('목격'),'witness '+r.text);
        if(scenario==='scoutRumor'){
          await pick('[data-tab=rest]');await pick('[data-rest-tab=mine]');await pick('[data-rest-duration="480"]');
          await pick('[data-rest-run]');await settle(()=>stageTest.sceneLog.at(-1)?.life?.rest);await wait(850);
          if(!visible('[data-rest-tab=social]'))await pick('[data-tab=rest]');
          await pick('[data-rest-tab=social]');await pick('[data-social-view=ties]');
          const card=[...document.querySelectorAll('[data-rumor]')].find(el=>el.textContent.includes('내가 목격한 사건'));
          check(card,'missing witnessed source');card.scrollIntoView({block:'center'});
        }
        if(scenario==='scoutUndo'){
          await stageTest.undo();await wait(300);check(stageTest.turn===0&&!stageTest.sceneLog.some(r=>r.life?.scout),'undo');
        }
        if(scenario==='scoutResume'){
          menu('pause-play');await settle(()=>!q('.gw2-overlay'));await start(scene,false);await open();
          check(visible('[data-scout-log]'),'missing resumed report');visible('[data-scout-log]').scrollIntoView({block:'center'});await wait(200);
        }
      }
    }
    q('#status').textContent='PASS '+scenario;return;
  }
  if('rumorAsk offer accept decline lateTrust npcCancel gossip ties gossipUndo gossipResume'.split(' ').includes(scenario)){
    const pick=async sel=>{const el=visible(sel);check(el,'missing '+sel);el.scrollIntoView({block:'center'});await wait(100);hit(sel);await wait(200)};
    const panel=async()=>{if(!visible('[data-rest-tab=social]'))await pick('[data-tab=rest]');await pick('[data-rest-tab=social]')};
    const rest=async minutes=>{
      const turn=stageTest.turn;
      if(!visible('[data-rest-tab=mine]'))await pick('[data-tab=rest]');
      await pick('[data-rest-tab=mine]');await pick('[data-rest-duration="'+minutes+'"]');
      await pick('[data-rest-run]');
      await settle(()=>stageTest.sceneLog.some(r=>r.turn===turn+1&&r.life?.rest));await wait(800);
      await panel();
    };
    const book=()=>stageTest.unified.moduleState.socialBook;
    const bookYuna=async()=>{await pick('[data-meet-person="1"]');await pick('[data-meet-save]')};
    if(['offer','accept','decline'].includes(scenario)){
      await rest(15);
      check(visible('[data-invite]')&&book().offer,'no offer');
      if(scenario!=='offer'){
        await pick('[data-invite-answer='+(scenario==='accept'?'yes':'no')+']');
        check(!book().offer&&stageTest.meetings.length===(scenario==='accept'?1:0),'offer action');
      }
    }else if(['lateTrust','npcCancel'].includes(scenario)){
      await panel();
      for(let i=0;i<2;i++){await bookYuna();await rest(60)}
      check(book().people['npc:유나'].trust===-3,'trust');
      if(scenario==='npcCancel'){
        await bookYuna();await rest(15);
        check(!stageTest.meetings.length&&stageTest.sceneLog.at(-1).life.events.some(e=>e.kind==='약속 취소')&&book().people['npc:유나'].trust===-3,'cancel');
        visible('[data-social-event]').scrollIntoView({block:'center'});
      }else await pick('[data-social-view=ties]');
    }else{
      await rest(480);
      if(scenario==='gossipResume'){
        menu('pause-play');await settle(()=>!q('.gw2-overlay'));await start(scene,false);await panel();
      }
      await pick('[data-social-view=ties]');
      check(visible('[data-rumor]')&&visible('[data-social-pair]'),'missing rumor '+JSON.stringify(book()).slice(0,180));
      if(scenario!=='ties')visible('[data-rumor]').scrollIntoView({block:'center'});
      if(scenario==='rumorAsk'){
        const receiver=visible('[data-rumor-ask]').textContent.split('에게')[0];
        await pick('[data-rumor-ask]');
        await settle(()=>stageTest.sceneLog.at(-1).turn===2);await wait(700);
        const row=stageTest.sceneLog.at(-1);
        check(row.player.includes('전해 들었는지')&&row.actionTarget===receiver,'misdirected rumor '+row.actionTarget+' '+receiver);
      }
      if(scenario==='gossipUndo'){
        await stageTest.undo();await wait(300);check(!book()?.stories.length,'rumor undo');
      }
    }
    q('#status').textContent='PASS '+scenario;return;
  }
  if('meetWarning meetTime meetTalk appointment socialNews meetLate meetMiss meetUndo meetResume meetCancel'.split(' ').includes(scenario)){
    const pick=async sel=>{const el=visible(sel);check(el,'missing '+sel);el.scrollIntoView({block:'center'});await wait(80);hit(sel);await wait(180)};
    await pick('[data-tab=rest]');await pick('[data-rest-tab=social]');
    check(q('.gw-lab-tabs').scrollWidth<=q('.gw-lab-tabs').clientWidth+1,'tab overflow');
    await pick('[data-meet-person="1"]');
    await pick('[data-meet-save]');
    check(stageTest.meetings.length===1&&stageTest.meetings[0].name==='유나','booking');
    check(visible('[data-meet-save]').disabled,'duplicate booking');
    if(scenario==='meetCancel'){
      await pick('[data-meet-cancel]');check(!stageTest.meetings.length,'cancel');
    }else if(scenario==='meetResume'){
      menu('pause-play');await settle(()=>!q('.gw2-overlay'));await start(scene,false);
      check(stageTest.meetings[0]?.name==='유나','resume booking');
    }else if(scenario!=='appointment'){
      await pick('[data-rest-tab=mine]');
      await pick('[data-rest-duration="'+(scenario==='meetLate'?60:scenario==='meetTime'?30:480)+'"]');
      if(!['meetLate','meetTime'].includes(scenario)){
        await pick('[data-rest-run]');
        check(!stageTest.turn&&visible('[data-rest-run]').textContent.includes('놓치고'),'miss warning');
        if(scenario==='meetWarning'){
          visible('[data-rest-duration="30"]').scrollIntoView({block:'center'});
          q('#status').textContent='PASS '+scenario;return;
        }
      }
      await pick('[data-rest-run]');
      await settle(()=>stageTest.turn===1&&stageTest.sceneLog.some(r=>r.life?.rest));await wait(750);
      const events=stageTest.sceneLog.find(r=>r.life?.rest).life.events;
      check(events.some(e=>e.kind===(scenario==='meetLate'?'지각':scenario==='meetTime'?'만남':'엇갈림'))&&!stageTest.meetings.length,'resolution '+JSON.stringify(events));
      check(events.some(e=>e.names.length===2),'missing encounter');
      if(scenario==='meetUndo'){
        await stageTest.undo();await wait(200);
        check(stageTest.meetings.length===1&&!stageTest.sceneLog.some(e=>e.life?.events?.length),'undo');
      }else{
        if(!visible('[data-rest-tab=social]'))await pick('[data-tab=rest]');
        await pick('[data-rest-tab=social]');
        const cards=document.querySelectorAll('[data-social-event]');
        check(cards.length>=2,'journal');
        cards[['meetTime','meetLate','meetMiss'].includes(scenario)?cards.length-1:0].scrollIntoView({block:'center'});
        if(scenario==='meetTalk'){
          await pick('[data-meet-talk="0"]');await settle(()=>stageTest.turn===2&&stageTest.sceneLog.at(-1).turn===2);await wait(900);
          check(stageTest.sceneLog.at(-1).player.includes('물어본다'),'follow up '+stageTest.sceneLog.at(-1).player);
        }
      }
    }
    q('#status').textContent='PASS '+scenario;return;
  }
  if(['room','layout','schedule','night','dream','journal','nightUndo'].includes(scenario)){
    const furniture=['room','layout'].includes(scenario);
    const pick=async sel=>{const el=visible(sel);check(el,'missing '+sel);el.scrollIntoView({block:'center'});await wait(80);hit(sel);await wait(160)};
    if(furniture){
      await pick('[data-tab=interaction]');await pick('[data-interaction-tab=deep]');
      if(scenario==='layout'){
        check(visible('[data-space-spot="탁자 (8, 5)"]'),'map table');
        check(visible('[data-space-pose="마주 앉기"]'),'opposite seats');
      }else{
        check(visible('[data-space-spot="창가 · 소파"]'),'missing sofa '+visible('.gw-lab-scroll').textContent);
        await pick('[data-space-spot="창가 · 소파"]');
        await pick('[data-space-pose="옆으로 눕기"]');
        check(!visible('[data-space-spot="침대"]'),'phantom bed');
        await pick('[data-space-spot="책장"]');
        check(!visible('[data-space-pose="옆으로 눕기"]')&&!visible('[data-space-run]'),'stale pose');
        await pick('[data-space-spot="창가 · 소파"]');await pick('[data-space-pose="기대기"]');
      }
    }else{
      await pick('[data-tab=rest]');
      if(scenario==='schedule'){
        await pick('[data-rest-tab=life]');check(document.querySelectorAll('.gw-schedule-row').length>=3,'cast');
      }else{
        await pick('[data-rest-tab=mine]');await pick('[data-rest-duration="0"]');
        await pick('[data-watch=on]');
        if(scenario!=='night'){
          const attention=stageTest.gauges.attention;
          await pick('[data-rest-run]');
          await settle(()=>stageTest.turn===1&&stageTest.sceneLog.some(e=>e.life?.rest));await wait(750);
          const row=stageTest.sceneLog.find(e=>e.life?.rest);
          check(row.life.night&&row.life.dream&&row.life.changes.length,'missing events');
          check(row.life.night.attention===-5&&stageTest.rpg.scene.time.day===2,'night clock');
          if(scenario==='nightUndo'){
            await stageTest.undo();await wait(200);
            check(!stageTest.sceneLog.some(e=>e.life?.rest)&&stageTest.rpg.scene.time.day===1,'undo failed');
          }else{
            if(!visible('[data-rest-tab=life]'))await pick('[data-tab=rest]');
            await pick('[data-rest-tab=life]');
            check(visible('[data-life-night]')&&visible('[data-life-dream]'),'journal missing');
            if(scenario==='journal')visible('.gw-lab-scroll').scrollTop=visible('.gw-lab-scroll').scrollHeight;
            else visible('[data-life-dream]').scrollIntoView({block:'center'});
          }
        }
      }
    }
    check(!browserError,browserError);
    q('#status').textContent='PASS '+scenario+' '+innerWidth;return;
  }

  if(['bodyLab','wearLab','poseLab','depthLab','sleepLab','myLab','alarmLab','restTurn','actorLab','spaceTurn','restMiss','alarmTurn'].includes(scenario)){
    const rest=['sleepLab','myLab','alarmLab','restTurn','restMiss','alarmTurn'].includes(scenario);
    if(scenario==='restMiss'||scenario==='restTurn'||scenario==='myLab'||scenario==='alarmLab'){
      hit('.gw-goal');await wait(150);
      q('[data-quest-text]').value='아리아와 도서관의 비밀 풀기';
      q('[data-quest-deadline]').value='오늘 12:00';
      hit('[data-quest-start]');await wait(180);
    }
    hit(rest?'[data-tab=rest]':'[data-tab=interaction]');await wait(180);
    const page={bodyLab:'tools',wearLab:'clothes',poseLab:'deep',spaceTurn:'deep',depthLab:'advanced',actorLab:'tools',sleepLab:'sleep'}[scenario]||'mine';
    hit('['+(rest?'data-rest-tab':'data-interaction-tab')+'='+page+']');await wait(180);
    const sc=()=>visible('.gw-lab-scroll');
    const press=async sel=>{
      const b=visible(sel);check(b,'not found '+sel);
      b.scrollIntoView({block:'center'});await wait(80);hit(sel);await wait(170);
    };
    check(sc()?.dataset.lab===page,'wrong page '+page);
    check(sc().scrollWidth<=sc().clientWidth+1,'overflow '+page);
    if(page==='clothes'){await press('[data-dress-mode=on]');await press('[data-dress-mode=off]');check(visible('[data-redress]'),'redress')}
    if(page==='advanced')await press('[data-deep-accordion]');
    if(page==='sleep'){
      await press('[data-sleep-method=tea]');
      check(visible('[data-sleep-run=tea]'),'tea');
    }
    if(scenario==='actorLab'){
      const n=stageTest.activeNpc;await press('.gw-lab-person [data-target]');check(stageTest.activeNpc!==n&&visible('.gw-lab-person').textContent.includes(stageTest.activeNpc),'switch actor');
    }
    if(scenario==='spaceTurn'){
      await press('[data-space-pose]');await press('[data-space-run]');await settle(()=>stageTest.turn===1);await wait(600);
      check(stageTest.intimacy.posture||stageTest.lastRecordResult?.kind==='posture','posture');
    }
    if(scenario==='alarmTurn'){
      await press('[data-rest-duration="0"]');const alarm=visible('[data-rest-alarm]');alarm.value='07:15';alarm.dispatchEvent(new Event('change',{bubbles:true}));await wait(100);
      await press('[data-rest-run]');await settle(()=>stageTest.turn===1);await wait(700);
      const t=stageTest.rpg.scene.time;check(t.day===2&&t.hour===7&&t.minute===15,'alarm '+JSON.stringify(t));
    }else if(page==='mine'){
      await press('[data-rest-duration="'+(scenario==='alarmLab'?'0':'480')+'"]');
      check(visible('[data-rest-before]'),'deadline '+sc().innerText);
      if(scenario==='restMiss'){await press('[data-rest-run]');await press('[data-rest-run]');await settle(()=>stageTest.turn===1);await wait(700);check(stageTest.quest.status==='missed','missed deadline')}
      if(scenario==='restTurn'){
        await press('[data-rest-run]');check(stageTest.turn===0,'unconfirmed');
        await press('[data-rest-before]');await press('[data-rest-run]');
        await settle(()=>stageTest.turn===1);await wait(700);
        const t=stageTest.rpg.scene.time;
        check(t.hour===11&&t.minute===45&&stageTest.quest.status==='active','wrong wake '+JSON.stringify(t));
      }
    }
    if(sc())sc().scrollTop=0;
    check(!browserError,browserError);
    q('#status').textContent='PASS '+scenario+' '+innerWidth;return;
  }
  if(['goalCard','goalEdit','goalOpen','goalCycle'].includes(scenario)){
    const dock=visible('.gw-dock'),buttons=[...dock.children].filter(b=>b.offsetWidth);
    check(buttons.length>=4&&['detail','interaction','rest'].every(kind=>buttons.some(b=>b.dataset.tab===kind))&&Math.max(...buttons.map(b=>b.offsetTop))-Math.min(...buttons.map(b=>b.offsetTop))<8,'wrapped dock');
    check(dock.scrollWidth<=dock.clientWidth+1,'dock overflow');
    const bar=visible('.gw-topbar');
    check(bar.scrollWidth<=bar.clientWidth+1,'top overflow');
    const openGoal=async()=>{hit('.gw-goal');await wait(140)};
    const saveGoal=async()=>{hit('[data-quest-start]');await wait(160)};
    await openGoal();
    q('[data-quest-text]').value='아리아와 도서관의 비밀 풀기';
    q('[data-quest-conditions]').value=['발자국을 조사한다','열쇠를 찾는다','잠긴 문을 연다'].join(String.fromCharCode(10));
    q('[data-quest-deadline]').value='해가 뜨기 전';
    await saveGoal();
    check(stageTest.quest?.conditions.length===3 && visible('.gw-quest'),'goal creation');
    Object.assign(stageTest.quest.conditions[0],{done:true,turn:1,evidence:'아리아가 발자국의 방향을 확인했다.'});
    await openGoal();
    check(q('[data-quest-text]').value===stageTest.quest.text,'prefill');
    q('[data-quest-deadline]').value='자정까지';
    await saveGoal();
    check(stageTest.quest.conditions[0].done && stageTest.quest.deadline==='자정까지','lost progress');
    if(scenario==='goalEdit')await openGoal();
    if(scenario==='goalOpen'||scenario==='goalCycle'){
      hit('.gw-quest summary');await wait(120);
      check(q('.gw-quest details').open,'expand');
    }
    if(scenario==='goalCycle'){
      hit('[data-quest-undo]');await wait(120);
      check(!stageTest.quest.conditions[0].done,'undo');
      await openGoal();hit('.gw-goal-form [data-quest-new]');await wait(100);
      q('[data-quest-text]').value='새 목표';
      await saveGoal();check(stageTest.quest.text!=='새 목표','replacement without confirmation');
      await saveGoal();check(stageTest.quest.text==='새 목표','replace');
      await openGoal();hit('.gw-goal-form [data-quest-drop]');await wait(100);hit('.gw-goal-form [data-quest-drop]');await wait(100);
      check(!stageTest.quest,'drop');
    }
    q('#status').textContent='PASS '+scenario+' '+innerWidth;return;
  }
  if(scenario==='compact'){
    check(!visible('[data-slot=hud-bars]'),'compact HUD');
    hit('[data-action=toggle-more]');await wait(120);
    check(visible('[data-slot=hud-bars]'),'expand HUD');
    hit('[data-action=toggle-more]');await wait(120);
    check(!visible('[data-slot=hud-bars]'),'collapse HUD');
    q('#status').textContent='PASS '+scenario;return;
  }
  if(scenario==='home'){
    check(visible('[data-slot=hud-bars]'),'default HUD');
    for(const tab of ['detail','rest','interaction'])check(visible('[data-tab='+tab+']'),'missing '+tab);
  }
  if(window.showLine){
    showLine('아리아가 등불을 낮췄다. 젖은 발자국이 수문 앞에서 뚝 끊겼다.','잠깐만요. 물에 들어가기 전에 저 벽부터 볼까요?','fast');
    await wait(400);
  }
  const keys=()=>[...document.querySelectorAll('[data-slot=hud-bars] [data-gauge]')].map(b=>b.dataset.gauge);
  check(['control','risk','heat','stamina','attention','bond'].every(k=>keys().includes(k)),'gauges '+keys());
  const bars=q('[data-slot=hud-bars]');
  check(bars.scrollWidth<=bars.clientWidth+1 && [...bars.querySelectorAll('.gw-gauge-mini-head')].every(el=>el.scrollWidth<=el.clientWidth+1),'clipped gauges '+bars.clientWidth+'/'+bars.scrollWidth);
  check(!q('.gw-field,.gw-studio,.gw-direct'),'retired screen');
  if(['tools','deep','record','status','builder','builderKey','builderEdit'].includes(scenario)){
    if(['record','builder','builderKey','builderEdit'].includes(scenario)){
      await stageTest.submitFreeText('아리아에게 어떤 책을 읽는지 물어본다.');
      await settle(()=>stageTest.turn===1);await wait(900);
    }
    if(scenario.startsWith('builder')){
      hit('[data-tab=record]');hit('.gw-story-open');await settle(()=>q('[data-el=story-editor]')&&!q('[data-el=story-editor]').readOnly);
      const editor=visible('[data-el=story-editor]');check(editor&&!editor.readOnly,'editor');
      const before=editor.value;editor.value+=' 수정';editor.dispatchEvent(new Event('input',{bubbles:true}));
      check(!q('[data-story=confirm]').disabled&&editor.value!==before,'preview edit');
      if(scenario==='builderEdit'){
        const count=testChat.message.length;
        hit('[data-story=cancel]');check(!visible('.gw-review'),'cancel');
        hit('[data-tab=record]');hit('.gw-story-open');await settle(()=>q('[data-el=story-editor]')&&!q('[data-el=story-editor]').readOnly);
        check(q('[data-el=story-editor]').value.includes('수정'),'edit lost');
        hit('[data-story=retry]');await settle(()=>!q('[data-story=retry]').disabled);
        if(!q('[data-story=previous]').disabled)hit('[data-story=previous]');
        check(testChat.message.length===count,'premature chat save');
      }else{
        editor.value=before;editor.dispatchEvent(new Event('input',{bubbles:true}));
        if(scenario==='builderKey'){
          const h=innerHeight-380;editor.focus();
          Object.defineProperty(visualViewport,'height',{configurable:true,value:h});
          visualViewport.dispatchEvent(new Event('resize'));await wait(250);
          check(q('[data-story=confirm]').getBoundingClientRect().bottom<=h+1&&editor.getBoundingClientRect().top>0,'keyboard overflow');
          const mask=document.createElement('div');mask.style='position:fixed;z-index:2147483647;inset:'+h+'px 0 0;background:#151b29;color:#b7c1d8;display:grid;place-items:center';mask.textContent='가상 키보드 영역 · 380px 시뮬레이션';document.body.append(mask);
        }
      }
    }else{
      const interactionScenario=scenario==='tools'||scenario==='deep';
      hit(interactionScenario?'[data-tab=interaction]':scenario==='status'?'.gw-gauge-mini':'[data-tab='+scenario+']');await wait(240);
      const body=visible('.gw-tab-body');check(body&&visible('[data-panel='+(interactionScenario?'interaction':scenario)+']'),'tab '+scenario);
      if(interactionScenario){
        hit('[data-interaction-tab='+scenario+']');await wait(150);
      }
      if(scenario==='tools'){
        const summary='[data-diagram] summary';hit(summary);check(q('[data-diagram]').open,'diagram open');
        hit(summary);check(!q('[data-diagram]').open,'diagram close');
        check(q('[data-touch-exec]'),'touch controls');hit('[data-interaction-tab=clothes]');check(q('[data-redress]'),'redress');hit('[data-interaction-tab=tools]');
      }
      if(scenario==='deep'){
        hit('[data-pose-catalog] summary');await wait(120);
        const count=document.querySelectorAll('[data-position-pick]').length;
        hit('[data-position-more]');await wait(150);
        check(document.querySelectorAll('[data-position-pick]').length>count,'expanded positions');
        hit('[data-position-more]');await wait(150);
      }
      if(scenario==='status')check(body.querySelectorAll('[role=progressbar]').length>=7,'status bars');
      body.scrollTop=0;
      check(body.scrollWidth<=body.clientWidth+1,'panel overflow '+body.scrollWidth+'/'+body.clientWidth);
    }
  }else if(['home','long','multi','keyboard','fold','hide','drawer'].includes(scenario)){
    check(q('.gw3-base')?.naturalWidth,'portrait missing');
    if(scenario==='drawer'){
      hit('[data-action=show-effects]');
      check(visible('.gw-actions .gw-fx-line'),'missing effects');
      const last=[...document.querySelectorAll('.gw-choice-grid .gw-choice-card')].at(-1);
      last.scrollIntoView({block:'nearest'});
      const rect=last.getBoundingClientRect();
      check(last.contains(document.elementFromPoint(rect.x+24,rect.y+rect.height/2)),'last choice covered');
      hit('[data-action=show-effects]');
      check(!q('[data-action=social]')&&!visible('[data-act=observe]'),'merged dock');
      hit('[data-tab=detail]');
      check(document.querySelector('[data-tactic-section] h4')?.textContent.startsWith('대화'),'talk first');
      hit('[data-action=close-tab]');
      hit('[data-tab=interaction]');await wait(120);
      check(visible('.gw-tab-panel.is-open')&&visible('[data-panel=interaction]'),'missing interaction');
      for(const kind of ['tools','deep']){
        hit('[data-interaction-tab='+kind+']');await wait(120);
        check(visible('[data-panel=interaction]'),'missing '+kind);
      }
      hit('[data-action=close-tab]');
      hit('[data-tab=rest]');await wait(120);
      check(visible('.gw-tab-panel.is-open'),'missing rest');
      hit('[data-action=close-tab]');
      hit('.gw-dock [data-action=open-place]');check(visible('.gw-place-pop'),'dock move');hit('[data-action=close-place]');
      hit('.gw-gauge-mini');check(visible('.gw-tab-panel.is-open'),'status');
    }
    if(scenario==='multi'){
      const actors=[...document.querySelectorAll('.gw3-actor-slot')];
      check(actors.length===3,'actors '+actors.length);
      hit('.gw3-actor-slot:nth-child(2)');await wait(350);
      check(stageTest.activeNpc==='유나','target '+stageTest.activeNpc);
    }
    if(scenario==='long'){
      showLine(Array.from({length:15},(_,i)=>'제'+(i+1)+'구역. 돌계단 아래로 검은 물이 흘렀다. 아리아는 난간에서 손을 떼고 등불을 들어 벽의 글자를 하나씩 짚었다. 멀리서 쇠사슬이 돌에 부딪히는 소리가 들렸다.').join('\n\n'),'여기서 잠시 쉬어 가요.'.repeat(30));
      const box=q('.gw-vn-box');await wait(400);check(box.scrollTop===0,'reading position');
      hit('.gw-read');hit('[data-tab=record]');await wait(180);
      check(!q('.gw-reading')&&getComputedStyle(q('.gw-record-tab')).visibility==='visible','record obscured');
      hit('[data-tab=record]');hit('.gw-read');check(box.scrollHeight>box.clientHeight,'expanded overflow');
      box.scrollTop=120;await wait(250);check(box.scrollTop===120,'scroll moved');box.scrollTop=0;
    }
    if(scenario==='hide'){
      for(const hidden of [true,false,true]){
        const b=visible('[data-action=toggle-ui-hide]'),r=b.getBoundingClientRect();
        check(b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'hide unreachable '+r.y);
        b.click();await wait(250);check(!!q('.gw-ui-hidden')===hidden,'hide restore');
      }
    }
    if(scenario==='fold'){
      for(const folded of [true,false,true]){
        hit('.gw-fold');await wait(180);
        for(const selector of ['.gw-fold','[data-slot=free-input]']){
          const b=visible(selector),r=b.getBoundingClientRect();
          check(b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'fold unreachable '+selector+' '+r.y);
        }
        check(!!visible('.gw-choice-grid')!==folded,'fold toggle');
      }
    }
    if(scenario==='keyboard'){
      const input=q('[data-slot=free-input]');input.focus();input.value='아리아에게 수문에 대해 묻는다';
      const h=innerHeight-380;
      Object.defineProperty(visualViewport,'height',{configurable:true,value:h});
      visualViewport.dispatchEvent(new Event('resize'));await wait(250);
      const r=input.getBoundingClientRect();check(r.bottom<=h+1&&r.top>=0,'keyboard covers input '+r.bottom+' / '+h);
      delete visualViewport.height;input.blur();visualViewport.dispatchEvent(new Event('resize'));await wait(250);
      check(!q('.gw-kb-open'),'keyboard stuck');
      input.focus();Object.defineProperty(visualViewport,'height',{configurable:true,value:h});visualViewport.dispatchEvent(new Event('resize'));await wait(250);
      const mask=document.createElement('div');mask.style='position:fixed;z-index:2147483647;inset:'+h+'px 0 0;background:#151b29;color:#b7c1d8;display:grid;place-items:center';mask.textContent='가상 키보드 영역 · 380px 시뮬레이션';document.body.append(mask);
    }
  }else if(['timing','tap'].includes(scenario)){
    const result=window.testTiming();
    const pad=visible('.gw-tap .gw-send-btn');check(pad&&pad.offsetHeight>=52&&pad.getBoundingClientRect().bottom<=innerHeight&&pad.getBoundingClientRect().top>0,'tap pad '+pad?.offsetHeight);
    if(scenario==='tap'){
      check(q('.gw-qte-zone').style.width==='38%','window');
      const cursor=q('[data-slot=qte-cursor]');
      await settle(()=>Math.abs(parseFloat(cursor.style.left)-50)<13);
      pad.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',isPrimary:true,bubbles:true,button:0}));
      check(['perfect','ok'].includes(await result),'touch failed');
    }
  }else if(scenario==='clue'){
    hit('[data-mission=inspect]');
    if(visible('[data-control-execute]'))hit('[data-control-execute]');
    await settle(()=>stageTest.turn===1);
  }else if(['wave','dodge','choice','savedodge'].includes(scenario)){
    stageTest.qteAuto=false;
    await stageTest.selectTactic('strike');hit('[data-control-execute]');
    await settle(()=>q('.gw-volley canvas'));
    const key=(type,k)=>window.dispatchEvent(new KeyboardEvent(type,{key:k,bubbles:true}));
    if(innerWidth<=600){
      const left=visible('.gw-lanes button');
      check(left?.offsetHeight>=44,'lane hit area');
      left.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',isPrimary:true,bubbles:true}));
      check(left.getAttribute('aria-pressed')==='true','lane switch');
    }else{key('keydown','ArrowLeft');await wait(410);key('keyup','ArrowLeft')}
    if(scenario==='wave'){await wait(3350);hit('.gw-volley footer button');check(q('.gw-volley footer button').textContent==='계속','pause')}
    else{
      await wait(700);await settle(()=>!q('.gw-volley'));
      check(stageTest.unified.objective.enemy.dodge?.hits>=0,'no dodge');
      check(stageTest.currentChoices.some(c=>c.tactic==='strike'),'missing combat choices');
      if(scenario==='savedodge'){
        const hits=stageTest.unified.objective.enemy.dodge.hits;
        menu('pause-play');await settle(()=>!q('.gw2-overlay'));
        await start(scene,false);
        check(stageTest.unified.objective.enemy?.dodge?.hits===hits,'dodge lost');
      }
      if(scenario==='dodge'){
        const skip=new MutationObserver(()=>q('.gw-film button')?.click());
        skip.observe(document.body,{childList:true,subtree:true});
        hit('[data-battle=strike]');
        await settle(()=>stageTest.turn===1);
        check(stageTest.unified.history.at(-1).combat,'no combat');
        await settle(()=>q('.gw-volley canvas'));
        hit('.gw-volley footer button:last-child');
      }
    }
  }else if(scenario==='goal'||scenario==='goalRollback'){
    const line='요즘은 별자리 책을 읽고 있어.';
    window.mockOnline=true;
    window.questFake=sys=>{
      if(sys.includes('도전할 목표를 제안'))return JSON.stringify({goals:[{text:'아리아의 취향 알기',conditions:['읽는 책을 알아낸다']}]});
      if(!sys.includes('인터랙티브 게임 연출 작가'))return '';
      const speaker=/이번 턴의 대상 NPC는 "([^"]+)"/.exec(sys)?.[1];
      return JSON.stringify({speaker,narration:speaker+'이(가) 책등을 쓸어 보였다.',dialogue:line,choices:[],quest:{met:[{id:1,evidence:line}]}});
    };
    hit('[data-quest-open]');hit('[data-quest-suggest]');
    await settle(()=>visible('[data-quest-pick]'));hit('[data-quest-pick]');
    check(q('[data-quest-conditions]').value.includes('읽는 책'),'suggested conditions');
    hit('[data-quest-start]');await wait(200);
    check(q('.gw-quest')?.textContent.includes('목표 0/1'),'quest card');
    await stageTest.submitFreeText('아리아에게 어떤 책을 읽는지 물어본다.');
    await settle(()=>stageTest.turn===1);await wait(1200);
    check(q('.gw-quest')?.textContent.includes('목표 달성'),'quest done '+q('.gw-quest')?.textContent+' / '+stageTest.sceneLog.at(-1)?.dialogue);
    if(scenario==='goalRollback'){
      const snap=structuredClone(window.testRing().turns.find(row=>row.turn===1));
      check(snap?.quest?.status==='done','missing goal snapshot');
      stageTest.quest=null;
      stageTest.applyRollbackSnapshot(snap);
      check(stageTest.quest?.conditions[0].done && stageTest.quest.status==='done','goal restore');
    }
    hit('.gw-quest summary');await wait(100);hit('[data-quest-undo]');await wait(200);
    check(q('.gw-quest')?.textContent.includes('목표 0/1'),'quest undo');
  }else if(scenario==='talk'){
    await stageTest.submitFreeText('아리아에게 어떤 책을 읽는지 물어본다.');
    await settle(()=>stageTest.turn===1);
  }else if(scenario==='explore'){
    await stageTest.submitFreeText('책상 사이를 돌아다니며 교재를 찾는다.');
    check(visible('[data-transition=explore] [data-control-execute]'),'exploration preview');
  }else if(scenario==='inspect'){
    await stageTest.submitFreeText('책상 사이를 돌아다니며 교재를 찾는다.');
    hit('[data-control-execute]');
    await settle(()=>stageTest.turn===1);
    check(!q('.gw-direct'),'field reopened');
  }else if(['orders','battle','escape'].includes(scenario)){
    await stageTest.selectTactic('strike');hit('[data-control-execute]');
    await settle(()=>q('.gw-arena .card'));
    if(scenario!=='orders'){
      const skip=new MutationObserver(()=>q('.gw-film button')?.click());
      skip.observe(document.body,{childList:true,subtree:true});
      click('.gw-arena .card');byLabel('작전 확정 · 첫 행동 실행');
      await settle(()=>stageTest.turn===1&&q('[data-battle=escape]')&&!q('[data-battle=escape]').disabled);
      if(scenario==='escape'){
        hit('[data-battle=escape]');hit('[data-control-execute]');
        await settle(()=>stageTest.turn===2);
        check(!q('.gw-direct'),'escape map');
      }
    }
  }else if(scenario==='travel'){
    hit('[data-action=open-place]');
    const input=q('[data-place-input]');
    input.value='고대 던전';input.dispatchEvent(new Event('input',{bubbles:true}));
    hit('[data-place-move]');
    await settle(()=>stageTest.turn===1);
    await wait(500);
    check(stageTest.unified.campaign?.kind==='dungeon','travel '+JSON.stringify([stageTest.chatFirst,stageTest.turn,stageTest.lastSceneMove,stageTest.unified.objective.enemy?.hp]));
  }else if(scenario==='tactics'){
    hit('[data-tab=detail]');
    const sections=()=>[...document.querySelectorAll('[data-tactic-section]')].filter(el=>el.offsetWidth);
    check(sections().length>=5,'section count '+sections().length);
    for(const section of sections()){
      const cards=[...section.querySelectorAll('[data-tactic-id]')];
      check(cards.length && cards.every(b=>section.querySelector('h4').textContent.includes(b.dataset.group)),'group mismatch');
    }
    hit('[data-action-group="전투"]');check(sections().length===1,'filter');
    hit('[data-action-group="전체"]');
    const search=q('[data-search-actions]');
    search.value='방어';search.dispatchEvent(new Event('input',{bubbles:true}));
    check(sections().length===1,'search');
    search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));
    check(sections().length>=5,'reset');
    hit('[data-action=tactic-info]');check(visible('.gw-tactic-section .gw-fx-line'),'extended tactics');
    hit('[data-action=tactic-info]');check(!visible('.gw-tactic-section .gw-fx-line'),'compact tactics');
  }else if(scenario==='place'||scenario==='move'){
    hit('[data-action=open-place]');
    const pop=q('.gw-place-pop');
    check(pop.clientWidth>=pop.scrollWidth-1,'horizontal overflow');
    hit('[data-place-quick]');
    const dest=q('[data-place-input]').value;
    check(dest && !dest.includes('{{') && q('[data-place-quick]').getAttribute('aria-pressed')==='true','destination selection');
    if(scenario==='move'){
      hit('[data-place-move]');
      await settle(()=>stageTest.turn===1);
      check(stageTest.place.name===dest && !visible('.gw-place-pop'),'location '+stageTest.place.name);
      if(dest==='내 집')check(stageTest.place.people===0,'home crowd');
    }
  }else{
    const verify=()=>check(scenario==='date'?stageTest.unified.objective.date:stageTest.unified.campaign?.kind===scenario,'route '+scenario);
    verify();
    const playId=stageTest.playId;
    menu('pause-play');await settle(()=>!q('.gw2-overlay'));
    await start(scene,false);
    check(stageTest.playId===playId,'saved game was replaced');
    verify();
    if(scenario==='date')hit('[data-action=open-place]');
    if(scenario!=='date')check(q('.gw-mission').textContent.includes(scenario==='quest'?'탐색':'던전'),'campaign label');
  }
  await wait(500);
  if(['talk','inspect'].includes(scenario))check(visible('.gw-report')&&q('.gw-report b').textContent===(scenario==='talk'?'아리아':'교재'),'inquiry '+stageTest.sceneLog.at(-1)?.tactic);
  check(!browserError,browserError);
  q('#status').textContent='PASS '+scenario+' '+innerWidth+'x'+innerHeight+' '+keys().join(',');
}
const pos=source.indexOf('      await launch({freshStart:true});');
if(pos<0)throw Error('Missing field host branch');
fs.writeFileSync(file,source.slice(0,pos)+'if(location.hash!=="#flow"){await ('+exercise.toString()+')();return;}\n'+source.slice(pos));
let entry=file;
if(process.env.WEAVER_FRAME){
  const [w,h]=process.env.WEAVER_FRAME.split(',').map(Number);
  entry=path.join(dir,'frame.html');
  fs.appendFileSync(file,'<script>setInterval(()=>parent.postMessage(document.querySelector("#status")?.textContent,"*"),150)<\/script>');
  fs.writeFileSync(entry,'<!doctype html><meta charset=utf-8><body style="margin:0;background:#080f1e"><pre id="status"></pre><style>pre{display:none}iframe{border:0;display:block;margin:auto}</style><iframe width="'+w+'" height="'+h+'"></iframe><script>const frame=document.querySelector("iframe");onmessage=e=>{if(e.source===frame.contentWindow)document.querySelector("#status").textContent=e.data};frame.src="game.html"+location.hash<\/script>');
}
console.log(dir);
for(const name of process.argv.length>2?process.argv.slice(2):['goal','wave','choice','dodge','clue','place','tactics','talk','inspect','orders','battle','escape','move','travel','date','dungeon','quest']){
  const out=execFileSync('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless','--hide-scrollbars','--disable-gpu','--no-first-run','--user-data-dir='+path.join(dir,'profile'),
    '--window-size='+(process.env.WEAVER_SIZE||'1540,980'),'--virtual-time-budget=23000','--dump-dom','--screenshot='+path.join(dir,name+'.png'),pathToFileURL(entry).href+'#'+name],
    {encoding:'utf8',maxBuffer:64000000,timeout:30000,windowsHide:true,stdio:['ignore','pipe','pipe']});
  const result=out.match(/<pre id="status">([^<]*)/s)?.[1]||'missing status';
  console.log(result.slice(0,350));
  if(!result.startsWith('PASS '))process.exitCode=1;
}
