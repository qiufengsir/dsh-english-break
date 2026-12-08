import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {initial,validate} from '../dist/core.js';
import {normaliseImportedParagraphs,estimateLevel,wordCountOf,lengthSpec,budgetLimit,logicalDay,normaliseArticle,validateArticle,validateQuiz,validateSentenceExplanation,validateWordExplanation,articleFromModel,splitSentences,translationHash,translationFromRows,translationParagraphFromModel,translationTextFromModel,validateTranslationCache} from '../dist/reading.js';
import {LIBRARY_TRANSLATIONS} from '../dist/library-translations.js';
import {ReadingStore} from '../dist/reading-store.js';

const sampleArticle={version:1,id:'read-test',title:'Test Article',kind:'daily',level:'A2',wordCount:45,paragraphs:['Tom goes to the office every morning. He makes a short list of things to do.','Then he answers emails and talks to his team. At noon he takes a short walk outside.'],source:{type:'imported'},createdAt:1760000000000};
const sampleQuiz={version:1,articleId:'read-test',generatedAt:1760000000000,source:'ai',questions:[
 {id:'q1',type:'main',prompt:'主旨是什么？',options:['A','B','C','D'],answerIndex:0,evidenceParagraph:0,explanation:'解析一'},
 {id:'q2',type:'detail',prompt:'细节是什么？',options:['A','B','C','D'],answerIndex:1,evidenceParagraph:1,explanation:'解析二'},
 {id:'q3',type:'vocab',prompt:'词义是什么？',options:['A','B','C','D'],answerIndex:2,evidenceParagraph:0,explanation:'解析三'}
]};

