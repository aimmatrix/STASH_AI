/** Keep in sync with lib/tax/hmrcKnowledge.ts — used by gemini-proxy uk_tax_chat. */

export interface HmrcReferenceDoc {
    id: string;
    title: string;
    url: string;
    section: string;
    summary: string;
}

export const HMRC_REFERENCE_DOCS: HmrcReferenceDoc[] = [
    {
        id: 'income_tax_rates',
        title: 'Income Tax rates and Personal Allowances',
        url: 'https://www.gov.uk/income-tax-rates',
        section: 'Income Tax',
        summary:
            '2025/26 personal allowance £12,570. Basic rate 20% on taxable income up to £37,700 above the allowance; higher 40% up to £125,140; additional 45% above. Allowance tapers by £1 per £2 of income over £100,000.',
    },
    {
        id: 'personal_allowance',
        title: 'Tax-free and personal allowances',
        url: 'https://www.gov.uk/income-tax-rates/tax-free-and-personal-allowances',
        section: 'Income Tax',
        summary:
            'Most taxpayers get the standard personal allowance. It reduces for adjusted net income over £100,000 and can reach zero at £125,140.',
    },
    {
        id: 'marriage_allowance',
        title: 'Marriage Allowance',
        url: 'https://www.gov.uk/marriage-allowance',
        section: 'Allowances',
        summary:
            'Lets a non-taxpaying spouse/civil partner transfer £1,260 of their personal allowance. Recipient must be a basic-rate taxpayer; donor must earn below the personal allowance.',
    },
    {
        id: 'student_loan_plans',
        title: 'Student loan repayment plans',
        url: 'https://www.gov.uk/repaying-your-student-loan/which-repayment-plan-you-are-on',
        section: 'Student loans',
        summary:
            'Repayment thresholds and rates depend on plan (Plan 1, 2, 4, 5, Postgraduate). Plan choice depends on when and where you studied — check gov.uk if unsure.',
    },
    {
        id: 'ni_class1',
        title: 'National Insurance rates (Class 1 employees)',
        url: 'https://www.gov.uk/national-insurance-rates-letters',
        section: 'National Insurance',
        summary:
            'Class 1 employee NI: 8% between primary threshold and upper earnings limit, 2% above UEL for 2025/26. Thresholds align with personal allowance region rules.',
    },
    {
        id: 'ni_class4',
        title: 'Self-employed National Insurance',
        url: 'https://www.gov.uk/self-employed-national-insurance-rates',
        section: 'National Insurance',
        summary:
            'Self-employed may pay Class 2 (if profits above small profits threshold) and Class 4 on profits. Class 4 is 6% between lower and upper profits limits, 2% above.',
    },
    {
        id: 'trading_allowance',
        title: 'Trading allowance',
        url: 'https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income',
        section: 'Self-employment',
        summary:
            '£1,000 trading allowance for self-employment/property income. If used, you cannot deduct the same £1,000 as expenses — choose allowance OR expenses, whichever is better.',
    },
    {
        id: 'self_employment_expenses',
        title: 'Expenses if you are self-employed',
        url: 'https://www.gov.uk/expenses-if-youre-self-employed',
        section: 'Self-employment',
        summary:
            'Allowable expenses must be wholly and exclusively for business. Capital items may follow different rules (capital allowances). Keep records for Self Assessment.',
    },
    {
        id: 'self_assessment',
        title: 'Self Assessment tax returns',
        url: 'https://www.gov.uk/self-assessment-tax-returns',
        section: 'Self Assessment',
        summary:
            'Register by 5 October after the tax year you need to declare. Online deadline 31 January after the tax year ends. Payments on account may apply.',
    },
    {
        id: 'pension_tax_relief',
        title: 'Tax relief on pension contributions',
        url: 'https://www.gov.uk/tax-on-your-private-pension-contributions',
        section: 'Pensions',
        summary:
            'Workplace schemes may use net pay (deducted before tax) or relief at source (basic rate added by provider). Annual allowance and tapered allowance rules apply for high earners.',
    },
    {
        id: 'scottish_rates',
        title: 'Scottish Income Tax',
        url: 'https://www.gov.scot/policies/taxes/income-tax/',
        section: 'Scottish taxpayers',
        summary:
            'Scottish taxpayers use Scottish bands and rates set by Scottish Parliament. Personal allowance is UK-wide but band thresholds differ from England/Wales/NI.',
    },
    {
        id: 'tax_codes',
        title: 'Tax codes and PAYE',
        url: 'https://www.gov.uk/tax-codes',
        section: 'PAYE',
        summary:
            'PAYE tax code tells employer how much tax-free pay to apply. Emergency codes, K codes, and under/overpayment adjustments are common reasons codes change mid-year.',
    },
    {
        id: 'tax_year_dates',
        title: 'UK tax year dates',
        url: 'https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past',
        section: 'Tax year',
        summary:
            'UK tax year runs 6 April to 5 April. 2025/26 ends 5 April 2026. Rates and thresholds can change each April — always confirm the year you are asking about.',
    },
];

export function buildHmrcKnowledgeContext(): string {
    return HMRC_REFERENCE_DOCS.map(
        (doc) =>
            `[ref:${doc.id}] ${doc.section} — ${doc.title}\nURL: ${doc.url}\nSummary: ${doc.summary}`,
    ).join('\n\n');
}
