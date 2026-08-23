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
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { getLoggingStreak } from './loggingStreak';
import { translateUiString } from './i18n/translationStore';

export const WIDGET_APP_GROUP = 'group.com.ammadd04.stashai';
export const WIDGET_SNAPSHOT_KEY = 'widget_snapshot_v1';
export const WIDGET_KIND = 'StashWidget';

/** Mirror of notificationService.LAST_HEALTH_SCORE_KEY — redeclared rather
 *  than imported so this module doesn't drag the notification stack into
 *  every consumer (a jest source-assertion keeps the two in sync). */
const HEALTH_SCORE_KEY = '@stashai:last_health_score';

const MIN_WRITE_INTERVAL_MS = 60_000;
let lastWriteAt = 0;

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
    return {
        line: `${best.merchant} · ${formatMoney(best.amount, currencyCode as CurrencyCode)}`,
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
    const safeSubline = spentOut && projected != null && projected > 0
        ? translateUiString('From tomorrow: {amount}/day')
            .replace('{amount}', formatMoney(projected, currencyCode as CurrencyCode))
        : translateUiString('of {amount}/day')
            .replace('{amount}', formatMoney(dailyAllowance, currencyCode as CurrencyCode));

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

    return {
        safeRemaining: formatMoney(Math.max(0, safeToSpend), currencyCode as CurrencyCode),
        safeSubline,
        ringFraction: dailyAllowance > 0 ? Math.min(1, Math.max(0, safeToSpend / dailyAllowance)) : 0,
        scoreValue,
        streakDays,
        nextBillLine: bill?.line ?? '',
        nextBillWhen: bill?.when ?? '',
        updatedAt: Math.round(now.getTime() / 1000),
    };
}

/** Write + reload, iOS only, best-effort, debounced. */
export async function writeWidgetSnapshot(inputs: WidgetSnapshotInputs): Promise<void> {
    if (Platform.OS !== 'ios') return;
    const now = Date.now();
    if (now - lastWriteAt < MIN_WRITE_INTERVAL_MS) return;
    lastWriteAt = now;
    try {
        const snapshot = await buildWidgetSnapshot(inputs);
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.set(WIDGET_SNAPSHOT_KEY, snapshot);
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
        lastWriteAt = 0;
    } catch { /* best-effort */ }
}
