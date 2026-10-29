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

import type { HeroFigure } from './heroFigure';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ExtensionStorage } from '@bacons/apple-targets';
import { formatMoney, formatMoneyAnyCurrency, formatMoneyWhole, formatMoneyWholeAnyCurrency, type CurrencyCode } from '../constants/Currencies';
import { RING_OVERDRAWN, heroRingColor, getSafeToSpendColorSync } from './safeToSpendColor';
import { formatIsolatedAmount } from './currencyBidi';
import { getLoggingStreak } from './loggingStreak';
import { getActiveTranslationLanguage, translateUiString } from './i18n/translationStore';
import { clearWidgetReveal, getWidgetPrivateMode } from './widgetPrivacy';
import { localDayKey } from './localDay';
import { accountWeekFigure, weekPaceBase, type WeeklySafeToSpend } from './weeklySafeToSpend';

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
/** The newest calculation's inputs: set when writeWidgetSnapshot is CALLED, not
 *  when its build finishes, so an older build that finishes late can never make
 *  its inputs current again. refreshWidgetSnapshot() re-derives from these
 *  without a dashboard fetch (the balance-hidden toggle needs the widget to
 *  follow the eye NOW, not on the next derivation — audit B2). */
let lastInputs: WidgetSnapshotInputs | null = null;
/** Bumped by clearWidgetSnapshot: an in-flight write that started before a
 *  sign-out must not land after the wipe and resurrect the previous account's
 *  figures (audit R6). */
let writeGeneration = 0;
// Ordering (weekly safe-to-spend re-review of 82a45baa). Only a new calculation
// (writeWidgetSnapshot) changes lastInputs; a refresh (the eye, privacy, language,
// colour, a change in what is withheld) rebuilds lastInputs and never picks a figure.
// Every build, of either kind, takes the next latestBuild number before its first
// await, and only the newest build commits: it started last, so it built the newest
// calculation under the newest state. Anything older is dropped, never retried.
let latestBuild = 0;
/** Whether the App Group may still hold a spendable figure: unknown (so true) at
 *  launch, since an earlier session may have written today's; false once this
 *  session has committed the unavailable state or wiped the snapshot. */
let nativeMayShowFigure = true;
// The reload signal must fire at least once per app launch even when content
// is unchanged — after an app/extension update or device reboot, WidgetKit
// may hold a timeline built by the OLD binary, and skipping the reload along
// with the write would leave it stuck there.
let reloadedThisLaunch = false;

/**
 * The figure the HERO shows when it is not the budget-derived one (an active
 * Runway or weekly plan overrides it — lib/heroFigure.ts). Set from the dashboard screen, which
 * is the only place that knows the runway; applied on top of the inputs
 * useDashboardData writes, so the widget mirrors the hero, not the engine.
 */
export interface WidgetHeroOverride {
    /** Weekly plans with no allowance use the circle's empty ring. */
    emptyRing?: boolean;
    safeToSpend: number;
    dailyAllowance: number;
    projectedTomorrowAllowance: number | null;
}
/** The hero says "Allowance unavailable" (runway read failed, or the snapshot
 *  belongs to a previous local day): the widget must say "Open Stash" too, not
 *  show the fresh engine figure the hero is withholding. */
export interface WidgetHeroUnavailable { unavailable: true }
/** Transport the resolved hero figure, without deriving another amount. */
export function widgetHeroOverrideFor(figure: HeroFigure): WidgetHeroOverride | WidgetHeroUnavailable | null {
    if (figure.source === 'unavailable') return { unavailable: true };
    if (figure.source !== 'runway' && figure.source !== 'plan') return null;
    return { safeToSpend: figure.safeToSpend, dailyAllowance: figure.dailyAllowance,
        projectedTomorrowAllowance: figure.projectedTomorrowAllowance,
        ...(figure.source === 'plan' && figure.safeToSpend === 0 ? { emptyRing: true } : {}) };
}

let heroOverride: { userId: string; figure: WidgetHeroOverride | WidgetHeroUnavailable } | null = null;

/** dayKey that can never equal a real local day: Swift's `isStaleForDay` then
 *  shows the neutral "Open Stash" state. Works on every shipped widget binary
 *  (no native change), unlike a new snapshot field. */
export const WIDGET_DAY_UNAVAILABLE = 'unavailable';

