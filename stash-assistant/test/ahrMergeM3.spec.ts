// Merge round M3 (18 Nov 2026): review MR1a (consent and money) and MR1b (nothing lost, figures) of the merged branch. Rules only.
import { describe, expect, it } from 'vitest';
import { world, DETAILS, say, type World } from './support/sendWorld';
import { counts, person, setUpQuestion } from './support/reviewX4';
import { refresh } from '../src/brain/context';
import type { UserState } from '../src/types';

const creates = (w: World) => w.paths('/payment_initiation/payment/create').length;
const manual = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => t.amount);

/** A send read-back with the yes / no set-up question "Has the price gone up?" asked before it (still open underneath). */
async function sendOverSetup(): Promise<{ w: World; qid: string }> {
  const { w: pw } = await setUpQuestion('sam', 'amount_changed');
  const w = await world();
  const st = w.s();
  st.txns.push(...structuredClone(pw.s().txns));
  (st as unknown as Record<string, unknown>).accounts = structuredClone((pw.s() as unknown as Record<string, unknown>).accounts);
  refresh(st, w.deps.clock.now());
  const mine = st.questions.find((x) => x.kind === 'amount_changed');
  if (!mine) throw new Error('no amount_changed question');
  for (const x of st.questions) if (x.status === 'asked') x.status = 'queued';
  mine.status = 'asked'; mine.askedAt = w.deps.clock.now().toISOString();
  w.deps.store.put(st);
  await w.deps.send(w.userId, 'question', `${mine.prompt}\n${mine.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
  await w.say('send £20 to Jay for dinner');
  await w.say(DETAILS);
  return { w, qid: mine.id };
}

describe('MR1a finding 1: a yes at the send read-back never answers an older open question', () => {
  const ROWS: [string, RegExp | null, number][] = [
    ['yes and how much is left this week', /left this week/, 0],
    ['yes, spent £6 on coffee', /£6 on coffee/, -600],
    ['yes and £5 coffee', /£5 on coffee/, -500],
    ['no, spent £6 on coffee', /£6 on coffee/, -600],
  ];
  it.each(ROWS)('"%s": nothing sent, the set-up question untouched, only the rest is read', async (text, rest, spend) => {
    const { w, qid } = await sendOverSetup();
    const out = await say(w, text); await w.flush();
    const q = w.s().questions.find((x) => x.id === qid)!;
    expect(creates(w)).toBe(0);
    expect(q.status).toBe('asked');
    expect((q as { answer?: unknown }).answer ?? null).toBeNull();
    expect(out[0]).toMatch(/^OK, nothing sent\./);
    expect(out.join('\n')).not.toMatch(/plan on Netflix|Your week is now/);
    if (rest) expect(out[1]).toMatch(rest);
    if (spend) expect(manual(w.s())).toEqual([spend]);
  });

  it.each(ROWS)('after the one plain-YES ask, "%s": nothing sent, the rest is read, never lost', async (text, rest, spend) => {
    const { w, qid } = await sendOverSetup();
    // (Fast transfer, 20 Nov 2026: "yes please mate" now sends; a yes said as a question still gets the one plain-YES ask.)
    const ask = await say(w, 'yes?'); await w.flush();
    expect(ask.join('\n')).toMatch(/plain YES/);
    const out = await say(w, text); await w.flush();
    expect(creates(w)).toBe(0);
    expect(w.s().questions.find((x) => x.id === qid)!.status).toBe('asked');
    expect(out[0]).toMatch(/^OK, nothing sent\./);
    if (rest) expect(out[1]).toMatch(rest);
    if (spend) expect(manual(w.s())).toEqual([spend]);
    // (A strict YES now finds nothing to send.)
    await say(w, 'YES'); await w.flush();
    expect(creates(w)).toBe(0);
  });

  it('a strict YES still sends exactly once with the set-up question open underneath, and leaves it untouched', async () => {
    const { w, qid } = await sendOverSetup();
    await say(w, 'yes'); await w.flush();
    expect(creates(w)).toBe(1);
    expect(w.s().questions.find((x) => x.id === qid)!.status).toBe('asked');
    await say(w, 'yes'); await w.flush();
    expect(creates(w)).toBe(1);
  });
});

describe('MR1a findings 7, 10: the rest at the send read-back, a new amount there', () => {
  it.each([['no wait it was £15', '£15'], ['no make it £15', '£15'], ['yes but make it £40', '£40'], ['make it £40', '£40'], ['yes £40', '£40'], ['no it was £15', '£15']])(
    '"%s": the new amount read back, nothing sent yet (fast transfer, 20 Nov 2026: never a restart)', async (text, amount) => {
      const w = await world();
      await w.say('spent £12 on lunch');
      await w.say('send £20 to Jay for dinner');
      await w.say(DETAILS);
      const out = await say(w, text); await w.flush();
      expect(creates(w)).toBe(0);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatch(new RegExp(`^Send ${amount} to Jay Smith \\(sort code 40-47-84, account ending 7729\\) for dinner\\?`));
      expect(manual(w.s())).toEqual([-1200]);
      expect(w.s().flow).toMatchObject({ type: 'send_money', awaiting: 'confirm' });
    });

  it('"yes but £40" is no spend: nothing logged, nothing sent', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    const out = await say(w, 'yes but £40'); await w.flush();
    expect(creates(w)).toBe(0);
    expect(manual(w.s())).toEqual([]);
    expect(out).toHaveLength(1);
  });
});

describe('MR1a finding 11: way-out words handled evenly', () => {
  it.each(['yes cancel', 'yes and cancel', 'ok cancel', 'cancel'])('goal date question, "%s": the goal let go in its one line', async (text) => {
    const w = await person();
    await w.asks('save £300 for a bike');
    expect(await w.asks(text)).toEqual(["Okay, I've dropped Bike."]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
  });
  it.each([['amount_changed', 'sam'], ['missing_payment', 'alex'], ['variable_income', 'priya']])('set-up %s: "cancel", "yes cancel", "ok cancel" do the same; "nah leave it" is a way out, never the no', async (kind, persona) => {
    for (const text of ['cancel', 'yes cancel', 'ok cancel']) {
      const { w, q } = await setUpQuestion(persona, kind);
      const before = counts(w.s());
      expect(await w.asks(text), text).toEqual(["OK, I'll leave that one."]);
      const now = w.s().questions.find((x) => x.id === q.id)!;
      expect(now.status, text).toBe('skipped');
      expect((now as { answer?: unknown }).answer ?? null, text).toBeNull();
      expect(counts(w.s()), text).toBe(before);
    }
    const { w, q } = await setUpQuestion(persona, kind);
    const out = await w.asks('nah leave it');
    const now = w.s().questions.find((x) => x.id === q.id)!;
    expect(now.status).toBe('skipped');
    expect((now as { answer?: unknown }).answer ?? null).toBeNull();
    expect(out[0]).toMatch(/leave that out/);
  });
});

describe('MR1b F1: the menu, the bank-duplicate question and the undo question are never let go in silence', () => {
  const dup = (st: UserState, day: string) => st.txns.push({ id: 'tl_pret', date: day, amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' } as never);
  const OPEN: [string, RegExp, () => Promise<Awaited<ReturnType<typeof person>>>][] = [
    ['menu', /^I haven't logged the £8\.$/, async () => { const w = await person(); await w.asks("couldn't resist £8 on sweets at tesco"); expect(w.s().flow?.type).toBe('clarify'); return w; }],
    ['bank-duplicate', /^I've kept both\.$/, async () => {
      const w = await person();
      w.edit((st) => dup(st, w.snap().today));
      await w.asks('spent £12 on lunch');
      expect(w.s().flow?.type).toBe('same_payment');
      return w;
    }],
    ['undo', /^OK, I've left it as it is\.$/, async () => {
      const w = await person();
      await w.asks('spent £12 on lunch');
      w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
      await w.asks('what can i spend today');
      await w.asks('undo');
      expect(w.s().flow?.type).toBe('undo_confirm');
      return w;
    }],
  ];
  for (const [name, line, make] of OPEN) {
    // (Merge M6, MR3a finding 8, expectation changed: a lone "👍" is a yes at the bank-duplicate and undo questions, and at the menu a yes
    // in any form is no answer: asked again once (finding 3). Its own test is below.)
    it.each(['spent £7 on lunch', 'how much is left this week', '...', '?'])(`${name} + "%s": the reply, then the item's one let-go line, last`, async (text) => {
      const w = await make();
      const out = await w.asks(text);
      expect(out.length).toBeGreaterThanOrEqual(2);
      expect(out.at(-1)).toMatch(line);
      expect(out.filter((m) => line.test(m))).toHaveLength(1);
      expect(w.s().flow).toBeUndefined();
    });
    it(`${name} + "👍": Merge M6 (findings 3, 8): the yes at a yes / no question; asked again at the menu, nothing logged`, async () => {
      const w = await make();
      const cash = manual(w.s()).length;
      const out = await w.asks('👍');
      if (name === 'menu') {
        expect(out.join('\n')).toMatch(/^I didn't catch that\./);
        expect(w.s().flow?.type).toBe('clarify');
        expect(manual(w.s()).length).toBe(cash);
      } else if (name === 'bank-duplicate') {
        expect(w.s().flow).toBeUndefined();
        expect(manual(w.s()).length).toBe(cash - 1); // (the typed £12 is the bank's: counted once)
      } else {
        expect(w.s().flow).toBeUndefined();
        expect(manual(w.s()).length).toBe(cash - 1); // (removed)
      }
    });
  }
});

