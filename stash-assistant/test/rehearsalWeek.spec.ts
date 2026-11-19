// Rehearsal fix 4 (19 Nov live run): "£119 left this week", then "Holiday: £600 by 1 Mar is £40 a week. Your week goes from £230 to
// £190." and "Your week is now £190." read as two different "your week" figures. The goal plan and its confirmation now name the WEEKLY
// amount and say what it leaves for the rest of THIS week, every figure the engine's own; set-up answers for someone who joined this week
// say "this week's amount, from the day you joined".
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import { refresh } from '../src/brain/context';
import * as copy from '../src/copy/messages';

const pounds = (t: string) => [...t.matchAll(/£([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));

describe('rehearsal 4: the goal plan says the weekly amount and what is left this week', () => {
  it('plan, then yes: each figure named, and the rest-of-week figure is the one "how am i doing" says next', async () => {
    const w = await person();
    await w.asks('spent 12 quid on lunch at pret');
    const plan = (await w.asks('i want to save 600 for a holiday by march')).join(' || ');
    console.log(`REPLY plan: ${plan}`);
    expect(plan).toMatch(/is \*£\d+ a week\*\. Your weekly amount goes from £[\d,]+ to £[\d,]+ from now on, which leaves £[\d,]+ for the rest of this week\./);
    const promisedLeft = Number(/which leaves £([\d,]+) for the rest/.exec(plan)![1].replace(/,/g, ''));
    const started = (await w.asks('1')).join(' || ');
    console.log(`REPLY start: ${started}`);
    expect(started).toMatch(/^Done, Holiday is on with \*£\d+ a week\* set aside\. Your weekly amount is now £[\d,]+, which leaves £[\d,]+ for the rest of this week\.$/);
    const snap = refresh(w.s(), w.clock.now());
    const [, weekly, left] = pounds(started.replace(/\*/g, ''));
    expect(weekly * 100).toBe(snap.plan.budget);
    expect(left * 100).toBe(Math.round(snap.day.remainingWeek / 100) * 100);
    expect(left).toBe(promisedLeft);
    const how = (await w.asks('how am i doing this week')).join(' ');
    console.log(`REPLY how: ${how}`);
    expect(how).toMatch(new RegExp(`£${left} left`));
  });

  it('copy: nothing left this week is said plainly; the set-up answer for a mid-week joiner names this week\'s amount', () => {
    const p = { name: 'Holiday', target: 60000, saved: 0, targetDate: '2027-03-01', weeklyContribution: 4000, weeks: 15, suggested: false, budgetBefore: 23000, budgetAfter: 19000, tooTight: false };
    expect(copy.goalConfirm(p, { leftThisWeek: 0 })).toContain('Your weekly amount goes from £230 to £190 from now on, which leaves nothing more to spend this week.');
    expect(copy.goalConfirm(p)).toContain('Your weekly amount goes from £230 to £190 from now on.');
    expect(copy.answerAck({ before: 13100, after: 13100, note: "I won't count J SMITH as income.", prorated: true }))
      .toBe("Got it, I won't count J SMITH as income. This week's amount, from the day you joined, stays *£131*.");
    expect(copy.answerAck({ before: 23000, after: 23000 })).toBe('Got it. Your week stays *£230*.');
  });
});
