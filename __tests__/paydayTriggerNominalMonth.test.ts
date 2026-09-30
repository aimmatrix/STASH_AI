/**
 * __tests__/paydayTriggerNominalMonth.test.ts
 *
 * Regression suite for the income processor's payday advance
 * (lib/paydayTrigger.ts computeMissedPaydays), audit 2026-09-29.
 *
 * Bug: with the owner's "weekend payday is paid on the PRECEDING Friday" rule,
 * the processor still advanced from the ADJUSTED date's month and shifted
 * FORWARD. pay_day 1 + working_days_only, 1 Nov 2026 (Sunday): next_payday is
 * stored as Fri 30 Oct; running on 2 Nov returned BOTH 30 Oct and 2 Nov, and
 * checkAndProcessPayday multiplied income by that count = two salaries for one
 * payday. The processor now shares utils/payCycle.ts's payday calculation
 * (nominal month + backward shift), so these pin: exactly-once crediting, no
 * skipped payday, legacy Monday-shifted rows, and agreement with getPayCycle.
 */

jest.mock('expo-calendar', () => ({
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
}));

jest.mock('../lib/supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn(), auth: { getUser: jest.fn() } },
}));

jest.mock('../lib/notificationService', () => ({
  schedulePaydayNotification: jest.fn().mockResolvedValue(undefined),
  schedulePaydayMidnightNotification: jest.fn().mockResolvedValue(undefined),
  scheduleHourlyHoursNotification: jest.fn().mockResolvedValue(undefined),
}));

import { computeMissedPaydays } from '../lib/paydayTrigger';
import { getPayCycle, paydayForMonth } from '../utils/payCycle';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const iso = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const addDaysTo = (x: Date, n: number) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);

interface Cfg { payDay: number; workingDaysOnly: boolean; stepDays?: number | null }

/** Simulates the app: one run per day, persisting finalNextPayday like the
 *  CAS claim does, and returns every credited payday in order. */
function simulate(stored: Date, from: Date, to: Date, cfg: Cfg): Date[] {
  const credited: Date[] = [];
  let next = stored;
  for (let day = from; day <= to; day = addDaysTo(day, 1)) {
    const { missed, finalNextPayday } = computeMissedPaydays(next, day, cfg);
    credited.push(...missed);
    if (missed.length > 0) next = finalNextPayday;
  }
  return credited;
}

describe('1 Nov 2026 (Sunday) — the reviewer reproduction', () => {
  const cfg: Cfg = { payDay: 1, workingDaysOnly: true };
  const stored = d(2026, 10, 30); // Fri 30 Oct = November's payday

  it('is stored as a Friday', () => {
    expect(paydayForMonth(2026, 10, 1, true)).toEqual(stored);
  });

  it('a cold run on 2 Nov credits exactly ONE payday (was two: 30 Oct + 2 Nov)', () => {
    const { missed, finalNextPayday } = computeMissedPaydays(stored, d(2026, 11, 2), cfg);
    expect(missed.map(iso)).toEqual(['2026-10-30']);
    // December's payday: Tue 1 Dec.
    expect(iso(finalNextPayday)).toBe('2026-12-01');
  });

  it.each([
    ['30 Oct', d(2026, 10, 30)],
    ['31 Oct', d(2026, 10, 31)],
    ['1 Nov', d(2026, 11, 1)],
    ['2 Nov', d(2026, 11, 2)],
  ])('running first on %s credits one payday and lands on 1 Dec', (_label, day) => {
    const { missed, finalNextPayday } = computeMissedPaydays(stored, day, cfg);
    expect(missed).toHaveLength(1);
    expect(iso(finalNextPayday)).toBe('2026-12-01');
  });

  it('daily runs 30 Oct → 2 Nov credit exactly once in total, then 1 Dec', () => {
    expect(simulate(stored, d(2026, 10, 30), d(2026, 11, 2), cfg).map(iso)).toEqual(['2026-10-30']);
    expect(simulate(stored, d(2026, 10, 30), d(2026, 12, 1), cfg).map(iso))
      .toEqual(['2026-10-30', '2026-12-01']);
  });
});

describe('pay_day 31 with 31 Oct 2026 on a Saturday', () => {
  const cfg: Cfg = { payDay: 31, workingDaysOnly: true };

  it('Fri 30 Oct is OCTOBER\'s payday (not November\'s): next is Mon 30 Nov', () => {
    const { missed, finalNextPayday } = computeMissedPaydays(d(2026, 10, 30), d(2026, 10, 30), cfg);
    expect(missed.map(iso)).toEqual(['2026-10-30']);
    // Nov clamps to the 30th (Monday) — not skipped, not doubled.
    expect(iso(finalNextPayday)).toBe('2026-11-30');
  });

  it('the same stored date means a DIFFERENT nominal month for pay_day 1 vs 31', () => {
    const one = computeMissedPaydays(d(2026, 10, 30), d(2026, 10, 30), { payDay: 1, workingDaysOnly: true });
    const thirtyOne = computeMissedPaydays(d(2026, 10, 30), d(2026, 10, 30), cfg);
    expect(iso(one.finalNextPayday)).toBe('2026-12-01');
    expect(iso(thirtyOne.finalNextPayday)).toBe('2026-11-30');
  });
});

