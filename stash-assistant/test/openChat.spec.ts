import { describe, expect, it } from 'vitest';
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
    const f = { prompt: {}, figures: [], dates: [], counts: [], compare: { month: [38300, 43400] as [number, number], week: [13300, 20500] as [number, number], monthByCat: { Shopping: [9900, 4600] as [number, number] } } };
    expect(comparisonReply('am I spending more than last month', f)).toMatch(/^No, £383 .* £51 less than the same days last month \(£434\)/);
    expect(comparisonReply('am I doing better than last week', f)).toMatch(/^Yes, £133 .* £72 less/);
    expect(comparisonReply('is shopping more than usual', f)).toMatch(/^Yes, £99 on shopping/);
    expect(comparisonReply('what can I spend today', f)).toBeNull();
  });
});
