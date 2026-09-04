// lib/giveaway.ts
// Back-to-school MacBook Neo giveaway — the ONLY client file that talks to the
// `giveaway` edge function (docs/GIVEAWAY_BTS_2026.md).
//
// Nothing score-shaped is ever written from the client: entry, colour changes,
// points and the leaderboard all go through the function (service role), so
// the server can fingerprint the device/IP on every call and the ledger stays
// append-only. The server's giveaway_config.active is the real gate — this
// module returns { active: false } whenever it says so, no matter the flag.

import Constants from 'expo-constants';
import * as Localization from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import { Dimensions, Platform } from 'react-native';
import { supabase } from './supabase';

// ── Types (mirror supabase/functions/giveaway/index.ts) ─────────────────────

export type GiveawayColour = 'silver' | 'blush' | 'indigo' | 'citrus';
export const GIVEAWAY_COLOURS: GiveawayColour[] = ['silver', 'blush', 'indigo', 'citrus'];

/** Display metadata for the colour grid. `hex` is the lid colour, `rim` a
 *  darker edge so the swatch reads as an object, not a flat chip. */
export const GIVEAWAY_COLOUR_META: Record<GiveawayColour, { label: string; hex: string; rim: string; ink: string }> = {
    silver: { label: 'Silver', hex: '#E4E5E7', rim: '#B9BBC0', ink: '#1C1C1E' },
    blush:  { label: 'Blush',  hex: '#F3C7CD', rim: '#D99AA3', ink: '#3A1F24' },
    indigo: { label: 'Indigo', hex: '#3F4A78', rim: '#2A3255', ink: '#FFFFFF' },
    citrus: { label: 'Citrus', hex: '#F2D34C', rim: '#C9A92C', ink: '#2B2400' },
};

export interface DeviceSignals {
    install_id: string | null;
    vendor_id: string | null;
    platform: string;
    model: string | null;
    os_version: string | null;
    is_physical: boolean | null;
    is_rooted: boolean | null;
    locale: string | null;
    timezone: string | null;
    app_version: string | null;
    screen: string | null;
}

export interface GiveawayPoints {
    total: number;
    entry: number;
    daily: number;
    referral: number;
    /** One-time setup quests (connect / budget / goal / notifications). */
    quests: number;
    /** Consecutive-day milestone bonuses (7 / 14 / 30). */
    streak: number;
}

export type GiveawayQuestCode = 'connect' | 'budget' | 'goal' | 'notifications';

export interface GiveawayQuest {
    /** Server-defined; unknown codes are dropped by the client, never rendered blind. */
    code: string;
    points: number;
    /** Points landed in the ledger. */
    done: boolean;
    /** The condition holds right now (awarded on the next sync inside the window). */
    ready: boolean;
}

export interface GiveawayStreak {
    /** Run of consecutive logged days ending today, or yesterday if today is not logged yet. */
    current: number;
    /** { "7": 3, "14": 5, "30": 8 } — milestone day → bonus points. */
    bonuses: Record<string, number>;
    /** Milestones already paid. */
    earned: number[];
}

export interface GiveawayRetention {
    /** Close of the second draw's window; null = no retention draw. */
    ends_at: string | null;
    prize: string | null;
    /** Days logged after the main window closed — tickets for the second draw. */
    points: number;
}

export type GiveawayPhase = 'main' | 'retention' | null;

export interface GiveawayStatus {
    active: boolean;
    /** ISO timestamps of the earning window (present even when inactive). */
    starts_at: string | null;
    ends_at: string | null;
    prize: string;
    colours: GiveawayColour[];
    entered: boolean;
    colour: GiveawayColour | null;
    entered_at: string | null;
    points: GiveawayPoints;
    /** Local day key the server used (YYYY-MM-DD) and whether today is earned. */
    day_key: string;
    today_logged: boolean;
    /** 1-based rank among all entrants, null before entry. */
    rank: number | null;
    participants: number;
    referral: {
        code: string | null;
        friends_credited: number;
        points_per_friend: number;
        points_cap: number;
    };
    /** Only the age rule is ever surfaced; risk exclusion is invisible by design. */
    age_eligible: boolean;
    min_age: number;
    entry_points: number;
    daily_points: number;
    /** 'main' while the MacBook window is open, 'retention' after it closes
     *  until retention.ends_at, null otherwise. Server-computed. */
    phase: GiveawayPhase;
    quests: GiveawayQuest[];
    streak: GiveawayStreak;
    retention: GiveawayRetention;
}

