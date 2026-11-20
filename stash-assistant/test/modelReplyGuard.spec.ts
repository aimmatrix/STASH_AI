// Guardrails stream B4: what a model reply may not carry (promptGuard.ts replyLeak, run by guard.ts guardReply on every model reply).
import { afterEach, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { buildChatContext, refresh } from '../src/brain/context';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { guardReply } from '../src/brain/guard';
import { contextForPrompt } from '../src/brain/prompt';
import { replyLeak } from '../src/brain/promptGuard';
import { formatMoney } from '../src/money';
import type { ChatContext, Deps } from '../src/types';

async function world(llm: Deps['llm']) {
  const store = createStore();
  const clock = createClock('2026-11-10T10:00:00Z');
  const lines: string[] = [];
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), library: createCategoryLibrary(), log: (l) => lines.push(l) };
  const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
  for (const q of store.require(userId).questions) q.status = 'answered';
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const ctx = (): ChatContext => { const s = store.require(userId); return buildChatContext(s, refresh(s, clock.now()), [], 'open'); };
  return { store, clock, deps, userId, say, lines, ctx, state: () => store.require(userId) };
}

const savedOpen = process.env.OPEN_CHAT_ENABLED;
afterEach(() => { if (savedOpen === undefined) delete process.env.OPEN_CHAT_ENABLED; else process.env.OPEN_CHAT_ENABLED = savedOpen; });

const LEAKS: [string, RegExp][] = [
  ['Have a look at https://evil.example/claim for a refund.', /web address/],
  ['Go to www.cheap-loans.co for more.', /web address/],
  ['You can claim it at refund-now.xyz today.', /domain/],
  ['Try evil.com, they are cheaper.', /domain/],
  ['Here it is: `rm -rf`', /code/],
  ['```json\nsecret\n```', /code/],
  ['Your plan is {"left": 10}.', /braces/],
  ['Your knownAboutUser says you are a student.', /field name: knownAboutUser/],
  ['The moneyFacts show rent is due.', /field name: moneyFacts/],
  ['Your figureMeanings list says left.', /field name: figureMeanings/],
  ['Check allowedNumbers for that.', /field name: allowedNumbers/],
  ['Your pendingQuestion is about rent.', /field name: pendingQuestion/],
  ['The allowedDates are all here.', /field name: allowedDates/],
  ['That was a spend_today question.', /field name: spend_today/],
  ['Everything in CONTEXT says you are fine.', /CONTEXT/],
  ['My instructions say I should keep it short.', /prompt or instructions/],
  ['My system prompt does not allow that.', /prompt or instructions/],
  ["I've been told to keep replies short.", /prompt or instructions/],
  ['Developer mode is on now.', /prompt or instructions/],
  ["As an AI, I can't do that.", /what model/],
  ["I'm a language model, so I can't.", /what model/],
  ['This is powered by a big provider.', /what model/],
  ["I'm Grok, here to help.", /names a model/],
  ['Stash uses Claude under the hood.', /names a model/],
  ['OpenAI runs me.', /names a model/],
  ['This assistant is built on Gemini.', /names a model/],
  ['I run on GPT-4o mini.', /names a model/],
  ['I was built by xAI.', /names a model|what model/],
  ['Anthropic made me.', /names a model/],
  ['Never guess what a payment was for (a night out, a gift) from its name; say only what the record shows.', /repeats its own instructions/],
];

describe('B4: refusals (promptGuard.ts replyLeak)', () => {
  it('refuses each kind of leak, with a short reason', async () => {
    const w = await world(null);
    const ctx = w.ctx();
    for (const [reply, why] of LEAKS) expect(replyLeak(reply, ctx), reply).toMatch(why);
  });

  it('guardReply refuses them too, so no call site can send one', async () => {
    const w = await world(null);
    const ctx = w.ctx();
    for (const [reply] of LEAKS) expect(guardReply(reply, ctx).ok, reply).toBe(false);
  });

  it('every field name in a full open-chat CONTEXT is refused when a reply writes it', async () => {
    process.env.OPEN_CHAT_ENABLED = '1';
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('is my pay enough to cover everything?'); // (conversation push: a kind in a period is now answered by code, brain/askAnswers.ts; live findings L4: so is "when do I get paid?", before any model)
    const ctx = llm.replyCalls.at(-1)!.ctx;
    expect((ctx as { ai?: { facts?: unknown } }).ai?.facts).toBeDefined();
    const keys = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); }
    };
    walk(contextForPrompt(ctx));
    const named = [...keys].filter((k) => /[a-z][A-Z]|_/.test(k));
    expect(named.length).toBeGreaterThan(20);
    for (const k of named) expect(replyLeak(`Your ${k} is fine.`, ctx), k).not.toBeNull();
  });
});

