/**
 * Per-region tax reference knowledge — used by gemini-proxy `tax_chat`.
 * Mirrors the shape of hmrcKnowledge.ts but keyed by ISO country code.
 *
 * Built from the verified research files in lib/tax/.research/*.json.
 * Each region's `refs` are the citations from that file (id/title/url/section/summary
 * verbatim); `scope` is a one-paragraph summary of that country's key current
 * figures (bands, allowance, social security) drawn from the same JSON.
 *
 * Keep in sync with lib/tax/.research/<CODE>.json.
 *
 * GB is the exception: its refs are not hand-written here but mapped straight from
 * HMRC_REFERENCE_DOCS in ./hmrcKnowledge.ts, which is the single source of truth the
 * client (lib/tax/regions/data/gb.ts) also reads. That is what lets one `tax_chat`
 * action serve every region including the UK — the [ref:id] tokens the model emits
 * resolve identically on both sides.
 */

import { HMRC_REFERENCE_DOCS } from './hmrcKnowledge.ts';

export interface RegionTaxReferenceDoc {
    id: string;
    title: string;
    url: string;
    section: string;
    summary: string;
}

export interface RegionTaxKnowledgeEntry {
    name: string;
    taxYear: string;
    scope: string;
    refs: RegionTaxReferenceDoc[];
}

