import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {VocabStore} from '../dist/vocab-store.js';

test('rank play separates trials, same-day practice and later recall, and survives restart', async()=>{
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'english-rank-'));
  try {
    const store = new VocabStore(dir);
    await store.init();
    await assert.rejects(store.reward('silver',true),/解锁/);
    await store.reward('bronze',true);
    await store.reward('bronze',true);
    assert.deepEqual(store.game().claimed,['bronze']);
    await assert.rejects(store.startRound('meet','gold',false),/解锁/);
    async function play(target, theme, mode, answers, trial=false) {
      const {round} = await target.startRound(theme,mode,trial);
      for (const [i,answer] of answers.entries()) await target.answerRound(round.id,i,answer);
      return target.game();
    }
    const work = ['推迟，往后挪','时间段','空闲时间，可用性'];
    const coffee = ['在这里吃或喝','外带','另外放，分开放'];
    const recallWork = ['ＰＵＳＨ  ＢＡＣＫ','time slot','availability'];
    const recallCoffee = ['for here','to go','on the side'];
    const trial=await play(store,'meet','gold',['push back','availability','time slot'],true);
    assert.deepEqual(trial.earned,{});
    await play(store,'meet','bronze',work);
    assert.equal((await play(store,'coffee','bronze',coffee)).rank,'silver');
    await assert.rejects(store.reward('silver',false),/领取/);
    await store.reward('silver',true);
    assert.equal((await play(store,'meet','silver',recallWork)).earned.meet.silver,undefined);
    const interrupted = await store.startRound('coffee','silver',false);
    await store.answerRound(interrupted.round.id,0,'for here');
    const file = path.join(dir,'state.json');
    const saved = JSON.parse(await fs.readFile(file,'utf8'));
    for(const theme of ['meet','coffee'])saved.game.earned[theme].bronze='2000-01-01';
    await fs.writeFile(file,JSON.stringify(saved));
    const reopened = new VocabStore(dir);
    await reopened.init();
    assert.deepEqual(reopened.game().claimed,['bronze','silver']);
    assert.equal(reopened.game().equipped,'silver');
    assert.equal(reopened.game().round.answers.length,1);
    await assert.rejects(reopened.answerRound(interrupted.round.id,0,'for here'),/进度/);
    for(const i of [1,2])await reopened.answerRound(interrupted.round.id,i,recallCoffee[i]);
    assert.equal((await play(reopened,'meet','silver',recallWork)).rank,'gold');
    await reopened.reward('gold',true);
    await reopened.reward('bronze',false);
    assert.equal(reopened.game().equipped,'bronze');
    assert.equal((await play(reopened,'meet','gold',['push back','availability','time slot'])).earned.meet.gold,true);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