test('reading: plain-text import keeps paragraphs and rejects bad sizes',()=>{
 const {paragraphs,words}=normaliseImportedParagraphs('First paragraph about work and a busy morning in the office.\n\nSecond paragraph about a short walk outside the office today after lunch.');
 assert.equal(paragraphs.length,2);assert(words>8);assert.equal(wordCountOf(paragraphs),words);
 assert.throws(()=>normaliseImportedParagraphs('too short'),/太短/);
 assert.throws(()=>normaliseImportedParagraphs('word '.repeat(4001)),/不能超过/);
 const cleaned=normaliseImportedParagraphs('Hello world, this is a clean paragraph for reading practice today, with enough words to pass all the import limits.');
 assert.ok(!cleaned.paragraphs[0].includes('\u0000'));
});
test('reading: level and length helpers are bounded',()=>{
 assert.equal(estimateLevel(['The cat sat on the mat. The dog ran.']),'A2');
 assert.equal(estimateLevel(['Consequently, the extraordinarily complicated organizational restructuring inevitably necessitates additional consideration.']),'B2');
 assert.equal(estimateLevel(['Although the restructuring was announced as a routine adjustment, several departments found the new reporting lines difficult to navigate, and managers spent weeks clarifying responsibilities that had previously been implicit.']),'C1');
 assert.equal(estimateLevel(['The epistemological underpinnings of contemporary institutional analysis are frequently contested, and scholars consequently remain skeptical of overarching theoretical frameworks that purport to explain organizational behavior comprehensively across divergent cultural contexts.']),'C2');
 assert.deepEqual(lengthSpec('short').paragraphs,[2,3]);
 assert.equal(budgetLimit({level:'auto',length:'short',topics:[],dailyGoal:{articles:1,minutes:5},ai:{article:true,quiz:true,explain:true,translate:true},budgets:{articlesPerDay:2,quizzesPerDay:4,explainsPerDay:40,translationsPerDay:20}},'explain'),40);
 assert.match(logicalDay(),/^\d{4}-\d{2}-\d{2}$/);
 const defaults=initial().settings.reading;
 assert.equal(defaults.ai.translate,true);
 assert.equal(defaults.budgets.translationsPerDay,20);
 assert.equal(budgetLimit({...defaults,budgets:{...defaults.budgets,translationsPerDay:5}},'translation'),5);
});
test('reading: article validation accepts model JSON and rejects incomplete data',()=>{
 const article=normaliseArticle({title:'A Small Win',kind:'daily',level:'A2',paragraphs:['Tom works in a small office near the river. Every morning he makes a list of three things he wants to finish.','His first task is to answer an email from a customer. The customer is not happy, and Tom is not sure what to say.','At the end of the day Tom looks at his list again. Two tasks are done and one can wait until tomorrow.']});
 assert.equal(article.kind,'daily');assert.equal(article.level,'A2');assert.ok(article.wordCount>=40);
 assert.ok(validateArticle({...sampleArticle,wordCount:wordCountOf(sampleArticle.paragraphs)}));
 assert.throws(()=>normaliseArticle({title:'x',paragraphs:[]}),/文章缺少正文/);
 assert.throws(()=>validateArticle({...sampleArticle,paragraphs:[]}),/段落/);
 const generated=articleFromModel(JSON.stringify({title:'Generated',paragraphs:['One short paragraph for the generated reading practice text, describing a quiet morning in a small town near the river.','Another short paragraph for the generated reading practice text, with a friendly conversation and a short walk before work begins today.']}),{id:'read-gen',kind:'culture',level:'B1',source:{type:'generated'}});
 assert.equal(generated.kind,'culture');assert.equal(generated.source.type,'generated');
});
test('reading: quiz and explanation validation enforce structure',()=>{
 assert.ok(validateQuiz(structuredClone(sampleQuiz),sampleArticle));
 assert.throws(()=>validateQuiz({...structuredClone(sampleQuiz),questions:[{...sampleQuiz.questions[0],options:['A','A','B','C']}]},sampleArticle),/4 个不同选项/);
 assert.throws(()=>validateQuiz({...structuredClone(sampleQuiz),questions:[{...sampleQuiz.questions[1],type:'detail'},{...sampleQuiz.questions[2],type:'vocab'}]},sampleArticle),/3–5|主旨/);
 assert.throws(()=>validateQuiz({...structuredClone(sampleQuiz),questions:[{...sampleQuiz.questions[0],evidenceParagraph:9}]},sampleArticle),/依据段落/);
 assert.deepEqual(validateSentenceExplanation('{"translation":"译文","structure":"结构","notes":["要点"]}'),{translation:'译文',structure:'结构',notes:['要点']});
 assert.equal(validateWordExplanation('{"meaningZh":"词义","partOfSpeech":"n."}','test').meaningZh,'词义');
 assert.throws(()=>validateWordExplanation('{}','test'),/词义/);
});
test('reading: built-in library seeds twelve articles with valid hand-written quizzes',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'eb-reading-'));
 try{
  const store=new ReadingStore(dir);await store.init();
  const articles=store.list();assert.equal(articles.length,12);assert.ok(articles.every(article=>article.source.type==='builtin'&&article.hasQuiz));
  for(const meta of articles){
   const article=await store.getArticle(meta.id);assert.ok(article);assert.equal(article.id,meta.id);
   const quiz=await store.getQuiz(meta.id);assert.ok(quiz);assert.equal(quiz.questions.length,3);assert.ok(quiz.questions.some(question=>question.type==='main'));
   assert.ok(quiz.questions.every(question=>question.evidenceParagraph>=0&&question.evidenceParagraph<article.paragraphs.length));
  }
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('reading: imported articles are idempotent, progress additive, stats counted once',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'eb-reading-'));
 try{
  const store=new ReadingStore(dir);await store.init();
  const text='Tom works in a small office near the river. Every morning he makes a list of three things he wants to finish.\n\nHis first task is to answer an email from a customer. The customer is not happy, and Tom writes a short, kind reply.\n\nAt the end of the day two tasks are done and one can wait until tomorrow. It was a small win, but it felt good.';
  const first=await store.importArticle({text,requestId:'req-1'});
  const second=await store.importArticle({text,requestId:'req-1'});
  assert.equal(first.id,second.id,'same requestId must not duplicate the article');
  assert.equal(store.list().length,13);
  await store.updateProgress(first.id,{status:'reading',percent:0.3,lastParagraph:1,elapsedMs:30000});
  let state=await store.updateProgress(first.id,{status:'done',percent:1,elapsedMs:90000});
  assert.equal(state.stats.wordsRead,first.wordCount);assert.equal(state.stats.minutes,2);assert.equal(state.items[first.id].status,'done');
  state=await store.updateProgress(first.id,{status:'done',percent:1});
  assert.equal(state.stats.wordsRead,first.wordCount,'repeated done must not double-count');
  await store.recordQuiz(first.id,2,3);
  assert.equal(store.stats().quizTotal,3);assert.equal(store.stats().quizCorrect,2);
  const usageBefore=store.usage();await store.recordUsage('article');await store.recordUsage('explain');
  assert.equal(store.usage().articles,usageBefore.articles+1);assert.equal(store.usage().explains,usageBefore.explains+1);
  await store.saveExplanation(first.id,'word','win|1',{word:'win',meaningZh:'胜利'});
  assert.equal((await store.explanations(first.id)).word['win|1'].meaningZh,'胜利');
  assert.equal(await store.getQuiz(first.id),null);
  assert.equal(await store.deleteArticle(first.id),true);assert.equal(store.list().length,12);
  assert.equal(await store.getArticle(first.id),null);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('reading: generated articles and quizzes round-trip through the store',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'eb-reading-'));
 try{
  const store=new ReadingStore(dir);await store.init();
  const article=articleFromModel(JSON.stringify({title:'A New Story',paragraphs:['First paragraph of the generated story for reading practice in a quiet town near the river, where people like to walk in the morning.','Second paragraph of the generated story for reading practice, with a short walk and a friendly conversation before work begins today.']}),{id:'read-generated',kind:'general',level:'B1',source:{type:'generated'}});
  await store.addGeneratedArticle(article);assert.equal(store.list().length,13);
  const quiz=validateQuiz(sampleQuiz,article);await store.saveQuiz({...quiz,articleId:article.id});
  assert.ok(store.hasQuiz(article.id));const read=await store.getQuiz(article.id);assert.equal(read.questions.length,3);
  assert.equal(await store.deleteArticle(article.id),true);assert.equal(store.hasQuiz(article.id),false);
  assert.equal(await store.deleteArticle('builtin-01'),false,'built-in articles cannot be deleted');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('reading: word cards extend the practice state while expression cards stay compatible',()=>{
 const state=initial();
 state.cards.push({kind:'word',id:'word-1',word:'deadline',meaningZh:'截止时间',context:'The deadline is today.',articleId:'read-1',articleTitle:'A Small Win',paragraphIndex:0,original:'The deadline is today.',expression:'deadline',note:'截止时间',due:1,stage:0,created:1});
 assert.doesNotThrow(()=>validate(structuredClone(state)));
 const bad=initial();bad.cards.push({kind:'word',id:'word-2',word:'x',meaningZh:'',context:'c',articleId:'r',original:'',expression:'x',note:'',due:1,stage:0,created:1});
 assert.throws(()=>validate(bad),/生词卡格式无效/);
});

test('reading: builtin translations align with the sentence splitter', async () => {
 const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'eb-translate-'));
 const store = new ReadingStore(directory); await store.init();
 assert.equal(Object.keys(LIBRARY_TRANSLATIONS).length, 12);
 let sentences = 0;
 for (const meta of store.list().filter((item) => item.source.type === 'builtin')) {
  const article = await store.getArticle(meta.id);
  const cache = translationFromRows(article, LIBRARY_TRANSLATIONS[meta.id]);
  assert.equal(cache.paragraphs.length, article.paragraphs.length);
  for (let paragraphIndex = 0; paragraphIndex < article.paragraphs.length; paragraphIndex++) {
   const expected = splitSentences(article.paragraphs[paragraphIndex]).length;
   assert.equal(cache.paragraphs[paragraphIndex].length, expected, meta.id + ' paragraph ' + paragraphIndex);
   sentences += expected;
  }
  assert.ok(validateTranslationCache(cache, article));
 }
 assert.equal(sentences, 164);
});

