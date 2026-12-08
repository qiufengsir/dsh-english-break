import React,{useEffect,useRef,useState} from 'react';
import type {ReadingArticle,ArticleQuiz,ArticleMeta,ArticleProgress,ReadingProgressState,ReadingUsage,ReadingStats,SentenceExplanation,WordExplanation,SentenceTranslation,TranslationResponse} from './reading.js';
import {splitSentences,translationHash} from './reading.js';
import {defaultReadingSettings,type ReadingSettings,type ReadingLevel,type ReadingLength,type ReadingTopic} from './shared.js';

type Call=(action:string,payload?:unknown)=>Promise<any>;
interface SourceLike {call:Call}
interface TranslationState {paragraphs:SentenceTranslation[][];selections:Record<string,{source:string;zh:string;createdAt:number}>;builtin:boolean}
interface ReadingStateResponse {articles:ArticleMeta[];archived?:string[];progress:ReadingProgressState;stats:ReadingStats;usage:ReadingUsage;settings:ReadingSettings;model:{provider:string;model:string}|null;wordCards:number}
interface ArticleResponse {article:ReadingArticle;quiz:ArticleQuiz|null;progress:ArticleProgress|null;explanations:{sentence:Record<string,SentenceExplanation>;word:Record<string,WordExplanation>};translations:TranslationState}
type Selection={kind:'sentence'|'word';paragraphIndex:number;sentenceIndex?:number;sentence:string;word?:string}
type View={name:'home'}|{name:'reader';id:string}|{name:'quiz';id:string}|{name:'done';id:string}|{name:'settings'};
const libraryTabs=[['queue','待读'],['done','已读'],['archive','归档']] as const;
const sourceLabels={builtin:'内置',imported:'手动导入',generated:'AI 生成'};
const newId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const wordOf=(token:string)=>token.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g,'');
const levelLabel=(level:ReadingLevel)=>level;
const kindLabel=(kind:ReadingTopic)=>kind==='daily'?'日常':kind==='work'?'工作':kind==='culture'?'文化':'通用';
const progressLabel=(item:ArticleProgress|undefined)=>{
 if(!item||item.status==='unread')return '未开始';
 if(item.status==='done')return '已完成'+(item.quiz?` · 正确 ${item.quiz.correct}/${item.quiz.total}`:'');
 return '阅读中 '+Math.round(item.percent*100)+'%';
};
const timeLabel=(wordCount:number)=>Math.max(1,Math.round(wordCount/120))+' 分钟';
const errorOf=(value:unknown)=>value instanceof Error?value.message:String(value);
const codeOf=(value:unknown)=>typeof value==='object'&&value&&'code'in value?String((value as {code?:unknown}).code??''):'';
const isModelError=(code:string,message:string)=>code==='model-unavailable'||code==='model-failure'||/没有可用的学习模型|模型服务|学习模型/.test(message);
const isBudgetError=(code:string)=>code==='budget-exhausted'||code==='ai-disabled';
const isTransport=(value:unknown)=>/Failed to fetch|fetch failed|NetworkError|Load failed|网络连接/i.test(errorOf(value));

function StatsBar({stats,usage}:{stats:ReadingStats;usage:ReadingUsage}){
 return <div className="eb-metrics"><div className="eb-metric"><strong>{stats.streakDays}</strong><span>连续天数</span></div><div className="eb-metric"><strong>{stats.wordsRead}</strong><span>已读词数</span></div><div className="eb-metric"><strong>{stats.quizTotal?Math.round(stats.quizCorrect/stats.quizTotal*100):0}%</strong><span>做题正确率</span></div><div className="eb-metric"><strong>{usage.articles}</strong><span>今日 AI 篇</span></div></div>;
}

