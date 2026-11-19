// Live findings L5 (19 Nov 2026, real iMessage): "i need a birthday present for my mum, about 25 quid" got "What should I look for? Try
// "find me running shoes under £60"". The model's shop reading was right ("birthday present", max 25); the search contract rightly finds
// no product in it (a gift or a person is no item). Now that one case asks ONE useful question, and the answer is searched as gift ideas
// at the limit they typed.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { followUpFind, giftQuestion, readFindSentence } from '../src/brain/findTurn';
import type { UserState } from '../src/types';

const NOW = new Date('2026-11-19T12:00:00Z');
const bare = (): UserState => ({ outbox: [] } as unknown as UserState);

describe('the gift question', () => {
  it('asks what they like, with the pronoun and the limit; nothing for a text that names no gift', () => {
    const s = bare();
    expect(giftQuestion(s, 'i need a birthday present for my mum, about 25 quid', NOW)).toBe("What sort of thing does she like? I'll look for gift ideas around £25.");
    expect(s.findFollow).toMatchObject({ gift: { limit: '£25' } });
    expect(giftQuestion(bare(), 'find me a christmas present for my dad', NOW)).toBe("What sort of thing does he like? I'll look for gift ideas.");
    expect(giftQuestion(bare(), 'gift for a friend under £40', NOW, '£40')).toBe("What sort of thing do they like? I'll look for gift ideas around £40.");
    expect(giftQuestion(bare(), 'find me running shoes', NOW)).toBeNull();
  });

  it('their answer is searched as "<that> gifts" at the same limit, only straight after the question', () => {
    const s = bare();
    const q = giftQuestion(s, 'i need a birthday present for my mum, about 25 quid', NOW)!;
    (s.outbox as unknown[]).push({ kind: 'reply', text: q });
    const later = new Date(NOW.getTime() + 60_000);
    expect(followUpFind(s, 'she likes gardening', later)).toBe('find gardening gifts up to £25');
    expect(followUpFind(s, "she's into baking", later)).toBe('find baking gifts up to £25');
    expect(followUpFind(s, 'gardening', later)).toBe('find gardening gifts up to £25');
    for (const t of ['how much is left this week', 'never mind', 'idk', 'what did i spend today?']) expect(followUpFind(s, t, later), t).toBeNull();
    const read = readFindSentence('find gardening gifts up to £25', { names: [], country: 'GB', currency: 'GBP' });
    expect(read).toMatchObject({ kind: 'search', request: { query: 'gardening gifts', priceMax: { minor: 2500 } } });
    (s.outbox as unknown[]).push({ kind: 'reply', text: 'Something else.' });
    expect(followUpFind(s, 'gardening', later)).toBeNull(); // (only straight after the question)
  });

  it('in the chat: the model reads a shop ask, the code asks the one question, never "running shoes"', async () => {
    const llm = new FakeLlm({ classify: null, reply: null, structured: { shop: true, item: 'birthday present', min: null, max: 25 } });
    const w = await chat({ switches: [...DEMO_SWITCHES, 'SEARCH_ENABLED'], llm });
    const [out] = await w.say('i need a birthday present for my mum, about 25 quid');
    expect(out).toBe("What sort of thing does she like? I'll look for gift ideas around £25.");
    expect(w.s().findFollow).toMatchObject({ gift: { limit: '£25' } });
  });
});
