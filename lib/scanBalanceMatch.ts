// lib/scanBalanceMatch.ts
//
// The "Match my bank" card on the scanner's done step. A bank screenshot shows
// the balance next to the rows; after the rows are saved, Stash's own balance
// should land on the same figure. When it doesn't (a row the scan missed, a
// pending item, an old drift) one tap sets Stash to the bank's number through
// the balance check-in (lib/balanceCheckInSave.ts).
//
// Pure: the screen passes what it knows, this says which of three things to
// show. Kept out of the screen so every "don't show it" case has a test.

// The save RPC takes a balance of 0 or more (lib/balanceCheckIn.ts
// isValidCheckInBalance; a test keeps the two in step). Not imported here so the
// scanner's pure decision doesn't pull in the Supabase client.
const isValidCheckInBalance = (value: number): boolean => Number.isFinite(value) && value >= 0;

export type BalanceMatchState =
    /** Nothing to say (no balance read, wrong currency, bank-account rows, unknown wallet). */
    | { kind: 'none' }
    /** The two balances agree to the penny: a quiet reassurance. */
    | { kind: 'matches' }
    /**
     * They differ: offer to set Stash to the bank's figure. `stash` is null
     * only when the rows saved but the wallet move failed, so Stash's own
     * figure is unknown (the match fixes that).
     */
    | { kind: 'offer'; bank: number; stash: number | null };

export interface BalanceMatchInput {
    /** The balance read off the screenshot, if any. */
    bank: { amount: number; currency: string | null } | null | undefined;
    /** The user's wallet currency code (e.g. "GBP"). */
    walletCurrencyCode: string;
    /** The manual wallet's balance after the save, null when unknown. */
    walletBalanceAfter: number | null | undefined;
    /** True only when every saved row went to the main account / wallet. */
    allToWallet: boolean;
    /** Rows still waiting in the offline queue: they will move the wallet later. */
    queued?: number;
    /** Rows saved but the wallet balance move failed. */
    walletUpdateFailed?: boolean;
}

/** Money is whole pennies, so anything under half a penny apart is the same balance (and 0.01 itself differs). */
const SAME_TO_THE_PENNY = 0.005;

export function decideBalanceMatch(input: BalanceMatchInput): BalanceMatchState {
    const { bank, walletCurrencyCode, walletBalanceAfter, allToWallet } = input;
    if (!bank || !Number.isFinite(bank.amount)) return { kind: 'none' };
    if (bank.currency && bank.currency.trim().toUpperCase() !== walletCurrencyCode.trim().toUpperCase()) {
        return { kind: 'none' };
    }
    if (!allToWallet) return { kind: 'none' };
    // Offline rows haven't moved the wallet yet, so any gap is not real.
    if ((input.queued ?? 0) > 0) return { kind: 'none' };
    if (walletBalanceAfter === null || walletBalanceAfter === undefined || !Number.isFinite(walletBalanceAfter)) {
        // A failed wallet move is the one unknown we still act on: the bank's
        // figure is exactly what repairs it.
        if (input.walletUpdateFailed && isValidCheckInBalance(bank.amount)) {
            return { kind: 'offer', bank: bank.amount, stash: null };
        }
        return { kind: 'none' };
    }

    if (Math.abs(walletBalanceAfter - bank.amount) < SAME_TO_THE_PENNY) return { kind: 'matches' };
    // The save RPC refuses a negative balance, so an overdrawn bank gets no button.
    if (!isValidCheckInBalance(bank.amount)) return { kind: 'none' };
    return { kind: 'offer', bank: bank.amount, stash: walletBalanceAfter };
}

/** 'YYYY-MM-DD' as a LOCAL date (new Date(text) would be UTC midnight). */
function parseDay(text: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/**
 * "6 Oct" in the app language (English reads day-first, like the rest of a UK
 * app). Falls back to the raw text when it isn't a date.
 */
export function shortDayLabel(dateISO: string, lang: string): string {
    const day = parseDay(dateISO);
    if (!day) return dateISO;
    try {
        return day.toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'short' });
    } catch {
        return dateISO;
    }
}

/**
 * The scan review's day label: "Today", "Yesterday", else "Mon 13 Oct" in the
 * app language (day-first for English, like the rest of a UK app). The two
 * words come in already translated. Day counts use the calendar dates, not
 * milliseconds, so a clock change never turns yesterday into today. Falls back
 * to the raw text when either day isn't a date.
 */
export function reviewDayLabel(
    dateISO: string,
    todayISO: string,
    lang: string,
    words: { today: string; yesterday: string },
): string {
    const day = parseDay(dateISO);
    const today = parseDay(todayISO);
    if (!day || !today) return dateISO;
    const diff = Math.round(
        (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
            - Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())) / 86_400_000,
    );
    if (diff === 0) return words.today;
    if (diff === 1) return words.yesterday;
    try {
        return day.toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { weekday: 'short', day: 'numeric', month: 'short' });
    } catch {
        return dateISO;
    }
}