// Seven-day access pilot (context/AccessContext.tsx): a member whose free
// week ended (or never started) cannot log new spending, so the stored figure
// would go stale while still looking like live spendable cash (N11). The
// widget shows its neutral "Open Stash" state instead — the same no-native-
// change path as heroUnavailable.
let accessUnavailableUserId: string | null = null;
export function setWidgetAccessUnavailable(userId: string | null): void {
    if (accessUnavailableUserId === userId) return;
    accessUnavailableUserId = userId;
    void refreshWidgetSnapshot();
}

// Weekly safe-to-spend review R2: the dashboard's last pass could not read or convert
// a required bill (hooks/useDashboardData, lib/billsUnresolvedMarker), so every figure
// computed before then reserves nothing for it. Set even when there is no cached
// dashboard to show "Allowance unavailable" over; only a complete pass clears it.
let billsUnresolvedUserId: string | null = null;
export function setWidgetBillsUnresolved(userId: string, unresolved: boolean): void {
    if (unresolved ? billsUnresolvedUserId === userId : billsUnresolvedUserId !== userId) return;
    billsUnresolvedUserId = unresolved ? userId : null;
    void refreshWidgetSnapshot();
}

/** Something the app knows right now says the widget must not show money: for the
 *  newest calculation's account, or for any account when there is none yet. */
function widgetWithheld(): boolean {
    if (lastInputs) return applyHeroOverride(lastInputs).heroUnavailable === true;
    return accessUnavailableUserId != null || billsUnresolvedUserId != null
        || (heroOverride != null && 'unavailable' in heroOverride.figure);
}

function applyHeroOverride(inputs: WidgetSnapshotInputs): WidgetSnapshotInputs {
    if (accessUnavailableUserId && accessUnavailableUserId === inputs.userId) return { ...inputs, heroUnavailable: true };
    if (billsUnresolvedUserId && billsUnresolvedUserId === inputs.userId) return { ...inputs, heroUnavailable: true };
    if (!heroOverride || heroOverride.userId !== inputs.userId) return inputs;
    if ('unavailable' in heroOverride.figure) return { ...inputs, heroUnavailable: true };
    // A runway is not stretch mode: the hero shows its "of £X/day" caption. A runway or
    // weekly plan also has no weekly figure: the widget mirrors the hero, which is daily then.
    return { ...inputs, ...heroOverride.figure, isStretchMode: false, weekly: undefined };
}

/** The line under a weekly figure, budget or account: "of £X/week", or once over, where next week starts. */
function weekSubline(week: WeeklySafeToSpend | null, money: (n: number) => string): string {
    if (!week || week.noAllowance) return '';
    if (week.left < 0) {
        return week.nextWeek != null ? translateUiString('Next week starts at {amount}').replace('{amount}', money(week.nextWeek)) : '';
    }
    return week.total > 0 ? translateUiString('of {amount}/week').replace('{amount}', money(week.total)) : '';
}

export interface WidgetSubscription {
    merchant?: string | null;
    amount?: number | string | null;
    next_billing_date?: string | null;
    is_active?: boolean | null;
}

/** One hero pager page (hooks/useDashboardData SafeToSpendPagerPage) — the
 *  widget's "Account" picker offers exactly these. */
export interface WidgetAccountInput {
    id: string;
    label: string;
    amount: number;
    kind?: string;
    currency: string;
    accountType?: string;
    balanceMajor?: number;
    isNegativeBalance?: boolean;
    spreadDays?: number;
    basis?: 'budget' | 'cash';
    /** The account's own spend this week (lib/weeklySafeToSpend.ts accountWeekFigure). */
    weekSpentBefore?: number;
    weekSpentToday?: number;
    weekElapsed?: number;
}

export interface WidgetSnapshotInputs {
    userId: string;
    safeToSpend: number;
    dailyAllowance: number;
    projectedTomorrowAllowance?: number | null;
    /** Hero parity (audit R2): stretch mode suppresses the "of X/day" subline
     *  exactly as BalanceHeader does — stretch has no daily budget to be "of". */
    isStretchMode?: boolean;
    currencyCode: string;
    subscriptions?: WidgetSubscription[];
    /** Hero pager pages (Total + linked accounts); undefined = no pager. */
    accounts?: WidgetAccountInput[];
    /** The hero's weekly figure (lib/weeklySafeToSpend.ts). When present the widget
     *  headlines the WEEK exactly as the hero does; absent (a runway / plan hero) it
     *  shows the daily figure above as it always did. */
    weekly?: WeeklySafeToSpend;
    /** Set by applyHeroOverride when the hero withholds today's figure. */
    heroUnavailable?: boolean;
    /** JS-only override; the shipped widget still reads its existing ringFraction. */
    emptyRing?: boolean;
}

