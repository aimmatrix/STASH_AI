// Task 4.3: the number guard's holes. One block per hole in BUILD-LOOP section 7 ("a guard test per hole"); every
// rejected line below was ACCEPTED by the guard before this task, and every accepted line is something a correct model
// reply says with the engine's own figures and words, so the guard must keep letting it through.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { buildChatContext, refresh } from '../src/brain/context';
import { guardReply } from '../src/brain/guard';
import type { ChatContext, Deps } from '../src/types';

/** A hand-built context: only the parts the guard reads. */
function hand(o: Partial<ChatContext> & { allowedNumbers: string[] }): ChatContext {
  return { ...({} as ChatContext), recent: [], ...o };
}
const reasonOf = (reply: string, ctx: ChatContext) => {
  const r = guardReply(reply, ctx);
  return r.ok ? null : r.reason;
};
function refuses(ctx: ChatContext, replies: string[]) {
  for (const r of replies) expect(guardReply(r, ctx).ok, `should be refused: ${r}`).toBe(false);
}
function accepts(ctx: ChatContext, replies: string[]) {
  for (const r of replies) expect(guardReply(r, ctx), `should be accepted: ${r}`).toMatchObject({ ok: true });
}

/** Sam on Monday 9 Nov, after spending £250 on shoes (£20 over this week's amount, £218 over today) and planning a night out on Friday. */
async function overSam(llm: FakeLlm | null = null) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  await say('spent £250 on shoes');
  await say('going out friday');
  const snap = () => refresh(state, clock.now());
  return { deps, state, say, snap, ctx: (extra: string[] = []) => buildChatContext(state, snap(), extra) };
}

describe('hole 1: currency', () => {
  it('a naira figure on a pound account, and a pound figure on a naira account, is refused', () => {
    const gbp = hand({ allowedNumbers: ['£12', '£230'] });
    refuses(gbp, ['You have ₦12 left.', 'That is ₦230 this week.', 'About 12 naira a day.', 'It is NGN12.', 'You have ₦12 spare today.']);
    accepts(gbp, ['You have £12 left.', 'That is 12 quid.', 'About £230 this week.']);
    expect(reasonOf('You have ₦12 left.', gbp)).toContain('wrong currency');

    const ngn = hand({ allowedNumbers: ['₦12', '₦230'], profile: { currency: 'NGN' } as ChatContext['profile'] });
    refuses(ngn, ['You have £12 left.', 'That is 230 quid.', 'It is GBP12.', 'About £230 a week.']);
    accepts(ngn, ['You have ₦12 left.', 'About ₦230 this week.', 'That is 230 naira.']);
  });

  it('a figure the account never had, in either currency, still reads as an invented figure', () => {
    const gbp = hand({ allowedNumbers: ['£12'] });
    expect(reasonOf('You have ₦99 left.', gbp)).toContain('number not in context');
  });
});

describe('hole 2: no whole number is let through by size', () => {
  // 5 days left, one bill, a £230 week.
  const counted = hand({
    allowedNumbers: ['£230', '£32'],
    day: { date: '2026-11-11', daysLeftIncludingToday: 5 } as ChatContext['day'],
    week: { billsThisWeek: [{ label: 'Rent', amount: 85000, due: '2026-11-13' }] } as unknown as ChatContext['week'],
    goals: [],
  });

  it('a count must be one the engine supplied, named as a count', () => {
    refuses(counted, [
      'You have 3 days left.', 'You have 2 bills to come.', 'You have 6 days to go.', 'That is 4 coffees.',
      'You have 4 left.', 'It is 7 a day.', 'You have 2 weeks left.', 'You have 1 bills to come, then 3 days.',
    ]);
    accepts(counted, ['You have 5 days left.', 'You have 1 bill to come.', 'Five days to go.', 'One bill is due.', 'Rent is due in 2 days.']);
  });

  it('1 with a word that cannot be money is fine: "1 question", "one thing", "one more"', () => {
    accepts(counted, ['Just 1 question: what is it for?', 'One thing: you have £230.', 'One more thing, you have £230 this week.']);
    refuses(counted, ['That is 2 questions.', 'You have 1 left.']);
  });

  it('a bare number that is an engine figure written without its sign is still an engine figure', () => {
    accepts(counted, ['You have 230 this week.', 'About 32 a day.']);
    refuses(counted, ['You have 231 this week.', 'About 31 a day.']);
  });
});