export interface GiveawayLeaderboardRow {
    rank: number;
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    colour: GiveawayColour;
    points: number;
    is_you: boolean;
}

export interface GiveawayLeaderboard {
    active: boolean;
    generated_at: string;
    participants: number;
    top: GiveawayLeaderboardRow[];
    you: { rank: number; points: number } | null;
}

export type GiveawayRiskLevel = 'ok' | 'review' | 'excluded';

export interface GiveawayReviewItem {
    user_id: string;
    username: string | null;
    full_name: string | null;
    email_domain: string | null;
    age: number | null;
    created_at: string;
    entered_at: string;
    colour: GiveawayColour;
    risk_score: number;
    risk_level: GiveawayRiskLevel;
    risk_reasons: { code: string; weight: number; detail?: string }[];
    review_verdict: 'clear' | 'exclude' | null;
    reviewed_at: string | null;
    review_note: string | null;
    points: number;
    referral_points: number;
    friends_credited: number;
    referred_by_username: string | null;
    devices: number;
    shared_device_users: number;
    shared_ip_users: number;
}

export interface GiveawayReviewQueue {
    items: GiveawayReviewItem[];
    counts: { ok: number; review: number; excluded: number };
}

// ── Device signals ──────────────────────────────────────────────────────────

const INSTALL_ID_KEY = 'stash.giveaway.install_id';
let installIdMemo: string | null = null;

/** Keychain-backed UUID. On iOS keychain items outlive the app, so this is
 *  the one signal a "delete and reinstall" does not reset. */
async function getInstallId(): Promise<string | null> {
    if (installIdMemo) return installIdMemo;
    try {
        const existing = await SecureStore.getItemAsync(INSTALL_ID_KEY);
        if (existing) {
            installIdMemo = existing;
            return existing;
        }
        const fresh = randomUuid();
        await SecureStore.setItemAsync(INSTALL_ID_KEY, fresh, {
            keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
        });
        installIdMemo = fresh;
        return fresh;
    } catch {
        return null;
    }
}

function randomUuid(): string {
    const g = globalThis as { crypto?: { randomUUID?: () => string } };
    if (g.crypto?.randomUUID) return g.crypto.randomUUID();
    // Fallback: not cryptographically strong, but only used as a stable label.
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}

// No new native modules on purpose: expo-device/expo-application would need a
// rebuild of every dev client, and posthog-react-native optionally requires
// expo-device the moment it exists in node_modules — which crashed the
// installed dev build at boot. Everything below comes from modules already
// linked: expo-constants, react-native Platform, expo-localization.
type IosPlatformManifest = { platform?: string; model?: string | null; systemVersion?: string };
type AndroidPlatformConstants = { Model?: string; Brand?: string; Release?: string; Fingerprint?: string };

function iosManifest(): IosPlatformManifest | null {
    const ios = (Constants.platform as { ios?: IosPlatformManifest } | undefined)?.ios;
    return ios ?? null;
}

/** Best-effort "is this real hardware": iOS simulators report the CPU
 *  architecture as the model identifier; Android emulators carry 'generic',
 *  'sdk' or 'emulator' in their brand/model/fingerprint. */
