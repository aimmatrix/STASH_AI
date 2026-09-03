/**
 * Single source of truth for the curated gov.uk / HMRC topics the tax assistant
 * may cite. Imported by BOTH the Deno edge function (gemini-proxy `tax_chat`)
 * and the React Native client (lib/tax/regions/data/gb.ts), the same way
 * lib/authValidation.ts imports _shared/emailValidation.ts. There is no
 * client-side copy — the former lib/tax/hmrcKnowledge.ts was deleted.
 */

export interface HmrcReferenceDoc {
    id: string;
    title: string;
    url: string;
    section: string;
    summary: string;
}

/** Legacy alias — the deleted client copy called this type `HmrcReference`. */
export type HmrcReference = HmrcReferenceDoc;

export const HMRC_REFERENCE_DOCS: HmrcReferenceDoc[] = [
    {
        id: 'income_tax_rates',
        title: 'Income Tax rates and Personal Allowances',
        url: 'https://www.gov.uk/income-tax-rates',
        section: 'Income Tax',
        summary:
            '2026/27 personal allowance £12,570 (frozen). Basic rate 20% on taxable income up to £37,700 above the allowance (total income £12,571–£50,270); higher 40% to £125,140; additional 45% above. Allowance tapers by £1 per £2 of adjusted net income over £100,000, nil at £125,140. Dividend rates rose from 6 April 2026 to 10.75% basic / 35.75% higher / 39.35% additional, with a £500 dividend allowance. Starting rate for savings 0% on up to £5,000; personal savings allowance £1,000 basic-rate, £500 higher-rate, £0 additional-rate.',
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
            '2026/27 annual repayment thresholds: Plan 1 £26,900, Plan 2 £29,385, Plan 4 £33,795 and Plan 5 £25,000, each repaid at 9% of income above the threshold; Postgraduate Loan £21,000 at 6%. Plan 5 statutory deductions began in April 2026. Plan choice depends on when and where you studied — check gov.uk if unsure.',
    },
    {
        id: 'ni_class1',
        title: 'National Insurance rates (Class 1 employees)',
        url: 'https://www.gov.uk/national-insurance-rates-letters',
        section: 'National Insurance',
        summary:
            'Class 1 employee NI 2026/27: 8% between the primary threshold (£12,570/yr, £1,048/mo, £242/wk) and the upper earnings limit (£50,270/yr, £4,189/mo, £967/wk), then 2% above the UEL. Both thresholds are frozen at their 2025/26 levels.',
    },
    {
        id: 'ni_class4',
        title: 'Self-employed National Insurance',
        url: 'https://www.gov.uk/self-employed-national-insurance-rates',
        section: 'National Insurance',
        summary:
            'Self-employed may pay Class 2 (if profits are above the small profits threshold) and Class 4 on profits. For 2026/27 Class 4 is 6% on profits between the lower profits limit (£12,570) and the upper profits limit (£50,270), then 2% above.',
    },
    {
        id: 'trading_allowance',
        title: 'Trading allowance',
        url: 'https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income',
        section: 'Self-employment',
        summary:
            '£1,000 trading allowance for self-employment income and a separate £1,000 property allowance. If the allowance is used you cannot also deduct expenses against that income — choose the allowance OR expenses, whichever is better.',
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
            'Register by 5 October after the tax year you need to declare; the online filing and payment deadline is 31 January after the tax year ends and the paper deadline is 31 October. For the 2025/26 tax year that means 31 January 2027 online. Payments on account may apply. Confirm exact dates for a future tax year on gov.uk.',
    },
    {
        id: 'pension_tax_relief',
        title: 'Tax relief on pension contributions',
        // gov.uk retired /tax-on-your-private-pension-contributions (404); the live
        // guide is /tax-on-your-private-pension. Re-checked 2026-09-02.
        url: 'https://www.gov.uk/tax-on-your-private-pension',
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
            'Scottish taxpayers use Scottish bands and rates set by the Scottish Parliament; the £12,570 personal allowance is UK-wide but the bands differ. 2026/27 Scottish rates: starter 19% £12,571–£16,537; basic 20% £16,538–£29,526; intermediate 21% £29,527–£43,662; higher 42% £43,663–£75,000; advanced 45% £75,001–£125,140; top 48% above £125,140. National Insurance is NOT devolved — the UK-wide Class 1 thresholds and rates still apply.',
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
            'The UK tax year runs 6 April to 5 April. The current tax year is 2026/27: it started 6 April 2026 and ends 5 April 2027. Rates and thresholds can change each April — always confirm which year the question is about.',
    },
];

/** Legacy alias — the deleted client copy called this array `HMRC_REFERENCES`. */
export const HMRC_REFERENCES: HmrcReference[] = HMRC_REFERENCE_DOCS;

export const HMRC_REF_BY_ID: Record<string, HmrcReferenceDoc> = Object.fromEntries(
    HMRC_REFERENCE_DOCS.map((ref) => [ref.id, ref]),
);

export function buildHmrcKnowledgeContext(): string {
    return HMRC_REFERENCE_DOCS.map(
        (doc) =>
            `[ref:${doc.id}] ${doc.section} — ${doc.title}\nURL: ${doc.url}\nSummary: ${doc.summary}`,
    ).join('\n\n');
}
