'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../tools/game-weaver-core.js');
const src = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8');

// 장소를 벗어난 목표 단계가 선택지·프롬프트에서 다시 새어 나오지 않는지 검증한다.
const helperStart = src.indexOf('  const OBJECTIVE_PLACE_SCOPE =');
const helperEnd = src.indexOf('  // 선택지에 표시할 예상 게이지 방향과 강도.', helperStart);
const choicesStart = src.indexOf('  const unifiedChoices =');
const choicesEnd = src.indexOf('  // ─────────────────────────────────────────────────────────────', choicesStart);
const recentStart = src.indexOf('  const recentDialoguePromptBlock =');
const recentEnd = src.indexOf('  // ─────────────────────────────────────────────────────────────', recentStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'place helpers are present');
assert.ok(choicesStart >= 0 && choicesEnd > choicesStart, 'unifiedChoices is present');
assert.ok(recentStart >= 0 && recentEnd > recentStart, 'recentDialoguePromptBlock is present');

const context = {
  textOf: value => String(value ?? '').trim(),
  ensureArray: value => Array.isArray(value) ? value : [],
  clamp: (value, min = 0, max = 100) => Math.max(min, Math.min(max, Number(value) || 0)),
  strOr: (value, max = 400) => String(value ?? '').trim().slice(0, max),
  placePromptBlock: place => place?.name || '',
  uniqueTexts: (values, max = 999) => [...new Set(values)].slice(0, max),
  GW_CORE_V4: core,
  INTIMACY_SPECIAL_TACTICS: new Set(),
  unifiedTacticMeta: () => ({ role: 'safe', risk: .3, sincerity: .6 }),
  unifiedChoiceText: id => core.tacticById(id)?.label || id,
  consistentChoice: () => true,
  requiresJoined: () => false
};
vm.runInNewContext(
  src.slice(helperStart, helperEnd) + '\n' + src.slice(choicesStart, choicesEnd) + '\n' + src.slice(recentStart, recentEnd) +
  '\nthis.api = { unifiedChoices, objectiveRelevantAt, objectivePlacePromptBlock, objectiveChoiceBlocked, writerContractFor, applyScenePlace, placeTransitionPromptBlock, rowAfterLastPlaceMove, recentDialoguePromptBlock };',
  context
);
const { unifiedChoices, objectiveRelevantAt, objectivePlacePromptBlock, objectiveChoiceBlocked, writerContractFor, applyScenePlace, placeTransitionPromptBlock, rowAfterLastPlaceMove, recentDialoguePromptBlock } = context.api;

const meal = core.createScene({ objective: '메뉴 확인 후 주문' });
assert.equal(meal.objective.kind, 'meal');
assert.equal(objectiveRelevantAt(meal, { name: '파스타집' }), true, '식당에서는 목표 단계가 유효하다');
assert.equal(objectiveRelevantAt(meal, { name: '푸딩의 집' }), false, '집에서는 식사 목표 단계가 유효하지 않다');
const explore = core.createScene({ objective: '폐허 탐색' });
assert.equal(objectiveRelevantAt(explore, { name: '푸딩의 집' }), true, '장소 무관 목표는 그대로 유효하다');

const baseSession = {
  unified: core.createScene({ objective: '메뉴 확인 후 주문' }),
  place: { name: '파스타집', people: 6, attention: 40, privacy: 22 },
  intimacy: {},
  cast: ['보라'],
  activeNpc: '보라'
};
baseSession.unified.place = { ...baseSession.place };
assert.equal(objectivePlacePromptBlock(baseSession), '', '식당에서는 목표 선택지 금지 문구가 없다');
const diningChoices = unifiedChoices(baseSession);
assert.ok(diningChoices.some(choice => /^메뉴 확인/.test(choice.text)), '식당에서는 메뉴 확인 선택지가 나온다');
assert.match(writerContractFor(baseSession, { tactic: 'observe' }, {}, '유민'), /목표와 관련된 선택지를 먼저/);

