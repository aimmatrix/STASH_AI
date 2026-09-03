/**
 * __tests__/creditHealth.test.ts
 *
 * Pure engine + local prefs for the Credit Health coach.
 * Stash must never invent a bureau score.
 */

import {
  aggregateUtilization,
  buildCreditHealthPlan,
  countOverdue,
  CREDIT_HEALTH_UI_STRINGS,
  defaultScoreScaleForRegion,
  getCreditCheckers,
  parseSelfReportedScore,
  selfReportedScoreBand,
  soonestDueDays,
  type CreditCardSignal,
} from '../lib/creditHealth';
import {
  appendScoreLog,
  latestScore,
  loadCreditHealthPrefs,
  saveCreditHealthPrefs,
  toggleCompletedAction,
} from '../lib/creditHealthStore';

const asOf = new Date('2026-09-03T12:00:00');

function card(partial: Partial<CreditCardSignal> & { balanceMinor: number }): CreditCardSignal {
  return {
    limitMinor: 100_000,
    paymentDueDate: '2026-09-20',
    minimumPaymentMinor: 2500,
    ...partial,
  };
}

describe('buildCreditHealthPlan — never invents a score', () => {
  it('returns no numeric bureauScore field', () => {
    const plan = buildCreditHealthPlan({
      region: 'uk',
      asOf,
      cards: [card({ balanceMinor: 20_000 })],
    });
    expect(plan).not.toHaveProperty('bureauScore');
    expect(plan).not.toHaveProperty('score');
    expect(plan).not.toHaveProperty('fico');
    expect(JSON.stringify(plan)).not.toMatch(/experian score/i);
  });
});

describe('utilisation + payments signals', () => {
  it('treats under 30% as good utilisation', () => {
    expect(aggregateUtilization([card({ balanceMinor: 20_000, limitMinor: 100_000 })])).toBeCloseTo(0.2);
    const plan = buildCreditHealthPlan({
      region: 'uk',
      asOf,
      cards: [card({ balanceMinor: 20_000, limitMinor: 100_000 })],
    });
    expect(plan.factors.find((f) => f.id === 'utilization')?.status).toBe('good');
    expect(plan.actions.some((a) => a.id === 'lower_utilization')).toBe(false);
  });

  it('flags utilisation at or above 30% as a this-month action', () => {
    const plan = buildCreditHealthPlan({
      region: 'uk',
      asOf,
      cards: [card({ balanceMinor: 80_000, limitMinor: 100_000 })],
    });
    expect(plan.utilizationPct).toBeCloseTo(0.8);
    expect(plan.factors.find((f) => f.id === 'utilization')?.status).toBe('act');
    expect(plan.actions[0].id === 'lower_utilization' || plan.actions.some((a) => a.id === 'lower_utilization')).toBe(true);
    expect(plan.headline.toLowerCase()).toContain('30%');
  });

  it('ignores cards without a limit when averaging utilisation', () => {
    expect(aggregateUtilization([
      card({ balanceMinor: 50_000, limitMinor: null }),
      card({ balanceMinor: 10_000, limitMinor: 100_000 }),
    ])).toBeCloseTo(0.1);
    expect(aggregateUtilization([])).toBeNull();
  });

  it('counts overdue from payment_due_date before today', () => {
    const cards = [
      card({ balanceMinor: 10_000, paymentDueDate: '2026-09-01' }),
      card({ balanceMinor: 10_000, paymentDueDate: '2026-09-20' }),
    ];
    expect(countOverdue(cards, asOf)).toBe(1);
    expect(soonestDueDays(cards, asOf)).toBe(17);
  });

  it('puts catch-up first when anything is overdue', () => {
    const plan = buildCreditHealthPlan({
      region: 'uk',
      asOf,
      cards: [card({ balanceMinor: 10_000, paymentDueDate: '2026-08-01' })],
    });
    expect(plan.overdueCount).toBe(1);
    expect(plan.actions[0].id).toBe('pay_overdue');
    expect(plan.actions[0].priority).toBe('now');
    expect(plan.headline).toBe('Pay what’s overdue first');
    expect(plan.factors.find((f) => f.id === 'payments')?.status).toBe('act');
  });
});

