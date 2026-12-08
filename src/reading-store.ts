import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {ReadingLevel,ReadingTopic} from './shared.js';
import {LIBRARY_ARTICLES,LIBRARY_QUIZZES} from './library.js';
import {
 ReadingError,readingError,normaliseImportedParagraphs,validateArticle,validateQuiz,estimateLevel,logicalDay,validateTranslationCache,type ReadingArticle,type ArticleQuiz,type ArticleMeta,type ArticleSource,type ArticleProgress,type ReadingProgressState,type ReadingStats,type ReadingUsage,type SentenceExplanation,type WordExplanation,type QuizQuestion,type ArticleTranslationCache
} from './reading.js';

interface StoredMeta {id:string;title:string;kind:ReadingTopic;level:ReadingLevel;wordCount:number;source:ArticleSource;createdAt:number}
interface LibraryFile {version:1;articles:StoredMeta[];requestIds:Record<string,string>;archived?:string[]}
const emptyLibrary=():LibraryFile=>({version:1,articles:[],requestIds:{}});
const emptyProgress=():ReadingProgressState=>({version:1,revision:0,items:{},stats:{lastDay:'',streakDays:0,wordsRead:0,minutes:0,quizCorrect:0,quizTotal:0},usage:{day:logicalDay(),articles:0,quizzes:0,explains:0,translations:0}});