baseSession.place = { name: '푸딩의 집', people: 0, attention: 4, privacy: 100 };
baseSession.unified.place = { ...baseSession.place };
assert.match(objectivePlacePromptBlock(baseSession), /목표 단계를 진행할 수 없다/);
const awayContract = writerContractFor(baseSession, { tactic: 'observe' }, {}, '유민');
assert.doesNotMatch(awayContract, /목표와 관련된 선택지를 먼저/);
assert.match(awayContract, /현재 장소에서는/);
const homeChoices = unifiedChoices(baseSession);
assert.ok(!homeChoices.some(choice => /^메뉴 확인/.test(choice.text)), '집에서는 메뉴 확인 선택지가 나오지 않는다');
assert.equal(objectiveChoiceBlocked(baseSession, { tactic: 'honesty', text: '솔직하게 마음을 말한다' }), false, '목표와 무관한 솔직한 대화는 유지');
assert.equal(objectiveChoiceBlocked(baseSession, { tactic: 'honesty', text: '메뉴를 확인한다' }), true, '목표 문구가 섞인 선택지는 제거');
const preservedChoice = unifiedChoices(baseSession, [{ tactic: 'honesty', text: '솔직하게 마음을 말한다' }], 4);
assert.ok(preservedChoice.some(choice => choice.text === '솔직하게 마음을 말한다'), '목표와 무관한 LLM 선택지가 사라지지 않는다');

const placeSession = {
  place: { name: '파스타집', people: 6, attention: 40, privacy: 22 },
  sceneSummary: '파스타집에서 메뉴를 고르던 중이었다.',
  turn: 1,
  rpg: { scene: { location: '파스타집' } }
};
applyScenePlace(placeSession, { name: '푸딩의 집', people: 0, attention: 4, privacy: 100 }, {
  from: '파스타집', moved: true, turn: 2
});
assert.equal(placeSession.place.name, '푸딩의 집');
assert.equal(placeSession.rpg.scene.location, '푸딩의 집');
assert.match(placeSession.sceneSummary, /푸딩의 집/);
assert.doesNotMatch(placeSession.sceneSummary, /메뉴를 고르던/, '이전 장소 요약을 새 장소로 끌고 오지 않는다');
assert.deepEqual({ ...placeSession.lastPlaceTransition }, { from: '파스타집', to: '푸딩의 집', turn: 2 });
const boundary = placeTransitionPromptBlock(placeSession);
assert.match(boundary, /이전 장소 묘사 금지/);
assert.match(boundary, /파스타집/);
assert.match(boundary, /푸딩의 집/);
assert.equal(rowAfterLastPlaceMove(placeSession, { turn: 1 }), false, '이동 전 장면은 최근 대화에서 제외');
assert.equal(rowAfterLastPlaceMove(placeSession, { turn: 2 }), true, '이동한 턴부터 최근 대화에 포함');

const dialogueSession = {
  activeNpc: '보라',
  place: { name: '푸딩의 집' },
  lastPlaceTransition: { from: '파스타집', to: '푸딩의 집', turn: 1 },
  sceneLog: [
    { turn: 0, speaker: '보라', dialogue: '파스타집 메뉴는 뭐가 좋을까?', location: '파스타집' },
    { turn: 1, speaker: '보라', dialogue: '집에 도착했네.', location: '푸딩의 집' }
  ],
  transcript: [
    { speaker: '보라', text: '파스타집 메뉴는 뭐가 좋을까?', turn: 0, location: '파스타집' },
    { speaker: '보라', text: '집에 도착했네.', turn: 1, location: '푸딩의 집' }
  ]
};
const recentBlock = recentDialoguePromptBlock(dialogueSession, '보라');
assert.doesNotMatch(recentBlock, /파스타집 메뉴/, '이동 전 장소의 대사는 최근 대화 프롬프트에서 제외');
assert.match(recentBlock, /집에 도착했네/, '이동 후 장소의 대사는 유지');

console.log('PASS place-aware objective choices and location transition boundary');

const departure = Function('personaParticle',src.slice(src.indexOf('  const dressedState ='),src.indexOf('  const evaluateUnifiedTurn ='))+'return dateDeparture;')((name,suffix)=>name+suffix);
const hall='파스타집 복도', cafe='후문 골목 만화카페';
const prior={penetrated:true,position:'standing',wardrobe:{outerBottom:'half'},garments:{skirt:'lift'}};
assert.equal(departure(hall,hall,prior,'보라'),null);
const arrival=departure(hall,cafe,prior,'보라');
assert.match(arrival.text,/몸을 뗐다.*옷매무새.*파스타집 복도.*나란히 걸으며.*후문 골목 만화카페에 도착했다/);
assert.equal(arrival.update.penetrated,false);
assert.equal(arrival.update.position,'');
assert.equal(arrival.update.wardrobe.outerBottom,'on');
assert.equal(arrival.update.garments.skirt,'on');
assert.equal(prior.penetrated,true);
assert.doesNotMatch(departure(hall,cafe,{},'보라').text,/몸을 뗐다|옷매무새/);
console.log('PASS date departure and arrival');