describe('empty file + region', () => {
  it('still teaches the rules when there are no cards', () => {
    const plan = buildCreditHealthPlan({ region: 'uk', asOf, cards: [] });
    expect(plan.cardCount).toBe(0);
    expect(plan.actions.some((a) => a.id === 'add_card_data')).toBe(true);
    expect(plan.actions.some((a) => a.id === 'check_report')).toBe(true);
    expect(plan.factors.find((f) => f.id === 'payments')?.status).toBe('unknown');
  });

  it('adds electoral-roll only for UK regions', () => {
    const uk = buildCreditHealthPlan({ region: 'United Kingdom', asOf, cards: [] });
    const us = buildCreditHealthPlan({ region: 'United States', asOf, cards: [] });
    expect(uk.factors.some((f) => f.id === 'electoral_roll')).toBe(true);
    expect(uk.actions.some((a) => a.id === 'electoral_roll')).toBe(true);
    expect(us.factors.some((f) => f.id === 'electoral_roll')).toBe(false);
    expect(us.actions.some((a) => a.id === 'electoral_roll')).toBe(false);
  });

  it('defaults the score scale from region', () => {
    expect(defaultScoreScaleForRegion('uk')).toBe('uk');
    expect(defaultScoreScaleForRegion('United States')).toBe('us');
    expect(defaultScoreScaleForRegion('de')).toBe('uk');
  });
});

describe('getCreditCheckers — official URLs only', () => {
  it('UK lists MoneyHelper plus the three CRAs', () => {
    const { resources, region } = getCreditCheckers('England');
    expect(region).toBe('uk');
    expect(resources.map((r) => r.name)).toEqual(['MoneyHelper', 'Experian', 'Equifax', 'TransUnion', 'GOV.UK']);
    expect(resources[0].url).toBe('https://www.moneyhelper.org.uk/en/everyday-money/credit/getting-a-credit-report');
    expect(resources.every((r) => r.url.startsWith('https://'))).toBe(true);
  });

  it('US lists only AnnualCreditReport.com', () => {
    const { resources, region } = getCreditCheckers('US');
    expect(region).toBe('us');
    expect(resources).toHaveLength(1);
    expect(resources[0].url).toBe('https://www.annualcreditreport.com');
  });

  it('other regions get guidance and no invented orgs', () => {
    const { resources, region, intro } = getCreditCheckers('Germany');
    expect(region).toBe('other');
    expect(resources).toHaveLength(0);
    expect(intro.toLowerCase()).toContain('regulator');
  });
});

describe('self-reported score parsing', () => {
  it('accepts a UK 0–999 integer', () => {
    expect(parseSelfReportedScore('720', 'uk')).toEqual({ ok: true, score: 720 });
    expect(parseSelfReportedScore('1000', 'uk').ok).toBe(false);
    expect(parseSelfReportedScore('72.5', 'uk').ok).toBe(false);
  });

  it('accepts a US 300–850 integer', () => {
    expect(parseSelfReportedScore('680', 'us')).toEqual({ ok: true, score: 680 });
    expect(parseSelfReportedScore('200', 'us').ok).toBe(false);
  });

  it('labels the typed number without claiming Stash computed it', () => {
    expect(selfReportedScoreBand(900, 'uk').label).toBe('Excellent');
    expect(selfReportedScoreBand(500, 'uk').tone).toBe('act');
    expect(selfReportedScoreBand(810, 'us').label).toBe('Exceptional');
  });
});

describe('creditHealthStore', () => {
  it('round-trips checklist + score log', async () => {
    await saveCreditHealthPrefs('user-1', { completedActionIds: [], scoreLog: [] });
    let prefs = await loadCreditHealthPrefs('user-1');
    prefs = toggleCompletedAction(prefs, 'check_report');
    prefs = appendScoreLog(prefs, { at: '2026-09-03T12:00:00.000Z', score: 701, scale: 'uk' });
    await saveCreditHealthPrefs('user-1', prefs);

    const loaded = await loadCreditHealthPrefs('user-1');
    expect(loaded.completedActionIds).toEqual(['check_report']);
    expect(latestScore(loaded)?.score).toBe(701);
    expect(toggleCompletedAction(loaded, 'check_report').completedActionIds).toEqual([]);
  });

  it('returns empty prefs for a blank user id', async () => {
    const prefs = await loadCreditHealthPrefs('');
    expect(prefs.completedActionIds).toEqual([]);
    expect(prefs.scoreLog).toEqual([]);
  });
});

describe('CREDIT_HEALTH_UI_STRINGS', () => {
  it('has unique non-empty English sources', () => {
    const seen = new Set<string>();
    for (const s of CREDIT_HEALTH_UI_STRINGS) {
      expect(s.trim().length).toBeGreaterThan(0);
      expect(seen.has(s)).toBe(false);
      seen.add(s);
    }
  });
});
