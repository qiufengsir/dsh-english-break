import {StarterBooks} from './rank-view.js';
import React,{useEffect,useState} from 'react';
import {MAX_WORD_LIST_BYTES} from './vocabulary.js';
import type {VocabCounts,VocabSettings,VocabStats,VocabUsage,VocabWord,ReviewMode} from './vocabulary.js';

type Call=(action:string,payload?:unknown)=>Promise<any>;
interface VocabStateResponse {words:VocabWord[];settings:VocabSettings;usage:VocabUsage;stats:VocabStats;counts:VocabCounts}
interface QueueResponse {items:VocabWord[];isNew:boolean[];counts:VocabCounts;settings:VocabSettings;usage:VocabUsage;stats:VocabStats}
interface EnrichValue {phonetic?:string;partOfSpeech?:string;meaningZh:string;meaningEn?:string;example?:string;exampleZh?:string}
type View='home'|'add'|'import'|'review';
const newId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const errorOf=(value:unknown)=>value instanceof Error?value.message:String(value);
const modeLabels:Record<ReviewMode,string>={recognition:'认词',recall:'回忆',spelling:'拼写',cloze:'填空'};
const modes:ReviewMode[]=['recognition','recall','spelling','cloze'];
const stageLabel=(stage:number)=>stage>=4?'已掌握':stage===0?'新词':'第 '+stage+' 阶段';
const dueLabel=(due:number)=>new Date(due).toLocaleDateString('zh-CN');

