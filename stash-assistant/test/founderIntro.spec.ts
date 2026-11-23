// Owner decision of 11 Nov 2026 (question 85): a founder's first message does not promise "7 days free".
//   - A founder (a paid-waitlist buyer, matched by phone) is free for months, so their intro has its own second sentence: in the beta no
//     end date is named; after launch it says free until their last free day. Same plain style, at most two short sentences.
//   - Non-founders are unchanged: "You get 7 days free, no card needed."
//   - UNSAFE DIRECTION: the first message must never promise less than they get, or name a day before their access really ends.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { founderIntro, founderListFrom, setFounderList } from '../src/billing/founders';
import { checkMessage } from '../src/copy/format';
import { intro, introFounderLine } from '../src/copy/linking';
import type { Deps } from '../src/types';

const FOUNDER = '+447700900123';
const FOUNDER_NG = '+2348012345678';
const STRANGER = '+447700900999';
const FOUNDER_EMAIL = 'founder@example.com';
const START = '2026-11-09T09:00:00Z';
// Owner, 21 Nov 2026: the welcome thanks them and lists what Stash does (copy/linking.ts introFeatures; no feature switches set here).
const FIRST = [
  "Hey Sam 👋 Thank you for joining Stash, I'm so glad you're here.",
  "Here's what I can do when you text me:",
  '• Manage your money and keep track of what you spend',
  '• Weekly budgets, with daily insights and a weekly recap every Sunday',
  '• Save up for goals',
].join('\n');
// Production readiness (R7-12): the last sentence now also says how to stop (", and you can text STOP any time to stop.").
const STOP = ', and you can text STOP any time to stop.';
const STANDARD = `${FIRST}\nYou get 7 days free, no card needed${STOP}`;
const BETA = `${FIRST}\nYou have early access, so Stash is free until three months after launch, no card needed${STOP}`;
const dated = (day: string) => `${FIRST}\nYou have early access, so Stash is free until ${day}, no card needed${STOP}`;

beforeEach(() => { delete process.env.LAUNCH_DATE; setFounderList(founderListFrom([{ phone: FOUNDER, email: FOUNDER_EMAIL }, { phone: FOUNDER_NG }])); });
afterEach(() => { delete process.env.LAUNCH_DATE; setFounderList(null); });

/** The same count test/onboardingTrim.spec.ts uses: prose sentences only. */
function sentences(text: string): number {
  let n = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || /^https?:\/\/\S+$/.test(line) || /^(?:[•]|\d+\s)/.test(line) || line.endsWith(':')) continue;
    n += line.split(/(?<=[.!?])\s+/).filter((s) => /\p{L}|\p{N}/u.test(s)).length;
  }
  return n;
}

/** A real bank-in-chat sign-up at `at`; returns the intro that was sent (held or not, it is the first message). */
async function signUpIntro(phone: string, at = START, email = 'sam@example.com'): Promise<string> {
  const store = createStore();
  const clock = createClock(at);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone, personaId: 'bank', consent: true, email });
  const out = store.require(userId).outbox;
  expect(out.map((m) => m.kind)).toEqual(['intro', 'link']);
  return out[0].text;
}

describe('the words', () => {
  it('a founder\'s line: no date in the beta, the last free day after launch; everyone else keeps the free-week line', () => {
    expect(intro('Sam')).toBe(STANDARD);
    expect(intro('Sam', undefined)).toBe(STANDARD);
    expect(intro('Sam', { until: null })).toBe(BETA);
    expect(intro('Sam', { until: '15 April 2027' })).toBe(dated('15 April 2027'));
    expect(introFounderLine(null)).not.toMatch(/\d/); // the beta: no date, no figure at all
  });

  it('a founder is never told "7 days free", and the line stays in the same plain style: two short sentences, no question, no banned word', () => {
    for (const text of [intro('Sam', { until: null }), intro('Sam', { until: '15 April 2027' }), intro('', { until: null })]) {
      expect(text).not.toContain('7 days');
      expect(text).toContain('no card needed');
      expect(text).toContain('every Sunday');
      expect(sentences(text)).toBe(2);
      expect(checkMessage(text, 'intro')).toEqual([]);
      expect(text).not.toContain('?');
    }
    expect(intro('', { until: null })).toMatch(/^Hey there 👋/);
    // The founder sentence is no longer than the longest thing it can say needs: a short sentence, like the one it replaces.
    expect(introFounderLine('15 September 2027').split(' ').length).toBeLessThanOrEqual(16);
    expect(introFounderLine(null).split(' ').length).toBeLessThanOrEqual(16);
  });
});