const toMeta=(article:ReadingArticle,hasQuiz:boolean):ArticleMeta=>({id:article.id,title:article.title,kind:article.kind,level:article.level,wordCount:article.wordCount,source:article.source,createdAt:article.createdAt,hasQuiz});
const stored=(article:ReadingArticle):StoredMeta=>({id:article.id,title:article.title,kind:article.kind,level:article.level,wordCount:article.wordCount,source:article.source,createdAt:article.createdAt});
const previousDay=(day:string)=>{
 const date=new Date(day+'T12:00:00');
 if(Number.isNaN(date.getTime()))return '';
 date.setDate(date.getDate()-1);
 const pad=(n:number)=>String(n).padStart(2,'0');
 return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
};
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));
const number=(value:unknown,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;

export class ReadingStore {
 private library:LibraryFile=emptyLibrary();
 private progressState:ReadingProgressState=emptyProgress();
 private quizzes=new Set<string>();
 private queue:Promise<unknown>=Promise.resolve();
 private builtin=new Map(LIBRARY_ARTICLES.map(article=>[article.id,article]));
 constructor(readonly directory:string){}
 private async writeJson(file:string,value:unknown){const temp=file+'.'+randomUUID()+'.tmp';await fs.mkdir(path.dirname(file),{recursive:true});try{await fs.writeFile(temp,JSON.stringify(value),{mode:0o600});await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true});}}
 private enqueue<T>(fn:()=>Promise<T>):Promise<T>{const task=this.queue.then(fn);this.queue=task.catch(()=>{});return task;}
 async init(){
  await fs.mkdir(path.join(this.directory,'articles'),{recursive:true});
  await fs.mkdir(path.join(this.directory,'quizzes'),{recursive:true});
  await fs.mkdir(path.join(this.directory,'translations'),{recursive:true});
  try{const value=JSON.parse(await fs.readFile(path.join(this.directory,'library.json'),'utf8'));if(value?.version===1&&Array.isArray(value.articles))this.library={version:1,articles:value.articles.filter((meta:any)=>meta&&typeof meta.id==='string'),requestIds:value.requestIds??{},archived:Array.isArray(value.archived)?value.archived.filter((id:unknown)=>typeof id==='string'):[]};}catch(error:any){if(error?.code!=='ENOENT')throw error;}
  try{const value=JSON.parse(await fs.readFile(path.join(this.directory,'progress.json'),'utf8'));if(value?.version===1&&Number.isInteger(value.revision)&&value.items&&typeof value.items==='object')this.progressState={version:1,revision:value.revision,items:value.items,stats:{lastDay:String(value.stats?.lastDay??''),streakDays:number(value.stats?.streakDays,0),wordsRead:number(value.stats?.wordsRead,0),minutes:number(value.stats?.minutes,0),quizCorrect:number(value.stats?.quizCorrect,0),quizTotal:number(value.stats?.quizTotal,0)},usage:{day:String(value.usage?.day??logicalDay()),articles:number(value.usage?.articles,0),quizzes:number(value.usage?.quizzes,0),explains:number(value.usage?.explains,0),translations:number(value.usage?.translations,0)}};}catch(error:any){if(error?.code!=='ENOENT')throw error;}
  for(const id of Object.keys(LIBRARY_QUIZZES))this.quizzes.add(id);
  for(const meta of this.library.articles){try{await fs.access(path.join(this.directory,'quizzes',meta.id+'.json'));this.quizzes.add(meta.id);}catch{}}
 }
 list():ArticleMeta[]{const builtin=[...this.builtin.values()].map(article=>toMeta(article,this.quizzes.has(article.id)));const custom=this.library.articles.map(meta=>toMeta({...meta,version:1,paragraphs:[],source:meta.source} as ReadingArticle,this.quizzes.has(meta.id)));return [...builtin,...custom].sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));}
 progress():ReadingProgressState{return structuredClone(this.progressState);}
 stats():ReadingStats{return structuredClone(this.progressState.stats);}
 usage():ReadingUsage{const day=logicalDay();const usage=this.progressState.usage;return usage.day===day?{...usage}:{day,articles:0,quizzes:0,explains:0,translations:0};}
 requestCount():number{return this.library.articles.length;}
 archivedIds():string[]{return [...(this.library.archived??[])];}
 setArchived(ids:string[],archived:boolean):Promise<string[]>{
  return this.enqueue(async()=>{
   const valid=new Set(this.list().map(article=>article.id));
   if(ids.some(id=>!valid.has(id)))throw readingError('article-not-found','文库已更新，请刷新后重试');
   const next=new Set(this.archivedIds());
   for(const id of ids){
    if(archived)next.add(id);
    else next.delete(id);
   }
   const library={...this.library,archived:[...next]};
   await this.writeJson(path.join(this.directory,'library.json'),library);
   this.library=library;
   return this.archivedIds();
  });
 }
 async getArticle(id:string):Promise<ReadingArticle|null>{const builtin=this.builtin.get(id);if(builtin)return structuredClone(builtin);try{const value=JSON.parse(await fs.readFile(path.join(this.directory,'articles',id+'.json'),'utf8'));return validateArticle(value);}catch(error:any){if(error?.code==='ENOENT')return null;if(error instanceof ReadingError)throw error;throw readingError('article-invalid','文章文件无法读取');}}
 hasQuiz(id:string):boolean{return this.quizzes.has(id);}
 async getQuiz(id:string):Promise<ArticleQuiz|null>{const builtin=LIBRARY_QUIZZES[id];if(builtin){const article=this.builtin.get(id)!;return validateQuiz(structuredClone(builtin),article);}try{const value=JSON.parse(await fs.readFile(path.join(this.directory,'quizzes',id+'.json'),'utf8'));const article=await this.getArticle(id);if(!article)return null;return validateQuiz(value,article);}catch(error:any){if(error?.code==='ENOENT')return null;if(error instanceof ReadingError)throw error;throw readingError('quiz-invalid','题库文件无法读取');}}
 async importArticle(input:{text:string;title?:string;kind?:ReadingTopic;level?:ReadingLevel;note?:string;requestId?:string}):Promise<ReadingArticle>{
  if(input.requestId&&this.library.requestIds[input.requestId]){const existing=await this.getArticle(this.library.requestIds[input.requestId]);if(existing)return existing;}
  const {paragraphs,words}=normaliseImportedParagraphs(input.text);
  const title=(typeof input.title==='string'&&input.title.trim()?input.title.trim():paragraphs[0].split(/\s+/).slice(0,10).join(' ')).slice(0,200)||'导入阅读';
  const kind:ReadingTopic=['daily','work','culture','general'].includes(input.kind as string)?input.kind as ReadingTopic:'general';
  const level:ReadingLevel=input.level&&['A2','B1','B2','C1','C2'].includes(input.level)?input.level:estimateLevel(paragraphs);
  const article:ReadingArticle={version:1,id:'read-'+randomUUID(),title,kind,level,paragraphs,wordCount:words,source:{type:'imported',...(input.note?{note:input.note.slice(0,200)}:{})},createdAt:Date.now()};
  return this.addArticle(article,input.requestId);
 }
 async addGeneratedArticle(article:ReadingArticle):Promise<ReadingArticle>{return this.addArticle(validateArticle(article));}
 private addArticle(article:ReadingArticle,requestId?:string):Promise<ReadingArticle>{return this.enqueue(async()=>{await this.writeJson(path.join(this.directory,'articles',article.id+'.json'),article);this.library={...this.library,articles:[...this.library.articles,stored(article)],requestIds:{...this.library.requestIds,...(requestId?{[requestId]:article.id}:{})}};await this.writeJson(path.join(this.directory,'library.json'),this.library);return structuredClone(article);});}
 async saveQuiz(quiz:ArticleQuiz):Promise<ArticleQuiz>{const article=await this.getArticle(quiz.articleId);if(!article)throw readingError('article-not-found','文章不存在');const safe=validateQuiz(quiz,article);return this.enqueue(async()=>{await this.writeJson(path.join(this.directory,'quizzes',safe.articleId+'.json'),safe);this.quizzes.add(safe.articleId);return structuredClone(safe);});}
 async deleteArticle(id:string):Promise<boolean>{const article=this.builtin.get(id);if(article)return false;return this.enqueue(async()=>{const meta=this.library.articles.find(item=>item.id===id);if(!meta)return false;this.library={...this.library,archived:this.archivedIds().filter(item=>item!==id),articles:this.library.articles.filter(item=>item.id!==id),requestIds:Object.fromEntries(Object.entries(this.library.requestIds).filter(([,articleId])=>articleId!==id))};await this.writeJson(path.join(this.directory,'library.json'),this.library);for(const file of [path.join(this.directory,'articles',id+'.json'),path.join(this.directory,'quizzes',id+'.json'),path.join(this.directory,'explanations',id+'.json'),path.join(this.directory,'translations',id+'.json')])await fs.rm(file,{force:true});delete this.progressState.items[id];this.quizzes.delete(id);this.progressState.revision++;await this.writeJson(path.join(this.directory,'progress.json'),this.progressState);return true;});}
 async updateProgress(id:string,patch:{status?:'unread'|'reading'|'done';percent?:number;lastParagraph?:number;elapsedMs?:number}):Promise<ReadingProgressState>{const meta=await this.getArticle(id);if(!meta)throw readingError('article-not-found','文章不存在');return this.enqueue(async()=>{const state=this.progressState;const item:ArticleProgress=state.items[id]??{status:'unread',percent:0,lastParagraph:0,elapsedMs:0,vocabIds:[],counted:false};const next:ArticleProgress={...item};if(patch.status&&['unread','reading','done'].includes(patch.status))next.status=item.status==='done'||patch.status==='unread'?item.status:patch.status;if(typeof patch.percent==='number'&&Number.isFinite(patch.percent))next.percent=clamp(Math.max(item.percent,patch.percent),0,1);if(Number.isInteger(patch.lastParagraph)&&(patch.lastParagraph as number)>=0&&(patch.lastParagraph as number)<meta.paragraphs.length)next.lastParagraph=patch.lastParagraph as number;if(typeof patch.elapsedMs==='number'&&Number.isFinite(patch.elapsedMs))next.elapsedMs=Math.max(item.elapsedMs,clamp(patch.elapsedMs,0,86400000));const becameDone=next.status==='done'&&!item.counted;if(next.status==='done')next.percent=1;if(becameDone){next.counted=true;const day=logicalDay();const stats=state.stats;stats.wordsRead+=meta.wordCount;stats.minutes+=Math.max(1,Math.round(next.elapsedMs/60000));if(stats.lastDay!==day){stats.streakDays=stats.lastDay===previousDay(day)?stats.streakDays+1:1;stats.lastDay=day;}}state.items[id]=next;state.revision++;await this.writeJson(path.join(this.directory,'progress.json'),state);return structuredClone(state);});}
 async recordQuiz(id:string,correct:number,total:number):Promise<ReadingProgressState>{return this.enqueue(async()=>{const state=this.progressState;const item:ArticleProgress=state.items[id]??{status:'reading',percent:0,lastParagraph:0,elapsedMs:0,vocabIds:[],counted:false};item.quiz={attempts:(item.quiz?.attempts??0)+1,correct,total,lastAt:Date.now()};if(item.status==='unread')item.status='reading';state.items[id]=item;state.stats.quizCorrect+=correct;state.stats.quizTotal+=total;state.revision++;await this.writeJson(path.join(this.directory,'progress.json'),state);return structuredClone(state);});}
 async markVocab(id:string,cardId:string):Promise<void>{await this.enqueue(async()=>{const state=this.progressState;const item:ArticleProgress=state.items[id]??{status:'unread',percent:0,lastParagraph:0,elapsedMs:0,vocabIds:[],counted:false};if(!item.vocabIds.includes(cardId))item.vocabIds.push(cardId);state.items[id]=item;state.revision++;await this.writeJson(path.join(this.directory,'progress.json'),state);});}
 async recordUsage(kind:'article'|'quiz'|'explain'|'translation'):Promise<ReadingUsage>{return this.enqueue(async()=>{const day=logicalDay();const state=this.progressState;if(state.usage.day!==day)state.usage={day,articles:0,quizzes:0,explains:0,translations:0};if(kind==='article')state.usage.articles++;else if(kind==='quiz')state.usage.quizzes++;else if(kind==='explain')state.usage.explains++;else state.usage.translations++;await this.writeJson(path.join(this.directory,'progress.json'),state);return {...state.usage};});}
 private explanationPath(id:string){return path.join(this.directory,'explanations',id+'.json');}
 private translationPath(id:string){return path.join(this.directory,'translations',id+'.json');}
 async translations(id:string):Promise<ArticleTranslationCache|null>{const article=await this.getArticle(id);if(!article)return null;try{const value=JSON.parse(await fs.readFile(this.translationPath(id),'utf8'));return validateTranslationCache(value,article);}catch(error:any){if(error?.code==='ENOENT')return null;if(error instanceof ReadingError)throw error;throw readingError('translation-invalid','译文文件无法读取');}}
 async saveTranslations(cache:ArticleTranslationCache):Promise<void>{return this.enqueue(async()=>{await this.writeJson(this.translationPath(cache.articleId),cache);});}
 async explanations(id:string):Promise<{sentence:Record<string,SentenceExplanation>;word:Record<string,WordExplanation>}>{try{const value=JSON.parse(await fs.readFile(this.explanationPath(id),'utf8'));return {sentence:value.sentence??{},word:value.word??{}};}catch{return {sentence:{},word:{}};}}
 async saveExplanation(id:string,kind:'sentence'|'word',key:string,value:SentenceExplanation|WordExplanation):Promise<void>{return this.enqueue(async()=>{const current=await this.explanations(id);if(kind==='sentence')current.sentence[key]=value as SentenceExplanation;else current.word[key]=value as WordExplanation;await this.writeJson(this.explanationPath(id),{version:1,...current});});}
}
