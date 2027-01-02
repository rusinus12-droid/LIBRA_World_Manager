'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../tools/game-weaver-core.js');

const source = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8');
const textOf = value => String(value ?? '').trim();
const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, Math.round(Number(value) || 0)));

function extract(start, end) {
  const i = source.indexOf(start);
  const j = source.indexOf(end, i);
  assert.ok(i >= 0 && j > i, `${start} not found`);
  return source.slice(i, j);
}

const context = vm.createContext({ GW_CORE_V4: core, textOf, clamp });
const campaignOptionsFromPayload = vm.runInContext(
  extract('const campaignOptionsFromPayload =', 'const launchInteractiveStage') + '\ncampaignOptionsFromPayload;',
  context
);

const dungeon = campaignOptionsFromPayload({
  campaignMode: true,
  campaignTone: 'comedy',
  dungeonFloors: '3',
  cosmicHorror: true,
  deathAllowed: false,
  eroTraps: true,
  hiddenBosses: true
}, '심연의 던전을 공략한다', '겁이 많은 도망자');
assert.equal(dungeon.kind, 'dungeon');
assert.equal(dungeon.tone, 'comedy');
assert.equal(dungeon.floors, 3);
assert.equal(dungeon.cosmicHorror, true);
assert.equal(dungeon.deathAllowed, false);
assert.equal(dungeon.eroTraps, true);
assert.equal(dungeon.hiddenBosses, true);
assert.match(dungeon.sourceText, /도망자/);
const dungeonScene = core.createScene({ objective: '심연의 던전을 공략한다', campaign: dungeon });
assert.equal(dungeonScene.campaign.kind, 'dungeon');
assert.equal(dungeonScene.campaign.settings.tone, 'comedy');
assert.equal(dungeonScene.campaign.floors, 3);
assert.equal(core.validateScene(dungeonScene).ok, true);

const quest = campaignOptionsFromPayload({
  campaignMode: true,
  campaignTone: 'serious',
  dungeonFloors: '1',
  cosmicHorror: false,
  deathAllowed: true,
  eroTraps: false,
  hiddenBosses: false
}, '폐허를 탐색해 단서를 찾는다');
assert.equal(quest.kind, 'quest');
assert.equal(quest.tone, 'serious');
assert.equal(quest.deathAllowed, true);
assert.equal(quest.eroTraps, false);
assert.equal(quest.hiddenBosses, false);

assert.equal(campaignOptionsFromPayload({ campaignMode: false }, '던전을 공략한다'), null);
assert.equal(campaignOptionsFromPayload({ campaignMode: true }, '파스타를 주문한다'), null);
assert.equal(campaignOptionsFromPayload({ campaignMode: true, dungeonFloors: '5' }, '던전 보스 공략').kind, 'dungeon');
assert.equal(campaignOptionsFromPayload({ campaignMode: true, campaignKind: 'quest' }, '보스를 처치한다').kind, 'quest');
const forcedQuestScene = core.createScene({
  objective: '보스를 처치한다',
  campaign: { kind: 'quest', tone: 'serious', floors: 1, deathAllowed: false }
});
assert.equal(forcedQuestScene.campaign.kind, 'quest');
assert.equal(forcedQuestScene.objective.enemy, null, 'campaign bosses are placed by the campaign engine, not by objective text');
assert.equal(core.validateScene(forcedQuestScene).ok, true);
const forcedDungeonScene = core.createScene({
  objective: '보스를 처치한다',
  campaign: { kind: 'dungeon', tone: 'serious', floors: 1, deathAllowed: false }
});
assert.equal(forcedDungeonScene.objective.kind, 'dungeon');
assert.equal(forcedDungeonScene.objective.enemy, null);
assert.equal(core.validateScene(forcedDungeonScene).ok, true);

assert.doesNotMatch(source,/name="(?:campaignMode|campaignKind|sceneMode)"|data-el="entry-(?:scene-mode|campaign|kind)"|data-act="fresh"/);
assert.match(source,/class="gw3-entry-foot">[^]*?data-act="logs">이전 플레이 기록/);
assert.doesNotMatch(source,/data-act="resume-play"|data-ext-action="gw-resume"/);
assert.doesNotMatch(source,/data-action="play-logs"|data-el="play-select"/);
const auto=vm.runInContext(extract('const sceneGoal =','const stageSessionKey=')+'\nautomaticSceneOptions;',context);
assert.equal(auto('나리와 이야기를 나눈다.').mode,'chat');
assert.equal(auto('오늘은 데이트를 취소했다.').mode,'chat');
assert.equal(auto('업데이트가 끝났다.').mode,'chat');
assert.equal(auto('지난번 던전 얘기를 한다.').mode,'chat');
assert.equal(auto('데이트를 마치고 집에 왔다.').mode,'chat');
assert.ok(core.createScene(auto('카페에서 데이트를 시작한다.')).objective.date);
assert.equal(core.createScene(auto('던전으로 들어간다.')).campaign.kind,'dungeon');
assert.equal(core.createScene(auto('유적 탐험을 시작한다.')).campaign.kind,'quest');
assert.equal(auto('던전을 나왔다.',{unifiedObjective:'산책하며 데이트'}).mode,'scene');
assert.equal(auto('데이트를 시작한다.',{unifiedObjective:'집에서 쉰다'}).mode,'chat');
assert.equal(auto('',{unifiedObjective:'목표: 열쇠 찾기'}).questText,'열쇠 찾기'); // 일반 목표는 대화 속 이야기 목표가 된다
assert.equal(campaignOptionsFromPayload({sceneMode:'date',campaignKind:'dungeon'},'유적 탐험'),null);
assert.match(source, /name="cosmicHorror"/);
assert.match(source, /name="deathAllowed"/);
assert.match(source, /name="eroTraps"/);
assert.match(source, /name="hiddenBosses"/);
assert.match(source, /data-el="entry-cosmic"/);
assert.match(source, /data-el="entry-death"/);
assert.match(source, /readQuickCampaign/);
assert.match(source, /unified:automaticSceneOptions/);
assert.match(source, /campaignTurns/);
assert.match(source, /maxTurns: chatFirst \? 0 : Math\.max\(severityPlan\.maxTurns, campaignTurns, unifiedScene\.objective\.date \? 28 : 0\)/);

console.log('PASS campaign entry settings, UI fields and turn budget');

assert.doesNotMatch(source,/name="(?:campaignTone|dungeonFloors|goalTurns)"/);
assert.equal(auto('코믹한 5층짜리 던전에 진입한다').campaign.floors,5);
assert.equal(auto('코믹한 던전에 진입한다').campaign.tone,'comedy');
assert.equal(auto('',{unifiedObjective:'목표: 6턴 안에 들키지 않고 나간다'}).limit,6);
