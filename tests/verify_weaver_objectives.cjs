'use strict';
const assert=require('node:assert/strict');
const core=require('../tools/game-weaver-core.js');
const act=(s,actionId,opts={})=>core.evaluateTurn(s,{actionId,...opts});
{
  const run=dodge=>{
    const scene=core.createScene({objective:'붉은 드래곤 보스 공략',seed:33});
    scene.objective.enemy.dodge=dodge;
    const {combat}=act(scene,'strike',{qteResult:'ok'});
    assert.equal(scene.objective.enemy.dodge,undefined);
    return combat.incoming;
  };
  const base=run(undefined);
  assert.ok(base>0);
  for(const hits of [0,1,2,3,6])assert.equal(run({round:0,hits}),Math.ceil(base*Math.min(3,hits)/3));
  assert.equal(run({round:0,skipped:true}),base);
  assert.equal(run({round:1,hits:0}),base);
}
{
  const source=require('node:fs').readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
  const code=source.slice(source.indexOf('    function renderEnemy('),source.indexOf('    function renderStageObjective('));
  const enemyEl={};
  const render=require('node:vm').runInNewContext(code+'\nrenderEnemy',{enemyEl,root:{classList:{toggle(){}}},gwEscapeHtml:String});
  const foe=core.createScene({objective:'붉은 드래곤 보스 공략'}).objective.enemy;
  render({foe,intent:core.enemyIntent(foe),skills:[{id:'ability',label:'능력 사용',hint:'피해 42'}]});
  assert.match(enemyEl.innerHTML,/붉은 드래곤/);
  assert.match(enemyEl.innerHTML,/HP 160 \/ 160/);
  assert.match(enemyEl.innerHTML,/꼬리 휘두르기/);
  assert.match(enemyEl.innerHTML,/data-battle="ability"/);
  render({foe:{...foe,hp:0},intent:null});
  assert.match(enemyEl.innerHTML,/처치 완료/);
  assert.doesNotMatch(enemyEl.innerHTML,/data-battle/);
  render(null);
  assert.equal(enemyEl.hidden,true);
}
for(const [kind,text,path] of [
  ['mystery','사건의 범인 추리','inspect evidence logic deduce'],
  ['explore','폐허 탐색','observe track advance inspect'],
  ['dungeon','던전 공략','inspect disarm lockpick advance strike'],
  ['ability','마법 시전','plan ability inspect'],
  ['meal','메뉴 확인 후 주문','observe listen plan order_meal'],
  ['passage','통행 허가를 받는다','observe request_pass pass_gate']
]){
  const inferred=core.inferMission(text);
  assert.equal(inferred.kind,kind);
  let s=core.createScene({objective:inferred.text});
  assert.equal(s.objective.kind,kind);
  const actions=path.split(' ');
  for(const id of actions){
    const before=s.gauges.goal;
    assert.equal(act(s,'gift').deltas.goal,0);
    assert.equal(act(s,'custom',{deltas:{goal:100}}).deltas.goal,0);
    assert.equal(s.gauges.goal,before);
    assert.ok(core.currentStep(s.objective).actions.includes(id));
    assert.ok(core.refillChoices(s).some(c=>core.currentStep(s.objective).actions.includes(c.tactic)));
    const result=act(s,id);
    assert.ok(result.milestone,kind+' '+id);
    assert.ok(s.gauges.goal>before);
    s=core.restoreScene(s);
  }
  assert.equal(s.outcome.status,'win');
  assert.equal(s.gauges.goal,100);
}
for(const [kind,text] of [['boss','던전 보스 공략'],['hunt','몬스터 사냥'],['combat','전투에서 승리']]){
  let battle=core.createScene({objective:text,sourceText:'붉은 드래곤'});
  const foe=battle.objective.enemy;
  assert.equal(battle.objective.kind,kind);
  assert.equal(foe.name,'붉은 드래곤');
  assert.equal(act(battle,'gift').deltas.goal,0);
  assert.equal(foe.hp,foe.maxHp);
  assert.equal(core.enemyIntent(foe).name,'화염 숨결');
  const guard=act(battle,'guard');
  assert.equal(guard.combat.incoming,0);
  assert.ok(foe.exposed);
  const hit=act(battle,'ability');
  assert.equal(hit.combat.damage,67);
  assert.equal(act(battle,'ability').ok,false);
  battle=core.restoreScene(battle);
  assert.deepEqual(battle.objective.enemy,foe);
  assert.equal(act(battle,'strike',{qteResult:'miss'}).combat.damage,0);
  while(battle.outcome.status==='ongoing' && battle.turn<12){
    act(battle,battle.objective.enemy.exposed?'ability':'guard');
  }
  assert.equal(battle.outcome.status,'win',kind);
  assert.equal(battle.objective.enemy.hp,0);
  assert.equal(battle.history.at(-1).combat.incoming,0);
  assert.equal(battle.gauges.goal,100);
}
const s=core.createScene({objective:'보스 처치',target:1});
for(const opts of [{qteResult:'miss'},{rejected:true},{godmod:true},{unclassified:true}]){
  const isolated=core.restoreScene(s);
  assert.equal(act(isolated,'strike',opts).combat.damage,0);
}
assert.equal(act(s,'strike').deltas.goal,0);
act(s,'guard');
act(s,'ability');
assert.equal(act(s,'ability').ok,false);
assert.equal(s.outcome.status,'ongoing');
core.reviseObjective(s,'추리',1,false);
assert.equal(s.gauges.goal,0);
assert.equal(s.objective.index,0);
assert.equal(act(s,'deduce').ok,false);
assert.equal(core.checkObjective(s.objective,{...s.gauges,goal:100},s.facts).status,'ongoing');
assert.equal(core.checkObjective(s.objective,{...s.gauges,risk:100},s.facts).status,'lose');
assert.throws(()=>core.restoreScene({...s,objective:{...s.objective,index:99}}));
assert.equal(core.inferMission('보스를 피해 도망친다'),null);
console.log('PASS nine objective paths, blocked shortcuts, cooldown, failure, editing and restoration');
