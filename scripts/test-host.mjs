import fs from 'node:fs/promises';import path from 'node:path';import {spawn} from 'node:child_process';import {randomUUID} from 'node:crypto';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const root=process.cwd(),local=path.join(root,'.local');await fs.mkdir(local,{recursive:true});await fs.mkdir('test-results',{recursive:true});
const home=await fs.mkdtemp(path.join(local,'host-')),records=path.join(home,'english-records');
const patch=path.join(home,'patch.json');await fs.writeFile(patch,JSON.stringify([{id:'agent-default-model',config:{provider:'english-fixture',model:'practice'}},{insert:[{id:'english',name:path.join(root,'dist/index.js').replaceAll('\\','/'),config:{dataDirectory:records}},{id:'fixture',name:path.join(root,'scripts/fixture.mjs').replaceAll('\\','/'),config:{}}]}]));
const cli=process.env.DSH_TEST_CLI;
if(!cli)throw new Error('Set DSH_TEST_CLI to the DSH CLI JavaScript entry');
const server=spawn(process.execPath,[cli,'web','--patch',patch,'--no-open','--port','0'],{env:{...process.env,DSH_HOME:home},windowsHide:true,stdio:['ignore','pipe','pipe']});
let output='',browser;server.stdout.on('data',b=>output+=b);server.stderr.on('data',b=>output+=b);
try{
 let url;for(let i=0;i<150;i++){url=output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)?.[0];if(url)break;if(server.exitCode!==null)throw new Error('Host failed: '+output.replace(/token=[^\s]+/g,'token=REDACTED'));await new Promise(r=>setTimeout(r,200));}if(!url)throw new Error('host timeout '+output.replace(/token=[^\s]+/g,'token=REDACTED'));
 const base=new URL(url).origin;const auth=await fetch(url,{redirect:'manual'});const cookie=auth.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const call=async(action,payload={})=>{const r=await fetch(base+'/api/dsh-english-break/'+action,{method:'POST',headers:{'content-type':'application/json',cookie,origin:base},body:JSON.stringify({type:'client-request',rpcId:randomUUID(),method:'dsh-english-break/'+action,payload})});assert.equal(r.status,200);const v=await r.json();if(!v.result.ok){const error=new Error(v.result.error.message);error.code=v.result.error.code;throw error;}return v.result.value;};
 const unauth=await fetch(base+'/api/dsh-english-break/state',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(unauth.status,401);
 const defaults=await call('system-model');assert.equal(defaults.available,true);assert.equal(defaults.provider,'english-fixture');const fresh=await call('state');assert.equal(fresh.settings.modelMode,'system');assert.equal(fresh.settings.model,'');const systemTopic=await call('random',{id:randomUUID(),revision:fresh.revision});assert(systemTopic.pendingScene,'system mode generates without a manually selected model');await call('discard-topic',{revision:systemTopic.revision});
 let s=await call('state');assert.equal(s.revision,2);s=await call('settings',{revision:s.revision,settings:{provider:'english-fixture',model:'practice'}});s=await call('start',{revision:s.revision,sceneId:'progress'});s.draft.input='I need ten minutes to finish it.';s=await call('draft',{revision:s.revision,draft:s.draft});s=await call('evaluate',{id:randomUUID(),revision:s.revision});assert.equal(s.draft.history[0].feedback.verdict,'clear');s=await call('collect',{revision:s.revision});assert.equal(s.cards.length,1);
 s.draft.input='SLOW_TEST';s=await call('draft',{revision:s.revision,draft:s.draft});const id=randomUUID();const inflight=call('evaluate',{id,revision:s.revision});const rejection=assert.rejects(inflight,/取消|完整/);await new Promise(r=>setTimeout(r,300));await call('cancel',{id});await rejection;s=await call('state');assert.equal(s.draft.input,'SLOW_TEST');assert.equal(s.draft.history.length,1);
 s.draft.input='I can finish it soon.';s=await call('draft',{revision:s.revision,draft:s.draft});
 s=await call('settings',{revision:s.revision,settings:{model:'invalid-topic'}});const beforeFailure=structuredClone(s);await assert.rejects(call('random',{id:randomUUID(),revision:s.revision}),/缺少|话题/);assert.deepEqual(await call('state'),beforeFailure,'invalid generated topics never mutate current practice or saved discussion');s=await call('settings',{revision:s.revision,settings:{model:'practice'}});
 // A random topic preview must survive a stale client revision and a second writer.
 const staleRevision=s.revision;s=await call('settings',{revision:s.revision,settings:{level:'comfortable'}});
 const staleTopic=await call('random',{id:randomUUID(),revision:staleRevision});assert(staleTopic.pendingScene,'random commits against the latest revision');s=await call('discard-topic',{revision:staleTopic.revision});
 // The new challenge tier is accepted and still produces a preview.
 s=await call('settings',{revision:s.revision,settings:{level:'challenging'}});assert.equal(s.settings.level,'challenging');
 const challengeTopic=await call('random',{id:randomUUID(),revision:s.revision});assert(challengeTopic.pendingScene,'challenging random topic works');
 s=await call('discard-topic',{revision:challengeTopic.revision});s=await call('settings',{revision:s.revision,settings:{level:'comfortable'}});
 // Malformed model output gets one automatic repair call instead of a manual retry.
 s=await call('settings',{revision:s.revision,settings:{model:'repair-once'}});
 const repaired=await call('random',{id:randomUUID(),revision:s.revision});assert(repaired.pendingScene,'a malformed topic is repaired with one extra model call');
 s=await call('discard-topic',{revision:repaired.revision});s=await call('settings',{revision:s.revision,settings:{model:'practice'}});
 // A new random request supersedes a generation the client lost track of.
 s.draft.input='SLOW_TEST';s=await call('draft',{revision:s.revision,draft:s.draft});
 const lost=call('evaluate',{id:randomUUID(),revision:s.revision});const lostRejection=assert.rejects(lost,/取消|完整|中断/);await new Promise(r=>setTimeout(r,300));
 const takeover=await call('random',{id:randomUUID(),revision:(await call('state')).revision});assert(takeover.pendingScene,'a new random request supersedes a lost generation');
 await lostRejection;s=await call('discard-topic',{revision:(await call('state')).revision});
 s.draft.input='I can finish it soon.';s=await call('draft',{revision:s.revision,draft:s.draft});
 browser=await chromium.launch({headless:true,executablePath:process.env.EDGE_EXECUTABLE??'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});const page=await browser.newPage({viewport:{width:1360,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});await page.waitForTimeout(800);
 const welcome=page.getByRole('button',{name:'继续',exact:true});
 await welcome.waitFor({state:'visible',timeout:5000}).catch(()=>{});
 if(await welcome.isVisible())await welcome.click();
 const close=page.getByRole('button',{name:/^(关闭|Close)$/}).last();
 await close.waitFor({state:'visible',timeout:4000}).catch(()=>{});
 if(await close.isVisible())await close.click();
 await page.getByRole('button',{name:'英语空档',exact:true}).click({timeout:20000});const app=page.locator('.eb-app').first();await app.getByRole('heading',{name:'练一练',exact:true}).waitFor();await app.getByRole('button',{name:'给我反馈',exact:true}).click();await app.getByText('表达清楚 ✓',{exact:true}).waitFor();await app.getByRole('button',{name:'收藏这句',exact:true}).click();await app.getByRole('button',{name:'表达本',exact:true}).click();await app.getByText('I need another ten minutes to finish it.',{exact:true}).waitFor();await page.screenshot({path:'test-results/english-expressions.png',fullPage:true});
 await app.getByRole('button',{name:'练一练',exact:true}).click();await page.screenshot({path:'test-results/english-practice.png',fullPage:true});
 await app.locator('textarea').first().fill('Saved across reload');await page.waitForTimeout(800);await page.reload({waitUntil:'domcontentloaded',timeout:45000});await page.getByRole('button',{name:'英语空档',exact:true}).click();await assert.equal(await page.locator('.eb-app textarea').first().inputValue(),'Saved across reload');
 // Clarification is attached to its correction, persists, and does not consume a conversation turn.
 const current=page.locator('.eb-app').first();const count=(await call('state')).draft.history.length;
 // Slow responses must acknowledge the click at the point of interaction and remain cancellable.
 await current.getByRole('textbox',{name:'追问这条反馈',exact:true}).fill('SLOW_TEST');
 await current.getByRole('button',{name:'发送追问',exact:true}).click();
 await current.locator('.eb-questions').getByRole('button',{name:'正在回答…',exact:true}).waitFor();
 await current.locator('.eb-questions').getByRole('status').waitFor();
 await current.locator('.eb-questions').getByRole('button',{name:'取消生成',exact:true}).click();
 await current.locator('.eb-questions').getByRole('alert').waitFor();
 assert.equal(await current.getByRole('textbox',{name:'追问这条反馈',exact:true}).inputValue(),'SLOW_TEST');
 assert.equal((await call('state')).draft.history.at(-1).questions?.length??0,0,'cancelled questions are not recorded as complete');
 await current.getByRole('textbox',{name:'追问这条反馈',exact:true}).fill('PARTIAL_TEST');await current.getByRole('button',{name:'发送追问',exact:true}).click();
 await current.locator('.eb-questions .eb-stream').waitFor();assert((await current.locator('.eb-stream').innerText()).length>0,'partial answer is displayed before the model finishes');
 await current.locator('.eb-questions').getByRole('button',{name:'取消生成',exact:true}).click();await current.locator('.eb-questions').getByRole('alert').waitFor();assert.equal((await call('state')).draft.history.at(-1).questions?.length??0,0);
 await current.getByRole('textbox',{name:'追问这条反馈',exact:true}).fill('为什么不能只说 subway？');
 await current.getByRole('button',{name:'发送追问',exact:true}).click();
 await current.getByText(/subway 可以指地铁系统/).waitFor();
 let updated=await call('state');assert.equal(updated.draft.history.length,count);assert.equal(updated.draft.history.at(-1).questions.length,1);assert.equal(updated.draft.input,'Saved across reload','clarification leaves the practice answer intact');
 await current.getByRole('textbox',{name:'追问这条反馈',exact:true}).fill('那什么时候可以省略 station？');await current.getByRole('button',{name:'发送追问',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.eb-qa').length===2);updated=await call('state');assert.equal(updated.draft.history.at(-1).questions.length,2);
 // Saving an expression must not end the conversation, including at and beyond the former three-turn cutoff.
 for(let turn=3;turn<=5;turn++){
  const answerBox=current.getByRole('textbox',{name:'试着用英语回应',exact:true});
  await answerBox.fill('I would like to keep talking, turn '+turn);await current.getByRole('button',{name:'给我反馈',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#eb-input-main')?.value==='');
  const beforeCollect=(await call('state')).draft;assert.equal(beforeCollect.history.length,turn);
  await current.getByRole('button',{name:'收藏这句',exact:true}).click();
  await answerBox.fill('Continue after collecting '+turn);assert.equal(await answerBox.isEnabled(),true);assert.equal(await current.getByRole('button',{name:'给我反馈',exact:true}).isEnabled(),true);
  const afterCollect=(await call('state')).draft;assert.deepEqual(afterCollect.history,beforeCollect.history,'collect preserves conversation history');
 }
 await current.getByRole('button',{name:'结束本轮',exact:true}).click();await current.getByRole('group',{name:'选择对话类型'}).getByRole('button',{name:'日常口语',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.eb-scene').length===6);assert.equal(await current.locator('.eb-scene').filter({hasText:'工作'}).count(),0);
 await current.locator('.eb-scene').filter({hasText:'点一杯咖啡'}).click();await current.getByRole('textbox',{name:'试着用英语回应',exact:true}).fill('Keep my current draft');await page.waitForTimeout(700);const beforeTopic=(await call('state')).draft;
 await current.getByRole('button',{name:'AI 随机话题 ↗',exact:true}).click();await current.locator('.eb-topic-preview').getByText('临时调整计划',{exact:true}).waitFor();
 updated=await call('state');assert.deepEqual(updated.draft,beforeTopic,'preview never replaces current input');assert.equal(updated.pendingScene.kind,'daily');
 await current.getByRole('button',{name:'暂不切换',exact:true}).click();await current.locator('.eb-topic-preview').waitFor({state:'detached'});assert.deepEqual((await call('state')).draft,beforeTopic);
 await current.getByRole('button',{name:'AI 随机话题 ↗',exact:true}).click();await current.getByRole('button',{name:'开始这个话题',exact:true}).click();
 await current.locator('.eb-topic-preview').waitFor({state:'detached'});
 updated=await call('state');assert.equal(updated.draft.scene.kind,'daily');assert(updated.draft.sceneId.startsWith('random-'));assert.equal(updated.draft.history.length,0);assert.deepEqual(updated.previousDraft,beforeTopic);
 await current.getByRole('button',{name:/返回上一话题：点一杯咖啡/}).click();await page.waitForFunction(()=>document.querySelector('#eb-input-main')?.value==='Keep my current draft');
 await current.getByRole('button',{name:/返回上一话题：临时调整计划/}).click();await current.getByRole('button',{name:/返回上一话题：点一杯咖啡/}).waitFor();
 await current.getByRole('textbox',{name:'试着用英语回应',exact:true}).fill('How about trying something else?');await current.getByRole('button',{name:'给我反馈',exact:true}).click();await current.getByRole('button',{name:'收藏这句',exact:true}).waitFor();
 updated=await call('state');updated.draft.history.at(-1).feedback.natural='How about trying a new plan?';updated=await call('draft',{revision:updated.revision,draft:updated.draft});updated=await call('collect',{revision:updated.revision});assert.equal(updated.cards.at(-1).scene.title,'临时调整计划');
 await page.reload({waitUntil:'domcontentloaded',timeout:45000});await page.getByRole('button',{name:'英语空档',exact:true}).click();await page.locator('.eb-app').first().getByText('临时调整计划',{exact:false}).waitFor();
 // A short window must scroll within the plugin, rather than be clipped by the host.
 await page.setViewportSize({width:900,height:480});
 const panel=page.locator('.eb-app').first();
 await panel.getByRole('button',{name:'设置',exact:true}).click();
 const bounds=await panel.evaluate(el=>({height:el.clientHeight,content:el.scrollHeight,width:el.clientWidth,contentWidth:el.scrollWidth,top:el.getBoundingClientRect().top}));
 assert(bounds.height<=480&&bounds.height>100,'panel uses the available window height');assert(bounds.content>bounds.height,'long content overflows inside the panel');assert(bounds.contentWidth<=bounds.width+1,'narrow content does not overflow horizontally');
 await panel.hover();await page.mouse.wheel(0,4000);await page.waitForTimeout(200);
 assert(await panel.evaluate(el=>el.scrollTop>0),'mouse wheel scrolls panel');
 const bottom=panel.getByText('练习数据仅保存在本地。',{exact:true});
 assert(await bottom.evaluate(el=>{const p=el.closest('.eb-app').getBoundingClientRect(),r=el.getBoundingClientRect();return r.bottom<=p.bottom&&r.top>=p.top;}),'bottom content is reachable in a short window');
 await page.screenshot({path:'test-results/english-small-window.png'});
 // Exercise the same root under the right pane's narrow dimensions.
 await panel.evaluate(el=>{el.classList.add('eb-side');el.style.width='300px';el.style.height='280px';el.style.flex='none';el.scrollTop=0;});
 await panel.hover();await page.mouse.wheel(0,4000);await page.waitForTimeout(200);
 assert(await panel.evaluate(el=>el.scrollTop>0&&el.scrollWidth<=el.clientWidth+1),'narrow side panel can scroll without horizontal clipping');
 await panel.evaluate(el=>el.scrollTop=0);await panel.focus();await page.keyboard.press('End');await page.waitForTimeout(200);assert(await panel.evaluate(el=>el.scrollTop>0),'keyboard can scroll the focused panel');
 // The client recovers from a stale cached revision instead of showing a useless retry prompt.
 await panel.evaluate(el=>{el.classList.remove('eb-side');el.style.width='';el.style.height='';el.style.flex='';el.scrollTop=0;});
 await panel.getByRole('button',{name:'练一练',exact:true}).click();
 let uiRevision=(await call('state')).revision;await call('settings',{revision:uiRevision,settings:{level:'comfortable'}});
 await panel.getByRole('button',{name:/AI 随机话题/}).click();
 await panel.locator('.eb-topic-preview').waitFor({timeout:20000});
 assert.equal(await panel.locator('.eb-error').count(),0,'a second writer must not turn random topic generation into a retry prompt');
 // A stale action is resynchronised and retried silently.
 uiRevision=(await call('state')).revision;await call('settings',{revision:uiRevision,settings:{level:'starter'}});
 await panel.getByRole('button',{name:'日常口语',exact:true}).click();await page.waitForTimeout(1500);
 assert.equal(await panel.locator('.eb-error').count(),0,'stale action is resynchronised and retried');
 // An unusable model answer shows an accurate recovery hint instead of the old retry promise.
 uiRevision=(await call('state')).revision;await call('settings',{revision:uiRevision,settings:{model:'invalid-topic'}});
 await panel.getByRole('button',{name:/AI 随机话题/}).click();
 const uiFailure=panel.locator('.eb-error[role="alert"]');await uiFailure.waitFor({timeout:30000});
 const uiFailureText=await uiFailure.innerText();
 assert(!uiFailureText.includes('当前练习未切换'),'failure copy no longer promises a retry that cannot work');
 assert(uiFailureText.includes('本次没有生成新话题'),'failure copy states that the current practice did not change');
 assert.equal(await uiFailure.getByRole('button',{name:'重试',exact:true}).count(),1,'content failures keep a useful retry action');
 uiRevision=(await call('state')).revision;await call('settings',{revision:uiRevision,settings:{model:'practice'}});
 assert.deepEqual(errors,[]);await fs.writeFile('test-results/host.json',JSON.stringify({passed:true,sdk:'0.2.1-rc.3',nativeWebClient:true,auth:true,cancellation:true,persistence:true,smallWindowScroll:true,narrowPanelScroll:true,keyboardScroll:true,clarificationThread:true,categories:true,generatedScenes:true,staleRevisionRecovery:true,topicRepair:true,generationTakeover:true,errorCopy:true,practiceLevels:3,challengeTopic:true,model:'fixed fixture only; real model untested',electron:false},null,2));console.log('PASS: native DSH Web client, authenticated API, feedback fixture, three practice difficulty tiers (including challenge), cancellation, persistence, stale-revision recovery, topic repair, generation takeover, expression cards and small-window scrolling.');
}catch(e){await fs.writeFile('test-results/host-error.txt',String(e).replace(/token=[^\s]+/g,'token=REDACTED')+'\n'+output.replace(/token=[^\s]+/g,'token=REDACTED'));throw e;}finally{await browser?.close();server.kill();}
