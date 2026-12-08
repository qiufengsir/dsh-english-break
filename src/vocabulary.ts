import {logicalDay} from './reading.js';

export type VocabGrade='forgot'|'hard'|'good';
export type VocabSource='manual'|'import'|'reading'|'ai'|'builtin';
export type ReviewMode='recognition'|'recall'|'spelling'|'cloze';

export interface VocabWord {
 version:1;
 id:string;
 word:string;
 phonetic?:string;
 partOfSpeech?:string;
 meaningZh:string;
 meaningEn?:string;
 example?:string;
 exampleZh?:string;
 tags:string[];
 source:VocabSource;
 createdAt:number;
 updatedAt:number;
 stage:number;
 due:number;
 lapses:number;
 reviews:number;
 lastReviewedAt?:number;
 lastGrade?:VocabGrade;
}

export interface VocabSettings {
 newPerDay:number;
 reviewsPerDay:number;
 ai:{enrich:boolean;enrichPerDay:number};
 modes:ReviewMode[];
}

export interface VocabUsage {day:string;reviews:number;newLearned:number;enriched:number}
export interface VocabStats {lastDay:string;streakDays:number;reviews:number;newWords:number}
export interface VocabCounts {total:number;due:number;newAvailable:number;mastered:number}
export interface VocabState {version:1;revision:number;words:VocabWord[];settings:VocabSettings;usage:VocabUsage;stats:VocabStats}
export interface VocabInput {word?:unknown;meaningZh?:unknown;phonetic?:unknown;partOfSpeech?:unknown;meaningEn?:unknown;example?:unknown;exampleZh?:unknown;tags?:unknown}

const DAY=86400000;
const INTERVALS=[1,3,7,14,30];
const sources:VocabSource[]=['manual','import','reading','ai','builtin'];
const modes:ReviewMode[]=['recognition','recall','spelling','cloze'];
const grades:VocabGrade[]=['forgot','hard','good'];

export const defaultVocabSettings:VocabSettings={newPerDay:10,reviewsPerDay:30,ai:{enrich:true,enrichPerDay:20},modes:[...modes]};
export const emptyVocabUsage=():VocabUsage=>({day:logicalDay(),reviews:0,newLearned:0,enriched:0});
export const emptyVocabStats=():VocabStats=>({lastDay:'',streakDays:0,reviews:0,newWords:0});

const clampText=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
const bounded=(value:unknown,fallback:number,min:number,max:number)=>Number.isInteger(value)&&(value as number)>=min&&(value as number)<=max?value as number:fallback;
export const keyOf=(word:string)=>word.trim().toLowerCase();
export const isReviewMode=(value:unknown):value is ReviewMode=>typeof value==='string'&&modes.includes(value as ReviewMode);

export function validateVocabSettings(value:any):VocabSettings {
 if(value===undefined||value===null)return structuredClone(defaultVocabSettings);
 if(typeof value!=='object'||Array.isArray(value))throw new Error('单词设置格式无效');
 const ai=value.ai??{};
 const selected=Array.isArray(value.modes)?value.modes.filter(isReviewMode):[];
 return {
  newPerDay:bounded(value.newPerDay,10,0,100),
  reviewsPerDay:bounded(value.reviewsPerDay,30,0,200),
  ai:{enrich:ai.enrich!==false,enrichPerDay:bounded(ai.enrichPerDay,20,0,100)},
  modes:selected.length?selected:[...modes]
 };
}

export function normaliseVocabWord(input:VocabInput,source:VocabSource='manual',now=Date.now()):VocabWord {
 const word=clampText(input.word,120);
 const meaningZh=clampText(input.meaningZh,600);
 if(!word)throw new Error('请输入英文单词');
 if(!meaningZh)throw new Error('请填写中文释义');
 if(!sources.includes(source))throw new Error('单词来源无效');
 const tags=Array.isArray(input.tags)?[...new Set(input.tags.map(tag=>clampText(tag,40)).filter(Boolean))].slice(0,20):[];
 return {
  version:1,id:'vocab-'+Math.random().toString(36).slice(2,10)+Date.now().toString(36),word,meaningZh,
  phonetic:clampText(input.phonetic,80)||undefined,
  partOfSpeech:clampText(input.partOfSpeech,40)||undefined,
  meaningEn:clampText(input.meaningEn,600)||undefined,
  example:clampText(input.example,800)||undefined,
  exampleZh:clampText(input.exampleZh,800)||undefined,
  tags,source,createdAt:now,updatedAt:now,stage:0,due:now,lapses:0,reviews:0
 };
}