function detectPhysical(model: string | null, extra: string | null): boolean | null {
    if (Platform.OS === 'ios') {
        if (!model) return null;
        return !/^(x86_64|arm64|i386)$/i.test(model);
    }
    if (Platform.OS === 'android') {
        const blob = `${model ?? ''}|${extra ?? ''}`.toLowerCase();
        if (!blob.trim()) return null;
        return !/(generic|sdk_gphone|emulator|goldfish|ranchu|vbox)/.test(blob);
    }
    return null;
}

let signalsMemo: DeviceSignals | null = null;

export async function collectDeviceSignals(): Promise<DeviceSignals> {
    if (signalsMemo) return signalsMemo;

    let model: string | null = null;
    let osVersion: string | null = Platform.Version != null ? String(Platform.Version) : null;
    let extra: string | null = null;
    try {
        if (Platform.OS === 'ios') {
            const ios = iosManifest();
            model = ios?.platform ?? ios?.model ?? null;
            osVersion = ios?.systemVersion ?? osVersion;
        } else if (Platform.OS === 'android') {
            const c = (Platform.constants ?? {}) as AndroidPlatformConstants;
            model = c.Model ?? null;
            extra = [c.Brand, c.Fingerprint].filter(Boolean).join('|') || null;
            osVersion = c.Release ?? osVersion;
        }
    } catch {
        // keep nulls
    }

    let locale: string | null = null;
    let timezone: string | null = null;
    try {
        locale = Localization.getLocales()[0]?.languageTag ?? null;
        timezone = Localization.getCalendars()[0]?.timeZone ?? null;
    } catch {
        // leave null
    }

    const { width, height } = Dimensions.get('screen');
    const signals: DeviceSignals = {
        install_id: await getInstallId(),
        // identifierForVendor needs expo-application (native) — deliberately
        // not shipped; the keychain install_id is the stronger signal anyway.
        vendor_id: null,
        platform: Platform.OS,
        model,
        os_version: osVersion,
        is_physical: detectPhysical(model, extra),
        is_rooted: null,
        locale,
        timezone,
        app_version: Constants.expoConfig?.version ?? null,
        screen: `${Math.round(width)}x${Math.round(height)}`,
    };
    signalsMemo = signals;
    return signals;
}

// ── Function calls ──────────────────────────────────────────────────────────

function messageOf(err: unknown): string {
    if (err instanceof Error && err.message) return err.message;
    if (typeof err === 'string') return err;
    return 'Something went wrong';
}

async function giveawayAction<T>(body: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T & { error?: string }>('giveaway', { body });
    if (error) {
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
            try {
                const parsed = (await ctx.json()) as { error?: string };
                if (parsed?.error) throw new Error(parsed.error);
            } catch (e) {
                if (e instanceof Error && e.message) throw e;
            }
        }
        throw new Error(messageOf(error));
    }
    if (!data) throw new Error('Empty response from giveaway');
    if ((data as { error?: string }).error) throw new Error((data as { error?: string }).error);
    return data;
}

/** Status for the current user. Sends device signals so every open refreshes
 *  the fingerprint (cheap; the server upserts by device hash). */
export async function fetchGiveawayStatus(): Promise<GiveawayStatus> {
    const device = await collectDeviceSignals();
    return giveawayAction<GiveawayStatus>({ action: 'status', device });
}

/** Enter (first time) or change the picked colour. Idempotent server-side —
 *  the +2 entry points are only ever awarded once. */
export async function enterGiveaway(colour: GiveawayColour): Promise<GiveawayStatus> {
    const device = await collectDeviceSignals();
    return giveawayAction<GiveawayStatus>({ action: 'enter', colour, device, tos_accepted: true });
}

export const fetchGiveawayLeaderboard = () => giveawayAction<GiveawayLeaderboard>({ action: 'leaderboard' });

// Founder review — the fn gates on ADMIN_USER_IDS (requireBenchAdmin); non-admins get 403.
export const fetchGiveawayReviewQueue = (level: GiveawayRiskLevel | 'all' = 'review') =>
    giveawayAction<GiveawayReviewQueue>({ action: 'review_queue', level });
