import { formatMoneyAnyCurrency } from '../constants/Currencies';

export interface HypotheticalProjection {
    purchase_amount: number;
    wallet_after_purchase: number;
    safe_to_spend_after_purchase: number;
    /** Cash the user would need to find to make the purchase today. */
    unfunded_amount: number;
    /** Gap after also reserving for obligations due in the next 30 days. */
    obligation_shortfall: number;
}

export const MAX_HYPOTHETICAL_AMOUNT = 100_000_000;

export type SimulationStatus = 'yes' | 'yes_but' | 'no';

export interface VerifiedPurchaseVerdict {
    is_affordable: boolean;
    impact_summary: string;
    impact_amount: number;
}

/** Structured verdict wins; model wording can only soften an affordable result. */
export function deriveSimulationStatus(isAffordable: boolean, aiWhisper: string): SimulationStatus {
    if (!isAffordable) return 'no';
    const whisper = aiWhisper.trim().toLowerCase();
    return whisper.startsWith('yes, but') || whisper.startsWith('yes but') ? 'yes_but' : 'yes';
}

export function isHypotheticalSpendQuestion(question: string): boolean {
    return /\b(?:spend(?:ing)?|pay(?:ing)?|buy(?:ing)?|purchase|purchasing|rent(?:ing)?|book(?:ing)?|order(?:ing)?|cost(?:s|ing)?)\b/i.test(question);
}

/**
 * Produces the app-owned verdict used to cross-check Atlas simulation cards.
 * With income on file, it mirrors Atlas's 50%-of-income safety rule; without
 * income, it uses the prompt's 30%-of-wallet one-off cap.
 */
export function buildVerifiedPurchaseVerdict(
    projection: HypotheticalProjection,
    walletBalance: number,
    monthlyIncome: number,
    currencyCode: string,
): VerifiedPurchaseVerdict {
    const incomeCap = monthlyIncome > 0 ? monthlyIncome * 0.5 : Math.max(0, walletBalance) * 0.3;
    const isAffordable = projection.safe_to_spend_after_purchase >= 0
        && projection.purchase_amount <= incomeCap;
    const purchase = formatMoneyAnyCurrency(projection.purchase_amount, currencyCode);
    const cashAfter = formatMoneyAnyCurrency(projection.wallet_after_purchase, currencyCode);
    const safeAfter = formatMoneyAnyCurrency(projection.safe_to_spend_after_purchase, currencyCode);
    const unfunded = formatMoneyAnyCurrency(projection.unfunded_amount, currencyCode);
    const obligationGap = formatMoneyAnyCurrency(projection.obligation_shortfall, currencyCode);

    let impactSummary: string;
    if (projection.unfunded_amount > 0) {
        impactSummary = projection.obligation_shortfall === projection.unfunded_amount
            ? `Verified forecast: a ${purchase} purchase today leaves ${cashAfter} in cash, a ${obligationGap} shortfall after upcoming bills.`
            : `Verified forecast: a ${purchase} purchase today leaves ${cashAfter} in cash (${unfunded} not available yet) and a ${obligationGap} shortfall after upcoming bills.`;
    } else if (projection.obligation_shortfall > 0) {
        impactSummary = `Verified forecast: cash falls to ${cashAfter}, leaving a ${obligationGap} shortfall after upcoming bills.`;
    } else {
        impactSummary = `Verified forecast: cash falls to ${cashAfter}, with ${safeAfter} remaining after upcoming bills.`;
    }

    return {
        is_affordable: isAffordable,
        impact_summary: impactSummary,
        impact_amount: projection.purchase_amount,
    };
}

