// Gemini replies (19 Nov 2026): what the reply prompt now says and carries for gemini-3.1-flash-lite, measured on the live evals
// (docs/stash-assistant/gemini-replies.md). The number guard is unchanged: these only make a reply that meets it more likely.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { buildChatContext, refresh } from '../src/brain/context';
import { moneyFacts } from '../src/brain/openChat';
import { buildReplySystemPrompt, GUARD_RULES, replyUserText, retryAsk } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

const contextJson = (system: string): Record<string, unknown> => JSON.parse(system.slice(system.indexOf('CONTEXT:\n') + 'CONTEXT:\n'.length));

async function person(keepQuestions = false) {
  const w = await chat({ switches: DEMO_SWITCHES, ...(keepQuestions ? { keepQuestions: true } : {}) });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  return w;
}

describe('the facts a reply is written from', () => {
  it('a shop that is a web address is named without its ending, so a reply naming it is not refused as a link', async () => {
    const w = await person();
    const st = w.s();
    const f = moneyFacts(st, refresh(st, w.clock.now()));
    const text = JSON.stringify(f.prompt);
    expect(text).toMatch(/"ASOS"/);
    expect(text).not.toMatch(/ASOS\.COM/i);
  });

  it('money in beside spending: the last full month first, this month so far last', async () => {
    const w = await person();
    const st = w.s();
    const f = moneyFacts(st, refresh(st, w.clock.now()), { ask: 'am i spending more than i earn' }).prompt as { moneyInAndSpendingByMonth: { month: string }[] };
    expect(f.moneyInAndSpendingByMonth.map((m) => m.month)).toEqual(['October', 'September', 'August', 'November so far']);
  });

  it('an answer from moneyFacts carries no pendingQuestion (the router asks it again itself)', async () => {
    const w = await person(true);
    const st = w.s();
    const snap = refresh(st, w.clock.now());
    const ctx = buildChatContext(st, snap, [], 'open') as ChatContext & { ai?: Record<string, unknown> };
    expect(ctx.pendingQuestion).toBeDefined();
    const plain = contextJson(buildReplySystemPrompt(ctx));
    expect(plain).toHaveProperty('pendingQuestion');
    const withFacts = contextJson(buildReplySystemPrompt({ ...ctx, ai: { ...(ctx.ai ?? {}), facts: moneyFacts(st, snap).prompt } } as ChatContext));
    expect(withFacts).not.toHaveProperty('pendingQuestion');
  });
});

describe('the limits, said where the cheap model reads them', () => {
  it('the system rules state the guard\'s own sentence limits', () => {
    expect(GUARD_RULES).toContain('at most 3 when replyStyle.length is short, 6 when normal, 12 when detailed');
    expect(GUARD_RULES).toContain('never "you should"');
  });

  it('the reply call\'s user turn ends with the limits for its length', () => {
    const base = { replyDetail: 'normal' } as ChatContext;
    expect(replyUserText('am i ok', base)).toMatch(/^am i ok\n\n\[Stash: reply in at most 5 lines in all/);
    expect(replyUserText('am i ok', { ...base, replyDetail: 'short' } as ChatContext)).toMatch(/at most 2 lines/);
    expect(replyUserText('am i ok', { ...base, replyDetail: 'detailed' } as ChatContext)).toMatch(/at most 10 lines/);
  });

  it('the second ask after a refusal says the fix that reason needs', () => {
    expect(retryAsk('q', 'too many sentences: 7 > 6', 'normal')).toMatch(/at most 4 sentences in all/);
    expect(retryAsk('q', 'spelled-out number: two categories', 'normal')).toMatch(/in digits, and never half/);
    expect(retryAsk('q', 'meaning does not match: £25 kept', 'normal')).toMatch(/a small cushion of £25/);
    expect(retryAsk('q', 'number not in context: £1,271', 'normal')).toMatch(/Never add up/);
    expect(retryAsk('q', 'banned word: bad', 'normal')).toMatch(/Do not use that word/);
    for (const r of ['too many sentences: 7 > 6', 'unsafe: a link']) expect(retryAsk('q', r, 'normal')).toMatch(/^q\n\n\(Your last answer was refused by the checker: .*Answer again using only moneyFacts figures and days exactly as written\.\)$/);
  });
});
