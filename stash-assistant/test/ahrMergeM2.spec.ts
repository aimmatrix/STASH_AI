// Merge round M2 (18 Nov 2026): review findings XR4-5, XR4-6, XR4-8 on the merged conversation + polish branches. Rules only (no model).
import { describe, expect, it } from 'vitest';
import { counts, person, setUpQuestion } from './support/reviewX4';
import { playSend } from './support/consentPlay';

const YES_KINDS: [string, string][] = [['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'],
  ['alex', 'missing_payment'], ['jay', 'maybe_refund']];

// ---------------------------------------------------------------------------------------------------------------------------------
describe('XR4-8: a yes with a question mark is a question, not consent', () => {
  const QUERIED = ['yes?', 'YES?', 'yes ?', 'yes??', 'yeah?', 'ok?', 'yep?'];

  it.each(QUERIED)('send read-back, "%s": no approval link, the one plain-YES ask; YES then sends exactly once', async (q) => {
    const r = await playSend([q]);
    expect(r.payments).toBe(0);
    expect(r.replies[0]).toMatch(/plain YES/);
    expect(r.replies[0]).not.toMatch(/approve|plaid/i);
    expect(r.w.s().flow?.type).toBe('send_money');
    const y = await playSend([q, 'yes']);
    expect(y.payments).toBe((await playSend(['yes'])).payments);
    expect(y.payments).toBeGreaterThan(0);
  });

  it('send read-back, "yes?" twice: the second ends it, nothing sent', async () => {
    const r = await playSend(['yes?', 'yes?']);
    expect(r.payments).toBe(0);
    expect(r.replies[1]).toMatch(/nothing sent/i);
    expect(r.w.s().flow).toBeUndefined();
  });

  it.each(QUERIED)('split read-back, "%s": nothing saved, the read-back asked again, last', async (q) => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const before = counts(w.s());
    const out = await w.asks(q);
    expect(counts(w.s())).toBe(before);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^Just say yes or no when you're ready\.\n\nSplit £48 for dinner[\s\S]*Shall I save it\?$/);
    expect(w.s().flow?.type).toBe('split');
    await w.asks('yes');
    expect(w.s().splits ?? []).toHaveLength(1);
  });

  it.each(QUERIED)('goal read-back, "%s": the goal is not started, the read-back asked again', async (q) => {
    const w = await person();
    await w.ask('save £300 for a bike by march');
    const out = await w.asks(q);
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
    expect(out.at(-1)).toMatch(/Bike: £300 by 1 Mar[\s\S]*1 Yes, start it/);
    expect(w.s().flow?.type).toBe('goal');
  });

  for (const [persona, kind] of YES_KINDS) {
    it(`yes/no set-up question (${kind}): "yes?" answers nothing; it is asked again, last`, async () => {
      for (const q of QUERIED) {
        const { w, q: question } = await setUpQuestion(persona, kind);
        const before = counts(w.s());
        const out = await w.asks(q);
        expect(w.s().questions.find((x) => x.id === question.id)!.status, `${kind} "${q}"`).toBe('asked');
        expect(counts(w.s()), `${kind} "${q}"`).toBe(before);
        expect(out.at(-1), `${kind} "${q}"`).toContain(question.prompt.split('\n')[0]);
      }
    });
  }

  it('a "What is it?" question: "yes?" answers nothing; asked again with no yes / no line', async () => {
    const { w, q } = await setUpQuestion('sam', 'p2p_in');
    const out = await w.asks('yes?');
    expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
    expect(out.at(-1)).toMatch(/J SMITH/);
    expect(out.join('\n')).not.toMatch(/yes or no/);
  });

  it('forget everything, "yes?": nothing forgotten, one line says how', async () => {
    const w = await person();
    await w.ask('remember that rent is 850');
    await w.ask('forget everything');
    const out = await w.ask('yes?');
    expect(out).toMatch(/I haven't forgotten anything/);
    expect(await w.ask('what do you remember')).toMatch(/850/);
  });

  it('own pay link read-back, "yes?": not saved, asked again; yes then saves', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    await w.ask('yes');
    expect(await w.ask('monzo.me/alexc')).toMatch(/Put it on your split pages\?$/);
    const out = await w.asks('yes?');
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^Just say yes or no when you're ready\.\n\nGot it: your Monzo link/);
    expect(w.s().flow?.type).toBe('payee');
    expect(await w.ask('yes')).toMatch(/^Saved\./);
  });

  it('plain yeses are unchanged: "yes", "yes!", "yes." save the split', async () => {
    for (const y of ['yes', 'yes!', 'yes.']) {
      const w = await person();
      await w.ask('split £48 dinner with jay');
      await w.asks(y);
      expect(w.s().splits ?? [], y).toHaveLength(1);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('XR4-5: a yes with another amount is never saved at the old amount', () => {
  const CHANGES = ['yes but make it £40', 'yes actually make it £40', 'yes £40 instead', 'yes but £40', 'yes it was £40', 'yes but it was £40',
    'yes £40', 'yeah change it to £40', 'yes lol jk', 'yes, scratch that'];
  // (Live test, 1 Dec 2026: a new figure at a split read-back changes the read-back to it, nothing saved: never "say no, then send it again".
  // A bare "yes £40" is not clearly a new total: asked again as before.)
  it.each(CHANGES)('split read-back, "%s": nothing saved or logged, the read-back asked again', async (text) => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const before = counts(w.s());
    const out = await w.asks(text);
    expect(counts(w.s())).toBe(before);
    expect(out.join('\n')).not.toMatch(/Split saved|Pay me here|Got it, £/);
    expect(out.at(-1)).toMatch(/Shall I save it\?$/);
    if (/£40/.test(text) && text !== 'yes £40') expect(out.at(-1)).toBe('Split £40 for dinner: £20 each for you and Jay. Shall I save it?');
    else if (/£40/.test(text)) expect(out.at(-1)).toMatch(/To change the amount, say no, then send it again with the new amount\./);
    expect(w.s().flow?.type).toBe('split');
  });
  it.each(CHANGES)('goal read-back, "%s": the goal is not started, the read-back asked again', async (text) => {
    const w = await person();
    await w.ask('save £300 for a bike by march');
    const out = await w.asks(text);
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
    expect(out.at(-1)).toMatch(/Bike: £300 by 1 Mar[\s\S]*1 Yes, start it/);
    expect(w.s().flow?.type).toBe('goal');
  });
  for (const [persona, kind] of YES_KINDS) {
    it(`yes/no set-up question (${kind}): none of the changed yeses answers it; asked again, last`, async () => {
      for (const text of CHANGES.filter((x) => !/^yes(?: it was)? £40$/.test(x))) {
        const { w, q } = await setUpQuestion(persona, kind);
        const before = counts(w.s());
        const out = await w.asks(text);
        expect(w.s().questions.find((x) => x.id === q.id)!.status, `${kind} "${text}"`).toBe('asked');
        expect(counts(w.s()), `${kind} "${text}"`).toBe(before);
        expect(out.at(-1), `${kind} "${text}"`).toContain(q.prompt.split('\n')[0]);
      }
    });
  }
  it('"yes it\'s £12.99 now" to "Has the price gone up?" is still its yes', async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    const out = await w.asks("yes it's £12.99 now");
    expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('answered');
    expect(out[0]).toMatch(/plan on Netflix at £12\.99/);
  });
  it('"yes but £40 on games" is still the games spend', async () => {
    const w = await person();
    expect(await w.ask('yes but £40 on games')).toMatch(/^Got it, £40 on games\./);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('XR4-6: a reply word is never a spend\'s label', () => {
  it.each(['£40 on no', '£40 on no make', '£5 on ok', '£3 on nah', '£7 on yes'])('"%s": nothing logged; asked, as a bare amount is', async (text) => {
    const w = await person();
    const before = counts(w.s());
    const out = await w.ask(text);
    expect(counts(w.s())).toBe(before);
    expect(out).toMatch(/Did you mean one of these\?[\s\S]*1 Log £\d+ you spent/);
    expect(out).not.toMatch(/ on (?:no|ok|nah|yes)\b/);
  });
  it.each([['£5 on yes coffee', /^Got it, £5 on coffee\./], ['yes and £5 coffee', /^Got it, £5 on coffee\./], ['£4 on nah a sandwich', /^Got it, £4 on (?:a )?sandwich\./]])('"%s": the thing is the label, never the reply word', async (text, want) => {
    const w = await person();
    expect(await w.ask(text)).toMatch(want);
  });
  it.each(['no it was £40', 'no make it £40', 'nah it was £40', 'yes but make it £40', 'nope it should be £40'])('nothing open, nothing logged lately, "%s": nothing logged or changed; one line', async (text) => {
    const w = await person();
    const before = counts(w.s());
    const out = await w.asks(text);
    expect(counts(w.s())).toBe(before);
    expect(out).toEqual(["I haven't logged anything lately, so there's nothing to change."]);
  });
  it.each(['no it was £15', 'nah make it £15', 'no it should be £15'])('after "spent £12 on lunch", "%s" changes the lunch (logged today, the last thing done)', async (text) => {
    const w = await person();
    await w.ask('spent £12 on lunch');
    const before = counts(w.s());
    expect(await w.ask(text)).toMatch(/^Changed lunch from £12 to £15\./);
    expect(counts(w.s())).toBe(before);
  });
  it('the lunch is not the last thing done: "no it was £15" asks, changes nothing', async () => {
    const w = await person();
    await w.ask('spent £12 on lunch');
    await w.ask('what can i spend today');
    const out = await w.ask('no it was £15');
    expect(out).toMatch(/Do you mean the £12 on lunch\?/);
    expect(w.s().txns.some((t) => t.amount === -1500)).toBe(false);
  });
  // (Live test, 1 Dec 2026: the new figure changes the read-back, nothing saved; was "say it again with the right amount".)
  it.each(['no it was £40', 'no make it £40', 'nah, £40 instead'])('split read-back, "%s": the read-back changes to £40, nothing saved or logged', async (text) => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const before = counts(w.s());
    const out = await w.asks(text);
    expect(counts(w.s())).toBe(before);
    expect(out).toEqual(['Split £40 for dinner: £20 each for you and Jay. Shall I save it?']);
    expect(w.s().flow?.type).toBe('split');
  });
  it('goal read-back, "no it was £400": the goal is dropped, nothing started, one line on the new amount', async () => {
    const w = await person();
    await w.ask('save £300 for a bike by march');
    const out = await w.asks('no it was £400');
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
    expect(out.at(-1)).toBe('If the amount was different, send it again with the right amount.');
    expect(w.s().flow).toBeUndefined();
  });
  for (const [persona, kind] of [...YES_KINDS, ['sam', 'p2p_in'] as [string, string]]) {
    it(`set-up question (${kind}), "no it was £40": nothing logged, not answered, asked again last`, async () => {
      const { w, q } = await setUpQuestion(persona, kind);
      const before = counts(w.s());
      const out = await w.asks('no it was £40');
      expect(counts(w.s())).toBe(before);
      expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
      expect(out.at(-1)).toContain(q.prompt.split('\n')[0]);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('XR4-9: one figure for what is left in the weekly review', () => {
  it('every golden review: the leftover offer names the same "left" figure the head says', async () => {
    const fs = await import('node:fs');
    let checked = 0;
    for (const id of ['priya', 'alex', 'jay', 'sam']) {
      const text = fs.readFileSync(`test/golden/week-${id}.md`, 'utf8');
      for (const block of text.split(/\*\*[^*]+· weekly_review\*\*/).slice(1)) {
        const review = block.split(/\n\n_|\n\*\*/)[0];
        const left = /🎉 (£[\d,.]+) left/.exec(review)?.[1];
        const offer = /Move (.+?) you didn't spend/.exec(review)?.[1];
        if (!left || !offer) continue;
        checked++;
        expect(offer, `${id}: ${review}`).toMatch(new RegExp(`(?:^the ${left.replace('.', '\\.')}$| of the ${left.replace('.', '\\.')}$)`));
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('XR4-10: a named day this year, today or within 14 days, is never last year\'s', () => {
  const on = async (day: string, q: string) => { const w = await person(); w.clock.set(`${day}T12:00:00.000Z`); return (await w.asks(q)).join('\n'); };
  it('20 Dec: "the week before christmas" is this year\'s, so far', async () => {
    const out = await on('2026-12-20', 'how much did i spend the week before christmas');
    expect(out).toMatch(/the week before Christmas so far \(18 Dec to 20 Dec\)/);
    expect(out).not.toMatch(/2025/);
  });
  it.each(['2026-12-12', '2026-12-17'])('%s: "the week before christmas" has not begun: the honest line, never last year\'s', async (day) => {
    const out = await on(day, 'how much did i spend the week before christmas');
    // (Merge M3, MR1b F4 / F13 i: the honest line for a day still to come is "can't see spending that hasn't happened", not "can't work
    // that one out without my assistant model", which is not the reason.)
    expect(out).toMatch(/^I can't see spending that hasn't happened yet/);
    expect(out).not.toMatch(/2025|£\d/);
  });
  it.each(['2026-12-12', '2026-12-20', '2026-12-24'])('%s: "on christmas" is still to come: the honest line', async (day) => {
    const out = await on(day, 'how much did i spend on christmas');
    expect(out).toMatch(/^I can't see spending that hasn't happened yet/); // (Merge M3, as above)
    expect(out).not.toMatch(/2025/);
  });
  it('25 Dec: "on christmas" is today; 5 Dec (20 days off): last year\'s, with its year said', async () => {
    expect(await on('2026-12-25', 'how much did i spend on christmas')).toMatch(/on Christmas \(Fri 25 Dec\)/);
    expect(await on('2026-12-05', 'how much did i spend on christmas')).toMatch(/on Christmas \(Thu 25 Dec 2025\)/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('polish fix5 left-overs', () => {
  it.each(['it should have been £15 but they charged £18', "should've been £15 but they charged me £18", 'it should have been £15, they charged £18'])('"%s": the £18 charged is asked about, never a summed £33; nothing logged unasked', async (text) => {
    const w = await person();
    const out = await w.ask(text);
    expect(out).not.toMatch(/£33/);
    expect(out).toMatch(/Did you mean one of these\?\n1 Log £18 you spent/);
    expect(w.s().txns.filter((t) => t.type === 'cash_manual')).toHaveLength(0);
    await w.ask('1');
    expect(w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => t.amount)).toEqual([-1800]);
  });
  it.each(['spent £7 on lunch', '£7 on lunch', 'how much is left this week'])('split read-back, then "%s" alone: its reply, then the split\'s one let-go line', async (text) => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const out = await w.asks(text);
    expect(out.length).toBeGreaterThanOrEqual(2);
    expect(out.at(-1)).toBe("I've let the split question go, so that split isn't saved. Say it again if you still want it.");
    expect(w.s().splits ?? []).toHaveLength(0);
    expect(w.s().flow).toBeUndefined();
  });
  // (Open items, 19 Nov, MR2b F1 a: the old split now gets its one line before the new question. Was: replaced with no line.)
  it('a new split said at the read-back replaces it, with the old one\'s let-go line first', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const out = await w.asks('split £30 taxi with sam');
    expect(out).toEqual(["I've let the £48 dinner split go, so it isn't saved.", 'Split £30 for the taxi: £15 each for you and Sam. Shall I save it?']);
  });
});
