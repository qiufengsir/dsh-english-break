import type {ReadingLevel, ReadingLength, ReadingSettings, ReadingTopic} from './shared.js';

export type ArticleKind=ReadingTopic;
export type ArticleSourceType='builtin'|'imported'|'generated';
export type QuizType='main'|'detail'|'inference'|'vocab';
export interface ArticleSource {type:ArticleSourceType;note?:string;license?:string}
export interface ReadingArticle {version:1;id:string;title:string;kind:ArticleKind;level:ReadingLevel;paragraphs:string[];wordCount:number;source:ArticleSource;model?:{provider:string;model:string};createdAt:number;tags?:string[]}
export interface QuizQuestion {id:string;type:QuizType;prompt:string;options:string[];answerIndex:number;evidenceParagraph:number;explanation:string}
export interface ArticleQuiz {version:1;articleId:string;questions:QuizQuestion[];generatedAt:number;source:'builtin'|'ai'}
export interface ArticleProgress {status:'unread'|'reading'|'done';percent:number;lastParagraph:number;elapsedMs:number;vocabIds:string[];quiz?:{attempts:number;correct:number;total:number;lastAt:number};counted:boolean}
export interface ReadingStats {lastDay:string;streakDays:number;wordsRead:number;minutes:number;quizCorrect:number;quizTotal:number}
export interface ReadingUsage {day:string;articles:number;quizzes:number;explains:number;translations:number}
export interface ReadingProgressState {version:1;revision:number;items:Record<string,ArticleProgress>;stats:ReadingStats;usage:ReadingUsage}
export interface SentenceExplanation {translation:string;structure:string;notes:string[]}
export interface WordExplanation {word:string;phonetic?:string;partOfSpeech?:string;meaningZh:string;meaningEn?:string;example?:string}
export interface SentenceTranslation {source:string;zh:string}
export interface ArticleTranslationCache {version:1;articleId:string;paragraphs:SentenceTranslation[][];selections:Record<string,{source:string;zh:string;createdAt:number}>;updatedAt:number}
export interface TranslateParagraph {index:number;sentences:SentenceTranslation[]}
export interface TranslationResponse {articleId:string;paragraphs:TranslateParagraph[];selection?:{hash:string;source:string;zh:string};builtin:boolean;cached:boolean;usage:ReadingUsage}
export type ArticleMeta=Pick<ReadingArticle,'id'|'title'|'kind'|'level'|'wordCount'|'source'|'createdAt'> & {hasQuiz:boolean};

export class ReadingError extends Error {code:string;constructor(code:string,message:string){super(message);this.code=code;}}
export const readingError=(code:string,message:string)=>new ReadingError(code,message);

