// Task 6.2: `npm run metrics`: activation and the week-2 reply rate, worked out from stored events only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ACTIVATION_DAYS, computeMetrics, formatMetrics } from '../src/metrics';
import { metricsReport } from '../src/metricsReport';
import { createSqliteStore } from '../src/store/sqlite';
import type { AnalyticsEvent, AnalyticsEventName } from '../src/types';

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

const DAY = 86_400_000;
const T0 = Date.parse('2026-11-01T10:00:00.000Z');
const at = (t0: number, days: number): string => new Date(t0 + days * DAY).toISOString();
const ev = (user: string, name: AnalyticsEventName, when: string, props: AnalyticsEvent['props'] = {}): AnalyticsEvent =>
  ({ name, at: when, user, country: 'GB', channel: 'whatsapp', props });
const signup = (user: string, t0 = T0, flow = 'bank') => ev(user, 'signed_up', at(t0, 0), { flow });

/** Eight people, each chosen for one edge of the two rules. "Now" is 15 Nov 10:00: exactly 14 days after the first sign-up. */
const FIXTURE: AnalyticsEvent[] = [
  // u1: linked and got a budget on day 1; texted in week 1 and in week 2.
  signup('u1'), ev('u1', 'bank_linked', at(T0, 1)), ev('u1', 'first_budget_sent', at(T0, 1)), ev('u1', 'inbound_message', at(T0, 2)), ev('u1', 'inbound_message', at(T0, 9)),
  // u2: linked on day 3 but the budget came on day 8: too late. Texted in week 1 only.
  signup('u2'), ev('u2', 'bank_linked', at(T0, 3)), ev('u2', 'first_budget_sent', at(T0, 8)), ev('u2', 'inbound_message', at(T0, 1)),
  // u3: signed up and nothing else.
  signup('u3'),
  // u4: both exactly seven days after signing up: the last instant of the window counts.
  signup('u4'), ev('u4', 'bank_linked', at(T0, 7)), ev('u4', 'first_budget_sent', at(T0, 7)),
  // u5: a demo persona (the simulator): not a customer, not counted anywhere.
  signup('u5', T0, 'demo'), ev('u5', 'bank_linked', at(T0, 1)), ev('u5', 'first_budget_sent', at(T0, 1)),
  // u6: signed up five days ago: neither window has closed, so they are in neither fraction.
  signup('u6', T0 + 9 * DAY), ev('u6', 'inbound_message', at(T0 + 9 * DAY, 1)),
  // u7: texted at the very start of week 1, and again at exactly day 14: that is the third week, not the second.
  signup('u7'), ev('u7', 'inbound_message', at(T0, 0)), ev('u7', 'inbound_message', at(T0, 14)),
  // u8: texted only in week 2: not active in week 1, so not in the fraction.
  signup('u8'), ev('u8', 'inbound_message', at(T0, 8)),
];
const NOW = new Date(T0 + 14 * DAY);

describe('computeMetrics', () => {
  const m = computeMetrics(FIXTURE, NOW);

  it('counts every event by name', () => {
    expect(m.counts).toMatchObject({ signed_up: 8, bank_linked: 4, first_budget_sent: 4, inbound_message: 7 });
  });

  it('activation: linked a bank AND got a first budget within 7 days, among people whose 7 days are over', () => {
    expect(ACTIVATION_DAYS).toBe(7);
    expect(m.signups).toBe(7); // u5 is a demo
    expect(m.activation).toEqual({ days: 7, counted: 6, done: 2, rate: 2 / 6, stillOpen: 1 }); // u1 and u4 of u1 u2 u3 u4 u7 u8; u6 is still inside its days
  });

  it('week-2 reply rate: of those who texted in week 1, the share who texted again in week 2, among people whose second week is over', () => {
    expect(m.week2Reply).toEqual({ counted: 3, done: 1, rate: 1 / 3, stillOpen: 1 }); // u1 u2 u7 were active; only u1 came back
  });

  it('the window length is a parameter', () => {
    const wide = computeMetrics(FIXTURE, NOW, 9);
    expect(wide.activation).toMatchObject({ days: 9, counted: 6, done: 3 }); // u2's budget on day 8 is now in time
  });

  it('nobody yet: no rate, never a divide by zero', () => {
    const none = computeMetrics([], NOW);
    expect(none.activation.rate).toBeNull();
    expect(none.week2Reply.rate).toBeNull();
    expect(formatMetrics(none)).toContain('n/a');
    expect(formatMetrics(none)).toContain('none yet');
  });

  it('an event with an unreadable time cannot be placed, and does not stop the rest', () => {
    const odd = [...FIXTURE, ev('u3', 'bank_linked', 'not a time'), ev('u3', 'first_budget_sent', '')];
    expect(computeMetrics(odd, NOW).activation).toEqual(m.activation);
  });

  it('prints the numbers and event names only, never a user key', () => {
    const text = formatMetrics(m);
    expect(text).toContain('33.3%  (2 of 6 people');
    expect(text).toContain('33.3%  (1 of 3 people');
    expect(text).toContain('within 7 days');
    expect(text).not.toMatch(/\bu[1-8]\b/);
  });
});

describe('npm run metrics reads the database, from the stored events only', () => {
  it('works out the same numbers from a real database, with no key, while the store is still open', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-metrics-'));
    dirs.push(dir);
    const file = join(dir, 's.sqlite');
    const store = createSqliteStore({ file, env: { STORE_KEY: 'ab'.repeat(32) } });
    try {
      const who = (n: number) => `u_${String(n).padStart(22, 'x')}`;
      const put = (n: number, name: AnalyticsEventName, when: string, props: AnalyticsEvent['props'] = {}) =>
        store.recordEvent({ name, at: when, userId: who(n), country: 'GB', channel: 'whatsapp', props });
      put(1, 'signed_up', at(T0, 0), { flow: 'bank' }); put(1, 'bank_linked', at(T0, 1), { provider: 'truelayer' }); put(1, 'first_budget_sent', at(T0, 1));
      put(1, 'inbound_message', at(T0, 2)); put(1, 'inbound_message', at(T0, 9));
      put(2, 'signed_up', at(T0, 0), { flow: 'bank' }); put(2, 'inbound_message', at(T0, 3));
      const text = metricsReport(file, NOW);
      expect(text).toContain('50.0%  (1 of 2 people whose 7 days are over'); // activation: one of two
      expect(text).toContain('50.0%  (1 of 2 people whose second week is over'); // week 2: one of the two who texted came back
      expect(text).toContain('signed_up 2');
    } finally { store.close(); }
  });

  it('a missing or unreadable file is one plain line, not a stack', () => {
    expect(() => metricsReport(join(tmpdir(), 'stash-no-such-file.sqlite'))).toThrow(/could not be opened/);
  });
});
