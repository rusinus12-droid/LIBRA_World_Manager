'use strict';

const assert = require('node:assert/strict');
const core = require('../tools/game-weaver-core.js');

const makeQuest = (overrides = {}) => core.createScene({
  objective: '잊혀진 유적에서 사라진 성물을 찾아낸다',
  seed: 123,
  campaign: {
    kind: 'quest',
    tone: 'serious',
    cosmicHorror: true,
    deathAllowed: false,
    eroTraps: true,
    hiddenBosses: true,
    ...overrides
  }
});

const makeDungeon = (overrides = {}) => core.createScene({
  objective: '심연의 던전을 공략한다',
  seed: 123,
  campaign: {
    kind: 'dungeon',
    tone: 'serious',
    cosmicHorror: false,
    deathAllowed: false,
    eroTraps: false,
    hiddenBosses: false,
    floors: 2,
    ...overrides
  }
});

const available = scene => core.availableTactics(scene).map(t => t.id);

function play(scene, limit = 240) {
  for (let i = 0; i < limit && scene.outcome.status === 'ongoing'; i++) {
    const event = scene.campaign.pendingEvent;
    const foe = scene.objective.enemy;
    const ids = available(scene);
    let id = '';
    if (event) {
      id = ['inspect', 'disarm', 'observe', 'hold_breath', 'evade', 'empathy', 'listen', 'bluff', 'plan', 'strike', 'ability', 'camp', 'regroup']
        .find(tactic => ids.includes(tactic)) || ids[0];
    } else if (foe?.hp) {
      id = ids.includes('ability') && scene.gauges.stamina >= 12 ? 'ability'
        : (ids.includes('strike') ? 'strike' : ids[0]);
    } else if (scene.gauges.stamina < 16 && ids.includes('camp')) {
      id = 'camp';
    } else if (ids.includes('advance') && scene.gauges.risk < 70) {
      id = 'advance';
    } else {
      id = ids.includes('cautious') ? 'cautious' : ids[0];
    }
    assert.ok(id, 'play needs an available tactic');
    const result = core.evaluateTurn(scene, { actionId: id, qteResult: 'perfect' });
    assert.equal(result.ok, true, `${id}: ${result.error || ''}`);
  }
  return scene;
}

// 1. 탐색 퀘스트: 외부에는 미로를 노출하지 않고, 내부에는 막다른 길·체크포인트·단서가 있다.
{
  const quest = makeQuest();
  assert.equal(quest.campaign.kind, 'quest');
  assert.equal(quest.objective.kind, 'explore');
  assert.equal(quest.campaign.settings.tone, 'serious');
  assert.equal(quest.campaign.settings.cosmicHorror, true);
  assert.equal(quest.campaign.settings.deathAllowed, false);
  assert.ok(quest.campaign.maze.deadEnds > 0);
  assert.equal(quest.campaign.maze.checkpoints.length, 3);
  assert.ok(quest.campaign.maze.zones.length >= 3, 'quest moves through several areas');
  assert.equal(quest.campaign.maze.checkpoints.every(cp => cp.found === false), true);
  assert.equal(core.validateScene(quest).ok, true);
  const initialArea = core.campaignView(quest).area;
  assert.ok(initialArea);
  assert.doesNotMatch(core.describeObjective(quest), /maze|deadEnds|cells/);
  assert.doesNotMatch(core.buildJevPrompt(quest), /maze|deadEnds|cells/);

  const view = core.campaignView(quest);
  assert.equal(view.clueTotal, 3);
  assert.equal(Object.hasOwn(view, 'maze'), false);
  assert.equal(JSON.stringify(view).includes('deadEnds'), false);
  assert.equal(JSON.stringify(view).includes('cells'), false);
  assert.match(view.short, /탐색/);

  play(quest, 220);
  assert.equal(quest.outcome.status, 'win', 'quest must clear');
  assert.equal(quest.campaign.status, 'cleared');
  assert.ok(quest.campaign.clues.length >= 3);
  assert.ok(quest.campaign.level >= 2);
  assert.ok(quest.campaign.gear.length + quest.campaign.skills.length > 0);
  assert.equal(core.campaignView(quest).area, quest.campaign.maze.zones.at(-1));
  assert.equal(core.validateScene(quest).ok, true);

  const restored = core.restoreScene(JSON.parse(JSON.stringify(quest)));
  assert.equal(restored.campaign.status, 'cleared');
  assert.deepEqual(restored.campaign.maze.path, quest.campaign.maze.path);
  assert.equal(core.validateScene(restored).ok, true);

  const prompt = core.buildWriterPrompt(quest, { tactic: 'observe' }, {}, '유저');
  assert.match(prompt, /톤: 진지/);
  assert.match(prompt, /코즈믹 호러: 허용/);
  assert.match(prompt, /죽음: 금지/);
  assert.doesNotMatch(prompt, /정답 경로를 설명해라/);
}