test('reading: translation parsing, hashing and cache validation are bounded', async () => {
 const sentences = splitSentences(sampleArticle.paragraphs[0]);
 const parsed = translationParagraphFromModel(JSON.stringify({translations: sentences.map((_, index) => '译文' + index)}), sentences);
 assert.deepEqual(parsed.map((item) => item.zh), sentences.map((_, index) => '译文' + index));
 assert.throws(() => translationParagraphFromModel(JSON.stringify({translations: ['只有一条']}), sentences), /译文数量/);
 assert.equal(translationTextFromModel('{"translation":"选中译文"}'), '选中译文');
 assert.equal(translationHash('same text'), translationHash('same text'));
 assert.notEqual(translationHash('same text'), translationHash('other text'));
 const rows = sampleArticle.paragraphs.map((paragraph) => splitSentences(paragraph).map(() => '译文'));
 const cache = translationFromRows(sampleArticle, rows);
 assert.ok(validateTranslationCache(cache, sampleArticle));
 assert.equal(validateTranslationCache({...cache, paragraphs: []}, sampleArticle), null);
 const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'eb-translate-'));
 const store = new ReadingStore(directory); await store.init();
 await store.importArticle({text: sampleArticle.paragraphs.join('\n\n'), requestId: 'translate-test'});
 const usageBefore = store.usage().translations;
 await store.recordUsage('translation');
 assert.equal(store.usage().translations, usageBefore + 1);
});
test('archive survives restart and new imports, and rereading preserves completion',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'english-archive-'));
 try {
  const store=new ReadingStore(directory);await store.init();
  const builtin=store.list()[0];
  await store.updateProgress(builtin.id,{status:'done',percent:1});
  const reread=await store.updateProgress(builtin.id,{status:'reading',percent:0.2});
  assert.equal(reread.items[builtin.id].status,'done');
  await store.setArchived([builtin.id],true);
  await store.importArticle({text:'The team planned a short meeting on Friday. They wanted to discuss the next step together and agree on a date for the next review.'});
  const restored=new ReadingStore(directory);await restored.init();
  assert.deepEqual(restored.archivedIds(),[builtin.id]);
  assert.equal(restored.progress().items[builtin.id].status,'done');
  assert.equal((await restored.getArticle(builtin.id)).id,builtin.id);
  await assert.rejects(restored.setArchived(['missing'],true),/文库已更新/);
  assert.deepEqual(await restored.setArchived([builtin.id],false),[]);
 } finally {await fs.rm(directory,{recursive:true,force:true});}
});
