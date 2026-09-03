export interface ComplianceDisclaimer {
    id: string;
    text: string;
    lastReviewed: string;
    links?: { label: string; url: string }[];
    appliesTo?: string[];
}

export const HMRC_LINKS = {
    marriage_allowance: 'https://www.gov.uk/marriage-allowance',
    student_loan_plans: 'https://www.gov.uk/repaying-your-student-loan/which-repayment-plan-you-are-on',
    income_tax_rates: 'https://www.gov.uk/income-tax-rates',
    scottish_rates: 'https://www.gov.scot/policies/taxes/income-tax/',
    self_assessment: 'https://www.gov.uk/self-assessment-tax-returns',
} as const;

export const UK_TAX_DISCLAIMERS: Record<string, ComplianceDisclaimer> = {
    not_advice: {
        id: 'not_advice',
        text: 'Estimates only. Stash AI is not a tax advisor and these figures are not tax advice. For your real tax position, check gov.uk/hmrc or a qualified accountant.',
        lastReviewed: '2026-09-02',
        appliesTo: ['GB'],
    },
    scotland_unsupported: {
        id: 'scotland_unsupported',
        text: "Scottish Income Tax bands are not yet supported. The figures shown use England/Wales/NI bands and will be inaccurate for Scottish taxpayers. We're working on this — in the meantime, see gov.scot for official Scottish rates.",
        lastReviewed: '2026-09-02',
        links: [{ label: 'Scottish Income Tax rates', url: HMRC_LINKS.scottish_rates }],
        appliesTo: ['GB'],
    },
    tax_year_ending: {
        id: 'tax_year_ending',
        text: 'The 2026/27 UK tax year ends 5 April 2027. After that date, switch to 2027/28 estimates — bands and thresholds may change.',
        lastReviewed: '2026-09-02',
        links: [{ label: 'Income Tax rates and Personal Allowances', url: HMRC_LINKS.income_tax_rates }],
        appliesTo: ['GB'],
    },
    pension_treatment: {
        id: 'pension_treatment',
        text: 'Pension contributions are treated as net-pay (deducted before tax). If your workplace pension uses relief-at-source, your actual tax position may differ.',
        lastReviewed: '2026-09-02',
        appliesTo: ['GB'],
    },
    ni_assumptions: {
        id: 'ni_assumptions',
        text: 'NI assumes Class 1 employee or Class 4 self-employed. Directors, salary sacrifice arrangements, and split-tax-code edge cases are not modelled.',
        lastReviewed: '2026-09-02',
        appliesTo: ['GB'],
    },
    marriage_allowance_eligibility: {
        id: 'marriage_allowance_eligibility',
        text: 'Marriage Allowance has eligibility rules — the recipient must be a basic-rate taxpayer and the donor must earn below the personal allowance. Check eligibility before claiming.',
        lastReviewed: '2026-09-02',
        links: [{ label: 'Marriage Allowance', url: HMRC_LINKS.marriage_allowance }],
        appliesTo: ['GB'],
    },
    student_loan_plan_eligibility: {
        id: 'student_loan_plan_eligibility',
        text: "Plan eligibility depends on when and where you studied. Check your plan on the gov.uk repayment page if you're unsure.",
        lastReviewed: '2026-09-02',
        links: [{ label: 'Student loan repayment plans', url: HMRC_LINKS.student_loan_plans }],
        appliesTo: ['GB'],
    },
};
