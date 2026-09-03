// supabase/functions/_shared/regionAdvice.ts
//
// Region-specific facts the AI personas need. Before 2026-09-02 every prompt
// hardcoded the UK: "in the UK, StepChange or MoneyHelper" appeared in four
// places for a product that ships to 13 tax regions, and the language
// directive told every locale to keep "HMRC, PAYE" untranslated.
//
// Keep entries short and factual. Unknown regions get the generic entry.

export interface RegionAdvice {
    /** ISO 3166-1 alpha-2 */
    code: string;
    name: string;
    /** One clause the model can drop into a hardship sentence. */
    debtAdvice: string;
    /** Tax authority + local terms to keep untranslated. */
    taxAuthority: string;
    taxTerms: string[];
    /** Public-funds / benefits vocabulary for the student-visa rule. */
    publicFundsExamples: string;
    /** Date order most bank exports use. */
    dateOrder: 'DMY' | 'MDY' | 'YMD';
    /** Decimal separator most bank exports use. */
    decimalSeparator: '.' | ',';
}

const GENERIC: RegionAdvice = {
    code: 'XX',
    name: 'your country',
    debtAdvice: 'a free, independent, non-profit debt-advice service in your country (not a company that charges fees)',
    taxAuthority: 'your national tax authority',
    taxTerms: [],
    publicFundsExamples: 'state benefits or public assistance',
    dateOrder: 'DMY',
    decimalSeparator: '.',
};

export const REGION_ADVICE: Record<string, RegionAdvice> = {
    GB: {
        code: 'GB', name: 'the UK',
        debtAdvice: 'StepChange or MoneyHelper (free, independent UK debt advice)',
        taxAuthority: 'HMRC', taxTerms: ['HMRC', 'PAYE', 'ISA', 'VAT', 'National Insurance', 'Self Assessment'],
        publicFundsExamples: 'Universal Credit, council support or household support schemes',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
    IE: {
        code: 'IE', name: 'Ireland',
        debtAdvice: 'MABS, the free Money Advice and Budgeting Service',
        taxAuthority: 'Revenue', taxTerms: ['Revenue', 'PAYE', 'USC', 'PRSI'],
        publicFundsExamples: 'social welfare payments',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
    US: {
        code: 'US', name: 'the US',
        debtAdvice: 'a non-profit credit counselling agency accredited by the NFCC',
        taxAuthority: 'the IRS', taxTerms: ['IRS', 'W-2', '1099', '401(k)', 'IRA', 'FICA'],
        publicFundsExamples: 'SNAP, Medicaid or other federal public benefits',
        dateOrder: 'MDY', decimalSeparator: '.',
    },
    CA: {
        code: 'CA', name: 'Canada',
        debtAdvice: 'a non-profit credit counselling agency or a Licensed Insolvency Trustee (free initial consultation)',
        taxAuthority: 'the CRA', taxTerms: ['CRA', 'RRSP', 'TFSA', 'CPP', 'EI', 'T4'],
        publicFundsExamples: 'provincial social assistance',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
    AU: {
        code: 'AU', name: 'Australia',
        debtAdvice: 'the National Debt Helpline on 1800 007 007 (free financial counselling)',
        taxAuthority: 'the ATO', taxTerms: ['ATO', 'HECS', 'HELP', 'superannuation', 'Medicare levy', 'PAYG'],
        publicFundsExamples: 'Centrelink payments',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
    DE: {
        code: 'DE', name: 'Germany',
        debtAdvice: 'a free Schuldnerberatung (e.g. Caritas, Diakonie or the Verbraucherzentrale)',
        taxAuthority: 'the Finanzamt', taxTerms: ['Finanzamt', 'Lohnsteuer', 'Solidaritätszuschlag', 'Kirchensteuer', 'ELStAM'],
        publicFundsExamples: 'Bürgergeld or Wohngeld',
        dateOrder: 'DMY', decimalSeparator: ',',
    },
    FR: {
        code: 'FR', name: 'France',
        debtAdvice: 'a Point Conseil Budget or the Banque de France surendettement service (both free)',
        taxAuthority: 'the DGFiP', taxTerms: ['DGFiP', 'impôt sur le revenu', 'prélèvement à la source', 'CSG', 'CRDS'],
        publicFundsExamples: 'RSA or APL',
        dateOrder: 'DMY', decimalSeparator: ',',
    },
    ES: {
        code: 'ES', name: 'Spain',
        debtAdvice: 'the free municipal social services or a consumer association such as ASUFIN',
        taxAuthority: 'the Agencia Tributaria', taxTerms: ['Agencia Tributaria', 'IRPF', 'Seguridad Social', 'declaración de la renta'],
        publicFundsExamples: 'Ingreso Mínimo Vital or regional social benefits',
        dateOrder: 'DMY', decimalSeparator: ',',
    },
    IT: {
        code: 'IT', name: 'Italy',
        debtAdvice: 'a free Organismo di Composizione della Crisi or a consumer association such as Adiconsum',
        taxAuthority: 'the Agenzia delle Entrate', taxTerms: ['Agenzia delle Entrate', 'IRPEF', 'INPS', 'codice fiscale', '730'],
        publicFundsExamples: 'Assegno di Inclusione',
        dateOrder: 'DMY', decimalSeparator: ',',
    },
    NL: {
        code: 'NL', name: 'the Netherlands',
        debtAdvice: 'your gemeente\'s free schuldhulpverlening, or Nibud / Geldfit for budgeting help',
        taxAuthority: 'the Belastingdienst', taxTerms: ['Belastingdienst', 'Box 1', 'heffingskorting', 'zorgtoeslag', 'DigiD'],
        publicFundsExamples: 'bijstand or toeslagen',
        dateOrder: 'DMY', decimalSeparator: ',',
    },
    TR: {
        code: 'TR', name: 'Türkiye',
        debtAdvice: 'a free consumer arbitration board (Tüketici Hakem Heyeti) or your bank\'s restructuring desk',
        taxAuthority: 'the Gelir İdaresi Başkanlığı', taxTerms: ['GİB', 'gelir vergisi', 'SGK', 'damga vergisi'],
        publicFundsExamples: 'social assistance from SYDV',
        dateOrder: 'DMY', decimalSeparator: ',',
    },
    NG: {
        code: 'NG', name: 'Nigeria',
        debtAdvice: 'a free financial counselling service or your bank\'s consumer protection desk (CBN-regulated)',
        taxAuthority: 'the FIRS / your state IRS', taxTerms: ['FIRS', 'PAYE', 'TIN', 'pension contribution'],
        publicFundsExamples: 'government social investment programmes',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
    AE: {
        code: 'AE', name: 'the UAE',
        debtAdvice: 'a free debt-counselling service or the Central Bank of the UAE\'s consumer protection channel',
        taxAuthority: 'the FTA', taxTerms: ['FTA', 'VAT', 'GPSSA'],
        publicFundsExamples: 'government social support',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
    OM: {
        code: 'OM', name: 'Oman',
        debtAdvice: 'a free debt-counselling service or the Central Bank of Oman\'s consumer protection channel',
        taxAuthority: 'the Oman Tax Authority', taxTerms: ['Oman Tax Authority', 'VAT', 'PASI'],
        publicFundsExamples: 'government social support',
        dateOrder: 'DMY', decimalSeparator: '.',
    },
};

export function regionAdviceFor(code: string | null | undefined): RegionAdvice {
    const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
    return REGION_ADVICE[key] ?? { ...GENERIC, code: key || 'XX' };
}