export function VocabView({call,side,open}:{call:Call;side?:boolean;open?:()=>void}){
 const [data,setData]=useState<VocabStateResponse|null>(null);
 const [view,setView]=useState<View>('home');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [settingsDraft,setSettingsDraft]=useState<VocabSettings|null>(null);
 const [query,setQuery]=useState('');
 const [visibleCount,setVisibleCount]=useState(100);
 const [form,setForm]=useState({word:'',meaningZh:'',phonetic:'',partOfSpeech:'',meaningEn:'',example:'',exampleZh:'',tags:''});
 const [importText,setImportText]=useState('');
 const [importFile,setImportFile]=useState<File|null>(null);
 const [bookName,setBookName]=useState('');
 const [importResult,setImportResult]=useState('');
 const [queue,setQueue]=useState<QueueResponse|null>(null);
 const [index,setIndex]=useState(0);
 const [mode,setMode]=useState<ReviewMode>('recognition');
 const [revealed,setRevealed]=useState(false);
 const [checked,setChecked]=useState<boolean|null>(null);
 const [answer,setAnswer]=useState('');

 const refresh=async()=>{const next=await call('vocab-state');setData(next);setSettingsDraft(current=>current??next.settings);return next;};
 useEffect(()=>{void refresh().catch(error=>setError(errorOf(error)));},[]);
 const runJob=async(action:string,payload:Record<string,unknown>)=>{setBusy(true);setError('');try{const start=await call(action,{...payload,id:newId()});for(;;){const job=await call('progress',{id:start.id});if(job.status==='error')throw new Error(job.error||'生成失败');if(job.status==='done')return job.value;await sleep(300);}}finally{setBusy(false);}};

 const counts=data?.counts;
 const filtered=data?.words.filter(word=>!query||word.word.toLowerCase().includes(query.toLowerCase())||word.meaningZh.includes(query)||word.tags.some(tag=>tag.includes(query)))??[];
 const current=queue?.items[index];
 const total=queue?.items.length??0;

 const startReview=async()=>{
  setBusy(true);setError('');setNotice('');
  try{const next=await call('vocab-queue');if(!next.items.length){setNotice('今天没有需要复习的单词。可以先添加一些新词。');return;}setQueue(next);setIndex(0);setRevealed(false);setChecked(null);setAnswer('');setView('review');}
  catch(error){setError(errorOf(error));}
  finally{setBusy(false);}
 };
 const addWord=async()=>{
  if(!form.word.trim()){setError('请先输入英文单词');return;}
  setBusy(true);setError('');
  try{const result=await call('vocab-add',{...form,tags:form.tags.split(',').map(tag=>tag.trim()).filter(Boolean)});setNotice(result.duplicate?'这个单词已经在词书里了':'已加入词书');setForm({word:'',meaningZh:'',phonetic:'',partOfSpeech:'',meaningEn:'',example:'',exampleZh:'',tags:''});setView('home');await refresh();}
  catch(error){setError(errorOf(error));}
  finally{setBusy(false);}
 };
 const enrich=async()=>{
  if(!form.word.trim()){setError('请先输入英文单词');return;}
  try{const value:EnrichValue=await runJob('vocab-enrich',{word:form.word,meaningZh:form.meaningZh});setForm(current=>({...current,phonetic:value.phonetic??current.phonetic,partOfSpeech:value.partOfSpeech??current.partOfSpeech,meaningZh:value.meaningZh||current.meaningZh,meaningEn:value.meaningEn??current.meaningEn,example:value.example??current.example,exampleZh:value.exampleZh??current.exampleZh}));setNotice('已补全，可修改后保存');}
  catch(error){setError(errorOf(error));}
 };
 const doImport=async()=>{
  if(!importFile&&!importText.trim()){setError('请选择文件或粘贴词表');return;}
  setBusy(true);setError('');setImportResult('');
  try{
   const text=importFile?await importFile.text():importText;
   if(new TextEncoder().encode(text).length>MAX_WORD_LIST_BYTES)throw new Error('词表超过 8 MB，请拆分后导入');
   const result=await call('vocab-import',{text,book:bookName.trim()});
   setImportResult(`新增 ${result.added} 个，重复 ${result.duplicates} 个，跳过 ${result.skipped+result.invalid} 条`);
   setImportText('');setImportFile(null);await refresh();
  }
  catch(error){setError(errorOf(error));}
  finally{setBusy(false);}
 };
 const importReading=async()=>{
  setBusy(true);setError('');
  try{const result=await call('vocab-import-reading');setNotice(`从阅读生词加入：新增 ${result.added} 个，重复 ${result.duplicates} 个`);await refresh();}
  catch(error){setError(errorOf(error));}
  finally{setBusy(false);}
 };
 const removeWord=async(id:string)=>{setBusy(true);try{await call('vocab-delete',{id});await refresh();}catch(error){setError(errorOf(error));}finally{setBusy(false);}};
 const saveSettings=async()=>{
  if(!settingsDraft)return;setBusy(true);setError('');
  try{const result=await call('vocab-settings',{settings:settingsDraft});setData(current=>current?{...current,settings:result.settings}:current);setSettingsDraft(result.settings);setNotice('单词设置已保存');}
  catch(error){setError(errorOf(error));}
  finally{setBusy(false);}
 };
 const grade=async(grade:'forgot'|'hard'|'good')=>{
  if(!current||busy)return;
  setBusy(true);setError('');
  try{await call('vocab-review',{id:current.id,grade});setIndex(value=>value+1);setRevealed(false);setChecked(null);setAnswer('');await refresh();}
  catch(error){setError(errorOf(error));}
  finally{setBusy(false);}
 };
 const resetCard=()=>{setRevealed(false);setChecked(null);setAnswer('');};
 const blankExample=(word:VocabWord)=>word.example?word.example.replace(new RegExp(word.word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'ig'),'_____'):word.meaningZh;
 const checkAnswer=()=>{if(!current)return;setChecked(answer.trim().toLowerCase()===current.word.trim().toLowerCase());setRevealed(true);};
 const download=(kind:'json'|'csv')=>{
  if(!data)return;let text='';let type='application/json';let extension='json';
  if(kind==='json')text=JSON.stringify({exportedAt:new Date().toISOString(),words:data.words},null,2);
  else{type='text/csv';extension='csv';const escape=(value:string)=>'"'+value.replace(/\r?\n/g,' ').replaceAll('"','""')+'"';text=['word,phonetic,partOfSpeech,meaningZh,example,tags,stage,due'].concat(data.words.map(word=>[word.word,word.phonetic??'',word.partOfSpeech??'',word.meaningZh,word.example??'',word.tags.join('|'),String(word.stage),new Date(word.due).toISOString()].map(escape).join(','))).join('\n');}
  const url=URL.createObjectURL(new Blob([text],{type}));const anchor=document.createElement('a');anchor.href=url;anchor.download='english-vocabulary-'+new Date().toISOString().slice(0,10)+'.'+extension;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };

 if(!data)return <section className="eb-vocab"><h2>背单词</h2><p role="status">{error||'正在读取单词本…'}{error?<button onClick={()=>void refresh()}>重试</button>:null}</p></section>;
 const modeNote=mode==='cloze'&&!current?.example?'这个词没有例句，已改用中文释义提示。':'';
 return <section className="eb-vocab">
  <div className="eb-page-head"><div><h2>背单词</h2><p className="eb-muted">每天一点。</p></div><div className="eb-row">{side&&open?<button onClick={open}>展开 ↗</button>:null}<span className="eb-tag">{counts?.total??0} 个单词</span></div></div>
  {notice&&<p className="eb-status" role="status">{notice}</p>}
  {error&&<div className="eb-error" role="alert"><p>{error}</p><div className="eb-row"><button onClick={()=>setError('')}>关闭</button></div></div>}
  {view==='home'&&<>
   <StarterBooks call={call} onImport={refresh}/>
   <div className="eb-vocab-stats"><div><strong>{counts?.due??0}</strong><span>待复习</span></div><div><strong>{counts?.newAvailable??0}</strong><span>今日新词</span></div><div><strong>{counts?.mastered??0}</strong><span>已掌握</span></div><div><strong>{data.stats.streakDays}</strong><span>连续天数</span></div></div>
   <div className="eb-row eb-vocab-actions"><button className="eb-primary" disabled={busy||(!counts?.due&&!counts?.newAvailable)} onClick={()=>void startReview()}>{busy?'正在准备…':'开始背单词'}</button><button disabled={busy} onClick={()=>{setView('add');setNotice('');}}>添加单词</button><button disabled={busy} onClick={()=>{setView('import');setNotice('');}}>批量导入</button><button disabled={busy} onClick={()=>void importReading()}>从阅读生词加入</button></div>
   <details className="eb-details"><summary>今日计划与 AI 补全</summary><div className="eb-vocab-settings eb-read-form"><h3>今日计划</h3><div className="eb-row"><label className="eb-inline">每天新词<input type="number" min={0} max={100} value={settingsDraft?.newPerDay??10} onChange={event=>setSettingsDraft(current=>current?{...current,newPerDay:Number(event.target.value)||0}:current)}/></label><label className="eb-inline">每天复习<input type="number" min={0} max={200} value={settingsDraft?.reviewsPerDay??30} onChange={event=>setSettingsDraft(current=>current?{...current,reviewsPerDay:Number(event.target.value)||0}:current)}/></label></div><div className="eb-row"><label className="eb-check"><input type="checkbox" checked={settingsDraft?.ai.enrich??true} onChange={event=>setSettingsDraft(current=>current?{...current,ai:{...current.ai,enrich:event.target.checked}}:current)}/>允许 AI 补全单词</label><label className="eb-inline">AI 补全上限<input type="number" min={0} max={100} value={settingsDraft?.ai.enrichPerDay??20} onChange={event=>setSettingsDraft(current=>current?{...current,ai:{...current.ai,enrichPerDay:Number(event.target.value)||0}}:current)}/></label></div><p className="eb-muted">今日：复习 {data.usage.reviews} 个 · 新学 {data.usage.newLearned} 个 · AI 补全 {data.usage.enriched}/{settingsDraft?.ai.enrichPerDay??20} 次。</p><div className="eb-row"><button onClick={()=>void saveSettings()} disabled={busy}>保存单词设置</button><button onClick={()=>void download('json')} disabled={!data.words.length}>导出 JSON</button><button onClick={()=>void download('csv')} disabled={!data.words.length}>导出 CSV</button></div></div></details>
   <div className="eb-row eb-vocab-list-head"><h3>我的词书</h3><input value={query} onChange={event=>{setQuery(event.target.value);setVisibleCount(100);}} placeholder="搜索单词或释义"/></div>
   {!filtered.length?<p className="eb-muted">{data.words.length?'没有匹配的单词。':'还没有单词。可以先添加一个，或粘贴一份词表。'}</p>:<div className="eb-vocab-list">{filtered.slice(0,visibleCount).map(word=><article className="eb-vocab-row" key={word.id}><div><strong>{word.word}</strong>{word.phonetic?<span className="eb-muted"> /{word.phonetic}/</span>:null}<span className="eb-vocab-meaning">{word.meaningZh}</span></div><div className="eb-row"><span className="eb-muted">{stageLabel(word.stage)} · 下次 {dueLabel(word.due)}</span><button disabled={busy} onClick={()=>void removeWord(word.id)}>删除</button></div></article>)}</div>}
   {filtered.length>visibleCount&&<button onClick={()=>setVisibleCount(n=>n+100)}>加载更多 ({visibleCount}/{filtered.length})</button>}
  </>}
  {view==='add'&&<div className="eb-read-form">
   <div className="eb-row eb-vocab-head"><h3>添加单词</h3><button onClick={()=>setView('home')}>← 返回词书</button></div>
   <div className="eb-row"><label className="eb-inline">英文单词<input value={form.word} onChange={event=>setForm(current=>({...current,word:event.target.value}))} placeholder="例如 deadline"/></label><label className="eb-inline">中文释义<input value={form.meaningZh} onChange={event=>setForm(current=>({...current,meaningZh:event.target.value}))} placeholder="截止时间"/></label></div>
   <div className="eb-row"><label className="eb-inline">音标<input value={form.phonetic} onChange={event=>setForm(current=>({...current,phonetic:event.target.value}))}/></label><label className="eb-inline">词性<input value={form.partOfSpeech} onChange={event=>setForm(current=>({...current,partOfSpeech:event.target.value}))}/></label></div>
   <label>英文例句<input value={form.example} onChange={event=>setForm(current=>({...current,example:event.target.value}))}/></label>
   <label>例句翻译<input value={form.exampleZh} onChange={event=>setForm(current=>({...current,exampleZh:event.target.value}))}/></label>
   <label>标签（逗号分隔）<input value={form.tags} onChange={event=>setForm(current=>({...current,tags:event.target.value}))} placeholder="工作, 高频"/></label>
   <div className="eb-row"><button className="eb-primary" disabled={busy||!form.word.trim()} onClick={()=>void addWord()}>{busy?'保存中…':'加入词书'}</button><button disabled={busy||!form.word.trim()||!settingsDraft?.ai.enrich} onClick={()=>void enrich()}>{busy?'正在补全…':'AI 补全'}</button></div>
  </div>}
  {view==='import'&&<div className="eb-read-form">
   <div className="eb-row eb-vocab-head"><h3>批量导入</h3><button onClick={()=>setView('home')}>← 返回词书</button></div>
   <p className="eb-muted">TXT / TSV / CSV / JSON · 8 MB · 50,000 条词条</p>
   <label>词书名（可选）<input maxLength={40} value={bookName} onChange={event=>setBookName(event.target.value)}/></label>
   {importFile&&<div className="eb-row"><span>{importFile.name}</span><button disabled={busy} onClick={()=>setImportFile(null)}>移除文件</button></div>}
   <textarea disabled={!!importFile||busy} value={importText} onChange={event=>setImportText(event.target.value)} placeholder={'deadline\t截止时间\ncolleague\t同事'} />
   <div className="eb-row"><button className="eb-primary" disabled={busy||(!importFile&&!importText.trim())} onClick={()=>void doImport()}>{busy?'导入中…':'导入词表'}</button><label className="eb-inline">选择文件<input type="file" accept=".txt,.csv,.tsv,.json,text/plain,text/csv,application/json" disabled={busy} onChange={async event=>{const file=event.target.files?.[0];if(!file)return;event.target.value='';if(file.size>MAX_WORD_LIST_BYTES){setError('词表超过 8 MB');return;}setError('');setImportFile(file);if(!bookName.trim())setBookName(file.name.replace(/\.[^.]+$/,'').slice(0,40));}}/></label></div>
   {importResult&&<p className="eb-status">{importResult}</p>}
  </div>}
  {view==='review'&&<div className="eb-vocab-review">
   <div className="eb-row eb-vocab-head"><h3>{index>=total?'复习完成':'背单词'}</h3><button onClick={()=>{setView('home');setQueue(null);void refresh();}}>返回词书</button></div>
   {index>=total?<div className="eb-hero"><h3>{total?'这组复习完成。':'没有可复习的单词。'}</h3><p className="eb-muted">今日复习 {data.usage.reviews} 个 · 新学 {data.usage.newLearned} 个 · 已掌握 {data.counts.mastered} 个</p><div className="eb-row"><button className="eb-primary" onClick={()=>void startReview()}>再来一组</button><button onClick={()=>setView('home')}>回词书</button></div></div>:current&&<>
    <div className="eb-vocab-mode" role="group" aria-label="复习方式">{modes.map(item=><button key={item} aria-pressed={mode===item} disabled={busy} onClick={()=>{setMode(item);resetCard();}}>{modeLabels[item]}</button>)}</div>
    <p className="eb-muted">第 {index+1} / {total} 个{queue?.isNew[index]?' · 新词':''} · {modeNote}</p>
    {mode==='recognition'&&<div className="eb-vocab-card"><h2 className="eb-english">{current.word}</h2>{current.phonetic?<p className="eb-muted">/{current.phonetic}/</p>:null}</div>}
    {mode==='recall'&&<div className="eb-vocab-card"><h2>{current.meaningZh}</h2><p className="eb-muted">请回忆英文单词</p></div>}
    {mode==='spelling'&&<div className="eb-vocab-card"><h2>{current.meaningZh}</h2><p className="eb-muted">根据释义拼写英文单词</p></div>}
    {mode==='cloze'&&<div className="eb-vocab-card"><p className="eb-english">{blankExample(current)}</p><p className="eb-muted">补全句子中的单词</p></div>}
    {(mode==='spelling'||mode==='cloze')&&!revealed?<div className="eb-row"><input value={answer} onChange={event=>setAnswer(event.target.value)} placeholder="输入英文单词" onKeyDown={event=>{if(event.key==='Enter')checkAnswer();}}/><button className="eb-primary" disabled={!answer.trim()} onClick={checkAnswer}>检查</button></div>:null}
    {!revealed&&mode!=='spelling'&&mode!=='cloze'?<button className="eb-primary" onClick={()=>setRevealed(true)}>显示答案</button>:null}
    {revealed&&<div className="eb-vocab-answer"><p className="eb-english">{current.word}</p>{current.phonetic?<p className="eb-muted">/{current.phonetic}/</p>:null}<p>{current.meaningZh}</p>{checked!==null?<p className={checked?'eb-vocab-ok':'eb-vocab-wrong'}>{checked?'✓ 拼写正确':'✗ 正确拼写：'+current.word}</p>:null}{current.example?<><p className="eb-muted">{current.example}</p>{current.exampleZh?<p className="eb-muted">{current.exampleZh}</p>:null}</>:null}{current.tags.length?<p className="eb-muted">标签：{current.tags.join(' · ')}</p>:null}<div className="eb-row"><button disabled={busy} onClick={()=>void grade('forgot')}>忘记</button><button disabled={busy} onClick={()=>void grade('hard')}>模糊</button><button className="eb-primary" disabled={busy} onClick={()=>void grade('good')}>认识</button></div></div>}
   </>}
  </div>}
 </section>;
}
