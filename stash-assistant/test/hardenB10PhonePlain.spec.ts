// Hardening B10 (DAT-10, DAT-8). A number typed with the national 0 after the country code ("+44 (0)7700 900123") is the same number as
// the sender's "+447700900123", in sign-up, the store and the founders list. A vault value stored "plain." (simulator, no key) is never
// read once a key is set.
import { describe, expect, it } from 'vitest';
import { normalisePhone } from '../src/store/store';
import { signupPhone } from '../src/server/routes';
import { founderPhone } from '../src/billing/founders';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { TEST_KEY } from './support/fakeBank';

describe('B10 / DAT-10: the national 0 after a country code', () => {
  it('normalisePhone', () => {
    for (const raw of ['+44 (0)7700 900123', '+44 0 7700 900123', '+44(0)7700900123', '0044 (0)7700 900123', '+447700 900123', '07700 900123']) {
      expect(normalisePhone(raw), raw).toBe('+447700900123');
    }
    expect(normalisePhone('+234 (0)803 123 4567')).toBe('+2348031234567');
    // Countries where the 0 is part of the number (Italy) are left alone.
    expect(normalisePhone('+39 06 1234 5678')).toBe('+390612345678');
  });

  it('signupPhone', () => {
    expect(signupPhone('+44 (0)7700 900123', 'GB')).toBe('+447700900123');
    expect(signupPhone('+44 07700 900123', 'GB')).toBe('+447700900123');
    expect(signupPhone('07700 900123', 'GB')).toBe('+447700900123');
    expect(signupPhone('+234 (0)803 123 4567', 'NG')).toBe('+2348031234567');
  });

  it('the founders list matches the sender either way', () => {
    expect(founderPhone('+44 (0)7700 900123')).toBe('+447700900123');
  });
});

describe('B10 / DAT-8: a plain. value once a key is set', () => {
  it('is refused, in the simulator too; without a key the simulator still reads it', () => {
    const plainVault = createVault({ SIMULATOR: '1' });
    const stored = plainVault.seal('refresh-token-1', 'u1');
    expect(stored.startsWith('plain.')).toBe(true);
    expect(plainVault.open(stored, 'u1')).toBe('refresh-token-1');
    const keyed = createVault({ SIMULATOR: '1', [KEY_ENV]: TEST_KEY });
    expect(() => keyed.open(stored, 'u1')).toThrow(/plain/i);
  });
});
