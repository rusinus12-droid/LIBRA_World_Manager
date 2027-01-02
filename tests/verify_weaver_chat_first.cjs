'use strict';

// 1단계: 대화 우선 진입과 종료 조건.
// 목표 입력 없이 시작하고, 턴 상한 없이 같은 장면을 계속하며,
// 저장/복원해도 같은 상황이 유지되는지 코어에서 검증한다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const core = require('../tools/game-weaver-core.js');

const plugin = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8');
const source = fs.readFileSync(require.resolve('../tools/game-weaver-core.js'), 'utf8');
assert.ok(plugin.replaceAll('\r', '').includes(source.replaceAll('\r', '')),
  'embedded chat-first core must be synchronized');
assert.match(plugin, /const stageSessionKey='gw_stage_session_v1'/);
assert.match(plugin, /▶ 이어서 플레이/);
assert.match(plugin, /!session\.chatFirst && turn >= maxTurns/);

const situation = '세령이 오피스텔 1301호 현관에서 열쇠와 벨트를 내려놓으라고 요구하는 중이다';
const scene = core.createScene({
  mode: 'chat',
  situation,
  place: { name: '오피스텔 1301호 현관', attention: 12 }
});

assert.equal(scene.mode, 'chat');
assert.equal(scene.objective.chat, true);
assert.equal(scene.objective.text, situation);
assert.equal(scene.objective.kind, undefined);
assert.equal(scene.objective.enemy, undefined);
assert.equal(scene.objective.date, undefined);
assert.equal(scene.campaign, undefined);
assert.equal(scene.gauges.goal, 0);
assert.equal(scene.situation.text, situation);
assert.equal(core.validateScene(scene).ok, true);

// 목표가 없어도 장면 설명은 상황 문구만 보여 준다. 승패 조건 문구를 노출하지 않는다.
const described = core.describeObjective(scene);
assert.match(described, /세령이 오피스텔 1301호 현관에서/);
assert.doesNotMatch(described, /성공|실패|필수 단계/);

// 기본 선택지는 대화 행동으로 채운다. 수면·의상·데이트 같은 전술이 앞에 나오지 않는다.
const fallback = core.refillChoices(scene, [], 4).map(choice => choice.tactic);
assert.equal(fallback.length, 4);
for (const id of fallback) assert.ok(core.CHAT_CHOICE_IDS.includes(id), `fallback must be a chat action: ${id}`);
for (const id of ['sleep', 'garment', 'date_route0', 'date_activity']) {
  assert.ok(!fallback.includes(id), `chat fallback must not offer ${id}`);
}

// 조사·추적 같은 행동 뒤에도 폴백 선택지는 대화 행동으로 채운다.
const afterInspect = core.createScene({ mode: 'chat', situation: '현관을 살피는 중이다' });
core.evaluateTurn(afterInspect, { actionId: 'inspect' });
for (const choice of core.refillChoices(afterInspect, [], 4)) {
  assert.ok(core.CHAT_CHOICE_IDS.includes(choice.tactic), `post-inspect fallback must be a chat action: ${choice.tactic}`);
}

// 전체 전술과 자유 입력 검증용 목록에는 전투 행동이 남아 있어야 한다.
// 다만 장면 생성만으로 적이 생기지는 않는다.
const availableIds = core.availableTactics(scene).map(tactic => tactic.id);
assert.ok(availableIds.includes('strike'));
assert.ok(availableIds.includes('listen'));

// 턴 상한 없이 30턴을 진행해도 장면은 끝나지 않는다.
for (let i = 0; i < 30; i++) {
  const result = core.evaluateTurn(scene, { actionId: 'listen' });
  assert.equal(result.ok, true);
  assert.equal(result.outcome.status, 'ongoing');
}
assert.equal(scene.turn, 30);
assert.equal(scene.outcome.status, 'ongoing');
assert.equal(scene.gauges.goal, 0);
assert.equal(scene.history.length, 30);
assert.equal(scene.history.at(-1).deltas.goal, 0);

// 목표 게이지나 위험이 극단값이어도 대화 우선 장면은 승패로 끝나지 않는다.
const extreme = core.createScene({ mode: 'chat', situation: '대화를 이어간다' });
extreme.gauges.goal = 100;
extreme.gauges.risk = 100;
extreme.gauges.stamina = 0;
assert.equal(core.checkObjective(extreme.objective, extreme.gauges, extreme.facts, extreme.campaign || null).status, 'ongoing');

// 작가 프롬프트는 확정된 사실만 서술하고 근거 없는 사건을 만들지 않도록 지시한다.
const writerPrompt = core.buildWriterPrompt(scene, { tactic: 'listen' }, { gauges: scene.gauges }, '유민');
assert.match(writerPrompt, /세령이 오피스텔 1301호 현관에서/);
assert.match(writerPrompt, /새로운 적·몬스터·의뢰·사건을 임의로 만들지 않는다/);
assert.match(writerPrompt, /기억 속 몬스터, 비유, 부정문, 과거 전투 기록/);
assert.match(writerPrompt, /유민에게 맡긴다/);
assert.doesNotMatch(writerPrompt, /목표 달성|실패 조건/);

// 저장/복원 후에도 상황·턴·기록이 유지된다.
const restored = core.restoreScene(JSON.parse(JSON.stringify(scene)));
assert.equal(restored.mode, 'chat');
assert.equal(restored.objective.chat, true);
assert.equal(restored.turn, 30);
assert.equal(restored.situation.text, situation);
assert.deepEqual(restored.history, scene.history);
assert.deepEqual(restored.gauges, scene.gauges);
assert.equal(core.validateScene(restored).ok, true);

// 상황 문구 수정은 목표 규칙을 새로 만들지 않고 상황만 바꾼다.
const edited = core.restoreScene(JSON.parse(JSON.stringify(scene)));
core.reviseObjective(edited, '세령과 함께 현관을 살피는 중이다');
assert.equal(edited.objective.chat, true);
assert.equal(edited.objective.text, '세령과 함께 현관을 살피는 중이다');
assert.equal(edited.situation.text, '세령과 함께 현관을 살피는 중이다');
assert.equal(edited.gauges.goal, 0);
assert.equal(edited.objective.kind, undefined);

// 명시적인 목표가 있는 기존 장면은 기존 규칙을 유지한다.
const legacy = core.createScene({ objective: '식당에서 메뉴를 고른다' });
assert.equal(legacy.mode, undefined);
assert.equal(legacy.objective.chat, undefined);
assert.equal(core.validateScene(legacy).ok, true);

// 상황 없이 시작해도 기본 문구로 복원 가능한 장면을 만든다.
const empty = core.createScene({ mode: 'chat' });
assert.equal(empty.mode, 'chat');
assert.ok(empty.objective.text.length > 0);
assert.equal(core.validateScene(empty).ok, true);

console.log('PASS chat-first scene, dialogue fallback, no turn finish, writer contract, restore and legacy compatibility');
