// lib/pendingCurrencySwitch.ts
//
// A currency switch whose balances were converted but whose profiles write
// never landed. Every money table is then in `to` while profiles.currency_code
// still says `from`. Without a record of that, the next read showed the old
// symbol over converted amounts, and choosing the currency again offered the
// conversion a second time (double-converting pots, budgets, cards, ...).
//
// Kept on this device, per user, until the profile says `to` (or has moved on).
// context/CurrencyContext.tsx treats the balances as being in `to` while it
// exists and re-sends `patch` whenever it reads the profile. The real fix is
// one server-side conversion in a transaction; until then this closes the gap
// on the device that did the conversion.

import AsyncStorage from '@react-native-async-storage/async-storage';

export interface PendingCurrencySwitch {
    /** What profiles.currency_code still says. */
    from: string;
    /** What every converted balance is now in. */
    to: string;
    /** The profiles update that didn't land, to send again. */
    patch: Record<string, unknown>;
}

const key = (userId: string) => `@stashai:pending_currency_switch:${userId}`;

export async function readPendingCurrencySwitch(userId: string): Promise<PendingCurrencySwitch | null> {
    try {
        const raw = await AsyncStorage.getItem(key(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return typeof parsed?.from === 'string' && typeof parsed?.to === 'string' && parsed.patch
            ? parsed as PendingCurrencySwitch
            : null;
    } catch {
        return null;
    }
}

export async function writePendingCurrencySwitch(userId: string, pending: PendingCurrencySwitch): Promise<void> {
    try {
        await AsyncStorage.setItem(key(userId), JSON.stringify(pending));
    } catch {
        // Nothing more to fall back to; the alert has already told the user.
    }
}

/**
 * Forget the record. With `only`, forget it only if it is still that record:
 * a finish that lands late must not delete a newer switch's record.
 */
export async function clearPendingCurrencySwitch(userId: string, only?: PendingCurrencySwitch): Promise<void> {
    try {
        if (only) {
            const raw = await AsyncStorage.getItem(key(userId));
            if (raw !== JSON.stringify(only)) return;
        }
        await AsyncStorage.removeItem(key(userId));
    } catch {
        // A leftover record is re-checked against the profile on every read.
    }
}
