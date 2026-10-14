// Example question for the simulator's empty state. The amount is written with
// the user's own currency marker so extractHypotheticalAmount reads it in any
// language (its English verbs do not match translated text, but the
// currency-marker fallback does).

import { MAX_HYPOTHETICAL_AMOUNT } from './simulationProjection';

export const SIMULATOR_EXAMPLE_AMOUNT = 120;
export const SIMULATOR_EXAMPLE_TEMPLATE = 'What if I spend {amount} on concert tickets?';

export function buildSimulatorExample(translatedTemplate: string, currencySymbol: string, currencyCode: string): string {
    const symbol = currencySymbol.trim();
    const amount = symbol ? `${symbol}${SIMULATOR_EXAMPLE_AMOUNT}` : `${SIMULATOR_EXAMPLE_AMOUNT} ${currencyCode.trim()}`.trim();
    return translatedTemplate.replace('{amount}', amount);
}

/** True when the question holds a number above the simulator's maximum (digits, optional , separators, decimals, k suffix). */
export function exceedsMaxSimulationAmount(question: string): boolean {
    const re = /([0-9][0-9,]*(?:\.[0-9]+)?)(?:\s*([kK])\b)?/g;
    for (const m of question.matchAll(re)) {
        const base = Number(m[1].replace(/,/g, ''));
        if (!Number.isFinite(base)) continue;
        const value = m[2] ? base * 1000 : base;
        if (value > MAX_HYPOTHETICAL_AMOUNT) return true;
    }
    return false;
}

/**
 * True when the question writes a decimal with a comma ('€12,50', '€1.234,56').
 * extractHypotheticalAmount strips commas as thousands separators, so those would
 * be read as 1250 and ~1.23. Thousands groups ('£1,250', '1,000,000') are not flagged.
 */
export function hasCommaDecimal(question: string): boolean {
    return /\d,\d{1,2}(?!\d)/.test(question) || /\d\.\d{3},\d{1,2}(?!\d)/.test(question);
}