/** Soonest upcoming tracked bill, or null. Exported for tests. Merchant and
 *  amount are SEPARATE fields (audit R1): the old composed "Merchant · £9.99"
 *  string was split on " · " in Swift, and a merchant whose own name contains
 *  " · " put its tail where the money goes and dropped the real amount. */
export function pickNextBill(
    subs: WidgetSubscription[] | undefined,
    currencyCode: string,
    now: Date,
): { merchant: string; amount: string; when: string } | null {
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
    // Weekday in the APP-SELECTED language, not the device locale (audit R5) —
    // every other widget string follows the in-app language picker.
    const when = days === 0
        ? translateUiString('Today')
        : days === 1
            ? translateUiString('Tomorrow')
            : best.date.toLocaleDateString(getActiveTranslationLanguage(), { weekday: 'short' });
    // Isolate the amount (and the frequently-Latin merchant) so RTL prose
    // can't reorder the digits — same idiom as BalanceHeader's note.
    return {
        merchant: formatIsolatedAmount('', best.merchant),
        amount: formatIsolatedAmount('', formatMoney(best.amount, currencyCode as CurrencyCode)),
        when,
    };
}

/** Every label the Swift views draw, in the app-selected language. */
function widgetChromeLabels(wk: Pick<WeeklySafeToSpend, 'left'> | null): Record<string, string> {
    return {
        labelLeftToday: translateUiString(wk ? (wk.left < 0 ? 'Over this week' : 'Left this week') : 'Left today'),
        labelMoneyHealth: translateUiString('Money health'),
        labelOutOf100: translateUiString('out of 100'),
        labelRunAudit: translateUiString('run an audit'),
        labelDayLogged: translateUiString('day logged'),
        labelDaysLogged: translateUiString('days logged'),
        labelNextBill: translateUiString('Next bill'),
        labelNoneTracked: translateUiString('None tracked'),
        labelOpenStash: translateUiString('Open Stash'),
        labelOpenStashSub: translateUiString(wk ? "to refresh this week's number" : "to refresh today's number"),
        labelAllAccounts: translateUiString('All accounts'),
        labelTapToReveal: translateUiString('Tap to reveal'),
    };
}

/**
 * The widget with no figure at all: the unavailable day key (Swift draws its
 * neutral "Open Stash" state for the whole tile), no money and no account pages.
 * Needs no dashboard inputs, so a fresh JS session can withhold a figure that an
 * earlier session left in the App Group. Exported for tests.
 */
export function buildUnavailableWidgetSnapshot(now: Date = new Date()): Record<string, unknown> {
    return {
        safeRemaining: '',
        safeRemainingCompact: '',
        safeSubline: '',
        accentColor: '',
        accounts: [],
        ringFraction: 0,
        toneFraction: 0,
        scoreValue: -1,
        streakDays: 0,
        nextBillMerchant: '',
        nextBillAmount: '',
        nextBillWhen: '',
        // The weekly hero is the default, and its wording is Swift's own fallback.
        ...widgetChromeLabels({ left: 0 }),
        privateMode: true,
        dayKey: WIDGET_DAY_UNAVAILABLE,
        updatedAt: Math.round(now.getTime() / 1000),
    };
}

