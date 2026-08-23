// lib/widgetSnapshot.ts — the ONLY writer of the home/lock-screen widget data.
//
// Everything the widget shows is formatted HERE, in JS, and stored as
// display-ready strings in the App Group (group.com.ammadd04.stashai): Swift
// never formats money, so currency symbols, RTL isolation, and translations
// stay in one place. The widget goes stale-blank after 48h without a write
// (Swift side), so a lapsed user sees "Open Stash", never a wrong number.
//
// Called from useDashboardData after each successful derivation. Writes are
// debounced: UserDefaults is cheap but WidgetKit reloads are budgeted by iOS.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ExtensionStorage } from '@bacons/apple-targets';
import { formatMoney, formatMoneyWhole, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount } from './currencyBidi';
import { getLoggingStreak } from './loggingStreak';
import { translateUiString } from './i18n/translationStore';

export const WIDGET_APP_GROUP = 'group.com.ammadd04.stashai';
export const WIDGET_SNAPSHOT_KEY = 'widget_snapshot_v1';
export const WIDGET_KIND = 'StashWidget';

/** Mirror of notificationService.LAST_HEALTH_SCORE_KEY — redeclared rather
 *  than imported so this module doesn't drag the notification stack into
 *  every consumer (a jest source-assertion keeps the two in sync). */
const HEALTH_SCORE_KEY = '@stashai:last_health_score';
/** Mirror of BalanceHeader's BALANCE_HIDDEN_KEY (same jest tether). The user
 *  asked the APP to hide money — the widget must not show what the hero
 *  hides. */
const BALANCE_HIDDEN_KEY = 'balance_hidden';

// Debounce on CONTENT, not time (review P1-5): a time window silently kept a
// stale figure on the widget right after the user logged an expense. Identity
// excludes updatedAt (it always changes); a periodic touch keeps updatedAt
// ahead of the Swift side's 48h staleness cutoff on content-quiet days.
const STALENESS_TOUCH_MS = 6 * 3600_000;
let lastContentKey: string | null = null;
let lastWriteAt = 0;
// The reload signal must fire at least once per app launch even when content
// is unchanged — after an app/extension update or device reboot, WidgetKit
// may hold a timeline built by the OLD binary, and skipping the reload along
// with the write would leave it stuck there.
let reloadedThisLaunch = false;

export interface WidgetSubscription {
    merchant?: string | null;
    amount?: number | string | null;
    next_billing_date?: string | null;
    is_active?: boolean | null;
}

export interface WidgetSnapshotInputs {
    userId: string;
    safeToSpend: number;
    dailyAllowance: number;
    projectedTomorrowAllowance?: number | null;
    currencyCode: string;
    subscriptions?: WidgetSubscription[];
}

/** Soonest upcoming tracked bill, or null. Exported for tests. */
export function pickNextBill(
    subs: WidgetSubscription[] | undefined,
    currencyCode: string,
    now: Date,
): { line: string; when: string } | null {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let best: { date: Date; merchant: string; amount: number } | null = null;
    for (const s of subs ?? []) {
        if (s.is_active === false || !s.next_billing_date) continue;
        const amount = Number(s.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        // Stored as toISOString — read the calendar day it names, not the
        // timezone-shifted local instant (repo gotcha on billing dates).
        const raw = String(s.next_billing_date);
        const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) continue;
        const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        if (date < todayStart) continue;
        if (!best || date < best.date) {
            best = { date, merchant: (s.merchant ?? '').trim() || translateUiString('Subscription'), amount };
        }
    }
    if (!best) return null;
    const days = Math.round((best.date.getTime() - todayStart.getTime()) / 86_400_000);
    const when = days === 0
        ? translateUiString('Today')
        : days === 1
            ? translateUiString('Tomorrow')
            : best.date.toLocaleDateString(undefined, { weekday: 'short' });
    // Isolate the amount (and the frequently-Latin merchant) so RTL prose
    // can't reorder the digits — same idiom as BalanceHeader's note.
    const amountStr = formatIsolatedAmount('', formatMoney(best.amount, currencyCode as CurrencyCode));
    return {
        line: `${formatIsolatedAmount('', best.merchant)} · ${amountStr}`,
        when,
    };
}