describe('legacy stored next_payday (written under the old forward-Monday rule)', () => {
  it('Mon 2 Nov with pay_day 31 is October\'s payday: credited once, then 30 Nov', () => {
    const cfg: Cfg = { payDay: 31, workingDaysOnly: true };
    const stored = d(2026, 11, 2); // legacy: Sat 31 Oct rolled FORWARD to Monday
    const credited = simulate(stored, d(2026, 11, 2), d(2026, 12, 31), cfg);
    // The legacy row is paid on its nominal month's PRECEDING Friday like every
    // new row: 30 Oct (once) → 30 Nov → 31 Dec. Never a second credit around
    // 30 Oct/2 Nov, and November's payday is not skipped.
    expect(credited.map(iso)).toEqual(['2026-10-30', '2026-11-30', '2026-12-31']);
  });

  it('B4: the legacy Monday row credits on Fri 30 Oct itself, not Mon 2 Nov (same day the cycle turns over)', () => {
    const cfg: Cfg = { payDay: 31, workingDaysOnly: true };
    const stored = d(2026, 11, 2);
    expect(computeMissedPaydays(stored, d(2026, 10, 29), cfg).missed).toEqual([]);
    const onFriday = computeMissedPaydays(stored, d(2026, 10, 30), cfg);
    expect(onFriday.missed.map(iso)).toEqual(['2026-10-30']);
    expect(iso(onFriday.finalNextPayday)).toBe('2026-11-30');
    // …and having advanced to 30 Nov, 2 Nov credits nothing more.
    expect(computeMissedPaydays(onFriday.finalNextPayday, d(2026, 11, 2), cfg).missed).toEqual([]);
    // getPayCycle turns over on the same day.
    expect(iso(getPayCycle({ pay_day: 31, working_days_only: true, next_payday: '2026-11-02' }, d(2026, 10, 30)).cycleStart)).toBe('2026-10-30');
  });

  it('a legacy Monday row credits exactly once per nominal month', () => {
    for (let payDay = 1; payDay <= 31; payDay++) {
      // Legacy value for Aug 2026: the intended day rolled FORWARD off a weekend.
      const intended = new Date(2026, 7, Math.min(payDay, 31));
      const legacy = new Date(intended);
      while (legacy.getDay() === 0 || legacy.getDay() === 6) legacy.setDate(legacy.getDate() + 1);
      const end = d(2027, 12, 31);
      const credited = simulate(legacy, legacy, end, { payDay, workingDaysOnly: true });
      // First is that nominal month's payday on the NEW rule (the legacy Monday
      // is paid on its Friday), once; then one payday per nominal month.
      // (Jan 2028's payday can land on Fri 31 Dec 2027.)
      const expected = [paydayForMonth(2026, 7, payDay, true)];
      for (let i = 1; i < 19; i++) {
        const m = new Date(2026, 7 + i, 1);
        const p = paydayForMonth(m.getFullYear(), m.getMonth(), payDay, true);
        if (p <= end) expected.push(p);
      }
      expect(credited.map(iso)).toEqual(expected.map(iso));
    }
  });
});

describe('catch-up across several missed months', () => {
  it('counts exactly the real paydays, backward-shifted (pay_day 31, wdo)', () => {
    const cfg: Cfg = { payDay: 31, workingDaysOnly: true };
    // Stored Fri 31 Jul 2026, app closed until Mon 2 Nov 2026.
    const { missed, finalNextPayday } = computeMissedPaydays(d(2026, 7, 31), d(2026, 11, 2), cfg);
    expect(missed.map(iso)).toEqual([
      '2026-07-31', // Fri
      '2026-08-31', // Mon
      '2026-09-30', // Wed
      '2026-10-30', // 31 Oct is Sat -> Fri
    ]);
    expect(iso(finalNextPayday)).toBe('2026-11-30');
  });

  it('pay_day 1 wdo: 30 Oct counts as NOVEMBER\'s payday in a multi-month catch-up', () => {
    const cfg: Cfg = { payDay: 1, workingDaysOnly: true };
    const { missed, finalNextPayday } = computeMissedPaydays(d(2026, 9, 1), d(2026, 11, 2), cfg);
    // Sep 1 (Tue), Oct 1 (Thu), Nov 1 -> Fri 30 Oct.
    expect(missed.map(iso)).toEqual(['2026-09-01', '2026-10-01', '2026-10-30']);
    expect(iso(finalNextPayday)).toBe('2026-12-01');
  });
});

