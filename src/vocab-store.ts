import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {currentRank, matchAnswer, questionsFor, ranks, readRankState, recordRound, type Rank, type RankState} from './rank-game.js';
import {logicalDay} from './reading.js';
import {
 defaultVocabSettings,emptyVocabStats,emptyVocabUsage,keyOf,normaliseVocabWord,parseWordList,queueFor,reviewWord,updateStats,validateVocabSettings,validateVocabWord,MAX_WORD_LIST_ENTRIES,
 type VocabCounts,type VocabGrade,type VocabInput,type VocabSettings,type VocabSource,type VocabState,type VocabStats,type VocabUsage,type VocabWord
} from './vocabulary.js';

interface VocabFile {version:1;revision:number;words:VocabWord[];settings:VocabSettings;usage:VocabUsage;stats:VocabStats;game?:RankState}
const emptyFile=():VocabFile=>({version:1,revision:0,words:[],settings:structuredClone(defaultVocabSettings),usage:emptyVocabUsage(),stats:emptyVocabStats()});

export class VocabStore {
 private file:VocabFile=emptyFile();
 private writeQueue:Promise<unknown>=Promise.resolve();
 constructor(readonly directory:string){}
 private path(){return path.join(this.directory,'state.json');}
 private enqueue<T>(fn:()=>Promise<T>):Promise<T>{
  const task=this.writeQueue.then(async()=>{
   const previous=structuredClone(this.file);
   try{return await fn();}catch(error){this.file=previous;throw error;}
  });
  this.writeQueue=task.catch(()=>{});return task;
 }
 private async write(){const target=this.path();const temp=target+'.'+randomUUID()+'.tmp';await fs.mkdir(this.directory,{recursive:true});try{await fs.writeFile(temp,JSON.stringify(this.file),{mode:0o600});await fs.rename(temp,target);}finally{await fs.rm(temp,{force:true});}}
 async init(){
  await fs.mkdir(this.directory,{recursive:true});
  try{
   const value=JSON.parse(await fs.readFile(this.path(),'utf8'));
   if(value?.version===1){
    const words=Array.isArray(value.words)?value.words.map(validateVocabWord).filter((word:VocabWord|null):word is VocabWord=>!!word):[];
    this.file={version:1,revision:Number.isInteger(value.revision)?Math.max(0,value.revision):0,words,settings:validateVocabSettings(value.settings),usage:{day:String(value.usage?.day??emptyVocabUsage().day),reviews:Number(value.usage?.reviews)||0,newLearned:Number(value.usage?.newLearned)||0,enriched:Number(value.usage?.enriched)||0},stats:{lastDay:String(value.stats?.lastDay??''),streakDays:Number(value.stats?.streakDays)||0,reviews:Number(value.stats?.reviews)||0,newWords:Number(value.stats?.newWords)||0}};
    if(value.game!==undefined)this.file.game=readRankState(value.game);
   }
  }catch(error:any){if(error?.code!=='ENOENT')throw error;}
 }
 words():VocabWord[]{return structuredClone(this.file.words);}
 settings():VocabSettings{return structuredClone(this.file.settings);}
 usage():VocabUsage{const today=emptyVocabUsage();return this.file.usage.day===today.day?{...this.file.usage}:{...today};}
 stats():VocabStats{return structuredClone(this.file.stats);}
 counts():VocabCounts{return queueFor(this.file.words,this.file.settings,this.usage()).counts;}
 state():VocabState & {counts:VocabCounts}{return {version:1,revision:this.file.revision,words:this.words(),settings:this.settings(),usage:this.usage(),stats:this.stats(),counts:this.counts()};}
 queue():{items:VocabWord[];isNew:boolean[];counts:VocabCounts}{return queueFor(this.file.words,this.file.settings,this.usage());}
 private gameData():RankState{return this.file.game??{round:null,earned:{}};}
 game(){
  const state=structuredClone(this.gameData());
  const {round}=state;
  const questions=round?questionsFor(round.theme,round.mode):[];
  const question=questions[round?.answers.length??0];
  return {
   ...state,rank:currentRank(state),day:logicalDay(),
   question:question?{prompt:question.prompt,options:question.options}:null,
   previous:round?.answers.length ? questions[round.answers.length-1] : null,
  };
 }
 private async editGame(change:(state:RankState)=>void){
  return this.enqueue(async()=>{
   const next=structuredClone(this.gameData());
   change(next);
   this.file.game=next;
   this.file.revision++;
   await this.write();
   return this.game();
  });
 }
 startRound(theme:string,mode:Rank,trial:boolean){
  if(!ranks.includes(mode))throw new Error('段位无效');
  questionsFor(theme,mode);
  return this.editGame(state=>{
   if(state.round && state.round.answers.length<3)throw new Error('请先继续或结束当前一局');
   if(!trial && ranks.indexOf(mode)>ranks.indexOf(currentRank(state)))throw new Error('请先解锁这个段位，或选择试玩');
   state.round={id:randomUUID(),theme,mode,trial,answers:[]};
  });
 }
 answerRound(id:string,index:number,answer:string){
  return this.editGame(state=>{
   const round=state.round;
   if(!round || round.id!==id || round.answers.length!==index || index>=3)throw new Error('练习进度已更新，请重新打开段位页');
   const question=questionsFor(round.theme,round.mode)[index];
   round.answers.push(matchAnswer(answer,question.answer));
   recordRound(state,round,logicalDay());
  });
 }
 endRound(id:string){
  return this.editGame(state=>{if(state.round?.id!==id)throw new Error('练习进度已更新');state.round=null;});
 }
 reward(rank:Rank, claim:boolean){
  return this.editGame(state=>{
   if(!ranks.includes(rank)||ranks.indexOf(rank)>ranks.indexOf(currentRank(state)))throw new Error('请先解锁这个段位');
   const claimed=state.claimed??=[];
   if(claim && !claimed.includes(rank))claimed.push(rank);
   if(!claimed.includes(rank))throw new Error('请先领取这份奖励');
   state.equipped=rank;
  });
 }
 async add(input:VocabInput,source:VocabSource='manual'):Promise<{word:VocabWord;duplicate:boolean}>{
  const word=normaliseVocabWord(input,source);
  return this.enqueue(async()=>{
   if(this.file.words.some(item=>keyOf(item.word)===keyOf(word.word)))return {word:structuredClone(this.file.words.find(item=>keyOf(item.word)===keyOf(word.word))!),duplicate:true};
   this.file.words.push(word);this.file.revision++;await this.write();return {word:structuredClone(word),duplicate:false};
  });
 }
 async importWords(inputs:VocabInput[],source:VocabSource='import'):Promise<{added:number;duplicates:number;invalid:number;skipped:number}>{
  if(inputs.length>MAX_WORD_LIST_ENTRIES)throw new Error('单次最多导入 5 万条，请拆分词书');
  return this.enqueue(async()=>{
   let added=0,duplicates=0,invalid=0,tagged=0;
   const seen=new Map(this.file.words.map(item=>[keyOf(item.word),item]));
   for(const input of inputs){
    try{
     const word=normaliseVocabWord(input,source);
     const key=keyOf(word.word),previous=seen.get(key);
     if(previous){
      duplicates++;
      const tags=[...new Set([...word.tags,...previous.tags])].slice(0,20);
      if(tags.some(tag=>!previous.tags.includes(tag))){previous.tags=tags;tagged++;}
      continue;
     }
     seen.set(key,word);this.file.words.push(word);added++;
    }
    catch{invalid++;}
   }
   if(added||tagged){this.file.revision++;await this.write();}
   return {added,duplicates,invalid,skipped:0};
  });
 }
 async importText(text:string,source:VocabSource='import',book=''):Promise<{added:number;duplicates:number;invalid:number;skipped:number}>{
  const parsed=parseWordList(text);
  if(!parsed.entries.length)throw new Error('没有识别到词条。请使用包含英文和中文释义的词表');
  const label=book.trim().slice(0,40);
  const entries=label?parsed.entries.map(entry=>({...entry,tags:[label,...(Array.isArray(entry.tags)?entry.tags:[])]})):parsed.entries;
  const result=await this.importWords(entries,source);return {...result,skipped:parsed.skipped};
 }
 async review(id:string,grade:VocabGrade):Promise<{word:VocabWord;usage:VocabUsage;stats:VocabStats;counts:VocabCounts}>{
  if(!['forgot','hard','good'].includes(grade))throw new Error('复习结果无效');
  return this.enqueue(async()=>{
   const index=this.file.words.findIndex(word=>word.id===id);
   if(index<0)throw new Error('单词不存在或已删除');
   const previous=this.file.words[index];const word=reviewWord(previous,grade);
   this.file.words[index]=word;
   const today=emptyVocabUsage();
   if(this.file.usage.day!==today.day)this.file.usage={...today};
   this.file.usage.reviews++;if(word.reviews===1)this.file.usage.newLearned++;
   this.file.stats=updateStats(this.file.stats,word);
   this.file.revision++;await this.write();
   return {word:structuredClone(word),usage:this.usage(),stats:this.stats(),counts:this.counts()};
  });
 }
 async remove(id:string):Promise<boolean>{return this.enqueue(async()=>{const before=this.file.words.length;this.file.words=this.file.words.filter(word=>word.id!==id);if(this.file.words.length===before)return false;this.file.revision++;await this.write();return true;});}
 async updateSettings(value:any):Promise<VocabSettings>{return this.enqueue(async()=>{const current=this.file.settings;const raw=value??{};const next=validateVocabSettings({...current,...raw,ai:{...current.ai,...(raw.ai??{})}});this.file.settings=next;this.file.revision++;await this.write();return structuredClone(next);});}
 async recordEnrich():Promise<VocabUsage>{return this.enqueue(async()=>{const day=this.usage().day;if(this.file.usage.day!==day)this.file.usage={...emptyVocabUsage(),day};this.file.usage.enriched++;this.file.revision++;await this.write();return this.usage();});}
}
