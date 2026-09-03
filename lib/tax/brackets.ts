import type { StudentLoanPlan, TaxYear } from './types';

export interface CumulativeRateBand {
  key: string;
  label: string;
  upperPence: number | null;
  rateBasisPoints: number;
}

export interface StudentLoanRule {
  thresholdPence: number;
  rateBasisPoints: number;
}

export const UK_TAX_YEAR_2026_27: TaxYear = '2026_27';

/** Human-readable label for the tax year the engine is pinned to. */
export const UK_TAX_YEAR_LABEL = '2026/27';

/**
 * UK tax year 2026/27 (6 April 2026 to 5 April 2027).
 *
 * Verified 2026-09-02 against gov.uk. Income Tax thresholds, the personal
 * allowance, the £100,000 taper, Marriage Allowance and every NI threshold and
 * rate are FROZEN at their 2025/26 values — only the student loan repayment
 * thresholds moved. Sources:
 *   Personal allowance / bands / taper / dividend + savings allowances:
 *     https://www.gov.uk/income-tax-rates
 *     https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past
 *   Marriage Allowance £1,260 and the band widths on an above-allowance basis:
 *     https://www.gov.uk/government/publications/budget-2025-overview-of-tax-legislation-and-rates-ootlar/annex-a-rates-and-allowances
 *   Class 1 / Class 4 NI + ALL student loan thresholds (2026 to 2027 edition):
 *     https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027
 *     https://www.gov.uk/self-employed-national-insurance-rates
 */
export const UK_TAX_2026_27 = {
  taxYear: UK_TAX_YEAR_2026_27,
  personalAllowancePence: 1_257_000,
  personalAllowanceTaperThresholdPence: 10_000_000,
  marriageAllowanceTransferPence: 126_000,
  englandWalesNorthernIrelandBands: [
    { key: 'basic', label: 'Basic rate', upperPence: 3_770_000, rateBasisPoints: 2_000 },
    { key: 'higher', label: 'Higher rate', upperPence: 12_514_000, rateBasisPoints: 4_000 },
    { key: 'additional', label: 'Additional rate', upperPence: null, rateBasisPoints: 4_500 },
  ] satisfies CumulativeRateBand[],
  nationalInsurance: {
    class1: {
      primaryThresholdPence: 1_257_000,
      upperEarningsLimitPence: 5_027_000,
      mainRateBasisPoints: 800,
      additionalRateBasisPoints: 200,
    },
    class4: {
      lowerProfitsLimitPence: 1_257_000,
      upperProfitsLimitPence: 5_027_000,
      mainRateBasisPoints: 600,
      additionalRateBasisPoints: 200,
    },
  },
  selfEmployment: {
    tradingAllowancePence: 100_000,
  },
  studentLoans: {
    none: null,
    // 2026/27 thresholds — the only UK figures that moved this year.
    // https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027
    plan1: { thresholdPence: 2_690_000, rateBasisPoints: 900 }, // £26,900 (was £26,065)
    plan2: { thresholdPence: 2_938_500, rateBasisPoints: 900 }, // £29,385 (was £28,470)
    plan4: { thresholdPence: 3_379_500, rateBasisPoints: 900 }, // £33,795 (was £32,745)
    // Plan 5 statutory deductions began in April 2026; threshold held at £25,000.
    plan5: { thresholdPence: 2_500_000, rateBasisPoints: 900 },
    postgraduate: { thresholdPence: 2_100_000, rateBasisPoints: 600 },
  } satisfies Record<StudentLoanPlan, StudentLoanRule | null>,
} as const;
