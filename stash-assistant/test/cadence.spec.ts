import { describe, expect, it } from 'vitest';
import {
  addMonthsClamped, coefficientOfVariation, confidenceScore, detectCadence, isStopped, lastWorkingDayOfMonth,
  median, moveToPreviousWorkingDay, nextOnOrAfter, percentile, projectNext,
} from '../src/engine/cadence';
import { addDays } from '../src/clock';
import type { IsoDay } from '../src/types';

function every(start: IsoDay, step: number, n: number): IsoDay[] {
  return Array.from({ length: n }, (_, i) => addDays(start, step * i));
}
function monthly(start: IsoDay, n: number, dom?: number): IsoDay[] {
  return Array.from({ length: n }, (_, i) => addMonthsClamped(start, i, dom));
}

describe('detectCadence bands', () => {
  it('weekly needs 3 sightings', () => {
    const r = detectCadence(every('2026-09-01', 7, 8));
    expect(r.cadence).toBe('weekly');
    expect(r.intervalDays).toBe(7);
    expect(r.regularity).toBe(1);
    expect(detectCadence(every('2026-09-01', 7, 2)).cadence).toBe('irregular');
  });

  it('weekly tolerates a missed week; regularity shows it', () => {
    const dates = [...every('2026-09-01', 7, 6), ...every('2026-10-20', 7, 3)]; // one 14-day gap
    const r = detectCadence(dates);
    expect(r.cadence).toBe('weekly');
    expect(r.regularity).toBeCloseTo(7 / 8, 5);
  });

  it('fortnightly needs 3 sightings', () => {
    expect(detectCadence(every('2026-09-01', 14, 6)).cadence).toBe('fortnightly');
    expect(detectCadence(every('2026-09-01', 14, 2)).cadence).toBe('irregular');
  });

  it('four-weekly: 28-day steps whose day of month drifts', () => {
    const r = detectCadence(every('2025-11-14', 28, 13));
    expect(r.cadence).toBe('four_weekly');
    expect(r.intervalDays).toBe(28);
    expect(r.regularity).toBe(1);
  });

  it('monthly on a fixed day is monthly, not four-weekly', () => {
    const r = detectCadence(monthly('2026-01-28', 10));
    expect(r.cadence).toBe('monthly');
    expect(r.regularity).toBe(1);
  });

  it('monthly on the last working day (28-33 day gaps) is monthly', () => {
    const days = Array.from({ length: 12 }, (_, i) => lastWorkingDayOfMonth(addMonthsClamped('2025-11-15', i)));
    expect(detectCadence(days).cadence).toBe('monthly');
  });

  it('monthly survives weekend shifts around the 1st', () => {
    const r = detectCadence(['2026-08-03', '2026-09-01', '2026-10-01', '2026-11-02']);
    expect(r.cadence).toBe('monthly');
  });

  it('two sightings one month apart is monthly (low confidence is the scorer\'s job)', () => {
    expect(detectCadence(['2026-09-12', '2026-10-12']).cadence).toBe('monthly');
  });

  it('quarterly 85-97 days', () => {
    const r = detectCadence(['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01']);
    expect(r.cadence).toBe('quarterly');
    expect(r.regularity).toBe(1);
  });

  it('termly: three a year at uneven gaps, with or without the SLC hint', () => {
    const dates = ['2026-01-12', '2026-04-06', '2026-09-14'];
    expect(detectCadence(dates, { keyHint: 'SLC STUDENT FINANCE' }).cadence).toBe('termly');
    expect(detectCadence(dates).cadence).toBe('termly');
    // the hint makes even two payments termly
    expect(detectCadence(['2026-04-06', '2026-09-14'], { keyHint: 'SLC STUDENT FINANCE' }).cadence).toBe('termly');
  });

  it('yearly 355-375 days', () => {
    expect(detectCadence(['2024-11-10', '2025-11-10', '2026-11-10']).cadence).toBe('yearly');
  });

  it('one sighting, or no pattern, is irregular', () => {
    expect(detectCadence(['2026-10-01']).cadence).toBe('irregular');
    expect(detectCadence([]).cadence).toBe('irregular');
    expect(detectCadence(['2026-01-03', '2026-01-20', '2026-03-29', '2026-04-02', '2026-07-15']).cadence).toBe('irregular');
  });

  it('ignores duplicate dates and input order', () => {
    const dates = [...every('2026-09-01', 7, 5), '2026-09-08'].reverse();
    expect(detectCadence(dates).cadence).toBe('weekly');
  });
});