/** Build the flat record the Swift side reads. Exported for tests. */
export async function buildWidgetSnapshot(
    inputs: WidgetSnapshotInputs,
    now: Date = new Date(),
): Promise<Record<string, unknown>> {
    const { safeToSpend, dailyAllowance, projectedTomorrowAllowance, currencyCode } = inputs;

    const { isStretchMode } = inputs;
    const spentOut = safeToSpend <= 0 && dailyAllowance > 0;
    const projected = projectedTomorrowAllowance ?? null;
    // LRI/PDI isolation on every amount embedded in prose — identical idiom
    // to BalanceHeader's hero note (Arabic currency-bidi gotcha).
    const iso = (n: number) => formatIsolatedAmount('', formatMoney(n, currencyCode as CurrencyCode));
    // Hero parity (audit R2): the "of {amount}/day" caption renders only when
    // the hero would render it — never in stretch mode, never with no daily
    // budget ("OF £0.00/DAY" was a line the hero never shows). The spent-out
    // "From tomorrow" note keeps its own rule, same as the hero note.
    // Weekly hero: the same sentences the hero's ring carries, not the daily ones.
    const wk = inputs.heroUnavailable ? null : inputs.weekly ?? null;
    const dailySubline = spentOut && projected != null && projected > 0
        ? translateUiString('From tomorrow: {amount}/day').replace('{amount}', iso(projected))
        : !isStretchMode && dailyAllowance > 0
            ? translateUiString('of {amount}/day').replace('{amount}', iso(dailyAllowance))
            : '';
    const weeklySubline = weekSubline(wk, iso);
    const safeSubline = wk ? weeklySubline : dailySubline;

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

    // Private widgets (lib/widgetPrivacy.ts) is a DIFFERENT switch from the
    // eye: the eye masks in JS (nothing real ever reaches the App Group); the
    // private flag ships the real figures and lets Swift mask them per
    // timeline entry, because a reveal window has to be able to show them for
    // ten seconds without the app being awake to rewrite anything.
    const privateMode = await getWidgetPrivateMode();

    // While the hero withholds today's figure no headline money ships at all
    // (the day sentinel below makes Swift show "Open Stash" regardless).
    const heroUnavailable = inputs.heroUnavailable === true;
    // The headline figure: the week's (signed, so an overspent week reads "-£24.60" and says
    // "Over this week") or, with no weekly figure, today's, floored at zero.
    const headline = wk ? wk.left : Math.max(0, safeToSpend);
    const safeRemaining = heroUnavailable
        ? ''
        : balanceHidden
            ? '••••'
            : formatMoney(headline, currencyCode as CurrencyCode);
    const safeRemainingCompact = heroUnavailable
        ? ''
        : balanceHidden
            ? '••'
            // trunc below zero: flooring an overspend would overstate it.
            : formatMoneyWhole(headline < 0 ? Math.trunc(headline) : Math.floor(headline), currencyCode as CurrencyCode);

    // Per-account pages for the widget's "Account" picker — the hero pager's
    // exact figures and captions (account pages format in their OWN
    // currency, only the total in the home currency). Overdrawn shows the
    // signed balance, as the hero does. Hidden masks every money field.
    const customColor = getSafeToSpendColorSync();
    const accounts = (inputs.accounts ?? []).map((p) => {
        if (p.kind === 'total' || p.id === 'total') {
            return {
                id: 'total',
                label: translateUiString(p.basis === 'budget' ? 'Your budget' : 'All accounts'),
                safeRemaining,
                safeRemainingCompact,
                safeSubline: balanceHidden || heroUnavailable ? '' : safeSubline,
                overdrawn: false,
                color: '',
            };
        }
        // Home drops the pager while it withholds the figure: keep the page (the
        // widget's Account picker lists it) but ship none of its money.
        if (heroUnavailable) {
            return { id: p.id, label: p.label, safeRemaining: '', safeRemainingCompact: '', safeSubline: '', overdrawn: false, color: '' };
        }
        const overdrawn = !!p.isNegativeBalance;
        const isCard = p.accountType === 'CREDIT_CARD';
        // Weekly hero: a current account's page shows its week, as the hero pager does
        // (lib/weeklySafeToSpend.ts accountWeekFigure), with the same "of £X/week" line.
        const accountWeek = wk ? accountWeekFigure(p, wk) : null;
        const display = accountWeek ? accountWeek.left : overdrawn ? (p.balanceMajor ?? 0) : p.amount;
        const subline = accountWeek
            ? weekSubline(accountWeek, n => formatIsolatedAmount('', formatMoneyAnyCurrency(n, p.currency)))
            : overdrawn
            ? translateUiString(isCard ? 'Over limit' : 'Overdrawn')
            : isCard
                ? translateUiString('Credit you can borrow')
                : (p.spreadDays ?? 0) > 0
                    ? translateUiString('÷ {days} days').replace('{days}', String(p.spreadDays))
                    : '';
        return {
            id: p.id,
            label: p.label,
            safeRemaining: balanceHidden ? '••••' : formatMoneyAnyCurrency(display, p.currency),
            // Whole units only at 76pt (the ring carries the precision);
            // trunc, not floor — flooring a negative balance would overstate
            // the overdraft.
            safeRemainingCompact: balanceHidden ? '••' : formatMoneyWholeAnyCurrency(Math.trunc(display), p.currency),
            safeSubline: balanceHidden ? '' : subline,
            overdrawn,
            // The hero's exact ring colour for this page (solid).
            color: overdrawn ? RING_OVERDRAWN : heroRingColor(customColor),
        };
    });

    return {
        safeRemaining,
        // Lock Screen figure: at 76pt across, pence are unreadable and the ring
        // already carries the precision. FLOORED, never rounded —
        // formatMoneyWhole's own contract forbids dropping minor units on a
        // real balance because it misstates the figure; flooring can only ever
        // understate spendable money, which is the safe direction.
        safeRemainingCompact,
        safeSubline: balanceHidden || heroUnavailable ? '' : safeSubline,
        // User-picked hero colour (lib/safeToSpendColor.ts); '' = default.
        // Swift swaps only the healthy tone, never the warning tones.
        accentColor: customColor ?? '',
        accounts,
        // No daily budget → full ring, matching the hero (audit R2), not the
        // grey at-the-line state. The grey state stays reserved for a real
        // spent-out day.
        // Withheld: no ring either, it is the figure as a fraction.
        ringFraction: heroUnavailable ? 0 : wk
            ? (wk.noAllowance ? 1 : wk.progress)
            : inputs.emptyRing ? 0 : dailyAllowance > 0
                ? Math.min(1, Math.max(0, safeToSpend / dailyAllowance))
                : 1,
        // The ring's COLOUR, which a week judges by pace (lib/weeklySafeToSpend.ts
        // weekPaceBase), so the widget's tone matches the hero's. The fill stays ringFraction.
        // A widget built before this field reads its colour from ringFraction.
        toneFraction: heroUnavailable ? 0 : wk
            ? (wk.noAllowance ? 1 : wk.left <= 0 ? 0 : Math.min(1, wk.left / Math.max(Number.EPSILON, weekPaceBase(wk))))
            : inputs.emptyRing ? 0 : dailyAllowance > 0
                ? Math.min(1, Math.max(0, safeToSpend / dailyAllowance))
                : 1,
        scoreValue,
        streakDays,
        // Only the daily spending figure is private. Next bill stays readable.
        // Withheld: none either, as in the sentinel. Swift draws "Open Stash" over the whole
        // tile then, and with bills unresolved this may be the very bill it could not read.
        nextBillMerchant: heroUnavailable ? '' : bill?.merchant ?? '',
        nextBillAmount: heroUnavailable ? '' : bill?.amount ?? '',
        nextBillWhen: heroUnavailable ? '' : bill?.when ?? '',
        // Widget chrome in the APP-SELECTED language (audit R4): every label
        // the Swift views draw ships pre-translated in the snapshot, exactly
        // like the values — Swift falls back to English only when a field is
        // absent (a pre-upgrade snapshot). System UI (the gallery card and the
        // Edit Widget picker) localizes separately via the extension's String
        // Catalog, following the DEVICE language as system surfaces should.
        ...widgetChromeLabels(wk),
        // Private widgets: Swift masks the money metrics unless a reveal window
        // (lib/widgetPrivacy.ts) is open. Bill names/dates, streak and score
        // remain visible; bill amounts follow the same reveal as the allowance.
        privateMode,
        // The LOCAL calendar day this figure belongs to. Even the weekly figure moves
        // with the day (the days left, the daily average), so it keeps the per-day
        // staleness rule: Swift compares this with the day it is rendering
        // and shows the neutral "Open Stash" state once they differ, instead of
        // yesterday's figure until the 48h cutoff (audit B4).
        dayKey: heroUnavailable ? WIDGET_DAY_UNAVAILABLE : localDayKey(now),
        updatedAt: Math.round(now.getTime() / 1000),
    };
}

