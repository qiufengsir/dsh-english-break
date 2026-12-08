import type {PracticeLevel} from './practice.js';

export interface Scene {id:string;kind:'daily'|'work';title:string;context:string;question:string;keywords:string;starter:string;reference:string;followup:string}
export const scenes:Scene[]=[
 {id:'progress',kind:'work',title:'还需要十分钟',context:'同事询问任务进度，你还需要十分钟。',question:'How much longer do you need?',keywords:'another / ten minutes / finish',starter:'I need another…',reference:'I need another ten minutes to finish it.',followup:'Anything I can help with?'},
 {id:'clarify',kind:'work',title:'确认需求',context:'你不确定需要修改哪一部分，请同事进一步说明。',question:'Could you update this before lunch?',keywords:'clarify / which part / update',starter:'Could you clarify…',reference:'Could you clarify which part you want me to update?',followup:'Just the introduction. Would that work?'},
 {id:'blocked',kind:'work',title:'说明阻碍',context:'你正在等数据，收到后才能完成报告。',question:'Is the report ready?',keywords:'waiting for / data / finish',starter:"I'm still waiting for…",reference:"I'm still waiting for the data. I'll finish the report once I have it.",followup:'When do you expect to get the data?'},
 {id:'help',kind:'work',title:'请求帮忙',context:'你遇到一个问题，想请同事一起看一下。',question:'How is everything going?',keywords:'take a look / issue / a moment',starter:'Do you have a moment to…',reference:'Do you have a moment to help me with this issue?',followup:'Sure. What seems to be the problem?'},
 {id:'opinion',kind:'work',title:'提出不同意见',context:'你觉得应该先测试，再发布这个改动。',question:'Shall we release the update now?',keywords:'suggest / test / first',starter:"I'd suggest…",reference:"I'd suggest testing it first, just to be safe.",followup:'Good point. How long would testing take?'},
 {id:'meeting',kind:'work',title:'调整会议时间',context:'下午两点有冲突，询问是否可以改到三点。',question:'Are you free at two this afternoon?',keywords:'move / three / another meeting',starter:'Could we move it to…',reference:'Could we move it to three? I have another meeting at two.',followup:'Three works for me. Shall I send an invite?'},
 {id:'weekend',kind:'daily',title:'聊聊周末',context:'朋友问你周末计划，你想在家休息，也许看一部电影。',question:'Any plans for the weekend?',keywords:'relax / at home / maybe',starter:"I'm planning to…",reference:"I'm planning to relax at home and maybe watch a movie.",followup:'What kind of movies do you like?'},
 {id:'coffee',kind:'daily',title:'点一杯咖啡',context:'点一杯小杯拿铁，外带，不加糖。',question:'Hi! What can I get for you?',keywords:'small latte / to go / no sugar',starter:'Could I get…',reference:'Could I get a small latte to go, with no sugar, please?',followup:'Of course. Would you like anything else?'},
 {id:'invite',kind:'daily',title:'礼貌拒绝邀约',context:'朋友约你今晚吃饭，但你已经有安排，想约下周。',question:'Would you like to grab dinner tonight?',keywords:'already have plans / next week',starter:"I'd love to, but…",reference:"I'd love to, but I already have plans tonight. How about next week?",followup:'Sure! Does Friday work for you?'},
 {id:'directions',kind:'daily',title:'问路',context:'你想知道附近地铁站怎么走。',question:'Hi, do you need any help?',keywords:'nearest / subway station / get to',starter:'Yes, could you tell me…',reference:'Yes, could you tell me how to get to the nearest subway station?',followup:"It's about a five-minute walk. Do you have a map?"},
 {id:'repeat',kind:'daily',title:'没听清楚',context:'你没有听清对方的话，请对方慢一点再说一次。',question:'The appointment has been moved to Thursday at half past three.',keywords:'repeat / more slowly / please',starter:'Sorry, could you…',reference:'Sorry, could you say that again a little more slowly, please?',followup:'Of course. Thursday, at three thirty. Is that okay?'},
 {id:'catchup',kind:'daily',title:'聊近况',context:'你最近工作比较忙，不过正在尝试每天散步。',question:'How have you been lately?',keywords:'busy with work / trying to / walk',starter:"I've been…",reference:"I've been busy with work, but I'm trying to go for a walk every day.",followup:'That sounds nice. Where do you usually go?'}
];
export interface Feedback {verdict:'clear'|'improve';note:string;natural:string;explanation:string;reply:string}
export interface Draft {sceneId:string;scene?:Scene;input:string;clarificationInput?:string;hint:number;phase:number;history:{question:string;answer:string;feedback:Feedback;questions?:{question:string;answer:string}[]}[]}
export interface ExpressionCard {kind?:'expression';id:string;sceneId:string;scene?:Scene;original:string;expression:string;note:string;due:number;stage:number;created:number}
export interface WordCard {kind:'word';id:string;word:string;phonetic?:string;partOfSpeech?:string;meaningZh:string;meaningEn?:string;example?:string;context:string;articleId:string;articleTitle?:string;paragraphIndex?:number;original:string;expression:string;note:string;due:number;stage:number;created:number}
export type Card=ExpressionCard|WordCard;
export const sceneOf=(item:any):Scene|undefined=>item?.scene??scenes.find(s=>s.id===item?.sceneId);
export type ReadingLevel='A2'|'B1'|'B2'|'C1'|'C2';
export type ReadingLength='short'|'medium'|'long';
export type ReadingTopic='daily'|'work'|'culture'|'general';
export interface ReadingSettings {level:'auto'|ReadingLevel;length:ReadingLength;topics:ReadingTopic[];dailyGoal:{articles:number;minutes:number};ai:{article:boolean;quiz:boolean;explain:boolean;translate:boolean};budgets:{articlesPerDay:number;quizzesPerDay:number;explainsPerDay:number;translationsPerDay:number}}
export const defaultReadingSettings:ReadingSettings={level:'auto',length:'short',topics:[],dailyGoal:{articles:1,minutes:5},ai:{article:true,quiz:true,explain:true,translate:true},budgets:{articlesPerDay:2,quizzesPerDay:4,explainsPerDay:40,translationsPerDay:20}};
const readingLevels=['A2','B1','B2','C1','C2'],readingLengths=['short','medium','long'],readingTopics=['daily','work','culture','general'];
const boundedInteger=(value:unknown,fallback:number,min:number,max:number)=>Number.isInteger(value)&&(value as number)>=min&&(value as number)<=max?value as number:fallback;
export function validateReadingSettings(value:any):ReadingSettings {
 if(value===undefined||value===null)return structuredClone(defaultReadingSettings);
 if(typeof value!=='object'||Array.isArray(value))throw new Error('阅读设置格式无效');
 const level=value.level===undefined?'auto':value.level;if(level!=='auto'&&!readingLevels.includes(level))throw new Error('阅读难度设置无效');
 const length=value.length===undefined?'short':value.length;if(!readingLengths.includes(length))throw new Error('阅读长度设置无效');
 const topics=value.topics===undefined?[]:value.topics;if(!Array.isArray(topics)||topics.length>4||!topics.every(t=>readingTopics.includes(t)))throw new Error('阅读主题设置无效');
 const goal=value.dailyGoal??{},ai=value.ai??{},budgets=value.budgets??{};
 return {level,length,topics:[...new Set(topics)],dailyGoal:{articles:boundedInteger(goal.articles,1,0,10),minutes:boundedInteger(goal.minutes,5,1,60)},ai:{article:ai.article!==false,quiz:ai.quiz!==false,explain:ai.explain!==false,translate:ai.translate!==false},budgets:{articlesPerDay:boundedInteger(budgets.articlesPerDay,2,0,20),quizzesPerDay:boundedInteger(budgets.quizzesPerDay,4,0,20),explainsPerDay:boundedInteger(budgets.explainsPerDay,40,0,200),translationsPerDay:boundedInteger(budgets.translationsPerDay,20,0,100)}};
}
export interface State {version:1;revision:number;draft:Draft|null;pendingScene?:Scene;previousDraft?:Draft|null;cards:Card[];completed:number;settings:{kind:'all'|'daily'|'work';level:PracticeLevel;provider:string;model:string;modelMode?:'system'|'manual';reading?:ReadingSettings}}
export const initial=():State=>({version:1,revision:0,draft:null,cards:[],completed:0,settings:{kind:'all',level:'starter',provider:'',model:'',modelMode:'system',reading:structuredClone(defaultReadingSettings)}});
