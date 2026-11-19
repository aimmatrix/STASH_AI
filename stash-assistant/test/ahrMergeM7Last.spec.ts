// Merge round M7 (18 Nov 2026): T4 ("only the last question asked", for every pair), the reviewer's second-try sequences, and the named
// texts of MR4a findings 2, 3, 4, 5, 7 and 10. Rules only, scripted state; expectations written out.
import { describe, expect, it } from 'vitest';
import { ITEMS, OPENERS, appliedSig, splitPaid } from './support/m7Tables';
import { person, setUpQuestion } from './support/reviewX4';
import { TAKEN_BACK, TAKEN_BACK_QUESTION } from '../src/copy/ask';
import type { UserState } from '../src/types';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TB = new RegExp(`${esc(TAKEN_BACK)}|${esc(TAKEN_BACK_QUESTION)}`, 'g');
const takeBacks = (out: string[]) => out.reduce((n, m) => n + (m.match(TB) ?? []).length, 0);
const qOf = (s: UserState, id: string) => s.questions.find((q) => q.id === id)!;
const cash = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => `${-t.amount}:${t.description}`).sort();
const jay = (s: UserState) => (s.splits ?? [])[0]?.people.find((p) => p.name === 'Jay');
const mem = (s: UserState) => (s.memories ?? []).filter((m) => m.status === 'active').length;

describe('T4: the forget-everything ask over an older set-up question (MR4a finding 6)', () => {
  const open = async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    await w.asks('remember that rent is 850');
    await w.asks('forget everything');
    return { w, q };
  };
  it('a not-clear reply is the forget ask\'s: nothing forgotten, the older question untouched, never skipped', async () => {
    for (const X of ['yes can you wait', 'yes 🤔']) {
      const { w, q } = await open();
      const out = (await w.asks(X)).join(' // ');
      expect(out, X).toMatch(/I haven't forgotten anything/);
      expect(out, X).not.toMatch(/Netflix/);
      expect(qOf(w.s(), q.id).status, X).toBe('asked');
      expect(mem(w.s()), X).toBe(1);
      await w.asks(X);
      expect(qOf(w.s(), q.id).status, `${X} ×2`).toBe('asked');
      expect(mem(w.s()), `${X} ×2`).toBe(1);
    }
  });
  it('a plain yes forgets; the older question still waits', async () => {
    const { w, q } = await open();
    expect((await w.asks('yes')).join(' ')).toMatch(/forgotten all of it/);
    expect(mem(w.s())).toBe(0);
    expect(qOf(w.s(), q.id).status).toBe('asked');
  });
});

describe('T4: "Has Jay paid?" is answered only as the last question asked (MR4a finding 8)', () => {
  it('a bare "yes" after an unrelated exchange marks nothing: the question is asked again', async () => {
    const o = await splitPaid();
    await o.say('what can i spend today');
    const out = (await o.say('yes')).join(' ');
    expect(jay(o.s())?.status).toBe('open');
    expect(out).toMatch(/Has Jay paid/);
    await o.say('yes');
    expect(jay(o.s())?.status).toBe('paid');
  });
  it('over an older set-up question: replies go to "Has Jay paid?", the older one is never answered by them', async () => {
    const o = await splitPaid({ older: true });
    const older = o.olderId!;
    expect(older).toBeDefined();
    const out = await o.say('yes can you wait');
    expect(takeBacks(out)).toBe(1);
    expect(jay(o.s())?.status).toBe('open');
    expect(qOf(o.s(), older).status).toBe('asked');
    await o.say('yes');
    expect(jay(o.s())?.status).toBe('paid');
    expect(qOf(o.s(), older).status).toBe('asked');
  });
});

