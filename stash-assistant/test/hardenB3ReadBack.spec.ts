// Hardening B3 (DAT-3): a NEW payee's read-back shows the sort code and the last four digits, and says the name is the one the person
// gave and cannot be checked with their bank. A saved payee keeps the short read-back. A sort code that cannot be a UK one (all one digit:
// 00-00-00, 99-99-99, 11-11-11) is refused with the reason, before anything is read back.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, sendJay, world } from './support/sendWorld';
import { sortCodeProblem } from '../src/brain/sendMoneyTurn';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const NEW_BACK = "Send £20 to Jay Smith (sort code 40-47-84, account ending 7729) for dinner? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.";

describe('B3: the new-payee read-back', () => {
  it('shows the sort code and last four, and says the name is unchecked', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    expect(await w.say(DETAILS)).toBe(NEW_BACK);
  });

  it('the holder name typed on its own: the same full read-back', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    expect(await w.say('40-47-84 31927729')).toBe("What name is on Jay's account?");
    expect(await w.say('Jay Smith')).toBe(NEW_BACK);
  });

  it('the thread keeps the nickname and no sort code', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    const kept = w.sent().at(-1)!;
    expect(kept).not.toContain('40-47-84');
    expect(kept).not.toContain('Jay Smith');
  });

  it('a saved payee keeps the short read-back', async () => {
    const w = await world();
    await sendJay(w);
    expect(await w.say('send £5 to Jay')).toBe("Send £5 to Jay Smith (account ending 7729)? Reply YES and I'll send you a link to approve it in your bank.\nTo pay a different account, send me its details instead.");
  });
});

describe('B3: a sort code that cannot be a UK one', () => {
  for (const sort of ['00-00-00', '99-99-99', '11-11-11']) {
    it(`${sort} is refused with the reason; nothing is read back`, async () => {
      const w = await world();
      await w.say('send £20 to Jay');
      const out = await w.say(`${sort} 31927729 Jay Smith`);
      expect(out).toContain(sort);
      expect(out).toMatch(/isn't a real UK sort code/);
      expect(w.s().flow).toMatchObject({ type: 'send_money', awaiting: 'details' });
      // The right one is then taken.
      expect(await w.say(DETAILS)).toMatch(/^Send £20 to Jay Smith \(sort code 40-47-84/);
    });
  }

  it('the check alone', () => {
    expect(sortCodeProblem('404784')).toBeNull();
    expect(sortCodeProblem('000000')).toBe('same_digit');
    expect(sortCodeProblem('999999')).toBe('same_digit');
    expect(sortCodeProblem('12345')).toBe('not_six');
    expect(sortCodeProblem('12a456')).toBe('not_six');
  });
});
