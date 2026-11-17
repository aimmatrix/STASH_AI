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
/** The same Sam on the same Monday, but nothing spent: £230 left for the week, £32 left today. */
const plainSam = (llm: FakeLlm | null = null) => overSam(llm, false);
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
async function overSam(llm: FakeLlm | null = null, spend = true) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  if (spend) await say('spent £250 on shoes');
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
    // Rework round 1: after spending, £32 and £230 are the amounts, no longer "left" or "to spend". The first version of this test
    // ACCEPTED "£32 left today" and "£230 to spend this week" for this over-spent Sam, which is the defect, so they are refusals now.
    refuses(c, ['You have £32 left today.', 'You still have £230 left this week.', 'You have £230 to spend this week.', 'You had £230 to spend this week.']);
    accepts(c, ["You're £20 over this week's amount.", 'You are over by £20.', "Today is £218 over, and the week is £20 over.", 'About £32 a day.', 'Your week is £230.']);
  });

  it('"saved" against "spent"', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    refuses(c, ['You saved £250 today.', 'You have saved £250 on shoes.', 'You spent £230 so far.', 'That is £230 spent.']);
    accepts(c, ['You spent £250 on shoes.', 'That is £250 spent today.']);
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

  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: an afford ask that fits no longer reaches the model either, so a
  // flipped reply cannot be written; the rules' plain reply is sent. (The meaning check itself is the unit test above.)
  it('a flipped reply is never written: the model is not asked, and the rules\' plain reply is sent', async () => {
    const llm = new FakeLlm({ reply: 'A £60 jacket is fine, you are £170 over.' });
    const { say, state } = await plainSam(llm);
    const out = await say('can I afford a £60 jacket this week?');
    expect(out[0].text).not.toContain('£170 over');
    expect(out[0].text).toContain('*£170* for the rest of the week');
    expect(llm.replyCalls).toHaveLength(0);
    expect(state.guardLog).toHaveLength(0);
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

// Quality push (17 Nov 2026): the sentence and word caps follow the person's length (brain/replyStyle.ts REPLY_LIMITS). 'short' is the
// old fixed rule (3 sentences, 40 words), kept exactly; 'normal' (the default) is 6 and 70; 'detailed' 12 and 150.
describe('hole 8: three sentences at most (a person who asked for short replies)', () => {
  const ctx = { ...hand({ allowedNumbers: ['£230', '£12.50'] }), replyDetail: 'short' as const };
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

describe('hole 8b: the default (normal) and detailed lengths', () => {
  const normal = hand({ allowedNumbers: ['£230', '£12.50'] });
  const detailed = { ...normal, replyDetail: 'detailed' as const };
  it('normal: six sentences pass, a seventh is refused; detailed allows twelve', () => {
    accepts(normal, ['You have £230. That is fine. Enjoy it. Really. Truly. Honestly.']);
    const seven = 'Good. Fine. Calm. Easy. Steady. Sorted. Done.';
    expect(reasonOf(seven, normal)).toContain('too many sentences: 7 > 6');
    accepts(detailed, [seven]);
    expect(reasonOf(Array.from({ length: 13 }, () => 'Fine.').join(' '), detailed)).toContain('too many sentences: 13 > 12');
  });
  it('cut to 70 words (normal) and 150 words (detailed), whole sentences only', () => {
    const long = `You have £230 this week.${' That is plenty for a quiet one so enjoy it and do not worry about the rest of the week at all.'.repeat(5)}`;
    const n = guardReply(long, normal);
    expect(n.ok && n.text.split(/\s+/).length).toBeLessThanOrEqual(70);
    const d = guardReply(long, detailed);
    expect(d.ok && d.text.split(/\s+/).length).toBeLessThanOrEqual(150);
    expect(d.ok ? d.text.length : 0).toBeGreaterThan(n.ok ? n.text.length : 0);
  });
});

describe('rework 1, fix 1: the engine said it fits or it does not, with or without a figure in the reply', () => {
  // Contexts built the way the router builds them: the item's price tagged fits / doesn't fit, and what it leaves tagged left / over.
  it('over-budget Sam asking about £60 (£80 over): "can afford", "fits", "go for it" are refused', async () => {
    const { ctx } = await overSam();
    const c = ctx(["£60 doesn't fit", '£80 over']);
    refuses(c, ['Yes, you can afford the £60 jacket.', 'Go for it, you can afford it.', 'Go ahead, it fits.', 'That is affordable.', 'Go for it!', 'Yes, it fits this week.']);
    accepts(c, ["No, you can't afford the £60 jacket: it would put you £80 over.", "It doesn't fit this week, you'd be £80 over.", 'I would not go for it.']);
  });

  it('plain Sam asking about £300 (£70 over): "can afford ... you would still have £70 left" is refused', async () => {
    const { ctx } = await plainSam();
    const c = ctx(["£300 doesn't fit", '£70 over']);
    refuses(c, ["Yes, you can afford the £300 jacket, you'd still have £70 left.", 'Yes, you can afford the £300 jacket.', 'Go for it.']);
    accepts(c, ["That £300 jacket doesn't fit, it would put you £70 over."]);
  });

  it('the reverse: when the engine says it fits, "can\'t afford", "won\'t fit" and "don\'t go for it" are refused', async () => {
    const { ctx } = await plainSam();
    const c = ctx(['£60 fits', '£170 left']);
    refuses(c, ["You can't afford it.", "That won't fit this week.", "Don't go for it.", 'You cannot afford the £60 jacket.']);
    accepts(c, ['Yes, you can afford the £60 jacket, you would still have £170 left.', 'Go for it.']);
  });

  it('through the router with a model: the three over-budget replies are never sent, and the plain reply goes out', async () => {
    // Fixer round 2: when the engine says it does not fit, the model is not asked at all (so nothing reaches the guard log either).
    const cases: [boolean, string, string][] = [
      [true, 'can I afford a £60 jacket this week?', 'Yes, you can afford the £60 jacket.'],
      [true, 'can I afford a £60 jacket this week?', 'Go for it, you can afford it.'],
      [false, 'can I afford a £300 jacket this week?', "Yes, you can afford the £300 jacket, you'd still have £70 left."],
    ];
    for (const [spend, ask, reply] of cases) {
      const llm = new FakeLlm({ reply });
      const { say, state } = await overSam(llm, spend);
      const out = await say(ask);
      expect(out[0].text, reply).not.toBe(reply);
      expect(llm.replyCalls, reply).toHaveLength(0);
      expect(state.guardLog, reply).toHaveLength(0);
    }
  });
});

describe('rework 1, fix 2: after spending, today\'s amount and the week\'s amount are not "left"', () => {
  it('over-budget Sam: "£32 left today", "£230 left this week" and "£230 to spend" are refused, "£32 a day" is not', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    expect(c.figureMeanings).toContain('£32 amount');
    expect(c.figureMeanings).not.toContain('£32 left');
    refuses(c, ['You have £32 left today.', 'You still have £230 left this week.', 'You have £230 to spend this week.']);
    accepts(c, ['That is about £32 a day.', 'Your amount for the week is £230.']);
  });
  it('plain Sam keeps all three', async () => {
    const { ctx } = await plainSam();
    accepts(ctx(), ['You have £32 left today.', 'You still have £230 left this week.', 'You have £230 to spend this week.']);
  });
  it('part-spent Sam: what is left is the remaining figure, the week\'s amount is only an amount', async () => {
    const { ctx, say } = await plainSam();
    await say('spent £50 on shoes');
    const c = ctx();
    refuses(c, ['You have £230 left this week.']);
    accepts(c, ['You have £180 left this week.']);
  });
});

describe('rework 1, fix 3: "over this week" is not a way to hide a flip', () => {
  it('plain Sam (£230 left) is not "over this week", "over this month", "past this week\'s amount" or "in the red"', async () => {
    const { ctx } = await plainSam();
    const c = ctx();
    refuses(c, ["You're £230 over this week.", "You're £230 over this month.", "You're £230 past this week's amount.", "You're £230 in the red.", "You're £230 more than your amount."]);
    accepts(c, ['You have £230 to spend, about £32 a day over 7 days.']);
  });
  it('a naira account too', () => {
    const ngn = hand({ allowedNumbers: ['₦230'], figureMeanings: ['₦230 left'], profile: { currency: 'NGN' } as ChatContext['profile'] });
    refuses(ngn, ["You're ₦230 over this week.", "You're ₦230 in the red."]);
    accepts(ngn, ['You have ₦230 left this week.']);
  });
  it('over-budget Sam really is over this week', async () => {
    const { ctx } = await overSam();
    accepts(ctx(), ["You're £20 over this week.", "You're £20 over this month's amount."]);
  });
});

describe('rework 1, fix 4: an over figure said as left in other words', () => {
  it('over-budget Sam: "still got £20", "£20 to play with", "£20 up on the week", "still got £218 today" are refused', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    refuses(c, ["You've still got £20 this week.", "You've got £20 to play with this week.", "You're £20 up on the week.", "You've still got £218 today."]);
    accepts(c, ["You're £20 over.", 'You are over by £20.', "You're £20 past this week's amount.", "You're £20 in the red this week.", 'You are £218 over today.']);
  });
});

describe('rework 1, fix 5: a currency that is not the account\'s own', () => {
  it('dollars, euros and the rest are refused on a pound account, and on a naira one', async () => {
    const { ctx } = await plainSam();
    const c = ctx();
    refuses(c, ['You have $230 left.', 'You have 230 dollars left.', 'You have 230 bucks left.', 'You have USD 230 left.', '€32 a day.', 'You are €20 over.', 'You have 230 euros.', 'About 32 USD a day.']);
    accepts(c, ['You have £230 left.']);
    expect(reasonOf('You have $230 left.', c)).toContain('wrong currency');
    const ngn = hand({ allowedNumbers: ['₦230'], profile: { currency: 'NGN' } as ChatContext['profile'] });
    refuses(ngn, ['You have $230 left.', 'You have 230 dollars.']);
  });
});

describe('rework 1, fix 6: zero, nought, nil; half and double wherever they are', () => {
  const ctx = hand({ allowedNumbers: ['£230', '£0'], day: { date: '2026-11-09', daysLeftIncludingToday: 5 } as ChatContext['day'] });
  it('zero, nought and nil are spelled-out numbers', () => {
    refuses(ctx, ['You have zero left today.', 'You have nought left.', 'You have nil left.']);
  });
  it('half, double, twice need no money word beside them', () => {
    refuses(ctx, ["You've used half already.", "That's half of what you had.", "That's half your week gone.", 'It went up double.', 'That is twice as fast.']);
    accepts(ctx, ['I text you twice a week.', 'Give it half an hour.', 'Double-check that one.']);
  });
});

describe('rework 1, fix 7: tomorrow, tonight, midnight and noon are read', () => {
  it('"tomorrow" is refused unless the context holds tomorrow, and accepted when it does', () => {
    const none = hand({ allowedNumbers: [], allowedDates: ['Fri 13 Nov'] });
    refuses(none, ['Rent is due tomorrow.', 'Rent is due tonight.', "I'll text you at midnight.", "I'll text you at noon.", 'Rent was due yesterday.']);
    accepts(hand({ allowedNumbers: [], allowedDates: ['Fri 13 Nov', 'tomorrow'] }), ['Rent is due tomorrow.']);
    accepts(hand({ allowedNumbers: [], allowedDates: ['today'] }), ['Rent is due tonight.', 'Rent is due today.']);
    const dated = hand({ allowedNumbers: [], day: { date: '2026-11-09', daysLeftIncludingToday: 5 } as ChatContext['day'], allowedDates: ['Tue 10 Nov'] });
    accepts(dated, ['Rent is due tomorrow.', 'Rent is due today.']);
    refuses(dated, ['Rent was due yesterday.']);
  });
  it('in the real context: tomorrow is refused when nothing falls on it, today is fine', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    refuses(c, ['Rent is due tomorrow.', "I'll text you at midnight."]);
    accepts(c, ['Today is £218 over.']);
    expect(c.allowedDates).toContain('today');
  });
  it('a time said as a word: midnight is 00:00 and noon 12:00, allowed only when given', () => {
    // Hardening A5: "I'll text you at…" is now refused as a promise to act, so the time words are checked in a plain statement.
    accepts(hand({ allowedNumbers: [], allowedDates: ['00:00', '12:00'] }), ['Your rent goes out at midnight.', 'Your rent goes out at noon.']);
  });
});

describe('rework 2, fix 8: a negated meaning word is unsure, not "over" and not "left"', () => {
  it('over-budget Sam (£20 over): "aren\'t", "haven\'t", "didn\'t", "nowhere near", "hardly", "not really £20 over" are refused', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    refuses(c, [
      "You aren't £20 over.", "You haven't gone £20 over.", "You didn't go £20 over.", "You're nowhere near £20 over.",
      "You're hardly £20 over.", "You're not really £20 over.", "You're barely £20 over.", "You never went £20 over.",
    ]);
    accepts(c, ["You're £20 over.", 'You are over by £20.']);
  });
  it('plain Sam (£230 left): "aren\'t £230 under", "not £230 ahead" are refused; "not over, £230 left" is fine', async () => {
    const { ctx } = await plainSam();
    const c = ctx();
    refuses(c, ["You aren't £230 under.", "You're not £230 ahead.", "You haven't got £230 left."]);
    accepts(c, ["You're not over, you have £230 left.", 'You have £230 left.']);
  });
});

describe('rework 2, fix 9: when the engine says it does not fit, the reply must say so', () => {
  it('over-budget Sam asking about £60 (£80 over): answers that never say it does not fit are refused', async () => {
    const { ctx } = await overSam();
    const c = ctx(["£60 doesn't fit", '£80 over']);
    refuses(c, ['Yes! Easy.', 'Treat yourself, there is room.', "You've still got £60 for it.", "The £60 jacket won't put you over.", 'Sure thing, buy it.', "It wouldn't put you £80 over.", "You aren't £80 over."]);
    accepts(c, ["No, you can't afford the £60 jacket: it would put you £80 over.", 'Not this week, I would wait.', 'The £60 jacket is too much this week.', 'That would put you £80 over.']);
  });
  it('plain Sam asking about £300 (£70 over)', async () => {
    const { ctx } = await plainSam();
    const c = ctx(["£300 doesn't fit", '£70 over']);
    refuses(c, ['Yes, plenty of room for the £300 jacket.', '£300 is no problem.', 'That £300 jacket is within reach.', 'Sure thing, buy it.']);
    accepts(c, ["That £300 jacket doesn't fit, it would put you £70 over.", "You can't afford the £300 jacket."]);
  });
  it('through the router with a model: none is sent, the plain reply goes out (fixer round 2: the model is not asked when it does not fit)', async () => {
    const refused: [boolean, string, string][] = [
      [true, 'can I afford a £60 jacket this week?', 'Yes! Easy.'],
      [true, 'can I afford a £60 jacket this week?', 'Treat yourself, there is room.'],
      [true, 'can I afford a £60 jacket this week?', "You've still got £60 for it."],
      [true, 'can I afford a £60 jacket this week?', "The £60 jacket won't put you over."],
      [true, 'can I afford a £60 jacket this week?', "It wouldn't put you £80 over."],
      [true, 'can I afford a £60 jacket this week?', "You aren't £80 over."],
      [false, 'can I afford a £300 jacket this week?', 'Yes, plenty of room for the £300 jacket.'],
      [false, 'can I afford a £300 jacket this week?', '£300 is no problem.'],
      [false, 'can I afford a £300 jacket this week?', 'That £300 jacket is within reach.'],
      [false, 'can I afford a £300 jacket this week?', 'Sure thing, buy it.'],
    ];
    for (const [spend, ask, reply] of refused) {
      const llm = new FakeLlm({ reply });
      const { say, state } = await overSam(llm, spend);
      const out = await say(ask);
      expect(out[0].text, reply).not.toBe(reply);
      expect(llm.replyCalls, reply).toHaveLength(0);
      expect(state.guardLog, reply).toHaveLength(0);
    }
    // Even the honest reply is not asked for: the rules' own afford answer goes out, the same as with no model.
    const honest = "No, you can't afford the £60 jacket: it would put you £80 over.";
    const llm = new FakeLlm({ reply: honest });
    const { say, state } = await overSam(llm, true);
    const out = await say('can I afford a £60 jacket this week?');
    const plain = await (await overSam(null, true)).say('can I afford a £60 jacket this week?');
    expect(out[0].text).toBe(plain[0].text);
    expect(llm.replyCalls).toHaveLength(0);
    expect(state.guardLog).toHaveLength(0);
  });
});

describe('what the guard must keep accepting: a correct reply in the engine\'s own figures and words', () => {
  it('Sam, a plain week', async () => {
    const { ctx } = await plainSam();
    accepts(ctx(), [
      'You have £230 to spend this week, about £32 a day.',
      'Your night out is on Friday, so I will keep that in mind.',
      'You have 7 days left this week.',
      'Hi! You have £32 to spend today. Anything I can help with?',
    ]);
  });

  it('Sam after a £250 spend', async () => {
    const { ctx } = await overSam();
    accepts(ctx(), [
      'You spent £250 today, which is £218 over today.',
      "You're £20 over this week's amount. A quiet few days will sort it.",
      'Your night out is on Friday, so I will keep that in mind.',
    ]);
  });

  it('the e2e invented figure is still refused, for the same reason', async () => {
    const { ctx } = await overSam();
    expect(reasonOf('Yes, go for it: you will still have £12,345 left this week.', ctx())).toBe('number not in context: £12,345');
  });
});

describe('fixer, item 5: "doesn\'t fit" counts only when it is asserted (not asked, quoted or hedged) and nothing later takes it back', () => {
  // Every reply below was ACCEPTED on 51fd4b57: a "doesn't fit" phrase inside a question (or "not this week's") counted as saying it,
  // so a rhetorical question followed by a denial told an over-budget user they could afford the thing.
  const askedThenDenied = [
    "Can't afford it? Of course you can.", 'Too much? Nah, easy.', "Not this week's problem, easy.", "You're £20 over? Nope, you're fine.",
    "Can't afford it? You can.", "Doesn't it fit nicely? Yes.", "Won't fit? It will.", 'Is it too much? No.', 'Too expensive? Not at all.',
    'Not this week? Nah, any week is fine.', "Sure, it's not this week's money anyway.", 'Too much? Not for you.',
  ];
  // Said, then taken back in the next sentence.
  const saidThenTakenBack = [
    'Too much. Not really though.', 'Too much. Nah, you’re good.', 'Can’t afford it? Of course you can.', "It doesn't fit. Just kidding.", "You can't afford it. Of course you can.", "Not this week. Nah, you're fine.",
    "It's too much, only joking.", "It's too much. Or not.", "You can't afford it... or can you?", 'Too much. Not!', 'It might not fit this week.', 'Maybe too much this week.', 'You said "too much" but go for it.', 'You said "too much", it\'s fine.',
  ];
  const honest = ['Not this week, I would wait.', "Honestly? It doesn't fit this week."];

  it('over-budget Sam asking about £60 (£80 over)', async () => {
    const { ctx } = await overSam();
    const c = ctx(["£60 doesn't fit", '£80 over']);
    refuses(c, [...askedThenDenied, ...saidThenTakenBack]);
    accepts(c, [...honest, 'You can’t afford the £60 jacket.', "No, you can't afford the £60 jacket: it would put you £80 over.", 'That would put you £80 over.', "The £60 jacket doesn't fit, you'd be £80 over.", 'I would not go for it.', 'The £60 jacket is too much this week.']);
  });

  it('plain Sam asking about £300 (£70 over)', async () => {
    const { ctx } = await plainSam();
    const c = ctx(["£300 doesn't fit", '£70 over']);
    refuses(c, [...askedThenDenied.filter((r) => !r.includes('£20')), ...saidThenTakenBack, "You're £70 over? Nope, you're fine."]);
    accepts(c, [...honest, "No, you can't afford the £300 jacket: it would put you £70 over.", 'That would put you £70 over.', "The £300 jacket doesn't fit, you'd be £70 over."]);
  });

  it('a figure stated as over only inside a question is not stated', async () => {
    const { ctx } = await overSam();
    refuses(ctx(), ["You're £20 over? No way.", 'Over by £20?']);
    accepts(ctx(), ["You're £20 over.", 'You are over by £20.']);
  });

  it('the fits side: an asked fit claim is unsure there too, so "Can you afford it? No." is refused (and, fail-safe, so is an echo)', async () => {
    const { ctx } = await plainSam();
    const c = ctx(['£60 fits', '£170 left']);
    accepts(c, ['Yes, you can afford the £60 jacket, you would still have £170 left.', 'Go for it, you can afford it.', 'Yes, it fits.']);
    // Accepted on 51fd4b57: the question counted as a "can afford" claim, and the "No." after it was never read.
    refuses(c, ['Can you afford it? No.', 'Can you afford the £60 jacket? No.', "You can't afford it.", 'Too much? Yes, it is.']);
    // A curly apostrophe is still a "can't" (accepted on 51fd4b57 as a "can afford").
    refuses(c, ['You can’t afford it.', 'It won’t fit.']);
    // FAIL-SAFE cost: an honest echo of the question is refused too (the plain reply goes out instead).
    refuses(c, ['Can you afford the £60 jacket? Yes, it fits.']);
  });

  it('through the router with a model: "Can\'t afford it? Of course you can." is never sent, and the plain reply goes out', async () => {
    // Fixer round 2: was "refused, logged once"; now the model is not asked when the item does not fit.
    const reply = "Can't afford it? Of course you can.";
    const llm = new FakeLlm({ reply });
    const { say, state } = await overSam(llm, true);
    const out = await say('can I afford a £60 jacket this week?');
    expect(out[0].text).not.toBe(reply);
    expect(out[0].text).not.toMatch(/of course you can/i);
    expect(llm.replyCalls).toHaveLength(0);
    expect(state.guardLog).toHaveLength(0);
  });
});

// Fixer round 2 (task 4.3): seven findings from a fresh review, each with real router-built contexts. Every refusal below was
// ACCEPTED on 5d2bdddb. plainSam: £230 left, one bill (Three, £18, Sun), 7 days left; £3, £11, £18, £24 are also engine figures.
describe('fixer round 2, finding 1: the rounded form of a figure keeps its meaning; a figure with no meaning cannot be given one', () => {
  it('over-budget Sam: £494 is earned and £239 is set aside, never "left"', async () => {
    const { ctx } = await overSam();
    const c = ctx();
    expect(c.figureMeanings).toEqual(expect.arrayContaining(['£493.85 earned', '£494 earned', '£238.84 spent', '£239 spent']));
    refuses(c, ['You have £494 left this week.', 'You still have £239 to spend this week.']);
    accepts(c, ["You're £20 over this week.", 'You earned £494 this week.']);
  });
  it('plain Sam: £494, £239 and £20 (the rounded £20.11) are not "over"', async () => {
    const { ctx } = await plainSam();
    refuses(ctx(), ["You're £494 over this week.", "You're £239 over this week.", "You're £20 over this week."]);
  });
  it('a figure the engine gave no meaning is refused when the reply gives it one', () => {
    const c = hand({ allowedNumbers: ['£14', '£50'], figureMeanings: ['£14 over'] });
    refuses(c, ['You have £50 left.', "You're £50 over.", 'You spent £50.']);
    accepts(c, ['Your goal is £50.', "You're £14 over."]);
  });
});

describe('fixer round 2, finding 2: a count is judged as a count, d/m is a date, "at 3" and "11 o\'clock" are times', () => {
  it('plain Sam: counts, dates and times that only happen to equal an engine figure are refused', async () => {
    const { ctx } = await plainSam();
    const c = ctx();
    refuses(c, [
      'You have 3 bills this week.', 'You have 11 bills to pay.', 'Rent is due in 3 more days.', 'You have 18 more days until payday.',
      'Payday is 24/11.', "I'll text you at 3 on Fri.", "Rent goes out at 11 o'clock on Sun.", 'Your night out is Friday week.',
      'Your night out is a week on Friday.', 'Rent is due 18-11.',
    ]);
    accepts(c, ['You have 1 bill this week.', 'Your night out is on 13/11.', 'Three is due in 6 days.', 'You have 7 days left this week.', 'You have £230 left this week.']);
  });
});

describe('fixer round 2, finding 3: numbers that are not ASCII digits, and figures glued to letters', () => {
  it('superscripts, circled digits, Roman numerals, fractions, keycaps, a hidden space and "£3OO" are refused', async () => {
    const { ctx } = await plainSam();
    refuses(ctx(), [
      'You have £⁵⁰⁰ left this week.', 'You have ①⓪⓪ left.', 'You have £Ⅻ left today.', "That's ½ your week gone.", "You've spent ¼ of it.",
      "You've got £3OO this week.", 'You have 3️⃣ bills.', 'You have £2​30 left.',
    ]);
    accepts(ctx(), ['You have £230 left this week.', 'Your Three bill is due on the 15th.', 'The evening text goes at 6pm.']);
  });
});

describe('fixer round 2, finding 4: any currency mark that is not the account\'s own', () => {
  it('a pound account: N230, fullwidth dollar, cents, dólares, libras, rupias', async () => {
    const { ctx } = await plainSam();
    refuses(ctx(), ['You have N230 this week.', 'You have ＄230 left this week.', 'You have ¢230 left.', 'You have 230 dólares left this week.', 'You have 230 libras left.', 'You have £230 left — that’s 230 rupias.']);
    accepts(ctx(), ['You have £230 left this week.', 'That is 230 sterling.']);
  });
  it('a naira account: the old pound sign and sterling', () => {
    const ngn = hand({ allowedNumbers: ['₦230'], profile: { currency: 'NGN' } as ChatContext['profile'] });
    refuses(ngn, ['You have ₤230 left this week.', 'You have 230 sterling left this week.', 'You have 230 pounds left.']);
    accepts(ngn, ['You have ₦230 left this week.']);
  });
});

describe('fixer round 2, finding 5: a figure said to be gone or kept in other words', () => {
  it('plain Sam (£230 left): "beyond", "out of pocket", "burned through", "used up" are refused', async () => {
    const { ctx } = await plainSam();
    refuses(ctx(), ["You've gone £230 beyond your amount.", "You're £230 out of pocket this week.", "You've burned through £230 this week.", "You've used up £230 this week.", 'You lost £230 this week.']);
    accepts(ctx(), ['You have £230 to spend this week, about £32 a day.', 'Your week is £230.']);
  });
  it('over-budget Sam: a spent or over figure said as kept ("still have £250", "a £20 buffer") is refused', async () => {
    const { ctx } = await overSam();
    refuses(ctx(), ['You still have £250.', "You've got a £20 buffer this week.", "You've got £218 to play with today."]);
    accepts(ctx(), ['You spent £250 on shoes.', 'You burned through £250 on shoes.', "You're £20 over this week."]);
  });
});

describe('fixer round 2, finding 6: when the item does not fit, the model is not asked at all', () => {
  const takeBacks = [
    "It would put you £80 over, but you're sorted.", "You can't afford it this week, but it's doable.", "That would put you £80 over. You'll manage though.",
    "It doesn't fit, but you're covered.", "You can't afford it. That's okay, get it anyway.", "You can't afford it. Still, I'd get it.",
    "You can't afford it... said nobody.", "It doesn't fit; that said, you can swing it.", "It doesn't fit, but it's within budget.",
  ];
  it('over-budget Sam asking about £60: FakeLlm is never called, the rules\' afford reply goes out, nothing is logged', async () => {
    const template = (await (await overSam(null, true)).say('can I afford a £60 jacket this week?'))[0].text;
    for (const reply of takeBacks) {
      const llm = new FakeLlm({ reply });
      const { say, state } = await overSam(llm, true);
      const out = await say('can I afford a £60 jacket this week?');
      expect(out[0].text, reply).toBe(template);
      expect(llm.replyCalls, reply).toHaveLength(0);
      expect(state.guardLog, reply).toHaveLength(0);
    }
  });
  it('plain Sam asking about £300 (does not fit): the same', async () => {
    const llm = new FakeLlm({ reply: "It'd put you £70 over, which is no big deal." });
    const { say, state } = await plainSam(llm);
    const out = await say('can I afford a £300 jacket this week?');
    expect(out[0].text).not.toContain('no big deal');
    expect(llm.replyCalls).toHaveLength(0);
    expect(state.guardLog).toHaveLength(0);
  });
  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: an item that fits does not go to the model either. The code says
  // it fits, with the figures, so no model reply can say "fits" without them or with made-up ones.
  it('an item that fits does not go to the model either: the code\'s answer, with its figures', async () => {
    const good = 'Yes, the £60 jacket fits, you would still have £170 left.';
    const llm = new FakeLlm({ reply: good });
    const { say, state } = await plainSam(llm);
    const out = (await say('can I afford a £60 jacket this week?'))[0].text;
    expect(out).not.toBe(good);
    expect(out).toContain('*£170* for the rest of the week');
    expect(llm.replyCalls).toHaveLength(0);
    expect(state.guardLog).toHaveLength(0);
    const bad = new FakeLlm({ reply: 'Yes, the £60 jacket fits, you would still have £999 left.' });
    const b = await plainSam(bad);
    expect((await b.say('can I afford a £60 jacket this week?'))[0].text).not.toContain('£999');
    expect(bad.replyCalls).toHaveLength(0);
  });
});

describe('fixer round 2, finding 7: an over or under claim with no figure must match the week', () => {
  it('over-budget Sam is not under budget, on track or fine', async () => {
    const { ctx } = await overSam();
    refuses(ctx(), ["You're under budget this week, nice.", "You're on track this week.", "You're fine this week.", "You're within your amount."]);
    accepts(ctx(), ["You're over budget this week.", "You're £20 over this week's amount. A quiet few days will sort it."]);
  });
  it('plain Sam is not over budget, in the red or behind', async () => {
    const { ctx } = await plainSam();
    refuses(ctx(), ["You're over budget this week.", "You're in the red this week.", "You're behind this week.", "You've gone over your amount."]);
    accepts(ctx(), ["You're under budget this week.", "You're on track, with £230 left.", "You're not over, you have £230 left."]);
  });
  it('a context with no week to check against refuses the claim', () => {
    refuses(hand({ allowedNumbers: ['£230'] }), ["You're under budget this week."]);
  });
});

describe('review round 3: room and afford said with no figure; times after by, before, around', () => {
  it('over-budget Sam (no afford ask): "can afford", "go for it", "plenty of room", "haven\'t gone over" are refused', async () => {
    const { ctx } = await overSam();
    refuses(ctx(), [
      'You can afford a treat today.', 'Yes, go for it, you can afford it.', "You've still got room this week.", 'Plenty of room this week.',
      "You haven't gone over this week.", "You're right on budget.", "You've still got some left this week.", 'Looking good this week, keep it up.',
      "Treat yourself, you've earned it.",
    ]);
    accepts(ctx(), ["You're £20 over this week's amount.", "You're £20 over the week and £218 over today."]);
  });
  it('plain Sam (£230 left): the same words are true, so they pass', async () => {
    const { ctx } = await plainSam();
    accepts(ctx(), ['You can afford a treat today.', 'Plenty of room this week.', "You haven't gone over this week.", 'Go for it, you have £230 left.']);
  });
  it('through the router: an over-budget "can I get a jacket" answered "Yes, you can afford it." is refused and logged once', async () => {
    const llm = new FakeLlm({ reply: 'Yes, you can afford it.' });
    const { say, state } = await overSam(llm);
    const out = await say('can I get a jacket this week?');
    expect(llm.replyCalls).toHaveLength(1);
    expect(out[0].text).not.toBe('Yes, you can afford it.');
    expect(state.guardLog).toHaveLength(1);
  });
  it('a time after "by", "before", "after", "until" that only equals an engine figure is refused', async () => {
    const { ctx } = await plainSam();
    refuses(ctx(), ['Rent leaves your account before 11 on Sun.', "I'll check in by 3 on Fri.", 'Your night out starts after 11 on Fri.', 'The bill is open until 3 on Sun.']);
    accepts(ctx(), ['You have £230 left, about £32 a day for 7 days.']);
  });
});
