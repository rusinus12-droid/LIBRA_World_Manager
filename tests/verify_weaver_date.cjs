'use strict';
const assert = require('node:assert/strict');
const core = require('../tools/game-weaver-core.js');
const start = () => {
  const scene = core.createScene({objective:'데이트', place:{name:'광장',attention:20}});
  scene.relationship = {tension:60, trust:30};
  return scene;
};
function act(scene, actionId, actor='보라') {
  const r = core.evaluateTurn(scene,{actionId, actor, profile:'미술을 좋아한다'});
  assert.ok(r.ok, actionId+' '+r.error);
}

const s = start();
act(s,'date_ask');
const initial = s.place.name;
const bond = s.gauges.bond;
act(s,'date_walk');
assert.equal(s.place.name,initial);
assert.ok(s.objective.date.uncomfortable);
const early = structuredClone(s);
act(early,'date_bye');
assert.equal(early.outcome.status,'partial');
act(s,'date_rest');
assert.equal(s.gauges.bond,bond);
act(s,'date_art','유민');
assert.equal(s.place.name,initial);
act(s,'date_art');
assert.equal(s.place.name,'미술관 전시실');
act(s,'date_photo');
act(s,'date_rest');
assert.ok(!core.availableTactics(s).some(t=>['date_photo','date_rest'].includes(t.id)));
act(s,'date_exhibit');
act(s,'date_memory');
act(s,'date_next');
assert.match(s.objective.date.ending,/정하지 않고/);
assert.equal(s.outcome.status,'win');

const outcomes = new Set();
for(let seed=1;seed<=60;seed++){
  const d=core.createScene({objective:'던전 공략',seed,campaign:{kind:'dungeon',cosmicHorror:true}});
  const event=core.campaignEventPool(d).find(e=>e.category==='cosmic');
  d.campaign.pendingEvent=structuredClone(event);
  act(d,'escape');
  const escaped=d.campaign.lastEvent.status==='escaped';
  outcomes.add(escaped);
  assert.equal(Boolean(d.campaign.pendingEvent),!escaped);
}
assert.equal(outcomes.size,2);
for (const [personality,party,expected] of [
  [{coward:true},[],'flee'],
  [{brave:true,kind:true},['유민'],'party_rescue'],
  [{brave:true,kind:true},[],'last_stand']
]) {
  const d=core.createScene({objective:'던전 공략',campaign:{kind:'dungeon',personality,party,deathAllowed:false}});
  d.gauges.risk=100;
  act(d,'advance');
  assert.equal(d.campaign.lastSurvival.id,expected);
  assert.ok(d.gauges.stamina>0);
  if (party.length) assert.match(d.campaign.lastSurvival.text,/유민/);
}
for(const roll of [0,0.9]) {
  const d=core.createScene({objective:'던전 도시에서 데이트',campaign:{kind:'dungeon'}});
  assert.ok(!d.campaign);
  const route={name:'등불 골목',activity:'등불 접기',event:{text:'등불이 바람에 날아갔다.',help:'등불 잡아주기',avoid:'처마 밑으로 피하기'}};
  assert.equal(core.installDatePlan(d,{routes:[route,route]},'보라',roll),false);
  assert.ok(core.installDatePlan(d,{routes:[route,{name:'성벽',activity:'노을 감상하기'}]},'보라',roll));
  act(d,'date_ask');
  act(d,'date_route0');
  assert.doesNotMatch(core.buildWriterPrompt(d),/바람에 날아/);
  act(d,'date_activity');
  assert.equal(!!d.objective.date.event,roll<0.45);
  if (d.objective.date.event) {
    assert.equal(core.evaluateTurn(d,{actionId:'move_place'}).ok,false);
    assert.match(core.buildWriterPrompt(d),/바람에 날아/);
    assert.equal(core.availableTactics(d)[0].label,route.event.help);
    act(d,'date_help');
    assert.ok(!d.objective.date.event);
  }
  act(d,'date_memory');
  act(d,'date_bye');
  assert.equal(d.outcome.status,'win');
}
function outing({hour=10,fatigue=10,affinity=65,mood=60}={}) {
  const d=core.createScene({objective:'데이트'});
  d.relationship={affinity,trust:65,tension:10};
  Object.assign(d.objective.date,{minutes:hour*60,fatigue,mood});
  core.installDatePlan(d,{routes:[
    {name:'항구',activity:'배 구경하기'},
    {name:'산길',activity:'언덕 오르기',effort:32,until:16},
    {name:'찻집',activity:'차 마시기',effort:5,until:22}
  ]},'보라',1);
  for(const id of ['date_ask','date_route0','date_activity','date_memory']) act(d,id);
  return d;
}
const trip=outing();
assert.match(trip.objective.date.proposal,/산길/);
const before=trip.gauges.goal;
act(trip,'date_route1');
assert.ok(trip.gauges.goal>=before);
assert.equal(trip.place.name,'산길');
act(trip,'date_activity');
act(trip,'date_memory');
assert.ok(trip.objective.date.wantsRest);
act(trip,'date_rest');
assert.deepEqual(trip.objective.date.options,['date_route2']);
act(trip,'date_route2');
act(trip,'date_activity');
act(trip,'date_memory');
assert.equal(trip.objective.date.memories.length,3);
assert.ok(trip.objective.date.exhausted && core.canOfferDate(trip));
assert.ok(core.renewDatePlan(trip,{routes:[{name:'정원',activity:'꽃 구경하기',effort:5}]},1));
assert.equal(trip.objective.date.spots.date_route0.name,'정원');
act(trip,'date_bye');
assert.equal(trip.outcome.status,'win');
assert.deepEqual(outing({hour:17}).objective.date.options,['date_route2']);
for(const input of [{hour:22},{fatigue:70},{mood:5},{affinity:5}]) {
  const d=outing(input);
  assert.ok(d.objective.date.wantsEnd);
  assert.ok(!core.availableTactics(d).some(t=>t.id.startsWith('date_route')));
  assert.equal(core.evaluateTurn(d,{actionId:'move_place',place:{name:'다른 곳',attention:5}}).error,'date_ending');
  act(d,'date_bye');
  assert.equal(d.outcome.status,'win');
}
console.log('PASS multi-stop dates, time, fatigue, mood, affinity, events and survival');
