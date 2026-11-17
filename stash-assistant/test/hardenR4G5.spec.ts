// Hardening round 4, item 5 (rig R3-T1 SPEND-20, R3-T3 PHOTO-12, exact texts): "can I afford a £60 jacket?" got "Yeah, that £60 jacket
// fits your week. Go for it if you want." (no figure) and "fits your £40 daily spend" (false). An afford reply is the code's, compared
// with what is left today and this week, and always states the figures. The model is never asked whether something fits.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { afford } from '../src/copy/afford';

afterEach(() => vi.unstubAllEnvs());

const money = (p: number) => `£${Math.floor(p / 100)}`;

describe('R4 item 5: afford answers come from code, with the figures', () => {
  it('SPEND-20: "can I afford a £60 jacket" never gets the model\'s "fits your week. Go for it"; it gets today\'s and the week\'s figures', async () => {
    const llm = new FakeLlm({ reply: 'Yeah, that £60 jacket fits your week. Go for it if you want.' });
    const w = await chat({ persona: 'alex', switches: DEMO_SWITCHES, llm });
    const snap = refresh(w.s(), w.clock.now());
    const leftToday = Math.max(0, snap.day.allowanceToday - snap.day.spentToday);
    const out = await w.say('can I afford a £60 jacket');
    expect(out).toEqual([afford({ amount: 6000, label: 'jacket', remainingWeek: snap.day.remainingWeek, daysLeft: snap.day.daysLeftIncludingToday, leftToday })]);
    expect(out[0]).not.toMatch(/Go for it/);
    expect(out[0]).toContain(`${money(leftToday)} you've got left today`);
    expect(llm.replyCalls).toHaveLength(0);
  });

  it('PHOTO-12: £60 against a £40 day is never said to fit the day: "more than the £40 you\'ve got left today, but it fits this week"', () => {
    const line = afford({ amount: 6000, label: 'jacket', remainingWeek: 24200, daysLeft: 6, leftToday: 4000 });
    expect(line).toBe("A £60 jacket is more than the £40 you've got left today, but it fits this week: it would leave you *£182* for the rest of the week, about £30 a day.");
    expect(line).not.toMatch(/fits your £40/);
  });

  it('within today\'s amount it says so, with both figures', () => {
    expect(afford({ amount: 1500, label: 'lunch', remainingWeek: 24200, daysLeft: 6, leftToday: 4000 }))
      .toBe("A £15 lunch fits: you've got £40 left today. It would leave you *£227* for the rest of the week, about £37 a day.");
  });

  it('more than the week: the week\'s figure, never a yes', () => {
    expect(afford({ amount: 30000, label: 'coat', remainingWeek: 24200, daysLeft: 6, leftToday: 4000 }))
      .toBe("That's more than the £242 you've got left this week. It's your call. Next week starts fresh on Monday.");
  });
});
