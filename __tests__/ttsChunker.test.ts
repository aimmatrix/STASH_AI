import { splitIntoSpeakableChunks } from '../lib/voice/ttsChunker';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('splitIntoSpeakableChunks — invariants', () => {
  const samples = [
    '',
    '   ',
    '...?!',
    'Hello.',
    'You have £50.00 left this week. Rent is due Friday.',
    'Right now you can safely spend about ninety pounds this week. Your rent is due on Friday though. After that you will have a tighter ten days. Want me to set a soft cap for you?',
    'Try a few, e.g. Netflix and Spotify, then cancel one. That frees up £25.99 a month.',
    '1. Open Profile 2. Tap Currency 3. Pick your code. Done.',
    'Your savings rate is 3.5% which beats the U.K. average of about 1.2% right now.',
  ];

  it('never drops or duplicates words (join reproduces normalized text)', () => {
    // Content-less inputs correctly yield [] (covered separately); for any input
    // that has real content, the chunks must reproduce the normalized text.
    for (const s of samples) {
      if (!/[\p{L}\p{N}]/u.test(s)) continue;
      const chunks = splitIntoSpeakableChunks(s);
      expect(chunks.join(' ')).toBe(norm(s));
    }
  });

  it('never emits an empty or punctuation-only chunk', () => {
    for (const s of samples) {
      for (const c of splitIntoSpeakableChunks(s)) {
        expect(c.trim().length).toBeGreaterThan(0);
        expect(/[\p{L}\p{N}]/u.test(c)).toBe(true);
      }
    }
  });

  it('keeps every chunk within maxChars (except an unavoidable single long word)', () => {
    const maxChars = 80;
    for (const s of samples) {
      for (const c of splitIntoSpeakableChunks(s, { maxChars, firstChunkMaxChars: 60 })) {
        if (c.includes(' ')) expect(c.length).toBeLessThanOrEqual(maxChars);
      }
    }
  });

  it('is idempotent: re-splitting the joined chunks yields the same chunks', () => {
    for (const s of samples) {
      const chunks = splitIntoSpeakableChunks(s);
      const again = splitIntoSpeakableChunks(chunks.join(' '));
      expect(again).toEqual(chunks);
    }
  });
});

describe('splitIntoSpeakableChunks — behaviour', () => {
  it('returns [] for empty / whitespace / punctuation-only input', () => {
    expect(splitIntoSpeakableChunks('')).toEqual([]);
    expect(splitIntoSpeakableChunks('    ')).toEqual([]);
    expect(splitIntoSpeakableChunks('...?!')).toEqual([]);
  });

  it('returns a single chunk for one short sentence', () => {
    expect(splitIntoSpeakableChunks('Hello there.')).toEqual(['Hello there.']);
  });

  it('does not split inside currency amounts', () => {
    const chunks = splitIntoSpeakableChunks('You have £50.00 left. Spend wisely now please.');
    expect(chunks.some((c) => c.includes('£50.00'))).toBe(true);
    // The "50.00" period must not have created a chunk boundary.
    expect(chunks.every((c) => !/£50\.$/.test(c))).toBe(true);
  });

  it('does not split inside decimals / percentages', () => {
    const chunks = splitIntoSpeakableChunks('Your rate is 3.5% this year overall and is climbing.');
    expect(chunks.join(' ')).toContain('3.5%');
    expect(chunks.every((c) => !/\d\.$/.test(c))).toBe(true);
  });

  it('does not treat common abbreviations as sentence ends', () => {
    const chunks = splitIntoSpeakableChunks('Cut one, e.g. Netflix, to save money this month for sure.');
    // No chunk should END on the abbreviation period.
    expect(chunks.every((c) => !/\be\.g\.$/.test(c))).toBe(true);
    expect(chunks.every((c) => !/\bi\.e\.$/.test(c))).toBe(true);
  });

  it('handles U.K. / U.S. initialisms without splitting', () => {
    const chunks = splitIntoSpeakableChunks('The U.K. rate beats the U.S. one this quarter by a wide margin.');
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain('U.K.');
    expect(chunks[0]).toContain('U.S.');
  });

  it('keeps the first chunk to a single sentence for fast first audio', () => {
    const first = 'Right now you can safely spend about ninety pounds this week.';
    const text = `${first} Your rent is due on Friday though. After that things tighten up a lot.`;
    const chunks = splitIntoSpeakableChunks(text);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]).toBe(first);
  });

  it('merges a tiny opener into the next sentence rather than speaking it alone', () => {
    const chunks = splitIntoSpeakableChunks('Sure. Here is the honest answer about your spending this week.');
    expect(chunks[0].startsWith('Sure.')).toBe(true);
    expect(chunks[0].length).toBeGreaterThan('Sure.'.length);
  });

  it('splits a very long single sentence on clause boundaries within the cap', () => {
    const long =
      'You could trim your subscriptions, cancel the gym you never use, switch to a cheaper phone plan, ' +
      'cook at home more often during the week, and move the leftover money straight into your emergency pot every payday.';
    const chunks = splitIntoSpeakableChunks(long, { maxChars: 70, firstChunkMaxChars: 70 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      if (c.includes(' ')) expect(c.length).toBeLessThanOrEqual(70);
    }
    expect(chunks.join(' ')).toBe(norm(long));
  });

  it('keeps a numbered list together rather than fragmenting on each number', () => {
    const chunks = splitIntoSpeakableChunks('Do this: 1. Open Profile 2. Tap Currency 3. Pick GBP.');
    // The list markers must not each become their own chunk-ending period.
    expect(chunks.every((c) => !/\b[123]\.$/.test(c))).toBe(true);
    expect(chunks.join(' ')).toContain('1. Open Profile 2. Tap Currency 3. Pick GBP.');
  });

  it('collapses newlines into spoken spaces', () => {
    const chunks = splitIntoSpeakableChunks('First line here is fine.\n\nSecond line follows on after it.');
    expect(chunks.join(' ')).toBe('First line here is fine. Second line follows on after it.');
    expect(chunks.every((c) => !c.includes('\n'))).toBe(true);
  });
});
