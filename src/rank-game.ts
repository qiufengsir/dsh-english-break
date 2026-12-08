import {starterBooks} from './starter-books.js';

export const ranks = ['bronze', 'silver', 'gold'] as const;
export type Rank = typeof ranks[number];
export const rankLabels: Record<Rank,string> = {bronze:'青铜', silver:'白银', gold:'黄金'};
export const rankRewards = {
  bronze:{title:'开口新手', badge:'铜', detail:'铜色段位徽章和「开口新手」称号'},
  silver:{title:'词汇探险家', badge:'银', detail:'银色段位徽章和「词汇探险家」称号'},
  gold:{title:'场景表达家', badge:'金', detail:'金色段位徽章和「场景表达家」称号'},
} satisfies Record<Rank,{title:string;badge:string;detail:string}>;
export const themes = [
  {id:'meet', title:'改会议', words:['push back','time slot','availability'], scene:[
    ['你需要把会议改到周五。补全 Could we ___ the meeting to Friday?', 'push back', 'Could we push back the meeting to Friday?'],
    ['对方说 Friday doesn’t work for me. 你想知道对方何时有空。补全 Could you share your ___ for next week?', 'availability', 'Could you share your availability for next week?'],
    ['你们决定周一再开会。补全 I’ll find a ___ on Monday.', 'time slot', 'I’ll find a time slot on Monday.'],
  ]},
  {id:'progress', title:'说进度', words:['on track','blocker','keep you posted'], scene:[
    ['老板问能否按时交付。补全 We’re still ___ for Friday.', 'on track', 'We’re still on track for Friday.'],
    ['现在缺少审批。补全 The missing approval is our main ___.', 'blocker', 'The missing approval is our main blocker.'],
    ['对方请你有进展就通知。补全 I’ll ___ on the approval.', 'keep you posted', 'I’ll keep you posted on the approval.'],
  ]},
  {id:'coffee', title:'点咖啡', words:['to go','for here','on the side'], scene:[
    ['你赶时间，需要外带。补全 Could I get a coffee ___?', 'to go', 'Could I get a coffee to go?'],
    ['朋友决定在店里喝。补全 A small tea, ___, please.', 'for here', 'A small tea, for here, please.'],
    ['想让店员把糖分开放。补全 Could I have the sugar ___?', 'on the side', 'Could I have the sugar on the side?'],
  ]},
  {id:'friends', title:'约朋友', words:['catch up','make it','rain check'], scene:[
    ['有一阵子没见，想聊近况。补全 Let’s ___ over coffee.', 'catch up', 'Let’s catch up over coffee.'],
    ['询问对方周日能否到场。补全 Can you ___ on Sunday?', 'make it', 'Can you make it on Sunday?'],
    ['自己临时有事，想改天。补全 Can I take a ___?', 'rain check', 'Can I take a rain check?'],
  ]},
] as const;

export function questionsFor(themeId: string, mode: Rank) {
  const theme = themes.find(item => item.id === themeId);
  if (!theme) throw new Error('场景不存在');
  if (mode === 'gold') return theme.scene.map(([prompt, answer, example]) => ({prompt, answer, example, options: undefined}));
  const words = starterBooks.flatMap(book => [...book.rows]).filter(row => (theme.words as readonly string[]).includes(row[0]));
  return words.map(([word, meaning, example], index) => ({
    prompt: mode === 'bronze' ? `“${word}”在这句里是什么意思？\n${example}` : `写出这个表达：${meaning}`,
    answer: mode === 'bronze' ? meaning : word,
    example,
    options: mode === 'bronze' ? words.map((_, i) => words[(i + index) % words.length][1]).reverse() : undefined,
  }));
}

export function matchAnswer(input: string, answer: string) {
  const normalize = (value:string) => value.normalize('NFKC').toLowerCase().trim().replace(/[.!?。！？]+$/, '').trim().replace(/\s+/g, ' ');
  return normalize(input) === normalize(answer);
}

export interface RankRound {
  id: string;
  theme: string;
  mode: Rank;
  trial: boolean;
  answers: boolean[];
}

export interface RankState {
  round: RankRound | null;
  earned: Record<string, { bronze?: string; silver?: boolean; gold?: boolean }>;
  claimed?: Rank[];
  equipped?: Rank;
}

export function readRankState(value: unknown): RankState {
  const data = value as Partial<RankState> | null;
  const earned:RankState['earned'] = {};
  for (const theme of themes) {
    const stamp = data?.earned?.[theme.id];
    if (stamp && typeof stamp.bronze==='string' && /^\d{4}-\d{2}-\d{2}$/.test(stamp.bronze)) {
      earned[theme.id] = {bronze:stamp.bronze, silver:stamp.silver===true, gold:stamp.gold===true};
    } else if(stamp?.gold===true) {
      earned[theme.id] = {gold:true};
    }
  }
  const round = data?.round;
  const valid = round && typeof round.id==='string' && themes.some(theme=>theme.id===round.theme)
    && ranks.includes(round.mode) && typeof round.trial==='boolean' && Array.isArray(round.answers)
    && round.answers.length<=3 && round.answers.every(answer=>typeof answer==='boolean');
  const state:RankState={round:valid?round:null, earned};
  const rankIndex=ranks.indexOf(currentRank(state));
  state.claimed=ranks.filter((rank,index)=>index<=rankIndex&&Array.isArray(data?.claimed)&&data.claimed.includes(rank));
  if(data?.equipped&&state.claimed.includes(data.equipped))state.equipped=data.equipped;
  return state;
}

export function currentRank(state: RankState): Rank {
  const records = Object.values(state.earned);
  if (records.filter(record => record.silver).length >= 2) return 'gold';
  if (records.filter(record => record.bronze).length >= 2) return 'silver';
  return 'bronze';
}

export function recordRound(state: RankState, round: RankRound, day: string) {
  if (round.trial || round.answers.length !== 3 || !round.answers.every(Boolean)) return;
  const record = state.earned[round.theme] ??= {};
  if (round.mode === 'bronze') record.bronze ??= day;
  if (round.mode === 'silver' && record.bronze && record.bronze < day) record.silver = true;
  if (round.mode === 'gold') record.gold = true;
}
