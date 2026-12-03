// Owner, 3 Dec 2026: a welcome written before TRIAL_DAYS=30 and the beta line, still held for the first text, is written again.
import { describe, expect, it } from 'vitest';
import { refreshHeldIntro } from '../src/brain/heldIntro';
import { intro, SEND_BETA_BULLET } from '../src/copy/linking';
import { newUserState } from '../src/store/store';
import type { OutboundMessage, UserState } from '../src/types';

const OLD_ENV = { CORE_THREE_ENABLED: '1', REQUESTS_ENABLED: '1', GROUP_REQUEST_ENABLED: '1', SEND_MONEY_ENABLED: '1', BANK_PROVIDER_GB: 'fena' };
const NEW_ENV = { ...OLD_ENV, TRIAL_DAYS: '30' };

function person(text: string, status: 'held' | undefined, extra: Partial<UserState['profile']> = {}): UserState {
  const s = newUserState({
    userId: 'u_h', name: 'Abba Usman', phone: '+2348033140036', personaId: 'bank', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: '2026-12-03T20:20:00.000Z', joinedAt: '2026-12-03T20:20:00.000Z', country: 'GB', ...extra,
  }, []);
  const msg: OutboundMessage = { id: 'o1', userId: 'u_h', kind: 'intro', text, at: '2026-12-03T20:20:00.000Z', delivery: { channel: 'whatsapp', ok: false, ...(status ? { status } : {}) } };
  s.outbox.push(msg, { ...msg, id: 'o2', kind: 'link', text: 'Let\'s link your bank: https://x/link/abc' });
  return s;
}

describe('refreshHeldIntro', () => {
  it('a held welcome gets today\'s words: 30 days and the beta line; the held link is left alone', () => {
    const old = intro('Abba', undefined, { country: 'GB', env: { ...OLD_ENV, SEND_MONEY_ENABLED: '' } });
    expect(old).toContain('7 days free');
    const s = person(old, 'held');
    expect(refreshHeldIntro(s, NEW_ENV)).toBe(1);
    expect(s.outbox[0].text).toBe(intro('Abba', undefined, { country: 'GB', env: NEW_ENV }));
    expect(s.outbox[0].text).toContain('30 days free');
    expect(s.outbox[0].text).toContain(SEND_BETA_BULLET);
    expect(s.outbox[1].text).toBe('Let\'s link your bank: https://x/link/abc');
    expect(refreshHeldIntro(s, NEW_ENV)).toBe(0); // already today's words
  });

  it('never a welcome that has gone, a founder\'s, or someone who said STOP', () => {
    const old = intro('Abba', undefined, { country: 'GB', env: OLD_ENV });
    expect(refreshHeldIntro(person(old, undefined), NEW_ENV)).toBe(0);
    const founder = intro('Abba', { until: null }, { country: 'GB', env: OLD_ENV });
    expect(refreshHeldIntro(person(founder, 'held'), NEW_ENV)).toBe(0);
    expect(refreshHeldIntro(person(old, 'held', { stopped: true }), NEW_ENV)).toBe(0);
  });
});
