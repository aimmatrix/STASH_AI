// Owner, 3 Dec 2026: team testers get a month free (TRIAL_DAYS=30 on the demo), and the welcome says bank transfers are not ready yet
// while UK links only read (the beta).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { intro, SEND_BETA_BULLET, trialDays } from '../src/copy/linking';
import { SEND_NOT_YET } from '../src/copy/sendMoney';
import { startTrialAtLink } from '../src/brain/trial';
import { newUserState } from '../src/store/store';

const CORE = { CORE_THREE_ENABLED: '1', REQUESTS_ENABLED: '1', GROUP_REQUEST_ENABLED: '1', SEND_MONEY_ENABLED: '1' };

afterEach(() => vi.unstubAllEnvs());

describe('TRIAL_DAYS', () => {
  it('a whole number from 1 to 90; anything else is the usual 7', () => {
    expect(trialDays({})).toBe(7);
    expect(trialDays({ TRIAL_DAYS: '30' })).toBe(30);
    expect(trialDays({ TRIAL_DAYS: ' 30 ' })).toBe(30);
    for (const bad of ['', '0', '-3', '91', '365', '7.5', 'a month', '30d']) expect(trialDays({ TRIAL_DAYS: bad }), bad).toBe(7);
  });

  it('the welcome names the month', () => {
    expect(intro('Tolu', undefined, { country: 'GB', env: { ...CORE, TRIAL_DAYS: '30' } })).toContain('You get 30 days free, no card needed');
    expect(intro('Tolu', undefined, { country: 'GB', env: CORE })).toContain('You get 7 days free, no card needed');
  });

  it('the free days run 30 days from the bank link', () => {
    vi.stubEnv('TRIAL_DAYS', '30');
    const s = newUserState({
      userId: 'u_t', name: 'Tolu', phone: '+447700900123', personaId: 'bank', tz: 'Europe/London', dailyReminders: false, paused: false,
      consentAt: '2026-12-03T20:00:00.000Z', joinedAt: '2026-12-03T20:00:00.000Z', trialEndsAt: '2026-12-10T20:00:00.000Z',
    }, []);
    expect(startTrialAtLink(s, new Date('2026-12-04T09:00:00.000Z'))).toBe(true);
    expect(s.profile.trialEndsAt).toBe('2027-01-03T09:00:00.000Z');
  });
});

describe('bank transfers in the beta', () => {
  it('UK links that only read: the welcome says transfers are not ready yet, instead of offering them', () => {
    const text = intro('Tolu', undefined, { country: 'GB', env: { ...CORE, BANK_PROVIDER_GB: 'fena' } });
    expect(text).toContain(`• ${SEND_BETA_BULLET}`);
    expect(text).not.toContain('Send money:');
  });

  it('links that can pay: the usual send line, no beta line; sending switched off: neither', () => {
    const can = intro('Tolu', undefined, { country: 'GB', env: { ...CORE, BANK_PROVIDER_GB: 'plaid' } });
    expect(can).toContain('Send money');
    expect(can).not.toContain(SEND_BETA_BULLET);
    const off = intro('Tolu', undefined, { country: 'GB', env: { ...CORE, SEND_MONEY_ENABLED: '', BANK_PROVIDER_GB: 'fena' } });
    expect(off).not.toContain(SEND_BETA_BULLET);
  });

  it('asking to send money in the beta says why', () => {
    expect(SEND_NOT_YET).toMatch(/^Stash is in beta, so I can't send money from your bank yet\./);
  });
});
