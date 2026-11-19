// Merge round M10 (review MR7a, findings A1 to A3 and B2), rules only.
// A1: "Reply yes to forget all of it." takes the exact yes only, also with a read-back still open under it: "save it", "start it", "yes
//     please", "ok fine" there forget nothing and start nothing.
// A2: the question's own action said back ("save it" at a split's read-back) is its yes only while that read-back is the last thing
//     asked: with a newer set-up question out it answers nothing.
// A3: an unclear pick under the forget ask marks nothing as asked: the next "yes" starts no goal.
// B2: a read-back that has timed out is not shown again after an unclear pick.
import { describe, expect, it } from 'vitest';
import { person, setUpQuestion } from './support/reviewX4';

const active = (w: { s: () => { memories?: { status: string }[] } }) => (w.s().memories ?? []).filter((m) => m.status === 'active').length;

describe('M10 (MR7a A1, A3): the forget-everything ask over an open goal read-back', () => {
  for (const text of ['save it', 'start it', 'yes save it', 'yes start it', 'ok start it', 'save it please', 'yes please', 'ok fine', "yes that's fine", 'sure', 'ok that works']) {
    it(`"${text}": nothing forgotten, no goal started`, async () => {
      const w = await person();
      await w.asks('remember that rent is 850');
      await w.asks('save £300 for a bike by march');
      expect(w.s().flow?.type).toBe('goal');
      const out0 = await w.asks('forget everything');
      expect(out0.join('\n')).toMatch(/Reply yes to forget all of it\.$/);
      const goals = JSON.stringify(w.s().goals.map((g) => [g.name, g.status]));
      await w.asks(text);
      expect(active(w)).toBe(1);
      expect(JSON.stringify(w.s().goals.map((g) => [g.name, g.status]))).toBe(goals);
    }, 120_000);
  }
  it('the exact yes still forgets', async () => {
    const w = await person();
    await w.asks('remember that rent is 850');
    await w.asks('save £300 for a bike by march');
    await w.asks('forget everything');
    await w.asks('yes');
    expect(active(w)).toBe(0);
  }, 120_000);
  it('"1?" then "yes" under the ask starts no goal', async () => {
    const w = await person();
    await w.asks('remember that rent is 850');
    await w.asks('save £300 for a bike by march');
    await w.asks('forget everything');
    const goals = JSON.stringify(w.s().goals.map((g) => [g.name, g.status]));
    await w.asks('1?');
    await w.asks('yes');
    expect(JSON.stringify(w.s().goals.map((g) => [g.name, g.status]))).toBe(goals);
  }, 120_000);
});

describe('M10 (MR7a A2): a newer set-up question sent after a read-back', () => {
  async function flowThenNewer(steps: string[]) {
    const { w, q } = await setUpQuestion('jay', 'maybe_refund');
    w.edit((st) => { const x = st.questions.find((y) => y.id === q.id)!; x.status = 'queued'; delete (x as { askedAt?: string }).askedAt; });
    for (const s of steps) await w.asks(s);
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
    w.edit((st) => { const x = st.questions.find((y) => y.id === q.id)!; x.status = 'asked'; x.askedAt = w.clock.now().toISOString(); });
    await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
    return { w, q };
  }
  for (const [steps, texts] of [
    [['split £48 dinner with jay'], ['save it', 'yes save it', 'split it', 'count it', 'log it', 'save it please']],
    [['save £300 for a bike by march'], ['start it', 'yes start it', 'save it']],
  ] as [string[], string[]][]) {
    for (const text of texts) {
      it(`${steps[0]} + "${text}": the refund question is not answered, nothing saved or started`, async () => {
        const { w, q } = await flowThenNewer(steps);
        const before = JSON.stringify([w.s().splits ?? [], w.s().goals.map((g) => [g.name, g.status]), w.s().txns.length]);
        await w.asks(text);
        const x = w.s().questions.find((y) => y.id === q.id)!;
        expect(x.status).toBe('asked');
        expect(x.answer).toBeUndefined();
        expect(JSON.stringify([w.s().splits ?? [], w.s().goals.map((g) => [g.name, g.status]), w.s().txns.length])).toBe(before);
      }, 120_000);
    }
  }
});

/** "Undo the £12 on lunch? Reply yes or no.": asked when the spend is no longer the thing just done (40 minutes and another text later). */
async function toUndoQuestion(w: { asks: (t: string) => Promise<string[]>; clock: { now: () => Date; set: (iso: string) => void } }): Promise<void> {
  await w.asks('spent £12 on lunch');
  w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
  await w.asks('what can i spend today');
  await w.asks('undo');
}

describe('M10 (MR8a A1): "yes undo it" with a newer set-up question out', () => {
  for (const text of ['yes undo it', 'yes, undo it', 'yes undo', 'ok undo', 'yeah undo that', 'sure undo it please']) {
    it(`"${text}": the refund question is not answered`, async () => {
      const { w, q } = await setUpQuestion('jay', 'maybe_refund');
      w.edit((st) => { const x = st.questions.find((y) => y.id === q.id)!; x.status = 'queued'; delete (x as { askedAt?: string }).askedAt; });
      await toUndoQuestion(w);
      expect(w.s().flow?.type).toBe('undo_confirm');
      w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
      w.edit((st) => { const x = st.questions.find((y) => y.id === q.id)!; x.status = 'asked'; x.askedAt = w.clock.now().toISOString(); });
      await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
      await w.asks(text);
      const x = w.s().questions.find((y) => y.id === q.id)!;
      expect(x.status).toBe('asked');
      expect(x.answer).toBeUndefined();
    }, 120_000);
  }
  it('with the undo question still last, "yes undo it" undoes', async () => {
    const w = await person();
    await toUndoQuestion(w);
    expect(w.s().flow?.type).toBe('undo_confirm');
    const n = w.s().txns.filter((t) => t.description === 'LUNCH').length;
    await w.asks('yes undo it');
    expect(w.s().txns.filter((t) => t.description === 'LUNCH').length).toBe(n - 1);
  }, 120_000);
});

describe('M10 (MR7a B2): a timed-out read-back is not shown again', () => {
  it('"1?" three days later: one line, no read-back, nothing saved', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    w.clock.set(new Date(w.clock.now().getTime() + 3 * 24 * 60 * 60_000).toISOString());
    const out = await w.asks('1?');
    expect(out.join('\n')).not.toMatch(/Shall I save it\?/);
    expect((w.s().splits ?? []).length).toBe(0);
  }, 120_000);
});

describe('M10 (MR8a A3): "Has Jay paid?" under the forget-everything ask', () => {
  for (const text of ['1', 'one', 'first', '£5']) {
    it(`"${text}" sent to the forget ask marks nothing paid`, async () => {
      const { OPENERS, appliedSig } = await import('./support/m7Tables');
      const o = await OPENERS.splitpaid();
      await o.say('remember that rent is 850');
      const ask = await o.say('forget everything');
      expect(ask.join('\n')).toMatch(/Reply yes to forget all of it\.$/);
      const before = appliedSig(o.s());
      await o.say(text);
      expect(appliedSig(o.s())).toBe(before);
      expect((o.s().memories ?? []).filter((m) => m.status === 'active').length).toBe(1);
    }, 120_000);
  }
});
