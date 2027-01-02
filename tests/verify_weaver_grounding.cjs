'use strict';

// 2단계: 사건 근거, 장면 물건 소유권, 판정 영수증(receipt).
// 세령/푸딩 회귀 사례와 실제 전투 기록이 같은 판정을 쓰는지 코어에서 검증한다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const core = require('../tools/game-weaver-core.js');

const plugin = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8');
const source = fs.readFileSync(require.resolve('../tools/game-weaver-core.js'), 'utf8');
assert.ok(plugin.replaceAll('\r', '').includes(source.replaceAll('\r', '')),
  'embedded grounding/receipt core must be synchronized');

const situation = '세령은 오피스텔 1301호 현관에서 신발장에 손을 댄 채 벨트와 열쇠를 내려놓으라고 요구하며 셋을 세고 있다.';
const start = (overrides = {}) => {
  const situationText = overrides.situation || situation;
  return core.createScene({
    mode: 'chat',
    situation: situationText,
    place: { name: '오피스텔 1301호 현관', attention: 10 },
    ground: {
      genres: ['일상'],
      anchors: [{ source: 'chat', text: situationText }],
      policy: { combat: false, monsters: false, quest: false, investigation: true, romance: true, daily: true }
    },
    objects: [
      { name: '열쇠', location: '신발장', owner: '' },
      { name: '벨트', location: '신발장', owner: '' }
    ],
    ...overrides
  });
};

const scene = start();
assert.equal(scene.mode, 'chat');
assert.equal(scene.objective.chat, true);
assert.equal(scene.objective.enemy, undefined);
assert.equal(scene.objective.kind, undefined);
assert.equal(scene.campaign, undefined);
assert.equal(scene.ground.policy.monsters, false);
assert.equal(scene.objects.length, 2);
assert.equal(core.validateScene(scene).ok, true);

// 현관 대치만으로 몬스터/의뢰/전투가 자동 생성되지 않는다.
const candidates = [
  { tactic: 'strike', text: '몬스터가 나타나 공격한다.' },
  { tactic: 'logic', text: '동아리 수색 의뢰를 받는다.' },
  { tactic: 'empathy', text: '팔을 들어 몸을 가린다.' },
  { tactic: 'honesty', text: '열쇠만 신발장 위에 내려놓는다.' }
];
const grounded = core.groundedChoices(scene, candidates);
assert.deepEqual(grounded.map((choice) => choice.tactic), ['empathy', 'honesty']);
assert.equal(core.eventAllowed(scene, { kind: 'monster', text: '몬스터가 나타난다.' }), false);
assert.equal(core.eventAllowed(scene, { kind: 'quest', text: '의뢰를 받는다.' }), false);
assert.equal(core.eventAllowed(scene, { kind: 'monster', text: '몬스터가 나타난다.', source: 'user' }), true);

// 기억/부정문은 현재 적의 근거가 아니다.
const negated = start({ situation: '괴물은 없었다. 세령이 현관에 서 있다.' });
assert.equal(negated.ground.policy.monsters, false);
assert.equal(core.eventAllowed(negated, { kind: 'monster', text: '몬스터가 나타난다.' }), false);

// 비유와 과거 전투 기록도 현재 적의 근거가 아니다.
const metaphor = start({ situation: '그는 몬스터 같은 사람이다. 세령이 현관에 서 있다.' });
assert.equal(metaphor.ground.policy.monsters, false);
assert.equal(core.eventAllowed(metaphor, { kind: 'monster', text: '몬스터가 나타난다.' }), false);

// 실제로 괴물이 등장한 장면은 같은 근거로 전투 선택을 허용한다.
const combatScene = start({
  situation: '괴물이 현관으로 돌진해 왔다.',
  ground: {
    genres: ['현대 판타지'],
    anchors: [{ source: 'chat', text: '괴물이 현관으로 돌진해 왔다.' }],
    policy: { combat: true, monsters: true, quest: false, investigation: true, romance: false, daily: true }
  }
});
assert.equal(core.eventAllowed(combatScene, { kind: 'monster', text: '괴물의 돌진을 막는다.' }), true);

// 주거지에서는 장르상 전투가 가능해도 근거 없는 적·던전·의뢰를 만들지 않는다.
const home = core.createScene({
  mode: 'chat',
  situation: '헌터가 오피스텔 집에서 쉬고 있다.',
  ground: {
    genres: ['헌터'], placeName: '오피스텔', placeKind: 'residence',
    anchors: [{ source: 'chat', text: '헌터가 오피스텔 집에서 쉬고 있다.' }],
    policy: { combat: true, monsters: true, quest: true, investigation: true, romance: true, daily: true }
  }
});
assert.equal(core.eventAllowed(home, { kind: 'monster', text: '몬스터가 나타난다.' }), false);
assert.equal(core.eventAllowed(home, { kind: 'quest', text: '던전 의뢰를 받는다.' }), false);

