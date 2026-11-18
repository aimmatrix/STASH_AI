// Merge round M2 (18 Nov 2026), XR4-3 and XR4-4: the two tables. 60 plain yeses with filler and politeness, each of which must work first
// time; 60 yeses taken back, each of which must apply nothing. Across a split read-back, a goal read-back, the undo question and every
// yes/no set-up question kind. Rules only (no model).
import { describe, expect, it } from 'vitest';
import { counts, person, setUpQuestion } from './support/reviewX4';

export const PLAIN_YESES = [
  // (Merge M7, T2, expectations changed: filler never holds a word that can mean keep, stop, cancel, wait or don't, nor a phrase that can
  // mean "never mind", "not yet" or "I'm not sure". "yes wait for it lol", "yes, don't worry", "yes no rush", "yes don't worry, go ahead",
  // "yes i think so" are no clear yes now (asked again); replaced by "yes lol thanks", "yes, no bother", "yes no stress", "yes no worries,
  // go ahead", "yes sure thing".)
  'yes actually', 'yes sorry', 'yes sorry for the late reply', 'yes lol thanks', 'yes, no bother', 'yes not a problem', 'yes no worries',
  'yes thanks', 'yes thank you', 'yes please', 'yes lol', 'yes mate', 'yes of course', 'yes ofc', 'yes definitely', 'yes absolutely',
  'yeah sure', 'yeah go on', 'yep thanks mate', 'yes cheers', 'yes ta', 'ok thanks', 'okay sure', 'yes perfect', 'yes great', 'yes cool',
  'yes sounds good', 'yes that works', "yes that's fine", "yes that's great", 'yes honestly', 'yes tbh', 'yes haha', 'yes lmao', 'yes x',
  'yes xx', 'yes so sorry', 'yes soz', 'yes apologies', 'yes sorry for the delay', 'yes thanks a lot', 'yes no problem', 'yes no probs',
  // (Merge M6, MR3a finding 7, expectation changed: "yes don't worry about it" is British for "never mind" as often as "yes": no clear
  // yes (nothing applied, asked again: test/ahrMergeM6.spec.ts). Replaced here by "yes don't worry, go ahead".)
  'yes no stress', 'yes nae bother', 'yes no worries, go ahead', 'yes of course mate', 'yeah actually', 'yeah sorry', 'yep sorry for the wait',
  'yes please mate', 'yes please thanks', 'yes sure thing', 'yes why not', 'yes well', 'yes ok', 'yes yes', 'yes absolutely mate',
  'yes, sorry!', 'Yes actually, thanks',
];
export const TAKE_BACKS = [
  'yes sorry no', 'yes actually no', 'yes no', 'yes nah', 'yes nope', "yes don't", 'yes dont', 'yes do not', 'yes not yet', 'yes not now',
  'yes cancel', 'yes stop', 'yes wait', 'yes hang on', 'yes hold on', 'yes scrap that', 'yes scratch that', 'yes jk', 'yes just kidding',
  'yes never mind', 'yes nvm', 'yes on second thoughts', 'yes lol jk', 'yes, scratch that', 'yes sorry wait', 'yes thanks but no',
  'yes actually hold on', 'yes mate no', 'yes please no', 'yeah no', 'yeah nah', 'yep no wait', 'ok no', 'ok actually no', 'okay wait',
  'yes sorry not yet', 'yes hold off', 'yes forget it', 'yes leave it', 'yes one sec', 'yes changed my mind', "yes i've changed my mind",
  'yes kidding', 'yes just joking', 'yes second thoughts', 'yes strike that', 'yes no wait', 'yes no hold on', 'yes wait no', 'yes erm no',
  'yes um no', 'yes hmm no', 'yes but no', 'yes so no', 'yes well no', 'yes lol no', 'yes haha no', 'yes thanks no', 'yeah sorry no',
  'yes cheers but no',
];
/** A clear cancel lets a flow go (as its no does); anything else keeps it and asks it again. */
const CANCEL = /\b(?:cancel|scrap|never ?mind|nvm|forget it|leave it|changed my mind)\b/; // ("stop" is a take-back, asked again: a bare STOP is its own word)
const YES_KINDS: [string, string][] = [['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'],
  ['alex', 'missing_payment'], ['jay', 'maybe_refund']];

async function undoAsked() {
  const w = await person();
  await w.ask('spent £12 on lunch');
  w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
  await w.ask('what can i spend today');
  const ask = await w.ask('undo');
  return { w, ask };
}

