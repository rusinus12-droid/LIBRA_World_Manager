'use strict';

// 1단계: 진행 중인 대화 장면의 저장/복원.
// 같은 채팅에서 닫았다 다시 열면 직전 장면의 상황·턴·선택지를 복원한다.
const assert = require('node:assert/strict');
const { createRisuHost, waitFor } = require('./harness/risu-host.cjs');

const CORE = 'LIBRA_World_Manager.js';
const CORE_NAME = 'libra_world_manager';
const LEGACY_ARGS = [
  ['master_enabled', '1'], ['debug', '0'],
  ['llm_provider', 'openai'], ['llm_url', 'https://api.openai.com/v1'], ['llm_key', 'sk-test-main-key'], ['llm_model', 'gpt-4o-mini'], ['llm_temp', '0'], ['llm_timeout', '18000'],
  ['aux_llm_enabled', '0'],
  ['embed_provider', 'openai'], ['embed_url', 'https://api.openai.com/v1'], ['embed_key', 'sk-test-embed-key'], ['embed_model', 'text-embedding-3-small']
];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const host = createRisuHost({ quiet: true });
  host.argsByPlugin.set(CORE_NAME, new Map(LEGACY_ARGS));
  host.mockChar.name = '세령';
  host.mockChar.chats[0].message = [
    { role: 'char', name: '세령', chatId: 'resume-c1', data: '세령이 오피스텔 1301호 현관에서 열쇠와 벨트를 내려놓으라고 요구하며 셋을 세고 있다.' }
  ];
  host.install(CORE);
  await waitFor(() => host.sandboxOf(CORE_NAME)?.LIBRA, 4000, 'core boot');
  host.install('extensions/libra_game_weaver.js');
  await waitFor(() => host.sandboxOf('libra_game_weaver_v3')?.LIBRA_GameWeaverAPI, 8000, 'game weaver link');

  const api = host.sandboxOf('libra_game_weaver_v3').LIBRA_GameWeaverAPI;
  const identity = api.stageSession.identity(JSON.stringify([0, 0, 'chat-resume', 1, []]));
  assert.deepEqual(JSON.parse(JSON.stringify(identity)), { ci: 0, chi: 0, id: 'chat-resume' });
  assert.equal(api.stageSession.matches(identity, { ci: 0, chi: 0, id: 'chat-resume' }), true);
  assert.equal(api.stageSession.matches(identity, { ci: 0, chi: 1, id: 'chat-resume' }), true);
  assert.equal(api.stageSession.matches(identity, { ci: 0, chi: 0, id: 'other-chat' }), false);

  // 영수증과 모순되는 서술 델타는 엔진 값으로 맞춘다.
  const coerced = api.stageSession.coerceDelta({
    combat: { incoming: 7 },
    objectMoves: [{ name: '열쇠', qty: 1, from: { owner: '푸딩' }, to: { owner: '세령' } }],
    placeAfter: '오피스텔 1301호 현관'
  }, {
    hp: -99,
    location: '다른 곳',
    itemsAdd: [{ name: '열쇠', qty: 1 }],
    itemsRemove: [{ name: '열쇠', qty: 1 }],
    gold: 5
  }, { inventory: [{ name: '열쇠', qty: 1 }] }, '푸딩');
  assert.equal(coerced.hp, -7, 'player damage comes from the combat receipt');
  assert.equal(coerced.location, undefined, 'engine place wins over prose location');
  assert.equal(coerced.gold, 5, 'unrelated gold change is kept');
  assert.ok(coerced.itemsRemove?.some((item) => item.name === '열쇠'), 'handed key leaves the bag');
  assert.ok(!coerced.itemsAdd?.length, 'the same key is not added to the bag again');

  const inferredGround = api.stageSession.ground({
    lastAssistant: '세령이 오피스텔 1301호 현관에서 열쇠와 벨트를 내려놓으라고 요구한다.',
    text: '',
    facts: {},
    cast: ['세령']
  }, {});
  assert.equal(inferredGround.placeKind, 'residence');
  assert.equal(inferredGround.policy.monsters, false);
  assert.equal(inferredGround.policy.combat, false);

  const situation = '세령이 오피스텔 1301호 현관에서 열쇠와 벨트를 내려놓으라고 요구하는 중이다';
  const first = await api.launchStage({
    scopeId: 'chat-resume',
    unified: { mode: 'chat', situation }
  });
  assert.ok(first.ok, first.toast || 'chat stage launch');
  assert.equal(first.session.chatFirst, true);
  assert.equal(first.session.maxTurns, 0);
  assert.equal(first.session.unified.mode, 'chat');
  assert.equal(first.session.unified.objective.chat, true);
  assert.equal(first.session.unified.objective.text, situation);
  assert.ok(first.session.unified.ground, 'scene grounding exists');
  assert.equal(first.session.unified.ground.policy.monsters, false, 'plain argument does not allow monsters');
  assert.ok(first.session.unified.objects.some((object) => object.name === '열쇠'), 'key object is known');
  assert.ok(first.session.unified.objects.some((object) => object.name === '벨트'), 'belt object is known');
  assert.ok(first.session.currentChoices.every((choice) => !/(?:몬스터|의뢰|배달|동아리 수색)/.test(String(choice?.text || ''))),
    'ungrounded event choices are filtered');

  first.session.anywhere=true;
  assert.equal(first.session.ignoreConditions,false);
  first.session.ignoreConditions=true;
  const snapshot = api.stageSession.snapshot(first.session);
  assert.equal(snapshot.anywhere,true);
  assert.equal(snapshot.ignoreConditions,true);
  assert.ok(snapshot && snapshot.v === 1);
  assert.equal(snapshot.chatFirst, true);
  assert.equal(snapshot.unified.mode, 'chat');
  assert.equal(snapshot.unified.objective.chat, true);
  assert.equal(snapshot.applyCursor, 0);

  // 물건 이동은 엔진이 한 번만 적용하고 같은 장면에 남긴다.
  await first.session.executeTurn({
    tactic: 'empathy',
    label: '열쇠를 내려놓는다',
    rawText: '열쇠만 신발장 위에 내려놓는다'
  });
  assert.equal(first.session.unified.objects.find((object) => object.name === '열쇠').location, '신발장 위');

  // 턴 상한 없이 대화를 계속한다. 기존 maxTurns(8)를 넘겨도 장면은 끝나지 않는다.
  for (let i = 0; i < 10; i++) {
    await first.session.executeTurn({ tactic: 'listen', label: '듣기', rawText: '상대의 말을 끝까지 듣는다' });
  }
  assert.equal(first.session.finished, false);
  assert.equal(first.session.turn, 11);
  assert.equal(first.session.unified.outcome.status, 'ongoing');
  assert.equal(first.session.unified.objective.chat, true);

  // 함수나 DOM 참조가 스냅샷에 섞이지 않아야 저장소에 그대로 넣을 수 있다.
  const roundTrip = JSON.parse(JSON.stringify(snapshot));
  assert.equal(roundTrip.unified.objective.text, situation);
  assert.equal(typeof roundTrip.chat, 'object');

  // 같은 채팅에서 닫았다 다시 연다. 자동 복원이 동작해야 한다.
  try { first.session.close?.(); } catch (_) {}
  await sleep(250);
  const second = await api.launchStage({
    scopeId: 'chat-resume',
    unified: { mode: 'chat' }
  });
  assert.ok(second.ok, second.toast || 'resume stage launch');
  assert.equal(second.session.anywhere,true);
  assert.equal(second.session.ignoreConditions,true);
  assert.equal(second.session.chatFirst, true);
  assert.equal(second.session.unified.mode, 'chat');
  assert.equal(second.session.unified.objective.chat, true);
  assert.equal(second.session.unified.objective.text, situation);
  assert.equal(second.session.turn, 11);
  assert.equal(second.session.finished, false);
  assert.ok(Array.isArray(second.session.sceneLog) && second.session.sceneLog.length > 0);
  assert.equal(second.session.unified.objects.find((object) => object.name === '열쇠').location, '신발장 위');
  assert.equal(second.session.unified.ground.policy.monsters, false);

  // 선택지 전환 배지의 판정과 실제 전투 진입.
  const combatTransition = second.session.controlFor('strike', { text: '세령을 공격한다.', target: '세령' });
  assert.equal(combatTransition.kind, 'combat');
  assert.equal(combatTransition.target, '세령');
  const moveTransition = second.session.controlFor('move_place', { text: '강의실로 향한다.', destination: '강의실' });
  assert.equal(moveTransition.kind, 'move');
  assert.equal(moveTransition.destination, '강의실');
  assert.equal(second.session.controlFor('listen', { text: '세령의 말을 듣는다.', target: second.session.activeNpc }), null);
  second.session.qteAuto = true;
  await second.session.submitFreeText('몬스터를 공격한다.');
  assert.equal(second.session.turn, 11, 'ungrounded monster does not start a turn or combat');
  assert.equal(second.session.pendingControl, null);
  await second.session.submitFreeText('책상 사이를 돌아다니며 교재를 찾는다.');
  assert.equal(second.session.pendingControl?.transition.kind, 'explore');
  await second.session.executePendingControl();
  assert.equal(second.session.unified.activity, 'explore');
  assert.equal(second.session.turn, 12);
  await second.session.selectTactic('strike');
  assert.equal(second.session.pendingControl?.transition.kind, 'combat');
  await second.session.executePendingControl();
  assert.ok(second.session.unified.objective.enemy?.hp > 0, 'combat begins with a real opponent');
  assert.equal(second.session.unified.activity, 'combat');
  assert.equal(second.session.turn, 13);
  const battleSession=second.session;
  const finishFight=async()=>{
    const enemy=battleSession.unified.objective.enemy;
    enemy.hp=1;
    await battleSession.executeTurn({tactic:'strike',label:'공격',rawText:'공격한다.'});
    assert.equal(battleSession.unified.objective.enemy,null);
  };
  await finishFight();
  const battleRequest=battleSession.activeNpc+'을 공격하고 열쇠를 찾는다.';
  await battleSession.submitFreeText(battleRequest);
  assert.equal(battleSession.pendingControl?.transition.kind,'combat');
  await battleSession.executePendingControl();
  assert.equal(battleSession.unified.objective.enemy.pendingFreeAction.rawText,battleRequest);
  const beforeWin=battleSession.turn;
  await finishFight();
  assert.equal(battleSession.turn,beforeWin+2);
  assert.equal(battleSession.unified.lastCombatAction.turn,battleSession.turn);
  await battleSession.submitFreeText(battleRequest);
  assert.equal(battleSession.pendingControl,null);
  assert.equal(battleSession.turn,beforeWin+3);

  // 다른 채팅 범위에서는 저장된 진행을 자동으로 섞지 않는다.
  const other = await api.launchStage({
    scopeId: 'chat-other',
    unified: { mode: 'chat', situation: '다른 채팅의 새 장면' }
  });
  assert.ok(other.ok, other.toast || 'other chat launch');
  assert.equal(other.session.unified.objective.text, '다른 채팅의 새 장면');
  await other.session.submitFreeText('함께 데이트를 시작한다.');
  assert.ok(other.session.unified.objective.date);
  assert.equal(other.session.chatFirst,false);
  assert.equal(other.session.turn,1);
  assert.ok(await other.session.undo());
  assert.equal(other.session.chatFirst,true);
  assert.equal(other.session.maxTurns,0);
  await other.session.submitFreeText('일행과 함께 던전에 들어간다.');
  assert.equal(other.session.unified.campaign?.kind,'dungeon');
  assert.equal(other.session.turn,1);
  assert.equal(other.session.unified.activity,'explore');
  try { other.session.close?.(); } catch (_) {}
  try { second.session.close?.(); } catch (_) {}
  await sleep(250);
  const messages = host.mockChar.chats[0].message;
  messages.pop();
  const cleared = await api.launchStage({ scopeId: 'chat-resume', unified: { mode: 'chat' } });
  assert.ok(cleared.ok, cleared.toast);
  assert.equal(cleared.session.turn, 0);
  assert.ok(!JSON.stringify(cleared.session.unified).includes('1301호'));
  cleared.session.close?.();
  await sleep(250);
  messages.push({ role: 'char', name: '세령', chatId: 'resume-c1', data: '세령은 도서관에서 책을 읽는다.' });
  const changed = await api.launchStage({ scopeId: 'chat-resume', unified: { mode: 'chat' } });
  assert.ok(changed.ok, changed.toast);
  assert.equal(changed.session.turn, 0);
  assert.ok(!JSON.stringify(changed.session.unified).includes('1301호'));
  changed.session.close?.();
  await sleep(250);
  messages.push(
    {role:'user',chatId:'u2',data:'열쇠를 책상 위에 내려놓는다.'},
    {role:'char',name:'세령',chatId:'c3',data:'<scene_header>2026.05.14 · 14:00 · PARK · 세령</scene_header>공원에서 몬스터가 공격한다.'}
  );
  const reopen=()=>api.launchStage({scopeId:'chat-resume',unified:{mode:'chat'}});
  const park=await reopen();
  assert.equal(park.session.place.name,'PARK');
  park.session.close?.();
  await sleep(250);
  messages.pop();
  const library=await reopen();
  const s=library.session;
  assert.equal(s.place.name,'도서관');
  assert.equal(s.unified.place.name,'도서관');
  assert.match(s.sceneSummary,/열쇠를 책상/);
  assert.match(s.unified.objective.text,/열쇠를 책상/);
  assert.ok(s.unified.objects.some(o=>o.name==='열쇠'));
  assert.ok(s.currentChoices.length);
  assert.doesNotMatch(JSON.stringify([s.currentChoices,s.sceneSummary,s.unified.ground]),/PARK|공원|몬스터가 공격/);
  assert.match(s.currentChoices.map(c=>c.text).join(' '),/열쇠/);
  assert.match(s.currentChoices.map(c=>c.text).join(' '),/도서관/);
  s.close?.();
  await sleep(250);
  const ending='세령이 궤도 관측소에 도착했다. 수신기에 미확인 신호가 들어온다.';
  let calls=0, request='';
  host.llmReply=(sys,body)=>{
    if(!sys.includes('최근 대화를 시간순으로 분석'))return null;
    calls++;
    request=JSON.stringify(body);
    const speaker=sys.match(/"speaker":"([^"]+)"/)[1];
    return JSON.stringify({speaker,location:'궤도 관측소',situation:'세령이 의문의 신호를 수신했다.',
      narration:speaker+'이 수신기를 가리킨다.',dialogue:'이 신호 들려?',
      choices:[{tactic:'observe',text:'수신기의 파형을 살핀다.'},{tactic:'probe',text:'신호가 언제부터 들렸는지 묻는다.'}]});
  };
  messages.push({role:'char',name:'세령',chatId:'c4',data:'<scene_header>2026.05.14 · 18:38 · PARK · 세령</scene_header>'+'지난 대화를 떠올렸다. '.repeat(50)+ending});
  const station=(await reopen()).session;
  await sleep(600);
  assert.equal(calls,1);
  assert.ok(request.includes(ending));
  assert.equal(station.place.name,'궤도 관측소');
  assert.equal(station.unified.place.name,station.place.name);
  assert.equal(station.rpg.scene.location,station.place.name);
  assert.equal(station.unified.objective.text,'세령이 의문의 신호를 수신했다.');
  const labels=station.currentChoices.map(c=>c.text).join(' ');
  assert.match(labels,/수신기의 파형/);
  assert.doesNotMatch(labels,/실행하며|강공|방어|아무도 안 보는/);
  let turnPrompt='';
  assert.equal(station.sceneLog[0].location,station.place.name);
  station.sceneProfiles={...station.sceneProfiles,[station.activeNpc]:{profile:'성격: 침착함. 말투: 짧은 반말.',lore:['관측소의 교신 담당자'] }};
  station.contextText='관측소의 교신 담당자\n관측소의 교신 담당자';
  host.llmReply=(sys,body)=>{
    if(!sys.includes('풀스크린 ADV'))return null;
    turnPrompt=body.messages.map(m=>m.content).join('\n');
    return JSON.stringify({speaker:station.activeNpc,narration:'파형의 한 지점에 손가락을 댄다.',dialogue:'여기, 주기가 짧아져.',
      choices:[{tactic:'probe',target:station.activeNpc,text:'주기가 바뀐 시각을 묻는다.'}]});
  };
  await station.selectTactic('observe','주기를 비교한다.');
  assert.match(turnPrompt,/수신기의 파형을 살핀다. 주기를 비교한다/);
  assert.match(turnPrompt,/이 신호 들려/);
  assert.match(turnPrompt,/침착함. 말투: 짧은 반말/);
  assert.match(turnPrompt,/직전 턴 확정 기록/);
  assert.equal(turnPrompt.split('관측소의 교신 담당자').length,2);
  assert.equal(turnPrompt.split('[JSON 형식').length,2);
  assert.ok(station.currentChoices.some(c=>c.text.includes('주기가 바뀐 시각')));
  let attempts=0, inputPrompt='';
  station.contextText='장기기억 전용 문단'.repeat(250);
  host.llmReply=(sys,body)=>{
    if(sys.includes('입력 분류기')){
      inputPrompt=body.messages.map(m=>m.content).join('\n');
      return JSON.stringify({tactic:'listen',target:station.activeNpc,label:'듣기'});
    }
    if(!sys.includes('풀스크린 ADV'))return null;
    attempts++;
    throw new Error('RisuAI 보조 모델 호출 시간 초과');
  };
  await station.submitFreeText('신호를 듣는다.');
  assert.match(inputPrompt,/궤도 관측소/);
  assert.match(inputPrompt,/주기가 짧아져/);
  assert.doesNotMatch(inputPrompt,/장기기억 전용 문단/);
  assert.equal(inputPrompt.split('[JSON 형식').length,2);
  assert.equal(attempts,1,'시간 초과 후 동일 연출을 중복 요청하지 않는다');
  assert.ok(station.currentChoices.length);
  station.close?.();
  host.llmReply=null;

  // 앱 카드의 '이어서 플레이'도 목표 입력 없이 대화 우선 장면을 연다.
  const libra = host.sandboxOf(CORE_NAME)?.LIBRA;
  const kernel = libra?._internal?.ExtensionKernel;
  assert.ok(kernel, 'extension kernel');
  const openedApp = await kernel.openUiApp('libra.game.weaver.v3', { scopeId: 'chat-app' });
  assert.ok(openedApp && openedApp.ok !== false, 'game weaver app opens');
  const doc = host.plugins.get('libra_game_weaver_v3').doc;
  const appShell = doc.body.children.find(node => String(node.className || '').includes('libra-ext-app-overlay'));
  assert.ok(appShell, 'app shell');
  const button = doc.createElement('button');
  button.setAttribute('data-ext-action', 'gw3-launch-unified');
  button.closest = sel => sel === '[data-ext-action]' ? button : null;
  await appShell.dispatch('click', { target: button });
  await waitFor(() => doc.body.children.some(node => String(node.className || '').includes('gw2-overlay')), 3000, 'chat stage from app');

  console.log('PASS chat stage save, resume, chat identity isolation, app entry and chat-first launch');
  process.exit(0);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
