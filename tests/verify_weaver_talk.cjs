'use strict';

// 평범한 대화: 판정·별도 호출 없음, 지난 일 전달, 장면 요약의 최근 변화 보존.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const src = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8').replaceAll('\r', '');
const from = src.indexOf('  const PLAIN_TALK_TACTICS =');
const to = src.indexOf('  const recentDialoguePromptBlock =', from);
assert.ok(from > 0 && to > from);
const { isPlainTalk, keepEnds, storyDigest } = new Function('textOf', 'strOr', 'ensureArray',
  src.slice(from, to) + 'return {isPlainTalk,keepEnds,storyDigest};')(
  v => String(v == null ? '' : v).trim(), (v, n) => String(v || '').trim().slice(0, n), v => Array.isArray(v) ? v : []);

const session = { chatFirst: true, unified: { objective: {}, facts: {} }, intimacy: {} };
assert.equal(isPlainTalk(session, { tactic: 'probe' }), true);
assert.equal(isPlainTalk(session, { tactic: 'strike' }), false);
assert.equal(isPlainTalk({ ...session, chatFirst: false }, { tactic: 'probe' }), false);
assert.equal(isPlainTalk({ ...session, unified: { objective: {}, facts: { hostile: true } } }, { tactic: 'probe' }), false);
assert.equal(isPlainTalk({ ...session, intimacy: { penetrated: true } }, { tactic: 'listen' }), false);

for(const tactic of ['inspect','plan','assist','camp','bargain','logic','regroup','deflect'])
  assert.equal(isPlainTalk(session,{tactic}),false,tactic);
for(const change of [{facts:{detected:true}},{activity:'explore'},{activity:'escape'},{objective:{kind:'hunt'}},{objective:{avoidDetection:true}}])
  assert.equal(isPlainTalk({...session,unified:{...session.unified,...change}},{tactic:'listen'}),false);
assert.equal(isPlainTalk(session,{tactic:'probe',control:{kind:'explore'}}),false);
assert.equal(isPlainTalk({...session,goalPlay:true},{tactic:'listen'}),false);
const continuation = new Function('textOf','strOr','ensureArray','STANCE_RULES',
  src.slice(src.indexOf('  const rowAfterLastPlaceMove ='),src.indexOf('  const writerContractFor =',src.indexOf('  const rowAfterLastPlaceMove =')))+
  src.slice(src.indexOf('  const continuationBlock ='),from)+'return continuationBlock;')(
  v=>String(v??''),v=>String(v??''),v=>v||[],{});
const moved={turn:3,place:{name:'공원'},lastPlaceTransition:{from:'집',to:'공원',turn:3},
  sceneLog:[{turn:2,location:'집',dialogue:'이전 질문'}]};
assert.equal(continuation(moved),'');
moved.turn=9;
moved.sceneLog.push({turn:8,location:'공원',speaker:'유나',dialogue:'어디로 갈까?'});
assert.match(continuation(moved),/어디로 갈까/);
assert.doesNotMatch(continuation(moved),/이전 질문/);
assert.equal(continuation(moved,{transition:'대상 변경'}),'');
const long = '처음 상황. ' + '가'.repeat(900) + ' 방금 옥상으로 옮겼다.';
assert.ok(keepEnds(long).length <= 700);
assert.match(keepEnds(long), /^처음 상황/);
assert.match(keepEnds(long), /방금 옥상으로 옮겼다\.$/);

const sceneLog = Array.from({ length: 60 }, (_, i) => ({ turn: i + 1, kind: 'turn', speaker: '보라', player: '질문 ' + (i + 1), dialogue: '대답 ' + (i + 1) }));
const digest = storyDigest({ sceneLog });
assert.match(digest, /질문 1 /);          // 시작 부분 유지
assert.match(digest, /질문 56 /);         // 최근 4턴 직전까지
assert.doesNotMatch(digest, /질문 57 /);  // 최근 4턴은 별도 기록이 전달
assert.ok(digest.length < 1800);
assert.equal(storyDigest({ sceneLog: sceneLog.slice(0, 4) }), '');

console.log('PASS plain talk rule, summary trimming, story digest');
