import { describe, expect, it, vi } from 'vitest';
import { mayBeShopping, needsOpenAnswer, openChatOn, parseShopReading, shopSentence } from '../src/brain/openChat';

describe('open chat (OPEN_CHAT_ENABLED)', () => {
  it('is off unless exactly 1', () => {
    expect(openChatOn({})).toBe(false);
    expect(openChatOn({ OPEN_CHAT_ENABLED: 'true' })).toBe(false);
    expect(openChatOn({ OPEN_CHAT_ENABLED: '1' })).toBe(true);
  });

  it('reads a shopping request with a range, taking only figures the person typed', () => {
    const raw = 'Can you show me watches from £200-£300 I’m looking to get a gift next month';
    const r = parseShopReading(raw, { shop: true, item: "men's watch", min: 200, max: 300 });
    expect(r).toEqual({ item: "men's watch", min: 200, max: 300 });
    expect(shopSentence(r!, '£')).toBe("find me men's watch between £200 and £300");
    // A figure the model made up is refused, so is a reversed range and a long item.
    expect(parseShopReading(raw, { shop: true, item: 'watch', min: 150, max: 300 })).toBeNull();
    expect(parseShopReading(raw, { shop: true, item: 'watch', min: 300, max: 200 })).toBeNull();
    expect(parseShopReading(raw, { shop: true, item: 'a very long watch name with many words', min: null, max: null })).toBeNull();
    expect(parseShopReading(raw, { shop: false, item: 'watch' })).toBeNull();
    expect(shopSentence({ item: 'headphones', min: null, max: 100 }, '£')).toBe('find me headphones under £100');
  });

  it('sends specific questions past the fixed status lines, not the plain ones', () => {
    for (const t of ['how much did I spend on food last week', 'when do I get paid', 'what is my rent', 'how much did I spend at nandos', 'what did I spend yesterday']) {
      expect(needsOpenAnswer(t), t).toBe(true);
    }
    for (const t of ['what can I spend today', 'how am I doing', 'what bills are coming up']) expect(needsOpenAnswer(t), t).toBe(false);
    expect(mayBeShopping('show me watches')).toBe(true);
  });
});

describe('asParagraphs', () => {
  it('breaks a long reply into short paragraphs without cutting a shop name or a price', async () => {
    const { asParagraphs } = await import('../src/brain/openChat');
    const out = asParagraphs('Your biggest spend last month was £39.80 at ASOS.COM on Sun 8 Nov. The month before it was rent at £850. Anything else?');
    expect(out).toBe('Your biggest spend last month was £39.80 at ASOS.COM on Sun 8 Nov.\n\nThe month before it was rent at £850. Anything else?');
    expect(asParagraphs('Short one. Fine.')).toBe('Short one. Fine.');
  });
});

describe('comparisonReply', () => {
  it('answers more/less questions from the engine totals, with the right yes or no', async () => {
    const { comparisonReply } = await import('../src/brain/openChat');
    const f = { prompt: {}, figures: [], dates: [], counts: [], compare: { month: [38300, 43400] as [number, number], week: [13300, 20500] as [number, number], monthByCat: { Shopping: [9900, 4600] as [number, number] }, weekByCat: { Food: [3100, 5400] as [number, number] } }, billsByMonth: { December: [{ what: 'Rent', amount: '£850', due: 'Tue 1 Dec' }, { what: 'Netflix', amount: '£13', due: 'Sun 20 Dec' }] }, searchResults: [{ item: "adidas Men's Run 80S Trainers", price: '£35', shop: 'Sports Direct', delivery: 'plus delivery' }] };
    expect(comparisonReply('is food worse than last week', f)).toMatch(/^No, £31 on food this week so far/);
    const { billsMonthReply, cheapestReply } = await import('../src/brain/openChat');
    expect(billsMonthReply('what bills are due in december', f, '2026-11-15')).toBe('Due in December:\nTue 1 Dec: Rent £850\nSun 20 Dec: Netflix £13');
    expect(cheapestReply('which of those is cheapest?', f)).toBe("The cheapest is adidas Men's Run 80S Trainers at £35 from Sports Direct, plus delivery.");
    expect(cheapestReply('what is the cheapest bank', { ...f, searchResults: [] })).toBeNull();
    expect(comparisonReply('am I spending more than last month', f)).toMatch(/^No, £383 .* £51 less than the same days last month \(£434\)/);
    expect(comparisonReply('am I doing better than last week', f)).toMatch(/^Yes, £133 .* £72 less/);
    expect(comparisonReply('is shopping more than usual', f)).toMatch(/^Yes, £99 on shopping/);
    expect(comparisonReply('what can I spend today', f)).toBeNull();
  });
});

