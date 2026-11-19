// Rehearsal fix 5 (19 Nov live run): "why am i always skint by the end of the month" answered "In November so far, you have spent
// £1,533, which is more than the £200 that has come in..." (the £200 was a payment they had just said is not income). A question about a
// pattern is answered by code from the last FULL month: money in (never what they said is not income), bills, everyday spending, what was
// left, ending with the one biggest everyday kind. Four short lines. Model or not (the router runs it before any model).
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import { refresh } from '../src/brain/context';
import { FakeLlm } from '../src/brain/llm';

const ASKS = [
  'why am i always skint by the end of the month', 'why am i always broke by the end of the month', 'Why am I always short by the end of the month?',
  'why am i always out of money by the end of the month', 'why do i always run out of money before payday', 'how come im always skint',
];
const pounds = (s: string) => Number(s.replace(/[£,]/g, ''));

describe('rehearsal 5: the skint question is answered from the last full month', () => {
  for (const t of ASKS) {
    it(`"${t}"`, async () => {
      const w = await person();
      const out = await w.asks(t);
      expect(out, out.join(' || ')).toHaveLength(1);
      const lines = out[0].split('\n');
      expect(lines.length).toBeLessThanOrEqual(5);
      expect(lines[0]).toMatch(/^In October, your last full month, £[\d,.]+ came in\.$/);
      expect(out[0]).not.toMatch(/so far|November/);
      expect(lines.at(-1)).toMatch(/^[A-Z][a-z ]+ was your biggest everyday spend \(£[\d,.]+\)\.$/);
      // the lines a person reads add up
      const [inn] = /£([\d,.]+) came in/.exec(lines[0])!.slice(1).map(pounds);
      const m = /took £([\d,.]+) and everyday spending £([\d,.]+)\./.exec(lines[1])!;
      const left = /That left £([\d,.]+)\./.exec(lines[2]);
      const over = /That's £([\d,.]+) more than came in\./.exec(lines[2]);
      const net = inn - pounds(m[1]) - pounds(m[2]);
      expect(Math.abs(net - (left ? pounds(left[1]) : -pounds(over![1])))).toBeLessThan(0.005);
    });
  }

  it('money they said is not income is never "came in": J SMITH marked not income takes October from £2,340 to £2,140', async () => {
    const w = await person();
    const before = (await w.asks('why am i always skint by the end of the month'))[0];
    expect(before).toMatch(/^In October, your last full month, £2,340 came in\./);
    w.edit((s) => { s.rules.push({ key: 'J SMITH', meaning: 'ignore', direction: 'in' }); refresh(s, w.clock.now()); });
    expect(w.s().analysis!.incomes.find((i) => i.key === 'J SMITH')?.status).toBe('excluded');
    const after = (await w.asks('why am i always skint by the end of the month'))[0];
    process.stderr.write(`REPLY skint: ${after}\n`);
    expect(after).toMatch(/^In October, your last full month, £2,140 came in\./);
  });

  it('with a model on, the model is never asked: the code answers', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'In November so far, you have spent more than came in.', structured: null });
    const w = await person({ llm });
    const out = await w.asks('why am i always skint by the end of the month');
    expect(out[0]).toMatch(/^In October, your last full month, /);
    expect(llm.classifyCalls.length + llm.replyCalls.length + llm.structuredCalls.length).toBe(0);
  });
});