describe('who gets which line (founderIntro)', () => {
  const trialEndsAt = '2026-11-16T09:00:00.000Z';
  it('not a founder: the normal line, in the beta and after launch', () => {
    expect(founderIntro({ phone: STRANGER, trialEndsAt }, {})).toBeUndefined();
    expect(founderIntro({ phone: STRANGER, trialEndsAt }, { LAUNCH_DATE: '2026-11-01' })).toBeUndefined();
  });

  it('a founder by EMAIL only is not a founder (phone only: FOUNDER_MATCH_BY_EMAIL is false)', () => {
    expect(founderIntro({ phone: STRANGER, email: FOUNDER_EMAIL, trialEndsAt }, {})).toBeUndefined();
  });

  it('a founder in the beta (no launch date, or one that is not a real day): no end date', () => {
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, {})).toEqual({ endDay: null });
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, { LAUNCH_DATE: 'soon' })).toEqual({ endDay: null });
  });

  it('a founder with a launch date: their last free day, three calendar months after it (before launch day too)', () => {
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, { LAUNCH_DATE: '2027-01-15' })).toEqual({ endDay: '2027-04-15' });
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, { LAUNCH_DATE: '2026-11-01' })).toEqual({ endDay: '2027-02-01' });
  });

  it('UNSAFE DIRECTION: a founder who joins so late that their own free week ends on or after the founder end gets the free-week line', () => {
    // Launched 1 Aug 2026, founder end 1 Nov 2026; they join 9 Nov 2026 and their own week runs to 16 Nov: "7 days free" is the truth.
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, { LAUNCH_DATE: '2026-08-01' })).toBeUndefined();
    // The founder end is the very day their own week ends: still the free-week line (never a date that is not later).
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, { LAUNCH_DATE: '2026-08-16' })).toBeUndefined();
    // One day later than their own week: the founder date is the later one, so it is named.
    expect(founderIntro({ phone: FOUNDER, trialEndsAt }, { LAUNCH_DATE: '2026-08-17' })).toEqual({ endDay: '2026-11-17' });
  });
});

describe('the first message of a real sign-up', () => {
  it('a non-founder is unchanged', async () => {
    expect(await signUpIntro(STRANGER)).toBe(STANDARD);
    process.env.LAUNCH_DATE = '2026-11-01';
    expect(await signUpIntro(STRANGER)).toBe(STANDARD);
  });

  it('a founder in the beta: free, with no end date named and no "7 days"', async () => {
    const text = await signUpIntro(FOUNDER);
    expect(text).toBe(BETA);
    expect(text).not.toContain('7 days');
  });

  it('a founder after launch: free until their last free day, written out', async () => {
    process.env.LAUNCH_DATE = '2026-11-01';
    expect(await signUpIntro(FOUNDER)).toBe(dated('1 February 2027'));
    process.env.LAUNCH_DATE = '2027-01-15'; // set, not begun yet: the day is already known, so it is named
    expect(await signUpIntro(FOUNDER)).toBe(dated('15 April 2027'));
  });

  it('a Nigerian founder gets the same line', async () => {
    process.env.LAUNCH_DATE = '2026-11-01';
    expect(await signUpIntro(FOUNDER_NG)).toBe(dated('1 February 2027'));
  });

  it('someone who types a founder\'s email with their own phone is not told they are a founder', async () => {
    expect(await signUpIntro(STRANGER, START, FOUNDER_EMAIL)).toBe(STANDARD);
  });

  it('a founder who joins after their founder months are over gets the free-week line (their own week is what they have)', async () => {
    process.env.LAUNCH_DATE = '2026-06-01';
    expect(await signUpIntro(FOUNDER)).toBe(STANDARD);
  });
});