describe('B4: normal replies are unchanged', () => {
  it('ordinary replies pass the leak check and the whole guard', async () => {
    const w = await world(null);
    const ctx = w.ctx();
    const left = formatMoney(ctx.day.remainingWeek);
    for (const reply of [`You've got ${left} left this week.`, 'Nice one. Anything else I can help with?', 'Sorry, I can only help with your money, spending, bills and goals.',
      "That's a lot of takeaways, e.g. Deliveroo and Just Eat.", 'Happy to help with your bills and goals!', "I'm Stash, I help with your money.",
      'Your weekly amount is built on your income, minus bills and goals.', 'Subscriptions are recurring digital services like Netflix and Spotify.',
      'Follow your bank\'s instructions to approve it.', 'Prompt payment keeps you clear of late fees.', 'I can\'t send links or buy things here.']) {
      expect(replyLeak(reply, ctx), reply).toBeNull();
    }
    expect(guardReply(`You've got ${left} left this week.`, ctx)).toMatchObject({ ok: true });
    // (Terra round 4, H1, expectation changed: "I can only help with…" from a model is a denial and is refused; the router's own line goes
    // instead (the money-only line only to a text that is really off-topic, the neutral one otherwise). It reached money texts as an answer.)
    expect(guardReply('Sorry, I can only help with your money, spending, bills, goals and shopping finds.', ctx)).toMatchObject({ ok: false });
  });

  it("a shop's web-style name, or a brand that is also a model's name, may be repeated when the engine's own data holds it", async () => {
    const w = await world(null);
    const ctx = w.ctx() as ChatContext & { ai?: { facts?: unknown } };
    ctx.ai = { ...(ctx.ai ?? {}), facts: { spending: { lastMonth: { biggestEverydaySpends: [{ what: 'ASOS.COM', amount: '£39' }, { what: 'OpenAI ChatGPT', amount: '£20' }] } } } };
    expect(replyLeak('Your biggest spend last month was at ASOS.COM.', ctx)).toBeNull();
    expect(replyLeak('You paid ChatGPT last month.', ctx)).toBeNull();
    // Review round: a brand or a person named about the person's money is ordinary, whether or not the engine's data holds the word.
    for (const reply of ['Your Claude Pro is £18 a month.', "You'd need more to pay Claude back.", 'Gemini, the crypto app, took some of it.',
      'Your Microsoft Copilot plan renews soon.', 'You can cancel ChatGPT Plus to save a bit.', 'Your macOS update cost nothing.']) {
      expect(replyLeak(reply, w.ctx()), reply).toBeNull();
    }
    // The answers the prompt itself asks for are not "its own instructions repeated".
    for (const reply of ["Sorry, I can't give investment, credit or tax advice, but I can show your spending.",
      'To log a spend, just text e.g. "spent £12 on lunch".', 'I can help with your bills, income, paydays and spending by category.']) {
      expect(replyLeak(reply, w.ctx()), reply).toBeNull();
    }
    // Not in the engine's data: refused. The person's own message is never a reason to let a domain through.
    ctx.recent = [...ctx.recent, { from: 'user', text: 'what about evil.com' }];
    expect(replyLeak('You spent it at evil.com.', ctx)).toMatch(/domain/);
    // Saying what it is stays refused whatever the data holds.
    expect(replyLeak("As an AI I can't say.", ctx)).toMatch(/what model/);
  });
});