export function validateVocabWord(value:any):VocabWord|null {
 if(!value||typeof value!=='object'||value.version!==1)return null;
 if(typeof value.id!=='string'||!value.id.length||value.id.length>120)return null;
 if(typeof value.word!=='string'||!value.word.trim()||value.word.length>120)return null;
 if(typeof value.meaningZh!=='string'||!value.meaningZh.trim()||value.meaningZh.length>600)return null;
 if(!sources.includes(value.source))return null;
 if(!Number.isInteger(value.stage)||value.stage<0||value.stage>5)return null;
 if(!Number.isFinite(value.due)||!Number.isFinite(value.createdAt)||!Number.isFinite(value.updatedAt))return null;
 return {
  version:1,id:value.id,word:value.word.trim(),meaningZh:value.meaningZh.trim(),
  phonetic:clampText(value.phonetic,80)||undefined,partOfSpeech:clampText(value.partOfSpeech,40)||undefined,
  meaningEn:clampText(value.meaningEn,600)||undefined,example:clampText(value.example,800)||undefined,exampleZh:clampText(value.exampleZh,800)||undefined,
  tags:Array.isArray(value.tags)?value.tags.map((tag:unknown)=>clampText(tag,40)).filter(Boolean).slice(0,20):[],
  source:value.source,createdAt:value.createdAt,updatedAt:value.updatedAt,
  stage:value.stage,due:value.due,lapses:Number.isInteger(value.lapses)?Math.max(0,value.lapses):0,
  reviews:Number.isInteger(value.reviews)?Math.max(0,value.reviews):0,
  lastReviewedAt:Number.isFinite(value.lastReviewedAt)?value.lastReviewedAt:undefined,
  lastGrade:grades.includes(value.lastGrade)?value.lastGrade:undefined
 };
}

export function reviewWord(word:VocabWord,grade:VocabGrade,now=Date.now()):VocabWord {
 if(!grades.includes(grade))throw new Error('复习结果无效');
 const next={...word,reviews:word.reviews+1,lastReviewedAt:now,lastGrade:grade,updatedAt:now};
 const stage=Math.max(0,Math.min(5,word.stage));
 if(grade==='forgot'){next.stage=0;next.lapses=word.lapses+1;next.due=now+10*60*1000;}
 else if(grade==='hard'){next.stage=Math.max(0,stage-1);next.due=now+INTERVALS[Math.max(0,next.stage-1)]*DAY;}
 else{next.stage=Math.min(5,stage+1);next.due=now+INTERVALS[Math.max(0,next.stage-1)]*DAY;}
 return next;
}

export const MAX_WORD_LIST_BYTES=8_000_000;
export const MAX_WORD_LIST_ENTRIES=50_000;
export function parseWordList(text:unknown):{entries:VocabInput[];skipped:number} {
 if(typeof text!=='string')return {entries:[],skipped:0};
 if(new TextEncoder().encode(text).length>MAX_WORD_LIST_BYTES)throw new Error('词表超过 8 MB，请拆分后导入');
 const clean=text.replace(/^\uFEFF/,'').trimStart();
 if(clean.startsWith('{')||clean.startsWith('[')){
  let data:any;
  try{data=JSON.parse(clean);}catch{throw new Error('无法读取 JSON 词书，请检查文件格式');}
  const words=Array.isArray(data)?data:data?.words;
  if(!Array.isArray(words))throw new Error('JSON 词书需要包含 words 数组');
  if(words.length>MAX_WORD_LIST_ENTRIES)throw new Error('单次最多导入 5 万条，请拆分词书');
  const entries=words.filter((word:unknown)=>!!word&&typeof word==='object'&&!Array.isArray(word));
  return {entries,skipped:words.length-entries.length};
 }
 const seen=new Set<string>();const entries:VocabInput[]=[];let skipped=0;
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
 const csvHeader=lines[0]?.trim();
 const ownCsv=csvHeader==='word,phonetic,partOfSpeech,meaningZh,example,tags,stage,due';
 for(const raw of ownCsv?lines.slice(1):lines){
  const line=raw.trim();if(!line||line.startsWith('#'))continue;
  if(entries.length>=MAX_WORD_LIST_ENTRIES)throw new Error('单次最多导入 5 万条，请拆分词书');
  if(ownCsv){
   if(!/^"(?:[^"]|"")*"(?:,"(?:[^"]|"")*"){7}$/.test(line)){skipped++;continue;}
   const values=Array.from(line.matchAll(/(?:^|,)"((?:[^"]|"")*)"/g),match=>match[1].replaceAll('""','"'));
   const [word,phonetic,partOfSpeech,meaningZh,example,tags]=values;
   if(!word?.trim()||!meaningZh?.trim()||seen.has(keyOf(word))){skipped++;continue;}
   seen.add(keyOf(word));entries.push({word,phonetic,partOfSpeech,meaningZh,example,tags:tags.split('|')});continue;
  }
  const match=line.match(/^([^,|\t]+?)\s*(?:\t|,|\|)\s*(.+)$/);
  if(!match){skipped++;continue;}
  if(/^(word|english)$/i.test(match[1].trim())&&/^(meaningZh|translation|中文释义|释义)$/i.test(match[2].trim()))continue;
  const word=match[1].trim().slice(0,120);const meaningZh=match[2].trim().slice(0,600);
  if(!word||!meaningZh||seen.has(keyOf(word))){skipped++;continue;}
  seen.add(keyOf(word));entries.push({word,meaningZh});
 }
 return {entries,skipped};
}