context.sanitizeDisplayText=context.stripGwDelta=context.textOf;
vm.runInNewContext(src.slice(src.indexOf('  const stopChoices ='),src.indexOf('  const narrateStop ='))+
  src.slice(src.indexOf('    const writerChoiceIds ='),src.indexOf('    const narrateOpening ='))+
  'this.stopChoices=stopChoices;this.writerChoiceIds=writerChoiceIds;',context);
const dinner={...baseSession,place:{name:'파스타집'},unified:core.createScene({objective:'메뉴 확인 후 주문'})};
dinner.unified.place=dinner.place;
dinner.unified.objective.index=4;
Object.assign(dinner.unified.facts,{detected:true,permit:true});
const offered=[
  {tactic:'honesty',text:'유민에게 먼저 말하겠다고 대답한다.'},
  {tactic:'listen',text:'메뉴판을 내려놓고 남은 이야기를 듣는다.'},
  {tactic:'observe',text:'주문한 음식이 나오는지 주방 쪽을 본다.'},
  {tactic:'evade',text:'의자를 뒤로 당겨 일행에게 공간을 내준다.'}
];
const rendered=unifiedChoices(dinner,context.stopChoices(dinner,{visibility:{refused:true}},offered));
assert.deepEqual(Array.from(rendered,c=>c.text),offered.map(c=>c.text));
assert.deepEqual(Array.from(rendered,c=>c.tactic),offered.map(c=>c.tactic));
const rejected=context.stopChoices(dinner,{visibility:{caught:true}},[
  {tactic:'request_pass',text:'통행 허가를 요청한다.'},{tactic:'listen',text:'다시 만지려 시도한다.'},
  {tactic:'observe',text:'주방을 본다.'},{tactic:'observe',text:'다른 것을 본다.'}]);
assert.equal(new Set(rejected.map(c=>c.tactic)).size,4);
assert.doesNotMatch(JSON.stringify(rejected),/허가|통과|만지|다른 것을/);
assert.doesNotMatch(JSON.stringify(unifiedChoices(dinner)),/허가|통과|request_pass|pass_gate/);
const cart={tactics:['request_pass','pass_gate','listen','order_meal']};
assert.deepEqual(context.writerChoiceIds(dinner,cart),['listen']);
const gate={unified:core.createScene({objective:'검문소 통과'}),place:{name:'검문소'}};
gate.unified.objective.index=2;
gate.unified.facts.permit=true;
assert.ok(context.writerChoiceIds(gate,cart).includes('pass_gate'));
console.log('PASS restaurant after detection, generated choices, local refill and actual gate');

// 식당 이름이 '토마토'처럼 일반 식당 키워드가 아니어도 목표 단계가 진행돼야 한다.
const tomatoMeal = core.createScene({
  objective: '메뉴 확인 후 주문',
  place: { name: '토마토', people: 4, attention: 20, privacy: 40 }
});
assert.equal(objectiveRelevantAt(tomatoMeal, { name: '토마토' }), true, '목표 문맥이 식사면 식당 이름이 달라도 유효하다');
assert.equal(core.goalAtPlace(tomatoMeal), true, 'core도 같은 장소를 목표 장소로 본다');
assert.equal(core.goalStepGain(tomatoMeal), 25, '4단계 식사 목표의 한 단계는 25%');
const tomatoBefore = tomatoMeal.gauges.goal;
core.evaluateTurn(tomatoMeal, { tactic: 'observe', qteResult: 'good' });
assert.ok(tomatoMeal.gauges.goal > tomatoBefore, '메뉴 확인 행동이 실제 목표 게이지를 올린다');
const tomatoSession = {
  unified: core.createScene({ objective: '메뉴 확인 후 주문', place: { name: '토마토', people: 4, attention: 20, privacy: 40 } }),
  place: { name: '토마토', people: 4, attention: 20, privacy: 40 },
  intimacy: {},
  cast: ['보라'],
  activeNpc: '보라'
};
tomatoSession.unified.place = { ...tomatoSession.place };
const tomatoChoices = unifiedChoices(tomatoSession, [{ tactic: 'order_meal', text: '메뉴판을 펼친다' }], 4);
assert.equal(tomatoChoices[0].tactic, 'observe', '목표 관련 메뉴 선택지가 현재 단계 행동으로 접힌다');
assert.equal(tomatoChoices[0].text, '메뉴판을 펼친다', '원래 선택지 문장은 유지된다');
console.log('PASS tomato restaurant goal progress and menu choice mapping');
