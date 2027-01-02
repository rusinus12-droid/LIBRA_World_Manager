'use strict';

// 이야기 목표: 근거 있는 달성만 인정하고, 되돌릴 수 있고, 마감은 근거가 있을 때만 지난다.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const src = fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'), 'utf8').replaceAll('\r', '');
const from = src.indexOf('  const questKey =');
const to = src.indexOf('  const recentDialoguePromptBlock =', from);
assert.ok(from > 0 && to > from);
const q = new Function('textOf', 'strOr', 'ensureArray',
  src.slice(from, to) + 'return {makeQuest,questSummary,questPromptBlock,applyQuestReport,undoQuestCondition};')(
  v => String(v == null ? '' : v).trim(), (v, n) => String(v || '').trim().slice(0, n), v => Array.isArray(v) ? v : []);

assert.equal(q.makeQuest('   '), null);
assert.equal(q.makeQuest('화해하기').conditions[0].text, '화해하기');
const quest = q.makeQuest('화해하기', ['1. 이유를 듣는다', '- 사과를 받아 준다', 'c', 'd', 'e'], '종이 치기 전');
assert.equal(quest.conditions.length, 4);
assert.equal(quest.conditions[0].text, '이유를 듣는다');
quest.conditions.length = 2;
assert.match(q.questPromptBlock(quest), /남은 조건 1[\s\S]*마감: 종이 치기 전/);

const out = { narration: '유민이 한숨을 쉬었다.', dialogue: '네가 연락을 안 해서 화났어.' };
// 글에 없는 근거, 너무 짧은 근거는 인정하지 않는다.
assert.equal(q.applyQuestReport(quest, { met: [{ id: 1, evidence: '다 용서할게.' }, { id: 2, evidence: '유민' }] }, out, 1).length, 0);
assert.equal(q.applyQuestReport(quest, { met: [{ id: 1, evidence: '네가 연락을 안 해서 화났어' }] }, out, 2).length, 1);
assert.equal(quest.status, 'active');
assert.equal(q.applyQuestReport(quest, { met: [], expired: { evidence: '' } }, out, 3).length, 0);
assert.equal(quest.status, 'active');
q.applyQuestReport(quest, { met: [{ id: 2, evidence: '알았어, 사과 받을게.' }] }, { dialogue: '알았어, 사과 받을게.' }, 4);
assert.equal(quest.status, 'done');
assert.match(q.questPromptBlock(quest), /지난 목표/);
assert.equal(q.undoQuestCondition(quest, 2), true);
assert.equal(quest.status, 'active');
q.applyQuestReport(quest, { expired: { evidence: '수업 종이 울렸다.' } }, { narration: '수업 종이 울렸다.' }, 5);
assert.equal(quest.status, 'missed');
assert.match(q.questSummary(quest), /놓침[\s\S]*이룸: 이유를 듣는다[\s\S]*못 이룸: 사과를 받아 준다/);

console.log('PASS story goal evidence, undo, deadline and summary');

for(const [dialogue,evidence,speaker,expected] of [
  ['사과를 받아줄 수 없어','사과를 받아','유민',false],
  ['사과를 받아줄 수 없어','사과를 받아줄 수 없어','유민',false],
  ['네가 사과하면 받아줄게','네가 사과하면 받아줄게','유민',false],
  ['좋아!','좋아!','보라',false],['좋아!','좋아!','유민',true]
]){
  const test=q.makeQuest('유민과 화해하기',['사과를 받아준다']);
  q.applyQuestReport(test,{met:[{id:1,evidence}]},{dialogue,speaker,cast:['유민','보라']},1);
  assert.equal(test.conditions[0].done,expected,dialogue);
}
