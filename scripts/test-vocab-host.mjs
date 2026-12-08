// Vocabulary end-to-end on DSH 0.2.2-rc.5 with the fixed fixture model.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const plugin = process.cwd();
const work = await fs.mkdtemp(path.join(os.tmpdir(), 'eb-vocab-host-'));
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
  const response = await fetch(base + '/api/dsh-english-break/' + action, {method: 'POST', headers: {'content-type': 'application/json', cookie, origin: base}, body: JSON.stringify({type: 'client-request', rpcId: randomUUID(), method: 'dsh-english-break/' + action, payload})});
  const value = await response.json();
  if (!value.result.ok) {const error = new Error(value.result.error.message);error.code = value.result.error.code;throw error;}
  return value.result.value;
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
try {
  let url;
  for (let index = 0; index < 300; index++) {
    url = output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)?.[0];
    if (url) break;
    if (server.exitCode !== null) throw new Error('host exited: ' + output.replace(/token=[^\s]+/g, 'token=REDACTED'));
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!url) throw new Error('host timeout');
  const base = new URL(url).origin;
  const authResponse = await fetch(url, {redirect: 'manual'});
  const cookie = authResponse.headers.getSetCookie().map((item) => item.split(';')[0]).join('; ');

  let state = await call(base, cookie, 'vocab-state');
  assert.equal(state.words.length, 0);
  assert.equal(state.settings.newPerDay, 10);
  const added = await call(base, cookie, 'vocab-add', {word: 'deadline', meaningZh: '截止时间', tags: ['工作']});
  assert.equal(added.duplicate, false);
  const duplicate = await call(base, cookie, 'vocab-add', {word: 'Deadline', meaningZh: '截止日期'});
  assert.equal(duplicate.duplicate, true);
  const imported = await call(base, cookie, 'vocab-import', {text: 'colleague\t同事\nschedule | 日程\ndeadline\t重复'});
  assert.equal(imported.added, 2);assert.equal(imported.duplicates, 1);
  state = await call(base, cookie, 'vocab-state');
  assert.equal(state.words.length, 3);
  assert.equal(state.counts.newAvailable, 3);
  const queue = await call(base, cookie, 'vocab-queue');
  assert.equal(queue.items.length, 3);
  const reviewed = await call(base, cookie, 'vocab-review', {id: queue.items[0].id, grade: 'good'});
  assert.equal(reviewed.word.reviews, 1);assert.equal(reviewed.usage.newLearned, 1);
  const enriched = await runJob(base, cookie, 'vocab-enrich', {word: 'deadline', meaningZh: ''});
  assert.equal(enriched.meaningZh, '测试单词释义');
  assert.equal((await call(base, cookie, 'vocab-state')).usage.enriched, 1);
  const settings = await call(base, cookie, 'vocab-settings', {settings: {newPerDay: 2}});
  assert.equal(settings.settings.newPerDay, 2);
  // Reading words can be copied into the wordbook.
  const readingArticle = await call(base, cookie, 'reading-import', {text: 'Tom works in a small office near the river. Every morning he writes a short list of the work he wants to finish.\n\nAt the end of the day he walks home and thinks about tomorrow.', title: 'Office Notes', kind: 'work', requestId: randomUUID()});
  await call(base, cookie, 'reading-word', {articleId: readingArticle.article.id, word: 'office', context: 'Tom works in a small office near the river.', meaningZh: '办公室'});
  const fromReading = await call(base, cookie, 'vocab-import-reading');
  assert.equal(fromReading.added, 1);
  assert.equal((await call(base, cookie, 'vocab-state')).words.length, 4);
  const deleted = await call(base, cookie, 'vocab-delete', {id: queue.items[0].id});
  assert.equal(deleted.deleted, true);

  browser = await chromium.launch({headless: true, executablePath: process.env.EDGE_EXECUTABLE??'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  const page = await browser.newPage({viewport: {width: 1360, height: 1000}});
  const errors = [];
  page.on('pageerror', (error) => errors.push('page:' + error.message));
  page.on('console', (message) => {if (message.type() === 'error') errors.push('console:' + message.text());});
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
  const stateRoute=base+'/api/dsh-english-break/state';
  await page.route(stateRoute,route=>route.abort('failed'),{times:1});
  await app.getByRole('button', {name:'段位',exact:true}).click();
  await app.getByRole('button', {name:'重新加载段位',exact:true}).click();
  await app.getByRole('button', {name:'领取青铜奖励',exact:true}).click();
  await app.getByRole('button', {name:'已佩戴',exact:true}).waitFor();
  await app.getByRole('button', {name:'开始三张卡',exact:true}).click();
  await app.getByRole('button', {name:'推迟，往后挪',exact:true}).click();
  await app.getByText('1/3 已作答').waitFor();
  await app.getByRole('button', {name:'背单词',exact:true}).click();
  await app.getByRole('button', {name:'加入日常口语词书',exact:true}).click();
  await app.getByText(/已加入 30 个表达/).waitFor();
  await app.getByRole('button', {name:'加入日常口语词书',exact:true}).click();
  await app.getByText(/跳过 30 个已收录表达/).waitFor();
  await app.getByRole('button', {name:'段位',exact:true}).click();
  await app.getByText('1/3 已作答').waitFor();
  await app.getByRole('button', {name:'时间段',exact:true}).click();
  await app.getByRole('button', {name:'空闲时间，可用性',exact:true}).click();
  await app.getByText('本局完成 · 答对 3/3',{exact:true}).waitFor();
  await app.getByRole('button', {name: '背单词', exact: true}).click();
  await page.waitForTimeout(1200);
  await app.getByRole('heading', {name: '背单词', exact: true}).waitFor({timeout: 15000});
  assert.equal(await app.locator('.eb-vocab-stats').count(), 1);
  await app.getByRole('button', {name: '添加单词', exact: true}).click();
  await app.getByPlaceholder('例如 deadline').fill('feedback');
  await app.getByPlaceholder('截止时间').fill('反馈');
  await app.getByRole('button', {name: 'AI 补全', exact: true}).click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.eb-vocab input')).some((input) => input.value === '测试单词释义'), null, {timeout: 30000});
  await app.getByRole('button', {name: '加入词书', exact: true}).click();
  await app.locator('.eb-vocab-list').getByText('feedback', {exact: true}).waitFor({timeout: 15000});
  await page.screenshot({path: 'test-results/vocabulary-home.png'});
  await app.getByRole('button', {name: '开始背单词', exact: true}).click();
  await app.getByRole('button', {name: '显示答案', exact: true}).waitFor({timeout: 15000});
  await page.screenshot({path: 'test-results/vocabulary-review.png'});
  await app.getByRole('button', {name: '显示答案', exact: true}).click();
  await app.getByRole('button', {name: '认识', exact: true}).click();
  await page.waitForTimeout(500);
  await page.screenshot({path: 'test-results/vocabulary-ui.png', fullPage: false});
  assert.deepEqual(errors.filter(error=>!error.includes('net::ERR_FAILED')), [], 'no unexpected page errors');
  const warnings = output.split('\n').filter((line) => /did not activate|failed to import|incompatible/i.test(line));
  assert.deepEqual(warnings, [], 'plugin and fixture activate without warnings');
  await fs.writeFile('test-results/vocabulary-host.json', JSON.stringify({passed: true, sdk: '0.2.2-rc.5', add: true, import: true, queue: true, review: true, enrich: true, readingImport: true, settings: true, delete: true, ui: true, electron: false, model: 'fixed fixture only; real model untested'}, null, 2));
  console.log('PASS: vocabulary wordbook on DSH 0.2.2-rc.5 (add, import, reading import, queue, SRS review, AI enrich, settings, native UI).');
} catch (error) {
  await fs.writeFile(path.join(plugin, 'test-results/vocabulary-host-error.txt'), String(error) + '\n' + output.replace(/token=[^\s]+/g, 'token=REDACTED')).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