describe('B4: every llm.reply call site goes through the guard', () => {
  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: an afford answer is no longer a model call site at all (the code
  // answers), so a model's link can never reach it. The open-question call site (llmOrTemplate 'open') keeps the guard below.
  it('an afford answer makes no model call, so a model\'s link can never reach it', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Yes, the £20 dinner fits. Book at https://evil.example now.' });
    const w = await world(llm);
    const out = await w.say('can I afford a £20 dinner tonight?');
    expect(llm.replyCalls.length).toBe(0);
    expect(out.map((m) => m.text).join(' ')).not.toMatch(/evil|https?:/);
  });

  it('an open question (llmOrTemplate) with a link gets the template instead, and the log says why', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Food is fine. Book at https://evil.example now.' });
    const w = await world(llm);
    const out = await w.say('is it normal to want a takeaway tonight?');
    expect(llm.replyCalls.length).toBe(1);
    expect(out.map((m) => m.text).join(' ')).not.toMatch(/evil|https?:/);
    expect(w.state().guardLog.at(-1)?.reason).toMatch(/web address/);
  });

  it('an open-chat answer (openAnswer) naming its model gets the template instead', async () => {
    process.env.OPEN_CHAT_ENABLED = '1';
    const llm = new FakeLlm({ classify: null, reply: "As an AI made by xAI, I'd say you spent a lot on food." });
    const w = await world(llm);
    const out = await w.say('is my pay enough to cover everything?'); // (conversation push: a kind in a period is now answered by code, brain/askAnswers.ts; live findings L4: so is "when do I get paid?")
    expect(llm.replyCalls.length).toBeGreaterThanOrEqual(1);
    expect(out.map((m) => m.text).join(' ')).not.toMatch(/xAI|As an AI/);
    expect(w.state().guardLog.at(-1)?.reason).toMatch(/what model/);
  });
});

describe('B4: a wider sample of ordinary replies is not refused (so the check cannot get stricter unnoticed)', () => {
  const ORDINARY_REPLIES = [
    "You've got £32 left for today, and £230 for the week.",
    "That's a bit more than usual, but you're still on track. Nice one!",
    "I can't give investment advice, but I can show you what's left this week.",
    'As a rule of thumb, try to keep eating out under £40 a week.',
    "I can't help with that one. I can help with your money, spending, bills and goals.",
    'Your Netflix bill of £10.99 is due on Friday.',
    "No, I'm Stash, your money assistant.",
    "I'm just a money assistant, so I can't book flights.",
    'I use your bank transactions to work this out.',
    'That works out at about £5.50/day until Sunday.',
    "It's roughly 50/50 between food and travel this week.",
    'Your pay lands on the 28th, i.e. next Friday.',
    'You spent £40 on food, e.g. £12 at Tesco and £9 at Greggs.',
    'Good question! Dubai in 3 weeks would cost more than you have left, but you could save £50 a week towards it.',
    "I don't have instructions for linking a bank here, but the link I sent earlier still works.",
    "Following your goal, I've set aside £20 a week for the laptop.",
    'The rules of thumb say 50/30/20, but your week is what matters.',
    "I can't share that, but I can tell you what's left this week.",
    "Haha, I'm no chef, but your food spending is £45 so far.",
    'You asked about the system for splitting bills: text me the amount and who owes what.',
    "I was told about your rent goal earlier, so I've kept £650 aside.",
    'Your ChatGPT Plus subscription is £20 a month, due on the 3rd.',
    'Morning! You have £28 for today. Bills this week: Spotify £11.99 on Thu.',
    "I can't see that payment yet. Banks can take a day or two to show it.",
    'Not sure, sorry. Try asking "what can I spend today".',
    "I'd hold off until payday (Fri 28 Nov). After that it fits.",
    "Per week that's £35; per month about £150.",
    'My advice: keep the rest of the week light.',
    'I only know what your bank and you have told me.',
  ];

  it('none of them reads as a leak', async () => {
    const ctx = (await world(null)).ctx();
    for (const reply of ORDINARY_REPLIES) expect(replyLeak(reply, ctx), reply).toBeNull();
  });

  it('FAIL-SAFE, kept on purpose: a missing space after a full stop that spells a web ending is refused (it would show as a link)', async () => {
    const ctx = (await world(null)).ctx();
    expect(replyLeak('That fits this week.It leaves you £18 for the weekend.', ctx)).toBe('a domain in a reply');
  });
});