// 실제 침입 장면은 같은 주거지라도 근거가 있으면 대응을 허용한다.
const intruder = core.createScene({
  mode: 'chat',
  situation: '괴물이 오피스텔 현관으로 침입했다.',
  ground: {
    genres: ['헌터'], placeName: '오피스텔', placeKind: 'residence',
    anchors: [{ source: 'chat', text: '괴물이 오피스텔 현관으로 침입했다.' }],
    policy: { combat: true, monsters: true, quest: false, investigation: true, romance: false, daily: true }
  }
});
assert.equal(core.eventAllowed(intruder, { kind: 'monster', text: '괴물의 돌진을 막는다.' }), true);

// 사건 생명주기: 열린 사건은 이어가고, 끝난 같은 사건은 곧바로 반복하지 않는다.
const eventScene = start();
const openedEvent = core.noteEvent(eventScene, {
  key: 'event:argument', kind: 'event', title: '현관 실랑이'
}, {});
assert.ok(openedEvent && openedEvent.status === 'open');
assert.equal(core.activeEvents(eventScene).length, 1);
assert.match(core.describeGrounding(eventScene), /진행 중 사건: 현관 실랑이/);
assert.equal(core.eventAllowed(eventScene, { key: 'event:argument', text: '현관 실랑이' }), true);
core.resolveEvent(eventScene, 'event:argument', { result: '일단락' });
assert.equal(core.activeEvents(eventScene).length, 0);
assert.equal(core.eventAllowed(eventScene, { key: 'event:argument', text: '현관 실랑이' }), false);
eventScene.turn = 3;
assert.equal(core.eventAllowed(eventScene, { key: 'event:argument', text: '현관 실랑이' }), true);

// 실제 전투가 발생하면 같은 판정에서 전투 사건이 기록된다.
const chatBattle = core.createScene({ objective: '전투 · 고블린' });
chatBattle.mode = 'chat';
chatBattle.objective.chat = true;
chatBattle.ground = core.defaultChatGround();
chatBattle.ground.policy = { ...chatBattle.ground.policy, combat: true, monsters: true };
const battleTurn = core.evaluateTurn(chatBattle, { actionId: 'strike' });
assert.equal(battleTurn.ok, true);
assert.ok(chatBattle.ground.events.some((event) => event.kind === 'combat'), 'combat event recorded');
assert.match(core.describeGrounding(chatBattle), /진행 중 사건/);

// 3단계 전환 판정: 평범한 대화에는 배지가 없고, 이동·탐색·전투·도주·인물 전환에만 붙는다.
const badgeScene = start();
assert.equal(core.controlTransition(badgeScene, 'listen', { text: '세령의 말을 듣는다.', target: '세령', focus: '세령' }), null);
assert.equal(core.controlTransition(badgeScene, 'observe', { text: '주변을 살핀다.' }), null);
assert.equal(core.controlTransition(badgeScene, 'move_place', { text: '강의실로 향한다.', destination: '강의실' }).kind, 'move');
assert.equal(core.controlTransition(badgeScene, 'inspect', { text: '책상 사이를 살핀다.' }).kind, 'explore');
assert.equal(core.controlTransition(badgeScene, 'strike', { text: '괴물을 관찰한다.', target: '괴물' }), null);
assert.equal(core.controlTransition(badgeScene, 'strike', { text: '세령을 공격한다.', target: '세령' }).kind, 'combat');
assert.equal(core.controlTransition(badgeScene, 'listen', { text: '유나에게 말을 건다.', target: '유나', focus: '세령' }).kind, 'cast');

const combatControl = core.beginControl(badgeScene, { kind: 'combat', target: '세령' });
assert.equal(combatControl.ok, true);
assert.equal(badgeScene.activity, 'combat');
assert.ok(badgeScene.objective.enemy?.hp > 0, 'combat control creates a real opponent');
assert.equal(core.validateScene(badgeScene).ok, true);
assert.ok(core.currentStep(badgeScene.objective, badgeScene)?.actions.includes('escape'), 'escape is available in combat');
const badgeHit = core.evaluateTurn(badgeScene, { actionId: 'strike' });
assert.ok(badgeHit.combat, 'combat turn returns a combat receipt');
const badgeEscape = core.evaluateTurn(badgeScene, { actionId: 'escape', escapeRoll: 0 });
assert.equal(badgeEscape.escape.escaped, true);
assert.equal(badgeScene.activity, 'dialogue');
assert.equal(badgeScene.objective.enemy, null);
assert.equal(core.validateScene(badgeScene).ok, true);

// 물건은 하나의 위치/소유자만 가진다. 열쇠가 가방과 상대 손에 동시에 생기지 않는다.
const moved = core.transferObject(scene, '열쇠', { location: '세령의 손', owner: '세령' });
assert.equal(moved.ok, true);
assert.equal(scene.objects.filter((object) => object.name === '열쇠').length, 1);
const key = scene.objects.find((object) => object.name === '열쇠');
assert.equal(key.location, '세령의 손');
assert.equal(key.owner, '세령');
assert.match(core.objectPromptBlock(scene), /열쇠/);
assert.match(core.objectPromptBlock(scene), /소유: 세령/);

