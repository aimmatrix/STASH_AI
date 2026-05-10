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

export const UK_TAX_YEAR_2025_26: TaxYear = '2025_26';

export const UK_TAX_2025_26 = {
  taxYear: UK_TAX_YEAR_2025_26,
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
    plan1: { thresholdPence: 2_606_500, rateBasisPoints: 900 },
    plan2: { thresholdPence: 2_847_000, rateBasisPoints: 900 },
    plan4: { thresholdPence: 3_274_500, rateBasisPoints: 900 },
    // Plan 5 statutory deductions start in April 2026. Keep the threshold here
    // so forecasting does not crash when a borrower selects the plan.
    plan5: { thresholdPence: 2_500_000, rateBasisPoints: 900 },
    postgraduate: { thresholdPence: 2_100_000, rateBasisPoints: 600 },
  } satisfies Record<StudentLoanPlan, StudentLoanRule | null>,
} as const;
