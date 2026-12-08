import React, {useEffect, useState} from 'react';
import {rankLabels, rankRewards, ranks, themes, type Rank} from './rank-game.js';
import {starterBooks} from './starter-books.js';
import type {VocabStore} from './vocab-store.js';

type Call = (action:string, payload?:unknown)=>Promise<any>;
type Game = ReturnType<VocabStore['game']>;
const modes:Record<Rank,string> = {bronze:'例句选义',silver:'看中文回忆',gold:'场景接话'};

async function rankRequest(call:Call,action:string,payload?:unknown):Promise<Game>{
  const result=await call('state',{rank:{version:1,action,payload}});
  if(result?.rankVersion!==1||!result.game)throw new Error('段位服务需要更新。请完全退出并重开 DSH 后重试。');
  return result.game;
}

function loadError(error:unknown){
  const message=error instanceof Error?error.message:String(error);
  return /failed to fetch|networkerror|load failed/i.test(message)
    ? '暂时无法连接段位服务。请重试。如仍失败，完全退出并重开 DSH。'
    : message;
}

export function StarterBooks({call,onImport}:{call:Call;onImport?:()=>Promise<unknown>}) {
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');

  async function add(book:string) {
    setBusy(true);
    try {
      const result = await call('vocab-import-starter',{book});
      setStatus(`已加入 ${result.added} 个表达，跳过 ${result.duplicates} 个已收录表达。`);
      await onImport?.();
    } catch(error) {
      setStatus(String(error instanceof Error ? error.message : error));
    } finally {setBusy(false);}
  }

  return <section className="eb-starter-books" aria-label="免费入门词书">
    <h3>免费入门词书</h3>
    <div className="eb-rank-grid">
      {starterBooks.map(book=><article key={book.id} className="eb-card">
        <h4>{book.title} · {book.rows.length} 个表达</h4>
        <details><summary>预览词书</summary><dl>{book.rows.map(([word, meaning, example])=><React.Fragment key={word}>
          <dt lang="en"><strong>{word}</strong></dt><dd>{meaning}<br/><span lang="en">{example}</span></dd>
        </React.Fragment>)}</dl></details>
        <button disabled={busy} onClick={()=>void add(book.id)}>加入{book.title}词书</button>
      </article>)}
    </div>
    {status&&<p role="status">{status}</p>}
  </section>;
}