const kinds:ArticleKind[]=['daily','work','culture','general'];
const levels:ReadingLevel[]=['A2','B1','B2','C1','C2'];
const quizTypes:QuizType[]=['main','detail','inference','vocab'];
export const clampText=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
export const splitSentences=(text:string)=>text.trim().split(/(?<=[.!?]["'”’)]?)\s+/).map(sentence=>sentence.trim()).filter(Boolean);
export const translationHash=(text:string)=>{let hash=2166136261;for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16)+'-'+text.length;};
export function emptyTranslationCache(article:ReadingArticle):ArticleTranslationCache {
 return {version:1,articleId:article.id,paragraphs:article.paragraphs.map(()=>[]),selections:{},updatedAt:0};
}
export function translationFromRows(article:ReadingArticle,rows:unknown,now=Date.now()):ArticleTranslationCache {
 if(!Array.isArray(rows)||rows.length!==article.paragraphs.length)throw readingError('translation-invalid','译文段落数量不匹配');
 const paragraphs=article.paragraphs.map((paragraph,index)=>{
  const sentences=splitSentences(paragraph);const row=rows[index];
  if(!Array.isArray(row)||row.length!==sentences.length)throw readingError('translation-invalid','译文句子数量不匹配');
  return row.map((zh,position)=>{const text=clampText(zh,4000);if(!text)throw readingError('translation-invalid','译文不能为空');return {source:sentences[position],zh:text};});
 });
 return {version:1,articleId:article.id,paragraphs,selections:{},updatedAt:now};
}
export function validateTranslationCache(value:any,article:ReadingArticle):ArticleTranslationCache|null {
 if(!value||value.version!==1||value.articleId!==article.id||!Array.isArray(value.paragraphs))return null;
 if(value.paragraphs.length!==article.paragraphs.length)return null;
 for(let index=0;index<value.paragraphs.length;index++){
  const sentences=splitSentences(article.paragraphs[index]);const row=value.paragraphs[index];
  if(!Array.isArray(row))return null;
  if(row.length===0)continue;
  if(row.length!==sentences.length)return null;
  for(let position=0;position<row.length;position++){
   const item=row[position];if(!item||typeof item!=='object')return null;
   if(clampText(item.source,4000)!==sentences[position])return null;
   if(!clampText(item.zh,4000))return null;
  }
 }
 const selections:ArticleTranslationCache['selections']={};
 for(const [key,item] of Object.entries(value.selections??{})){if(item&&typeof item==='object'&&typeof (item as any).zh==='string'&&(item as any).zh.trim()){selections[key]={source:clampText((item as any).source,4000),zh:clampText((item as any).zh,4000),createdAt:Number.isFinite((item as any).createdAt)?(item as any).createdAt:0};}}
 return {version:1,articleId:article.id,paragraphs:value.paragraphs.map((row:any)=>row.map((item:any)=>({source:clampText(item.source,4000),zh:clampText(item.zh,4000)}))),selections,updatedAt:Number.isFinite(value.updatedAt)?value.updatedAt:0};
}
export function translationParagraphFromModel(raw:string,sentences:string[]):SentenceTranslation[] {
 const value=parseModelJson(raw);const rows=Array.isArray(value)?value:value?.translations;
 if(!Array.isArray(rows)||rows.length!==sentences.length)throw readingError('translation-invalid','译文数量与原文句子不一致');
 return rows.map((zh,index)=>{const text=clampText(zh,4000);if(!text)throw readingError('translation-invalid','译文不能为空');return {source:sentences[index],zh:text};});
}
export function translationTextFromModel(raw:string):string {
 let text='';
 try{const value=parseModelJson(raw);text=clampText(typeof value==='string'?value:value?.translation,2000);}catch{text=clampText(raw,2000);}
 if(!text)throw readingError('translation-invalid','没有收到可用的翻译');
 return text;
}
export const wordCountOf=(paragraphs:string[])=>paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length;

export function estimateLevel(paragraphs:string[]):ReadingLevel {
 const text=paragraphs.join(' ');
 const sentences=text.split(/[.!?]+/).map(s=>s.trim()).filter(Boolean);
 const words=text.split(/\s+/).filter(Boolean);
 const avg=sentences.length?words.length/sentences.length:words.length;
 const long=words.filter(w=>w.replace(/[^A-Za-z]/g,'').length>=7).length;
 const ratio=words.length?long/words.length:0;
 if(words.length<40){
  if(avg<=12&&ratio<0.2)return 'A2';
  if(avg<=17&&ratio<=0.35)return 'B1';
  if(avg<=23)return 'B2';
  if(avg<=30&&ratio<=0.6)return 'C1';
  return 'C2';
 }
 if(avg<=12&&ratio<0.2)return 'A2';
 if(avg<=17&&ratio<=0.35)return 'B1';
 if(avg<=23&&ratio<=0.5)return 'B2';
 if(avg<=28&&ratio<=0.6)return 'C1';
 return 'C2';
}
export function estimateMinutes(wordCount:number):number{return Math.max(1,Math.round(wordCount/120));}

/* Plain-text import: no HTML, bounded size, blank-line or line separated paragraphs. */
export function normaliseImportedParagraphs(raw:unknown):{paragraphs:string[];words:number} {
 if(typeof raw!=='string')throw readingError('article-invalid','请粘贴英文原文');
 const text=raw.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/[ \t]+\n/g,'\n').trim();
 if(text.length<40)throw readingError('article-invalid','原文太短，至少需要 40 个字符');
 if(text.length>20000)throw readingError('article-too-large','原文不能超过 20000 个字符');
 let blocks=text.split(/\n\s*\n/).map(block=>block.split('\n').map(line=>line.trim()).filter(Boolean).join(' ')).filter(Boolean);
 if(blocks.length===1){const lines=text.split('\n').map(line=>line.trim()).filter(Boolean);if(lines.length>1&&lines.every(line=>line.length<400))blocks=lines;}
 if(blocks.length>80)throw readingError('article-too-large','段落过多，请拆分后再导入');
 const paragraphs=blocks.map(block=>block.replace(/\s+/g,' ').trim()).filter(Boolean);
 const words=wordCountOf(paragraphs);
 if(words<20)throw readingError('article-invalid','原文太短，至少需要约 20 个单词');
 if(words>4000)throw readingError('article-too-large','原文不能超过约 4000 个单词');
 return {paragraphs,words};
}

export function parseModelJson(raw:string):any {
 const cleaned=String(raw??'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 try{return JSON.parse(cleaned);}catch{}
 const start=cleaned.indexOf('{'),end=cleaned.lastIndexOf('}');
 if(start>=0&&end>start){try{return JSON.parse(cleaned.slice(start,end+1));}catch{}}
 throw readingError('content-invalid','模型返回的内容无法解析');
}

export function normaliseArticle(value:any):ReadingArticle {
 const v=value?.article??value;
 if(!v||typeof v!=='object'||Array.isArray(v))throw readingError('article-invalid','没有收到可用的文章');
 const title=clampText(v.title,200);if(!title)throw readingError('article-invalid','文章缺少标题');
 const paragraphs=Array.isArray(v.paragraphs)?v.paragraphs.map((p:unknown)=>clampText(p,4000)).filter(Boolean):[];
 if(!paragraphs.length)throw readingError('article-invalid','文章缺少正文');
 const words=wordCountOf(paragraphs);
 if(words<40||words>1200)throw readingError('article-invalid','文章长度不在允许范围内');
 const kind=kinds.includes(v.kind)?v.kind:undefined;
 const level=levels.includes(v.level)?v.level:estimateLevel(paragraphs);
 return {version:1,id:'',title,kind:kind??'general',level,paragraphs,wordCount:words,source:{type:'generated'},createdAt:0,...(Array.isArray(v.tags)?{tags:v.tags.filter((t:unknown)=>typeof t==='string').slice(0,8)}:{})};
}
export function articleFromModel(raw:string,options:{id:string;kind:ArticleKind;level:ReadingLevel;source:ArticleSource;model?:{provider:string;model:string};now?:number}):ReadingArticle {
 const parsed=normaliseArticle(parseModelJson(raw));
 const article:ReadingArticle={...parsed,id:options.id,kind:options.kind,level:options.level,source:options.source,createdAt:options.now??Date.now()};
 if(options.model)article.model=options.model;
 return validateArticle(article);
}
export function validateArticle(value:any):ReadingArticle {
 const v=value;if(!v||v.version!==1)throw readingError('article-invalid','文章格式无效');
 if(typeof v.id!=='string'||!v.id.length||v.id.length>100)throw readingError('article-invalid','文章 ID 无效');
 if(typeof v.title!=='string'||!v.title.trim()||v.title.length>200)throw readingError('article-invalid','文章标题无效');
 if(!kinds.includes(v.kind))throw readingError('article-invalid','文章类型无效');
 if(!levels.includes(v.level))throw readingError('article-invalid','文章难度无效');
 if(!Array.isArray(v.paragraphs)||!v.paragraphs.length||v.paragraphs.length>80||!v.paragraphs.every((p:unknown)=>typeof p==='string'&&p.trim()&&p.length<=4000))throw readingError('article-invalid','文章段落无效');
 if(!Number.isInteger(v.wordCount)||v.wordCount<20||v.wordCount>4000)throw readingError('article-invalid','文章词数无效');
 if(!v.source||!['builtin','imported','generated'].includes(v.source.type))throw readingError('article-invalid','文章来源无效');
 if(!Number.isFinite(v.createdAt))throw readingError('article-invalid','文章时间无效');
 return structuredClone(v) as ReadingArticle;
}

export function validateQuiz(value:any,article:ReadingArticle):ArticleQuiz {
 const v=value?.quiz??value;
 if(!v||typeof v!=='object'||!Array.isArray(v.questions))throw readingError('quiz-invalid','没有收到可用的题目');
 const questions:QuizQuestion[]=[];
 for(let index=0;index<v.questions.length;index++){
  const q=v.questions[index];if(!q||typeof q!=='object')throw readingError('quiz-invalid','题目格式无效');
  const prompt=clampText(q.prompt,1000),explanation=clampText(q.explanation,2000);
  if(!prompt||!explanation)throw readingError('quiz-invalid','题目缺少题干或解析');
  if(!quizTypes.includes(q.type))throw readingError('quiz-invalid','题目类型无效');
  const options=Array.isArray(q.options)?q.options.map((o:unknown)=>clampText(o,400)).filter(Boolean):[];
  if(options.length!==4||new Set(options).size!==4)throw readingError('quiz-invalid','每道题需要 4 个不同选项');
  if(!Number.isInteger(q.answerIndex)||q.answerIndex<0||q.answerIndex>3)throw readingError('quiz-invalid','题目答案索引无效');
  if(!Number.isInteger(q.evidenceParagraph)||q.evidenceParagraph<0||q.evidenceParagraph>=article.paragraphs.length)throw readingError('quiz-invalid','题目依据段落无效');
  questions.push({id:'q'+(index+1),type:q.type,prompt,options,answerIndex:q.answerIndex,evidenceParagraph:q.evidenceParagraph,explanation});
 }
 if(questions.length<3||questions.length>5)throw readingError('quiz-invalid','每篇文章需要 3–5 道题');
 if(!questions.some(q=>q.type==='main'))throw readingError('quiz-invalid','题目需要包含主旨题');
 return {version:1,articleId:article.id,questions,generatedAt:Number.isFinite(v.generatedAt)?v.generatedAt:Date.now(),source:v.source==='builtin'?'builtin':'ai'};
}
export function quizFromModel(raw:string,article:ReadingArticle):ArticleQuiz {
 const parsed=validateQuiz(parseModelJson(raw),article);
 return {...parsed,articleId:article.id,generatedAt:Date.now(),source:'ai'};
}

export function validateSentenceExplanation(raw:string):SentenceExplanation {
 const v=parseModelJson(raw);const translation=clampText(v.translation,4000),structure=clampText(v.structure,2000);
 const notes=Array.isArray(v.notes)?v.notes.map((n:unknown)=>clampText(n,1000)).filter(Boolean).slice(0,6):[];
 if(!translation)throw readingError('explain-invalid','解释缺少译文');
 return {translation,structure,notes};
}
export function validateWordExplanation(raw:string,word:string):WordExplanation {
 const v=parseModelJson(raw);const meaningZh=clampText(v.meaningZh,600);
 if(!meaningZh)throw readingError('explain-invalid','解释缺少词义');
 return {word,phonetic:clampText(v.phonetic,80)||undefined,partOfSpeech:clampText(v.partOfSpeech,40)||undefined,meaningZh,meaningEn:clampText(v.meaningEn,600)||undefined,example:clampText(v.example,800)||undefined};
}

export function logicalDay(now=Date.now()):string {
 const shifted=new Date(now-4*3600*1000);const pad=(n:number)=>String(n).padStart(2,'0');
 return shifted.getFullYear()+'-'+pad(shifted.getMonth()+1)+'-'+pad(shifted.getDate());
}
export function budgetLimit(settings:ReadingSettings,kind:'article'|'quiz'|'explain'|'translation'):number {
 if(kind==='article')return settings.budgets.articlesPerDay;
 if(kind==='quiz')return settings.budgets.quizzesPerDay;
 if(kind==='translation')return settings.budgets.translationsPerDay;
 return settings.budgets.explainsPerDay;
}
export function readingLevelFor(settings:ReadingSettings):ReadingLevel {return settings.level==='auto'?'B1':settings.level;}
export function lengthSpec(length:ReadingLength):{paragraphs:[number,number];words:[number,number]} {
 return length==='short'?{paragraphs:[2,3],words:[120,220]}:length==='medium'?{paragraphs:[3,5],words:[220,360]}:{paragraphs:[4,6],words:[360,600]};
}
