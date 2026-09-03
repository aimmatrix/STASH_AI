import {
  calculateIncomeTax,
  calculateNationalInsurance,
  calculatePersonalAllowance,
  calculateSelfEmploymentProfit,
  calculateStudentLoan,
  calculateUkTax,
  formatPenceAsPounds,
  poundsToPence,
} from '../ukTaxCalculator';
import type { EmploymentType, StudentLoanPlan } from '../types';

function employed(grossPounds: number) {
  return calculateUkTax({
    grossPence: poundsToPence(grossPounds),
    employmentType: 'employed',
  });
}

describe('ukTaxCalculator 2026/27', () => {
  describe('money helpers', () => {
    it('converts and formats pence at the UI boundary', () => {
      expect(poundsToPence(30000.456)).toBe(3_000_046);
      expect(formatPenceAsPounds(2_451_234)).toBe('£24,512.34');
      expect(formatPenceAsPounds(3_000_000)).toBe('£30,000');
    });
  });

  describe('personal allowance and Income Tax', () => {
    it.each([
      { income: 100_000, allowance: 12_570, lost: 0 },
      { income: 110_000, allowance: 7_570, lost: 5_000 },
      { income: 125_140, allowance: 0, lost: 12_570 },
      { income: 150_000, allowance: 0, lost: 12_570 },
    ])('tapers the personal allowance for £$income', ({ income, allowance, lost }) => {
      expect(calculatePersonalAllowance(poundsToPence(income))).toEqual({
        personalAllowancePence: poundsToPence(allowance),
        personalAllowanceLostPence: poundsToPence(lost),
      });
    });

    it('calculates England, Wales and Northern Ireland bands', () => {
      const tax = calculateIncomeTax(poundsToPence(150_000));

      expect(tax).not.toBeNull();
      expect(tax?.personalAllowancePence).toBe(0);
      expect(tax?.bands.map((band) => ({
        key: band.key,
        taxablePence: band.taxablePence,
        amountPence: band.amountPence,
      }))).toEqual([
        { key: 'basic', taxablePence: poundsToPence(37_700), amountPence: poundsToPence(7_540) },
        { key: 'higher', taxablePence: poundsToPence(87_440), amountPence: poundsToPence(34_976) },
        { key: 'additional', taxablePence: poundsToPence(24_860), amountPence: poundsToPence(11_187) },
      ]);
      expect(tax?.totalPence).toBe(poundsToPence(53_703));
    });

    it('applies Marriage Allowance only while still inside the basic-rate band', () => {
      const basicRateRecipient = calculateIncomeTax(poundsToPence(50_000), {
        marriageAllowance: true,
      });
      const higherRatePayer = calculateIncomeTax(poundsToPence(51_000), {
        marriageAllowance: true,
      });

      expect(basicRateRecipient?.marriageAllowanceReductionPence).toBe(poundsToPence(252));
      expect(higherRatePayer?.marriageAllowanceReductionPence).toBe(0);
    });

    it('returns null for Scottish Income Tax without throwing', () => {
      expect(calculateIncomeTax(poundsToPence(50_000), { taxRegion: 'scotland' })).toBeNull();
    });
  });

  describe('National Insurance', () => {
    it.each([
      { employmentType: 'employed' as const, income: 30_000, expected: 1_394.40 },
      { employmentType: 'employed' as const, income: 100_000, expected: 4_010.60 },
      { employmentType: 'self_employed' as const, income: 30_000, expected: 1_045.80 },
      { employmentType: 'self_employed' as const, income: 100_000, expected: 3_256.60 },
    ])(
      'calculates $employmentType NI for £$income',
      ({ employmentType, income, expected }: { employmentType: EmploymentType; income: number; expected: number }) => {
        expect(calculateNationalInsurance(poundsToPence(income), employmentType).totalPence).toBe(
          poundsToPence(expected),
        );
      },
    );
  });

  describe('student loans', () => {
    it.each([
      // 2026/27 thresholds (gov.uk rates-and-thresholds-for-employers-2026-to-2027).
      { plan: 'plan1' as const, income: 30_000, threshold: 26_900, expected: 279 },
      { plan: 'plan2' as const, income: 30_000, threshold: 29_385, expected: 55.35 },
      // £33,000 now sits BELOW the Plan 4 threshold, so this vector moved up.
      { plan: 'plan4' as const, income: 35_000, threshold: 33_795, expected: 108.45 },
      { plan: 'plan5' as const, income: 30_000, threshold: 25_000, expected: 450 },
      { plan: 'postgraduate' as const, income: 30_000, threshold: 21_000, expected: 540 },
    ])('calculates $plan repayments', ({ plan, income, threshold, expected }) => {
      const loan = calculateStudentLoan(poundsToPence(income), plan);

      expect(loan.thresholdPence).toBe(poundsToPence(threshold));
      expect(loan.totalPence).toBe(poundsToPence(expected));
    });

    it('supports no student loan plan', () => {
      const loan = calculateStudentLoan(poundsToPence(80_000), 'none');

      expect(loan.thresholdPence).toBeNull();
      expect(loan.totalPence).toBe(0);
    });
  });

  describe('take-home calculations', () => {
    it.each([
      { gross: 30_000, takeHome: 25_119.60, tax: 3_486, ni: 1_394.40 },
      { gross: 50_000, takeHome: 39_519.60, tax: 7_486, ni: 2_994.40 },
      { gross: 100_000, takeHome: 68_557.40, tax: 27_432, ni: 4_010.60 },
      { gross: 150_000, takeHome: 91_286.40, tax: 53_703, ni: 5_010.60 },
    ])(
      'calculates official 2026/27 employed take-home for £$gross before pension or loans',
      ({ gross, takeHome, tax, ni }) => {
        const result = employed(gross);

        expect(result.incomeTax?.totalPence).toBe(poundsToPence(tax));
        expect(result.nationalInsurance.totalPence).toBe(poundsToPence(ni));
        expect(result.takeHomePence).toBe(poundsToPence(takeHome));
      },
    );

    it('reduces employed taxable pay, NI pay and take-home for salary sacrifice', () => {
      const result = calculateUkTax({
        grossPence: poundsToPence(50_000),
        employmentType: 'employed',
        pensionContributionPercent: 5,
      });

      expect(result.salarySacrificePence).toBe(poundsToPence(2_500));
      expect(result.incomeTax?.totalPence).toBe(poundsToPence(6_986));
      expect(result.nationalInsurance.totalPence).toBe(poundsToPence(2_794.40));
      expect(result.takeHomePence).toBe(poundsToPence(37_719.60));
    });

    it('deducts student loan repayments after tax and NI', () => {
      const result = calculateUkTax({
        grossPence: poundsToPence(50_000),
        employmentType: 'employed',
        studentLoanPlan: 'plan2',
      });

      expect(result.studentLoan.totalPence).toBe(poundsToPence(1_855.35));
      expect(result.takeHomePence).toBe(poundsToPence(37_664.25));
    });

    it('calculates self-employed tax with the trading allowance by default', () => {
      const result = calculateUkTax({
        grossPence: poundsToPence(30_000),
        employmentType: 'self_employed',
      });

      expect(result.selfEmployment?.deductionMode).toBe('trading_allowance');
      expect(result.selfEmployment?.taxableProfitPence).toBe(poundsToPence(29_000));
      expect(result.incomeTax?.totalPence).toBe(poundsToPence(3_286));
      expect(result.nationalInsurance.totalPence).toBe(poundsToPence(985.80));
      expect(result.takeHomePence).toBe(poundsToPence(25_728.20));
    });
  });

  describe('self-employment expenses', () => {
    it('chooses simplified expenses when they beat the trading allowance', () => {
      const profit = calculateSelfEmploymentProfit({
        grossPence: poundsToPence(30_000),
        employmentType: 'self_employed',
        selfEmploymentExpensesPence: poundsToPence(1_500),
      });

      expect(profit.deductionMode).toBe('expenses');
      expect(profit.taxDeductionPence).toBe(poundsToPence(1_500));
      expect(profit.taxableProfitPence).toBe(poundsToPence(28_500));
    });

    it('keeps cash expenses in take-home even when the trading allowance is better for tax', () => {
      const result = calculateUkTax({
        grossPence: poundsToPence(30_000),
        employmentType: 'self_employed',
        selfEmploymentExpensesPence: poundsToPence(500),
      });

      expect(result.selfEmployment?.deductionMode).toBe('trading_allowance');
      expect(result.cashExpensesPence).toBe(poundsToPence(500));
      expect(result.takeHomePence).toBe(poundsToPence(25_228.20));
    });
  });

  describe('unsupported regions', () => {
    it('returns a clear unsupported result for Scottish bands', () => {
      const result = calculateUkTax({
        grossPence: poundsToPence(50_000),
        employmentType: 'employed',
        taxRegion: 'scotland',
      });

      expect(result.incomeTax).toBeNull();
      expect(result.takeHomePence).toBeNull();
      expect(result.totalDeductionsPence).toBeNull();
      expect(result.unsupportedReason).toContain('Scottish income tax');
    });

    it('keeps plan names type-safe', () => {
      const plan: StudentLoanPlan = 'postgraduate';

      expect(calculateStudentLoan(poundsToPence(25_000), plan).totalPence).toBe(poundsToPence(240));
    });
  });
});