describe('MR1b F3: "Do you mean the £12 on lunch?" after a correction is a real yes / no', () => {
  it.each(['yes', 'yes it was £15', 'the £12 was £15', 'lunch was £15 not £12', 'change the lunch to £15', 'yes the lunch'])('"%s": that one spend becomes £15, once; no second spend, no sum', async (text) => {
    const w = await person();
    await w.asks('spent £12 on lunch');
    await w.asks('how much is left this week');
    const ask = await w.asks('no it was £15');
    expect(ask).toEqual(['Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it.']);
    const n = w.s().txns.length;
    const out = await w.asks(text);
    expect(manual(w.s())).toEqual([-1500]);
    expect(w.s().txns.length).toBe(n);
    expect(out.join('\n')).toMatch(/^Changed lunch from £12 to £15\./);
    expect(out.join('\n')).not.toMatch(/£27|Did you mean/);
  });
  it('"no": it stays at £12', async () => {
    const w = await person();
    await w.asks('spent £12 on lunch');
    await w.asks('how much is left this week');
    await w.asks('no it was £15');
    expect(await w.asks('no')).toEqual(['Okay, it stays at £12.']);
    expect(manual(w.s())).toEqual([-1200]);
  });
});

describe('MR1b F5: "no wait it was £15" at "Undo the £12 on lunch?"', () => {
  it.each(['no wait it was £15', 'no it was £15', 'nah make it £15'])('"%s": that spend becomes £15 in one line; the undo question closed; never "send it again"', async (text) => {
    const w = await person();
    await w.asks('spent £12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.asks('what can i spend today');
    expect((await w.asks('undo'))[0]).toMatch(/^Undo the £12 on lunch\?/);
    const out = await w.asks(text);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^Changed lunch from £12 to £15\./);
    expect(out[0]).not.toMatch(/send it again/i);
    expect(manual(w.s())).toEqual([-1500]);
    expect(w.s().flow).toBeUndefined();
  });
});