describe('weekly / bi-weekly with a Saturday anchor', () => {
  const anchor = d(2026, 10, 31); // Saturday

  it('working_days_only: paid the preceding Friday, cadence stays on the Saturday', () => {
    const cfg: Cfg = { payDay: 31, workingDaysOnly: true, stepDays: 7 };
    const credited = simulate(anchor, d(2026, 10, 26), d(2026, 11, 20), cfg);
    expect(credited.map(iso)).toEqual(['2026-10-30', '2026-11-06', '2026-11-13', '2026-11-20']);
    const run = computeMissedPaydays(anchor, d(2026, 10, 30), cfg);
    expect(iso(run.finalNextPayday)).toBe('2026-11-07'); // unshifted anchor
  });

  it('bi-weekly steps 14 days from the unshifted anchor', () => {
    const cfg: Cfg = { payDay: 31, workingDaysOnly: true, stepDays: 14 };
    const credited = simulate(anchor, d(2026, 10, 26), d(2026, 12, 31), cfg);
    expect(credited.map(iso)).toEqual(['2026-10-30', '2026-11-13', '2026-11-27', '2026-12-11', '2026-12-25']);
  });

  it('without working_days_only the Saturday is paid on the Saturday', () => {
    const cfg: Cfg = { payDay: 31, workingDaysOnly: false, stepDays: 7 };
    const credited = simulate(anchor, d(2026, 10, 26), d(2026, 11, 20), cfg);
    expect(credited.map(iso)).toEqual(['2026-10-31', '2026-11-07', '2026-11-14']);
  });

  it.each([
    ['weekly', 7],
    ['bi-weekly', 14],
  ])('%s credits match getPayCycle\'s nextPayday sequence day by day', (_n, step) => {
    for (const wdo of [true, false]) {
      const cfg: Cfg = { payDay: 31, workingDaysOnly: wdo, stepDays: step };
      const freq = step === 7 ? 'weekly' : 'bi_weekly';
      const from = d(2026, 9, 1);
      const to = d(2027, 12, 31);
      const credited = simulate(anchor, anchor > from ? from : anchor, to, cfg)
        .filter((c) => c >= wdoStart(anchor, wdo));
      const cycleSeq: string[] = [];
      for (let day = addDaysTo(anchor, -step); day <= to; day = addDaysTo(day, 1)) {
        const np = iso(getPayCycle({ pay_frequency: freq, next_payday: iso(anchor), working_days_only: wdo }, day).nextPayday);
        if (cycleSeq[cycleSeq.length - 1] !== np) cycleSeq.push(np);
      }
      const startIso = iso(wdoStart(anchor, wdo));
      const expected = cycleSeq.filter((p) => p >= startIso && p <= iso(to));
      expect(credited.map(iso)).toEqual(expected);
    }
  });
});

/** The first PAID day of an anchor (Friday when working_days_only on a Sat). */
function wdoStart(a: Date, wdo: boolean): Date {
  const r = new Date(a);
  while (wdo && (r.getDay() === 0 || r.getDay() === 6)) r.setDate(r.getDate() - 1);
  return r;
}

describe('sweep Aug 2026 – Dec 2027, pay_day 1..31: never double-counts, never skips', () => {
  const start = d(2026, 7, 31); // covers Aug payday shifted into July
  const end = d(2027, 12, 31);

  for (const wdo of [true, false]) {
    it(`working_days_only=${wdo}`, () => {
      for (let payDay = 1; payDay <= 31; payDay++) {
        const cfg: Cfg = { payDay, workingDaysOnly: wdo };
        const first = paydayForMonth(2026, 7, payDay, wdo); // August's payday
        const credited = simulate(first, first, end, cfg);

        // 1. Exactly the nominal-month sequence: one payday per month, in order.
        const expected: Date[] = [];
        for (let i = 0; i < 19; i++) {
          // Up to Jan 2028 — its payday can be paid Fri 31 Dec 2027.
          const m = new Date(2026, 7 + i, 1);
          const p = paydayForMonth(m.getFullYear(), m.getMonth(), payDay, wdo);
          if (p <= end) expected.push(p);
        }
        expect(credited.map(iso)).toEqual(expected.map(iso));

        // 2. Same sequence as getPayCycle's distinct nextPayday values.
        const profile = { pay_day: payDay, working_days_only: wdo, pay_frequency: 'monthly', next_payday: null };
        const cycleSeq: string[] = [];
        for (let day = addDaysTo(start, -40); day <= end; day = addDaysTo(day, 1)) {
          const np = iso(getPayCycle(profile, day).nextPayday);
          if (cycleSeq[cycleSeq.length - 1] !== np) cycleSeq.push(np);
        }
        const inRange = cycleSeq.filter((p) => p >= iso(first) && p <= iso(end));
        expect(credited.map(iso)).toEqual(inRange);

        // 3. The day each payday is credited, getPayCycle starts its cycle there.
        for (const p of credited) {
          expect(iso(getPayCycle(profile, p).cycleStart)).toBe(iso(p));
        }
      }
    });
  }

  it('a cold run after any gap counts the same number as day-by-day runs', () => {
    for (let payDay = 1; payDay <= 31; payDay++) {
      const cfg: Cfg = { payDay, workingDaysOnly: true };
      const first = paydayForMonth(2026, 7, payDay, true);
      const byDay = simulate(first, first, end, cfg);
      // Stay under the 12-cycle runaway guard: 11 months of paydays.
      const cutoff = d(2027, 6, 30);
      const cold = computeMissedPaydays(first, cutoff, cfg).missed;
      expect(cold.map(iso)).toEqual(byDay.filter((c) => c <= cutoff).map(iso));
    }
  });
});
