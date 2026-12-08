import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceLevels,practiceLevelSpecs,practiceLevelOf,randomTopicSystemPrompt,feedbackSystemPrompt,topicThemesFor} from '../dist/practice.js';

test('practice: three difficulty tiers expose complete, distinct guidance', () => {
 assert.deepEqual(practiceLevels, ['starter', 'comfortable', 'challenging']);
 assert.equal(new Set(practiceLevels.map((level) => practiceLevelSpecs[level].label)).size, 3);
 for (const level of practiceLevels) {
  const spec = practiceLevelSpecs[level];
  for (const key of ['label', 'short', 'cefr', 'topic', 'question', 'followup', 'feedback', 'reply', 'hint', 'placeholder']) {
   assert.equal(typeof spec[key], 'string');
   assert.ok(spec[key].trim().length > 0, level + ' ' + key);
  }
 }
 assert.equal(practiceLevelOf('starter'), 'starter');
 assert.equal(practiceLevelOf('comfortable'), 'comfortable');
 assert.equal(practiceLevelOf('challenging'), 'challenging');
 assert.equal(practiceLevelOf('unknown'), 'starter');
});

test('practice: level-specific topic prompts change difficulty and require a follow-up question', () => {
 const starter = randomTopicSystemPrompt('starter', 'daily');
 const comfortable = randomTopicSystemPrompt('comfortable', 'work');
 const challenging = randomTopicSystemPrompt('challenging', 'work');
 assert.match(starter, /具体|短/);
 assert.match(comfortable, /理由|替代/);
 assert.match(challenging, /立场|权衡|协商|假设/);
 for (const prompt of [starter, comfortable, challenging]) {
  assert.match(prompt, /followup/);
  assert.match(prompt, /生成一个新鲜/);
  assert.match(prompt, /context/);
  assert.match(prompt, /不要只替换一个名词/);
 }
 assert.notEqual(starter, comfortable);
 assert.notEqual(comfortable, challenging);
});

test('practice: feedback prompts differ by level and force a real follow-up', () => {
 const starter = feedbackSystemPrompt('starter');
 const comfortable = feedbackSystemPrompt('comfortable');
 const challenging = feedbackSystemPrompt('challenging');
 for (const prompt of [starter, comfortable, challenging]) {
  assert.match(prompt, /reply/);
  assert.match(prompt, /suggestedFollowup/);
  assert.match(prompt, /不要泛泛/);
 }
 assert.match(challenging, /语气|论证|权衡/);
 assert.notEqual(starter, comfortable);
 assert.notEqual(comfortable, challenging);
});

test('practice: theme pools are level-aware and non-empty for daily and work', () => {
 for (const level of practiceLevels) {
  assert.ok(topicThemesFor(level, 'daily').length >= 4);
  assert.ok(topicThemesFor(level, 'work').length >= 4);
 }
 assert.notDeepEqual(topicThemesFor('starter', 'work'), topicThemesFor('challenging', 'work'));
 assert.ok(topicThemesFor('challenging', 'work').some((theme) => /冲突|风险|反对|边界/.test(theme)));
});