/** Build the flat record the Swift side reads. Exported for tests. */
export async function buildWidgetSnapshot(
    inputs: WidgetSnapshotInputs,
    now: Date = new Date(),
): Promise<Record<string, string | number>> {
    const { safeToSpend, dailyAllowance, projectedTomorrowAllowance, currencyCode } = inputs;

    const spentOut = safeToSpend <= 0 && dailyAllowance > 0;
    const projected = projectedTomorrowAllowance ?? null;
    // LRI/PDI isolation on every amount embedded in prose — identical idiom
    // to BalanceHeader's hero note (Arabic currency-bidi gotcha).
    const iso = (n: number) => formatIsolatedAmount('', formatMoney(n, currencyCode as CurrencyCode));
    const safeSubline = spentOut && projected != null && projected > 0
        ? translateUiString('From tomorrow: {amount}/day').replace('{amount}', iso(projected))
        : translateUiString('of {amount}/day').replace('{amount}', iso(dailyAllowance));

    let scoreValue = -1;
    try {
        const raw = await AsyncStorage.getItem(HEALTH_SCORE_KEY);
        const n = raw != null && raw !== '' ? Number(raw) : NaN;
        if (Number.isFinite(n) && n >= 0 && n <= 100) scoreValue = Math.round(n);
    } catch { /* score stays unknown */ }

    let streakDays = 0;
    try {
        streakDays = await getLoggingStreak(inputs.userId);
    } catch { /* streak stays 0 */ }

    const bill = pickNextBill(inputs.subscriptions, currencyCode, now);

    // Balance-hidden parity (review P2): the hero masks these exact figures
    // behind the eye toggle — the widget must not display what the app hides.
    // Score and streak stay: they're the non-money metrics.
    let balanceHidden = false;
    try {
        balanceHidden = (await AsyncStorage.getItem(BALANCE_HIDDEN_KEY)) === 'true';
    } catch { /* treat as visible */ }

    return {
        safeRemaining: balanceHidden
            ? '••••'
            : formatMoney(Math.max(0, safeToSpend), currencyCode as CurrencyCode),
        // Lock Screen figure: at 76pt across, pence are unreadable and the ring
        // already carries the precision. FLOORED, never rounded —
        // formatMoneyWhole's own contract forbids dropping minor units on a
        // real balance because it misstates the figure; flooring can only ever
        // understate spendable money, which is the safe direction.
        safeRemainingCompact: balanceHidden
            ? '••'
            : formatMoneyWhole(Math.floor(Math.max(0, safeToSpend)), currencyCode as CurrencyCode),
        safeSubline: balanceHidden ? '' : safeSubline,
        ringFraction: dailyAllowance > 0 ? Math.min(1, Math.max(0, safeToSpend / dailyAllowance)) : 0,
        scoreValue,
        streakDays,
        nextBillLine: balanceHidden ? '' : bill?.line ?? '',
        nextBillWhen: balanceHidden ? '' : bill?.when ?? '',
        updatedAt: Math.round(now.getTime() / 1000),
    };
}

/** Write + reload, iOS only, best-effort, content-debounced. */
export async function writeWidgetSnapshot(inputs: WidgetSnapshotInputs): Promise<void> {
    if (Platform.OS !== 'ios') return;
    try {
        const snapshot = await buildWidgetSnapshot(inputs);
        // Content identity excludes updatedAt (it changes every build). Skip
        // only when nothing the widget shows has changed AND updatedAt was
        // touched recently enough to stay clear of the 48h staleness cutoff.
        const { updatedAt: _touched, ...content } = snapshot;
        const contentKey = JSON.stringify(content);
        const now = Date.now();
        if (contentKey === lastContentKey && now - lastWriteAt < STALENESS_TOUCH_MS) {
            if (!reloadedThisLaunch) {
                reloadedThisLaunch = true;
                ExtensionStorage.reloadWidget(WIDGET_KIND);
            }
            return;
        }
        reloadedThisLaunch = true;
        lastContentKey = contentKey;
        lastWriteAt = now;
        // ONE JSON STRING via setString — the Swift side reads string(forKey:)
        // and parses. Never pass the object: setObject stores JSON *Data*,
        // which the widget's read API sees as nil (review P0-1).
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.set(WIDGET_SNAPSHOT_KEY, JSON.stringify(snapshot));
        ExtensionStorage.reloadWidget(WIDGET_KIND);
    } catch {
        // Widgets are a mirror, never a dependency — dashboard flow proceeds.
    }
}

/** Sign-out: wipe the snapshot so the previous account's money never lingers
 *  on a shared device's home screen (root-provider-survives-signout lesson). */
export function clearWidgetSnapshot(): void {
    if (Platform.OS !== 'ios') return;
    try {
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.remove(WIDGET_SNAPSHOT_KEY);
        ExtensionStorage.reloadWidget(WIDGET_KIND);
        lastContentKey = null;
        lastWriteAt = 0;
    } catch { /* best-effort */ }
}
