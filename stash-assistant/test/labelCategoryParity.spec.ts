// Fix round 1 (review finding 5): a cleaner spend label must never move a spend to another category, change its amount or its day.
// test/fixtures/labelCorpus.base-6328dd37.json is what the rules read for 220 sentences on the base of feat/ahr-polish (6328dd37,
// before the label rewrite): the 125 rows of sentences.spec.ts SHOULD_LOG, the 40 of ahrPolish.spec.ts, the reviewer's examples and
// 55 of this round's own. Every sentence is read again now and compared.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseRules } from '../src/brain/rules';

interface Row { text: string; type: string; amount?: number; day?: string | null; category?: string | null; label?: string | null }
const BASE: Row[] = JSON.parse(readFileSync(new URL('./fixtures/labelCorpus.base-6328dd37.json', import.meta.url), 'utf8'));

/**
 * The only differences from the base allowed, each an improvement that can be named. (A text the base read as no spend that is now a
 * spend, or the other way, must be listed here too.)
 */
const IMPROVED: Record<string, string> = {
  "can't believe I spent £40 on dinner": 'a report of a spend already made (fix 3): the base read the apostrophe form as a question and logged nothing; now £40, Food',
  'spent £11 on a cinema ticket because i was bored': 'fix round 5 (L7): a cinema ticket is Entertainment, never Transport for its "ticket" (the base had Transport)',
};

describe('label rewrite keeps amount, day and category exactly as the base read them', () => {
  it('the corpus holds at least 150 sentences', () => { expect(BASE.length).toBeGreaterThanOrEqual(150); });
  it.each(BASE.map((r) => [r.text, r] as const))('"%s"', (text, base) => {
    const now = parseRules(text, { today: '2026-11-10' as never });
    const i = now.intent as { type: string; amount?: number; day?: string; category?: string };
    if (IMPROVED[text]) return;
    expect(i.type === 'log_spend', 'is a spend').toBe(base.type === 'log_spend');
    if (base.type !== 'log_spend') return;
    expect(i.amount, 'amount').toBe(base.amount);
    expect(i.day ?? null, 'day').toBe(base.day);
    expect(i.category ?? null, 'category').toBe(base.category);
  });
});

/** The reviewer's sentences and this round's own: amount, day, category AND the label, all asserted. */
const TABLE: [text: string, amount: number, day: string | null, category: string, label: string | undefined][] = [
  ['bought petrol for £50 at shell', 5000, null, 'Transport', 'petrol'],
  ['bought groceries for £45 at aldi', 4500, null, 'Food', 'groceries'],
  ['bought lunch for £8 with jay', 800, null, 'Food', 'lunch'],
  ['got a sandwich for £4 from tesco', 400, null, 'Food', 'sandwich'],
  ['bought a present for £20 for my sister', 2000, null, 'Shopping', 'present'],
  ['got lunch £8 at pret', 800, null, 'Food', 'lunch'],
  ['spent £12. lunch', 1200, null, 'Food', 'lunch'],
  ['i spent £12, it was on lunch', 1200, null, 'Food', 'lunch'],
  ['spent £15. pizza', 1500, null, 'Food', 'pizza'],
  ['paid £25. it was for a haircut', 2500, null, 'Health', 'haircut'],
  ['bought a coffee for £3 from costa', 300, null, 'Food', 'coffee'],
  ['got dinner £25 with sam', 2500, null, 'Food', 'dinner'],
  ['paid £30 for drinks with the team', 3000, null, 'Food', 'drinks'],
  ['bought flowers for £15 for my mum', 1500, null, 'Other', 'flowers'],
  ['spent £40 on food at tesco', 4000, null, 'Food', 'food at tesco'], // (Terra round 2, R6: a known shop straight after the thing is kept)
  ['bought a book for £8 off amazon', 800, null, 'Shopping', 'book'],
  ['spent £22 on a gift for my brother', 2200, null, 'Shopping', 'gift'],
  ['spent £16 on cinema tickets for me and sam', 1600, null, 'Entertainment', 'cinema tickets'],
  ['spent £14 at the cinema with friends', 1400, null, 'Entertainment', 'cinema'],
  ['spent £35 at boots for medicine', 3500, null, 'Health', 'medicine'],
  ['bought a train ticket for £35 to london', 3500, null, 'Transport', 'train ticket'],
  ['lunch with jay £15', 1500, null, 'Food', 'lunch'],
  ['£30 groceries from lidl', 3000, null, 'Food', 'groceries at lidl'],
  ['spent £25 at m&s', 2500, null, 'Other', 'm&s'],
  ['spent £8 on lunch at pret', 800, null, 'Food', 'lunch at pret'],
  ['paid £12, will pay 20 tomorrow', 1200, null, 'Other', undefined],
];
describe('labels name the thing; amount, day and category are the base\'s', () => {
  it.each(TABLE)('"%s" -> %d, %s, %s, %s', (text, amount, day, category, label) => {
    const base = BASE.find((r) => r.text === text);
    const i = parseRules(text, { today: '2026-11-10' as never }).intent as { type: string; amount?: number; day?: string; category?: string; label?: string };
    expect(i.type).toBe('log_spend');
    expect(i.amount).toBe(amount);
    expect(i.day ?? null).toBe(day);
    expect(i.category).toBe(category);
    expect(i.label).toBe(label);
    if (base?.type === 'log_spend') expect(i.category).toBe(base.category); // (never moved from the base)
  });
});