/** A new calculation from the dashboard: write + reload, iOS only, best-effort,
 *  content-debounced. From this call on these inputs are the current figure;
 *  every earlier calculation still building is obsolete. */
export async function writeWidgetSnapshot(inputs: WidgetSnapshotInputs): Promise<void> {
    if (Platform.OS !== 'ios') return;
    lastInputs = inputs;
    await buildAndCommit(inputs);
}

/** Build from `inputs` under what is withheld now, and commit only if no other
 *  build started meanwhile (see latestBuild). */
async function buildAndCommit(inputs: WidgetSnapshotInputs): Promise<void> {
    const generation = writeGeneration;
    const build = ++latestBuild;
    try {
        const snapshot = await buildWidgetSnapshot(applyHeroOverride(inputs));
        // A sign-out wiped the store while we were reading — landing this
        // write would put the previous account's money back on the home
        // screen for up to 48h (audit R6).
        if (generation !== writeGeneration) return;
        // A newer calculation, or a newer build of the current one (the hero went or
        // stopped being "unavailable", the eye, privacy, language), owns the widget now.
        if (build !== latestBuild) return;
        commitSnapshot(snapshot);
    } catch {
        // Widgets are a mirror, never a dependency — dashboard flow proceeds.
    }
}

function commitSnapshot(snapshot: Record<string, unknown>): void {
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
    nativeMayShowFigure = snapshot.dayKey !== WIDGET_DAY_UNAVAILABLE;
    ExtensionStorage.reloadWidget(WIDGET_KIND);
}