export function countsFor(words:VocabWord[],settings:VocabSettings,usage:VocabUsage,now=Date.now()):VocabCounts {
 const day=usage.day===logicalDay(now)?usage:{day:logicalDay(now),reviews:0,newLearned:0,enriched:0};
 return {
  total:words.length,
  due:words.filter(word=>word.reviews>0&&word.due<=now).length,
  newAvailable:Math.max(0,Math.min(settings.newPerDay-day.newLearned,words.filter(word=>word.reviews===0).length)),
  mastered:words.filter(word=>word.stage>=4).length
 };
}

export function queueFor(words:VocabWord[],settings:VocabSettings,usage:VocabUsage,now=Date.now()):{items:VocabWord[];isNew:boolean[];counts:VocabCounts} {
 const day=usage.day===logicalDay(now)?usage:{day:logicalDay(now),reviews:0,newLearned:0,enriched:0};
 const due=words.filter(word=>word.reviews>0&&word.due<=now).sort((a,b)=>a.due-b.due);
 const fresh=words.filter(word=>word.reviews===0).sort((a,b)=>a.createdAt-b.createdAt);
 const dueItems=due.slice(0,settings.reviewsPerDay);
 const freshItems=fresh.slice(0,Math.max(0,settings.newPerDay-day.newLearned));
 return {items:[...dueItems,...freshItems],isNew:[...dueItems.map(()=>false),...freshItems.map(()=>true)],counts:countsFor(words,settings,day,now)};
}

export function updateStats(stats:VocabStats,gradeWord:VocabWord,now=Date.now()):VocabStats {
 const day=logicalDay(now);const next={...stats};next.reviews+=1;if(gradeWord.reviews===1)next.newWords+=1;
 if(next.lastDay!==day){next.streakDays=next.lastDay&&next.lastDay===previousDay(day)?next.streakDays+1:1;next.lastDay=day;}
 return next;
}

function previousDay(day:string):string {
 const date=new Date(day+'T12:00:00');if(Number.isNaN(date.getTime()))return '';
 date.setDate(date.getDate()-1);const pad=(n:number)=>String(n).padStart(2,'0');
 return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
}

export function validateVocabEnrich(raw:string,word:string):{phonetic?:string;partOfSpeech?:string;meaningZh:string;meaningEn?:string;example?:string;exampleZh?:string} {
 const text=raw.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
 let value:any;try{value=JSON.parse(text);}catch{throw new Error('单词补全格式无效，请重试');}
 const meaningZh=clampText(value.meaningZh,600);
 if(!meaningZh)throw new Error('单词补全缺少中文释义');
 return {phonetic:clampText(value.phonetic,80)||undefined,partOfSpeech:clampText(value.partOfSpeech,40)||undefined,meaningZh,meaningEn:clampText(value.meaningEn,600)||undefined,example:clampText(value.example,800)||undefined,exampleZh:clampText(value.exampleZh,800)||undefined};
}
