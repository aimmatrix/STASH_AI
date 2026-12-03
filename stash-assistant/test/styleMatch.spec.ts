// Owner request, 3 Dec 2026 (STYLE_MATCH_ENABLED=1): "adapt to the person's style". A model-written reply follows how the person
// texts, read by rules from their own recent texts, when they have set no tone themselves. Two fixed values only (casual, formal);
// nothing they typed is kept or sent as an instruction; what they ask for always wins; "normal tone" turns it off for them.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, refresh } from '../src/brain/context';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { styleMatchOn } from '../src/features';
import { leanOf, matchedTone, matchedToneFor, STYLE_MATCH_MIN_TEXTS, TONE_MEANS } from '../src/brain/styleMatch';
import { applyStyleChange, readStylePref, type StyleChange } from '../src/brain/replyStyle';
import type { Deps, InboundMessage, UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const CASUAL = ['hey can u tell me how much ive got left', 'whats my balance rn', 'gonna go out tonight lol', 'send jay 20 quid pls', 'nah thats fine thx mate', 'how am i doing this week'];
const FORMAL = ['Could you tell me how much I have left this week?', 'What is my balance, please?', 'Please send £20 to Jay.', 'Thank you, that is helpful.', 'How much did I spend in November?', 'Can you show me my upcoming bills?'];

describe('the switch', () => {
  it('is on only for exactly "1"', () => {
    expect(styleMatchOn({})).toBe(false);
    for (const v of ['0', 'true', '', ' 1', 'yes']) expect(styleMatchOn({ STYLE_MATCH_ENABLED: v }), JSON.stringify(v)).toBe(false);
    expect(styleMatchOn({ STYLE_MATCH_ENABLED: '1' })).toBe(true);
  });
});

describe('how one text leans', () => {
  it('relaxed: lower case with no full stop, text-speak, or an emoji', () => {
    for (const t of CASUAL) expect(leanOf(t), t).toBe('casual');
    expect(leanOf('Thanks for that 🙏 really helpful')).toBe('casual');
    expect(leanOf('Yeah that works for me')).toBe('casual');
  });

  it('tidy: a capital and a full stop, question mark or a "please"', () => {
    for (const t of FORMAL) expect(leanOf(t), t).toBe('formal');
  });

  it('neither: a phone capitalises the first letter by itself, so a capital alone says nothing', () => {
    expect(leanOf('How much have I got left')).toBeNull();
    expect(leanOf('Can i afford a new jacket?')).toBeNull();
  });
});

describe('how they text, from their recent texts', () => {
  it('too few texts worth reading: nothing is said about them', () => {
    expect(matchedTone(CASUAL.slice(0, STYLE_MATCH_MIN_TEXTS - 1))).toBeNull();
    // "yes", "2", a pasted link and bank details are not read for style.
    expect(matchedTone([...CASUAL.slice(0, 4), 'yes', '2', 'no', 'https://example.com/a-long-link-here ok', '12-34-56 12345678 jay smith'])).toBeNull();
  });

  it('mostly relaxed is casual, mostly tidy is formal, mixed is neither', () => {
    expect(matchedTone(CASUAL)).toBe('casual');
    expect(matchedTone(FORMAL)).toBe('formal');
    expect(matchedTone([...CASUAL.slice(0, 3), ...FORMAL.slice(0, 3)])).toBeNull();
  });

  it('follows a change: only the latest texts count', () => {
    const now = [...FORMAL, ...FORMAL, ...CASUAL, ...CASUAL];
    expect(matchedTone(now)).toBe('casual');
  });
});

// ---------------------------------------------------------------------------

async function person(texts: string[]) {
  const store = createStore();
  const clock = createClock('2026-11-13T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked = await createDemoBank(() => new Date('2026-11-13T09:00:00Z')).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
  await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
  const state = store.require(userId);
  for (const [i, text] of texts.entries()) state.inbox.push({ id: `m${i}`, userId, text, at: '2026-11-13T09:00:00.000Z', channel: 'simulator' } as InboundMessage);
  const style = (s: UserState = store.require(userId)) => (buildChatContext(s, refresh(s, clock.now())).ai?.style ?? {}) as Record<string, unknown>;
  return { deps, userId, state: () => store.require(userId), style, reply: (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' }) };
}

describe('what a model is told', () => {
  it('with the switch off nothing is read from their texts', async () => {
    const w = await person(CASUAL);
    expect(w.style().tone).toBeUndefined();
  });

  it('on: the tone follows how they text, as one of the two fixed values', async () => {
    vi.stubEnv('STYLE_MATCH_ENABLED', '1');
    expect((await person(CASUAL)).style().tone).toBe('casual');
    expect((await person(FORMAL)).style().tone).toBe('formal');
    expect((await person(CASUAL.slice(0, 2))).style().tone).toBeUndefined();
  });

  it('nothing they typed is in what the model is told, and nothing is saved', async () => {
    vi.stubEnv('STYLE_MATCH_ENABLED', '1');
    const w = await person(CASUAL);
    expect(Object.keys(w.style()).sort()).toEqual(['length', 'tone', 'toneMeans']);
    expect(w.state().replyStyle).toBeUndefined();
  });

  // Live, 3 Dec 2026: with only the word "casual", a relaxed text still got "It is common to find spending rises on weekends.".
  it('the tone goes with what it means, in fixed words written in the code', async () => {
    vi.stubEnv('STYLE_MATCH_ENABLED', '1');
    const casual = await person(CASUAL);
    expect(casual.style().toneMeans).toBe(TONE_MEANS.casual);
    expect(TONE_MEANS.casual).toContain('the way a friend texts back');
    expect(TONE_MEANS.casual).toContain('No slang or text-speak of your own');
    expect((await person(FORMAL)).style().toneMeans).toBe(TONE_MEANS.formal);
    // A tone they asked for is explained the same way; no tone, nothing.
    applyStyleChange(casual.state(), { set: { tone: 'blunt' }, clear: [] }, new Date('2026-11-13T09:00:00Z'));
    expect([casual.style().tone, casual.style().toneMeans]).toEqual(['blunt', TONE_MEANS.blunt]);
    expect((await person(CASUAL.slice(0, 2))).style().toneMeans).toBeUndefined();
    // Every tone has its words, and none of them is long (it rides with every reply for that person).
    expect(Object.keys(TONE_MEANS).sort()).toEqual(['blunt', 'casual', 'formal', 'gentle']);
    for (const words of Object.values(TONE_MEANS)) expect(words.length).toBeLessThan(260);
  });

  it('the switch off: a tone they asked for is sent as before, with nothing added', async () => {
    const w = await person(CASUAL);
    applyStyleChange(w.state(), { set: { tone: 'gentle' }, clear: [] }, new Date('2026-11-13T09:00:00Z'));
    expect(w.style()).toEqual({ length: 'normal', tone: 'gentle' });
  });

  it('what they asked for wins', async () => {
    vi.stubEnv('STYLE_MATCH_ENABLED', '1');
    const w = await person(CASUAL);
    applyStyleChange(w.state(), { set: { tone: 'formal' }, clear: [] }, new Date('2026-11-13T09:00:00Z'));
    expect(w.style().tone).toBe('formal');
  });

  it('"normal tone" turns matching off for them, and it stays off', async () => {
    vi.stubEnv('STYLE_MATCH_ENABLED', '1');
    const w = await person(CASUAL);
    expect(w.style().tone).toBe('casual');
    const read = readStylePref('normal tone', {});
    expect(read).toMatchObject({ change: { clear: ['tone'] } });
    applyStyleChange(w.state(), (read as { change: StyleChange }).change, new Date('2026-11-13T09:00:00Z'));
    expect(w.state().flags.styleMatchOff).toBe(true);
    expect(matchedToneFor(w.state())).toBeNull();
    expect(w.style().tone).toBeUndefined();
  });
});