describe('confidenceScore (PLAN.md section 2, the confidence formula)', () => {
  const base = {
    regularity: 1, amounts: Array(12).fill(1000), sightings: 12, lastSeen: '2026-11-01', asOf: '2026-11-09',
    intervalDays: 30, knownMerchant: false, p2p: false,
  };

  it('perfect series scores 1', () => {
    expect(confidenceScore(base)).toBe(1);
  });

  it('a price rise 1099 -> 1299 (CV 0.083) scores 0.94', () => {
    const amounts = [...Array(6).fill(1099), ...Array(6).fill(1299)];
    // 0.35 + 0.25 * (1 - 0.0834/0.35) + 0.2 + 0.2
    expect(confidenceScore({ ...base, amounts })).toBeCloseTo(0.94, 2);
    expect(confidenceScore({ ...base, amounts, knownMerchant: true })).toBe(1);
  });

  it('known merchant adds 0.1: regularity 0.5, 2 sightings -> 0.725 -> 0.825', () => {
    const i = { ...base, regularity: 0.5, amounts: [500, 500], sightings: 2 };
    expect(confidenceScore(i)).toBeCloseTo(0.725, 3);
    expect(confidenceScore({ ...i, knownMerchant: true })).toBeCloseTo(0.825, 3);
  });

  it('person-to-person is capped at 0.6 however regular', () => {
    expect(confidenceScore({ ...base, p2p: true })).toBe(0.6);
    expect(confidenceScore({ ...base, p2p: true, knownMerchant: true })).toBe(0.6);
  });

  it('recency is lost after 1.5 intervals: 4 sightings -> 0.8', () => {
    const i = { ...base, sightings: 4, lastSeen: '2026-09-20' }; // 50 days old, window 45
    expect(confidenceScore(i)).toBeCloseTo(0.8, 3);
    expect(confidenceScore({ ...i, lastSeen: '2026-09-25' })).toBe(1); // 45 days: still inside
  });

  it('amounts with CV above 0.35 get no stability credit', () => {
    const i = { ...base, amounts: [100, 300, 100, 300], sightings: 4 }; // CV 0.5
    expect(confidenceScore(i)).toBeCloseTo(0.75, 3);
  });

  it('fewer than 4 sightings scale down: 2 sightings -> 0.9', () => {
    expect(confidenceScore({ ...base, sightings: 2 })).toBeCloseTo(0.9, 3);
  });
});

describe('isStopped', () => {
  it('monthly: stopped after 45 days', () => {
    expect(isStopped('2026-09-25', '2026-11-09', 'monthly', 30)).toBe(false); // 45
    expect(isStopped('2026-09-24', '2026-11-09', 'monthly', 30)).toBe(true);  // 46
  });
  it('weekly gets a grace period', () => {
    expect(isStopped('2026-10-28', '2026-11-09', 'weekly', 7)).toBe(false); // 12
    expect(isStopped('2026-10-27', '2026-11-09', 'weekly', 7)).toBe(true);  // 13
  });
  it('irregular is never stopped', () => {
    expect(isStopped('2020-01-01', '2026-11-09', 'irregular', 0)).toBe(false);
  });
});

describe('calendar helpers', () => {
  it('moveToPreviousWorkingDay: weekends go back to Friday', () => {
    expect(moveToPreviousWorkingDay('2026-11-14')).toBe('2026-11-13'); // Sat
    expect(moveToPreviousWorkingDay('2026-11-15')).toBe('2026-11-13'); // Sun
    expect(moveToPreviousWorkingDay('2026-11-16')).toBe('2026-11-16'); // Mon
  });

  it('lastWorkingDayOfMonth', () => {
    expect(lastWorkingDayOfMonth('2026-10-05')).toBe('2026-10-30'); // 31 Oct is a Saturday
    expect(lastWorkingDayOfMonth('2026-11-05')).toBe('2026-11-30'); // Monday
  });

  it('projectNext by cadence', () => {
    expect(projectNext('2026-11-02', 'weekly')).toBe('2026-11-09');
    expect(projectNext('2026-11-02', 'fortnightly')).toBe('2026-11-16');
    expect(projectNext('2026-11-02', 'four_weekly')).toBe('2026-11-30');
    expect(projectNext('2026-10-20', 'monthly')).toBe('2026-11-20');
    expect(projectNext('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(projectNext('2026-01-31', 'monthly', { dayOfMonth: 31 })).toBe('2026-02-28');
    expect(projectNext('2026-10-01', 'quarterly')).toBe('2027-01-01');
    expect(projectNext('2026-11-10', 'yearly')).toBe('2027-11-10');
  });

  it('projectNext: last working day and weekend shifts', () => {
    expect(projectNext('2026-10-30', 'monthly', { lastWorkingDay: true })).toBe('2026-11-30');
    expect(projectNext('2026-11-30', 'monthly', { lastWorkingDay: true })).toBe('2026-12-31');
    expect(projectNext('2026-10-28', 'monthly', { dayOfMonth: 28, previousWorkingDay: true })).toBe('2026-11-27'); // 28 Nov is a Saturday
  });

  it('projectNext: irregular needs an interval', () => {
    expect(projectNext('2026-11-02', 'irregular')).toBeUndefined();
    expect(projectNext('2026-11-02', 'irregular', { intervalDays: 10 })).toBe('2026-11-12');
  });

  it('nextOnOrAfter rolls forward and includes asOf itself', () => {
    expect(nextOnOrAfter('2026-09-01', 'weekly', '2026-11-09')).toBe('2026-11-10');
    expect(nextOnOrAfter('2026-10-26', 'weekly', '2026-11-09')).toBe('2026-11-09');
    expect(nextOnOrAfter('2026-07-31', 'monthly', '2026-11-09', { dayOfMonth: 31 })).toBe('2026-11-30');
  });
});

describe('stats helpers', () => {
  it('median, percentile and CV', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(percentile([14000, 18000, 22000, 26000], 0.25)).toBe(17000);
    expect(coefficientOfVariation([100, 100, 100])).toBe(0);
    expect(coefficientOfVariation([100, 300])).toBeCloseTo(0.5, 5);
    expect(coefficientOfVariation([5])).toBe(0);
  });
});
