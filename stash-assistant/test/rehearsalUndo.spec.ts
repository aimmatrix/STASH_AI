// Rehearsal fix 2 (19 Nov live run): "spent 12 quid on lunch at pret", "no i meant 15", "undo" (back to £12), "undo" said
// 'That's already undone. Say "undo the one before"...'. The bare word "undo" straight after an undo that acted now goes one further
// back, the way "undo the one before" does (the same checks: age, Sunday review, the last-thing rule that asks first when unsure).
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';

type W = Awaited<ReturnType<typeof person>>;
const lunch = (w: W) => w.s().txns.filter((t) => t.id.startsWith('cash_'));

describe('rehearsal 2: a second plain "undo" straight after an undo means the one before', () => {
  it('correction, undo, undo: the £12 lunch comes off', async () => {
    const w = await person();
    await w.asks('spent 12 quid on lunch at pret');
    expect((await w.asks('no i meant 15')).join(' ')).toMatch(/from £12 to £15/);
    const first = (await w.asks('undo')).join(' ');
    expect(first).toMatch(/^Put the old amount back: £12 on lunch/);
    expect(lunch(w).map((t) => t.amount)).toEqual([-1200]);
    const second = (await w.asks('undo')).join(' | ');
    console.log(`REPLY undo #2: ${second}`);
    expect(second).toMatch(/^Removed: £12 on lunch at pret\./); // (Terra round 2, R6: the shop is kept)
    expect(lunch(w)).toHaveLength(0);
    // and once more: nothing before it, nothing changes
    expect((await w.asks('undo')).join(' ')).toMatch(/nothing before that/i);
  });

  it('with a question in between, a plain "undo" still changes nothing', async () => {
    const w = await person();
    await w.asks('spent 12 quid on lunch at pret');
    await w.asks('no i meant 15');
    await w.asks('undo');
    await w.asks('how much is left this week');
    expect((await w.asks('undo')).join(' ')).toMatch(/already undone/);
    expect(lunch(w).map((t) => t.amount)).toEqual([-1200]);
  });

  it('other words straight after an undo ("undo that", "take it back", "delete that") change nothing more', async () => {
    for (const text of ['undo that', 'take it back', 'delete that', 'undo the last one']) {
      const w = await person();
      await w.asks('spent 12 quid on lunch at pret');
      await w.asks('no i meant 15');
      await w.asks('undo');
      await w.asks(text);
      expect(lunch(w).map((t) => t.amount), text).toEqual([-1200]);
    }
  });

  it('an undo that asked first ("Undo the £12 on lunch?" then yes) counts as an undo: a plain "undo" next goes one further back', async () => {
    const w = await person();
    await w.asks('spent £5 on coffee');
    await w.asks('spent £12 on lunch');
    await w.asks('how much is left this week'); // something in between: the undo asks first
    expect((await w.asks('undo')).join(' ')).toMatch(/\?/);
    await w.asks('yes');
    expect(lunch(w).map((t) => t.amount)).toEqual([-500]);
    expect((await w.asks('undo')).join(' ')).toMatch(/^Removed: £5 on coffee\./);
    expect(lunch(w)).toHaveLength(0);
  });
});
