export type TaxYear = '2025_26';

export type EmploymentType = 'employed' | 'self_employed';

export type TaxRegion = 'england_wales_ni' | 'scotland';

export type StudentLoanPlan = 'none' | 'plan1' | 'plan2' | 'plan4' | 'plan5' | 'postgraduate';

export type SelfEmploymentDeductionMode = 'auto' | 'trading_allowance' | 'expenses';

export interface UkTaxInput {
  grossPence: number;
  employmentType: EmploymentType;
  taxYear?: TaxYear;
  taxRegion?: TaxRegion;
  pensionContributionPercent?: number;
  salarySacrificePence?: number;
  studentLoanPlan?: StudentLoanPlan;
  marriageAllowance?: boolean;
  selfEmploymentExpensesPence?: number;
  selfEmploymentDeductionMode?: SelfEmploymentDeductionMode;
  useTradingAllowance?: boolean;
}

export interface RateBandBreakdown {
  key: string;
  label: string;
  rate: number;
  fromPence: number;
  toPence: number | null;
  taxablePence: number;
  amountPence: number;
}

export interface IncomeTaxBreakdown {
  adjustedNetIncomePence: number;
  personalAllowancePence: number;
  personalAllowanceLostPence: number;
  taxableIncomePence: number;
  bands: RateBandBreakdown[];
  taxBeforeReductionsPence: number;
  marriageAllowanceReductionPence: number;
  totalPence: number;
}

export interface NationalInsuranceBreakdown {
  classType: 'class_1' | 'class_4';
  incomePence: number;
  bands: RateBandBreakdown[];
  totalPence: number;
}

export interface StudentLoanBreakdown {
  plan: StudentLoanPlan;
  incomePence: number;
  thresholdPence: number | null;
  rate: number;
  repayableIncomePence: number;
  totalPence: number;
}

export interface SelfEmploymentBreakdown {
  grossTradingIncomePence: number;
  expensesPence: number;
  tradingAllowancePence: number;
  deductionMode: SelfEmploymentDeductionMode;
  taxDeductionPence: number;
  taxableProfitPence: number;
}

export interface UkTaxCalculation {
  taxYear: TaxYear;
  employmentType: EmploymentType;
  taxRegion: TaxRegion;
  grossPence: number;
  pensionContributionPence: number;
  salarySacrificePence: number;
  cashExpensesPence: number;
  adjustedNetIncomePence: number;
  taxableIncomeSourcePence: number;
  incomeTax: IncomeTaxBreakdown | null;
  nationalInsurance: NationalInsuranceBreakdown;
  studentLoan: StudentLoanBreakdown;
  selfEmployment: SelfEmploymentBreakdown | null;
  statutoryDeductionsPence: number | null;
  totalDeductionsPence: number | null;
  takeHomePence: number | null;
  effectiveRate: number | null;
  unsupportedReason: string | null;
}