/**
 * Fix round 2 (N6): the LABEL of every corpus row that logs (219), not just the table above. test/fixtures/labelCorpus.labels.json holds
 * what each should be called, read row by row (the thing bought, else the shop; never an interjection, a verb or a pronoun: "ugh",
 * "splurged", "came out", "charged", "they"); null is no label ("that cost me £25").
 */
const LABELS: Record<string, string | null> = JSON.parse(readFileSync(new URL('./fixtures/labelCorpus.labels.json', import.meta.url), 'utf8'));
describe('every corpus spend has its label', () => {
  it('covers every corpus row that logs', () => {
    expect(Object.keys(LABELS).length).toBe(BASE.filter((r) => r.type === 'log_spend').length);
  });
  it.each(Object.entries(LABELS))('"%s" -> %s', (text, label) => {
    const i = parseRules(text, { today: '2026-11-10' as never }).intent as { type: string; label?: string };
    expect(i.type).toBe('log_spend');
    expect(i.label ?? null).toBe(label);
    expect(label ?? '').not.toMatch(/^(?:ugh|omg|oops|splurged|charged|came out|they charged|cash spend)\b/);
  });
});

/**
 * Fix round 3 (N6 labels): a filler, interjection, qualifier, negative or misspelt spending word is never the label; with one before the
 * amount, the thing named after it wins ("almost £50 on groceries" -> groceries, never "almost").
 */
const ROUND3: [text: string, amount: number, label: string | undefined][] = [
  ['wasted £30 on a gym class', 3000, 'gym class'],
  ['wasted £15 on a takeaway', 1500, 'takeaway'],
  ['spnt £15 on lunch', 1500, 'lunch'],
  ['spet £9 on a sandwich', 900, 'sandwich'],
  ['payed £12 for parking', 1200, 'parking'],
  ['bruh £35 on a haircut', 3500, 'haircut'],
  ['oh well £20 on wine', 2000, 'wine'],
  ['no regrets £30 on shoes', 3000, 'shoes'],
  ['spent £20 not £30 on the taxi', 2000, 'taxi'],
  ['almost £50 on groceries', 5000, 'groceries'],
  ['nearly £30 on petrol', 3000, 'petrol'],
  ['nearly £30 in the end', 3000, undefined],
  ["I'd spent £40 on dinner before I noticed", 4000, 'dinner'],
  ['id paid £15 for the parking already', 1500, 'parking'],
  ["didn't think I'd spend £40 but did", 4000, undefined],
  ['spent like £20 on snacks lol', 2000, 'snacks'],
  ['£12 lunch w/ jay', 1200, 'lunch'],
  ['£15 for the gym this month', 1500, 'gym'],
];
describe('fix round 3 (N6): never a filler for the label', () => {
  it.each(ROUND3)('"%s" -> %d, %s', (text, amount, label) => {
    const i = parseRules(text, { today: '2026-11-10' as never }).intent as { type: string; amount?: number; label?: string };
    expect(i.type).toBe('log_spend');
    expect(i.amount).toBe(amount);
    expect(i.label).toBe(label);
    expect(label ?? '').not.toMatch(/^(?:wasted|spnt|bruh|oh well|not|almost|nearly|no regrets|didn't think|end)\b/);
  });
});