describe('Terra round 7: "what did I spend today" lists items, and a payment to a person by their name', () => {
  // (Lunch Flow review, 2 Dec 2026: a person is named to the person themselves, "£50 to J Smith"; the name is masked in everything a
  // model is sent, test/lunchflowReview.spec.ts. PEOPLE_NAMES_OFF=1 brings "Bank transfer" back.)
  it('lists every spend today by name, and a payment to a person as "to J Smith" (never "someone")', async () => {
    const { spendListReply } = await import('../src/brain/openChat');
    const today = '2026-11-15';
    const txns = [
      { id: 'a', date: today, amount: -420, description: 'PRET A MANGER', type: 'card', account: 'x' },
      { id: 'b', date: today, amount: -5000, description: 'J SMITH', counterparty: 'J SMITH', type: 'faster_payment', account: 'x' },
    ];
    const snap = { today, plan: { weekStart: '2026-11-09' }, analysis: { txns }, day: { spentBeforeToday: 0, spentToday: 420 } } as never;
    const out = spendListReply('what did I spend today', { txns } as never, snap)!;
    // Owner, 15 Nov 2026: the list total and the budget figure are explained side by side.
    // (Terra, 16 Nov 2026: the header is the exact sum of the lines, £50 + £4.20; it read "£54" before.)
    expect(out).toMatch(/^£54\.20 spent today\. £4\.20 of it counts towards today's amount; the rest is bills and other payments that don't\./);
    expect(out).toContain('£50 to J Smith');
    expect(out).not.toMatch(/Bank transfer|someone/);
    vi.stubEnv('PEOPLE_NAMES_OFF', '1');
    const off = spendListReply('what did I spend today', { txns } as never, snap)!;
    vi.unstubAllEnvs();
    expect(off).toContain('£50 Bank transfer');
    expect(off).not.toMatch(/SMITH|Smith|someone/);
  });
});

describe('owner 15 Nov: shop names that are web addresses', () => {
  it('drops the .com / .co.uk ending so Messages shows no link preview', async () => {
    const { spendListReply } = await import('../src/brain/openChat');
    const today = '2026-11-15';
    const txns = [{ id: 'g', date: today, amount: -1200, description: 'GUMTREE.COM', type: 'card', account: 'x' }];
    const snap = { today, plan: { weekStart: '2026-11-09' }, analysis: { txns }, day: { spentBeforeToday: 0, spentToday: 1200 } } as never;
    const out = spendListReply('what did I spend today', { txns } as never, snap)!;
    expect(out).toMatch(/£12 GUMTREE$/m);
    expect(out).not.toMatch(/\.COM/i);
  });
});

describe('owner 16 Nov: with two banks, each spend line names its bank', () => {
  const today = '2026-11-15';
  const txns = [
    { id: 'p', date: today, amount: -1200, description: 'TESCO', type: 'card', account: 'a1', bankId: 'b2' },
    { id: 'm', date: today, amount: -420, description: 'PRET A MANGER', type: 'card', account: 'm1' },
    { id: 'c', date: today, amount: -300, description: 'coffee', type: 'cash_manual' },
  ];
  const snap = { today, plan: { weekStart: '2026-11-09' }, analysis: { txns }, day: { spentBeforeToday: 0, spentToday: 1920 } } as never;
  const bank = { id: 'b1', provider: 'truelayer', institution: 'Monzo', accounts: [], ownNames: [], status: 'ok' };
  const more = { id: 'b2', provider: 'plaid', institution: 'Royal Bank of Plaid', accounts: [], ownNames: [], status: 'ok' };

  it('names the bank on each bank line; an untagged payment is the first bank\'s; cash gets none', async () => {
    const { spendListReply } = await import('../src/brain/openChat');
    const out = spendListReply('what did I spend today', { txns, bank, moreBanks: [more] } as never, snap)!;
    expect(out).toMatch(/£12 TESCO \(Royal Bank of Plaid\)$/m);
    expect(out).toMatch(/£4\.20 PRET A MANGER \(Monzo\)$/m);
    expect(out).toMatch(/£3 COFFEE$/m);
  });

  it('with one bank the list is exactly as before', async () => {
    const { spendListReply } = await import('../src/brain/openChat');
    const one = spendListReply('what did I spend today', { txns, bank } as never, snap)!;
    expect(one).not.toMatch(/\(Monzo\)|\(Royal Bank of Plaid\)/);
  });
});
