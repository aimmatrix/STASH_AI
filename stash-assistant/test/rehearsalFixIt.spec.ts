// Rehearsal fix 6 (19 Nov live run): "what can i do about it" straight after the skint answer repeated the same list of kinds with no
// action. Straight after a money-shortfall answer or a money worry, "what can I do (about it / that)", "how do i fix that", "how do i stop
// that" get the practical next steps (worryTurn.ts nextSteps), by code. Anywhere else they are left to the model with the thread.
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import { FakeLlm } from '../src/brain/llm';
import { fixItFollowUp } from '../src/brain/worryTurn';

const FOLLOW = ['what can i do about it', 'What can I do about that?', 'how do i fix that', 'how do i stop that', 'so what do i do about it', 'how can i fix it', 'how do i stop that happening'];

describe('rehearsal 6: "what can I do about it" after a shortfall answer gets the next steps', () => {
  it('reads the follow-ups, and not other texts', () => {
    for (const t of FOLLOW) expect(fixItFollowUp(t), t).toBe(true);
    for (const t of ['what can i do', 'what can i spend today', 'how do i fix my bank link', 'what can i do about my netflix', 'undo it']) expect(fixItFollowUp(t), t).toBe(false);
  });

  for (const t of FOLLOW) {
    it(`skint answer, then "${t}": the practical steps, never the kinds list again, no model asked`, async () => {
      const llm = new FakeLlm({ classify: null, reply: 'Focus on your biggest everyday spending categories this month.', structured: null });
      const w = await person({ llm });
      const first = (await w.asks('why am i always skint by the end of the month'))[0];
      expect(first).toMatch(/^In October, your last full month, /);
      const out = await w.asks(t);
      process.stderr.write(`REPLY ${t}: ${out.join(' || ')}\n`);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatch(/^Here's where I'd start\. Keep to about £\d+ a day for the rest of this week \(£[\d,]+ left\)\./);
      expect(out[0]).toMatch(/so it's the easiest place to trim\.$/);
      expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(0);
    });
  }

  it('after a money worry too', async () => {
    const w = await person();
    await w.asks('im so stressed about money');
    expect((await w.asks('what can i do about it'))[0]).toMatch(/^Here's where I'd start\./);
  });

  it('with nothing about money just said, it is left alone (not the steps)', async () => {
    const w = await person();
    await w.asks('what are my goals');
    expect((await w.asks('what can i do about it')).join(' ')).not.toMatch(/^Here's where I'd start/);
  });
});
