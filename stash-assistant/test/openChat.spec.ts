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
