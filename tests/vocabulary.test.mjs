import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {parseWordList,queueFor,reviewWord,validateVocabSettings,normaliseVocabWord,defaultVocabSettings} from '../dist/vocabulary.js';
import {logicalDay} from '../dist/reading.js';
import {VocabStore} from '../dist/vocab-store.js';

test('vocabulary: word-list parsing accepts common delimiters and skips bad or duplicate lines', () => {
 const parsed = parseWordList('# comment\ndeadline\t截止时间\ncolleague,同事\nschedule | 日程\n\ndeadline\t重复\ninvalid-line\n');
 assert.equal(parsed.entries.length, 3);
 assert.equal(parsed.entries[0].word, 'deadline');
 assert.equal(parsed.entries[1].meaningZh, '同事');
 assert.ok(parsed.skipped >= 2);
});

test('vocabulary: SRS advances, forgets and schedules within bounds', () => {
 const word = normaliseVocabWord({word: 'deadline', meaningZh: '截止时间'}, 'manual', 1000);
 assert.equal(word.stage, 0);assert.equal(word.reviews, 0);
 const good = reviewWord(word, 'good', 1000);
 assert.equal(good.stage, 1);assert.ok(good.due > 1000 + 20 * 3600 * 1000);
 const good2 = reviewWord(good, 'good', 2000);
 assert.equal(good2.stage, 2);
 const hard = reviewWord(good2, 'hard', 3000);
 assert.equal(hard.stage, 1);
 const forgot = reviewWord(hard, 'forgot', 4000);
 assert.equal(forgot.stage, 0);assert.equal(forgot.lapses, 1);assert.ok(forgot.due <= 4000 + 11 * 60 * 1000);
 for (let index = 0; index < 8; index++) {const next = reviewWord(word, 'good', 5000 + index);assert.ok(next.stage <= 5);}
});

test('vocabulary: queue respects daily new and review limits', () => {
 const settings = {...defaultVocabSettings, newPerDay: 2, reviewsPerDay: 1};
 const words = Array.from({length: 4}, (_, index) => normaliseVocabWord({word: 'word' + index, meaningZh: '释义' + index}, 'manual', 1000 + index));
 const now = 10 * 86400000;
 const first = queueFor(words, settings, {day: logicalDay(now), reviews: 0, newLearned: 0, enriched: 0}, now);
 assert.equal(first.items.length, 2);
 assert.equal(first.counts.total, 4);
 assert.equal(first.counts.due, 0);
 assert.equal(first.counts.newAvailable, 2);
 const reviewed = reviewWord(words[0], 'good', now);
 const dueWord = {...reviewed, due: now - 1};
 const second = queueFor([dueWord, ...words.slice(1)], settings, {day: logicalDay(now), reviews: 0, newLearned: 2, enriched: 0}, now);
 assert.equal(second.items.length, 1);
 assert.equal(second.isNew[0], false);
});

test('vocabulary: settings are bounded and malformed words are rejected', () => {
 const settings = validateVocabSettings({newPerDay: 999, reviewsPerDay: -1, ai: {enrich: false, enrichPerDay: 900}, modes: ['recognition', 'invalid']});
 assert.equal(settings.newPerDay, 10);assert.equal(settings.reviewsPerDay, 30);assert.equal(settings.ai.enrich, false);assert.deepEqual(settings.modes, ['recognition']);
 assert.throws(() => normaliseVocabWord({word: '', meaningZh: 'x'}));
 assert.throws(() => normaliseVocabWord({word: 'test', meaningZh: ''}));
 assert.equal(normaliseVocabWord({word: 'test', meaningZh: '测试'}).word, 'test');
});

test('vocabulary: store persists words, deduplicates import and updates SRS/usage', async () => {
 const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'eb-vocab-'));
 try {
  const store = new VocabStore(directory);await store.init();
  const added = await store.add({word: 'deadline', meaningZh: '截止时间'}, 'manual');
  assert.equal(added.duplicate, false);
  const duplicate = await store.add({word: 'Deadline', meaningZh: '截止日期'}, 'manual');
  assert.equal(duplicate.duplicate, true);assert.equal(store.state().words.length, 1);
  const imported = await store.importText('colleague\t同事\nschedule | 日程\ndeadline\t重复', 'import');
  assert.equal(imported.added, 2);assert.equal(imported.duplicates, 1);
  const queue = store.queue();
  assert.equal(queue.items.length, 3);
  const first = queue.items[0];const graded = await store.review(first.id, 'good');
  assert.equal(graded.word.reviews, 1);assert.equal(graded.usage.newLearned, 1);
  const settings = await store.updateSettings({newPerDay: 3});
  assert.equal(settings.newPerDay, 3);
  const reopened = new VocabStore(directory);await reopened.init();
  assert.equal(reopened.state().words.length, 3);
  assert.equal(await reopened.remove(first.id), true);
  assert.equal(reopened.state().words.length, 2);
 } finally {await fs.rm(directory, {recursive: true, force: true});}
});
test('complete wordbooks import beyond the former 5000-entry limit and accept JSON exports',async()=>{
 const input=Array.from({length:5100},(_,i)=>'term'+i+' | 词义'+i).join('\n');
 const parsed=parseWordList(input);
 assert.equal(parsed.entries.length,5100);
 assert.equal(parsed.entries.at(-1).word,'term5099');
 const json=parseWordList(JSON.stringify({words:[{word:'deadline',meaningZh:'截止时间',example:'The deadline is Friday.'}]}));
 assert.equal(json.entries[0].example,'The deadline is Friday.');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'english-whole-book-'));
 try {
  const store=new VocabStore(dir);await store.init();
  assert.equal((await store.importText(input,'import','长词书')).added,5100);
  const restored=new VocabStore(dir);await restored.init();
  assert.equal(restored.words().length,5100);
  assert.deepEqual(restored.words().at(-1).tags,['长词书']);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});
