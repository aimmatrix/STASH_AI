// Fix round 5 (18 Nov 2026), items 3 and 4 (H2, H4, M3): a way out or a don't-know never throws away an answer the question accepts,
// and never picks an option. Every set-up and flow question is listed with the answers its own wording invites. Hand-back:
// docs/stash-assistant/AHR-POLISH-FIX5.md.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { play, changed, SPLIT, GOAL, MENU, UNDO, FORGET, OWE, CANCEL_PICK, TOPUP_PICK, bike, type Step } from './support/consentPlay';
import { dontKnow, wayOutWord } from '../src/brain/setupAnswer';

afterEach(() => { vi.unstubAllEnvs(); });

/** The 12 ways out and don't-knows of the sweep. */
const WORDS = ['skip', 'later', 'whatever', 'nvm', 'dunno', 'idk', 'not sure', 'no idea', "doesn't matter", 'skip for now', 'ask me later', 'not bothered'];
/** The goal date question's own skip answers that dropped the goal on fix4 (the reviewer's list). */
const DATE_SKIPS = ['skip for now', 'nah skip', 'skip it please', 'idk lol', 'dunno mate', "doesn't matter", 'not bothered', 'ask me later', 'stop asking'];
const DATE_CANCELS = ['cancel', 'cancel it', 'scrap it', 'drop it', 'never mind', 'forget it', '3'];
const DATE_Q = 'save £500 for a bike';
const draft = (s: { flow?: unknown }) => s.flow as { type?: string; awaiting?: string; draft?: { name?: string; targetDate?: unknown } } | undefined;

describe('H2: at "By when? … or SKIP" every way out and don\'t-know means no date; only a cancel drops the goal', () => {
  it.each([...DATE_SKIPS, ...WORDS])('"%s": no date, the goal goes on to its read-back, and "1" starts it', async (w) => {
    const o = await play([DATE_Q, w]);
    expect(o.replies[1]).not.toMatch(/dropped/);
    expect(o.replies[1]).toMatch(/1 Yes, start it/);
    expect(draft(o.s)?.type).toBe('goal');
    expect(draft(o.s)?.draft?.targetDate ?? null).toBeNull();
    expect(bike((await play([DATE_Q, w, '1'])).s)).toBe(true);
  });
  it.each(DATE_CANCELS)('"%s" drops the goal (an explicit cancel); a "1" after it starts nothing', async (w) => {
    const o = await play([DATE_Q, w]);
    expect(o.s.flow).toBeUndefined();
    expect(bike((await play([DATE_Q, w, '1'])).s)).toBe(false);
  });
  it('the readers: every way out and don\'t-know, never a yes, a no, a month or a request', () => {
    for (const w of [...DATE_SKIPS.filter((x) => x !== 'stop asking'), ...WORDS]) expect(wayOutWord(w) || dontKnow(w), w).toBe(true);
    for (const w of ['dunno', 'idk', 'not sure', 'no idea', "don't know", 'i dunno', 'idk lol', 'dunno mate', "i'm not sure", 'no clue', 'not sure tbh']) expect(dontKnow(w), w).toBe(true);
    for (const t of ['yes', 'no', '1', 'march', 'not sure about march', 'dunno, march?', 'i know', 'sure', 'no idea what to do with £20', 'spent £5', 'idk what my balance is']) {
      expect(dontKnow(t), t).toBe(false);
    }
  });
});

/**
 * The audit. Each question, what its own wording invites, and what a way out or don't-know does there:
 * - set-up "What is it? Reply 1…, 2…, 3…, or SKIP": invites a number or SKIP. Way out: skipped (nothing changes). Don't-know: asked again
 *   once with a line of help, then skipped. Never an option.
 * - goal "By when? … or SKIP": invites a month or SKIP. Way out / don't-know: no date, the goal goes on (H2). Cancel: dropped.
 * - owe "When does Sam need it: today, this week, or no rush?": invites a day or "no rush". Way out / don't-know: no rush, the owe goes
 *   on. Cancel: dropped.
 * - goal "What's it for?" / "How much do you want to save?": invite a name / an amount; a way out lets the draft go (nothing was saved).
 * - split / owe read-back "Shall I save it?", goal read-back "1 Yes, start it 2 Make it smaller 3 Cancel", the "did you mean" menu, the
 *   undo question, "Reply yes to forget all of it.", "Which goal…?": invite a yes, a no or a number. A way out lets them go: nothing saved.
 */
