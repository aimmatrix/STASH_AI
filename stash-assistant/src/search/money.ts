// Ported from supabase/functions/_shared/minorUnits.ts and supabase/functions/_shared/moneyFormat.ts at 1b789c56.
//
// The few money helpers the search code needs, kept apart from src/money.ts on purpose: the search modules read prices printed
// on shop pages in any currency (a "$" price on a UK search is rejected, not converted), while src/money.ts knows only the
// person's own GBP / NGN. Pure: no I/O, no Intl (its output depends on the ICU build).

const THREE_DECIMAL = new Set(['OMR', 'BHD', 'KWD', 'JOD', 'TND']);
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND']);

/** The integer scale between a currency's major unit and its minor unit: 100 for most, 1000 for OMR and friends, 1 for JPY. */
export function minorUnitFactor(currency: string | null | undefined): number {
    const code = (currency ?? '').trim().toUpperCase();
    if (THREE_DECIMAL.has(code)) return 1000;
    if (ZERO_DECIMAL.has(code)) return 1;
    return 100;
}

const SYMBOLS: Record<string, string> = {
    GBP: '£',
    EUR: '€',
    USD: '$',
    CAD: 'CA$',
    AUD: 'A$',
    NZD: 'NZ$',
    NGN: '₦',
    TRY: '₺',
    EGP: 'E£',
    GMD: 'D',
};

/** Currencies whose minor unit exists on paper but never in practice: their display drops the fraction. */
const WHOLE_UNIT_DISPLAY = new Set(['NGN']);

function normalizeCode(code: string | null | undefined): string {
    const c = (code ?? '').trim().toUpperCase();
    return /^[A-Z]{3}$/.test(c) ? c : 'GBP';
}

/** ISO 4217 minor-unit digits: OMR 3, JPY 0, everything else 2. */
export function currencyDecimals(code: string | null | undefined): number {
    const factor = minorUnitFactor(code);
    return factor === 1000 ? 3 : factor === 1 ? 0 : 2;
}

function displayDecimals(code: string | null | undefined): number {
    return WHOLE_UNIT_DISPLAY.has(normalizeCode(code)) ? 0 : currencyDecimals(code);
}

function roundMoney(amount: number, code: string | null | undefined): number {
    const f = 10 ** displayDecimals(code);
    const r = Math.round(amount * f) / f;
    return Object.is(r, -0) ? 0 : r;
}

function currencySymbol(code: string | null | undefined): string {
    const c = normalizeCode(code);
    return SYMBOLS[c] ?? `${c} `;
}

function groupThousands(intDigits: string): string {
    return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "£2,204", "£20.41", "₦28,000", "OMR 1.250". Whole amounts drop the fraction ("£50", not "£50.00"). Major units in. */
export function formatMoney(amount: number, code: string | null | undefined): string {
    if (!Number.isFinite(amount)) return '';
    const decimals = displayDecimals(code);
    const rounded = roundMoney(amount, code);
    const negative = rounded < 0;
    const abs = Math.abs(rounded);
    const isWhole = Math.abs(abs - Math.round(abs)) < 1e-9;
    const fixed = abs.toFixed(isWhole && decimals < 3 ? 0 : decimals);
    const [intPart, fracPart] = fixed.split('.');
    const body = groupThousands(intPart) + (fracPart ? `.${fracPart}` : '');
    return `${negative ? '-' : ''}${currencySymbol(code)}${body}`;
}
