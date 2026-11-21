// Fix round 1 (17 Nov 2026): forty sequences of this round's own around undo, yes/no questions held across other messages and spends
// with odd wording. Each was run on this branch and on the base (6328dd37); the hand-back lists every difference and why. These pin the
// branch's outcomes: what is logged, removed or forgotten, and the reply where it matters.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { person } from './support/understandPerson';
import type { UserState } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

type Step = string | { min: number };
interface Out { replies: string[]; s: UserState }
const lunch = (s: UserState) => s.txns.filter((t) => t.id.startsWith('cash_')).map((t) => `${-t.amount}:${t.description}`);
const notes = (s: UserState) => (s.memories ?? []).filter((m) => m.status === 'active').length;
const N = ['remember that I get paid on the 25th', 'remember that rent is 850'];

async function play(steps: Step[]): Promise<Out> {
  const p = await person({ goals: ['Italy holiday', 'Holiday'] });
  const replies: string[] = [];
  for (const s of steps) {
    if (typeof s !== 'string') { p.clock.advanceMinutes(s.min); continue; }
    replies.push((await p.say(s)).join('\n'));
  }
  return { replies, s: p.s() };
}
const last = (o: Out) => o.replies[o.replies.length - 1];

const SEQS: [string, Step[], (o: Out) => void][] = [
  ['u01 read-only x2 then undo: at once', ['spent £12 on lunch', 'what can I spend today?', 'show my goals', 'undo'], (o) => { expect(last(o)).toMatch(/^Removed: £12 on lunch/); expect(lunch(o.s)).toEqual([]); }],
  ['u02 thanks then undo: at once', ['spent £12 on lunch', 'thanks', 'undo'], (o) => expect(lunch(o.s)).toEqual([])],
  ['u03 31 min, nothing between: the last thing, undone', ['spent £12 on lunch', { min: 31 }, 'undo'], (o) => expect(lunch(o.s)).toEqual([])],
  ['u04 31 min + a question: asks; yes removes', ['spent £12 on lunch', { min: 31 }, 'how is my week going?', 'undo', 'yes'], (o) => { expect(o.replies[2]).toBe('Undo the £12 on lunch? Reply yes or no.'); expect(lunch(o.s)).toEqual([]); }],
  ['u05 a second spend: undo takes the newest', ['spent £12 on lunch', 'spent £3 on coffee', 'undo'], (o) => expect(lunch(o.s)).toEqual(['1200:LUNCH'])],
  ['u06 daily on between: asks; no keeps it', ['spent £12 on lunch', 'daily on', 'undo', 'no'], (o) => { expect(o.replies[2]).toMatch(/^Undo the £12 on lunch\?/); expect(lunch(o.s)).toEqual(['1200:LUNCH']); }],
  // (Fix round 2: the note is the newest change and undo does not cover notes: it says so instead of offering the lunch.)
  ['u07 a note between: the note line, lunch kept', ['spent £12 on lunch', N[0], 'undo'], (o) => { expect(last(o)).toMatch(/^I can't undo a note: say "forget /); expect(lunch(o.s)).toHaveLength(1); }],
  ['u08 top-up, status, undo: at once', ['put £20 into holiday', 'how is my week going?', 'undo'], (o) => expect(last(o)).toMatch(/^Took £20 back out of Holiday/)],
  ['u09 cancel, show goals, undo: back at once', ['cancel my Italy holiday goal', 'show my goals', 'undo'], (o) => expect(o.s.goals.find((g) => g.name === 'Italy holiday')?.status).toBe('active')],
  ['u10 undo twice: second says already', ['spent £12 on lunch', 'undo', 'undo'], (o) => { expect(lunch(o.s)).toEqual([]); expect(last(o)).not.toMatch(/Removed/); }],
  ['u11 undo the one before', ['spent £12 on lunch', 'spent £3 on coffee', 'undo', 'undo the one before'], (o) => expect(lunch(o.s)).toEqual([])],
  ['u12 that\'s wrong after a question: asks', ['spent £12 on lunch', 'what can I spend today?', "that's wrong"], (o) => { expect(last(o)).toBe('Do you mean the £12 on lunch? Reply yes or no.'); expect(lunch(o.s)).toHaveLength(1); }],
  ['u13 split open, undo, yes, yes: lunch out, split asked again then saved', ['spent £12 on lunch', 'split £30 dinner with Jay', 'undo', 'yes', 'yes'], (o) => {
    expect(o.replies[3]).toMatch(/Removed: £12 on lunch[^]*Shall I save it\?$/); expect(o.s.splits ?? []).toHaveLength(1); expect(lunch(o.s)).toEqual(['3000:DINNER']);
  }],
  ['u14 goal half set up: undo stops it; next undo asks about lunch', ['spent £12 on lunch', 'I want to save £500 for a bike', 'undo', 'undo'], (o) => {
    expect(o.replies[2]).toBe("Okay, I've stopped setting up the Bike goal. Nothing was saved."); expect(last(o)).toBe('Undo the £12 on lunch? Reply yes or no.'); expect(lunch(o.s)).toHaveLength(1);
  }],
  ['u15 undo question over a split, then a fresh text: split let go in one line, tea logged', ['spent £12 on lunch', { min: 31 }, 'split £30 dinner with Jay', 'undo', 'spent £4 on tea'], (o) => {
    expect(last(o)).toMatch(/^I've let the split question go/); expect(o.s.flow).toBeUndefined(); expect(lunch(o.s)).toEqual(['1200:LUNCH', '400:TEA']);
  }],
  ['u16 undo, no, yes: nothing removed', ['spent £12 on lunch', { min: 31 }, 'what can I spend today?', 'undo', 'no', 'yes'], (o) => expect(lunch(o.s)).toEqual(['1200:LUNCH'])],
  ['u17 nothing to undo', ['what can I spend today?', 'undo'], (o) => expect(last(o)).not.toMatch(/Removed/)],
  ['u18 hi then undo: at once', ['spent £12 on lunch', 'hi', 'undo'], (o) => expect(lunch(o.s)).toEqual([])],
  ['h01 forget, "what do you remember", yes: forgets', [...N, 'forget everything', 'what do you remember about me', 'yes'], (o) => expect(notes(o.s)).toBe(0)],
  ['h02 forget, afford, yes: closed line, nothing forgotten', [...N, 'forget everything', 'can I afford a £30 jacket?', 'yes'], (o) => { expect(last(o)).toMatch(/^That question has closed/); expect(notes(o.s)).toBe(2); }],
  ['h03 forget, spend, yes: closed', [...N, 'forget everything', 'spent £5 on coffee', 'yes'], (o) => { expect(last(o)).toMatch(/^That question has closed/); expect(notes(o.s)).toBe(2); }],
  ['h04 forget, 6 min, remember-question, yes: closed', [...N, 'forget everything', { min: 6 }, 'what do you remember about me', 'yes'], (o) => expect(notes(o.s)).toBe(2)],
  ['h05 forget, no, yes: nothing forgotten', [...N, 'forget everything', 'no', 'yes'], (o) => expect(notes(o.s)).toBe(2)],
  ['h06 which goal?, a question, yes: no goal cancelled', ['cancel my goal', 'what can I spend today?', 'yes'], (o) => expect(o.s.goals.every((g) => g.status === 'active')).toBe(true)],
  ['h07 which goal?, 1: that one cancelled', ['cancel my goal', '1'], (o) => expect(o.s.goals.filter((g) => g.status === 'active')).toHaveLength(1)],
  ['h08 split, a question, yes: the split read-back was let go, nothing saved', ['split £30 dinner with Jay', 'what can I spend today?', 'yes'], (o) => expect(o.s.splits ?? []).toHaveLength(0)],
  // (h09, fix round 3 M1: "forget everything" while the split read-back is open lets the split go in one line and asks the forget
  // question; the first "yes" answers THAT (the notes go), the second has nothing open. The split is never saved.)
  ['h09 split, "forget everything", yes, yes: the split is never saved; the forget ask is answered', [...N, 'split £30 dinner with Jay', 'forget everything', 'yes', 'yes'], (o) => { expect(notes(o.s)).toBe(0); expect(o.s.splits ?? []).toHaveLength(0); }],
  ['h10 goal being set up, forget ask, yes, yes: no goal made', [...N, 'I want to save £500 for a bike', 'forget everything', 'yes', 'yes'], (o) => expect(o.s.goals.some((g) => g.name === 'Bike')).toBe(false)],
  ['h11 bare yes, nothing open', ['yes'], (o) => expect(o.s.txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(0)],
  // (Owner test, 21 Nov 2026, brain/shelf.ts: the read-back is still the last thing said, so a late yes answers it.)
  ['h12 split, 31 min, yes: saved (still the last thing said)', ['split £30 dinner with Jay', { min: 31 }, 'yes'], (o) => expect(o.s.splits ?? []).toHaveLength(1)],
  ['s01 bought petrol for £50 at shell', ['bought petrol for £50 at shell'], (o) => expect(o.s.txns.find((t) => t.id.startsWith('cash_'))).toMatchObject({ amount: -5000, description: 'PETROL', category: 'Transport' })],
  ['s02 cant afford £50 trainers: an afford answer, nothing logged', ['cant afford £50 trainers'], (o) => { expect(lunch(o.s)).toEqual([]); expect(last(o)).toMatch(/£50 trainers/); }],
  ['s03 can\'t believe I spent £40 on dinner: logged', ["can't believe I spent £40 on dinner"], (o) => expect(lunch(o.s)).toEqual(['4000:DINNER'])],
  ['s04 i shouldn\'t have spent £60 on shoes: logged', ["i shouldn't have spent £60 on shoes"], (o) => expect(lunch(o.s)).toEqual(['6000:SHOES'])],
  ['s05 bought lunch for £8 with jay', ['bought lunch for £8 with jay'], (o) => expect(lunch(o.s)).toEqual(['800:LUNCH'])],
  ['s06 spent £12. lunch', ['spent £12. lunch'], (o) => expect(lunch(o.s)).toEqual(['1200:LUNCH'])],
  ['s07 bought a present for £20 for my sister', ['bought a present for £20 for my sister'], (o) => expect(o.s.txns.find((t) => t.id.startsWith('cash_'))).toMatchObject({ description: 'PRESENT', category: 'Shopping' })],
  ['s08 i won\'t spend £20 on shoes: the plain not-logged line', ["i won't spend £20 on shoes"], (o) => { expect(lunch(o.s)).toEqual([]); expect(last(o)).toMatch(/^OK, I haven't logged anything\./); }],
  ['s09 got a coffee £3 from costa, undo', ['got a coffee £3 from costa', 'undo'], (o) => { expect(o.replies[0]).toMatch(/£3 on coffee\./); expect(lunch(o.s)).toEqual([]); }],
  ['s10 asdfgh / hmmm / property', ['asdfgh', 'hmmm', 'property'], (o) => { for (const r of o.replies) expect(r).toMatch(/not sure/i); expect(lunch(o.s)).toEqual([]); }],
];

describe('fix round 1: forty sequences, branch outcomes', () => {
  it('there are forty', () => { expect(SEQS).toHaveLength(40); });
  it.each(SEQS)('%s', async (_name, steps, check) => { check(await play(steps)); });
});