describe('T4: the undo question over an older set-up question (MR4a finding 10): the older one comes back', () => {
  const open = async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    await w.asks('spent £12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.asks('what can i spend today');
    expect((await w.asks('undo')).join(' ')).toMatch(/Undo the £12 on lunch\?/);
    return { w, q };
  };
  it('once the undo is done', async () => {
    const { w, q } = await open();
    const out = (await w.asks('yes')).join(' // ');
    expect(out).toMatch(/Removed: £12 on lunch/);
    expect(out).toMatch(/Netflix went from £10\.99 to £12\.99/);
    await w.asks('yes');
    expect(qOf(w.s(), q.id).status).toBe('answered');
  });
  it('once the undo is let go (two not-clear replies), or answered no', async () => {
    for (const seq of [['yes can you wait', 'yes can you wait'], ['no']]) {
      const { w, q } = await open();
      let last: string[] = [];
      for (const t of seq) last = await w.asks(t);
      expect(cash(w.s()), seq.join(',')).toEqual(['1200:LUNCH']);
      expect(last.join(' // '), seq.join(',')).toMatch(/Netflix went from £10\.99 to £12\.99/);
      await w.asks('yes');
      expect(qOf(w.s(), q.id).status, seq.join(',')).toBe('answered');
    }
  });
});