describe('MR1b F4: "new year\'s day" at the end of the year is the one to come', () => {
  it.each(['2026-12-18', '2026-12-24', '2026-12-31'])('%s: the honest can\'t-see-the-future line, never this year\'s 1 Jan', async (day) => {
    const w = await person();
    w.clock.set(`${day}T12:00:00.000Z`);
    const out = await w.asks("how much did i spend on new year's day");
    expect(out).toEqual(["I can't see spending that hasn't happened yet, so I can't say what you'll spend on New Year's Day."]);
  });
  it('2026-12-11: 1 Jan this year, 344 days back, is answered with its year said', async () => {
    const w = await person();
    w.clock.set('2026-12-11T12:00:00.000Z');
    expect((await w.asks("how much did i spend on new year's day"))[0]).toMatch(/New Year's Day \(Thu 1 Jan 2026\)/);
  });
  it('2027-01-02: this 1 Jan, said without a year', async () => {
    const w = await person();
    w.clock.set('2027-01-02T12:00:00.000Z');
    expect((await w.asks("how much did i spend on new year's day"))[0]).toMatch(/New Year's Day \(Fri 1 Jan\)/);
  });
});

describe('MR1b F2: the leftover offer and its move are capped at the goal\'s room', () => {
  it('review text: the head says the week\'s own left; the offer names the capped amount against it', async () => {
    const { weeklyReview } = await import('../src/copy/messages');
    const r = { weekStart: '2026-11-09', weekEnd: '2026-11-15', budget: 16200, spent: 11216, left: 4984, underBudget: true, streak: 1,
      next: { budget: 16200, billsThisWeek: [] }, billsNextWeek: [], goalProgress: [{ goalId: 'g1', name: 'Holiday', saved: 49000, target: 50000 }],
      leftoverOffer: { amount: 1000, goalId: 'g1', goalName: 'Holiday' } } as never;
    const text = weeklyReview(r);
    expect(text).toMatch(/£49\.84 left/);
    expect(text).toMatch(/Move £10 of the £49\.84 you didn't spend into Holiday\?/);
  });
  it.each([[1000, 4900, 50000, /^Done, \*£10\* moved into Holiday\. You did it! Holiday is fully saved\./], [4950, 4900, 49950, /^Done, \*£49\* moved into Holiday\.$/], [0, 4900, 50000, /^Holiday is already fully saved, so nothing moved\.$/]] as const)(
    'room %i, offer %i: saved ends at %i, never past the target; the true amount said', async (room, amount, end, line) => {
      const w = await person();
      let gid = '';
      w.edit((st) => { const g = st.goals.find((x) => x.name === 'Holiday')!; g.saved = g.target - room; gid = g.id; st.flow = { type: 'leftover', amount: amount as never, goalId: gid, at: w.clock.now().toISOString() }; });
      await w.deps.send(w.userId, 'question', `Move £49 you didn't spend into Holiday?\n1 Yes\n2 Keep it`);
      const out = await w.asks('1');
      const g = w.s().goals.find((x) => x.id === gid)!;
      expect(g.saved).toBe(end);
      expect(g.saved).toBeLessThanOrEqual(g.target);
      expect(out[0]).toMatch(line);
    });
});

describe('MR1b F6, F7: spends said while something is open', () => {
  type W = Awaited<ReturnType<typeof person>>;
  const CTX: [string, () => Promise<W>, RegExp][] = [
    ['goal read-back', async () => { const w = await person(); await w.asks('save £300 for a bike by march'); return w; }, /Still want the Bike goal\?/],
    ['split read-back', async () => { const w = await person(); await w.asks('split £48 dinner with jay'); return w; }, /Shall I save it\?$/],
    ['undo question', async () => {
      const w = await person(); await w.asks('spent £12 on lunch'); w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
      await w.asks('what can i spend today'); await w.asks('undo'); return w;
    }, /^Undo the £12 on lunch\?/],
    ['set-up question', async () => (await setUpQuestion('sam', 'amount_changed')).w, /Netflix went from £10\.99 to £12\.99/],
  ];
  for (const [name, make, again] of CTX) {
    // (Merge M6, MR3a finding 5, the decided rule, expectation changed: "ok £12 lunch and £3 bus" is no clear yes: the spends follow the
    // "ok" with no joiner, so they may be the item's new amount. Nothing is applied and nothing is logged; the item is asked again.)
    it.each(['ok £12 lunch and £3 bus', 'yes £12 lunch and £3 bus'])(`${name}, "%s": no clear yes: nothing logged, nothing applied, asked again`, async (text) => {
      const w = await make();
      const before = manual(w.s()).length;
      const out = await w.asks(text);
      expect(manual(w.s()).length).toBe(before);
      expect(out.join('\n')).toMatch(/^Okay, I(?: haven't done anything yet|'ll leave that open)\./);
      // (Asked again as it was read back: the goal's own read-back, "1 Yes, start it", rather than "Still want the Bike goal?".)
      expect(out.at(-1)).toMatch(name === 'goal read-back' ? /1 Yes, start it/ : new RegExp(again.source.replace(/^\^/, '')));
      expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
      expect((w.s().splits ?? []).length).toBe(0);
    });
    it.each(['£12 lunch and £3 bus'])(`${name}, "%s": both logged once, labelled; the open item asked again last`, async (text) => {
      const w = await make();
      const before = manual(w.s()).length;
      const out = await w.asks(text);
      const added = w.s().txns.filter((t) => t.type === 'cash_manual').slice(before).map((t) => `${t.description} ${t.amount}`);
      expect(added).toEqual(['LUNCH -1200', 'BUS -300']);
      expect(out[0]).toMatch(/^Logged £12 lunch and £3 bus\./);
      // (Open items, 19 Nov, MR2b N14 b: with a second £12 lunch now logged, the undo question names its own by the time it was logged.)
      expect(out.at(-1)).toMatch(new RegExp(again.source.replace('Undo the £12 on lunch\\?', 'Undo the £12 on lunch(?: you logged at \\d\\d:\\d\\d)?\\?')));
      expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
      expect((w.s().splits ?? []).length).toBe(0);
    });
    it(`${name}, "it should have been £15 but they charged £18": only the charged £18 is offered; never £33 or £15; nothing logged`, async () => {
      const w = await make();
      const before = manual(w.s()).length;
      const out = (await w.asks('it should have been £15 but they charged £18')).join('\n');
      expect(out).toMatch(/1 Log £18 you spent/);
      expect(out).not.toMatch(/£33|Log £15/);
      expect(manual(w.s()).length).toBe(before);
    });
  }
});

describe('Part 3 and MR1b lows', () => {
  it('"£20 on make up" is labelled "make up"', async () => {
    const w = await person();
    expect((await w.asks('£20 on make up'))[0]).toMatch(/^Got it, £20 on make up\./);
    expect(w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => t.description)).toEqual(['MAKE UP']);
  });
  it.each(['spent £5 on no', 'paid £5 on yes', 'spent £5 on nah'])('"%s": nothing logged; one line asks what it was on', async (text) => {
    const w = await person();
    expect(await w.asks(text)).toEqual(['I haven\'t logged the £5: what was it on? Say it like "spent £5 on lunch".']);
    expect(manual(w.s())).toEqual([]);
  });
  it.each(['skip', 'dunno', 'not sure', 'leave it'])('F13 g: "%s" to "How should people pay you back?" lets it go in its one line', async (text) => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    await w.asks('yes');
    expect(await w.asks(text)).toEqual(['OK, nothing saved. Say "add my pay-back details" any time.']);
    expect(w.s().payee).toBeUndefined();
  });
});
