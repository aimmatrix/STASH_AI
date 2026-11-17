// Found while building phase C: rules.ts DETAIL_PHRASE held literal backspace characters (U+0008) where "\b" was meant, so it never
// matched and a card or bank detail named beside an afford question was kept as the item. (homeTurn.ts TIMEISH_RE has the same fault;
// left for its owner: fixing it changes the time-zone replies, test/homeTimeZone.spec.ts.)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectTopic } from '../src/brain/rules';

describe('no backspace characters in the rules', () => {
  it('rules.ts has none', () => {
    expect(readFileSync(join(__dirname, '../src/brain/rules.ts'), 'utf8')).not.toMatch(/\x08/);
  });
  it('a sort code beside an afford question is never the item', () => {
    const t = detectTopic('can I afford a £30 jumper, my sort code is 12 34 56');
    expect(t).toMatchObject({ kind: 'afford', amount: 3000 });
    expect((t as { label?: string }).label).toBeUndefined();
  });
});