describe('the reviewer\'s second-try sequences, every item (MR4a section 4)', () => {
  // (Forget everything has its own: above, and test/ahrMergeM6.spec.ts.)
  for (const item of ITEMS.filter((x) => x !== 'forget')) {
    it(item, async () => {
      const b = await OPENERS[item](); const before = appliedSig(b.s());
      const y = await OPENERS[item](); await y.say('yes'); const yes = appliedSig(y.s());
      const n = await OPENERS[item](); await n.say('no'); const no = appliedSig(n.s());
      const wrong: string[] = [];
      for (const X of ['yes can you wait', 'yes 🤔']) {
        const a = await OPENERS[item]();
        const first = await a.say(X);
        // (The "use my bank account?" offer asks again in its own words: "Just say yes or no when you're ready.")
        const once = item === 'use_bank' ? /Just say yes or no/.test(first.join(' ')) : takeBacks(first) === 1;
        if (appliedSig(a.s()) !== before || !a.open(a.s()) || !once) wrong.push(`${item}|${X}: first reply not asked again once :: ${first.join(' // ').slice(0, 160)}`);
        const second = await a.say(X);
        if (appliedSig(a.s()) !== before || a.open(a.s()) || takeBacks(second) !== 0) wrong.push(`${item}|${X} ×2: not let go in its line :: ${second.join(' // ').slice(0, 160)}`);
        const p = await OPENERS[item]();
        await p.say(X);
        await p.say('yes');
        if (appliedSig(p.s()) !== yes) wrong.push(`${item}|${X}, yes: not the yes once`);
        const q = await OPENERS[item]();
        await q.say(X);
        await q.say('no');
        if (appliedSig(q.s()) !== no) wrong.push(`${item}|${X}, no: not the no`);
      }
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});

describe('the named texts of MR4a findings 2, 3, 4, 5, 7, 10', () => {
  it('finding 2: "Has Jay paid?" marks nothing on these', async () => {
    for (const t of ['yes cancel', 'yes forget it', 'yes leave it', 'yes, also cancel netflix', "yes don't worry, cancel", 'yes and pay jay £10', 'yes 1️⃣', 'yes, and jay £5']) {
      const o = await splitPaid();
      const before = appliedSig(o.s());
      await o.say(t);
      expect(appliedSig(o.s()), t).toBe(before);
      expect(jay(o.s())?.paidMinor ?? 0, t).toBe(0);
    }
  });
  it('finding 2: the invited answers still work', async () => {
    for (const [t, paid, status] of [['yes', 0, 'paid'], ['he paid £10', 1000, 'open'], ['yes £10', 1000, 'open'], ['£10 so far', 1000, 'open']] as const) {
      const o = await splitPaid();
      await o.say(t);
      expect(jay(o.s())?.status, t).toBe(status);
      if (status === 'open') expect(jay(o.s())?.paidMinor, t).toBe(paid);
    }
  });
  it('findings 3, 4, 5: "that works 🤔", "that works..", "yes keep it", "yes don\'t worry" apply nothing; "absolutely not" is a no', async () => {
    for (const [item, t] of [['leftover', 'that works 🤔'], ['leftover', 'that works..'], ['leftover', 'yes keep it'], ['undo', 'yes keep it'], ['undo', 'yes keep them'],
      ['goalconfirm', 'yes keep it'], ['goalconfirm', "yes don't worry"], ['split', 'that works 🤔'], ['bank-dup', 'that works..'], ['setup amount_changed', 'that works 🤔']]) {
      const o = await OPENERS[item]();
      const before = appliedSig(o.s());
      await o.say(t);
      expect(appliedSig(o.s()), `${item}|${t}`).toBe(before);
    }
    for (const t of ['absolutely not', 'of course not', 'definitely not']) {
      const n = await OPENERS['setup maybe_refund'](); await n.say('no');
      const o = await OPENERS['setup maybe_refund'](); await o.say(t);
      expect(appliedSig(o.s()), t).toBe(appliedSig(n.s()));
    }
  });
  it('finding 7: the correction ask logs nothing on "yes £40 dinner" / "yes but it was £40 on dinner"; its own answer still works', async () => {
    const ask = async () => { const w = await person(); await w.asks('spent £12 on lunch'); await w.asks('how much is left this week'); await w.asks('no it was £15'); return w; };
    for (const t of ['yes £40 dinner', 'yes but it was £40 on dinner']) {
      const w = await ask();
      const out = await w.asks(t);
      expect(cash(w.s()), t).toEqual(['1200:LUNCH']);
      expect(takeBacks(out), t).toBe(1);
      expect(w.s().flow?.type, t).toBe('redo');
      expect((await w.asks(t)).join(' '), `${t} ×2`).toMatch(/stays at £12/);
      expect(cash(w.s()), `${t} ×2`).toEqual(['1200:LUNCH']);
    }
    const w = await ask();
    await w.asks('yes it was £16');
    expect(cash(w.s())).toEqual(['1600:LUNCH']);
  });
  it('finding 7: the goal pick logs nothing on them either', async () => {
    for (const t of ['yes £40 dinner', 'yes but it was £40 on dinner']) {
      const w = await person();
      const goals = JSON.stringify(w.s().goals.map((g) => (g as { saved?: number }).saved));
      expect((await w.asks('add £100 to my goal')).join(' ')).toMatch(/Which goal should the £100 go into\?/);
      const out = await w.asks(t);
      expect(cash(w.s()), t).toEqual([]);
      expect(JSON.stringify(w.s().goals.map((g) => (g as { saved?: number }).saved)), t).toBe(goals);
      expect(takeBacks(out), t).toBe(1);
      await w.asks(t);
      expect(cash(w.s()), `${t} ×2`).toEqual([]);
    }
  });
  it('finding 10: "yes what\'s my balance" at the bank-duplicate question counts it once, then answers', async () => {
    const y = await OPENERS['bank-dup'](); await y.say('yes');
    const o = await OPENERS['bank-dup']();
    const out = (await o.say("yes what's my balance")).join(' // ');
    expect(appliedSig(o.s())).toBe(appliedSig(y.s()));
    expect(out).toMatch(/Your accounts/);
    expect(out).not.toMatch(/Did you mean/);
  });
  it('finding 10: a person\'s name alone is no spend label after a yes ("yes, and jay £5" logs nothing)', async () => {
    for (const item of ['split', 'undo', 'leftover', 'clarify', 'setup amount_changed']) {
      const o = await OPENERS[item](); const before = appliedSig(o.s());
      await o.say('yes, and jay £5');
      expect(appliedSig(o.s()), item).toBe(before);
    }
  });
});