export function ReadingView({source,side,open}:{source:SourceLike;side?:boolean;open?:()=>void}){
 const call=source.call;
 const [data,setData]=useState<ReadingStateResponse|null>(null);
 const [view,setView]=useState<View>({name:'home'});
 const [libraryTab,setLibraryTab]=useState<typeof libraryTabs[number][0]>('queue');
 const [sourceFilter,setSourceFilter]=useState<keyof typeof sourceLabels|'all'>('all');
 const [search,setSearch]=useState('');
 const [limit,setLimit]=useState(12);
 const [managing,setManaging]=useState(false);
 const [deleteTarget,setDeleteTarget]=useState<ArticleMeta|null>(null);
 const [article,setArticle]=useState<ArticleResponse|null>(null);
 const [loading,setLoading]=useState(false);
 const [busy,setBusy]=useState(false);
 const [stage,setStage]=useState('');
 const [error,setError]=useState<{message:string;code:string}|null>(null);
 const [retry,setRetry]=useState<(()=>void)|null>(null);
 const [notice,setNotice]=useState('');
 const [selection,setSelection]=useState<Selection|null>(null);
 const [explanation,setExplanation]=useState<{kind:'sentence'|'word';value:SentenceExplanation|WordExplanation;cached:boolean}|null>(null);
 const [explainBusy,setExplainBusy]=useState(false);
 const [importText,setImportText]=useState('');const [importTitle,setImportTitle]=useState('');
 const [importOpen,setImportOpen]=useState(false);const [genOpen,setGenOpen]=useState(false);
 const [importKind,setImportKind]=useState<ReadingTopic>('general');const [importLevel,setImportLevel]=useState<'auto'|ReadingLevel>('auto');
 const [importRights,setImportRights]=useState(false);
 const [genKind,setGenKind]=useState<ReadingTopic>('general');const [genLevel,setGenLevel]=useState<'auto'|ReadingLevel>('auto');const [genLength,setGenLength]=useState<ReadingLength>('short');
 const [settingsDraft,setSettingsDraft]=useState<ReadingSettings|null>(null);
 const [answers,setAnswers]=useState<number[]>([]);
 const [quizResult,setQuizResult]=useState<{correct:number;total:number;items:{correct:boolean;answerIndex:number;explanation:string;evidenceParagraph:number}[]}|null>(null);
 const [translations,setTranslations]=useState<TranslationState|null>(null);
 const [showTranslation,setShowTranslation]=useState(false);
 const [selectMode,setSelectMode]=useState(false);
 const [selected,setSelected]=useState<Set<string>>(new Set());
 const [quote,setQuote]=useState<{text:string;x:number;y:number}|null>(null);
 const [quoteTranslation,setQuoteTranslation]=useState('');
 const [quoteBusy,setQuoteBusy]=useState(false);
 const [translating,setTranslating]=useState<Set<number>>(new Set());
 const translatingParagraphs=useRef<Set<number>>(new Set());
 const readerRef=useRef<HTMLDivElement|null>(null);
 const quizRef=useRef<HTMLDivElement|null>(null);
 const readStarted=useRef(0);const lastSent=useRef(0);const progressTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const read=async(action:string,payload:Record<string,unknown>)=>{for(let attempt=0;;attempt++){try{return await call(action,payload);}catch(e){if(!isTransport(e)||attempt>=2)throw e;await sleep(500);}}};
 const refresh=async()=>{const next=await read('reading-state',{});setData(next);if(!settingsDraft)setSettingsDraft(next.settings);return next;};
 useEffect(()=>{void refresh().catch(e=>setError({message:errorOf(e),code:codeOf(e)}));},[]);
 useEffect(()=>{if(data&&!settingsDraft)setSettingsDraft(data.settings);},[data,settingsDraft]);
 useEffect(()=>{if(view.name==='quiz')requestAnimationFrame(()=>quizRef.current?.scrollIntoView({block:'start'}));},[view.name]);
 useEffect(()=>{if(view.name!=='reader')return;const container=readerRef.current?.closest('.eb-app') as HTMLElement|null;if(container)container.scrollTop=0;},[view.name,article?.article.id]);
 useEffect(()=>{
  const handler=()=>{
   if(view.name!=='reader'||selectMode)return;
   const selection=window.getSelection();const text=selection?.toString().trim()??'';
   if(!selection||selection.isCollapsed||text.length<2||text.length>2000)return;
   const root=readerRef.current;const anchor=selection.anchorNode;
   if(!root||!anchor||!root.contains(anchor))return;
   const rect=selection.getRangeAt(0).getBoundingClientRect();
   setQuote({text,x:Math.max(12,Math.min(window.innerWidth-280,rect.left)),y:Math.max(12,Math.min(window.innerHeight-160,rect.bottom+8))});
   setQuoteTranslation('');
  };
  document.addEventListener('selectionchange',handler);
  return ()=>document.removeEventListener('selectionchange',handler);
 },[view.name,selectMode]);
 const fail=(e:unknown,retryAction?:()=>void)=>{const transport=isTransport(e);setRetry(retryAction??null);setError({message:transport?'无法连接 DSH 宿主（Failed to fetch）：请求被中断。请确认 DeepSeek Harness 仍在运行，然后点「重试」；若仍失败请重启 DSH。':errorOf(e),code:transport?'transport':codeOf(e)});};
 const runJob=async(action:string,payload:Record<string,unknown>)=>{
  setBusy(true);setError(null);setRetry(null);setStage('准备中…');
  try{
   const id=newId();let started=false;
   for(let attempt=0;attempt<3&&!started;attempt++){
    try{await call(action,{...payload,id});started=true;}
    catch(e){if((e as {code?:string}).code==='generation-busy'){started=true;break;}if(!isTransport(e)||attempt===2)throw e;await sleep(700*(attempt+1));}
   }
   if(!started)throw new Error('无法启动阅读任务');
   for(;;){
    let job:any;
    for(let attempt=0;attempt<6;attempt++){
     try{job=await call('progress',{id});break;}
     catch(e){if(!isTransport(e)||attempt===5)throw e;await sleep(700);}
    }
    if(!job)throw new Error('无法读取阅读任务进度');
    if(job.status==='error'){const failure=new Error(job.error) as Error&{code?:string};failure.code=job.code;throw failure;}
    if(job.status==='done')return job.value;
    if(job.stage)setStage(job.stage);await sleep(350);
   }
  }finally{setBusy(false);setStage('');}
 };
 const openArticle=async(id:string)=>{
  setLoading(true);setError(null);setSelection(null);setExplanation(null);setQuizResult(null);setAnswers([]);setShowTranslation(false);setSelectMode(false);setSelected(new Set());setQuote(null);setQuoteTranslation('');
  try{const value=await read('reading-article',{id});setArticle(value);setTranslations(value.translations??null);setView({name:'reader',id});readStarted.current=Date.now();lastSent.current=0;void call('reading-progress',{id,status:'reading'}).catch(()=>{});}
  catch(e){fail(e);}finally{setLoading(false);}
 };
 const sentenceZh=(paragraphIndex:number,sentenceIndex:number)=>translations?.paragraphs[paragraphIndex]?.[sentenceIndex]?.zh??'';
 const applyTranslation=(value:TranslationResponse)=>{
  setTranslations(previous=>{
   const base=previous??{paragraphs:[],selections:{},builtin:false};
   const paragraphs=base.paragraphs.slice();
   for(const segment of value.paragraphs??[])paragraphs[segment.index]=segment.sentences;
   const selections={...base.selections};
   if(value.selection)selections[value.selection.hash]={source:value.selection.source,zh:value.selection.zh,createdAt:Date.now()};
   return {...base,paragraphs,selections,builtin:value.builtin??base.builtin};
  });
  if(!value.cached&&value.usage)setData(previous=>previous?{...previous,usage:value.usage}:previous);
 };
 const translateParagraph=async(paragraphIndex:number):Promise<boolean>=>{
  if(!article||!data)return false;
  if(translations?.paragraphs[paragraphIndex]?.length)return true;
  if(translatingParagraphs.current.has(paragraphIndex)||busy)return false;
  if(!data.settings.ai.translate)return false;
  translatingParagraphs.current.add(paragraphIndex);setTranslating(previous=>new Set(previous).add(paragraphIndex));
  try{const value=await runJob('reading-translate',{articleId:article.article.id,paragraphIndex});applyTranslation(value);return true;}
  catch(e){fail(e,()=>void translateParagraph(paragraphIndex));return false;}
  finally{translatingParagraphs.current.delete(paragraphIndex);setTranslating(previous=>{const next=new Set(previous);next.delete(paragraphIndex);return next;});}
 };
 const sentenceClick=(paragraphIndex:number,sentenceIndex:number,sentence:string)=>{
  if(selectMode){toggleSelected(paragraphIndex,sentenceIndex);return;}
  if(window.getSelection()?.toString().trim())return;
  setQuote(null);setQuoteTranslation('');setSelection({kind:'sentence',paragraphIndex,sentenceIndex,sentence});setExplanation(null);void updateProgress({lastParagraph:paragraphIndex});
  if(!sentenceZh(paragraphIndex,sentenceIndex)&&data?.settings.ai.translate)void translateParagraph(paragraphIndex);
 };
 const toggleSelected=(paragraphIndex:number,sentenceIndex:number)=>{
  setSelected(previous=>{const next=new Set(previous);const key=paragraphIndex+':'+sentenceIndex;if(next.has(key))next.delete(key);else next.add(key);return next;});
 };
 const translateSelected=async()=>{
  if(!article||!data||!selected.size)return;
  const missing=new Set<number>();
  for(const key of selected){const [paragraphIndex,sentenceIndex]=key.split(':').map(Number);if(!sentenceZh(paragraphIndex,sentenceIndex))missing.add(paragraphIndex);}
  if(missing.size&&!data.settings.ai.translate){fail(new Error('AI 翻译已在阅读设置中关闭，可在阅读设置中开启'),()=>void translateSelected());return;}
  for(const paragraphIndex of missing){if(!await translateParagraph(paragraphIndex))return;}
  setNotice(`已显示所选 ${selected.size} 句的译文`);
 };
 const captureSelection=()=>{
  if(selectMode)return;
  const selection=window.getSelection();const text=selection?.toString().trim()??'';
  if(!selection||selection.isCollapsed||text.length<2||text.length>2000){setQuote(null);setQuoteTranslation('');return;}
  const root=readerRef.current;const anchor=selection.anchorNode;
  if(!root||!anchor||!root.contains(anchor))return;
  const range=selection.getRangeAt(0);const rect=range.getBoundingClientRect();
  setQuote({text,x:Math.max(12,Math.min(window.innerWidth-280,rect.left)),y:Math.max(12,Math.min(window.innerHeight-160,rect.bottom+8))});setQuoteTranslation('');
 };
 const translateQuote=async()=>{
  if(!article||!data||!quote||quoteBusy)return;
  const hash=translationHash(quote.text);const cached=translations?.selections[hash];
  if(cached){setQuoteTranslation(cached.zh);return;}
  if(!data.settings.ai.translate){fail(new Error('AI 翻译已在阅读设置中关闭，可在阅读设置中开启'),()=>void translateQuote());return;}
  setQuoteBusy(true);setError(null);
  try{const value:TranslationResponse=await runJob('reading-translate',{articleId:article.article.id,text:quote.text});applyTranslation(value);setQuoteTranslation(value.selection?.zh??'');}
  catch(e){fail(e,()=>void translateQuote());}
  finally{setQuoteBusy(false);}
 };
 const updateProgress=async(patch:Record<string,unknown>)=>{if(!article)return;try{await call('reading-progress',{id:article.article.id,...patch});}catch{}};
 const scheduleProgress=(percent:number)=>{
  const send=()=>{progressTimer.current=null;lastSent.current=Date.now();void updateProgress({percent,elapsedMs:Date.now()-readStarted.current});};
  const wait=1500-(Date.now()-lastSent.current);
  if(wait<=0)send();
  else{if(progressTimer.current!==null)clearTimeout(progressTimer.current);progressTimer.current=setTimeout(send,wait);}
 };
 useEffect(()=>{
  if(view.name!=='reader')return;
  const body=readerRef.current;const container=body?.closest('.eb-app') as HTMLElement|null;
  if(!body||!container)return;
  const handler=()=>{
   const containerRect=container.getBoundingClientRect();const bodyRect=body.getBoundingClientRect();
   const bodyOffset=bodyRect.top-containerRect.top+container.scrollTop;
   const scrollable=Math.max(1,bodyRect.height-container.clientHeight);
   const percent=Math.min(1,Math.max(0,(container.scrollTop-bodyOffset)/scrollable));
   scheduleProgress(percent);
  };
  container.addEventListener('scroll',handler,{passive:true});handler();
  return ()=>{container.removeEventListener('scroll',handler);if(progressTimer.current!==null){clearTimeout(progressTimer.current);progressTimer.current=null;}};
 },[view.name,article?.article.id]);
 const finishReading=async()=>{if(!article)return;try{await call('reading-progress',{id:article.article.id,status:'done',percent:1,elapsedMs:Date.now()-readStarted.current});await refresh();setView({name:'done',id:article.article.id});}catch(e){fail(e);}};
 const explain=async(selectionValue:Selection)=>{
  if(!article)return;setExplainBusy(true);setError(null);
  try{
   const value=await runJob('reading-explain',{articleId:article.article.id,paragraphIndex:selectionValue.paragraphIndex,sentence:selectionValue.sentence,word:selectionValue.word??''});
   setExplanation({kind:value.kind,value:value.value,cached:value.cached});
  }catch(e){fail(e,()=>void explain(selectionValue));}finally{setExplainBusy(false);}
 };
 const addWord=async()=>{
  if(!article||!selection||selection.kind!=='word'||!explanation||explanation.kind!=='word')return;
  const value=explanation.value as WordExplanation;
  try{const result=await call('reading-word',{articleId:article.article.id,word:selection.word,context:selection.sentence,paragraphIndex:selection.paragraphIndex,sentence:selection.sentence,meaningZh:value.meaningZh,phonetic:value.phonetic,partOfSpeech:value.partOfSpeech,meaningEn:value.meaningEn,example:value.example});setNotice(result.added?'已加入「表达本」，按复习计划出现':'');}
  catch(e){fail(e);}
 };
 const importArticle=async()=>{
  if(!data)return;setBusy(true);setError(null);
  try{
   const result=await call('reading-import',{text:importText,title:importTitle,kind:importKind,...(importLevel==='auto'?{}:{level:importLevel}),requestId:newId()});
   setImportText('');setImportTitle('');setImportRights(false);await refresh();await openArticle(result.article.id);
  }catch(e){fail(e,()=>void importArticle());}finally{setBusy(false);}
 };
 async function loadOriginal(file:File){
  setError(null);
  try{
   if(file.size>80000)throw new Error('文件过大，请选择不超过 20000 字符的纯文本。');
   const original=await file.text();
   if(original.length>20000)throw new Error('原文不能超过 20000 个字符。');
   setImportText(original);
   if(!importTitle.trim())setImportTitle(file.name.replace(/\.txt$/i,'').slice(0,200));
   setImportRights(false);setGenOpen(false);setImportOpen(true);
  }catch(error){fail(error);}
 }
 async function archiveArticles(ids:string[],archived:boolean){
  if(!ids.length)return;
  setBusy(true);setError(null);
  try{
   const next=await call('reading-state',{archive:{ids,archived}}) as ReadingStateResponse;
   if(!Array.isArray(next.archived))throw new Error('请完全退出并重开 DSH，加载新版文库后再试。');
   setData(next);setNotice(archived?`已归档 ${ids.length} 篇`:`已恢复 ${ids.length} 篇`);
  }catch(error){fail(error);}
  finally{setBusy(false);}
 }
 async function deleteArticle(item:ArticleMeta){
  setBusy(true);setError(null);
  try{
   const result=await call('reading-delete',{id:item.id});
   if(!result.deleted)throw new Error('此文章已删除或无法删除');
   setDeleteTarget(null);
   await refresh();setNotice('已删除《'+item.title+'》');
  }catch(error){fail(error);}
  finally{setBusy(false);}
 }
 const generateArticle=async()=>{
  if(!data)return;setError(null);
  try{const value=await runJob('reading-generate',{...data.settings,kind:genKind,level:genLevel==='auto'?data.settings.level:genLevel,length:genLength});try{await refresh();}catch{}await openArticle(value.article.id);}
  catch(e){fail(e,()=>void generateArticle());}
 };
 const generateQuiz=async()=>{
  if(!article)return;setError(null);
  try{const value=await runJob('reading-quiz',{articleId:article.article.id});setArticle({...article,quiz:value.quiz});}
  catch(e){fail(e,()=>void generateQuiz());}
 };
 const submitQuiz=async()=>{
  if(!article||!article.quiz)return;setBusy(true);setError(null);
  try{const value=await call('reading-submit',{id:article.article.id,answers,attemptId:newId()});setQuizResult(value.result);await refresh();setTimeout(()=>quizRef.current?.scrollIntoView({block:'start',behavior:'smooth'}),60);}
  catch(e){fail(e);}finally{setBusy(false);}
 };
 const saveSettings=async()=>{
  if(!settingsDraft)return;try{const next=await call('reading-settings',{reading:settingsDraft});const saved=(next.settings??settingsDraft) as ReadingSettings;setData(previous=>previous?{...previous,settings:saved}:previous);setSettingsDraft(saved);setNotice('阅读设置已保存');}catch(e){fail(e);}
 };
 const refreshSettings=async()=>{const next=await refresh();setSettingsDraft(next.settings);};
 const articleProgress=(id:string)=>data?.progress.items[id];

 const reader=view.name==='reader'||view.name==='quiz'||view.name==='done'?article:null;
 const quizFilled=reader?.quiz?answers.length===reader.quiz.questions.length&&answers.every(value=>value>=0):false;
 const header = view.name==='home'?(
  <div className="eb-page-head"><div><h2>读一读</h2><p className="eb-muted">读一段原文，点句看译文。</p></div>{side&&open?<button onClick={open}>展开 ↗</button>:null}</div>
 ):null;
 const errorBanner=error?<div className="eb-error" role="alert"><p>{error.message}</p><div className="eb-row">{isModelError(error.code,error.message)?<button onClick={()=>setView({name:'settings'})}>去设置检查学习模型</button>:null}{isBudgetError(error.code)?<button onClick={()=>setView({name:'settings'})}>调整阅读设置</button>:null}{retry?<button className="eb-primary" onClick={()=>{const action=retry;setRetry(null);setError(null);action();}}>重试</button>:null}<button onClick={()=>{setError(null);setRetry(null);}}>关闭</button></div></div>:null;
 const noticeLine=notice?<p role="status" className="eb-status">{notice}</p>:null;

 if(!data)return <section className={'eb-read '+(side?'eb-side':'')}><h2>读一读</h2><p role="status">{loading?'正在读取阅读数据…':error?'无法读取阅读数据':'正在读取阅读数据…'}{error?<span> {error.message}</span>:null}</p>{error?<button onClick={()=>{void refresh().catch(fail);}}>重试</button>:null}</section>;

 const archived=new Set(data.archived??[]);
 const shelves={queue:[] as ArticleMeta[],done:[] as ArticleMeta[],archive:[] as ArticleMeta[]};
 for(const item of data.articles){
  const tab=archived.has(item.id)?'archive':articleProgress(item.id)?.status==='done'?'done':'queue';
  shelves[tab].push(item);
 }
 const nextArticle=shelves.queue.find(item=>articleProgress(item.id)?.status==='reading')??shelves.queue[0];
 const visible=shelves[libraryTab].filter(item=>(sourceFilter==='all'||sourceFilter===item.source.type)&&item.title.toLowerCase().includes(search.trim().toLowerCase()));
 if(libraryTab!=='queue')visible.reverse();

 const home=(
  <>
   <StatsBar stats={data.stats} usage={data.usage}/>
   {noticeLine}
   <div className="eb-actionbar"><button className="eb-primary" onClick={()=>{if(nextArticle)void openArticle(nextArticle.id);}} disabled={!nextArticle||busy||loading}>继续阅读</button><button onClick={()=>{setImportOpen(open=>!open);setGenOpen(false);}}>粘贴原文</button><button onClick={()=>{setGenOpen(open=>!open);setImportOpen(false);}} disabled={busy}>AI 生成一篇</button></div>
   {busy&&<p className="eb-status" role="status">{stage||'正在生成…'}</p>}
   {importOpen&&<div className="eb-read-form"><label className="eb-read-file">选择 TXT 文件<input type="file" accept=".txt,text/plain" disabled={busy} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void loadOriginal(file);}} /></label><label>粘贴英文原文<textarea value={importText} onChange={event=>setImportText(event.target.value)} maxLength={20000} placeholder="把想读的英文原文粘贴到这里（纯文本，40–20000 字符）"/></label><label>标题（可选）<input value={importTitle} onChange={event=>setImportTitle(event.target.value)} maxLength={200} placeholder="不填则自动取开头"/></label><div className="eb-row"><label className="eb-inline">类型<select value={importKind} onChange={event=>setImportKind(event.target.value as ReadingTopic)}><option value="daily">日常</option><option value="work">工作</option><option value="culture">文化</option><option value="general">通用</option></select></label><label className="eb-inline">难度<select value={importLevel} onChange={event=>setImportLevel(event.target.value as 'auto'|ReadingLevel)}><option value="auto">自动判断</option><option value="A2">A2</option><option value="B1">B1</option><option value="B2">B2</option><option value="C1">C1（进阶）</option><option value="C2">C2（高阶）</option></select></label></div><label className="eb-check"><input type="checkbox" checked={importRights} onChange={event=>setImportRights(event.target.checked)}/>我确认对这段文本有使用与练习的权利</label><div className="eb-row"><button className="eb-primary" disabled={!importText.trim()||!importRights||busy} onClick={()=>void importArticle()}>导入并开始阅读</button><button onClick={()=>setImportOpen(false)}>取消</button></div></div>}
   {genOpen&&<div className="eb-read-form"><p className="eb-muted">AI 原创分级短文，非真实新闻。今日剩余 {Math.max(0,data.settings.budgets.articlesPerDay-data.usage.articles)} 篇。</p><div className="eb-row"><label className="eb-inline">主题<select value={genKind} onChange={event=>setGenKind(event.target.value as ReadingTopic)}><option value="daily">日常</option><option value="work">工作</option><option value="culture">文化</option><option value="general">通用</option></select></label><label className="eb-inline">难度<select value={genLevel} onChange={event=>setGenLevel(event.target.value as 'auto'|ReadingLevel)}><option value="auto">跟随阅读设置</option><option value="A2">A2</option><option value="B1">B1</option><option value="B2">B2</option><option value="C1">C1（进阶）</option><option value="C2">C2（高阶）</option></select></label><label className="eb-inline">长度<select value={genLength} onChange={event=>setGenLength(event.target.value as ReadingLength)}><option value="short">短（约 2 分钟）</option><option value="medium">中（约 3 分钟）</option><option value="long">长（约 5 分钟）</option></select></label></div><div className="eb-row"><button className="eb-primary" disabled={busy||!data.settings.ai.article} onClick={()=>void generateArticle()}>生成并阅读</button><button onClick={()=>setGenOpen(false)}>取消</button></div></div>}
   <section className="eb-read-list" aria-label="我的文库">
    <div className="eb-row"><h3>我的文库</h3><button aria-pressed={managing} onClick={()=>{setManaging(value=>!value);setDeleteTarget(null);}}>{managing?'完成管理':'管理文库'}</button></div>
    <div className="eb-segmented eb-library-filters" role="group" aria-label="阅读状态">
     {libraryTabs.map(([id,label])=><button key={id} aria-pressed={libraryTab===id} onClick={()=>{setLibraryTab(id);setLimit(12);setDeleteTarget(null);}}>{label} {shelves[id].length}</button>)}
    </div>
    <div className="eb-library-filters">
     <label>搜索标题<input value={search} onChange={event=>{setSearch(event.target.value);setLimit(12);}} /></label>
     <label>来源<select value={sourceFilter} onChange={event=>{setSourceFilter(event.target.value as typeof sourceFilter);setLimit(12);}}>
      <option value="all">全部来源</option>{Object.entries(sourceLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
     </select></label>
    </div>
    {managing&&libraryTab==='done'&&visible.length>0&&<button disabled={busy} onClick={()=>void archiveArticles(visible.slice(0,5000).map(item=>item.id),true)}>归档当前筛选的已读文章（{Math.min(visible.length,5000)}）</button>}
    {deleteTarget&&<div className="eb-error" role="alert"><p>删除《{deleteTarget.title}》会移除文章、阅读进度及译文和题目缓存。</p><button disabled={busy} onClick={()=>void deleteArticle(deleteTarget)}>确认删除</button> <button onClick={()=>setDeleteTarget(null)}>取消</button></div>}
    {!visible.length&&<p className="eb-muted">{search||sourceFilter!=='all'?'没有符合筛选条件的文章。':libraryTab==='queue'?'待读已清空。可以粘贴你想读的英文原文，或让 AI 生成一篇。':libraryTab==='done'?'读完的文章会出现在这里。':'归档的文章可以在这里恢复。'}</p>}
    <div className="eb-read-cards">{visible.slice(0,limit).map(item=>{
     const progress=articleProgress(item.id);
     const openLabel=progress?.status==='done'?'重读':progress?.status==='reading'?'继续阅读':'开始阅读';
     return <article key={item.id} className="eb-read-card">
      <div className="eb-row"><strong>{item.title}</strong><span className="eb-tag">{kindLabel(item.kind)} · {item.level} · {sourceLabels[item.source.type]}</span></div>
      <p className="eb-muted">{item.wordCount} 词 · {timeLabel(item.wordCount)} · {progressLabel(progress)}</p>
      <div className="eb-row"><button disabled={busy||loading} onClick={()=>void openArticle(item.id)}>{openLabel}</button>
       {item.hasQuiz&&<span className="eb-tag">有题</span>}
       {managing&&<button disabled={busy} onClick={()=>void archiveArticles([item.id],libraryTab!=='archive')}>{libraryTab==='archive'?'恢复文章':'归档文章'}</button>}
       {managing&&item.source.type!=='builtin'&&<button disabled={busy} onClick={()=>setDeleteTarget(item)}>删除文章</button>}
      </div>
     </article>;
    })}</div>
    {visible.length>limit&&<button onClick={()=>setLimit(value=>value+12)}>加载更多（{limit}/{visible.length}）</button>}
   </section>
   <div className="eb-read-settings"><button onClick={()=>setView({name:'settings'})}>阅读设置</button></div>
  </>
 );

 const selectedSentenceZh=selection?.kind==='sentence'?sentenceZh(selection.paragraphIndex,selection.sentenceIndex??-1):'';
 const selectedSentenceBusy=selection?.kind==='sentence'&&translating.has(selection.paragraphIndex);
 const readerView=reader?(
  <>
   <div className="eb-row eb-read-top"><div><button onClick={()=>setView({name:'home'})}>← 文库</button> <strong>{reader.article.title}</strong></div><div className="eb-row">{side&&open?<button onClick={open}>展开 ↗</button>:null}<span className="eb-tag">{kindLabel(reader.article.kind)} · {reader.article.level} · {reader.article.wordCount} 词 · {timeLabel(reader.article.wordCount)}</span>{reader.article.source.type==='generated'?<span className="eb-tag">AI 原创</span>:reader.article.source.type==='imported'?<span className="eb-tag">导入原文</span>:<span className="eb-tag">{reader.article.source.license==='public-domain'?'公版':'原创'}</span>}</div></div>
   {noticeLine}
   <div className="eb-read-progress"><div style={{width:Math.round((reader.progress?.percent??0)*100)+'%'}}/></div>
   {side?<p className="eb-muted">侧栏简读；展开可看完整阅读与做题。</p>:null}
   <div className="eb-row eb-read-toolbar">
    <button aria-pressed={showTranslation} onClick={()=>setShowTranslation(value=>!value)}>{showTranslation?'隐藏译文':'显示译文'}</button>
    <button aria-pressed={selectMode} onClick={()=>{setSelectMode(value=>!value);setSelected(new Set());setSelection(null);setExplanation(null);}}>{selectMode?'退出多选':'多选句子'}</button>
   </div>
   <div className="eb-read-body" ref={readerRef} onMouseUp={captureSelection} onScroll={event=>{
    const element=event.currentTarget;
    const max=element.scrollHeight-element.clientHeight;const percent=max>0?Math.min(1,Math.max(0,element.scrollTop/max)):0;
    scheduleProgress(percent);
   }}>
    {reader.article.paragraphs.map((paragraph,paragraphIndex)=><p key={paragraphIndex} className="eb-read-paragraph">
     {splitSentences(paragraph).map((sentence,sentenceIndex)=>{const key=paragraphIndex+':'+sentenceIndex;const isSelected=selected.has(key);const zh=sentenceZh(paragraphIndex,sentenceIndex);return <React.Fragment key={key}>
      <span className={'eb-read-sentence'+(selection?.kind==='sentence'&&selection.paragraphIndex===paragraphIndex&&selection.sentence===sentence?' eb-selected':'')+(selectMode?' eb-selectable':'')+(isSelected?' eb-checked':'')} role="button" tabIndex={0} aria-pressed={selectMode?isSelected:undefined} onClick={()=>sentenceClick(paragraphIndex,sentenceIndex,sentence)} onKeyDown={event=>{if(event.key==='Enter')sentenceClick(paragraphIndex,sentenceIndex,sentence);}}>
       {selectMode?<span className="eb-read-check" aria-hidden="true">{isSelected?'✓':'○'}</span>:null}
       {sentence.split(/(\s+)/).map((token,index)=>{
        if(!token.trim())return token;
        const word=wordOf(token);if(!word)return <span key={index}>{token}</span>;
        return <span key={index} className={'eb-read-word'+(selection?.kind==='word'&&selection.word?.toLowerCase()===word.toLowerCase()&&selection.paragraphIndex===paragraphIndex?' eb-selected':'')} role="button" tabIndex={-1} onClick={event=>{if(selectMode)return;event.stopPropagation();setQuote(null);setQuoteTranslation('');setSelection({kind:'word',paragraphIndex,sentenceIndex,sentence,word});setExplanation(null);}}>{token}</span>;
       })}{' '}
      </span>
      {(showTranslation||isSelected)&&zh?<span className="eb-read-sentence-zh"><span className="eb-read-translation-mark" aria-hidden="true">译</span>{zh}</span>:null}
     </React.Fragment>;})}
    </p>)}
   </div>
   {selectMode?<div className="eb-read-sticky"><div className="eb-row"><span>已选 {selected.size} 句{busy?' · '+(stage||'正在翻译…'):' · 已有译文立即显示'}</span><div className="eb-row"><button className="eb-primary" disabled={!selected.size||busy} onClick={()=>void translateSelected()}>翻译所选</button><button disabled={busy} onClick={()=>setSelected(new Set())}>清除</button><button onClick={()=>{setSelectMode(false);setSelected(new Set());}}>退出多选</button></div></div></div>:null}
   {quote?<div className="eb-read-quote" role="dialog" aria-label="翻译选中文本" style={{left:quote.x,top:quote.y}}><p>“{quote.text.length>90?quote.text.slice(0,90)+'…':quote.text}”</p>{quoteTranslation?<p className="eb-read-quote-zh">{quoteTranslation}</p>:<button disabled={quoteBusy||busy} onClick={()=>void translateQuote()}>{quoteBusy?'正在翻译…':'翻译选中'}</button>}<button onClick={()=>{setQuote(null);setQuoteTranslation('');window.getSelection()?.removeAllRanges();}}>关闭</button></div>:null}
   {selection&&<div className="eb-read-panel">
    <div className="eb-row"><strong>{selection.kind==='word'?selection.word:selection.sentence}</strong><button onClick={()=>{setSelection(null);setExplanation(null);}}>关闭</button></div>
    {selection.kind==='sentence'?<div className="eb-read-panel-translation" aria-live="polite"><strong>译文</strong>{selectedSentenceZh?<p>{selectedSentenceZh}</p>:<p className="eb-muted">{selectedSentenceBusy?'正在翻译本段…':data.settings.ai.translate?'还没有译文，点下方按段翻译。':'AI 翻译已关闭，可在阅读设置中开启'}</p>}{!selectedSentenceZh&&data.settings.ai.translate&&!selectedSentenceBusy?<button disabled={busy} onClick={()=>void translateParagraph(selection.paragraphIndex)}>翻译本段</button>:null}</div>:null}
    <div className="eb-row">{selection.kind==='sentence'?<button disabled={explainBusy||busy||!data.settings.ai.explain} onClick={()=>void explain(selection)}>{explainBusy?'正在解释…':'AI 解释这句'}</button>:<><button disabled={explainBusy||busy||!data.settings.ai.explain} onClick={()=>void explain(selection)}>{explainBusy?'正在解释…':'AI 解释这个词'}</button><button disabled={!explanation||explanation.kind!=='word'} onClick={()=>void addWord()}>加入生词本</button></>}</div>
    {explainBusy?<p className="eb-muted">{stage||'正在等待模型…'}</p>:null}
    {explanation?<div className="eb-read-explanation">{explanation.kind==='sentence'?<><p>{(explanation.value as SentenceExplanation).translation}</p>{(explanation.value as SentenceExplanation).structure?<p className="eb-muted">{(explanation.value as SentenceExplanation).structure}</p>:null}<ul>{((explanation.value as SentenceExplanation).notes??[]).map((note,index)=><li key={index}>{note}</li>)}</ul></>:<><p><strong>{(explanation.value as WordExplanation).meaningZh}</strong>{(explanation.value as WordExplanation).partOfSpeech?<span className="eb-muted"> · {(explanation.value as WordExplanation).partOfSpeech}</span>:null}{(explanation.value as WordExplanation).phonetic?<span className="eb-muted"> /{(explanation.value as WordExplanation).phonetic}/</span>:null}</p>{(explanation.value as WordExplanation).example?<p className="eb-muted">{(explanation.value as WordExplanation).example}</p>:null}</>}</div>:null}
   </div>}
   <div className="eb-row eb-read-actions"><button className="eb-primary" onClick={()=>void finishReading()}>读完了</button>{reader.quiz?<button disabled={busy} onClick={()=>{setAnswers([]);setQuizResult(null);setView({name:'quiz',id:reader.article.id});}}>做理解题</button>:<button disabled={busy||!data.settings.ai.quiz} onClick={()=>void generateQuiz()}>{busy?'正在生成题…':'生成理解题'}</button>}</div>
  </>
 ):null;

 const quizView=reader&&reader.quiz?(
  <div className="eb-read-quiz" ref={quizRef}>
   <div className="eb-row eb-read-top"><div><button onClick={()=>setView({name:'reader',id:reader.article.id})}>← 返回原文</button> <strong>{reader.article.title}</strong></div><div className="eb-row">{side&&open?<button onClick={open}>展开 ↗</button>:null}<span className="eb-tag">{quizResult?'已完成':'阅读理解'}</span></div></div>
   {noticeLine}
   {reader.quiz.questions.map((question,index)=><article key={question.id} className="eb-read-question"><h3>{index+1}. {question.prompt}</h3><div className="eb-read-options">{question.options.map((option,optionIndex)=><button key={optionIndex} aria-pressed={answers[index]===optionIndex} disabled={!!quizResult} className={quizResult?(optionIndex===question.answerIndex?'eb-correct':answers[index]===optionIndex?'eb-wrong':''):''} onClick={()=>{const next=[...answers];next[index]=optionIndex;setAnswers(next);}}>{String.fromCharCode(65+optionIndex)}. {option}{!quizResult&&answers[index]===optionIndex?<span className="eb-option-check" aria-hidden="true">✓</span>:null}</button>)}</div>{quizResult?<div className="eb-read-quiz-result"><p>{quizResult.items[index].correct?'✓ 正确':'✗ 错了，正确答案是 '+String.fromCharCode(65+quizResult.items[index].answerIndex)}</p><blockquote>{reader.article.paragraphs[quizResult.items[index].evidenceParagraph]}</blockquote><p className="eb-muted">{quizResult.items[index].explanation}</p></div>:null}</article>)}
   <div className="eb-read-sticky">
    {quizResult?<div className="eb-row"><span>得分 {quizResult.correct}/{quizResult.total} · 每题下方有答案与解析</span><div className="eb-row"><button onClick={()=>quizRef.current?.scrollIntoView({block:'start',behavior:'smooth'})}>回到题目</button><button className="eb-primary" onClick={()=>void finishReading()}>完成这篇阅读</button><button onClick={()=>setView({name:'reader',id:reader.article.id})}>回原文复盘</button></div></div>
    :<div className="eb-row"><span className="eb-muted">已答 {answers.filter(value=>Number.isInteger(value)).length}/{reader.quiz.questions.length} · 提交后显示答案与解析</span><div className="eb-row"><button onClick={()=>setView({name:'reader',id:reader.article.id})}>先回原文</button><button className="eb-primary" disabled={!quizFilled||busy} onClick={()=>void submitQuiz()}>{busy?'正在判分…':'提交答案'}</button></div></div>}
   </div>
  </div>
 ):reader?<p role="status">这篇文章还没有题目。<button onClick={()=>void generateQuiz()} disabled={busy}>生成题目</button></p>:null;

 const doneView=reader?(
  <div className="eb-read-hero"><h2>读完啦</h2><p>{reader.article.title}</p><p className="eb-muted">{reader.article.wordCount} 词 · 已计入阅读档案</p><div className="eb-row"><button className="eb-primary" onClick={()=>{setView({name:'home'});void refresh();}}>回文库</button>{reader.quiz?<button onClick={()=>setView({name:'quiz',id:reader.article.id})}>再做题</button>:null}</div></div>
 ):null;

 const settingsView=settingsDraft?(
  <>
   <div className="eb-row eb-read-top"><div><h2>阅读设置</h2><p className="eb-muted">难度、目标与 AI 用量。</p></div><div className="eb-row">{side&&open?<button onClick={open}>展开 ↗</button>:null}<button onClick={()=>setView({name:'home'})}>← 返回文库</button></div></div>
   {noticeLine}
   <div className="eb-read-form">
    <div className="eb-row"><label className="eb-inline">默认难度<select value={settingsDraft.level} onChange={event=>setSettingsDraft({...settingsDraft,level:event.target.value as 'auto'|ReadingLevel})}><option value="auto">自动（B1）</option><option value="A2">A2</option><option value="B1">B1</option><option value="B2">B2</option><option value="C1">C1（进阶）</option><option value="C2">C2（高阶）</option></select></label><label className="eb-inline">默认长度<select value={settingsDraft.length} onChange={event=>setSettingsDraft({...settingsDraft,length:event.target.value as ReadingLength})}><option value="short">短</option><option value="medium">中</option><option value="long">长</option></select></label></div>
    <label>主题偏好（可多选，留空表示不限）</label><div className="eb-row">{(['daily','work','culture','general'] as ReadingTopic[]).map(topic=><button key={topic} aria-pressed={settingsDraft.topics.includes(topic)} onClick={()=>setSettingsDraft({...settingsDraft,topics:settingsDraft.topics.includes(topic)?settingsDraft.topics.filter(item=>item!==topic):[...settingsDraft.topics,topic]})}>{kindLabel(topic)}</button>)}</div>
    <div className="eb-row"><label className="eb-inline">每日目标（篇）<input type="number" min={0} max={10} value={settingsDraft.dailyGoal.articles} onChange={event=>setSettingsDraft({...settingsDraft,dailyGoal:{...settingsDraft.dailyGoal,articles:Number(event.target.value)||0}})}/></label><label className="eb-inline">每日目标（分钟）<input type="number" min={1} max={60} value={settingsDraft.dailyGoal.minutes} onChange={event=>setSettingsDraft({...settingsDraft,dailyGoal:{...settingsDraft.dailyGoal,minutes:Number(event.target.value)||1}})}/></label></div>
    <hr/>
    <label className="eb-check"><input type="checkbox" checked={settingsDraft.ai.article} onChange={event=>setSettingsDraft({...settingsDraft,ai:{...settingsDraft.ai,article:event.target.checked}})}/>允许 AI 生成文章</label>
    <label className="eb-check"><input type="checkbox" checked={settingsDraft.ai.quiz} onChange={event=>setSettingsDraft({...settingsDraft,ai:{...settingsDraft.ai,quiz:event.target.checked}})}/>允许 AI 出理解题</label>
    <label className="eb-check"><input type="checkbox" checked={settingsDraft.ai.explain} onChange={event=>setSettingsDraft({...settingsDraft,ai:{...settingsDraft.ai,explain:event.target.checked}})}/>允许 AI 解释句子/生词</label>
    <label className="eb-check"><input type="checkbox" checked={settingsDraft.ai.translate} onChange={event=>setSettingsDraft({...settingsDraft,ai:{...settingsDraft.ai,translate:event.target.checked}})}/>允许 AI 翻译（内置文章译文始终免费）</label>
    <div className="eb-row"><label className="eb-inline">每天生成文章上限<input type="number" min={0} max={20} value={settingsDraft.budgets.articlesPerDay} onChange={event=>setSettingsDraft({...settingsDraft,budgets:{...settingsDraft.budgets,articlesPerDay:Number(event.target.value)||0}})}/></label><label className="eb-inline">出题上限<input type="number" min={0} max={20} value={settingsDraft.budgets.quizzesPerDay} onChange={event=>setSettingsDraft({...settingsDraft,budgets:{...settingsDraft.budgets,quizzesPerDay:Number(event.target.value)||0}})}/></label><label className="eb-inline">AI 解释上限<input type="number" min={0} max={200} value={settingsDraft.budgets.explainsPerDay} onChange={event=>setSettingsDraft({...settingsDraft,budgets:{...settingsDraft.budgets,explainsPerDay:Number(event.target.value)||0}})}/></label><label className="eb-inline">AI 翻译上限<input type="number" min={0} max={100} value={settingsDraft.budgets.translationsPerDay} onChange={event=>setSettingsDraft({...settingsDraft,budgets:{...settingsDraft.budgets,translationsPerDay:Number(event.target.value)||0}})}/></label></div>
    <p className="eb-muted">今日用量：文章 {data.usage.articles}/{settingsDraft.budgets.articlesPerDay} · 题目 {data.usage.quizzes}/{settingsDraft.budgets.quizzesPerDay} · 解释 {data.usage.explains}/{settingsDraft.budgets.explainsPerDay} · 翻译 {data.usage.translations}/{settingsDraft.budgets.translationsPerDay}。</p>
    <div className="eb-row"><button className="eb-primary" onClick={()=>void saveSettings()}>保存阅读设置</button><button onClick={()=>void refreshSettings()}>恢复当前设置</button></div>
   </div>
  </>
 ):null;

 return <section className={'eb-read '+(side?'eb-side':'')} tabIndex={0} aria-label="英语阅读面板">
  {header}
  {errorBanner}
  {view.name==='home'?home:view.name==='settings'?settingsView:view.name==='quiz'?quizView:view.name==='done'?doneView:readerView}
  {loading?<p className="eb-status" role="status">正在读取文章…</p>:null}
 </section>;

}