export const resolveGiveawayReview = (userId: string, verdict: 'clear' | 'exclude', note?: string) =>
    giveawayAction<{ ok: true; status: string }>({ action: 'review_resolve', user_id: userId, verdict, note: note ?? null });

// ── Pure helpers (jest-covered) ─────────────────────────────────────────────

/** Whole days left in the earning window, never negative. */
export function giveawayDaysLeft(endsAt: string | null, now: Date = new Date()): number {
    if (!endsAt) return 0;
    const end = new Date(endsAt).getTime();
    if (Number.isNaN(end)) return 0;
    return Math.max(0, Math.ceil((end - now.getTime()) / 86_400_000));
}

/** True once the window has opened (entry is allowed before it opens; points
 *  only accrue inside it). */
export function giveawayWindowOpen(status: Pick<GiveawayStatus, 'starts_at' | 'ends_at'>, now: Date = new Date()): boolean {
    if (!status.starts_at || !status.ends_at) return false;
    const t = now.getTime();
    return t >= new Date(status.starts_at).getTime() && t < new Date(status.ends_at).getTime();
}

/**
 * Where the giveaway sits on the calendar right now, from the server's own
 * bounds. Drives every schedule line and the hub's pre-window / closed states.
 *
 *   upcoming   before starts_at — entry is open, nothing earns yet
 *   open       inside the main window
 *   closed     past ends_at with no second draw running
 *   retention  the second draw (server-computed phase)
 *
 * `daysLeft` is to the bound that matters for that state (retention → the
 * second draw's close, otherwise ends_at). Pure and jest-covered.
 */
export type GiveawayScheduleKind = 'upcoming' | 'open' | 'closed' | 'retention';

export function giveawayScheduleState(
    status: Pick<GiveawayStatus, 'starts_at' | 'ends_at' | 'phase'> & { retention?: Pick<GiveawayRetention, 'ends_at'> | null },
    now: Date = new Date(),
): { kind: GiveawayScheduleKind; daysLeft: number } {
    if (status.phase === 'retention') {
        return { kind: 'retention', daysLeft: giveawayDaysLeft(status.retention?.ends_at ?? null, now) };
    }
    const t = now.getTime();
    const start = status.starts_at ? new Date(status.starts_at).getTime() : NaN;
    const end = status.ends_at ? new Date(status.ends_at).getTime() : NaN;
    if (Number.isFinite(start) && t < start) return { kind: 'upcoming', daysLeft: giveawayDaysLeft(status.ends_at, now) };
    if (Number.isFinite(end) && t >= end) return { kind: 'closed', daysLeft: 0 };
    return { kind: 'open', daysLeft: giveawayDaysLeft(status.ends_at, now) };
}

/** Rank label — "#3" or "—" when unranked. */
export function giveawayRankLabel(rank: number | null): string {
    return rank && rank > 0 ? `#${rank}` : '—';
}

/** Test seam. */
export function __resetGiveawayMemo(): void {
    signalsMemo = null;
    installIdMemo = null;
}

/** Next streak milestone still to be paid: the smallest bonus day above the
 *  current run, or equal to it when that day has not landed in `earned` yet.
 *  null once every milestone is behind the user. Pure — the numbers themselves
 *  are the server's (status.streak), never derived here. */
export function giveawayNextStreakMilestone(
    streak: GiveawayStreak,
): { day: number; bonus: number } | null {
    if (!streak) return null;
    const current = Number.isFinite(streak.current) ? streak.current : 0;
    const earned = new Set(Array.isArray(streak.earned) ? streak.earned : []);
    const milestones = Object.entries(streak.bonuses ?? {})
        .map(([day, bonus]) => ({ day: Number(day), bonus: Number(bonus) }))
        .filter((m) => Number.isFinite(m.day) && m.day > 0 && Number.isFinite(m.bonus))
        .sort((a, b) => a.day - b.day);
    for (const m of milestones) {
        if (m.day > current || (m.day === current && !earned.has(m.day))) return m;
    }
    return null;
}