export function RankView({call}:{call:Call}) {
  const [data,setData] = useState<Game|null>(null);
  const [theme,setTheme] = useState<string>(themes[0].id);
  const [mode,setMode] = useState<Rank>('bronze');
  const [answer,setAnswer] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [attempt,setAttempt] = useState(0);

  useEffect(()=>{
    let active = true;
    rankRequest(call,'rank-state').then(game=>{if(active){setData(game);setMode(game.rank);}}).catch(err=>{if(active)setError(loadError(err));});
    return ()=>{active=false;};
  },[call,attempt]);

  async function request(action:string,payload:unknown) {
    setBusy(true);
    setError('');
    try {
      setData(await rankRequest(call,action,payload));
      setAnswer('');
    } catch(err) {
      setError(loadError(err));
      try{setData(await rankRequest(call,'rank-state'));}catch{/* Keep the original error visible. */}
    } finally {setBusy(false);}
  }

  if(!data) return <section className="eb-card">
    <h2>段位挑战</h2>
    <p role={error?'alert':'status'}>{error||'正在载入段位…'}</p>
    {error&&<button onClick={()=>{setError('');setAttempt(value=>value+1);}}>重新加载段位</button>}
  </section>;
  const {round,question,previous,earned,rank,day} = data;
  const silverReady = Object.values(earned).filter(item=>item.bronze&&item.bronze<day).length;
  const bronzeCount = Object.values(earned).filter(item=>item.bronze).length;
  const silverCount = Object.values(earned).filter(item=>item.silver).length;
  const locked = ranks.indexOf(mode)>ranks.indexOf(rank);
  const rankTip = rank==='bronze'?`两个主题青铜满分解锁白银（${bronzeCount}/2）`
    :rank==='silver'?`在不同日期完成青铜后，两个同主题白银满分解锁黄金（${silverCount}/2）。已有 ${silverReady} 个主题可计入进度。`
    :'已解锁全部玩法，可以继续收集场景贴纸。';

  return <section className="eb-rank">
    <div className="eb-page-head"><div><h2>段位挑战</h2><p>{rankTip}</p></div>
      <div><strong className="eb-tag">{rankLabels[rank]}</strong>
        {data.equipped&&<span className="eb-rank-badge" data-rank={data.equipped}>{rankRewards[data.equipped].title}</span>}
      </div>
    </div>
    {error&&<p role="alert" className="eb-error">{error}</p>}
    {round ? <article className="eb-card eb-rank-round">
      <div className="eb-row">
        <h3>{themes.find(item=>item.id===round.theme)?.title} · {rankLabels[round.mode]}{round.trial?'试玩':''}</h3>
        <span>{round.answers.length}/3 已作答</span>
      </div>
      {previous&&<p role="status" className="eb-status">
        {round.answers.at(-1)?'答对了':'参考答案'} · {previous.answer}<br/><span lang="en">{previous.example}</span>
      </p>}
      {question ? <>
        <p className="eb-rank-prompt">{question.prompt}</p>
        {question.options ? <div className="eb-rank-options">{question.options.map(option=><button key={option} disabled={busy} onClick={()=>void request('rank-answer',{id:round.id,index:round.answers.length,answer:option})}>{option}</button>)}</div>
          : <form onSubmit={event=>{event.preventDefault();if(!busy&&answer.trim())void request('rank-answer',{id:round.id,index:round.answers.length,answer});}}>
            <label>填入目标表达<input value={answer} maxLength={400} disabled={busy} onChange={event=>setAnswer(event.target.value)} /></label>
            <button type="submit" disabled={busy||!answer.trim()}>提交答案</button>
            <button type="button" disabled={busy} onClick={()=>void request('rank-answer',{id:round.id,index:round.answers.length,answer:''})}>看答案</button>
          </form>}
      </> : <p role="status">本局完成 · 答对 {round.answers.filter(Boolean).length}/3{round.trial?' · 试玩不计升段进度':''}</p>}
      <button disabled={busy} onClick={()=>void request('rank-end',{id:round.id})}>{question?'结束这一局':'返回挑战'}</button>
      {question&&<p className="eb-muted">切到其他页面或关掉插件，回来仍可继续这一局。</p>}
    </article> : <div className="eb-card">
      <div className="eb-rank-select">
        <label>场景<select value={theme} onChange={event=>setTheme(event.target.value)}>{themes.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label>玩法<select value={mode} onChange={event=>setMode(event.target.value as Rank)}>{ranks.map(item=><option key={item} value={item}>{rankLabels[item]} · {modes[item]}{ranks.indexOf(item)>ranks.indexOf(rank)?'（试玩）':''}</option>)}</select></label>
      </div>
      <button className="eb-primary" disabled={busy} onClick={()=>void request('rank-start',{theme,mode,trial:locked})}>{locked?'试玩三张卡':'开始三张卡'}</button>
      {mode==='silver'&&!locked&&(!earned[theme]?.bronze||earned[theme].bronze!>=day)&&<p className="eb-muted">可以先练一局。这个主题在青铜满分后的隔天才计入升段。</p>}
    </div>}
    <h3>段位奖励</h3>
    <div className="eb-rank-grid">{ranks.map((item,index)=>{
      const available=index<=ranks.indexOf(rank);
      const claimed=data.claimed?.includes(item);
      const equipped=data.equipped===item;
      const reward=rankRewards[item];
      return <article className="eb-card" key={item}>
        <strong className="eb-rank-badge" data-rank={item}>{reward.badge} · {reward.title}</strong>
        <p>{reward.detail} · {modes[item]}</p>
        {available?<button disabled={busy||equipped} onClick={()=>void request('rank-reward',{rank:item,claim:!claimed})}>
          {equipped?'已佩戴':claimed?'佩戴称号':`领取${rankLabels[item]}奖励`}
        </button>:<p className="eb-muted">达到{rankLabels[item]}后可领取</p>}
      </article>;
    })}</div>
    <h3>场景贴纸</h3>
    <div className="eb-rank-grid">{themes.map(item=>{
      const stamps=earned[item.id];
      return <article key={item.id} className="eb-card"><strong>{item.title}</strong>
        <p>{stamps?.bronze?'已收集':'青铜满分收集'}{stamps?.silver?' · 隔天回忆印章':''}{stamps?.gold?' · 黄金通关':''}</p>
        {stamps?.bronze&&!round&&<button onClick={()=>setTheme(item.id)}>选择这个场景</button>}
      </article>;
    })}</div>
  </section>;
}
