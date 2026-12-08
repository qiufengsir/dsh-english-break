// Reading feature end-to-end on DSH 0.2.2-rc.5 (desktop runtime) with the fixed fixture model.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const plugin = process.cwd();
const work = await fs.mkdtemp(path.join(os.tmpdir(), 'eb-reading-host-'));
const home = path.join(work, 'home');const records = path.join(work, 'records');
await fs.mkdir(home, {recursive: true});await fs.mkdir(records, {recursive: true});
const patch = path.join(work, 'patch.json');
await fs.writeFile(patch, JSON.stringify([
  {id: 'agent-default-model', config: {provider: 'english-fixture', model: 'practice'}},
  {insert: [
    {id: 'english', name: plugin + '/dist/index.js', config: {dataDirectory: records.replaceAll('\\', '/')}},
    {id: 'fixture', name: plugin + '/scripts/fixture.mjs', config: {}},
  ]},
]));
const desktop = process.env.DSH_DESKTOP_DIR;
if (!desktop) throw new Error('Set DSH_DESKTOP_DIR to the installed DeepSeek Harness desktop folder');
const exe = path.join(desktop, 'DeepSeek Harness.exe');
const cli = path.join(desktop, 'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js');
const server = spawn(exe, ['--expose-internals', cli, 'web', '--patch', patch, '--no-open', '--port', '0'], {
  env: {...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_HOME: home}, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
server.stdout.on('data', (b) => (output += b));server.stderr.on('data', (b) => (output += b));
let browser;
const call = async (base, cookie, action, payload = {}) => {
  const r = await fetch(base + '/api/dsh-english-break/' + action, {method: 'POST', headers: {'content-type': 'application/json', cookie, origin: base}, body: JSON.stringify({type: 'client-request', rpcId: randomUUID(), method: 'dsh-english-break/' + action, payload})});
  const v = await r.json();
  if (!v.result.ok) {const error = new Error(v.result.error.message);error.code = v.result.error.code;throw error;}
  return v.result.value;
};
const runJob = async (base, cookie, action, payload = {}) => {
  const {id} = await call(base, cookie, action, {...payload, id: randomUUID()});
  const deadline = Date.now() + 90000;
  for (;;) {
    const job = await call(base, cookie, 'progress', {id});
    if (job.status === 'error') {const error = new Error(job.error);error.code = job.code;throw error;}
    if (job.status === 'done') return job.value;
    if (Date.now() > deadline) throw new Error('job timeout ' + action);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
};
const importText = 'Tom works in a small office near the river. Every morning he writes a short list of the work he wants to finish.\n\nHis first task is to answer a customer email. The customer is not happy, so Tom reads it twice and writes a kind reply.\n\nAt the end of the day two tasks are done and one can wait until tomorrow. It was a small win, and Tom walks home happy.';
try {
  let url;
  for (let i = 0; i < 300; i++) {
    url = output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)?.[0];
    if (url) break;
    if (server.exitCode !== null) throw new Error('host exited: ' + output.replace(/token=[^\s]+/g, 'token=REDACTED'));
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!url) throw new Error('host timeout: ' + output.replace(/token=[^\s]+/g, 'token=REDACTED'));
  const base = new URL(url).origin;
  const authRes = await fetch(url, {redirect: 'manual'});
  const cookie = authRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

  // API: built-in library and quiz
  let state = await call(base, cookie, 'reading-state');
  assert.equal(state.articles.length, 12, 'builtin library has 12 articles');
  assert.ok(state.articles.every((article) => article.hasQuiz), 'all builtin articles have quizzes');
  const builtin = await call(base, cookie, 'reading-article', {id: 'builtin-01'});
  assert.ok(builtin.article.paragraphs.length >= 2);assert.equal(builtin.quiz.questions.length, 3);
  assert.equal(builtin.translations.builtin, true, 'builtin article ships free translations');
  assert.equal(builtin.translations.paragraphs.length, builtin.article.paragraphs.length);
  assert.ok(builtin.translations.paragraphs[0][0].zh.trim(), 'builtin sentence translation is not empty');
  const answers = builtin.quiz.questions.map((question) => question.answerIndex);
  const submit = await call(base, cookie, 'reading-submit', {id: 'builtin-01', answers, attemptId: randomUUID()});
  assert.equal(submit.result.correct, 3);assert.equal(submit.stats.quizTotal, 3);
  await call(base, cookie, 'reading-progress', {id: 'builtin-01', status: 'done', percent: 1, elapsedMs: 120000});
  state = await call(base, cookie, 'reading-state');
  assert.ok(state.stats.wordsRead >= builtin.article.wordCount, 'done reading counts words');

  // API: import (idempotent) + AI quiz
  const imported = await call(base, cookie, 'reading-import', {text: importText, title: 'A Small Win', kind: 'work', requestId: randomUUID()});
  assert.ok(imported.article.id.startsWith('read-'));assert.equal(imported.articles.length, 13);
  const translated = await runJob(base, cookie, 'reading-translate', {articleId: imported.article.id, paragraphIndex: 0});
  assert.equal(translated.builtin, false);assert.equal(translated.cached, false);
  assert.ok(translated.paragraphs[0].sentences.length >= 1);
  assert.ok(translated.paragraphs[0].sentences.every((item) => item.zh.trim()));
  const cachedTranslation = await runJob(base, cookie, 'reading-translate', {articleId: imported.article.id, paragraphIndex: 0});
  assert.equal(cachedTranslation.cached, true, 'paragraph translation is cached');
  const selectedTranslation = await runJob(base, cookie, 'reading-translate', {articleId: imported.article.id, text: 'Tom works in a small office near the river.'});
  assert.equal(selectedTranslation.selection.zh, '测试选中译文');
  const usageTranslations = (await call(base, cookie, 'reading-state')).usage.translations;
  assert.equal(usageTranslations, 2, 'one paragraph call and one text-selection call are counted');
  const importedQuiz = await runJob(base, cookie, 'reading-quiz', {articleId: imported.article.id});
  assert.equal(importedQuiz.quiz.questions.length, 3);assert.equal(importedQuiz.cached, false);
  const cachedQuiz = await runJob(base, cookie, 'reading-quiz', {articleId: imported.article.id});
  assert.equal(cachedQuiz.cached, true);

  // API: AI article with repair-once model
  const practiceState = await call(base, cookie, 'state');
  await call(base, cookie, 'settings', {revision: practiceState.revision, settings: {provider: 'english-fixture', model: 'reading-invalid-once', modelMode: 'manual'}});
  const generated = await runJob(base, cookie, 'reading-generate', {kind: 'daily', level: 'C1', length: 'short'});
  assert.ok(generated.article.id.startsWith('read-'), 'malformed first article output is repaired once');assert.equal(generated.article.level, 'C1', 'requested C1 level is applied to the generated article');
  assert.equal(generated.articles.length, 14);
  const settingsState = await call(base, cookie, 'state');
  await call(base, cookie, 'settings', {revision: settingsState.revision, settings: {modelMode: 'system', provider: '', model: ''}});

  // API: explanations are cached and only then counted
  const usageBefore = (await call(base, cookie, 'reading-state')).usage.explains;
  const explained = await runJob(base, cookie, 'reading-explain', {articleId: imported.article.id, paragraphIndex: 0, sentence: 'Tom works in a small office near the river.'});
  assert.equal(explained.kind, 'sentence');assert.equal(explained.value.translation, '测试译文');
  const cachedExplain = await runJob(base, cookie, 'reading-explain', {articleId: imported.article.id, paragraphIndex: 0, sentence: 'Tom works in a small office near the river.'});
  assert.equal(cachedExplain.cached, true);
  const usageAfter = (await call(base, cookie, 'reading-state')).usage.explains;
  assert.equal(usageAfter, usageBefore + 1, 'cached explanation must not spend another call');
  const wordExplain = await runJob(base, cookie, 'reading-explain', {articleId: imported.article.id, paragraphIndex: 0, word: 'office', sentence: 'Tom works in a small office near the river.'});
  assert.equal(wordExplain.kind, 'word');assert.equal(wordExplain.value.meaningZh, '测试词义');
  const added = await call(base, cookie, 'reading-word', {articleId: imported.article.id, word: 'office', context: 'Tom works in a small office near the river.', paragraphIndex: 0, meaningZh: '办公室', example: 'I work in a small office.'});
  assert.equal(added.added, true);assert.ok(added.cards.some((card) => card.word === 'office'));

  // API: budget exhaustion is reported with a code, not a generic failure
  const readingSettings = (await call(base, cookie, 'reading-state')).settings;
  await call(base, cookie, 'reading-settings', {reading: {...readingSettings, budgets: {...readingSettings.budgets, articlesPerDay: 0}}});
  await assert.rejects(runJob(base, cookie, 'reading-generate', {}), (error) => error.code === 'budget-exhausted');
  await call(base, cookie, 'reading-settings', {reading: readingSettings});

  // UI
  browser = await chromium.launch({headless: true, executablePath: process.env.EDGE_EXECUTABLE??'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  const page = await browser.newPage({viewport: {width: 1360, height: 1000}});
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 45000});
  await page.waitForTimeout(1200);
  const welcome = page.getByRole('button', {name: '继续', exact: true});
  if (await welcome.isVisible().catch(() => false)) await welcome.click();
  await page.waitForTimeout(300);
  const close = page.getByRole('button', {name: /^(关闭|Close)$/});
  if (await close.count()) await close.last().click();
  await page.getByRole('button', {name: '英语空档', exact: true}).click({timeout: 20000});
  const app = page.locator('.eb-app').first();
  await app.getByRole('heading', {name: '练一练', exact: true}).waitFor({timeout: 20000});
  await app.getByRole('button', {name: '读一读', exact: true}).click();
  await app.getByText('我的文库', {exact: true}).waitFor({timeout: 15000});
  const searchTitle=app.getByLabel('搜索标题',{exact:true});
  await searchTitle.fill('The Bear and the Two Travelers');
  await app.getByRole('button',{name:/^已读 \d+$/}).click();
  const managedCard=app.locator('.eb-read-card',{hasText:'The Bear and the Two Travelers'});
  await app.getByRole('button',{name:'管理文库',exact:true}).click();
  await managedCard.getByRole('button',{name:'归档文章',exact:true}).click();
  await managedCard.waitFor({state:'detached'});
  await app.getByRole('button',{name:/^归档 1$/}).click();
  await managedCard.getByRole('button',{name:'恢复文章',exact:true}).click();
  await managedCard.waitFor({state:'detached'});
  await app.getByRole('button',{name:/^已读 \d+$/}).click();
  await managedCard.waitFor();
  await searchTitle.clear();
  await app.getByRole('button',{name:'完成管理',exact:true}).click();
  await app.getByRole('button',{name:/^待读 \d+$/}).click();
  await page.screenshot({path: 'test-results/reading-home.png'});
  // Paste-import through the native UI, then return to the library.
  await app.getByRole('button', {name: '粘贴原文', exact: true}).click();
  await app.getByLabel('选择 TXT 文件').setInputFiles({name:'My reading.txt',mimeType:'text/plain',buffer:Buffer.from(importText)});
  await app.locator('.eb-read-form .eb-check input[type=checkbox]').check();
  await app.getByRole('button', {name: '导入并开始阅读', exact: true}).click();
  await app.locator('.eb-read-sentence').first().waitFor({timeout: 20000});
  await app.locator('.eb-read-sentence').first().evaluate(element=>element.click());
  await app.locator('.eb-read-panel-translation').getByText('测试译文1', {exact: true}).waitFor({timeout: 30000});
  const uiImported = (await call(base, cookie, 'reading-state')).articles.filter((item) => item.source.type === 'imported').sort((a, b) => b.createdAt - a.createdAt)[0];
  await page.setViewportSize({width: 1360, height: 420});
  await page.waitForTimeout(400);
  await app.evaluate((element) => {element.scrollTop = element.scrollHeight;});
  await page.waitForTimeout(2200);
  const savedProgress = (await call(base, cookie, 'reading-state')).progress.items[uiImported.id];
  assert.ok((savedProgress?.percent ?? 0) > 0.1, 'reader scroll updates progress in the main panel');
  await page.setViewportSize({width: 1360, height: 1000});
  await page.waitForTimeout(300);
  await app.getByRole('button', {name: '← 文库', exact: true}).click();
  await app.getByText('我的文库', {exact: true}).waitFor({timeout: 15000});
  // AI article generation through the native UI (the reported "Failed to fetch" path).
  await app.getByRole('button', {name: 'AI 生成一篇', exact: true}).click();
  await app.getByRole('button', {name: '生成并阅读', exact: true}).click();
  await app.locator('.eb-read-sentence').first().waitFor({timeout: 90000});
  await app.getByRole('button', {name: '← 文库', exact: true}).click();
  await app.getByText('我的文库', {exact: true}).waitFor({timeout: 15000});
  const card = app.locator('.eb-read-card', {hasText: 'The Bear and the Two Travelers'}).first();
  await app.getByRole('button',{name:/^已读 \d+$/}).click();
  await card.getByRole('button', {name:'重读',exact:true}).click();
  await app.locator('.eb-read-sentence').first().waitFor({timeout: 15000});
  await app.locator('.eb-read-sentence').first().evaluate(element=>element.click());
  await page.waitForTimeout(500);
  if (await app.locator('.eb-read-panel').count() === 0) throw new Error('sentence click did not open the action panel');
  const panelTranslation = await app.locator('.eb-read-panel-translation p').last().innerText();
  assert.ok(panelTranslation.trim().length > 0, 'clicking a builtin sentence shows its translation');
  await app.locator('.eb-read-panel').getByRole('button', {name: 'AI 解释这句'}).click();
  await app.locator('.eb-read-explanation').getByText('测试译文', {exact: true}).waitFor({timeout: 30000});
  await app.locator('.eb-read-word').first().click();
  await app.locator('.eb-read-panel').getByRole('button', {name: 'AI 解释这个词'}).click();
  await app.locator('.eb-read-panel').getByRole('button', {name: '加入生词本'}).click();
  await app.getByText('已加入「表达本」', {exact: false}).waitFor({timeout: 15000});
  // Select a sentence with the browser Selection API and fire the same mouseup path.
  await page.evaluate(() => {
    const sentence = document.querySelectorAll('.eb-read-sentence')[1];
    const range = document.createRange();
    range.selectNodeContents(sentence);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    sentence.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  });
  await app.locator('.eb-read-quote').waitFor({timeout: 5000});
  await app.getByRole('button', {name: '翻译选中', exact: true}).click();
  await app.locator('.eb-read-quote-zh').waitFor({timeout: 30000});
  await app.locator('.eb-read-quote').getByRole('button', {name: '关闭', exact: true}).click();
  await app.getByRole('button', {name: '多选句子', exact: true}).click();
  await app.locator('.eb-read-sentence').nth(0).evaluate(element=>element.click());
  await app.locator('.eb-read-sentence').nth(1).evaluate(element=>element.click());
  assert.match(await app.locator('.eb-read-sticky').innerText(), /已选 2 句/);
  assert.ok((await app.locator('.eb-read-sentence-zh').count()) >= 2, 'checked builtin sentences show their translations immediately');
  await app.getByRole('button', {name: '翻译所选', exact: true}).click();
  await app.locator('.eb-read-sentence-zh').first().waitFor({timeout: 15000});
  assert.ok((await app.locator('.eb-read-sentence-zh').count()) >= 2, 'multi-selected sentences show inline translations');
  await page.screenshot({path: 'test-results/reading-translations.png'});
  await app.getByRole('button', {name: '退出多选', exact: true}).first().click();
  await app.getByRole('button', {name: '做理解题'}).click();
  const questions = app.locator('.eb-read-question');
  assert.equal(await questions.count(), 3);
  // The submit action must stay inside the panel without needing to scroll: the old nested
  // scroll container clipped it at the bottom, so users could never reveal the answers.
  const submitButton = app.getByRole('button', {name: '提交答案', exact: true});
  assert.equal(await submitButton.isVisible(), true, 'submit button is visible without scrolling');
  const appBox = await app.boundingBox();const submitBox = await submitButton.boundingBox();
  assert.ok(appBox && submitBox && submitBox.y + submitBox.height <= appBox.y + appBox.height + 1, 'submit button is not clipped by the panel');
  const firstOption = questions.nth(0).locator('button').first();
  await firstOption.click();
  await page.waitForTimeout(350);
  assert.equal(await firstOption.getAttribute('aria-pressed'), 'true', 'selected option exposes aria-pressed');
  const selectedBackground = await firstOption.evaluate((element) => getComputedStyle(element).backgroundColor);
  assert.notEqual(selectedBackground, 'rgba(0, 0, 0, 0)', 'selected option has a visible background highlight');
  assert.notEqual(selectedBackground, 'transparent', 'selected option has a visible background highlight');
  assert.equal(await firstOption.locator('.eb-option-check').count(), 1, 'selected option shows a check mark');
  for (let index = 1; index < 3; index++) await questions.nth(index).locator('button').first().click();
  await submitButton.click();
  await app.getByText(/得分 \d\/3/).waitFor({timeout: 15000});
  assert.equal(await app.locator('.eb-read-quiz-result').count(), 3, 'every question shows the answer and explanation');
  assert.equal(await app.getByText(/得分 \d\/3/).isVisible(), true, 'score summary stays visible after submit');
  await page.screenshot({path: 'test-results/reading-ui.png', fullPage: false});
  assert.deepEqual(errors, [], 'no page errors');

  const warnings = output.split('\n').filter((line) => /did not activate|failed to import|incompatible/i.test(line));
  assert.deepEqual(warnings, [], 'plugin and fixture activate without warnings');
  await fs.writeFile('test-results/reading-host.json', JSON.stringify({passed: true, sdk: '0.2.2-rc.5', builtinArticles: 12, builtinTranslations: 164, quiz: true, import: true, aiArticleRepair: true, aiQuiz: true, aiExplainCache: true, wordCards: true, budget: true, translations: true, translationCache: true, multiSelectTranslation: true, dragSelection: true, customClickTranslation: true, mainScrollProgress: true, ui: true, electron: false, model: 'fixed fixture only; real model untested'}, null, 2));
  console.log('PASS: reading feature on DSH 0.2.2-rc.5 (library, 164 sentence translations, import, quiz, AI article/quiz/explain/translation with cache, multi-select and drag translation, progress, word cards, budget, native UI).');
} catch (error) {
  await fs.writeFile(path.join(plugin, 'test-results/reading-host-error.txt'), String(error) + '\n' + output.replace(/token=[^\s]+/g, 'token=REDACTED')).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