describe('hole 3: spelled-out numbers and changes in money', () => {
  const ctx = hand({ allowedNumbers: ['£230', '£32'], day: { date: '2026-11-09', daysLeftIncludingToday: 5 } as ChatContext['day'] });

  it('half, double, twice, a third and a quarter of money are refused', () => {
    refuses(ctx, [
      'That is half your budget.', 'You spent double what you planned.', 'You have spent twice your usual.',
      'A third of your budget is gone.', 'You are a quarter of the way through your money.',
      'You have halved what you had left.', 'That would triple your bills.', 'Two thirds of the week amount is gone.',
    ]);
  });

  it('ten, twelve and a hundred stated as money are refused', () => {
    refuses(ctx, ['You have ten left.', 'Ten a day is plenty.', 'You have twelve spare.', 'About a hundred a week.', 'You are three over.', 'Three spare today.', 'You could save two a day.']);
  });

  it('a spelled count is checked like a digit count', () => {
    refuses(ctx, ['You have three days left.', 'Two bills are due.']);
    accepts(ctx, ['You have five days left.', 'One thing at a time, you have £230.']);
  });

  it('everyday uses of those words are not money', () => {
    accepts(ctx, ['I text you twice a week.', 'Double-check that one.', 'Take one step at a time, you have £230.', 'Give it half an hour.', 'This one is fine.']);
  });
});

describe('a number word that is a name', () => {
  it('"Three" (the phone bill) is a name when the engine gave a bill called Three; any other "Three" is a number', () => {
    const c = hand({
      allowedNumbers: ['£18'],
      week: { billsThisWeek: [{ label: 'Three', amount: 1800, due: '2026-11-15' }] } as unknown as ChatContext['week'],
      allowedDates: ['Sun 15 Nov'],
    });
    accepts(c, ['Your Three bill of £18 is due on Sunday.']);
    refuses(c, ['You have three left.', 'Your Two bill of £18 is due on Sunday.']);
  });
});

describe('hole 4: other ways to write an amount', () => {
  const ctx = hand({ allowedNumbers: ['£12.50', '£230'] });
  it('"£12:50" is £12.50, not a time and not nothing', () => {
    accepts(ctx, ['That was £12:50.']);
    refuses(hand({ allowedNumbers: ['£12', '£50'] }), ['That was £12:50.', 'It cost £12;50.']);
    refuses(hand({ allowedNumbers: ['£230'] }), ['That was £12:50.']);
  });
  it('"12 pounds 50" and "12 quid 50p" are £12.50 and nothing else', () => {
    accepts(ctx, ['That was 12 pounds 50.', 'It was 12 quid 50p.', 'It came to 12 pounds and 50p.']);
    // The old guard read two numbers (£12 and 50) and let it through whenever both happened to be allowed.
    refuses(hand({ allowedNumbers: ['£12', '£50'] }), ['That was 12 pounds 50.', 'It was 12 quid 50p.']);
    refuses(ctx, ['That was 12 pounds 5.']);
    // '£12 50' is unclear (£12.50, or £12 and 50): refused even when both parts are allowed figures.
    refuses(hand({ allowedNumbers: ['£12', '£50', '£12.50'] }), ['That was £12 50.']);
  });
  it('"12 quid", "12.5" and "£12.5" are read by value against the allowed figures', () => {
    accepts(ctx, ['That was 12.5.', 'That was £12.5.', 'It was 12.50 quid.']);
    refuses(hand({ allowedNumbers: ['£12'] }), ['That was 12.5.', 'That was £12.5.', 'It was 12.50 quid.']);
    accepts(hand({ allowedNumbers: ['£12'] }), ['That was 12 quid.', 'That was £12.00.']);
    refuses(ctx, ['That was 12 quid.', 'That was £12.']);
  });
});