// 2. 층별 보스·레벨·보상: 층을 모두 공략하면 클리어, 보상과 스탯이 남는다.
{
  const dungeon = makeDungeon({ floors: 2 });
  assert.equal(dungeon.campaign.kind, 'dungeon');
  assert.equal(dungeon.campaign.floors, 2);
  assert.equal(dungeon.campaign.clues.length, 0);
  assert.equal(core.validateScene(dungeon).ok, true);
  play(dungeon, 300);
  assert.equal(dungeon.outcome.status, 'win', 'dungeon must clear');
  assert.equal(dungeon.campaign.status, 'cleared');
  assert.equal(dungeon.campaign.cleared, 2);
  assert.ok(dungeon.campaign.level >= 2);
  assert.ok(dungeon.campaign.gear.length > 0);
  assert.ok(dungeon.campaign.skills.length > 0);
  assert.ok(dungeon.campaign.clues.length <= dungeon.campaign.maze.checkpoints.length);
  assert.equal(core.validateScene(dungeon).ok, true);
  const view = core.campaignView(dungeon);
  assert.match(view.short, /던전 2\/2층/);
  assert.equal(view.level, dungeon.campaign.level);
  const restored = core.restoreScene(JSON.parse(JSON.stringify(dungeon)));
  assert.equal(restored.campaign.cleared, 2);
  assert.equal(core.validateScene(restored).ok, true);
}

// 3. 진입 설정: 코믹/진지, 코즈믹 호러, 에로트랩, 히든 보스, 사망 허용을 실제 풀에 반영한다.
{
  const serious = makeDungeon({ tone: 'serious', cosmicHorror: false, eroTraps: false, hiddenBosses: false });
  const seriousPool = core.campaignEventPool(serious);
  assert.ok(seriousPool.length > 0);
  assert.ok(!seriousPool.some(event => event.category === 'cosmic'));
  assert.ok(!seriousPool.some(event => event.category === 'ero'));
  assert.ok(!seriousPool.some(event => event.hiddenBoss));
  assert.ok(!seriousPool.some(event => ['ninja_ambush', 'pure_love_knight', 'golden_sun', 'toll_imp', 'mimic_chest'].includes(event.id)));
  assert.ok(seriousPool.some(event => event.category === 'despair'));
  const seriousHidden = makeDungeon({ tone: 'serious', cosmicHorror: false, eroTraps: false, hiddenBosses: true });
  assert.ok(core.campaignEventPool(seriousHidden).some(event => event.hiddenBoss && event.hiddenBoss.name === '무명의 성기사'));

  const comedy = makeDungeon({ tone: 'comedy', cosmicHorror: true, eroTraps: true, hiddenBosses: true });
  const comedyPool = core.campaignEventPool(comedy);
  assert.ok(comedyPool.some(event => event.id === 'ninja_ambush'));
  assert.ok(comedyPool.some(event => event.id === 'pure_love_knight'));
  assert.ok(comedyPool.some(event => event.id === 'golden_sun'));
  assert.ok(comedyPool.some(event => event.category === 'cosmic'));
  assert.ok(comedyPool.some(event => event.category === 'ero'));
  assert.ok(!comedyPool.some(event => event.category === 'despair'));
  const comedyPrompt = core.buildWriterPrompt(comedy, { tactic: 'observe' }, {}, '유저');
  assert.match(comedyPrompt, /톤: 코믹/);
  assert.match(comedyPrompt, /코즈믹 호러: 허용/);
}

// 4. 사망 정책: 사망 금지는 개연성 있는 생존으로, 사망 허용은 실제 실패로 처리한다.
{
  const survive = makeQuest({ deathAllowed: false });
  survive.gauges.risk = 100;
  const result = core.evaluateTurn(survive, { actionId: 'advance', qteResult: 'perfect' });
  assert.equal(result.ok, true);
  assert.equal(survive.campaign.status, 'ongoing');
  assert.notEqual(survive.outcome.status, 'lose');
  assert.ok(survive.campaign.lastSurvival);
  assert.ok(survive.campaign.lastSurvival.text.length > 0);
  assert.ok(survive.gauges.risk < 100);
  assert.ok(survive.gauges.stamina > 0);

  const fatal = makeQuest({ deathAllowed: true });
  fatal.gauges.risk = 100;
  const killed = core.evaluateTurn(fatal, { actionId: 'advance', qteResult: 'perfect' });
  assert.equal(killed.ok, true);
  assert.equal(fatal.campaign.status, 'dead');
  assert.equal(fatal.outcome.status, 'lose');
  assert.ok(fatal.campaign.deaths.length > 0);
}

// 5. 사건 게이트·도주 확률: 사건 중에는 사건 행동만 열리고, 도주 확률은 8~90%로 제한된다.
{
  const scene = makeDungeon({ tone: 'comedy', hiddenBosses: true });
  const eventTemplate = core.campaignEventPool(scene).find(event => event.flee && event.actions.includes('escape'));
  assert.ok(eventTemplate);
  scene.campaign.pendingEvent = {
    id: 'test-event:1:0',
    category: eventTemplate.category,
    title: eventTemplate.title,
    hint: eventTemplate.hint,
    actions: eventTemplate.actions.slice(),
    flee: true,
    success: {},
    failure: { risk: 4 }
  };
  const ids = available(scene);
  assert.ok(ids.length > 0);
  assert.ok(ids.every(id => scene.campaign.pendingEvent.actions.includes(id)));
  assert.ok(ids.includes('escape'));
  const chance = core.escapeChance(scene);
  assert.ok(chance >= 8 && chance <= 90, 'escape chance clamped');
  const blocked = core.evaluateTurn(scene, { actionId: 'logic', qteResult: 'perfect' });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /tactic_not_active|event_action_required/);
}

console.log('PASS campaign maze, floors, levels, rewards, settings, death policy and event gates');