/** Sign-out: wipe the snapshot so the previous account's money never lingers
 *  on a shared device's home screen (root-provider-survives-signout lesson). */
export function clearWidgetSnapshot(): void {
    if (Platform.OS !== 'ios') return;
    try {
        writeGeneration++; // invalidate any write already past its guard check
        const storage = new ExtensionStorage(WIDGET_APP_GROUP);
        storage.remove(WIDGET_SNAPSHOT_KEY);
        nativeMayShowFigure = false;
        // A reveal window granted seconds before sign-out must not outlive it.
        clearWidgetReveal(false);
        ExtensionStorage.reloadWidget(WIDGET_KIND);
        lastContentKey = null;
        lastWriteAt = 0;
        lastInputs = null;
        heroOverride = null;
        billsUnresolvedUserId = null;
    } catch { /* best-effort */ }
}

/** Tell the widget which figure the hero is showing when it is not the engine's
 *  (an active Runway), or that the hero is withholding it (`{ unavailable: true }`).
 *  `null` = the hero shows the engine figure again. Rewrites
 *  from the last dashboard inputs only when the override actually changed. */
export function setWidgetHeroOverride(
    userId: string,
    figure: WidgetHeroOverride | WidgetHeroUnavailable | null,
): void {
    const next = figure ? { userId, figure } : null;
    if (JSON.stringify(next) === JSON.stringify(heroOverride)) return;
    heroOverride = next;
    void refreshWidgetSnapshot();
}

/** Re-derive and write from the newest calculation's inputs — for state that
 *  changes OUTSIDE a dashboard derivation (the balance-hidden eye, audit B2;
 *  privacy, language, colour, what is withheld). The hidden flag is read inside
 *  buildWidgetSnapshot, so the masked content differs and the content debounce
 *  lets the write through. A refresh never changes which calculation is current.
 *
 *  Withholding takes effect at once, before any build: the unavailable snapshot
 *  needs no inputs. Before this session's first dashboard-driven write the App
 *  Group still holds whatever an EARLIER session wrote, which can carry today's
 *  day key (review R2, cold launch); with inputs, the widget may be showing this
 *  session's figure. Either way the sentinel lands now and, with inputs, the full
 *  unavailable rebuild (account pages kept for the picker) follows. With nothing
 *  withheld and no inputs, nothing is written. */
export async function refreshWidgetSnapshot(): Promise<void> {
    if (Platform.OS !== 'ios') return;
    // With inputs, buildAndCommit below takes the next build number before anything can
    // run, so no build already in flight lands after this; without inputs there is none.
    if (widgetWithheld() && (!lastInputs || nativeMayShowFigure)) {
        try {
            commitSnapshot(buildUnavailableWidgetSnapshot());
        } catch { /* best-effort, like every widget write */ }
    }
    if (lastInputs) await buildAndCommit(lastInputs);
}
