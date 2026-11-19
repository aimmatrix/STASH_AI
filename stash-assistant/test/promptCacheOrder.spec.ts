// Item 8 (19 Nov 2026, cost): Gemini caches the leading tokens of a request while they are byte-identical to an earlier request's.
// Within one person's conversation the reply request now reads: the rules every reply shares, then what holds for this person for days,
// then what changes with each text. This builds the real request (the system prompt and the user turn, as gemini.ts sends them) for the
// same person twice, with a new spend and a new message between, and measures how much of it the two share from the start.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { buildReplySystemPrompt, contextForPrompt, replyUserText } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

async function person() {
  const llm = new FakeLlm({ classify: null, reply: 'You spent £143 on food this month.' });
  const w = await chat({ switches: DEMO_SWITCHES, llm });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 2 * 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, llm, ask };
}
/** The request as the Gemini adapter sends it: the system instruction, then the user turn. */
const request = (call: { text: string; ctx: ChatContext }) => `${buildReplySystemPrompt(call.ctx)}\n\n${replyUserText(call.text, call.ctx)}`;
const shared = (a: string, b: string) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i += 1; return i; };

describe('the reply request: what does not change between two texts comes first', () => {
  it('two open questions, a spend and a message between: the second request shares at least 55% of itself with the first, from the start', async () => {
    const w = await person();
    await w.ask('what should i cut back on');
    const first = w.llm.replyCalls.at(-1)!;
    await w.ask('spent 6 on a sandwich');
    await w.ask('why is my food spending so high');
    const second = w.llm.replyCalls.at(-1)!;
    expect(second).not.toBe(first);
    const a = request(first); const b = request(second);
    expect(a).not.toBe(b);
    // (Measured 19 Nov 2026 on this fixture: 0.593 shared, 0.428 with the order before. A fuller reorder shared 0.692 but raised the
    // open-answer refusals on gemini-3.1-flash-lite (prompt.ts contextForPrompt); about 70% is the most any order can share here, as the
    // rest (this week and month so far, comparisons, day by day, today, the days named, the thread) is what a spend really changes.)
    expect(shared(a, b) / b.length).toBeGreaterThanOrEqual(0.55);
  });

  it('every fact is still sent: the same keys and values, the groups a spend changes last, `today` after moneyFacts', () => {
    const ctx = { profile: { name: 'Sam Test' }, week: { weekStart: '2026-11-16', weekEnd: '2026-11-22', available: 23000, incomeWeekly: 50000, obligationsWeekly: 20000, goalsWeekly: 0, billsThisWeek: [] },
      day: { date: '2026-11-17', spentToday: 0, allowanceToday: 3000, remainingWeek: 20000, daysLeftIncludingToday: 6, overToday: false, overWeek: false }, goals: [], allowedNumbers: [], recent: [],
      ai: { topic: 'open', facts: { dayByDay: [1], spending: { thisWeek: 1, lastMonth: 2, lastWeek: 3 }, bills: [4], note: 'n', comparisons: { a: 1 }, nextPay: { on: 'x' }, extraGroup: 5 } } } as unknown as ChatContext;
    const out = contextForPrompt(ctx) as Record<string, unknown>;
    const facts = out.moneyFacts as Record<string, unknown>;
    expect(Object.keys(facts)).toEqual(['spending', 'bills', 'note', 'nextPay', 'extraGroup', 'comparisons', 'dayByDay']);
    expect(facts).toEqual((ctx as unknown as { ai: { facts: unknown } }).ai.facts);
    expect(Object.keys(out)).toEqual(['name', 'knownAboutUser', 'replyStyle', 'week', 'moneyFacts', 'today', 'allowedDates', 'recent']);
  });

  it('a kept subject or an inline reply adds its rule after CONTEXT, never in the rules every reply shares', () => {
    const base = { profile: { name: 'Sam' }, week: { weekStart: '2026-11-16', weekEnd: '2026-11-22', available: 1, incomeWeekly: 1, obligationsWeekly: 1, goalsWeekly: 0, billsThisWeek: [] },
      day: { date: '2026-11-17', spentToday: 0, allowanceToday: 1, remainingWeek: 1, daysLeftIncludingToday: 1, overToday: false, overWeek: false }, goals: [], allowedNumbers: [], recent: [] } as unknown as ChatContext;
    const plain = buildReplySystemPrompt(base);
    const replying = buildReplySystemPrompt({ ...base, replyingTo: { from: 'stash', text: 'hello' } });
    const cut = plain.indexOf('CONTEXT:');
    expect(replying.slice(0, cut)).toBe(plain.slice(0, cut));
  });
});
