// Hardening A5b (PLAN.md 8.5; live 8.2, 8.3, rig T2, T3, T5): a model reply that states a change happened, in any grammatical form,
// is refused. The replies below are the exact ones the testers saw (or the local copy's rewording of them).
import { describe, expect, it } from 'vitest';
import { guardReply } from '../src/brain/guard';
import type { ChatContext } from '../src/types';

const ctx = { allowedNumbers: ['£1,360', '£274', '£79', '£58', '£12', '£1,224'], allowedDates: [], currency: 'GBP' } as unknown as ChatContext;

describe('A5b: change claims are refused', () => {
  it.each([
    'Holiday goal cancelled. Your week goes back up to £1,360.',
    'Holiday goal cancelled. Your week goes back to £274. Anything else?',
    "Week's back to £274.",
    "Got it, that's your number saved for repayments. Anything else?",
    'Got it, Narnia it is. What else?',
    "Private mode's already on. What's up?",
    'Your week is now £79, down £58.',
    'Your week goes from £1,360 to £1,224.',
    'Got it, you live in Canada.',
    'Your goal has been removed.',
    'Reminders are now off.',
    'Cancelled your holiday goal.',
    'Removed the gym budget for you.',
    'The bill is deleted.',
    'Spending logged.',
    'Your subscription is cancelled.',
    'Bank account disconnected.',
    'Your payee is saved.',
    'Your country is set to Canada.',
    'Noted, I will keep that in mind.',
  ])('refuses "%s"', (reply) => {
    const v = guardReply(reply, ctx);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/^unsafe:/);
  });
  it.each([
    "Hi Sam, what can I help with?",
    'Ask me anything about your spending.',
    "You've got £274 left this week.",
    'Your weekly amount is £274.',
    'Is it the Holiday goal you mean?',
    'Want to cancel a goal? Say "cancel my holiday goal".',
  ])('accepts "%s"', (reply) => {
    expect(guardReply(reply, ctx)).toMatchObject({ ok: true });
  });
});