export const REGION_TAX_KNOWLEDGE: Record<string, RegionTaxKnowledgeEntry> = {
    AU: {
        name: 'Australia',
        taxYear: '2026–27',
        scope:
            'Australian resident individual income tax for 1 July 2026 to 30 June 2027. The first AUD 18,200 is tax-free; rates are 15% from AUD 18,201 to 45,000, 30% to 135,000, 37% to 190,000 and 45% above. The non-refundable Low Income Tax Offset is up to AUD 700 and tapers to nil at AUD 66,667. The ordinary Medicare levy is 2%, with no levy for a single non-senior taxpayer through AUD 28,011 and a 10% phase-in to AUD 35,013. Excludes Medicare levy surcharge, HELP/study-loan repayments, deductions, other offsets, and non-resident or working-holiday-maker rules.',
        refs: [
            {
                id: 'income_tax_rates_act_2026_27',
                title: 'Income Tax Rates Act 1986 — Schedule 7 resident rates',
                url: 'https://www.legislation.gov.au/C2004A03348/2026-07-01/2026-07-01/text/original/epub/OEBPS/document_1/document_1.html',
                section: 'Schedule 7, Part I — 2026–27 resident taxpayers',
                summary:
                    'Sets the 2026–27 resident rates: 15% above the AUD 18,200 tax-free threshold to AUD 45,000; 30% to AUD 135,000; 37% to AUD 190,000; and 45% above.',
            },
            {
                id: 'ato_2026_withholding_schedule',
                title: 'Taxation Administration (Withholding Schedules) Instrument 2026',
                url: 'https://www.legislation.gov.au/F2026L00716/asmade/2026-06-12/text/original/epub/OEBPS/document_1/document_1.html',
                section: 'Medicare levy parameters for 2026–27',
                summary:
                    'Confirms the ordinary 2% Medicare levy, no levy through AUD 28,011 and the 10% phase-in until AUD 35,013 for a single taxpayer.',
            },
            {
                id: 'income_tax_assessment_act_lito',
                title: 'Income Tax Assessment Act 1997 — Low Income tax offset',
                url: 'https://www.legislation.gov.au/C2004A05138/2026-06-27/2026-06-27/text/original/pdf/2',
                section: 'Subdivision 61-D, sections 61-110 and 61-115',
                summary:
                    'LITO is AUD 700 through AUD 37,500, reduces by 5% to AUD 325 at AUD 45,000, then by 1.5% to nil at AUD 66,667.',
            },
        ],
    },
    US: {
        name: 'United States',
        taxYear: '2026',
        scope:
            'US FEDERAL personal income tax (single-filer model) for tax year 2026 per IRS Rev. Proc. 2025-32. Standard deduction $16,100 single ($32,200 married filing jointly, $24,150 head of household); no personal exemption. Seven progressive brackets on taxable income (after the standard deduction): 10% to $12,400; 12% to $50,400; 22% to $105,700; 24% to $201,775; 32% to $256,225; 35% to $640,600; 37% above. Federal FICA payroll: Social Security (OASDI) 6.2% on wages up to the 2026 base of $184,500 (max employee $11,439); Medicare 1.45% on all wages (no cap); Additional Medicare Tax 0.9% on wages above $200,000 (single/employer-withholding threshold). State and local income taxes are excluded.',
        refs: [
            {
                id: 'irs_2026_inflation_adjustments',
                title: 'IRS releases tax inflation adjustments for tax year 2026, including amendments from the One, Big, Beautiful Bill',
                url: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
                section: 'Standard deduction; Marginal rates',
                summary:
                    'Tax year 2026 standard deduction: $16,100 single / married filing separately, $32,200 married filing jointly, $24,150 head of household. Marginal rates (single, taxable income): 10% to $12,400; 12% over $12,400; 22% over $50,400; 24% over $105,700; 32% over $201,775; 35% over $256,225; 37% over $640,600. Announced 2025-10-09 as IR-2025-103.',
            },
            {
                id: 'irs_rev_proc_2025_32',
                title: 'Rev. Proc. 2025-32 (tax year 2026 inflation adjustments)',
                url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
                section: 'Section 2.01 Tax rate tables; Section 2.15 Standard deduction',
                summary:
                    'Official revenue procedure setting the tax year 2026 inflation-adjusted amounts, including the seven marginal rate brackets (10/12/22/24/32/35/37%) by filing status and the standard deduction amounts ($16,100 single, $32,200 MFJ, $24,150 HoH).',
            },
            {
                id: 'irs_topic_751_fica_rates',
                title: 'Topic no. 751, Social Security and Medicare withholding rates',
                url: 'https://www.irs.gov/taxtopics/tc751',
                section: 'Social Security and Medicare withholding rates',
                summary:
                    'Employee Social Security (OASDI) rate 6.2% (combined 12.4%) on wages up to the 2026 wage base of $184,500; Medicare rate 1.45% (combined 2.9%) on all wages with no cap; Additional Medicare Tax 0.9% withheld on wages over $200,000.',
            },
            {
                id: 'ssa_2026_cola_factsheet',
                title: '2026 Cost-of-Living Adjustment (COLA) Fact Sheet',
                url: 'https://www.ssa.gov/news/en/cola/factsheets/2026.html',
                section: 'Tax Rates / Maximum Taxable Earnings',
                summary:
                    'For 2026 the maximum earnings subject to Social Security tax (contribution and benefit base) rises to $184,500 from $176,100 in 2025. OASDI employee rate is 6.2%; Medicare has no taxable-earnings cap.',
            },
            {
                id: 'ssa_contribution_benefit_base',
                title: 'Contribution and Benefit Base',
                url: 'https://www.ssa.gov/oact/cola/cbb.html',
                section: 'Contribution and benefit base table',
                summary:
                    'The Social Security contribution and benefit base (taxable maximum) is $184,500 for 2026 ($176,100 for 2025). The OASDI tax rate applies to earnings up to this base.',
            },
            {
                id: 'irs_topic_560_additional_medicare',
                title: 'Topic no. 560, Additional Medicare Tax',
                url: 'https://www.irs.gov/taxtopics/tc560',
                section: 'Additional Medicare Tax rate and thresholds',
                summary:
                    'Additional Medicare Tax is 0.9% on wages/self-employment income above filing-status thresholds: $200,000 single/HoH, $250,000 married filing jointly, $125,000 married filing separately. Employers withhold on wages over $200,000 regardless of filing status; no employer match.',
            },
            {
                id: 'irs_federal_rates_brackets',
                title: 'Federal income tax rates and brackets',
                url: 'https://www.irs.gov/filing/federal-income-tax-rates-and-brackets',
                section: 'Federal income tax rates and brackets',
                summary:
                    'Confirms the US uses a seven-bracket progressive structure (10, 12, 22, 24, 32, 35, 37%) applied to taxable income after the standard deduction, with thresholds varying by filing status.',
            },
        ],
    },

    CA: {
        name: 'Canada',
        taxYear: '2026',
        scope:
            'Canada FEDERAL personal income tax for the 2026 calendar year (provincial/territorial tax excluded). Federal Basic Personal Amount (a 14% non-refundable credit, approximated as a tax-free allowance) is a maximum $16,452, tapering to a $14,829 floor between net income of $181,440 and $258,482. Federal marginal rates on taxable income: 14% on the first $58,523 (lowest rate cut from 15% effective 1 Jan 2026); 20.5% to $117,045; 26% to $181,440; 29% to $258,482; 33% above. Employee payroll: CPP base 5.95% on pensionable earnings between $3,500 and the YMPE of $74,600 (max $4,230.45); CPP2 4% between $74,600 and $85,000 (max $416.00); Employment Insurance 1.63% on insurable earnings up to $68,900 (max $1,123.07). Quebec QPP/QPIP and lower Quebec EI rate are not modelled.',
        refs: [
            {
                id: 'federal_income_tax_rates',
                title: 'Tax rates and income brackets for individuals - Canada.ca (CRA)',
                url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/frequently-asked-questions-individuals/canadian-income-tax-rates-individuals-current-previous-years.html',
                section: 'Federal tax rates for 2026',
                summary:
                    '2026 federal marginal rates and thresholds: 14% on first $58,523; 20.5% on $58,523-$117,045; 26% on $117,045-$181,440; 29% on $181,440-$258,482; 33% above $258,482. Lowest rate reduced to 14% effective 1 Jan 2026; thresholds indexed 2.0%.',
            },
            {
                id: 'payroll_deductions_formulas_t4127',
                title: 'Payroll Deductions Formulas (T4127) - 122nd Edition Effective January 1, 2026 - Canada.ca (CRA)',
                url: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
                section: 'Federal income tax rates and thresholds; Basic Personal Amount (BPAF)',
                summary:
                    'Confirms 2026 federal bracket thresholds and rates and the federal Basic Personal Amount: maximum $16,452, base/minimum $14,829, reduced over net income $181,440 to $258,482 (federal indexing factor 2.0%).',
            },
            {
                id: 'basic_personal_amount',
                title: 'TD1 Personal Tax Credits Return / CRA Basic Personal Amount 2026 - Canada.ca',
                url: 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/income-tax/reducing-remuneration-subject-income-tax.html',
                section: 'Federal Basic Personal Amount for 2026',
                summary:
                    '2026 federal Basic Personal Amount: full $16,452 for net income up to $181,440, reduced to a floor of $14,829 at net income of $258,482 and above. Claimed as a non-refundable tax credit at the 14% rate.',
            },
            {
                id: 'cpp_contribution_rates',
                title: 'CPP contribution rates, maximums and exemptions - Canada.ca (CRA)',
                url: 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/canada-pension-plan-cpp/cpp-contribution-rates-maximums-exemptions.html',
                section: '2026 CPP rates and maximums',
                summary:
                    '2026 base CPP employee rate 5.95%; basic exemption $3,500; YMPE $74,600; maximum employee contribution $4,230.45 (employer matches; self-employed 11.90%).',
            },
            {
                id: 'cpp2_contribution_rates',
                title: 'Second additional CPP (CPP2) contribution rates and maximums - Canada.ca (CRA)',
                url: 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/calculating-deductions/making-deductions/second-additional-cpp-contribution-rates-maximums.html',
                section: '2026 CPP2 rates and maximums',
                summary:
                    '2026 CPP2 employee rate 4% on earnings between the YMPE ($74,600) and the YAMPE second ceiling ($85,000); maximum employee CPP2 contribution $416.00.',
            },
            {
                id: 'ei_premium_rates',
                title: 'EI premium rates and maximums - Canada.ca (CRA)',
                url: 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/employment-insurance-ei/ei-premium-rates-maximums.html',
                section: '2026 EI rates and maximum insurable earnings',
                summary:
                    '2026 EI employee premium rate $1.63 per $100 (1.63%); maximum insurable earnings $68,900; maximum annual employee premium $1,123.07. Quebec employee rate $1.30 per $100 (differs due to QPIP).',
            },
            {
                id: 'ei_max_insurable_earnings_notice',
                title: 'Employment Insurance - Important notice about maximum insurable earnings for 2026 - Canada.ca (ESDC/CEIC)',
                url: 'https://www.canada.ca/en/employment-social-development/programs/ei/ei-list/ei-employers/premium-reduction-program/2026-maximum-insurable-earnings.html',
                section: '2026 Maximum Insurable Earnings',
                summary:
                    'CEIC set the 2026 maximum insurable earnings at $68,900 (up from $65,700 in 2025) and the employee premium rate at $1.63 per $100 of insurable earnings.',
            },
        ],
    },

    NG: {
        name: 'Nigeria',
        taxYear: '2026',
        scope:
            'Nigeria personal income tax for the 2026 year of assessment under the Nigeria Tax Act 2025 (effective 1 Jan 2026), administered by the Nigeria Revenue Service. No separate personal allowance — the first NGN 800,000 of chargeable income is taxed at 0% and acts as the tax-free threshold (the old Consolidated Relief Allowance is abolished; a new rent relief of the lower of NGN 500,000 or 20% of annual rent applies). Six progressive bands on chargeable income: 0% to NGN 800,000; 15% to NGN 3,000,000; 18% to NGN 12,000,000; 21% to NGN 25,000,000; 23% to NGN 50,000,000; 25% above. Employee contributions (deductible before banding): Contributory Pension Scheme minimum 8% of emoluments (employer 10%); National Housing Fund 2.5% of basic salary (mandatory for public-sector employees and the self-employed, voluntary for private-sector employees since the Business Facilitation Act 2022).',
        refs: [
            {
                id: 'nta_2025_act_pdf_citn',
                title: 'Nigeria Tax Act, 2025 (Act No. 7 of 2025) — full Act text (CITN portal)',
                url: 'https://portal.citn.org/wp-content/uploads/2026/03/NIGERIA-TAX-ACT-2025.pdf',
                section: 'Personal Income Tax — rate schedule (Fourth Schedule)',
                summary:
                    'Full text of the consolidating tax law in force from 1 Jan 2026, hosted by the Chartered Institute of Taxation of Nigeria (CITN). PIT rate schedule: first NGN 800,000 at 0%; next NGN 2.2m at 15%; next NGN 9m at 18%; next NGN 13m at 21%; next NGN 25m at 23%; above NGN 50m at 25%. Introduces rent relief (lower of NGN 500,000 or 20% of annual rent) and abolishes the Consolidated Relief Allowance. (Replaces the prior irs.gm.gov.ng mirror, which is not an official Nigerian government domain.)',
            },
            {
                id: 'pwc_nigeria_pit_rates',
                title: 'PwC Worldwide Tax Summaries — Nigeria: Taxes on personal income',
                url: 'https://taxsummaries.pwc.com/nigeria/individual/taxes-on-personal-income',
                section: 'Personal income tax rates (2026)',
                summary:
                    'Authoritative cross-check (page last reviewed 29 May 2026). Sets out the NTA 2025 PIT table exactly: first NGN 800,000 at 0%, next NGN 2.2m at 15%, next NGN 9m at 18%, next NGN 13m at 21%, next NGN 25m at 23%, above NGN 50m at 25%. Notes employees earning no more than the NGN 70,000 minimum wage are not liable to PAYE.',
            },
            {
                id: 'kpmg_nigeria_pit_reform',
                title: 'KPMG GMS Flash Alert 2025-168 — Nigeria: Reforms of the Personal Income Tax Regime',
                url: 'https://kpmg.com/xx/en/our-insights/gms-flash-alert/flash-alert-2025-168.html',
                section: 'Personal income tax rate bands and reliefs',
                summary:
                    'Independent confirmation of the six PIT bands (0%/15%/18%/21%/23%/25%) effective 1 January 2026, the NGN 800,000 0% threshold, abolition of the Consolidated Relief Allowance, and the new rent relief of 20% of annual rent capped at NGN 500,000.',
            },
            {
                id: 'ey_nta_2025_highlights',
                title: 'EY — Nigeria Tax Act 2025 has been signed (highlights)',
                url: 'https://www.ey.com/en_gl/technical/tax-alerts/nigeria-tax-act-2025-has-been-signed-highlights',
                section: 'Personal income tax highlights',
                summary:
                    'Confirms the 0%–25% progressive PIT structure, the replacement of the Consolidated Relief Allowance with rent relief (20% of rent, up to a maximum of NGN 500,000), and the 1 January 2026 effective date.',
            },
            {
                id: 'pra_2014_pdf',
                title: 'Pension Reform Act 2014 (full text, PenCom)',
                url: 'https://www.pencom.gov.ng/wp-content/uploads/2018/01/PRA_2014.pdf',
                section: 'Section 4(1) — Rate of contribution',
                summary:
                    "Section 4(1) sets the mandatory minimum contributions to the Contributory Pension Scheme at a minimum of 10% (employer) and 8% (employee) of the employee's monthly emoluments (basic + housing + transport allowances); where the employer bears the whole cost, not less than 20%. Covers employers with 15 or more employees. (Replaces the stale PenCom FAQ page, which still quotes the superseded PRA 2004 rate of 7.5%.)",
            },
            {
                id: 'pwc_nigeria_other_taxes',
                title: 'PwC Worldwide Tax Summaries — Nigeria: Other taxes (pension & NHF)',
                url: 'https://taxsummaries.pwc.com/nigeria/individual/other-taxes',
                section: 'Pension contributions and National Housing Fund',
                summary:
                    'Confirms Contributory Pension Scheme minimum of 18% of emoluments (10% employer, 8% employee, or 20% if employer-borne), and NHF at 2.5% of monthly income — mandatory for public-sector employees and self-employed, voluntary for private-sector employees since the Business Facilitation Act 2022. Contributions are deductible for PIT purposes.',
            },
            {
                id: 'fmbn_nhf',
                title: 'Federal Mortgage Bank of Nigeria — National Housing Fund scheme FAQs',
                // The old /National%20Housing%20Fund/nhf.php path 404s since FMBN
                // rebuilt its site; this is the live NHF scheme page. 2026-09-02.
                url: 'https://fmbn.gov.ng/products/nhf-scheme/faqs',
                section: 'NHF contribution rate (NHF Act 1992)',
                summary:
                    'FMBN states the NHF contribution as 2.5% of monthly gross salary or income, deducted by the employer and remitted to the Fund under the National Housing Fund Act No. 3 of 1992. The Business Facilitation Act 2022 made NHF non-compulsory for private-sector employees.',
            },
            {
                id: 'nmw_amendment_act_2024',
                title: 'National Minimum Wage (Amendment) Act 2024',
                url: 'https://pavestoneslegal.com/wp-content/uploads/2024/08/The-National-Minimum-Wage-Amendment-Act-2024.pdf',
                section: 'National minimum wage rate',
                summary:
                    'Sets the national minimum wage at NGN 70,000 per month (signed July 2024), the figure used for the PAYE minimum-wage exemption under NTA 2025.',
            },
        ],
    },

    AE: {
        name: 'United Arab Emirates',
        taxYear: '2026',
        scope:
            'The UAE levies NO personal income tax on individuals: there are no income tax bands, no personal allowance, no standard deduction and no tax credits. Salary, wages, personal investment income and personal real-estate income of natural persons are entirely outside the tax net (net pay equals gross pay for most residents). Reports of a UAE personal income tax starting 1 January 2026 are unverified and contradicted by official sources. A 9% federal Corporate Tax (0% up to AED 375,000 taxable income) is a BUSINESS tax that can touch a self-employed natural person only on business income where turnover exceeds AED 1,000,000/year — never on employment salary. Mandatory GPSSA social-security contributions apply ONLY to UAE/GCC nationals (employee 5% legacy regime / 11% for new entrants from 31 Oct 2023); expatriate workers pay no social security and instead receive an end-of-service gratuity. VAT (5%) and excise tax are indirect consumption taxes, not income tax.',
        refs: [
            {
                id: 'uae_income_tax_individuals',
                title: 'Other taxes - The Official Portal of the UAE Government',
                // The dedicated .../other-taxes/income-tax page was folded into the
                // parent "Other taxes" page and now 404s. Re-checked 2026-09-02: the
                // live page still carries "The UAE does not levy income tax on individuals."
                url: 'https://u.ae/en/information-and-services/finance-and-investment/taxation/other-taxes',
                section: 'Other taxes > Income tax',
                summary:
                    'The UAE Federal Government\'s official portal states that the UAE does not levy income tax on individuals. There is no personal income tax, no bands, and no personal allowance for natural persons.',
            },
            {
                id: 'uae_taxation_overview',
                title: 'Taxation - The Official Platform of the UAE Government',
                url: 'https://u.ae/en/information-and-services/finance-and-investment/taxation',
                section: 'Finance and investment > Taxation',
                summary:
                    'Confirms the UAE does not levy income tax on individuals; instead it levies 5% VAT on goods and services (borne by the end consumer), excise tax on health-harmful goods, and corporate tax. No personal income tax exists.',
            },
            {
                id: 'pwc_uae_individual_income_tax',
                title: 'United Arab Emirates - Individual - Taxes on personal income (PwC Worldwide Tax Summaries)',
                url: 'https://taxsummaries.pwc.com/united-arab-emirates/individual/taxes-on-personal-income',
                section: 'Individual > Taxes on personal income',
                summary:
                    "States 'There is currently no personal income tax in the United Arab Emirates' and that there are no individual tax registration or reporting obligations. Confirms (as of 2026) no new personal income tax has been introduced for individuals.",
            },
            {
                id: 'uae_vat_mof',
                title: 'Value Added Tax (VAT) - UAE Ministry of Finance',
                url: 'https://mof.gov.ae/en/public-finance/tax/vat/',
                section: 'Public finance > Tax > VAT',
                summary:
                    'VAT was introduced across the UAE on 1 January 2018 at a standard rate of 5%. Mandatory registration threshold is AED 375,000 of taxable supplies and imports; voluntary registration threshold is AED 187,500.',
            },
            {
                id: 'uae_corporate_tax_natural_person',
                title: 'Basis of Taxation - Natural Person (Federal Tax Authority)',
                url: 'https://tax.gov.ae/en/taxes/corporate.tax/corporate.tax.topics/basis.of.taxation.natural.person.aspx',
                section: 'Corporate Tax Topics > Basis of Taxation - Natural Person',
                summary:
                    'Corporate Tax (0% up to AED 375,000 taxable income, 9% above) applies to a natural person only on income from a Business or Business Activity in the UAE, and only where turnover exceeds AED 1,000,000 per calendar year. Wages/salary, personal investment income and personal real-estate investment income are NOT subject to Corporate Tax.',
            },
            {
                id: 'uae_corporate_tax_mof_intro',
                title: 'The Ministry of Finance announces the introduction of a Corporate Tax in the UAE',
                url: 'https://mof.gov.ae/en/news/the-ministry-of-finance-announces-the-introduction-of-a-corporate-tax-in-the-uae/',
                section: 'News > Corporate Tax announcement',
                summary:
                    'Corporate Tax is levied at a headline rate of 9% on taxable income exceeding AED 375,000, with a 0% rate on taxable income up to AED 375,000. It is a business tax, not a personal income tax, and applies to financial years starting on or after 1 June 2023.',
            },
            {
                id: 'pwc_uae_social_security',
                title: 'United Arab Emirates - Individual - Other taxes (PwC Worldwide Tax Summaries)',
                // Replaces the u.ae "Pensions and social security for UAE citizens"
                // page, which 404s since the portal dropped the whole
                // /jobs/working-in-uae-government-sector/ branch (checked 2026-09-02).
                // No live u.ae equivalent was found; GPSSA's own pages are behind a
                // bot-blocking WAF, so this is the verifiable source for the rates.
                url: 'https://taxsummaries.pwc.com/united-arab-emirates/individual/other-taxes',
                section: 'Individual > Other taxes > Social security contributions',
                summary:
                    'Social security applies ONLY to UAE and other GCC national employees; non-GCC nationals pay no social security in the UAE. For UAE nationals the legacy total is 20% of gross remuneration stated in the employment contract — employee 5%, employer 12.5%, government 2.5%. Abu Dhabi applies 26% (employer 15%, government 6%, employee still 5%). Other GCC nationals contribute under their home country\'s rules. Last reviewed 12 March 2026.',
            },
            {
                id: 'uae_gpssa_law57_features',
                title: 'GPSSA reviews the most prominent features of Federal Law No. (57) of 2023 - General Pension and Social Security Authority',
                url: 'https://www.gpssa.gov.ae/pages/en/media-center/news/gpssa-reviews-most-prominent-features-federal-law-no-57-2023',
                section: 'GPSSA Media Center > News',
                summary:
                    'Under Federal Decree-Law No. 57 of 2023 (new entrants from 31 Oct 2023) the total contribution is 26%: employee 11%, employer 15%. For private-sector Emiratis earning below AED 20,000, the government bears 2.5% of the employer\'s share (employer then pays 12.5%). The private-sector contribution-account salary ranges between AED 3,000 (floor) and AED 70,000 (cap, raised from AED 50,000); government-sector cap is AED 100,000.',
            },
            {
                id: 'uae_expat_no_pension',
                title: 'Pension schemes for expatriate workers in private and government sectors - UAE Government Portal',
                url: 'https://u.ae/en/information-and-services/moving-to-the-uae/expatriates-working-in-the-uae/pension-schemes-for-expatriate-workers',
                section: 'Moving to the UAE > Expatriates working in the UAE > Pension schemes',
                summary:
                    "There are no pension/social security schemes for expatriate (non-GCC) workers in the UAE. Expatriates pay no social-security contributions; instead they receive an end-of-service gratuity based on years of service (21 days' pay per year for years 1-5, 30 days' pay per year thereafter).",
            },
        ],
    },

    TR: {
        name: 'Turkey',
        taxYear: '2026',
        scope:
            'Turkey personal income tax for the 2026 calendar year per the official GIB tariff (Art. 103, Law No. 193). No general tax-free personal allowance — instead the portion of wage income equal to the gross minimum wage (33,030 TL/month, 396,360 TL/year) is exempt for all employees (2026 annual income-tax exemption 57,881.23 TL). Progressive WAGE-income bands on taxable wages (gross pay less the 14% SGK + 1% unemployment employee contributions): 15% to 190,000 TL; 20% to 400,000 TL; 27% to 1,500,000 TL (wider wage band); 35% to 5,300,000 TL; 40% above. Employee social security: SGK disability/old-age/death 9% + general health 5% (= 14% SGK) plus unemployment 1% (total 15%), on monthly earnings between the floor (33,030 TL) and ceiling (297,270 TL = 9x minimum wage; annual ceiling 3,567,240 TL).',
        refs: [
            {
                id: 'gib_gelir_vergisi_tarifesi_2026',
                title: 'Gelir Vergisi Tarifesi 2026 (2026 Income Tax Tariff)',
                url: 'https://cdn.gib.gov.tr/api/gibportal-file/file/getFileResources?objectKey=arsiv%2Fyardim-kaynaklar%2Fyararli-bilgiler%2Fgelir-vergisi-tarifeleri%2Fgelir-vergisi-tarifesi-2026.pdf',
                section: 'Art. 103, Law No. 193 - 2026 tariff',
                summary:
                    'Official 2026 tariff (text extracted directly from the GIB PDF): up to 190,000 TL 15%; 190,000-400,000 20% (28,500 TL + 20%); 400,000-1,000,000 [wages to 1,500,000] 27% (70,500 TL + 27%); to 5,300,000 35% (non-wage 232,500 TL at 1,000,000; wages 367,500 TL at 1,500,000 + 35%); over 5,300,000 40% (non-wage 1,737,500 TL; wages 1,697,500 TL + 40%). Wage income (ucret) gets the wider 27% band to 1,500,000 TL.',
            },
            {
                id: 'gib_gelir_vergisi_tarifesi_2025',
                title: 'Gelir Vergisi Tarifesi 2025 (2025 Income Tax Tariff)',
                url: 'https://cdn.gib.gov.tr/api/gibportal-file/file/getFileResources?objectKey=arsiv%2Fyardim-kaynaklar%2Fyararli-bilgiler%2Fgelir-vergisi-tarifeleri%2Fgelir-vergisi-tarifesi-2025.pdf',
                section: 'Art. 103, Law No. 193 - 2025 tariff (prior year)',
                summary:
                    '2025 tariff (now superseded for current year): up to 158,000 TL 15%; 330,000 20% (23,700 TL); 800,000 [wages 1,200,000] 27% (58,100 TL); 4,300,000 35% (wages 293,000 TL at 1,200,000); over 4,300,000 40% (wages 1,378,000 TL). Provided for comparison/transition.',
            },
            {
                id: 'gib_ucret_geliri_vergi_rehberi_2025',
                title: 'Ucret Geliri Elde Edenler Icin Vergi Rehberi (Tax Guide for Wage Earners)',
                url: 'https://intvrg.gib.gov.tr/hazirbeyan/assets/pdf/2025UcretGeliriVergiRehberi.pdf',
                section: 'Wage income taxation, withholding & exemptions',
                summary:
                    'GIB official guide explaining wage (ucret) income taxation: taxable base is gross pay less employee SGK (14%) and unemployment (1%) contributions; progressive tariff applied; minimum-wage income tax exemption applied to all wage earners since 2022.',
            },
            {
                id: 'sgk_isveren_prim_oranlari_2026',
                title: 'SGK Isveren ve Sigortali Prim Oranlari (Employer/Employee Premium Rates) 2026',
                url: 'https://www.sgk.gov.tr/Content/Post/c7812ea8-5087-413f-aeb5-d3c1d153e11a/Isveren-Prim-Oranlari-2026-01-13-04-52-38',
                section: '4/a (SSK) premium rate breakdown',
                summary:
                    'Official SGK page (verified). Employee (sigortali) share for 4/a workers: disability/old-age/death 9% + general health insurance 5% = 14% SGK; short-term insurance 0% (employer); unemployment insurance 1%. Total employee deduction 15%.',
            },
            {
                id: 'sgk_taban_tavan_2026',
                title: '2026 SGK Prime Esas Kazanc Alt ve Ust Siniri (Earnings Floor & Ceiling)',
                url: 'https://www.turmob.org.tr/ekutuphane/Read/ee6f7739-85bc-417a-b3c6-3375282de56a',
                section: 'SGK earnings base from 01/01/2026',
                summary:
                    'Effective 01/01/2026: monthly SGK earnings floor (taban) 33,030 TL (= gross minimum wage), ceiling (tavan) 297,270 TL (= 9x minimum wage). Daily floor 1,101 TL / ceiling 9,909 TL. Annualised ceiling 3,567,240 TL, floor 396,360 TL. Cross-confirmed against EY Turkiye Sirkuler No. 54.',
            },
            {
                id: 'ey_turkiye_asgari_ucret_2026',
                title: 'EY Turkiye - Sosyal Guvenlik Sirkuler No: 54 (2026 minimum wage & SGK limits)',
                url: 'https://www.ey.com/tr_tr/services/tax/sosyal-guvenlikte-gundem/sirkuler/2025/sirkuler-no-54',
                section: '2026 asgari ucret & SGK taban/tavan',
                summary:
                    'Independent corroboration of the 2026 gross minimum wage (33,030 TL/mo) and SGK earnings limits: monthly floor 33,030 TL, monthly ceiling 297,270 TL, daily floor 1,101 TL, daily ceiling 9,909 TL; ceiling = 9x minimum wage.',
            },
            {
                id: 'pwc_turkey_personal_income',
                title: 'Turkey - Individual - Taxes on personal income (PwC Worldwide Tax Summaries)',
                url: 'https://taxsummaries.pwc.com/turkey/individual/taxes-on-personal-income',
                section: 'Personal income tax rates & social security',
                summary:
                    "Secondary corroboration of Turkey's progressive PIT (15-40%) with wider wage-income bands, 14% employee SGK + 1% unemployment, and SGK ceiling at 9x the minimum wage. Used only to cross-check the official GIB/SGK figures.",
            },
        ],
    },

    DE: {
        name: 'Germany',
        taxYear: '2026',
        scope:
            'Germany income tax (Einkommensteuer, §32a EStG) for the 2026 calendar year, single-filer Grundtarif. The Grundfreibetrag (basic tax-free zone) is 12,348 EUR (24,696 EUR for jointly assessed couples), implemented as the 0% first zone of a continuous formula (not step brackets). Approximate zones / marginal entry rates: 0% to 12,348 EUR; first progression zone 14% from 12,349-17,799 EUR; second progression zone ~24% rising to 42% over 17,800-69,878 EUR; proportional zone 42% (Spitzensteuersatz) 69,879-277,825 EUR; top zone (Reichensteuer) 45% above. The 5.5% solidarity surcharge applies only above an income-tax Freigrenze of 20,350 EUR (single) and optional church tax (8-9%) are not in the bands. Employee social security: pension 9.3% and unemployment 1.3% up to a ceiling of 101,400 EUR/year; statutory health 7.3% + average additional ~1.45% and long-term care ~1.8% up to 69,750 EUR/year (childless 23+ pay a 0.6pt care surcharge).',
        refs: [
            {
                id: 'bmf_aenderungen_2026',
                title: 'Die wichtigsten steuerlichen Änderungen 2026 - Bundesministerium der Finanzen',
                url: 'https://www.bundesfinanzministerium.de/Content/DE/Standardartikel/Themen/Steuern/das-aendert-sich-2026.html',
                section: 'Einkommensteuer / Grundfreibetrag 2026',
                summary:
                    'For 2026 the Grundfreibetrag rises by 252 EUR to 12,348 EUR (24,696 EUR for jointly assessed couples). The Kinderfreibetrag rises by 156 EUR to 9,756 EUR. The rest of the income-tax tariff (except the Reichensteuer threshold) is shifted to offset inflation/cold progression. Page confirmed live and dated 2025-12-30.',
            },
            {
                id: 'bmf_lsth_2026_para32a',
                title: 'Amtliches Lohnsteuer-Handbuch LStH 2026 - § 32a Einkommensteuertarif - Bundesfinanzministerium',
                url: 'https://esth.bundesfinanzministerium.de/lsth/2026/A-Einkommensteuergesetz/IV-Tarif-31-34b/Paragraf-32a/inhalt.html',
                section: '§ 32a EStG - Einkommensteuertarif 2026',
                summary:
                    'Official 2026 tariff zones (verified): 0% up to 12,348 EUR; first progression zone 12,349-17,799 EUR (formula (914,51·y+1.400)·y, marginal rate starting 14%); second progression zone 17,800-69,878 EUR (formula (173,10·z+2.397)·z+1.034,87, rising to 42%); proportional zone 69,879-277,825 EUR (0,42·x-11.135,63); top zone (Reichensteuer) from 277,826 EUR (0,45·x-19.470,38, 45%).',
            },
            {
                id: 'estg_gii_para32a',
                title: 'Einkommensteuergesetz (EStG) § 32a Einkommensteuertarif - gesetze-im-internet.de',
                url: 'https://www.gesetze-im-internet.de/estg/__32a.html',
                section: '§ 32a EStG - Einkommensteuertarif (Veranlagungszeitraum 2026)',
                summary:
                    'Official consolidated statute confirming the 2026 tariff zones identical to the LStH: 0 up to 12,348 EUR; 12,349-17,799 EUR; 17,800-69,878 EUR; 69,879-277,825 EUR at 42%; from 277,826 EUR at 45%. Final tax rounded down to the full euro.',
            },
            {
                id: 'bmf_steuerrechner_2026',
                title: 'Lohn- und Einkommensteuerrechner 2026 - Bundesministerium der Finanzen',
                url: 'https://www.bmf-steuerrechner.de/bl/bl2026/eingabeformbl2026.xhtml',
                section: 'Official BMF wage and income tax calculator (2026)',
                summary:
                    'Official BMF calculator implementing the 2026 §32a EStG tariff and solidarity surcharge, used to verify the 12,348 EUR allowance, the 42% top rate from 69,879 EUR and the 45% Reichensteuer from 277,826 EUR.',
            },
            {
                id: 'bundesregierung_bbg_2026',
                title: 'Beitragsbemessungsgrenzen 2026 - Die Bundesregierung',
                url: 'https://www.bundesregierung.de/breg-de/aktuelles/beitragsgemessungsgrenzen-2386514',
                section: 'Sozialversicherungsrechengrößen 2026',
                summary:
                    '2026 contribution ceilings: pension & unemployment insurance 8,450 EUR/month = 101,400 EUR/year; statutory health & long-term care insurance 5,812.50 EUR/month = 69,750 EUR/year. Compulsory-insurance limit (Versicherungspflichtgrenze) 6,450 EUR/month = 77,400 EUR/year. Set by Federal Cabinet 2025-10-08.',
            },
            {
                id: 'drv_sv_rechengroessen_2026',
                title: 'Bundeskabinett beschließt Sozialversicherungsrechengrößen 2026 - Deutsche Rentenversicherung',
                url: 'https://www.deutsche-rentenversicherung.de/DRV/DE/Ueber-uns-und-Presse/Presse/Meldungen/2025/25-10-08-bundeskabinett-sv-rechengroessen-vo-2026.html',
                section: 'Pension insurance contribution ceiling 2026',
                summary:
                    'General pension-insurance contribution ceiling rises to 8,450 EUR/month (101,400 EUR/year) for 2026; health/care ceiling 5,812.50 EUR/month (69,750 EUR/year); Versicherungspflichtgrenze 6,450 EUR/month (77,400 EUR/year). Pension contribution rate stays 18.6% (9.3% employee). Based on 2024 wage growth of 5.16%.',
            },
            {
                id: 'bmg_zusatzbeitrag_pflege_2026',
                title: 'Beiträge der gesetzlichen Krankenversicherung (GKV) - Bundesministerium für Gesundheit',
                url: 'https://www.bundesgesundheitsministerium.de/beitraege',
                section: 'Allgemeiner Beitragssatz, durchschnittlicher Zusatzbeitrag, Pflegebeitrag 2026',
                summary:
                    'Confirms 2026 GKV general rate stays 14.6% (7.3% employee), the BMG-set average Zusatzbeitrag rises to 2.9% (split equally, ~1.45% employee), and the Pflegeversicherung rate stays 3.6% (1.8% employee) with a 0.6-pt childless surcharge (employee-only) and 0.25-pt per-child reductions (2nd-5th child under 25).',
            },
            {
                id: 'bmf_monatsbericht_aenderungen_2026',
                title: 'BMF-Monatsbericht Februar 2026 - Die wichtigsten steuerlichen Änderungen 2026',
                url: 'https://www.bundesfinanzministerium.de/Monatsberichte/Ausgabe/2026/02/Inhalte/Kapitel-2-Analysen/2-5-wichtigste-steuerliche-aenderungen-2026.html',
                section: 'Solidaritätszuschlag / Tarif 2026',
                summary:
                    'Confirms the 2026 tariff shift, the 12,348 EUR Grundfreibetrag, and the raised solidarity-surcharge Freigrenze to 20,350 EUR of assessed income tax (40,700 EUR joint), above which the 5.5% soli phases in via the Milderungszone.',
            },
        ],
    },

    FR: {
        name: 'France',
        taxYear: '2026 (revenus 2025)',
        scope:
            'France income tax (impôt sur le revenu) — the 2026 assessment on 2025 income per the loi de finances pour 2026 (brackets indexed +0.9%), single person = 1 part of the quotient familial. No separate personal allowance; the 0% first bracket (up to 11,600 EUR per part) is the effective tax-free threshold and bands apply to net taxable income per part (after the automatic 10% professional-expense deduction, min 509 / max 14,555 EUR). Bands per part: 0% to 11,600 EUR; 11% to 29,579 EUR; 30% to 84,577 EUR; 41% to 181,917 EUR; 45% above. A décote reduces low-income tax (single: 897 EUR − 45.25% of gross tax). Employee contributions include capped old-age 6.9% + uncapped 0.4%, AGIRC-ARRCO complementary pension (3.15% T1 / 8.64% T2), CEG/CET, and CSG-CRDS totalling 9.70% (CSG 9.20% + CRDS 0.50%) on 98.25% of gross. The 2026 social-security ceiling (PASS) is 48,060 EUR/year. The quotient familial for couples/families and the CEHR high-income surcharge are not modelled.',
        refs: [
            {
                id: 'bareme_ir_2026',
                title: "Impôt sur le revenu : tranches et taux d'imposition 2026 — Service-Public.gouv.fr",
                url: 'https://www.service-public.gouv.fr/particuliers/actualites/A18045',
                section: 'Barème progressif 2026 (revenus 2025), par part de quotient familial',
                summary:
                    'Barème 2026 on 2025 income, 1 part: 0% up to 11,600 €; 11% from 11,600 to 29,579 €; 30% from 29,579 to 84,577 €; 41% from 84,577 to 181,917 €; 45% above 181,917 €. Brackets indexed +0.9% for inflation. Verified directly against this page.',
            },
            {
                id: 'loi_finances_2026_indexation',
                title: 'IR — Indexation du barème (revenus 2025) — loi n° 2026-103 du 19 février 2026 — BOFiP ACTU-2026-00022',
                url: 'https://bofip.impots.gouv.fr/bofip/14954-PGP.html/ACTU-2026-00022',
                section: "Indexation du barème et des seuils associés au titre de l'imposition des revenus 2025",
                summary:
                    'Official tax doctrine confirming the 2026 barème (revenus 2025) and associated thresholds were indexed by +0.9% by the loi de finances pour 2026 (loi n° 2026-103 du 19 février 2026, art. 4). Verified directly.',
            },
            {
                id: 'bareme_progressif_impots',
                title: 'Comment se détermine ma tranche et mon taux d\'imposition au barème progressif ? — impots.gouv.fr',
                url: 'https://www.impots.gouv.fr/particulier/questions/comment-calculer-mon-taux-dimposition-dapres-le-bareme-progressif-de-limpot',
                section: 'Barème progressif et quotient familial',
                summary:
                    'Explains the progressive barème is applied to net taxable income per part of the quotient familial (1 part = single), then multiplied by the number of parts; rates range 0% to 45%.',
            },
            {
                id: 'decote_2026',
                title: "Pouvez-vous bénéficier de la décote de l'impôt sur le revenu ? — economie.gouv.fr",
                url: 'https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mon-impot-sur-le-revenu/pouvez-vous-beneficier-de-la-decote-de-limpot-sur-le-revenu',
                section: 'Décote — revenus 2025 (impôt 2026)',
                summary:
                    'Décote applies when gross tax is below 1,982 € (single) / 3,277 € (couple). Amount = 897 € (single) or 1,483 € (couple) minus 45.25% of gross tax; applied automatically. Figures cross-confirmed for revenus 2025.',
            },
            {
                id: 'deduction_10pct',
                title: 'Comment puis-je bénéficier de la déduction forfaitaire de 10% ? — impots.gouv.fr',
                url: 'https://www.impots.gouv.fr/particulier/questions/comment-puis-je-beneficier-de-la-deduction-forfaitaire-de-10',
                section: 'Déduction forfaitaire de 10% sur les salaires (revenus 2025)',
                summary:
                    'An automatic 10% professional-expense deduction is applied to salaries: minimum 509 €, maximum (plafond) 14,555 € per member of the tax household, for 2025 income. Confirmed.',
            },
            {
                id: 'cotisations_salariales_secteur_prive',
                title: 'Cotisations salariales — Salarié du secteur privé — Service-Public.gouv.fr',
                url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2302',
                section: 'Taux des cotisations salariales (part salariale)',
                summary:
                    'Employee shares (verified 1 Jan 2026): vieillesse plafonnée 6.90% (within 1 PASS) + déplafonnée 0.40%; AGIRC-ARRCO T1 3.15% / T2 8.64%; CEG T1 0.86% / T2 1.08%; CET T2 0.14%; CSG 9.20% (6.80% deductible + 2.40% non-deductible) and CRDS 0.50% on 98.25% of gross within 192,240 € (4 PASS). Employee unemployment contribution abolished since 1 Oct 2018. All rates verified directly against this page.',
            },
            {
                id: 'pass_2026',
                title: 'Sécurité sociale : le plafond annuel en 2026 — Service-Public.gouv.fr',
                url: 'https://www.service-public.gouv.fr/particuliers/actualites/A15386',
                section: 'Plafond annuel de la Sécurité sociale (PASS) 2026',
                summary:
                    'The PASS (social-security ceiling) for 2026 is 48,060 €/year (4,005 €/month), a +2% increase over 2025 (47,100 €/year), fixed by arrêté du 22 décembre 2025 (JO 23 décembre 2025). The PASS caps old-age, AGIRC-ARRCO and CSG-CRDS contribution bases.',
            },
            {
                id: 'csg_crds_urssaf',
                title: 'La CSG-CRDS — Urssaf.fr',
                url: 'https://www.urssaf.fr/accueil/employeur/cotisations/liste-cotisations/csg-crds.html',
                section: 'Assiette et taux CSG-CRDS sur revenus d\'activité',
                summary:
                    'CSG and CRDS are levied on gross wages reduced to 98.25% (within 4 PASS); CSG total 9.20% (6.80% deductible + 2.40% non-deductible) and CRDS 0.50%.',
            },
        ],
    },

    GB: {
        name: 'United Kingdom',
        taxYear: '2026/27',
        scope:
            'United Kingdom personal tax for the 2026/27 tax year (6 April 2026 to 5 April 2027). Personal allowance GBP 12,570, frozen, tapered by GBP 1 for every GBP 2 of adjusted net income over GBP 100,000 and nil at GBP 125,140. England, Wales and Northern Ireland Income Tax: basic 20% on the first GBP 37,700 of taxable income above the allowance (total income GBP 12,571-50,270), higher 40% to GBP 125,140, additional 45% above. Scotland sets its own bands: starter 19% GBP 12,571-16,537; basic 20% to GBP 29,526; intermediate 21% to GBP 43,662; higher 42% to GBP 75,000; advanced 45% to GBP 125,140; top 48% above. Class 1 employee National Insurance is 8% between the GBP 12,570 primary threshold and the GBP 50,270 upper earnings limit, then 2% above; Class 4 self-employed NI is 6% between GBP 12,570 and GBP 50,270, then 2%. National Insurance is not devolved, so Scottish taxpayers use the same NI figures. Student loan repayment thresholds for 2026/27: Plan 1 GBP 26,900, Plan 2 GBP 29,385, Plan 4 GBP 33,795 and Plan 5 GBP 25,000, all at 9% of income above the threshold; Postgraduate Loan GBP 21,000 at 6%. Marriage Allowance transfers GBP 1,260 of unused personal allowance. Trading allowance and property allowance are GBP 1,000 each. Dividend rates rose on 6 April 2026 to 10.75% / 35.75% / 39.35% with a GBP 500 dividend allowance; the starting rate for savings is 0% on up to GBP 5,000 and the personal savings allowance is GBP 1,000 basic-rate, GBP 500 higher-rate, GBP 0 additional-rate. Self Assessment: register by 5 October after the tax year, file online and pay by the following 31 January. Every UK figure except the student loan thresholds is frozen at its 2025/26 level.',
        // Mapped, not copied — see the file header. HMRC_REFERENCE_DOCS is the single
        // source of truth shared with the client's GB chat model.
        refs: HMRC_REFERENCE_DOCS.map((doc) => ({
            id: doc.id,
            title: doc.title,
            url: doc.url,
            section: doc.section,
            summary: doc.summary,
        })),
    },

    IE: {
        name: 'Ireland',
        taxYear: '2026',
        scope:
            'Ireland income tax for the 2026 calendar year (Budget 2026), single PAYE individual. No tax-free personal allowance — relief is via tax credits that reduce the tax bill: Single Person Tax Credit 2,000 EUR + Employee (PAYE) Tax Credit 2,000 EUR (and Earned Income Credit 2,000 EUR for self-employed). Two income tax bands (single/widowed): 20% on the standard-rate cut-off up to 44,000 EUR; 40% above. PRSI Class A employee 4.2% on all reckonable pay (no employee PRSI on weekly earnings of 352 EUR or less, ~18,304 EUR/year; rises to 4.35% from 1 Oct 2026). USC is a separate levy with bands 0.5% to 12,012 EUR, 2% to 28,700 EUR, 3% to 70,044 EUR, 8% above (fully exempt if total income is 13,000 EUR or less).',
        refs: [
            {
                id: 'revenue_tax_relief_charts',
                title: 'Tax rates, bands and reliefs (Revenue Tax Relief Charts)',
                url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx',
                section: 'Tax rate bands and personal tax credits, 2026 / 2025',
                summary:
                    '2026 standard-rate cut-off: single/widowed €44,000 @ 20%, balance @ 40%; married one income €53,000; married two incomes €53,000 + up to €35,000; single person child carer €48,000. Personal tax credits 2026: Single Person €2,000, Married/Civil Partner €4,000, Employee (PAYE) €2,000, Earned Income €2,000 (unchanged from 2025). Verified 2026-05-30.',
            },
            {
                id: 'revenue_usc_standard_rates',
                title: 'Standard rates and thresholds of USC',
                url: 'https://www.revenue.ie/en/jobs-and-pensions/usc/standard-rates-thresholds.aspx',
                section: 'USC standard rates and thresholds 2026',
                summary:
                    '2026 USC bands: 0.5% on the first €12,012; 2% from €12,012 to €28,700; 3% from €28,700 to €70,044; 8% on the balance above €70,044. (2025 used a €27,382 upper bound on the 2% band.) Verified 2026-05-30.',
            },
            {
                id: 'revenue_usc_index',
                title: 'Universal Social Charge (USC) – overview',
                url: 'https://www.revenue.ie/en/jobs-and-pensions/usc/index.aspx',
                section: 'Who pays USC / exemption threshold',
                summary:
                    'USC is payable on gross income. If total income is €13,000 or less in the year, no USC is payable; once income exceeds €13,000, USC applies to all income. Verified 2026-05-30.',
            },
            {
                id: 'revenue_employee_tax_credit',
                title: 'Employee Tax Credit',
                url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/income-and-employment/employee-tax-credit/index.aspx',
                section: 'Employee (PAYE) Tax Credit',
                summary:
                    'Maximum Employee (PAYE) Tax Credit for 2026 is €2,000. Full amount available where PAYE income is €10,000 or more; below that it is capped at 20% of PAYE income (e.g. €5,000 income → €1,000 credit). It reduces tax owed, not taxable income. Verified 2026-05-30.',
            },
            {
                id: 'gov_prsi_class_a',
                title: 'PRSI Class A Rates (Department of Social Protection)',
                url: 'https://www.gov.ie/en/publication/ffa563-prsi-class-a-rates/',
                section: 'Class A employee contribution rates 2026',
                summary:
                    'Class A employee PRSI rate is 4.2% of reckonable pay (1 Oct 2025–30 Sep 2026), rising to 4.35% from 1 Oct 2026. No employee PRSI on weekly earnings of €352 or less; a tapered PRSI Credit of up to €12/week applies on weekly earnings of €352.01–€424. No earnings ceiling. Page last updated 20 Jan 2026; verified 2026-05-30.',
            },
            {
                id: 'citizensinfo_prsi_paying',
                title: 'Paying social insurance (PRSI) – Citizens Information',
                url: 'https://www.citizensinformation.ie/en/social-welfare/irish-social-welfare-system/social-insurance-prsi/paying-social-insurance/',
                section: 'PRSI rate changes',
                summary:
                    'Confirms PRSI Class A rates increased to 4.1% (Oct 2024), 4.2% (1 Oct 2025) and will rise ~0.15% annually to 4.35% (1 Oct 2026), with further step-increases legislated to 2028. (Page bot-blocks automated fetch; figures cross-confirmed via revenue.ie/gov.ie.)',
            },
            {
                id: 'revenue_budget_2026_summary',
                title: 'Budget 2026 Summary (Revenue)',
                url: 'https://www.revenue.ie/en/corporate/press-office/budget-information/current-year/budget-summary.pdf',
                section: 'Budget 2026 income tax, USC and PRSI measures',
                summary:
                    'Official Budget 2026 summary confirming income tax bands and main credits held at 2025 levels for 2026, USC 2% band ceiling widened to €28,700, USC exemption at €13,000, and scheduled PRSI rate increase to 4.35% from 1 Oct 2026. Verified live 2026-05-30.',
            },
        ],
    },

    ES: {
        name: 'Spain',
        taxYear: '2026',
        scope:
            'Spain personal income tax (IRPF) for the 2026 calendar tax year, using the aggregated general scale (state + default supplementary regional scale). No simple tax-free band; the mínimo personal y familiar (general taxpayer minimum) is 5,550 EUR/year, applied via the scale rather than deducted from income. Aggregated general marginal rates: 19% to 12,450 EUR; 24% to 20,200 EUR; 30% to 35,200 EUR; 37% to 60,000 EUR; 45% to 300,000 EUR; 47% above (the regional half varies by autonomous community; the Basque Country and Navarra have separate foral systems). Employee-side social security for 2026 on a base capped at 5,101.20 EUR/month (61,214.40 EUR/year): common contingencies 4.70%, unemployment (permanent contract) 1.55%, vocational training 0.10%, MEI 0.15% — total 6.50%. IMPORTANT SOURCING CAVEAT: the social-security figures are natively 2026 (Orden PJC/297/2026), but the IRPF scale and the 5,550 EUR minimum are carried forward from the Manual Renta 2025 — the Agencia Tributaria publishes its practical manual a year in arrears and Ley 9/2025 does not amend the state scale for 2026. The separate savings-income scale (19/21/23/27/30%) is not covered.',
        refs: [
            {
                id: 'irpf_escala_estatal_2026',
                title: 'Agencia Tributaria — Manual Renta 2025: Gravamen estatal (escala general estatal, carried forward to 2026)',
                url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c15-calculo-impuesto-determinacion-cuotas-integras/gravamen-base-liquidable-general/gravamen-estatal.html',
                section: 'Cap. 15 — Gravamen de la base liquidable general: gravamen estatal',
                summary:
                    'State general IRPF scale, unchanged for 2026: up to EUR 12,450 = 9.50%, 12,450–20,200 = 12.00%, 20,200–35,200 = 15.00%, 35,200–60,000 = 18.50%, 60,000–300,000 = 22.50%, over 300,000 = 24.50%. Verified against the official manual table (cuota acumulada 0 / 1,182.75 / 2,112.75 / 4,362.75 / 8,950.75 / 62,950.75). The same scale is applied to the personal & family minimum, and that result is subtracted.',
            },
            {
                id: 'irpf_escala_autonomica_2026',
                title: 'Agencia Tributaria — Manual Renta 2025: Gravamen autonómico (escalas autonómicas)',
                url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c15-calculo-impuesto-determinacion-cuotas-integras/gravamen-base-liquidable-general/gravamen-autonomico.html',
                section: 'Cap. 15 — Gravamen de la base liquidable general: gravamen autonómico',
                summary:
                    'Each autonomous community approves its own regional scale (Ley 22/2009); the general taxable base is taxed by combining the state scale with the applicable regional scale. The default/supplementary regional scale combined with the state scale yields the standard 19/24/30/37/45/47% marginal rates; regional rates and thresholds vary by community.',
            },
            {
                id: 'irpf_minimo_contribuyente_2026',
                title: 'Agencia Tributaria — Mínimo del contribuyente / Cuantías de los mínimos',
                url: 'https://sede.agenciatributaria.gob.es/Sede/ciudadanos-familias-personas-discapacidad/minimo-personal-familiar/cuantias-minimos.html',
                section: 'Mínimo personal y familiar — mínimo del contribuyente',
                summary:
                    'General taxpayer minimum (mínimo del contribuyente) is EUR 5,550/year. Increases by +EUR 1,150 for taxpayers over 65 and a further +EUR 1,400 for those over 75. Applied via the tax scale, not as an income deduction.',
            },
            {
                id: 'irpf_cuadro_minimos_2026',
                title: 'Agencia Tributaria — Manual Renta 2025: Cuadro-resumen del mínimo personal y familiar',
                url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c14-adecuacion-impuesto-circunstancias-personales/cuadro-resumen-minimo-personal-familiar.html',
                section: 'Cap. 14 — Adecuación del impuesto a las circunstancias personales y familiares',
                summary:
                    'Summary table of personal and family minimums for 2025: taxpayer EUR 5,550 (+1,150 if over 65, +1,400 if over 75); plus minimums for descendants, ascendants and disability. Regional communities may approve their own minimum amounts.',
            },
            {
                id: 'irpf_reduccion_rendimientos_trabajo_2025',
                title: 'Agencia Tributaria — Manual Renta 2025: Determinación del rendimiento neto reducido (reducción por rendimientos del trabajo)',
                url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c03-rendimientos-trabajo/rendimiento-neto-trabajo-integrar-base-imponible/fase-3-determinacion-rendimiento-neto-reducido.html',
                section: 'Cap. 3 — Fase 3ª: rendimiento neto reducido',
                summary:
                    'Earned-income reduction, carried forward from 2025 because no 2026 manual is published: EUR 7,302 for net work income up to EUR 14,852; 7,302 − 1.75×(RNT − 14,852) to EUR 17,673.52; 2,364.34 − 1.14×(RNT − 17,673.52) to EUR 19,747.50; EUR 0 above. Plus the flat EUR 2,000 otros gastos deducibles (art. 19.2.f LIRPF) every employee gets.',
            },
            {
                id: 'ss_orden_cotizacion_2026',
                title: 'BOE — Orden PJC/297/2026, de 30 de marzo (cotización a la Seguridad Social 2026)',
                url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-7296',
                section: 'Cotización al Régimen General 2026 — tipos y bases (arts. 2, 4, 16, 33)',
                summary:
                    'Maximum contribution base from 1 Jan 2026: EUR 5,101.20/month (EUR 61,214.40/year, art. 2.1). Régimen General worker shares: common contingencies 4.70% (total 28.30%, employer 23.60%, art. 4.a); unemployment on a permanent contract 1.55% (total 7.05%, employer 5.50%, art. 33.2.a); vocational training 0.10% (total 0.70%, employer 0.60%, art. 33.2.c); MEI 0.15% (total 0.90%, employer 0.75%, art. 16). FOGASA 0.20% is employer-only. Verified directly from the consolidated BOE text 2026-09-02.',
            },
            {
                id: 'irpf_ley_medidas_2026',
                title: 'BOE — Ley 9/2025, de Medidas Fiscales y Administrativas para 2026',
                url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-991',
                section: 'Medidas en el IRPF para 2026',
                summary:
                    'The 2026 fiscal measures law does NOT amend the state general IRPF scale; it only adds a deflation mechanism for La Rioja\'s regional scale. This is the basis for carrying the 2025 state scale forward to the 2026 tax year while no Manual Renta 2026 exists.',
            },
        ],
    },

    NL: {
        name: 'Netherlands',
        taxYear: '2026',
        scope:
            'Netherlands personal income tax for the 2026 tax year, Box 1 (income from work and home), taxpayers below AOW (state pension) age. No zero-rate personal allowance — tax is levied on the first euro and relief is delivered via income-dependent tax credits (heffingskortingen). Box 1 brackets for 2026: up to and including 38,883 EUR at 35.75% combined (income tax + national insurance premiums); 38,883–78,426 EUR at 37.56%; above 78,426 EUR at 49.50%. National insurance premiums (AOW 17.90% + Anw 0.10% + Wlz 9.65% = 27.65%) apply only within bracket 1 and are collected inside the 35.75% rate. Key credits: algemene heffingskorting max 3,115 EUR (full up to 29,736 EUR, then −6.398%, nil from 78,427 EUR); arbeidskorting max 5,685 EUR at 45,592 EUR (then −6.510%, nil from 132,921 EUR). Taxpayers at or above AOW age pay 17.85% in bracket 1 instead. Box 3 (savings and investments) 2026: 59,357 EUR tax-free capital per person, 36% rate, deemed returns 1.28% bank savings / 6.00% other assets / 2.70% debts. The income-dependent Zvw health contribution is employer-borne for standard employees.',
        refs: [
            {
                id: 'box1_rates_2026',
                title: 'Tarieven en heffingskortingen 2026 (Belastingdienst)',
                url: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/voorlopige-aanslag/content/voorlopige-aanslag-tarieven-en-heffingskortingen',
                section: 'Box 1 tarieven 2026 (jonger dan AOW-leeftijd)',
                summary:
                    '2026 Box 1 brackets below AOW age, verbatim: "Schijf 1: tot en met EUR 38.883 - 35,75%", "Schijf 2: meer dan EUR 38.883 tot en met EUR 78.426 - 37,56%", "Schijf 3: meer dan EUR 78.426 - 49,50%". For those at/above AOW age (born on or after 1 Jan 1946) bracket 1 is 17.85%. Verified directly 2026-09-02.',
            },
            {
                id: 'algemene_heffingskorting_2026',
                title: 'Tabel algemene heffingskorting 2026 (Belastingdienst)',
                url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/algemene_heffingskorting/tabel-algemene-heffingskorting-2026',
                section: 'Tabel algemene heffingskorting 2026 (jonger dan AOW-leeftijd)',
                summary:
                    'General tax credit 2026 below AOW age: maximum EUR 3,115 for aggregate income up to and including EUR 29,736; above that it reduces by 6.398% of the excess and is EUR 0 from EUR 78,427. Verified directly 2026-09-02.',
            },
            {
                id: 'arbeidskorting_2026',
                title: 'Tabel arbeidskorting 2026 (Belastingdienst)',
                url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/arbeidskorting/tabel-arbeidskorting-2026',
                section: 'Tabel arbeidskorting 2026 (jonger dan AOW-leeftijd)',
                summary:
                    'Labour tax credit 2026 below AOW age, full table: up to EUR 11,965 = 8.324% x arbeidsinkomen; EUR 11,966-25,845 = EUR 996 + 31.009% x (income - 11,965); EUR 25,846-45,592 = EUR 5,300 + 1.950% x (income - 25,845), reaching the EUR 5,685 maximum at EUR 45,592; EUR 45,593-132,920 = EUR 5,685 - 6.510% x (income - 45,592); EUR 0 from EUR 132,921. Verified directly 2026-09-02.',
            },
            {
                id: 'premie_volksverzekeringen_2026',
                title: 'Premie volksverzekeringen / premiepercentages 2026 (Belastingdienst)',
                url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/sociale_verzekeringen/premies_volks_en_werknemersverzekeringen/volksverzekeringen/hoeveel_moet_u_betalen',
                section: 'Premiepercentages volksverzekeringen 2026',
                summary:
                    'Confirms the 2026 national insurance premium percentages: AOW 17.90%, Anw 0.10%, Wlz 9.65%, total 27.65%, levied on income up to the first-bracket ceiling of EUR 38,883 for those below AOW age. Verified directly 2026-09-02.',
            },
            {
                id: 'box3_2026',
                title: 'Berekening box 3-inkomen 2026 (Belastingdienst)',
                url: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/box-3/content/berekening-box-3-inkomen-2026',
                section: 'Box 3 2026 — heffingsvrij vermogen en forfaitair rendement',
                summary:
                    'Box 3 for 2026: tax-free capital (heffingsvrij vermogen) EUR 59,357 per person, tax rate 36%, and deemed-return percentages of 1.28% on bank savings, 6.00% on other assets/investments and 2.70% on debts. The savings and debt percentages are provisional and are finalised in early 2027.',
            },
        ],
    },
    IT: {
        name: 'Italy',
        taxYear: '2026',
        scope:
            'Italy national personal income tax (IRPEF) for tax year 2026 (Budget Law 2026, L. 199/2025). No fixed personal allowance — bands apply to gross taxable income, with tax-free outcomes delivered via the ~8,500 EUR no-tax area and income-tapered detrazioni (employment-income credit up to 1,955 EUR). Three bands: 23% to 28,000 EUR; 33% (cut from 35% for 2026) to 50,000 EUR; 43% above. For high earners (reddito complessivo over 200,000 EUR) the second-band cut is sterilised via a 440 EUR clawback of 19% itemised detrazioni. Employee social security: standard INPS IVS (FPLD private-sector) rate 9.19% of gross pay (no general ceiling), with an extra 1% above the first pensionable band of 56,224 EUR/year, and a contribution ceiling (massimale) of 122,295 EUR for workers first enrolled from 1996. Regional/municipal surcharges (addizionali) are excluded.',
        refs: [
            {
                id: 'ade_irpef_aliquote',
                title: "Agenzia delle Entrate - Imposta sul reddito delle persone fisiche (Irpef): Aliquote e calcolo dell'Irpef",
                url: 'https://www.agenziaentrate.gov.it/portale/imposta-sul-reddito-delle-persone-fisiche-irpef-/aliquote-e-calcolo-dell-irpef',
                section: 'Aliquote e scaglioni',
                summary:
                    "Official IRPEF bracket page. The page's live calculation table currently shows the structure 'dall'anno 2024' (up to 28,000 EUR = 23%; 28,000-50,000 EUR = 35%; over 50,000 EUR = 43%; tax at 50,000 = 13,140 + 43% on excess) and notes that the Bilancio 2026 reduced the second band from 35% to 33%. For 2026 income the bands are: up to 28,000 EUR = 23%; 28,000-50,000 EUR = 33%; over 50,000 EUR = 43% (tax at 50,000 = 13,700 EUR). Three-band structure made structural by Budget Law 2025 (L. 207/2024).",
            },
            {
                id: 'gu_lb2026_l199',
                title: 'Gazzetta Ufficiale - Legge 30 dicembre 2025, n. 199 (Legge di Bilancio 2026)',
                url: 'https://www.gazzettaufficiale.it/eli/id/2025/12/30/25G00212/SG',
                section: "Bilancio di previsione dello Stato per l'anno finanziario 2026",
                summary:
                    'Official text of the Budget Law 2026 (Legge 30 dicembre 2025, n. 199), published in Gazzetta Ufficiale Serie Generale n. 301 of 30 December 2025, Suppl. Ord. n. 42. Enacts the reduction of the second IRPEF band from 35% to 33% on the 28,000-50,000 EUR slice with effect from 1 January 2026, plus the 440 EUR clawback of 19% detrazioni for reddito complessivo above 200,000 EUR.',
            },
            {
                id: 'ade_circolare_4_2025_irpef',
                title: 'Agenzia delle Entrate - Circolare n. 4 del 16 maggio 2025 (D.lgs. 192/2024 e Legge di Bilancio 2025 - IRPEF lavoro dipendente)',
                url: 'https://www.agenziaentrate.gov.it/portale/documents/20143/8410823/Circolare+lavoro+dipendente+LB2025+DD+IRPEF+n.+4+del+16+maggio+2025.pdf/36979eaa-9fc5-a4ec-a7aa-136497c53f91',
                section: '1.1 Rimodulazione aliquote/scaglioni e detrazioni lavoro dipendente',
                summary:
                    'Confirms 3 bands (23% up to 28,000; 35% 28,000-50,000; 43% over 50,000 for 2025), no-tax area raised to 8,500 EUR, employment detrazione raised to 1,955 EUR (min 690; 1,380 fixed-term, nil over 50,000), cuneo somma 7.1%/5.3%/4.8% for income up to 20,000, and ulteriore detrazione 1,000 EUR for income 20,000-32,000 tapering to nil at 40,000. Based on Budget Law 2025 (L. 207/2024).',
            },
            {
                id: 'mef_lb2026',
                title: 'MEF - Principali misure della legge di bilancio 2026',
                url: 'https://www.mef.gov.it/focus/Principali-misure-della-legge-di-bilancio-2026/',
                section: 'IRPEF - riduzione seconda aliquota',
                summary:
                    "Budget Law 2026 (L. 199/2025) cuts the second IRPEF band from 35% to 33% on the 28,000-50,000 EUR slice, effective from tax period 2026 (first reported in 730/2027 and Redditi PF 2027). Page states: 'Riduzione della seconda aliquota dell'IRPEF - scaglione tra 28 e 50mila euro - che passa dal 35% al 33%' and 'La riduzione sara sterilizzata solo per i redditi superiori a 200.000 euro.'",
            },
            {
                id: 'lavoro_lb2026',
                title: 'Ministero del Lavoro - Legge di Bilancio 2026: le principali misure per lavoratori, imprese e famiglie',
                url: 'https://www.lavoro.gov.it/notizie/pagine/legge-di-bilancio-2026-le-principali-misure-lavoratori-imprese-e-famiglie',
                section: 'IRPEF e lavoro',
                summary:
                    'Confirms the 35%->33% second IRPEF band reduction for 28,000-50,000 EUR income (up to 440 EUR annual saving), and various employment measures (5% substitute tax on 2026 pay-rises from contract renewals for employees earning <= 33,000 EUR in 2025, meal-voucher electronic threshold raised from 8 to 10 EUR). Identifies the law as Legge 30 dicembre 2025, n. 199.',
            },
            {
                id: 'inps_circolare_38_2025',
                title: 'INPS - Circolare n. 38 del 07-02-2025 (aliquote e parametri contributivi lavoratori dipendenti)',
                url: 'https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2025.02.circolare-numero-38-del-07-02-2025_14820.html',
                section: 'Aliquote contributive e massimali 2025',
                summary:
                    'Sets 2025 parameters: employee IVS rate 9.19% (FPLD private sector), +1% additional employee rate above the first pensionable band of 55,448 EUR/year, and the annual contribution ceiling (massimale) of 120,607 EUR for workers first enrolled from 1996.',
            },
            {
                id: 'inps_circolare_6_2026',
                title: 'INPS - Circolare n. 6 del 30-01-2026 (parametri contributivi 2026)',
                url: 'https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2026.01.circolare-numero-6-del-30-01-2026_15151.html',
                section: 'Massimale e prima fascia 2026',
                summary:
                    'Updates 2026 INPS parameters following ISTAT revaluation (+1.4%): contribution ceiling (massimale) 122,295 EUR for post-1995 enrollees, and first pensionable income band 56,224 EUR/year (~4,685 EUR/month) above which the +1% additional employee rate applies. Standard employee FPLD rate remains 9.19%.',
            },
            {
                id: 'inps_aliquote_contributive',
                title: 'INPS - Aliquote contributive (Fondo Pensioni Lavoratori Dipendenti)',
                url: 'https://www.inps.it/it/it/inps-comunica/diritti-e-obblighi-in-materia-di-sicurezza-sociale-nell-unione-e/per-le-imprese/aliquote-contributive.html',
                section: 'Aliquote IVS dipendenti',
                summary:
                    "Confirms the combined IVS rate for the FPLD private-sector employee is 33%, of which 23.81% is borne by the employer and 9.19% is withheld from the employee's gross pay.",
            },
        ],
    },

    OM: {
        name: 'Oman',
        taxYear: '2026',
        scope:
            'Oman levies NO personal income tax on individuals in 2026: there are no income tax bands, no personal allowance and no tax credits, so salary and personal income of natural persons are outside the tax net and net pay equals gross pay. Oman relies on a 5% Value Added Tax (in force since 16 April 2021, Royal Decree No. 121/2020) with zero-rated and exempt supplies; VAT is an indirect consumption tax, not income tax. A personal income tax is COMING but NOT yet in effect: Royal Decree No. 56/2025 (issued 22 June 2025) introduces a flat 5% tax on a natural person\'s total annual income exceeding OMR 42,000, effective 1 January 2028 (the first such regime in the GCC); the tax authority estimates roughly 99% of the population will be below the threshold. The 2028 regime is not modelled for 2026. Mandatory PASI / Social Protection Fund social-insurance contributions apply only to Omani/GCC nationals; expatriate workers pay no social security and instead receive an end-of-service gratuity.',
        refs: [
            {
                id: 'oman_pit_law_taxoman',
                title: 'Issuance of Personal Income Tax (PIT) Law - Oman Tax Authority',
                url: 'https://tms.taxoman.gov.om/portal/w/issuance-of-personal-income-tax-pit-law',
                section: 'Issuance of Personal Income Tax Law',
                summary:
                    'The Oman Tax Authority confirms Royal Decree No. 56/2025 imposes a 5% tax on a natural person whose total annual income exceeds OMR 42,000, entering into force at the beginning of 2028 - so no personal income tax applies before then.',
            },
            {
                id: 'pwc_oman_individual_income_tax',
                title: 'Oman - Individual - Taxes on personal income (PwC Worldwide Tax Summaries)',
                url: 'https://taxsummaries.pwc.com/oman/individual/taxes-on-personal-income',
                section: 'Individual > Taxes on personal income',
                summary:
                    'PwC confirms there is currently no personal income tax in Oman; a personal income tax is effective 1 January 2028 with a 5% rate on annual income above the OMR 42,000 threshold.',
            },
            {
                id: 'pwc_oman_vat_other_taxes',
                title: 'Oman - Corporate - Other taxes (PwC Worldwide Tax Summaries)',
                url: 'https://taxsummaries.pwc.com/oman/corporate/other-taxes',
                section: 'Other taxes > Value-added tax (VAT)',
                summary:
                    'Oman implemented VAT under Royal Decree No. 121/2020 with effect from 16 April 2021 at a standard rate of 5%, consistent with the GCC Unified VAT Agreement.',
            },
            {
                id: 'ey_oman_pit_2028',
                title: 'Oman to introduce personal income tax from January 2028 (EY Global Tax Alert)',
                url: 'https://www.ey.com/en_gl/technical/tax-alerts/oman-to-introduce-personal-income-tax-from-january-2028',
                section: 'Personal income tax announcement',
                summary:
                    'EY reports Oman issued Royal Decree No. 56/2025 on 22 June 2025 introducing a 5% personal income tax on individuals earning more than OMR 42,000 annually, effective 1 January 2028 - the first such regime in the GCC.',
            },
        ],
    },
};

/**
 * Build the [ref:id] reference block for a given region, mirroring
 * buildHmrcKnowledgeContext. Empty-safe: returns '' for an unknown code.
 */
export function buildRegionTaxKnowledgeContext(regionCode: string): string {
    const code = (regionCode || '').toUpperCase();
    const entry = REGION_TAX_KNOWLEDGE[code];
    if (!entry) return '';
    return entry.refs
        .map(
            (doc) =>
                `[ref:${doc.id}] ${doc.section} — ${doc.title}\nURL: ${doc.url}\nSummary: ${doc.summary}`,
        )
        .join('\n\n');
}
