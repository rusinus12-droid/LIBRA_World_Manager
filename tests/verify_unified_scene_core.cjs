'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const core = require('../tools/game-weaver-core.js');
const plugin = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
const source = fs.readFileSync(require.resolve('../tools/game-weaver-core.js'),'utf8');
assert.ok(plugin.replaceAll('\r','').includes(source.replaceAll('\r','')), 'embedded core must be synchronized');
assert.doesNotMatch(plugin,/activePacks|primaryPack|unifiedPack_|data-pack=|멀티팩/);

const start = options => core.createScene({objective:'목표 지점까지 잠입한다', ...options});
const ids = s => core.availableTactics(s).map(t => t.id);
const act = (s,actionId,options) => core.evaluateTurn(s,{actionId,...options});
{
  const s=start({place:{name:'파스타집',people:6,attention:52}});
  s.gauges.attention=52;
  const initial=core.stealthChance(s,'sneak');
  act(s,'distract');
  assert.equal(s.place.attention,32);
  assert.ok(core.stealthChance(s,'sneak')>initial);
  const saved=core.restoreScene(s);
  assert.equal(act(saved,'sneak',{stealthRoll:.5}).stealth.ok,true);
  const failedAction=act(s,'sneak',{stealthRoll:.99});
  assert.equal(failedAction.stealth.ok,false);
  assert.equal(failedAction.deltas.goal,0);
  assert.equal(s.facts.detected,true);
  assert.equal(s.place.attention,48);
  act(s,'hide');
  assert.equal(s.facts.detected,false);
  assert.equal(s.place.attention,33);
  assert.equal(act(s,'whisper',{stealthRoll:0}).stealth.ok,true);
}
const mixed = start(), reverseMixed = start(), failed = start();
const contacts = [{ok:true,heat:6,bond:4},{ok:false,heat:15,bond:9},{ok:true,heat:8,bond:2}];
const combined = act(mixed,'touch_part',{contactResults:contacts});
assert.equal(mixed.turn,1);
assert.equal(combined.deltas.heat,14);
assert.equal(combined.deltas.bond,6);
assert.equal(combined.deltas.risk,2);
assert.deepEqual(act(reverseMixed,'touch_part',{contactResults:[...contacts].reverse()}).deltas,combined.deltas);
const noHits = act(failed,'touch_part',{contactResults:[{ok:false},{ok:false}],qteResult:'perfect',tempo:10});
assert.equal(noHits.deltas.heat,0);
assert.equal(noHits.deltas.bond,0);
assert.equal(noHits.deltas.risk,8);
assert.equal(noHits.climaxCritical,0);
const normal = start(), perfect = start(), miss = start();
act(normal,'custom',{deltas:{heat:5}});
const bonus = act(perfect,'custom',{deltas:{heat:5},qteResult:'perfect'});
assert.ok(bonus.climaxCritical >= normal.moduleState.climax + 30);
assert.equal(perfect.moduleState.climax,bonus.climaxCritical);
assert.equal(act(miss,'custom',{deltas:{heat:5},qteResult:'miss',gaugeCritical:true}).climaxCritical,0);
const scene = start();
assert.deepEqual(scene,start({primaryPack:'combat',activePacks:['combat','date','mission','stealth']}));
assert.equal(core.validateScene(scene).ok,true);
assert.equal(core.gaugeView(scene).length,7);
for (const t of core.TACTIC_LIST) {
  assert.ok(!t.owner && !t.pack);
  assert.equal(core.tacticById(t.id),t);
  assert.ok(Object.keys(t.deltas).every(k=>core.GAUGE_KEYS.includes(k)),t.id);
}
for (const id of ['logic','strike','restrain','sneak','camp','plan','position','touch_part','gift','bluff']) {
  assert.ok(ids(scene).includes(id),id);
}
assert.equal(act(scene,'pass_gate').ok,false);
assert.equal(scene.turn,0);
assert.equal(act(scene,'sneak',{qteResult:'miss'}).outcome.status,'ongoing');
assert.equal(scene.facts.detected,true);
assert.ok(!ids(scene).includes('sneak'));
const saved = JSON.stringify(scene);
assert.equal(act(scene,'sneak').ok,false);
assert.equal(JSON.stringify(scene),saved);
const choices = core.refillChoices(scene,[{tactic:'sneak'},{tactic:'logic'},{tactic:'logic'}]);
assert.equal(new Set(choices.map(c=>c.tactic)).size,4);
assert.ok(!choices.some(c=>c.tactic==='sneak'));
assert.match(core.buildJevPrompt(scene),/발각됨/);
assert.doesNotMatch(core.buildJevPrompt(scene),/sneak=/);
assert.match(core.buildWriterPrompt(scene),/발각됨/);
assert.match(core.buildWriterPrompt(scene, {}, {}, '유민'), /유민에게 맡긴다/);
const escape = core.restoreScene(scene);
act(escape,'evade');
assert.ok(ids(escape).includes('sneak'));
assert.equal(escape.turn,2);
assert.equal(JSON.stringify(scene),saved);
act(scene,'request_pass');
assert.ok(scene.facts.permit);
assert.equal(core.refillChoices(scene)[0].tactic,'pass_gate');
act(scene,'pass_gate');
assert.equal(scene.facts.detected,false);
assert.equal(scene.facts.permit,false);
assert.equal(scene.turn,3);
assert.deepEqual(scene.objective,start().objective);
assert.ok(scene.gauges.goal>=25);
assert.equal(act(start({avoidDetection:true}),'strike').outcome.status,'lose');
assert.equal(act(start({target:10}),'advance').outcome.status,'win');
const danger = start();
danger.gauges.risk = 99;
assert.equal(act(danger,'strike').outcome.status,'lose');
assert.equal(act(danger,'camp').ok,false);
const legacy = {...scene,primaryPack:'stealth',activePacks:['stealth']};
legacy.objective.successRules[0].also = [{key:'risk',op:'lte',value:30}];
const migrated = core.restoreScene(legacy);
assert.ok(!migrated.activePacks);
assert.deepEqual(migrated.objective,legacy.objective);
assert.deepEqual(migrated.history,legacy.history);
assert.deepEqual(migrated.gauges,legacy.gauges);
assert.throws(()=>core.restoreScene({...legacy,objective:{successRules:[{key:'bad'}]}}));
assert.equal(act(start(),'custom',{deltas:{bad:30}}).error,'unknown_gauges');
console.log('Single scene core, branching, restoration and embedded source passed');

for (const attempt of [{contactResults:[{ok:false}]},{contactResults:[{ok:true}],qteResult:'miss'}]) {
  const delta=act(start(),'touch_part',attempt).deltas;
  assert.equal(delta.heat,0);
  assert.equal(delta.bond,0);
  assert.equal(delta.control,0);
}
console.log('PASS single contact failure and failed timing give no contact rewards');
