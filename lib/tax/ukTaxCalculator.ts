import { UK_TAX_2025_26 } from './brackets';
import type {
  EmploymentType,
  IncomeTaxBreakdown,
  NationalInsuranceBreakdown,
  RateBandBreakdown,
  SelfEmploymentBreakdown,
  SelfEmploymentDeductionMode,
  StudentLoanBreakdown,
  StudentLoanPlan,
  TaxRegion,
  UkTaxCalculation,
  UkTaxInput,
} from './types';

const BASIS_POINTS = 10_000;

function sanitizePence(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function clampPence(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizePercent(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function basisPointAmount(pence: number, basisPoints: number): number {
  return Math.floor((pence * basisPoints) / BASIS_POINTS);
}

function rateFromBasisPoints(basisPoints: number): number {
  return basisPoints / BASIS_POINTS;
}

export function poundsToPence(amountPounds: number): number {
  if (!Number.isFinite(amountPounds)) return 0;
  return sanitizePence(amountPounds * 100);
}

export function penceToPounds(amountPence: number): number {
  return sanitizePence(amountPence) / 100;
}

export function formatPenceAsPounds(amountPence: number): string {
  const rounded = sanitizePence(amountPence);
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: rounded % 100 === 0 ? 0 : 2,
    maximumFractionDigits: rounded % 100 === 0 ? 0 : 2,
  }).format(rounded / 100);
}

export function calculatePersonalAllowance(adjustedNetIncomePence: number): {
  personalAllowancePence: number;
  personalAllowanceLostPence: number;
} {
  const income = sanitizePence(adjustedNetIncomePence);
  const standardAllowance = UK_TAX_2025_26.personalAllowancePence;
  const taperThreshold = UK_TAX_2025_26.personalAllowanceTaperThresholdPence;
  const excess = Math.max(0, income - taperThreshold);
  const lost = clampPence(Math.floor(excess / 2), 0, standardAllowance);

  return {
    personalAllowancePence: standardAllowance - lost,
    personalAllowanceLostPence: lost,
  };
}

function calculateCumulativeBands(
  taxablePence: number,
  bands: typeof UK_TAX_2025_26.englandWalesNorthernIrelandBands,
): RateBandBreakdown[] {
  const income = sanitizePence(taxablePence);
  let previousUpper = 0;

  return bands.map((band) => {
    const upper = band.upperPence ?? Number.POSITIVE_INFINITY;
    const taxableInBand = Math.max(0, Math.min(income, upper) - previousUpper);
    const fromPence = previousUpper;
    const toPence = band.upperPence;
    previousUpper = upper;

    return {
      key: band.key,
      label: band.label,
      rate: rateFromBasisPoints(band.rateBasisPoints),
      fromPence,
      toPence,
      taxablePence: taxableInBand,
      amountPence: basisPointAmount(taxableInBand, band.rateBasisPoints),
    };
  });
}

export function calculateIncomeTax(
  adjustedNetIncomePence: number,
  options: { taxRegion?: TaxRegion; marriageAllowance?: boolean } = {},
): IncomeTaxBreakdown | null {
  const taxRegion = options.taxRegion ?? 'england_wales_ni';

  if (taxRegion === 'scotland') {
    // Scottish earned-income bands are intentionally out of scope for this
    // helper. Returning null lets callers render a clear unsupported state.
    return null;
  }

  const adjustedNetIncome = sanitizePence(adjustedNetIncomePence);
  const { personalAllowancePence, personalAllowanceLostPence } =
    calculatePersonalAllowance(adjustedNetIncome);
  const taxableIncomePence = Math.max(0, adjustedNetIncome - personalAllowancePence);
  const bands = calculateCumulativeBands(
    taxableIncomePence,
    UK_TAX_2025_26.englandWalesNorthernIrelandBands,
  );
  const taxBeforeReductionsPence = bands.reduce((sum, band) => sum + band.amountPence, 0);
  const basicBand = UK_TAX_2025_26.englandWalesNorthernIrelandBands[0];
  const basicBandUpperPence = basicBand.upperPence ?? 0;
  const receivesMarriageAllowance =
    options.marriageAllowance === true &&
    taxableIncomePence > 0 &&
    taxableIncomePence <= basicBandUpperPence;
  const marriageAllowanceReductionPence = receivesMarriageAllowance
    ? Math.min(
      taxBeforeReductionsPence,
      basisPointAmount(UK_TAX_2025_26.marriageAllowanceTransferPence, basicBand.rateBasisPoints),
    )
    : 0;

  return {
    adjustedNetIncomePence: adjustedNetIncome,
    personalAllowancePence,
    personalAllowanceLostPence,
    taxableIncomePence,
    bands,
    taxBeforeReductionsPence,
    marriageAllowanceReductionPence,
    totalPence: Math.max(0, taxBeforeReductionsPence - marriageAllowanceReductionPence),
  };
}

function calculateTwoRateContribution(input: {
  incomePence: number;
  lowerPence: number;
  upperPence: number;
  mainRateBasisPoints: number;
  additionalRateBasisPoints: number;
  classType: NationalInsuranceBreakdown['classType'];
}): NationalInsuranceBreakdown {
  const income = sanitizePence(input.incomePence);
  const mainTaxablePence = Math.max(0, Math.min(income, input.upperPence) - input.lowerPence);
  const additionalTaxablePence = Math.max(0, income - input.upperPence);
  const bands: RateBandBreakdown[] = [
    {
      key: `${input.classType}_main`,
      label: input.classType === 'class_1' ? 'Class 1 main rate' : 'Class 4 main rate',
      rate: rateFromBasisPoints(input.mainRateBasisPoints),
      fromPence: input.lowerPence,
      toPence: input.upperPence,
      taxablePence: mainTaxablePence,
      amountPence: basisPointAmount(mainTaxablePence, input.mainRateBasisPoints),
    },
    {
      key: `${input.classType}_additional`,
      label: input.classType === 'class_1' ? 'Class 1 additional rate' : 'Class 4 additional rate',
      rate: rateFromBasisPoints(input.additionalRateBasisPoints),
      fromPence: input.upperPence,
      toPence: null,
      taxablePence: additionalTaxablePence,
      amountPence: basisPointAmount(additionalTaxablePence, input.additionalRateBasisPoints),
    },
  ];

  return {
    classType: input.classType,
    incomePence: income,
    bands,
    totalPence: bands.reduce((sum, band) => sum + band.amountPence, 0),
  };
}

export function calculateNationalInsurance(
  incomePence: number,
  employmentType: EmploymentType,
): NationalInsuranceBreakdown {
  if (employmentType === 'self_employed') {
    const class4 = UK_TAX_2025_26.nationalInsurance.class4;
    return calculateTwoRateContribution({
      incomePence,
      lowerPence: class4.lowerProfitsLimitPence,
      upperPence: class4.upperProfitsLimitPence,
      mainRateBasisPoints: class4.mainRateBasisPoints,
      additionalRateBasisPoints: class4.additionalRateBasisPoints,
      classType: 'class_4',
    });
  }

  const class1 = UK_TAX_2025_26.nationalInsurance.class1;
  return calculateTwoRateContribution({
    incomePence,
    lowerPence: class1.primaryThresholdPence,
    upperPence: class1.upperEarningsLimitPence,
    mainRateBasisPoints: class1.mainRateBasisPoints,
    additionalRateBasisPoints: class1.additionalRateBasisPoints,
    classType: 'class_1',
  });
}

export function calculateStudentLoan(
  incomePence: number,
  plan: StudentLoanPlan = 'none',
): StudentLoanBreakdown {
  const income = sanitizePence(incomePence);
  const rule = UK_TAX_2025_26.studentLoans[plan];

  if (!rule) {
    return {
      plan: 'none',
      incomePence: income,
      thresholdPence: null,
      rate: 0,
      repayableIncomePence: 0,
      totalPence: 0,
    };
  }

  const repayableIncomePence = Math.max(0, income - rule.thresholdPence);

  return {
    plan,
    incomePence: income,
    thresholdPence: rule.thresholdPence,
    rate: rateFromBasisPoints(rule.rateBasisPoints),
    repayableIncomePence,
    totalPence: basisPointAmount(repayableIncomePence, rule.rateBasisPoints),
  };
}

function resolveSelfEmploymentDeductionMode(input: UkTaxInput): SelfEmploymentDeductionMode {
  if (input.selfEmploymentDeductionMode) return input.selfEmploymentDeductionMode;
  if (input.useTradingAllowance === true) return 'trading_allowance';
  if (input.useTradingAllowance === false) return 'expenses';
  return 'auto';
}

export function calculateSelfEmploymentProfit(input: UkTaxInput): SelfEmploymentBreakdown {
  const grossTradingIncomePence = sanitizePence(input.grossPence);
  const expensesPence = clampPence(
    sanitizePence(input.selfEmploymentExpensesPence),
    0,
    grossTradingIncomePence,
  );
  const tradingAllowancePence = Math.min(
    UK_TAX_2025_26.selfEmployment.tradingAllowancePence,
    grossTradingIncomePence,
  );
  const requestedMode = resolveSelfEmploymentDeductionMode(input);
  const deductionMode =
    requestedMode === 'auto'
      ? (tradingAllowancePence >= expensesPence ? 'trading_allowance' : 'expenses')
      : requestedMode;
  const taxDeductionPence =
    deductionMode === 'trading_allowance' ? tradingAllowancePence : expensesPence;

  return {
    grossTradingIncomePence,
    expensesPence,
    tradingAllowancePence,
    deductionMode,
    taxDeductionPence,
    taxableProfitPence: Math.max(0, grossTradingIncomePence - taxDeductionPence),
  };
}

function calculatePensionContributionPence(input: UkTaxInput): number {
  const grossPence = sanitizePence(input.grossPence);
  const percentageContribution = Math.round(
    (grossPence * sanitizePercent(input.pensionContributionPercent)) / 100,
  );
  const extraSalarySacrifice = input.employmentType === 'employed'
    ? sanitizePence(input.salarySacrificePence)
    : 0;

  return clampPence(percentageContribution + extraSalarySacrifice, 0, grossPence);
}

export function calculateUkTax(input: UkTaxInput): UkTaxCalculation {
  const grossPence = sanitizePence(input.grossPence);
  const employmentType = input.employmentType;
  const taxRegion = input.taxRegion ?? 'england_wales_ni';
  const studentLoanPlan = input.studentLoanPlan ?? 'none';
  const pensionContributionPence = calculatePensionContributionPence({ ...input, grossPence });
  const salarySacrificePence = employmentType === 'employed' ? pensionContributionPence : 0;
  const selfEmployment =
    employmentType === 'self_employed' ? calculateSelfEmploymentProfit({ ...input, grossPence }) : null;
  const cashExpensesPence = selfEmployment?.expensesPence ?? 0;

  const taxableIncomeSourcePence =
    employmentType === 'self_employed'
      ? selfEmployment?.taxableProfitPence ?? 0
      : Math.max(0, grossPence - salarySacrificePence);

  const adjustedNetIncomePence = taxableIncomeSourcePence;
  const incomeTax = calculateIncomeTax(adjustedNetIncomePence, {
    taxRegion,
    marriageAllowance: input.marriageAllowance,
  });
  const nationalInsurance = calculateNationalInsurance(taxableIncomeSourcePence, employmentType);
  const studentLoan = calculateStudentLoan(taxableIncomeSourcePence, studentLoanPlan);
  const unsupportedReason =
    taxRegion === 'scotland'
      ? 'Scottish income tax bands are out of scope for this helper.'
      : null;

  if (!incomeTax) {
    return {
      taxYear: UK_TAX_2025_26.taxYear,
      employmentType,
      taxRegion,
      grossPence,
      pensionContributionPence,
      salarySacrificePence,
      cashExpensesPence,
      adjustedNetIncomePence,
      taxableIncomeSourcePence,
      incomeTax,
      nationalInsurance,
      studentLoan,
      selfEmployment,
      statutoryDeductionsPence: null,
      totalDeductionsPence: null,
      takeHomePence: null,
      effectiveRate: null,
      unsupportedReason,
    };
  }

  const statutoryDeductionsPence =
    incomeTax.totalPence + nationalInsurance.totalPence + studentLoan.totalPence;
  const totalDeductionsPence =
    statutoryDeductionsPence + pensionContributionPence + cashExpensesPence;
  const takeHomePence = Math.max(0, grossPence - totalDeductionsPence);

  return {
    taxYear: UK_TAX_2025_26.taxYear,
    employmentType,
    taxRegion,
    grossPence,
    pensionContributionPence,
    salarySacrificePence,
    cashExpensesPence,
    adjustedNetIncomePence,
    taxableIncomeSourcePence,
    incomeTax,
    nationalInsurance,
    studentLoan,
    selfEmployment,
    statutoryDeductionsPence,
    totalDeductionsPence,
    takeHomePence,
    effectiveRate: grossPence > 0 ? totalDeductionsPence / grossPence : 0,
    unsupportedReason,
  };
}