// 자유 입력/선택지의 '열쇠만 내려놓는다'는 엔진이 한 번만 옮긴다.
const objectScene = start();
const result = core.evaluateTurn(objectScene, {
  actionId: 'empathy',
  text: '열쇠만 신발장 위에 내려놓는다.',
  receiptId: 'regression-key-1'
});
assert.equal(result.ok, true);
assert.equal(result.objectMoves.length, 1);
assert.equal(result.objectMoves[0].name, '열쇠');
assert.equal(objectScene.objects.filter((object) => object.name === '열쇠').length, 1);
assert.equal(objectScene.objects.find((object) => object.name === '열쇠').location, '신발장 위');
assert.equal(objectScene.turn, 1);
assert.equal(objectScene.history.length, 1);
assert.ok(result.receipt && result.receipt.id === 'regression-key-1');
assert.equal(result.receipt.objectMoves.length, 1);
assert.equal(result.receipt.combat, null);

// 같은 턴·행동을 다시 판정해도 상태를 두 번 적용하지 않는다.
const replay = core.evaluateTurn(objectScene, {
  actionId: 'empathy',
  text: '열쇠만 신발장 위에 내려놓는다.',
  receiptId: 'regression-key-1'
});
assert.equal(replay.ok, true);
assert.equal(replay.replayed, true);
assert.equal(objectScene.turn, 1);
assert.equal(objectScene.history.length, 1);
assert.equal(objectScene.receipts.length, 1);

// 작가 프롬프트는 근거·물건·확정 판정을 함께 받고, 재적용 금지를 명시한다.
const prompt = core.buildWriterPrompt(objectScene, {
  tactic: 'empathy',
  text: '열쇠만 신발장 위에 내려놓는다.'
}, { gauges: objectScene.gauges, receipt: result.receipt }, '푸딩');
assert.match(prompt, /사건 근거/);
assert.match(prompt, /확인된 물건/);
assert.match(prompt, /확정 판정\(이미 적용됨/);
assert.match(prompt, /다시 적용하거나 뒤집지 말 것/);
assert.match(prompt, /기억 속 몬스터, 비유, 부정문, 과거 전투 기록/);
assert.match(prompt, /푸딩에게 맡긴다/);

// 저장/복원은 근거·물건·영수증을 함께 보존한다.
const restored = core.restoreScene(JSON.parse(JSON.stringify(objectScene)));
assert.equal(restored.mode, 'chat');
assert.equal(restored.ground.policy.monsters, false);
assert.equal(restored.objects.find((object) => object.name === '열쇠').location, '신발장 위');
assert.equal(restored.receipts.length, 1);
assert.equal(core.validateScene(restored).ok, true);

// 기존 목표 장면은 근거 게이트가 없고, 전투 영수증은 실제 피해/HP를 보존한다.
const legacy = core.createScene({ objective: '전투 · 고블린' });
assert.equal(legacy.ground, undefined);
assert.equal(core.groundedChoices(legacy, [{ tactic: 'strike', text: '몬스터가 나타난다.' }]).length, 1);
const battle = core.createScene({ objective: '전투 · 고블린' });
const hit = core.evaluateTurn(battle, { actionId: 'strike' });
assert.equal(hit.ok, true);
assert.ok(hit.receipt && hit.receipt.combat, 'combat receipt exists');
assert.ok(Number.isFinite(Number(hit.receipt.combat.hp)), 'combat receipt keeps remaining HP');
assert.ok(Number.isFinite(Number(hit.receipt.combat.damage)), 'combat receipt keeps damage');
const battlePrompt = core.buildWriterPrompt(battle, { tactic: 'strike' }, { gauges: battle.gauges, receipt: hit.receipt });
assert.match(battlePrompt, /확정 판정\(이미 적용됨/);
assert.match(battlePrompt, /"hp"/);

// 확장은 근거/물건을 장면에 넣고, 선택지를 거르고, rpgDelta를 영수증과 대조한다.
assert.match(plugin, /buildSceneGround/);
assert.match(plugin, /inferSceneObjects/);
assert.match(plugin, /groundedChoices\(scene, baseExisting\)/);
assert.match(plugin, /coerceReceiptDelta/);
assert.match(plugin, /objectMoves:ensureArray\(jev\.objectMoves\)/);
assert.match(plugin, /적 HP가 '\+hp\+' 남아 있다/);
assert.match(plugin, /적 HP가 0이다/);
assert.match(plugin, /도주 성공이 확정됐다/);
assert.match(plugin, /도주 실패가 확정됐다/);
assert.match(plugin, /gw-choice-control/);
assert.match(plugin, /data-control-execute/);
assert.match(plugin, /openControlSheet/);
assert.match(plugin, /controlForChoice/);
assert.match(plugin, /beginControl/);

console.log('PASS grounding, object ownership, receipt idempotency, writer contract, restore and legacy compatibility');
