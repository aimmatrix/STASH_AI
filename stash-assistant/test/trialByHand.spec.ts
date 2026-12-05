import { describe, expect, it } from 'vitest';
import { parseTrialSet, setTrialByHand } from '../src/brain/trialByHand';
import { startTrialAtLink } from '../src/brain/trial';
import { intro } from '../src/copy/linking';
import { newUserState } from '../src/store/store';
import type { UserState } from '../src/types';

const NOW = new Date('2026-12-05T00:00:00Z');
const env = { TRIAL_DAYS: '30' };

function person(): UserState {
  const s = newUserState({
    userId: 'u_test', name: 'Saif Test', phone: '+447700900001', personaId: 'bank', tz: 'Europe/London', dailyReminders: false,
    paused: false, consentAt: NOW.toISOString(), joinedAt: NOW.toISOString(), country: 'GB',
    trialEndsAt: new Date(NOW.getTime() + 30 * 86_400_000).toISOString(),
  } as UserState['profile'], []);
  s.outbox.push({ kind: 'intro', text: intro('Saif', undefined, { country: 'GB', env }), delivery: { status: 'held' } } as UserState['outbox'][number]);
  return s;
}

describe('free days set by hand (owner, 5 Dec 2026)', () => {
  it('ends 14 days from now, and linking a bank later never moves it', () => {
    const s = person();
    expect(setTrialByHand(s, 14, NOW, env)).toBe(true);
    expect(s.profile.trialEndsAt).toBe('2026-12-19T00:00:00.000Z');
    expect(startTrialAtLink(s, new Date('2026-12-18T00:00:00Z'))).toBe(false); // without the guard: 18 Dec + 7 > 19 Dec
    expect(s.profile.trialEndsAt).toBe('2026-12-19T00:00:00.000Z');
  });

  it('the held welcome names the 14 days, not TRIAL_DAYS', () => {
    const s = person();
    expect(s.outbox[0].text).toContain('30 days free');
    setTrialByHand(s, 14, NOW, env);
    expect(s.outbox[0].text).toContain('14 days free');
    expect(s.outbox[0].text).not.toContain('30 days');
  });

  it('leaves someone who has paid alone', () => {
    const s = person();
    s.profile.paidAt = NOW.toISOString();
    const before = s.profile.trialEndsAt;
    expect(setTrialByHand(s, 14, NOW, env)).toBe(false);
    expect(s.profile.trialEndsAt).toBe(before);
  });

  it('everyone else still gets their days from the link', () => {
    const s = person();
    s.profile.trialEndsAt = new Date(NOW.getTime() + 7 * 86_400_000).toISOString();
    expect(startTrialAtLink(s, new Date('2026-12-10T00:00:00Z'))).toBe(true);
  });

  it('reads TRIAL_SET and refuses anything odd', () => {
    expect(parseTrialSet('+447700900001=14, +447700900002=14')).toEqual([['+447700900001', 14], ['+447700900002', 14]]);
    expect(() => parseTrialSet('')).toThrow();
    expect(() => parseTrialSet('07700900001=14')).toThrow();
    expect(() => setTrialByHand(person(), 0, NOW, env)).toThrow();
  });
});