const LET_GO: [string, Step[]][] = [
  ['split read-back', [SPLIT]], ['goal read-back', [GOAL]], ['"did you mean" menu', [MENU]], ['undo question', UNDO],
  ['forget-everything ask', FORGET], ['owe read-back', [OWE]], ['which goal to cancel', [CANCEL_PICK]], ['which goal to top up', [TOPUP_PICK]],
  ['goal name', ['save £500']], ['goal amount', ['save for a bike']],
];
describe('the audit: every flow question × 12 ways out and don\'t-knows: nothing picked, nothing saved, nothing left waiting', () => {
  const rows = LET_GO.flatMap(([name, setup]) => WORDS.map((w) => [name, w, setup] as [string, string, Step[]]));
  it.each(rows)('%s, "%s"', async (_n, w, setup) => {
    const base = await play(setup);
    const o = await play([...setup, w]);
    expect(changed(base.s, o.s)).toEqual([]);
    expect(o.s.flow).toBeUndefined();
    // Nothing is waiting: a yes or a "1" next acts on nothing.
    expect(changed(base.s, (await play([...setup, w, 'yes'])).s)).toEqual([]);
    expect(changed(base.s, (await play([...setup, w, '1'])).s)).toEqual([]);
  });
  it.each(WORDS)('owe "today, this week, or no rush?": "%s" is no rush, and the owe is kept', async (w) => {
    const o = await play(['I owe Sam £20', w]);
    expect(o.replies[1]).toMatch(/^No rush then\./);
    expect(o.s.flow).toBeUndefined();
  });
  it.each(['cancel', 'never mind', 'forget it'])('owe "today, this week, or no rush?": "%s" drops it', async (w) => {
    const o = await play(['I owe Sam £20', w]);
    expect(o.replies[1]).not.toMatch(/No rush/);
    expect(o.s.flow).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
import { matchFreeText } from '../src/engine/answers';
import type { Question, UserState } from '../src/types';

const SETUP: Step[] = [{ setupQ: true }, { reminder: true }];
const DONT_KNOWS = ['dunno', 'idk', 'not sure', 'no idea', "don't know", 'idk lol', 'dunno mate', "i'm not sure"];
const SETUP_WAYS = ['later', 'whatever', 'skip', "doesn't matter", 'nah skip', 'ask me later', 'not bothered', 'skip for now', 'nvm'];
const setupQ = (s: UserState) => s.questions[0];
const weekRules = (s: UserState) => JSON.stringify(s.rules);

describe('H4 + M3: a don\'t-know is never an option pick; a way out lets a set-up question go', () => {
  it('matchFreeText: no don\'t-know picks an option of any question kind', () => {
    const kinds = ['p2p_in', 'p2p_out', 'unknown_merchant', 'amount_changed', 'maybe_refund', 'variable_income', 'few_sightings', 'missing_payment', 'duplicate_sub', 'own_or_spend', 'large_one_off'];
    for (const kind of kinds) {
      const q = { id: 'q', kind, prompt: 'What is it?', options: [1, 2, 3, 4].map((k) => ({ key: String(k), label: `o${k}`, effect: {} })) } as unknown as Question;
      for (const w of [...DONT_KNOWS, 'no clue', 'unsure', 'not sure tbh']) expect(matchFreeText(q, w), `${kind} ${w}`).toBeNull();
    }
  });
  it.each(DONT_KNOWS)('"%s" first time: asked again once with a line of help; nothing changes', async (w) => {
    const base = await play(SETUP);
    const o = await play([...SETUP, w]);
    expect(o.replies[o.replies.length - 1]).toMatch(/^No problem\. Pick the closest, or SKIP and I'll leave it out\. .*Reply 1 for/);
    expect(weekRules(o.s)).toBe(weekRules(base.s));
    expect(setupQ(o.s)?.status).toBe('asked');
  });
  it.each(DONT_KNOWS)('"%s" twice: the second lets it go (skipped), nothing picked', async (w) => {
    const base = await play(SETUP);
    const o = await play([...SETUP, w, w]);
    expect(o.replies[o.replies.length - 1]).toMatch(/leave that out/);
    expect(weekRules(o.s)).toBe(weekRules(base.s));
    expect(setupQ(o.s)?.status).toBe('skipped');
  });
  it('a pick after the help is that pick ("dunno", then "1")', async () => {
    const o = await play([...SETUP, 'dunno', '1']);
    expect(o.replies[o.replies.length - 1]).toMatch(/count J SMITH as income/);
  });
  it.each(SETUP_WAYS)('"%s" lets it go first time, nothing picked', async (w) => {
    const base = await play(SETUP);
    const o = await play([...SETUP, w]);
    expect(o.replies[o.replies.length - 1]).toMatch(/leave that out/);
    expect(o.replies[o.replies.length - 1]).not.toMatch(/Still open/);
    expect(weekRules(o.s)).toBe(weekRules(base.s));
    expect(setupQ(o.s)?.status).toBe('skipped');
    // Nothing is waiting: a "1" next picks nothing.
    expect(weekRules((await play([...SETUP, w, '1'])).s)).toBe(weekRules(base.s));
  });
});
