// <rpg-field>
const fieldMode = (() => {
'use strict';
const rows = x => Array.isArray(x) ? x : Object.values(x || {});
const clean = x => typeof x === 'string' ? x.replace(/\s+/g,' ').trim() : '';
const unique = list => [...new Set(list.map(clean).filter(Boolean))];
const hash = s => [...s].reduce((h,c)=> Math.imul(h ^ c.codePointAt(0),16777619)>>>0,2166136261);
const dirs = [[0,1],[-1,0],[1,0],[0,-1]];
const distance = (p,q) => Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
const residence=/오피스텔|아파트|원룸|빌라|현관|거실|자취방|주방|침실|거주지|내 방|집 안|apartments?|living room/i;
const campus=/교실|강의실|학교|학원|아카데미|동아리|기숙사|강당|classroom|school|academy/i;
const indoor = /오피스텔|아파트|원룸|빌라|현관|자취방|주방|거주지|내 방|집 안|아카데미|학교|편의점|회사|apartments?|living room|도서관|교실|강의실|실습실|공방|여관|기숙사|상점|카페|침실|병원|식당|사무실|객실|거실|서재|주점|library|room|shop|inn\b/i;

function analyze(card,chat,core,turns,persona,actors=[],excluded=[]) {
  const world = core?.world?.state, entity = core?.entity?.state;
  const messages = rows(chat.message).slice(-48);
  const lore = [...rows(chat.localLore),...rows(card.globalLore),...rows(card.lorebook)]
    .filter(l=>l && !l.disabled && l.enabled!==false).slice(0,100)
    .map(l=>[l.key,l.comment,clean(l.content).slice(0,900)].filter(Boolean).join(' · '));
  const memories = rows(turns).map(t=>clean(t.packet?.s||t.summary||t.s||t.cleanA||t.text)).filter(Boolean);
  const recent = messages.map(m=>clean(m.data||m.content).slice(-1200)).filter(Boolean);
  const events = rows(world?.events).map(e=>clean(e.summary||e.text||e.title)).filter(Boolean);
  const profile=profileReader(card,core,[...recent,...events],lore,memories,persona);
  const notes = [...recent.reverse(),...events.reverse(),...memories.reverse(),...lore,clean(card.desc||card.description).slice(0,5000)];
  const places = [];
  function add(s) {
    s=clean(s);
    if(s && s.length<=36 && !places.includes(s) && places.length<8) places.push(s);
  }
  add(world?.meta?.lastLoc);
  for(const line of notes) {
    for(const m of line.matchAll(/(?:장소|위치|지역|location|place)\s*[:：]\s*([\p{L}\d _-]{1,28})(?=[,.;|/·]|$)/giu)) add(m[1]);
    for(const m of line.matchAll(/(?:^|[^\p{L}])((?:(?:중앙|북부|남부|동부|서부|비밀|마법|왕립|지하|학생|학교) )?(?:오피스텔(?:\s*\d+호?)?(?:\s*현관)?|아파트|원룸|자취방|주방|편의점|회사|아카데미|도서관|교실|실습실|공방|여관|기숙사|상점가?|카페|침실|병원|식당|사무실|객실|거실|서재|주점|광장|마을|정원|항구|학교|왕궁|성문|시장|길드|공원|숲|해변|폐허|동굴|던전|게이트|강의실|library|garden|tavern|forest|market|academy|village|castle|school|park))(?=$|[^\p{L}]|에서|으로|에|을|를|은|는|이|가|로|과|와|의)/giu)) add(m[1]);
  }
  rows(world?.book?.items).forEach(i=>add(i.location));
  const known=places.length;
  const setting=[clean(card.desc||card.description),...lore];
  const ids=genres([...setting,...recent,...events,...memories]);
  const modern=places.some(p=>residence.test(p))||/현실|현대|일상물|오피스텔|아파트|자취방|직장인/.test(setting.join(' '));
  const adventure=ids.some(g=>styleFor(g)[5])&&(!modern||genres(setting).some(g=>styleFor(g)[5])&&/마법사|마법 학원|현대 판타지|무림|아포칼립스|우주선|헌터|던전|사이버펑크/.test(setting.join(' ')));
  const modes=adventure?ids:unique([...ids.filter(id=>!styleFor(id)[5]&&(!modern||id!=='학원'||places.some(p=>campus.test(p))||/학원물|학교생활/.test(setting.join(' ')))),'일상','연애']);
  const entities=rows(entity?.entities).filter(e=>e && !e.deleted && !e.isUser && !e.isPersona);
  const cast=unique([...actors,card.name,...messages.filter(m=>/^(char|assistant)$/.test(m.role)).map(m=>m.name),
    ...rows(entity?.meta?.lastCast),...entities.map(e=>e.name)])
    .filter(n=>!excluded.includes(n)&&!isLikelyNpcTitle(n)&&n!==persona && n.length<=32 && !/^(user|assistant|char|나|\{\{user\}\})$/i.test(n)).slice(0,8);
  for(const p of adventure?['중앙 광장','여행자 여관','북부 숲','정원']:['동네 카페','근린공원','편의점','도서관']) if(places.length<Math.max(3,Math.ceil(cast.length/2))) add(p);
  if(!cast.length&&!excluded.length) cast.push('길잡이');
  const roster=places.map(()=>[]);
  cast.forEach((name,i)=>{
    const e=entities.find(e=>e.name===name);
    let j=places.indexOf(e?.location);
    if(j<0 || roster[j].length>=2) j=roster.findIndex((r,k)=>k>=i%places.length && r.length<2);
    if(j<0) j=roster.findIndex(r=>r.length<2);
    roster[j].push(name);
  });
  return {places,known,roster,notes,currentEvent:clean(messages.at(-1)?.data||messages.at(-1)?.content),profile,heroName:persona||'주인공',genres:modes,
    sources:'로어 '+lore.length+' · 채팅 '+messages.length+' · 기억 '+memories.length+' · 월드 '+(world?'연결':'미연결')};
}

const W=25,H=17, key=(x,y)=>y*W+x;
// <editor-module>
function generate(name,names,seed,plan) {
  const home=residence.test(name)&&!plan?.blank,room=home|| (plan?.room??indoor.test(name)), tiles=new Map(), actors=[];
  let a=plan?.seed??hash(seed+':'+name);
  const rand=n=>((a=Math.imul(a,1664525)+1013904223>>>0)>>>8)%n;
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
    if(!x||!y||x===W-1||y===H-1) tiles.set(key(x,y),room?'벽':'나무');
    else if(!home&&!plan?.blank&&x%5>=2 && x%5<=3 && Math.abs(x-12)>1 && [2,3,5,11,13,14].includes(y) && rand(5))
      tiles.set(key(x,y),room?(/도서관|서재|library/i.test(name)||rand(2)?'책장':'탁자'):(rand(3)?'나무':'바위'));
  }
  if(home){
    const entry=/현관/.test(name);
    for(const [x,y,t] of [[12,3,entry?'현관문':'창문'],[10,4,'신발장'],[14,4,'신발장'],[9,5,'화분'],[15,5,'화분'],[8,9,'소파'],[9,9,'소파'],[10,9,'소파'],[15,9,'탁자'],[16,5,'책장'],[7,5,'책장']])tiles.set(key(x,y),t);
  }else if(!plan?.blank){
  tiles.set(key(12,3),room?'책장':'샘');
  tiles.set(key(9,9),'표지판');
  for(const x of [9,15])for(const y of [6,10])tiles.set(key(x,y),'등불');
  }
  names.forEach((name,i)=>actors.push({name,x:i?16:12,y:i?9:6}));
  const free=(x,y)=>x>0&&x<W-1&&y>0&&y<H-1&&!tiles.has(key(x,y))&&!actors.some(n=>!n.follow&&n.x===x&&n.y===y);
  return {home,room,tiles,actors,free};
}
// Breadth-first routes also handle blocked targets by stopping alongside them.
function route(map,start,goal,near=false) {
  const queue=[start],seen=new Set([key(start.x,start.y)]);
  for(let i=0;i<queue.length;i++){
    const p=queue[i];
    if(distance(p,goal)<=Number(near)){
      const steps=[];
      for(let q=p;q.parent;q=q.parent) steps.push(q.d);
      return steps.reverse();
    }
    dirs.forEach(([dx,dy],d)=>{
      const x=p.x+dx,y=p.y+dy,k=key(x,y);
      if(y===8&&(x===1||x===23)&&(goal.x!==x||goal.y!==y))return;
      if(!seen.has(k)&&map.free(x,y)){seen.add(k);queue.push({x,y,d,parent:p});}
    });
  }
  return null;
}
// Genre rules are additive. Once generated, each place keeps its own jobs.
const styles=[
  ['추리',/탐정|수사관|살인 사건|추리|용의자|형사|detective|mystery/i,'사라진 기록의 증거를 모아 추리한다','사건 수첩','증거'],
  ['학원',/학교|학원|아카데미|교실|기숙사|동아리|학생회|academy|school/i,'분실한 동아리 자료를 수색한다','활동 도장','학점'],
  ['판타지',/마법|마나|마왕|마물|몬스터|던전|드래곤|고블린|슬라임|판타지|fantasy|magic|dungeon/i,'봉인 마법의 발동 조건을 시험한다','마력 결정','마력','슬라임'],
  ['무협',/강호|무림|내공|문파|무공|협객|wuxia/i,'전수받은 능력을 연습한다','무공 비급','내공','산적'],
  ['SF',/우주선|함교|외계|사이버펑크|안드로이드|로봇|궤도 정거장|sci-fi|starship/i,'조난 신호의 발신지를 탐사한다','회로 모듈','기술','경비 드론'],
  ['생존',/생존|재난|좀비|아포칼립스|무인도|survival|apocalypse/i,'식량 창고와 대피로를 탐색한다','비상식량','보급','늑대'],
  ['연애',/연인|데이트|로맨스|소개팅|romance/i,'둘만의 데이트를 즐긴다','추억 사진','추억'],
  ['일상',/일상|현대|직장|카페|식당|회사|daily life/i,'잃어버린 물건을 수색한다','감사 편지','평판']
];
const styleFor=id=>styles.find(a=>a[0]===id)||styles.at(-1);
function genres(notes){
  const text=notes.flatMap(s=>s.split(/[.!?。;\n]/)).filter(s=>!/(?:게임|만화|소설|영화|드라마|애니)(?:\s*속|에서|을|를|이|인|에|\s*중)|판타지 (?:소설|게임)|슬라임 (?:장난감|놀이)|로봇\s*청소기|마법처럼|(?:마법|몬스터|판타지|슬라임|던전).{0,18}(?:없|존재하지 않|아니|금지)/i.test(s)).join('\n').replace(/(?:마법|마물|몬스터|좀비|무공|전투|판타지)(?:이|가|은|는)?\s*없(?:는|다|음)/g,'');
  const ids=styles.filter(a=>a[1].test(text)).map(a=>a[0]);
  return ids.length?ids:['일상'];
}
const lifeAt=(s,p=s.place)=>s.daily||residence.test(p);
function prepare(s,w){
  s.genres=unique([...(w.genres||['일상']),...((s.maps||[]).some(m=>/교실|강의실/.test(m.name))?['학원']:[])]);
  s.daily=!s.genres.some(g=>styleFor(g)[5]);
  s.skills??={};s.energy??=100;s.xp??=0;
  const old=[...(s.jobs||[]),...(s.inactiveJobs||[])];
  // Legacy generated jobs stay recoverable but cannot seed the current story.
  s.jobs=old.filter(j=>j.origin&&s.places.includes(j.place)&&(!j.foe||!lifeAt(s,j.place)));
  s.inactiveJobs=old.filter(j=>!s.jobs.includes(j));
  const line=w.currentEvent||'';
  if(!line||s.seenEvent===hash(line))return;
  s.seenEvent=hash(line);
  const place=s.places.slice().sort((a,b)=>b.length-a.length).find(p=>line.includes(p));
  if(!place)return;
  for(const sentence of line.split(/[.!?。\n]/)){
    if(!sentence.includes(place)||/없|아니|소설|영화|게임|비유|예전|과거|어제|않았|사라졌|쓰러뜨렸|끝났|듯이|처럼/.test(sentence))continue;
    const foe=sentence.match(/(고블린|슬라임|오크|골렘|드래곤|트롤|늑대|산적|경비 드론|좀비)(?:이|가|들이|떼가)?\s*(?:나타|덮치|덮쳤|달려|공격|습격|막아|있다)/)?.[1];
    const mystery=/단서|증거|추리해|사건을 조사/.test(sentence);
    if(foe&&!lifeAt(s,place)){
      const key=tileId(place,'battle');
      if(!s.jobs.some(j=>j.key===key)){
        const id=s.genres.find(id=>styleFor(id)[5])||'판타지';
        s.jobs.push({origin:'scene',key,place,id,objective:'전투 · '+foe+'의 공격에 대응한다',foe,backup:sentence.match(/(척후병|저격 드론|궁수|매복꾼)(?:이|가|과|와)?\s*(?:나타|공격|덮쳤|습격|함께)/)?.[1],reward:'전리품',stat:'전술',index:0,maxHp:100,hp:100});
      }
    }
    if(mystery&&/조사|찾아|수사|추리/.test(sentence)&&!s.jobs.some(j=>j.place===place&&j.id==='추리')){
      s.jobs.push({origin:'scene',key:tileId(place,'추리'),place,id:'추리',objective:'추리 · '+sentence.trim().slice(0,95),reward:'사건 수첩',stat:'증거',index:0});
    }
  }
}
function dateRequest(s){
  let job=localJobs(s).find(j=>j.id==='연애');
  if(!job){
    job={key:tileId(s.place,'연애'),place:s.place,id:'연애',objective:'둘만의 데이트를 제안한다',reward:'추억 사진',stat:'추억',index:0,origin:'invitation'};
  }
  return job;
}
const fieldSkills={
  '추리':['현장 감식','조사에 필요한 행동을 찾고 다음 의뢰의 위험을 줄입니다.'],
  '학원':['수업 참여','평일 09~16시에 50분 수업을 듣고 학점과 경험치를 얻습니다.'],
  '판타지':['회복 마법','약초 1개를 마력으로 바꿔 기력을 50 회복합니다.'],
  '무협':['운기조식','30분간 내공을 다져 다음 전투에서 적의 허점을 노립니다.'],
  'SF':['약점 스캔','이 지역 적의 약점을 분석해 첫 타격을 강화합니다.'],
  '생존':['야영 준비','약초 1개로 비상식량을 만들고 기력을 30 회복합니다.'],
  '연애':['산책 제안','옆에 있는 인물과 데이트 의뢰를 엽니다. 수락과 반응은 위버가 판정합니다.'],
  '일상':['심부름','한 시간 일해 선물용 간식과 경험치 10을 얻습니다.']
};
function fieldSkill(s,id){
  if(!(lifeAt(s)?['일상','연애','학원','추리'].includes(id):s.genres.includes(id)))return '사용할 수 없는 행동입니다.';
  const day=Math.floor(s.time/1440),hour=Math.floor(s.time/60)%24;
  const action=fieldSkills[id][0];
  s.skillDays??={};
  if(s.skillDays[id]===day)return '오늘은 이미 '+action+' 행동을 했습니다.';
  let message='';
  if(id==='학원'){
    if(day%7>=5||hour<9||hour>=16)return '수업은 평일 오전 9시부터 오후 4시 전까지 열립니다.';
    advance(s,50);s.skills.학점=(s.skills.학점||0)+1;s.xp+=15;message='학점 +1 · 경험치 +15';
  }else if(id==='추리'){
    const j=localJobs(s).find(j=>j.id===id&&!j.done);
    if(!j)return '이곳의 사건을 이미 해결했습니다.';
    j.clue=true;s.focus=j.key;
    message=['주변 조사','증거 수집','증언과 증거를 논리적으로 대조','가설을 추리로 검증'][j.index]+' · 사건 위험 -8';
  }else if(id==='SF'||id==='무협'){
    const j=selected(s,true);
    if(!j||j.exposed)return '새로 분석할 적이 없습니다.';
    if(id==='무협')advance(s,30);
    j.exposed=true;message=j.foe+' 약점 노출 · 다음 공격 ×1.6';
  }else if(id==='생존'||id==='판타지'){
    if(id==='판타지'&&s.energy>=100)return '기력이 가득 찼습니다.';
    if(!changeItem(s,'약초',-1))return '약초 한 개가 필요합니다.';
    if(id==='생존'){changeItem(s,'비상식량',1);advance(s,20)}
    s.energy=Math.min(100,s.energy+(id==='생존'?30:50));message=(id==='생존'?'비상식량 +1 · ':'')+'기력 '+s.energy;
  }else if(id==='일상'){
    const reward=lifeAt(s)?'간식':'약초';advance(s,60);s.xp+=10;changeItem(s,reward,1);message=reward+' +1 · 경험치 +10';
  }else return '상대에게 직접 제안하세요.';
  s.skillDays[id]=day;
  return log(s,action+' · '+message);
}
function localJobs(s){return (s.jobs||[]).filter(j=>j.place===s.place&&(!lifeAt(s)||!j.foe&&['일상','연애','학원','추리'].includes(j.id)))}
function selected(s,battle=false){
  const list=localJobs(s).filter(j=>!!j.foe===battle&&!j.done);
  return list.find(j=>j.key===s.focus)||list[0];
}
function jobText(j){
  return j.id+' · '+j.objective+'  '+(j.done?'완료':j.foe?'HP '+j.hp+'/'+j.maxHp:j.progress||'시작 가능');
}
function journal(s){
  return ['Lv.'+(1+Math.floor(s.xp/100))+' · 경험치 '+s.xp+' · 기력 '+s.energy+'/100',
    '활성 장르  '+unique(localJobs(s).map(j=>j.id)).join(' / '),
    Object.entries(s.skills).map(([k,v])=>k+' '+v).join(' · '),
    ...localJobs(s).map(j=>(selected(s)===j?'◆ ':'')+jobText(j)+' · 보상 '+j.reward),
    lifeAt(s)?'일정을 고르고 함께할 사람을 선택하세요. 생활 행동과 데이트는 다음 날 다시 할 수 있습니다.':'의뢰와 적을 선택하면 위버가 열립니다. 자유 입력 또는 행동 선택으로 진행하고 장면을 확정하세요.'].filter(Boolean).join('\n');
}
function beginJob(scene,s,key){
  const j=localJobs(s).find(j=>j.key===key&&!j.done);
  if(!j||!s.energy||scene.objective.text!==j.objective)return false;
  const o=scene.objective;
  if(!o.kind||!!o.enemy!==!!j.foe)return false;
  if(j.foe){
    Object.assign(o.enemy,{hp:j.hp,maxHp:j.maxHp,name:j.foe,round:j.round||0,exposed:!!j.exposed});
    if(j.party?.length){
      o.enemy.party=copy(j.party);o.enemy.points=j.points;o.enemy.orders=[];o.enemy.readType=j.readType||'';
    }else GW_CORE_V4.formParty(o.enemy,crew(s));
    o.enemy.duos=copy(teamDuos(copy(s),o.enemy.party.map(p=>p.name)));
    if(j.encounter)Object.assign(o.enemy,copy(j.encounter));
    else if(j.backup){
      GW_CORE_V4.deployEnemies(o.enemy,j.id);
      o.enemy.enemies[1].name=j.backup;
    }else{
      o.enemy.enemies=[{name:j.foe,hp:j.hp,maxHp:j.maxHp,role:'선봉',resist:''}];
      o.enemy.focus=0;o.enemy.analysis={};
      for(const p of o.enemy.party)p.aim=0;
    }
    if(j.id==='SF')o.enemy.skills=[{name:'광선 조준',power:10},{name:'과부하 방전',power:18},{name:'근접 충격',power:7}];
  }else if(!o.date)o.index=j.index;
  // Date itineraries are transient. Only a completed date counts as a cleared job.
  if(!o.date)GW_CORE_V4.reviseObjective(scene,o.text);
  scene.gauges.stamina=s.energy;
  scene.gauges.risk=Math.max(0,scene.gauges.risk-Math.min(15,(s.skills[j.stat]||0)*2+(j.clue?8:0)));
  return true;
}
function settleJob(s,session,rpg){
  const scene=session.unified,o=scene?.objective;
  const j=s.jobs?.find(q=>q.key===session.fieldJob&&!q.done);
  if(!j||!o||o.text!==j.objective||!scene.history?.length||!!j.foe!==!!o.enemy)return;
  if(j.foe){
    const hits=scene.history.filter(row=>row.combat);
    if(!hits.length)return;
    const foe=o.enemy;
    if(foe.name!==j.foe||foe.maxHp!==j.maxHp)return;
    trainDuos(s,hits);
    j.hp=foe.hp;j.round=foe.round;j.exposed=foe.exposed;
    if(foe.party){j.party=copy(foe.party);j.points=foe.points;j.readType=foe.readType||''}
    if(foe.enemies)j.encounter=copy({enemies:foe.enemies,focus:foe.focus,analysis:foe.analysis});
    log(s,j.foe+' HP '+j.hp+' · 받은 피해 '+hits.reduce((a,e)=>a+e.combat.incoming,0));
  }else if(!o.date){
    j.index=o.index;
    j.progress=j.index+'단계 완료 · '+(GW_CORE_V4.currentStep(o,scene)?.label||'목표 도달');
  }
  s.energy=Math.max(0,Math.min(100,scene.gauges.stamina));
  j.done=scene.outcome?.status==='win'&&(j.foe?j.hp===0:scene.history.some(h=>h.milestone));
  if(!j.done&&j.foe&&!j.hp){j.hp=j.maxHp;delete j.encounter}
  if(j.done){
    j.completedDay=Math.floor(s.time/1440);
    const xp=j.foe?75:50;
    s.xp+=xp;s.skills[j.stat]=(s.skills[j.stat]||0)+1;
    changeItem(s,j.reward,1);
    log(s,j.place+' · '+j.reward+' 획득 · 경험치 +'+xp+' · '+j.stat+' +1');
  }else if(!s.energy)log(s,'기력 소진 · 필드에서 휴식하세요.');
  if(Array.isArray(rpg.quests)){
    const id='field:'+hash(j.key),row={id,title:j.objective,status:j.done?'완료':'진행 중',step:jobText(j)};
    rpg.quests=[row,...rpg.quests.filter(q=>q.id!==id&&!String(q.id).startsWith('stage:'))].slice(0,30);
  }
}
const FIELD='gw_field_v2';
const copy=x=>JSON.parse(JSON.stringify(x));
const clock=t=>'D'+(1+Math.floor(t/1440))+' '+String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
const weather=s=>['맑음','비','흐림','맑음'][(Math.floor(s.time/360)+hash(s.id))%4];
const log=(s,msg)=>{s.events=[...s.events.slice(-11),clock(s.time)+' '+msg];return msg};
const tileId=(p,t)=>JSON.stringify([p,t]);
const flagged=(s,p,t)=>s.flags.includes(tileId(p,t));
function createState(id,w,old){
  const s={id,time:540,events:[],flags:[],inventory:[],npcs:[],places:w.places.slice(),place:w.places[0],x:12,y:8};
  if(old?.id===id)Object.assign(s,copy(old));
  s.heroName=w.heroName||'주인공';
  const actual=w.places.slice(0,w.known);
  if(!w.genres.some(g=>styleFor(g)[5])){
    s.places=s.places.filter(p=>!['중앙 광장','북부 숲','여행자 여관','교실'].includes(p)||p===s.place||actual.includes(p)||mapPlan(s,p)||p==='교실'&&w.genres.includes('학원'));
    for(const n of s.npcs)if(!s.places.includes(n.home))n.home=s.place;
  }
  s.places=unique([...s.places,...w.places]);
  w.roster.forEach((list,i)=>list.forEach(name=>{
    if(!s.npcs.some(n=>n.name===name)&&s.npcs.length<16)
      s.npcs.push({name,home:w.places[i],bond:0,visits:0});
  }));
  refreshProfiles(s,w);
  if(w.genres.includes('학원')&&!s.places.some(p=>/교실|강의실|강당|classroom/i.test(p)))s.places.push('교실');
  prepare(s,w);
  return s;
}
function routine(s,n){
  const h=Math.floor(s.time/60)%24;
  if(n.follow)return [s.place,'동행'];
  if(n.meet&&s.time>=n.meet.at&&s.time<n.meet.at+60)return [n.meet.place,'약속 대기'];
  if(n.until>s.time)return [n.where,n.sleep?'수면':'머무는 중'];
  if(n.pin)return [n.pin.place,'상주'];
  const home=Math.max(0,s.places.indexOf(n.home));
  if(h<7||h>=22)return [n.home,'수면'];
  if(h<12)return [n.home,'일과'];
  return [s.places[(home+(h<18?1:2))%s.places.length],h<18?'외출':'휴식'];
}
function advance(s,minutes){
  const dayBefore=Math.floor(s.time/1440);
  s.time+=minutes;
  if(dayBefore!==Math.floor(s.time/1440))for(const j of s.jobs||[]){
    if(lifeAt(s,j.place)&&['일상','연애'].includes(j.id)&&j.done){j.done=false;j.index=0;delete j.progress}
  }
  for(const n of s.npcs){
    if(n.meet&&s.time>=n.meet.at+60){
      n.bond--;log(s,n.name+'와 약속을 놓쳤다');delete n.meet;
    }
  }
}
function changeItem(s,name,qty){
  let item=s.inventory.find(i=>i.name===name);
  if(!item&&qty>0){item={id:name,name,qty:0};s.inventory.push(item)}
  if(!item||item.qty+qty<0)return false;
  item.qty+=qty;s.inventory=s.inventory.filter(i=>i.qty>0);
  return true;
}
function objectEvent(s,p,t){
  if(lifeAt(s,p))return '이곳에는 해당 물건이 없습니다.';
  if(flagged(s,p,t))return '이미 조사했습니다.';
  if(t==='봉인함'&&!changeItem(s,'황동 열쇠',-1))return '황동 열쇠가 필요합니다. 왼쪽 상자를 조사하세요.';
  const item=t==='상자'?'황동 열쇠':t==='봉인함'?'별빛 원석':'약초';
  s.flags.push(tileId(p,t));changeItem(s,item,1);
  return log(s,p+' · '+t+' 조사 → '+item+' 획득');
}
function describe(s){
  const names=s.npcs.map(n=>{
    const [p,status]=routine(s,n);
    return n.name+' · '+p+' '+status+' 유대 '+n.bond+(n.attitude?' · '+n.attitude:'')+(Number.isFinite(n.trust)?' 신뢰 '+n.trust:'')+(n.meet?' 약속 '+clock(n.meet.at)+' '+n.meet.place:'')+(n.last?' 최근 '+n.last:'');
  });
  return ['[필드 기록 · 장면 진입 시점] '+clock(s.time)+' '+weather(s)+' / '+s.place,
    ...(s.jobs?['활성 장르 '+unique(localJobs(s).map(j=>j.id)).join(' · ')+' / 기력 '+s.energy,...localJobs(s).map(jobText)]:[]),
    '소지품: '+(s.inventory.map(i=>i.name+'×'+i.qty).join(', ')||'없음'),
    lifeAt(s)?'현장 · '+lifeObjects(s).map(a=>a[2]).join(', ')+' · 현실적인 생활과 인간관계 중심. 자동 전투나 판타지 보물 없음.':'현장: '+['상자','봉인함','약초'].filter((t,i)=>!mapPlan(s)?.cells.some(c=>pointKey(c)===['10,6','14,6','10,10'][i])).map(t=>t+(flagged(s,s.place,t)?' 처리됨':' 미조사')).join(', '),
    ...(mapPlan(s)?.cells||[]).filter(t=>t.name||t.text).filter(t=>!s.flags.includes(eventKey(s,t))).slice(0,12).map(t=>[t.kind,t.name,t.text].filter(Boolean).join(' · ')),
    ...(s.duos||[]).filter(d=>d.level&&d.names.every(name=>name===s.heroName||s.npcs.some(n=>n.name===name))).slice(-6).map(d=>'연계기 '+d.names.join(' × ')+' · '+d.title+' Lv.'+d.level+' · '+d.reason),
    ...names,...s.events.slice(-6)].join('\n');
}
// Reconstruct object flags from the surviving turns only (undo and regeneration).
function resolveObject(before,session,entry){
  if(!entry.result?.ok||entry.result.partial||entry.result.visibility?.caught||entry.result.visibility?.refused)return;
  const probe=copy(before);
  probe.inventory=copy(session.rpg.inventory);
  for(const prev of session.sceneLog)if(prev.objectResolved)probe.flags.push(tileId(prev.location,prev.objectResolved));
  const one=settle(probe,{sceneLog:[entry]},{inventory:probe.inventory});
  if(one.flags.length===probe.flags.length)return;
  entry.objectResolved=JSON.parse(one.flags.at(-1))[1];
  session.rpg.inventory=one.inventory;
}
function applyToRpg(s,rpg){
  rpg.inventory=copy(s.inventory);
  rpg.scene.weather=weather(s);
  rpg.scene.location=s.place;
  Object.assign(rpg.scene.time,{day:1+Math.floor(s.time/1440),hour:Math.floor(s.time/60)%24,minute:s.time%60});
  for(const n of s.npcs){
    if(['constructor','__proto__','prototype'].includes(n.name))continue;
    const npc=Object.hasOwn(rpg.npcs,n.name)?rpg.npcs[n.name]:{trust:0,attitude:'중립',note:''};
    npc.location=routine(s,n)[0];
    if(Number.isFinite(n.trust))npc.trust=n.trust;
    if(n.attitude)npc.attitude=n.attitude;
    rpg.npcs[n.name]=npc;
  }
}
function settle(before,session,rpg){
  const s=copy(before);
  s.inventory=copy(rpg.inventory||[]);
  const turns=session.sceneLog.filter(e=>e.kind==='turn');
  for(const e of turns){
    const name=e.actionTarget||e.speaker;
    let n=s.npcs.find(a=>a.name===name);
    if(!n&&name&&name!=='현장 안내자'&&name!=='상대'&&s.npcs.length<16){
      n={name,home:s.place,bond:0,visits:0};s.npcs.push(n);
    }
    const place=e.location||s.place;
    if(!s.places.includes(place))s.places.push(place);
    if(s.places.includes(place)&&place!==s.place){
      s.place=place;s.x=12;s.y=8;log(s,place+' 이동');
    }
    if(n?.meet&&routine(s,n)[1]==='약속 대기'&&s.place===n.meet.place){
      delete n.meet;n.bond++;log(s,name+'와 약속을 지켰다');
    }
    advance(s,Number.isFinite(e.fieldMinutes)?e.fieldMinutes:5);
    const r=e.result,passed=r?.ok===true&&!r.partial&&!r.visibility?.refused&&!r.visibility?.caught;
    const say=clean(e.dialogue).slice(0,90),act=clean(e.player);
    const summary=act.slice(0,50)+' · '+(r?.ok===false?'실패 ':passed?'성공 ':'')+clean(r?.text||act).slice(0,72)+(say?' / '+say:'');
    log(s,(name||'장면')+' · '+summary);
    if(n){
      n.visits++;n.last=summary;n.where=s.place;n.until=s.time+60;
      n.sleep=/^수면 중/.test(e.state||'');
      if(n.sleep)n.follow=false;
      n.bond=Math.max(-100,Math.min(100,n.bond+(Number(e.bondDelta)||0)));
      if(n.bond>=3&&s.heroName&&name!==s.heroName)updateDuo(s,duoFor(s,s.heroName,name));
    }
    for(const change of e.npcMoves||[]){
      const target=s.npcs.find(a=>a.name===change.name);
      if(!passed||!target||!change.place)continue;
      if(!s.places.includes(change.place))s.places.push(change.place);
      target.where=change.place;target.until=s.time+120;
      if(target.where!==s.place)target.follow=false;
      log(s,target.name+' → '+target.where);
    }
    if(e.fieldMove&&s.place===place&&r?.ok!==false){
      const {from,followed,stayed}=e.fieldMove;
      for(const a of s.npcs){
        if(!followed.includes(a.name)&&!stayed.includes(a.name))continue;
        a.follow=followed.includes(a.name);
        a.where=a.follow?s.place:from;a.until=s.time+60;
        if(a.follow)delete a.meet;
        log(s,a.name+(a.follow?' 동행':' 잔류')+' · '+a.where);
      }
    }
    if(!passed||/거절|거부|싫어|안 돼|못 해|하지 않|하지 마|안 갈|안 가|못 가|갈 수 없|약속 못|열지 않|안 열|안 만나|거절했/.test(say+act))continue;
    if(n&&!n.sleep&&n.where===s.place){
      if(/동행 해제|헤어지|따라오지|여기서 기다/.test(act)){n.follow=false;log(s,name+' 동행 종료')}
      else if(/동행|함께 가|같이 가|따라와|따라오/.test(act)&&/좋아|그래|따라갈|같이 가|함께 가|동행할|가자|알겠/.test(say)){
        n.follow=true;delete n.meet;log(s,name+' 동행 시작');
      }
      const hour=act.match(/(?:(오전|오후)\s*)?(\d{1,2})\s*(?:시\s*(?:(\d{1,2})분|반)?|:(\d\d))/);
      if(hour&&+hour[2]<24&&/만나|약속/.test(act)&&/좋아|그래|약속|만나|알겠/.test(say)){
        const h=hour[1]?Number(hour[2])%12+(hour[1]==='오후'?12:0):Number(hour[2]);
        const min=Number(hour[3]||hour[4]||(hour[0].includes('반')?30:0));
        if(min>=60)continue;
        let at=Math.floor(s.time/1440)*1440+h*60+min;
        if(at<=s.time||act.includes('내일'))at+=1440;
        n.follow=false;n.meet={at,place:s.places.find(p=>act.includes(p))||s.place};
        log(s,name+' 약속 '+clock(at)+' '+n.meet.place);
      }
    }
    if(!lifeAt(s)&&/열어|열기|연다|개봉|채집|줍기|줍는다/.test(act)&&!/실패|못했|잠겨|않았/.test(e.narration||'')){
      const t=['봉인함','상자','약초'].find(t=>act.includes(t));
      if(t&&!mapPlan(s)?.cells.some(c=>pointKey(c)===({'상자':'10,6','봉인함':'14,6','약초':'10,10'})[t])){
        if(e.objectResolved){
          if(!flagged(s,s.place,t))s.flags.push(tileId(s.place,t));
          log(s,s.place+' · '+t+' 처리');
        }else objectEvent(s,s.place,t);
      }
    }
  }
  settleJob(s,session,rpg);
  for(const npc of s.npcs){
    const record=rpg.npcs?.[npc.name];
    if(Number.isFinite(record?.trust))npc.trust=record.trust;
    if(record?.attitude)npc.attitude=clean(record.attitude).slice(0,48);
  }
  if(rpg.scene&&rpg.npcs)applyToRpg(s,rpg);
  else rpg.inventory=copy(s.inventory);
  return s;
}
function lifeObjects(s){
  if(residence.test(s.place))return [[10,6,/현관/.test(s.place)?'택배':'라디오'],[14,6,'커피'],[10,10,'메모']];
  return [[10,6,'메모'],[14,6,'커피'],[10,10,'화분']];
}
function livingAction(s,t){
  const day=Math.floor(s.time/1440);
  s.dailyActions??={};
  if(s.dailyActions[t]===day)return '오늘은 이미 이용했습니다.';
  const other=s.npcs.find(n=>n.follow);
  const message=({택배:'배송된 간식 꾸러미를 챙겼다. 가까운 사람에게 선물할 수 있다.',커피:'커피 한 잔으로 잠시 쉬었다. 기력 +10',신발장:'신발을 정리하고 열쇠를 둘 자리를 비워 두었다.',메모:'오늘의 일정을 살폈다. '+s.npcs.slice(0,3).map(n=>n.name+' · '+routine(s,n)[0]).join(' / '),라디오:'라디오를 들으며 쉬었다.',소파:'소파에서 잠시 쉬었다.',화분:'화분에 물을 주었다.',창문:'창문을 열고 환기했다.',현관문:'외출 준비를 마쳤다. 여행 지도에서 목적지를 고르자.'})[t];
  if(!message)return '';
  s.dailyActions[t]=day;
  if(t==='택배')changeItem(s,'간식',1);
  if(['커피','소파','라디오'].includes(t))s.energy=Math.min(100,s.energy+10);
  advance(s,t==='소파'?20:5);
  return log(s,s.place+' · '+(other?other.name+'와 함께 ':'')+message);
}
function populate(g){
  const s=g.sim;
  if(!s)return;
  const m=g.map;
  m.actors.length=0;
  for(const [x,y,t] of lifeAt(s)?lifeObjects(s):[[10,6,'상자'],[14,6,'봉인함'],[10,10,'약초']]){
    if(lifeAt(s)||!flagged(s,s.place,t))m.tiles.set(key(x,y),t);
    else m.tiles.delete(key(x,y));
  }
  for(const [x,y,t,battle] of [[14,10,'의뢰',false],[12,11,'위협',true]]){
    if(selected(s,battle))m.tiles.set(key(x,y),t);
    else m.tiles.delete(key(x,y));
  }
  overlayTiles(g);
  const slots=[[12,6],[16,9],[8,6],[16,6],[8,11],[16,11],[6,6],[18,6],[6,11],[18,11],[4,6],[20,6],[4,11],[20,11],[6,4],[18,4]];
  for(const n of [...s.npcs].sort((a,b)=>Number(!!b.pin)-Number(!!a.pin))){
    const [where,status]=g.editing&&n.pin?[n.pin.place,'상주']:routine(s,n);
    if(where!==s.place)continue;
    const choices=n.pin?.place===where&&(!n.follow||g.editing)?[[n.pin.x,n.pin.y],...slots]:
      n.follow?[...dirs.map(([x,y])=>[g.hero.x+x,g.hero.y+y]),...slots]:slots;
    const pos=choices.find(([x,y])=>!m.actors.some(a=>a.x===x&&a.y===y)&&!(y===8&&[1,2,12,22,23].includes(x))&&m.free(x,y)&&!['이벤트','출입문'].includes(m.custom?.get(key(x,y))?.kind)&&distance(g.hero,{x,y})>0);
    if(pos)m.actors.push({name:n.name,x:pos[0],y:pos[1],status,art:n.pin?.art,follow:n.follow});
  }
}
function travel(game,index,x=12,y=8) {
  const w=game.world;
  game.hunter=null;
  game.index=(index+w.places.length)%w.places.length;
  game.map=generate(w.places[game.index],game.sim?[]:w.roster[game.index],game.seed,game.sim&&mapPlan(game.sim,w.places[game.index]));
  game.hero={x,y,d:3};
  if(game.sim){game.sim.place=w.places[game.index];populate(game)}
}
function walk(g,d) {
  const p=g.hero,[dx,dy]=dirs[d];
  p.d=d;
  const x=p.x+dx,y=p.y+dy;
  if(!g.map.free(x,y)) return false;
  if(y===8 && (x===1||x===23)) travel(g,g.index+(x===1?-1:1),x===1?22:2);
  else Object.assign(p,{x,y});
  return true;
}

// Native 16px tiles. Scale the backing buffer with nearest-neighbour sampling.
// Original pixel sprites. Each row is drawn in tile space before camera scaling.
const sprites={
  tree:['.....ddd......','...ddhhadd....','..dhhhhaaad...','.dhaahaaabad..','.daahaaabbbd..','daabaabbbabbd.','dbbbbaabbbaabd','.dbaabbbccbbd.','..dbbbcccccd..','...ddccccdd...','.....dtxd.....','....dttxxd....'],
  shrine:['......g......','.....gyg.....','....gwywg....','.....gyg.....','......g......','.ddddddddddd.','dtttttttttttd','dtwwwwwwwwwtd','dtwbbwwwbbwwd','dtwwwwwwwwwtd','dtttttttttttd','.ddddddddddd.','..dt.....dt..','..dx.....dx..'],
  beast:['.d.........d.','.drd.....drd.','.drrdddddrrd.','..drrooorrd..','..doorrrood..','.drrddrddrrd.','.drwyrrywrd.','.drrrddrrrd.','..dbgwwgbd...','..dbgbbgbd...','.drrddddrrd..','.ddd....ddd..'],
  slime:['.....ddd.....','....dwwwd....','..ddwwaahdd..','.dwaaaaaaahd.','.daadaaaadad.','daaadyaaadyad','dabaaaaaaabad','.dbbbbbbbbbd.','..ddddddddd..'],
  drone:['......r......','...ddddddd...','.ddwaaaaawdd.','daabdddddbaad','dgbdrwwyrdbgd','.dbbdddddbbd.','..dddgggddd..','....h...h....'],
  lamp:['...d...','..dgd..','.ddddd.','.dwyyd.','.dyygd.','.ddddd.','...t...','...t...','..dtd..','..ddd..'],
  hero:['....dddd....','..ddahhadd..','.daahhaaabd.','.dabaaaabbd.','daabbbabbbbd','dbbsbssbsbbd','.dbsessesbd.','.dbssssssbd.','..ddssssdd..','.doogyygood.','dbblroorlbbd','dsdlrrrrldsd','.ddbbggbbdd.','..dbbddbbd..','..dttddttd..','..ddd..ddd..']
};
const ink={d:'#192339',w:'#fff2ce',y:'#ffd266',g:'#b47639',t:'#996042',x:'#573856',s:'#f5b888',e:'#231f3d',o:'#fa9961',r:'#bf4256',l:'#69dce0',a:'#51ad74',b:'#246562',c:'#164150',h:'#9ddd78'};
function sprite(rect,pattern,x,y,palette={},mirror=false){
  const colors={...ink,...palette};
  pattern.forEach((row,j)=>{
    for(let i=0;i<row.length;i++){
      if(colors[row[i]])rect(x+(mirror?row.length-i-1:i),y+j,1,1,colors[row[i]]);
    }
  });
}
function glow(c,x,y,r,light){
  const grad=c.createRadialGradient(x,y,1,x,y,r);
  grad.addColorStop(0,light);grad.addColorStop(1,'rgba(255,178,75,0)');
  c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);
}
function drawPerson(rect,n,player,x,y,step){
  const d=n.d??0;
  const palette=player?['#526495','#2b365e','#828cbd','#245291','#5bc8da']:[
    ['#c66d54','#713952','#ffb370','#653f8f','#cf9ced'],
    ['#694c8d','#443465','#b382d0','#267d78','#83e5bd'],
    ['#da9b4a','#87533d','#f4da7d','#94344d','#ff9263'],
    ['#345769','#25354c','#5a9595','#445ca7','#9acbf2']
  ][hash(n.name)%4];
  const [a,b,h,r,l]=palette;
  rect(x+1,y+13,14,3,'#13223e55');
  const body=sprites.hero.slice();
  if(d===3)body.splice(5,5,'dbbbbbbbbbbd','.dbbbbbbbbd.','.ddbbbbbbdd.','..ddbbbbdd..','.doorrrrood.');
  if(d===1||d===2)body.splice(5,4,'dbssssabbbbd','.desssbbbbd.','.dssssbbbbd.','..dsssbbbd..');
  if(step&&player)body.splice(14,2,'..dttddbd...','..ddd.......');
  sprite(rect,body,x+2,y-1,{a,b,h,r,l,o:player?'#e9b759':'#ef8567'},d===2||d===0&&step);
  if(player)rect(x+5,y+1,6,1,'#f7d689');
}
// Runs inside the Weaver factory. Retain battle art and legacy world data.
function battleParty(s,session,enemy){
  const hero=s?.heroName||session.context?.personaName||'주인공';
  const allies=unique([hero,...(s?.squad||session.cast||[]).filter(n=>session.cast.includes(n))]).filter(n=>n!==enemy.name).slice(0,3);
  const team=allies.map((name,i)=>{
    const d=s?.decks?.find(a=>a.name===name);
    return {name,line:d?.line||(!i?'전열':'후열'),seed:hash(name+session.seed),kit:kitOf(s||{},name),deck:d?.ids||defaultDeck(i)};
  });
  GW_CORE_V4.formParty(enemy,team);
  enemy.enemies=[{name:enemy.name,hp:enemy.hp,maxHp:enemy.maxHp,role:'선봉',resist:''}];
  enemy.focus=0;enemy.analysis={};enemy.duos=copy(s?.duos||[]).filter(d=>d.names.every(n=>allies.includes(n)));
  for(const p of enemy.party)p.aim=0;
}
// The evasion phase has no turn of its own. The next combat receipt consumes its result.
function touchControls(win){
  return !!(win?.matchMedia?.('(pointer: coarse)')?.matches || win?.innerWidth<=600);
}
function volley(doc,foe,intent,hard,finish){
  const win=doc.defaultView,box=doc.createElement('div');
  box.className='gw-volley';box.tabIndex=-1;box.setAttribute('role','dialog');box.setAttribute('aria-label','적 공격 회피');
  box.innerHTML=`<style>
  .gw-volley{position:fixed;inset:0;z-index:2147483647;background:#04071888;display:grid;place-items:center;color:#eef1ff;font:14px system-ui;outline:none;overscroll-behavior:contain}
  .gw-volley article{width:min(700px,94vw,130vh);background:linear-gradient(135deg,#232b43ed,#0b1122f2);backdrop-filter:blur(20px);border:1px solid #bfccff38;border-radius:20px;box-shadow:0 20px 90px #0009;padding:16px;box-sizing:border-box;max-height:98dvh;overflow:auto}
  .gw-volley header,.gw-volley footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .gw-volley strong{font-size:17px;overflow-wrap:anywhere}.gw-volley small{color:#adb9d3;font-size:13px}
  .gw-volley output{color:#ffbd9e;font-weight:700;font-variant-numeric:tabular-nums}
  .gw-volley canvas{display:block;width:100%;border-radius:10px;touch-action:none;cursor:crosshair;outline:1px solid #434c70}
  .gw-volley button{font:inherit;color:#e1e5ff;border:1px solid #475274;background:#252d42;padding:7px 12px;border-radius:8px;cursor:pointer}
  .gw-volley button:hover{background:#514dcc}.gw-volley footer{margin-top:12px}
  .gw-volley progress{display:block;width:100%;height:6px;margin:12px 0;accent-color:#918cff}
  .gw-volley .gw-lanes{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:12px}
  .gw-volley .gw-lanes button{height:60px;touch-action:manipulation;font-size:16px;padding:0}
  .gw-volley .gw-lanes button[aria-pressed=true]{background:#195553;color:#a5fff1;border-color:#5cefd5}
  .gw-volley:not(.mobile){justify-items:end;padding-right:3vw}
  .gw-volley.mobile{align-items:end;padding-bottom:max(12px,env(safe-area-inset-bottom))}
  .gw-volley.mobile footer button{min-height:44px;touch-action:manipulation}
  @media(max-height:520px){.gw-volley.mobile article{width:min(94vw,98vh);padding:8px}.gw-volley.mobile .gw-lanes button{height:44px}.gw-volley.mobile footer,.gw-volley.mobile .gw-lanes{margin-top:5px}.gw-volley.mobile footer small{display:none}}
  </style><article><header><strong></strong><output></output></header><progress max="1"></progress>
  <canvas width="1280" height="640" aria-label="청록색 고리를 움직여 주황색 탄환을 피하세요"></canvas>
  <footer><small>방향키 · WASD · 드래그로 회피 → 행동 선택</small><div><button>일시정지</button> <button>건너뛰기</button></div></footer></article>`;
  const canvas=box.querySelector('canvas'),c=canvas.getContext('2d'),out=box.querySelector('output'),bar=box.querySelector('progress');
  const [pause,skip]=box.querySelectorAll('button'),round=Number(foe.round)||0,pattern=round%3;
  box.querySelector('strong').textContent=(intent?.name||foe.name)+' · '+['빗살','교차','파문'][pattern];
  skip.title='회피 보너스 없이 행동 선택';
  const keys=new Set(),shots=[],duration=hard?6:4.8,player={x:320,y:225};
  let elapsed=-1.3,until=0,hits=0,immune=0,paused=false,closed=false,last=win.performance.now(),aim=null;
  const mobile=touchControls(win),period=hard?1:1.2;
  let lane=1,resolved=-1,streak=0;
  const gates=[];
  if(mobile){
    box.classList.add('mobile');
    box.querySelector('strong').textContent=(intent?.name||foe.name)+' · 경로 회피';
    box.querySelector('small').textContent='공격이 닿기 전에 빈 칸을 누르세요';
    canvas.setAttribute('aria-label','주황색 탄환이 없는 칸으로 이동');
    const pad=doc.createElement('div');pad.className='gw-lanes';
    canvas.after(pad);
    const select=i=>{
      if(paused)return;
      lane=i;
      Array.from(pad.children).forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
    };
    ['왼쪽','가운데','오른쪽'].forEach((label,i)=>{
      const button=doc.createElement('button');button.type='button';button.textContent=label;
      button.onpointerdown=()=>select(i);button.onclick=()=>select(i);pad.appendChild(button);
    });
    select(1);
    for(let i=0;i<Math.round(duration/period);i++){
      const previous=i?gates[i-1]:1;
      gates.push((previous+1+Math.floor(Math.random()*2))%3);
    }
    canvas.onpointerdown=e=>select(Math.min(2,Math.max(0,Math.floor(3*(e.clientX-canvas.getBoundingClientRect().left)/canvas.getBoundingClientRect().width))));
  }
  function toggle(){paused=!paused;keys.clear();aim=null;pause.textContent=paused?'계속':'일시정지'}
  function key(e){
    const k=e.key.toLowerCase();
    if(!['arrowup','arrowdown','arrowright','arrowleft','w','a','s','d','escape'].includes(k))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(k==='escape'){if(!e.repeat&&e.type==='keydown')toggle();return}
    if(mobile&&e.type==='keydown'){
      const index=['arrowleft','a'].includes(k)?0:['arrowright','d'].includes(k)?2:1;
      box.querySelectorAll('.gw-lanes button')[index].click();return;
    }
    if(e.type==='keydown'){keys.add(k);aim=null}else keys.delete(k);
  }
  function point(e){
    const r=canvas.getBoundingClientRect();
    aim={x:(e.clientX-r.left)*640/r.width,y:(e.clientY-r.top)*320/r.height};
  }
  if(!mobile)canvas.onpointerdown=e=>{canvas.setPointerCapture?.(e.pointerId);point(e)};
  if(!mobile)canvas.onpointermove=e=>{if(e.buttons)point(e)};
  canvas.onpointerup=canvas.onpointercancel=()=>aim=null;
  function blur(){if(!paused)toggle()}
  function close(result){
    if(closed)return;closed=true;win.clearInterval(timer);
    win.removeEventListener('keydown',key,true);win.removeEventListener('keyup',key,true);win.removeEventListener('blur',blur);
    box.remove();if(result)finish(result);
  }
  function spawn(){
    const speed=hard?178:138;
    if(pattern===0){
      const gap=1+Math.round(4+3.7*Math.sin(until*2.4+round));
      for(let i=0;i<11;i++)if(i!==gap)shots.push({x:20+i*60,y:-6,vx:18*Math.sin(until*3),vy:speed});
    }else if(pattern===1){
      for(const side of [-1,1])for(let i=0;i<4;i++)shots.push({x:side>0?0:640,y:30+i*82,vx:side*speed*1.32,vy:38*Math.sin(i+until*4)});
    }else{
      for(let i=0;i<15;i++){const a=i*Math.PI/14+until*.25;shots.push({x:320,y:0,vx:speed*Math.cos(a),vy:speed*Math.sin(a)})}
    }
    until+= (pattern===0?.57:.81)*(hard?.82:1);
  }
  function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  c.scale(2,2);
  const bg=c.createRadialGradient(320,160,0,320,160,380);bg.addColorStop(0,'#202745');bg.addColorStop(1,'#0a0e19');
  function frame(){
    const now=win.performance.now(),dt=paused?0:Math.min(.045,(now-last)/1000);last=now;elapsed+=dt;
    if(elapsed>=duration)return close({hits,round});
    if(!mobile&&elapsed>=until)spawn();
    const has=(a,b)=>Number(keys.has(a)||keys.has(b));
    const dx=aim?aim.x-player.x:has('d','arrowright')-has('a','arrowleft'),dy=aim?aim.y-player.y:has('s','arrowdown')-has('w','arrowup');
    const scale=Math.min(aim?1:Infinity,dt*254/Math.max(1,Math.hypot(dx,dy)));
    player.x=Math.max(9,Math.min(631,player.x+dx*scale));player.y=Math.max(9,Math.min(311,player.y+dy*scale));
    c.fillStyle=bg;c.fillRect(0,0,640,320);c.fillStyle='#849aff13';
    for(let i=0;i<640;i+=32){c.fillRect(i,0,1,320);if(i<320)c.fillRect(0,i,640,1)}
    if(mobile){
      const index=Math.max(0,Math.floor(elapsed/period)),phase=Math.max(0,elapsed/period-index);
      player.x=(lane+.5)*640/3;player.y=256;

      for(let i=0;i<3;i++){
        const x=i*640/3,clear=gates[index]===i;
        c.fillStyle=clear?'#39e4b81f':'#ff885512';c.fillRect(x+3,0,207,320);
        if(clear){
          c.fillStyle='#83efdb';c.font='bold 24px system-ui';c.textAlign='center';c.fillText('안전',x+106,52);
        }else{
          for(let k=0;k<5;k++)circle(x+29+k*39,12+phase*305,12,'#ff926d');
        }
      }
      if(phase>=.8&&resolved!==index){
        resolved=index;
        if(lane!==gates[index]){hits++;immune=elapsed+.23;streak=0}else streak++;
      }
      c.fillStyle='#aee8ff44';c.fillRect(0,255,640,2);
      circle(player.x,player.y,25,elapsed>0&&elapsed<immune?'#ff625b':'#51e3ce');
    }
    for(const b of shots){
      b.x+=dt*b.vx;b.y+=dt*b.vy;
      if(elapsed>=immune && Math.hypot(b.x-player.x,b.y-player.y)<11){hits++;immune=elapsed+.68}
      circle(b.x,b.y,10,'#ff725320');circle(b.x,b.y,5.5,'#ff825e');circle(b.x,b.y,3,'#ffe0af');
    }
    const flash=elapsed>0&&elapsed<immune;
    circle(player.x,player.y,18,flash?'#ff646655':'#61f8ee24');circle(player.x,player.y,10,flash?'#ff9288':'#64f4ea');circle(player.x,player.y,8,'#172842');circle(player.x,player.y,5,'#dcfffe');
    bar.value=1-Math.max(0,elapsed)/duration;
    out.textContent=(streak?'연속 회피 '+streak+' · ':'')+'피격 '+hits+'회  ·  '+(duration-Math.max(0,elapsed)).toFixed(1)+'초';
    if(paused||elapsed<0){c.textAlign='center';c.font='bold 18px system-ui';c.fillStyle='#fff';c.fillText(paused?'일시정지':mobile?'안전한 칸을 선택하세요':'청록색 고리를 움직여 피하세요',320,142)}
  }
  doc.body.appendChild(box);box.focus();win.addEventListener('keydown',key,true);win.addEventListener('keyup',key,true);win.addEventListener('blur',blur);
  pause.onclick=toggle;skip.onclick=()=>close({round,skipped:true});
  const timer=win.setInterval(frame,16);frame();return ()=>close(null);
}
return {touchControls,volley,orders,replay,desk,battleParty,installDesign,beginJob,settle,applyToRpg,resolveObject,describe,routine,weather,key:FIELD};
})();