describe('hole 5: a figure keeps the meaning the engine gave it', () => {
  it('"£14 left" against "£14 over", in both directions', () => {
    const over = hand({ allowedNumbers: ['£14'], figureMeanings: ['£14 over'] });
    refuses(over, ['You have £14 left.', 'You are £14 under.', 'That leaves £14 spare.', "You're £14 ahead."]);
    accepts(over, ["You're £14 over.", 'You are over by £14.', "You're £14 behind."]);
    const left = hand({ allowedNumbers: ['£14'], figureMeanings: ['£14 left'] });
    refuses(left, ["You're £14 over.", 'You are over by £14.', "You're £14 short."]);
    accepts(left, ['You have £14 left.', 'That leaves £14 spare.', "You're £14 ahead."]);
  });

  it('"left" and "over" read from the real week: Sam is £20 over the week and £218 over today', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    expect(c.figureMeanings).toContain('£20 over');
    refuses(c, ['You have £20 left this week.', "You're £20 under this week's amount.", 'That leaves £20 spare.', "You're £20 ahead.", 'You are £218 under today.', 'You have £218 left today.']);
    accepts(c, ["You're £20 over this week's amount.", 'You are over by £20.', "Today is £218 over, and the week is £20 over.", 'You have £32 left today.', 'You had £230 to spend this week.']);
  });

  it('"saved" against "spent"', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    refuses(c, ['You saved £250 today.', 'You have saved £250 on shoes.', 'You spent £230 so far.', 'That is £230 spent.']);
    accepts(c, ['You spent £250 on shoes.', 'That is £250 spent today.', 'You have £230 to spend this week.']);
  });

  it('"can afford" against "can\'t afford", from the meaning the router gives the figure', async () => {
    const { ctx } = await overSam();
    const fits = ctx(['£60 fits']);
    refuses(fits, ["You can't afford the £60 jacket.", 'The £60 jacket does not fit.', "A £60 jacket wouldn't fit this week."]);
    accepts(fits, ['You can afford the £60 jacket.', 'A £60 jacket fits this week.']);
    const nofit = ctx(["£60 doesn't fit"]);
    refuses(nofit, ['You can afford the £60 jacket.', 'A £60 jacket fits this week.']);
    accepts(nofit, ["You can't afford the £60 jacket.", "A £60 jacket doesn't fit this week."]);
    // The tag is part of the context, not the figure list: £60 is still an ordinary allowed figure.
    expect(fits.allowedNumbers).toContain('£60');
    expect(fits.allowedNumbers.every((n) => !/fits/.test(n))).toBe(true);
  });

  it('a rejection of a flipped reply goes in the guard log, and the rules\' plain reply is sent', async () => {
    const llm = new FakeLlm({ reply: 'A £60 jacket is fine, you have £20 left.' });
    const { say, state } = await overSam(llm);
    const out = await say('can I afford a £60 jacket this week?');
    expect(out[0].text).not.toContain('you have £20 left');
    expect(state.guardLog).toHaveLength(1);
    expect(state.guardLog[0].reason).toContain('meaning does not match: £20 left');
  });
});

