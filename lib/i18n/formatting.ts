import { currencyFractionDigits } from '../../constants/Currencies';
import type { LanguageCode } from '../../constants/i18n/languages';

/** Display only. The caller always supplies the real ISO currency; no conversion. */
export function formatUiMoney(amount: number, currency: string, language: LanguageCode, whole = false): string {
    const digits = whole ? 0 : currencyFractionDigits(currency);
    return new Intl.NumberFormat(language === 'en' ? 'en-GB' : language, {
        style: 'currency', currency,
        minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(amount);
}