const parseAmount = (raw: string, suffix?: string): number | null => {
    const value = Number(raw.replace(/[\s,]/g, ''));
    const scaled = suffix?.toLowerCase() === 'k' ? value * 1_000 : value;
    if (!Number.isFinite(scaled) || scaled <= 0 || scaled > MAX_HYPOTHETICAL_AMOUNT) return null;
    return scaled;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface AmountCandidate {
    amount: number;
    index: number;
    score: number;
}

const DURATION_AFTER_AMOUNT = /^\s*(?:days?|weeks?|months?|years?|instalments?|installments?|payments?|times?|people|members?)\b/i;
const KNOWN_CURRENCY_SYMBOLS = ['د.إ', 'ر.ع.', 'CA$', 'A$', '£', '$', '€', '¥', '₹', '₦', '₺'];

function hasMismatchedCurrencyMarker(
    question: string,
    amountStart: number,
    amountEnd: number,
    currencySymbol: string,
    currencyCode: string,
): boolean {
    if (!currencySymbol && !currencyCode) return false;
    const before = question.slice(Math.max(0, amountStart - 8), amountStart).trimEnd();
    const after = question.slice(amountEnd, amountEnd + 8).trimStart();
    const beforeCode = before.match(/([A-Z]{3})\s*$/i)?.[1]?.toUpperCase();
    const afterCode = after.match(/^([A-Z]{3})\b/i)?.[1]?.toUpperCase();
    const configuredCode = currencyCode.toUpperCase();
    if ((beforeCode && beforeCode !== configuredCode) || (afterCode && afterCode !== configuredCode)) return true;

    const precedingSymbol = KNOWN_CURRENCY_SYMBOLS.find(symbol => before.endsWith(symbol));
    return Boolean(precedingSymbol && precedingSymbol !== currencySymbol);
}

/**
 * Pulls the purchase amount from a natural-language what-if scenario.
 * Intent-adjacent figures win over incidental context ("I have £500, spend
 * £900" → £900), and duration counts are explicitly excluded.
 */
export function extractHypotheticalAmount(
    question: string,
    currencySymbol = '',
    currencyCode = '',
): number | null {
    const amount = String.raw`([0-9][0-9,]*(?:\.[0-9]{1,3})?)\s*([kK])?`;
    const allIsoCodes = 'GBP|USD|EUR|JPY|INR|AUD|CAD|NZD|NGN|AED|TRY|OMR|EGP|GMD';
    const localMarkers = [currencySymbol, currencyCode]
        .map(marker => marker.trim())
        .filter(Boolean)
        .map(escapeRegExp);
    // With a configured currency, only that currency's markers are accepted;
    // treating "$500" as £500 would be a confident but incorrect forecast.
    const markers = [...new Set(localMarkers.length > 0
        ? localMarkers
        : ['£', '\\$', '€', '¥', '₹', '₦', '₺'])].join('|');
    const isoCodes = currencyCode.trim() ? escapeRegExp(currencyCode.trim()) : allIsoCodes;
    const candidates: AmountCandidate[] = [];

    const collect = (pattern: RegExp, score: number) => {
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(question)) !== null) {
            const rawAmount = match[1];
            const parsed = parseAmount(rawAmount, match[2]);
            const amountOffset = match[0].indexOf(rawAmount);
            const amountStart = match.index + amountOffset;
            const amountEnd = match.index + amountOffset + rawAmount.length + (match[2]?.length ?? 0);
            if (parsed !== null
                && !DURATION_AFTER_AMOUNT.test(question.slice(amountEnd))
                && !hasMismatchedCurrencyMarker(question, amountStart, amountEnd, currencySymbol, currencyCode)) {
                candidates.push({ amount: parsed, index: amountStart, score });
            }
            if (pattern.lastIndex === match.index) pattern.lastIndex++;
        }
    };

    // Strongest signal: an amount grammatically attached to spending intent.
    collect(new RegExp(
        String.raw`\b(?:spend(?:ing)?|pay(?:ing)?|budget(?:ing)?|cost(?:s|ing)?)\b(?:\s+me)?\s+(?:about\s+|roughly\s+|up\s+to\s+|for\s+)?(?:(?:${markers})\s*)?${amount}`,
        'gi',
    ), 120);

    // Purchase verbs may have an object between the verb and price.
    collect(new RegExp(
        String.raw`\b(?:buy(?:ing)?|purchase|purchasing|rent(?:ing)?|book(?:ing)?|order(?:ing)?)\b[^.!?\n]{0,60}?(?:(?:for|at|costing)\s+)?(?:(?:${markers})\s*)?${amount}`,
        'gi',
    ), 110);

    // Explicit currency figures are safe fallbacks. When several are present,
    // the later one wins unless a higher-scored intent match exists.
    collect(new RegExp(String.raw`(?:${markers}|\b(?:${isoCodes})\b)\s*${amount}`, 'gi'), 20);
    collect(new RegExp(String.raw`\b${amount}\s*(?:${isoCodes})\b`, 'gi'), 20);

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score || b.index - a.index);
    return candidates[0].amount;
}

/** Pure projection math used to show the effect even when cash is insufficient. */
export function calculateHypotheticalProjection(
    walletBalance: number,
    trueSafeToSpend: number,
    purchaseAmount: number,
): HypotheticalProjection {
    const walletAfterPurchase = walletBalance - purchaseAmount;
    const safeAfterPurchase = trueSafeToSpend - purchaseAmount;

    return {
        purchase_amount: purchaseAmount,
        wallet_after_purchase: walletAfterPurchase,
        safe_to_spend_after_purchase: safeAfterPurchase,
        unfunded_amount: Math.max(0, -walletAfterPurchase),
        obligation_shortfall: Math.max(0, -safeAfterPurchase),
    };
}
