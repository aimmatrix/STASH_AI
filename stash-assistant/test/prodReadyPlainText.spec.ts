// R8-3 (production-readiness build, 23 Nov 2026): a model reply goes out as plain text. iMessage and WhatsApp show markdown raw, and the
// owner's bar is no em dashes. brain/guard.ts plainModelText cleans the reply before every check, so the cleaned text is what is checked
// and what is sent; it must never change a figure, a minus amount, a range, a hyphenated word or a sort code.
import { describe, expect, it } from 'vitest';
import { guardReply, plainModelText } from '../src/brain/guard';
import { SYSTEM_PROMPT } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [], billsThisWeek: [],
    tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 0, allowanceToday: 3200, remainingWeek: 23000,
    daysLeftIncludingToday: 7, overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230', '£32', '£143', '£600', '£5'],
  recent: [],
};

describe('plainModelText: markdown and dashes out, every figure and word kept', () => {
  const cases: [string, string][] = [
    // Markdown the live model writes.
    ['**£143** on food this month — mostly groceries.', '£143 on food this month, mostly groceries.'],
    ['*£32 left to spend today.* £230 left this week.', '£32 left to spend today. £230 left this week.'],
    ['### Your week\n£230 left.', 'Your week\n£230 left.'],
    ['# Rent', 'Rent'],
    ['- Rent £600\n- Food £143', '• Rent £600\n• Food £143'],
    ['* Rent £600\n* Food £143', '• Rent £600\n• Food £143'],
    ['* **Rent** £600', '• Rent £600'],
    // WhatsApp like iMessage (3 Dec 2026): the marks WhatsApp would draw as italics or struck through.
    ['_£32 left today._ You are on track.', '£32 left today. You are on track.'],
    ['You have __£230__ left this week.', 'You have £230 left this week.'],
    ['Was ~£40~, now £32 a day.', 'Was £40, now £32 a day.'],
    // ...and what is not such a pair is never touched.
    ['About ~£50 a week, ~£7 a day.', 'About ~£50 a week, ~£7 a day.'],
    ['The reference is rent_nov_2026.', 'The reference is rent_nov_2026.'],
    ['Here it is: `rm -rf`', 'Here it is: `rm -rf`'],
    ['Pay here: https://stashai.co.uk/pay/_Ab3_x9_ today.', 'Pay here: https://stashai.co.uk/pay/_Ab3_x9_ today.'],
    // Dashes said as a pause.
    ['Food was £143 – mostly Tesco.', 'Food was £143, mostly Tesco.'],
    ['Food was £143 - mostly Tesco.', 'Food was £143, mostly Tesco.'],
    ['Food was £143—mostly Tesco.', 'Food was £143, mostly Tesco.'],
    ['Done. — Your week is £230.', 'Done. Your week is £230.'],
    ['Nice one —', 'Nice one'],
    ['Okay, — that works.', 'Okay, that works.'],
    // Left exactly as they are: a minus amount, ranges, hyphenated words, a sort code, a lone asterisk in a sum.
    ['Money back -£5 this week.', 'Money back -£5 this week.'],
    ['That leaves -£5.', 'That leaves -£5.'],
    ['Pay day is 3–5 March.', 'Pay day is 3–5 March.'],
    ['Pay day is 3 – 5 March.', 'Pay day is 3 – 5 March.'],
    ['Open Mon - Fri.', 'Open Mon - Fri.'],
    ['From March — June.', 'From March – June.'],
    ['£20—£30 a week.', '£20–£30 a week.'],
    ['Your pay-back details are saved.', 'Your pay-back details are saved.'],
    ['An end-of-day figure.', 'An end-of-day figure.'],
    ['Sort code 40-47-84.', 'Sort code 40-47-84.'],
    ['5 * 3 is 15.', '5 * 3 is 15.'],
    ['£230 left this week.', '£230 left this week.'],
  ];
  for (const [input, want] of cases) {
    it(JSON.stringify(input), () => {
      expect(plainModelText(input)).toBe(want);
      expect(plainModelText(want)).toBe(want); // idempotent
    });
  }
});

describe('guardReply sends and checks the plain text', () => {
  it('a bold or dashed reply that used to go raw (or be refused) goes out plain', () => {
    expect(guardReply('**£143** on food so far — mostly groceries.', ctx)).toEqual({ ok: true, text: '£143 on food so far, mostly groceries.' });
    expect(guardReply('*£230 left this week.*', ctx)).toEqual({ ok: true, text: '£230 left this week.' });
    expect(guardReply('### Your week\n£230 left this week.', ctx)).toEqual({ ok: true, text: 'Your week\n£230 left this week.' });
  });

  it('the figures are still checked after the clean-up', () => {
    const r = guardReply('**£999** on food — mostly groceries.', ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('£999');
  });

  it('an unbalanced "**" is still refused (fail-safe)', () => {
    expect(guardReply('**£143 on food so far.', ctx).ok).toBe(false);
  });

  it('the model is told to write plain text', () => {
    expect(SYSTEM_PROMPT).toContain('Plain text only: no asterisks, no # headings, no em dashes.');
  });
});
