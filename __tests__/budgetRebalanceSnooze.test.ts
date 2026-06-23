import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  APPLY_SNOOZE_MS,
  DISMISS_SNOOZE_MS,
  getRebalanceSnoozeUntil,
  isRebalanceSnoozed,
  snoozeRebalance,
} from '../lib/budgetRebalanceSnooze';

describe('isRebalanceSnoozed (pure)', () => {
  const now = 1_000_000_000_000;
  it('is snoozed while now is before the until timestamp', () => {
    expect(isRebalanceSnoozed(now + 1000, now)).toBe(true);
  });
  it('is not snoozed once the window passes', () => {
    expect(isRebalanceSnoozed(now - 1, now)).toBe(false);
  });
  it('treats 0 / unknown as not snoozed', () => {
    expect(isRebalanceSnoozed(0, now)).toBe(false);
  });
  it('ignores non-finite timestamps', () => {
    expect(isRebalanceSnoozed(NaN, now)).toBe(false);
  });
});

describe('snooze cooldown constants', () => {
  it('apply rests longer than dismiss', () => {
    expect(APPLY_SNOOZE_MS).toBeGreaterThan(DISMISS_SNOOZE_MS);
  });
});

describe('getRebalanceSnoozeUntil / snoozeRebalance', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns 0 when nothing is stored', async () => {
    expect(await getRebalanceSnoozeUntil('user-1')).toBe(0);
  });

  it('round-trips a snooze and reports it as active', async () => {
    await snoozeRebalance('user-1', DISMISS_SNOOZE_MS);
    const until = await getRebalanceSnoozeUntil('user-1');
    expect(until).toBeGreaterThan(Date.now());
    expect(isRebalanceSnoozed(until, Date.now())).toBe(true);
  });

  it('never shortens an existing longer snooze', async () => {
    await snoozeRebalance('user-1', APPLY_SNOOZE_MS); // long
    const long = await getRebalanceSnoozeUntil('user-1');
    await snoozeRebalance('user-1', DISMISS_SNOOZE_MS); // shorter — must not undercut
    expect(await getRebalanceSnoozeUntil('user-1')).toBe(long);
  });

  it('keeps snoozes separate per user', async () => {
    await snoozeRebalance('user-1', DISMISS_SNOOZE_MS);
    expect(await getRebalanceSnoozeUntil('user-2')).toBe(0);
  });
});