describe('hole 6: dates, days and times the model made up', () => {
  it('a weekday, a date or a time the context did not give is refused', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    refuses(c, [
      'Your rent goes out on 12 Nov.', 'Rent is due on the 14th.', 'You are free next Friday.', 'It lands on Wednesday.',
      'I will text you at 9pm.', 'Payday is Sat 14 Nov.', 'It is Fri 14 Nov.', 'That is Mon 10 Nov.',
      'The date is 2026-11-12.', 'See you on Tuesday.', 'Rent is due 3 Dec.', 'Rent goes out in December 2026.',
    ]);
  });

  it('a date or day the engine, the memory or the conversation gave is fine, in any of its spellings', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    accepts(c, [
      'Your night out is on Friday.', 'See you Fri 13 Nov.', 'The week ends Sunday 15 Nov.', 'Your week starts on Monday.',
      'The 13th is your night out.', 'Night out on 2026-11-13, got it.', 'I text at 8:30 each morning.', 'The evening text goes at 6pm.',
    ]);
  });

  it('a next-weekday is refused unless it was said that way in the context', () => {
    const c = hand({ allowedNumbers: [], allowedDates: ['Fri 13 Nov'] });
    refuses(c, ['You are free next Friday.']);
    accepts(c, ['You are free on Friday.', 'You are free this Friday.']);
    accepts(hand({ allowedNumbers: [], allowedDates: ['Fri 13 Nov'], recent: [{ from: 'user', text: 'party next friday' }] }), ['Fun, next Friday then.']);
  });

  it('what a waiting question or the thread already said may be repeated', () => {
    const c = hand({ allowedNumbers: ['£12.99'], recent: [{ from: 'stash', text: 'Netflix £12.99 goes out on Sat 21 Nov.' }] });
    accepts(c, ['Netflix is £12.99 on Sat 21 Nov.']);
    refuses(c, ['Netflix is £12.99 on Sun 22 Nov.']);
  });
});

describe('hole 7: memory lines are words, and the words are allowed', () => {
  it('the model is sent "Fri" and "Sat 21 Nov", never an ISO date', async () => {
    const { ctx, say } = await overSam();
    expect(ctx().memory).toEqual(['Night out on Fri']);
    await say('going to a gig on 21 Nov');
    const lines = ctx().memory ?? [];
    expect(lines).toContain('Gig on Sat 21 Nov');
    for (const l of lines) expect(l, l).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('a model repeating a memory line is not rejected, and the allowed dates hold those words', async () => {
    const { ctx, say } = await overSam();
    await say('going to a gig on 21 Nov');
    const c = ctx();
    expect(c.allowedDates).toEqual(expect.arrayContaining(['Fri', 'Sat 21 Nov']));
    accepts(c, ['Enjoy the night out on Fri.', 'Have fun at the gig on Sat 21 Nov.', 'Night out on Fri, then a gig on Sat 21 Nov.']);
    refuses(c, ['Have fun at the gig on Sun 22 Nov.']);
  });
});

describe('hole 8: three sentences at most', () => {
  const ctx = hand({ allowedNumbers: ['£230', '£12.50'] });
  it('a fourth sentence is refused, however short', () => {
    expect(reasonOf('You have £230. That is fine. Enjoy it. Really.', ctx)).toContain('too many sentences');
    refuses(ctx, ['One. Two. Three. Four.', 'You have £230!\nThat is fine.\nEnjoy it.\nBye.']);
  });
  it('three is fine, and a stop inside a figure or an abbreviation is not a sentence end', () => {
    accepts(ctx, ['You have £230. That is fine. Enjoy it.', 'Lunch was £12.50, e.g. a sandwich. Enjoy it. Really.', 'You have £230 this week.']);
  });
  it('still cut to the 40-word cap after the sentence check', () => {
    const long = `You have £230 this week.${' That is plenty for a quiet one so enjoy it and do not worry about the rest of the week at all.'.repeat(2)}`;
    const r = guardReply(long, ctx);
    expect(r.ok && r.text.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe('what the guard must keep accepting: a correct reply in the engine\'s own figures and words', () => {
  it('Sam, a plain week', async () => {
    const { ctx } = await overSam();
    accepts(ctx(), [
      'You have £230 to spend this week, about £32 a day.',
      'You spent £250 today, which is £218 over today.',
      "You're £20 over this week's amount. A quiet few days will sort it.",
      'Your night out is on Friday, so I will keep that in mind.',
      'You have 7 days left this week.',
      'Hi! You have £32 to spend today. Anything I can help with?',
    ]);
  });

  it('the e2e invented figure is still refused, for the same reason', async () => {
    const { ctx } = await overSam();
    expect(reasonOf('Yes, go for it: you will still have £12,345 left this week.', ctx())).toBe('number not in context: £12,345');
  });
});