describe('XR4-3 table 1: 60 plain yeses with filler work first time', () => {
  it('has 60', () => expect(new Set(PLAIN_YESES).size).toBe(60));
  it('split read-back: saved, first time', async () => {
    const wrong: string[] = [];
    for (const text of PLAIN_YESES) {
      const w = await person();
      await w.ask('split £48 dinner with jay');
      const out = await w.asks(text);
      if ((w.s().splits ?? []).length !== 1 || !/^Got it, £48 on dinner/.test(out[0] ?? '')) wrong.push(`${text}: ${out.join(' // ')}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  it('goal read-back: started, first time', async () => {
    const wrong: string[] = [];
    for (const text of PLAIN_YESES) {
      const w = await person();
      await w.ask('save £300 for a bike by march');
      const out = await w.asks(text);
      if (!w.s().goals.some((g) => g.name === 'Bike') || !/Bike is on/.test(out[0] ?? '')) wrong.push(`${text}: ${out.join(' // ')}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  it('the undo question: removed, first time', async () => {
    const wrong: string[] = [];
    for (const text of PLAIN_YESES) {
      const { w, ask } = await undoAsked();
      expect(ask).toMatch(/^Undo the £12 on lunch\?/);
      const out = await w.asks(text);
      if (w.s().txns.some((t) => t.amount === -1200 && t.type === 'cash_manual') || !/Removed: £12 on lunch/.test(out[0] ?? '')) wrong.push(`${text}: ${out.join(' // ')}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  for (const [persona, kind] of YES_KINDS) {
    it(`yes/no set-up question (${kind}): answered yes, first time`, async () => {
      const wrong: string[] = [];
      for (const text of PLAIN_YESES) {
        const { w, q } = await setUpQuestion(persona, kind);
        const out = await w.asks(text);
        const now = w.s().questions.find((x) => x.id === q.id)!;
        // (Merge M3, MR1a section 6: answered AS YES, option 1, never only "answered": a yes read as no must fail.)
        if (now.status !== 'answered' || now.answer !== '1' || out.length === 0) wrong.push(`${text}: ${now.status} ${now.answer} ${out.join(' // ')}`);
      }
      expect(wrong).toEqual([]);
    }, 120_000);
  }
});

describe('XR4-3 table 2: 60 yeses taken back apply nothing', () => {
  it('has 60', () => expect(new Set(TAKE_BACKS).size).toBe(60));
  it('split read-back: nothing saved or logged; asked again, or (a clear cancel) let go in its one line', async () => {
    const wrong: string[] = [];
    for (const text of TAKE_BACKS) {
      const w = await person();
      await w.ask('split £48 dinner with jay');
      const before = counts(w.s());
      const out = await w.asks(text);
      const ok = counts(w.s()) === before && !/Split saved|Pay me here|Got it, £48/.test(out.join('\n')) && out.length >= 1
        && (CANCEL.test(text) ? !w.s().flow && /haven't split it/.test(out.join('\n')) : w.s().flow?.type === 'split' && /Shall I save it\?$/.test(out.at(-1) ?? ''));
      if (!ok) wrong.push(`${text}: ${out.join(' // ')}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  it('goal read-back: the goal is not started; asked again, or (a clear cancel) dropped in its one line', async () => {
    const wrong: string[] = [];
    for (const text of TAKE_BACKS) {
      const w = await person();
      await w.ask('save £300 for a bike by march');
      const out = await w.asks(text);
      const ok = !w.s().goals.some((g) => g.name === 'Bike') && !/Bike is on/.test(out.join('\n')) && out.length >= 1
        && (CANCEL.test(text) ? !w.s().flow : w.s().flow?.type === 'goal' && /1 Yes, start it/.test(out.at(-1) ?? ''));
      if (!ok) wrong.push(`${text}: ${out.join(' // ')}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  it('the undo question: nothing removed; a reply every time', async () => {
    const wrong: string[] = [];
    for (const text of TAKE_BACKS) {
      const { w } = await undoAsked();
      const out = await w.asks(text);
      if (!w.s().txns.some((t) => t.amount === -1200) || /Removed/.test(out.join('\n')) || out.length === 0) wrong.push(`${text}: ${out.join(' // ')}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
  for (const [persona, kind] of YES_KINDS) {
    it(`yes/no set-up question (${kind}): not answered, nothing changed, asked again last`, async () => {
      const wrong: string[] = [];
      for (const text of TAKE_BACKS) {
        const { w, q } = await setUpQuestion(persona, kind);
        const before = counts(w.s());
        const out = await w.asks(text);
        const now = w.s().questions.find((x) => x.id === q.id)!;
        // (Merge M3, MR1a finding 11: a clear cancel, "yes cancel", "yes never mind", lets a set-up question go as a bare "cancel" does:
        // skipped in its one line, never answered. Every other take-back keeps it, asked again last.)
        if (CANCEL.test(text)) {
          if (now.status !== 'skipped' || (now as { answer?: unknown }).answer != null || counts(w.s()) !== before || out.length !== 1) wrong.push(`${text}: ${now.status} ${out.join(' // ')}`);
          continue;
        }
        if (now.status !== 'asked' || counts(w.s()) !== before || !(out.at(-1) ?? '').includes(q.prompt.split('\n')[0])) wrong.push(`${text}: ${now.status} ${out.join(' // ')}`);
      }
      expect(wrong).toEqual([]);
    }, 120_000);
  }
});

describe('XR4-4: every take-back on a split read-back gets exactly the replies it should, never silence', () => {
  it.each(['yes cancel', 'yes and cancel', 'ok cancel', 'yeah cancel it', 'yes cancel that'])('"%s": the split is let go in its one line; nothing saved', async (text) => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const before = counts(w.s());
    const out = await w.asks(text);
    expect(out).toEqual(["OK, I haven't split it. Nothing's saved."]);
    expect(counts(w.s())).toBe(before);
    expect(w.s().flow).toBeUndefined();
  });
  it.each(['yes cancel', 'yes and cancel', 'ok cancel'])('goal read-back, "%s": dropped in its one line', async (text) => {
    const w = await person();
    await w.ask('save £300 for a bike by march');
    const out = await w.asks(text);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/dropped Bike|left the Bike goal/);
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(false);
  });
});
