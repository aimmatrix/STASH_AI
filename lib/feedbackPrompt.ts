// lib/feedbackPrompt.ts
//
// The optional post-expense feedback prompt (final_design.md §E): one question,
// asked rarely, after an online Quick Expense save. SHIPPED DARK: it only ever
// shows when the OWNER has created the `app_config` row `feedback_prompt_v1` with
// `enabled: true`. Nothing here creates, writes or enables that row.
//
//  - Config: read-only `app_config` row, 1 h AsyncStorage cache, 3 s timeout.
//    Fails CLOSED: a missing row, a read error, a timeout or a bad shape all mean
//    "off", and every number is clamped to the code floors (config can only make
//    asks rarer, never more frequent).
//  - Eligibility: `decideFeedbackPrompt` is PURE. Every rule is an explicit input,
//    so each one is tested on its own; the host (components/FeedbackPromptCard.tsx)
//    gathers the inputs and renders only on `show: true`.
//  - Dismissal memory: per-user AsyncStorage state. The permanent stop and the
//    once-per-account discovery question live in `user_nudge_state` instead
//    (lib/featureNudges.ts), so they survive a reinstall.
//
// Never throws: every IO helper returns null / false / the input on failure.

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    DISCOVERY_ANSWERS,
    INTENT_ANSWERS,
    type DismissHow,
    type FeedbackJourney,
    type FeedbackQuestion,
} from './analyticsCatalogue';

// ─── Questions ───────────────────────────────────────────────────────────────

export const FEEDBACK_CONFIG_KEY = 'feedback_prompt_v1';

export type FeedbackPromptKey = 'expense_log.intent' | 'account.discovery';

export interface FeedbackPromptSpec {
    journey: FeedbackJourney;
    question: FeedbackQuestion;
    /** `question_v`: bump when the wording or the codes change. */
    v: number;
    answers: readonly string[];
    /** English sources, translated at render (constants/i18n/feedbackPromptStrings.ts). */
    title: string;
    /** A second line under the title, or null when the title IS the question. */
    prompt: string | null;
    /** English label per answer code, in display order ("other" last). */
    labels: Readonly<Record<string, string>>;
}

/**
 * The two v1 questions. "Something else" and "A friend" are generic sources
 * that already have a translation; "TikTok" and "Instagram" are brand names and
 * render as they are in every language.
 */
export const FEEDBACK_PROMPTS: Readonly<Record<FeedbackPromptKey, FeedbackPromptSpec>> = {
    'expense_log.intent': {
        journey: 'expense_log',
        question: 'intent',
        v: 1,
        answers: INTENT_ANSWERS,
        title: 'Quick question',
        prompt: 'What were you doing just now?',
        labels: {
            just_bought: 'Logging something I just bought',
            catching_up: 'Catching up on earlier spending',
            checking_left: 'Seeing what I have left to spend',
            trying_app: 'Just trying the app',
            other: 'Something else',
        },
    },
    'account.discovery': {
        journey: 'account',
        question: 'discovery',
        v: 1,
        answers: DISCOVERY_ANSWERS,
        title: 'How did you first hear about Stash?',
        prompt: null,
        labels: {
            friend: 'A friend',
            tiktok: 'TikTok',
            instagram: 'Instagram',
            creator: 'A creator I follow',
            search: 'Searching online',
            app_store_browse: 'Browsing the app store',
            school_uni: 'School or uni',
            other: 'Somewhere else',
        },
    },
};

/** Is `answer` one of THIS question's codes (the catalogue only knows the union)? */
export function isFeedbackAnswer(key: FeedbackPromptKey, answer: unknown): answer is string {
    const spec = FEEDBACK_PROMPTS[key];
    return !!spec && typeof answer === 'string' && spec.answers.includes(answer);
}

// ─── Timing ──────────────────────────────────────────────────────────────────

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** After the 6 s logged toast and the 6.5 s review-ask slot. */
export const FEEDBACK_SHOW_DELAY_MS = 8000;
/**
 * The T+8 s check gives up when its reads (config, session, nudge rows) are still
 * out after this long: a card that turns up late lands mid-way through whatever
 * the user does next. Skipping is the safe side; the prompt is optional.
 */
export const FEEDBACK_CHECK_BUDGET_MS = 3000;
/** Sighted users only: with a screen reader on the card stays until answered. */
export const FEEDBACK_AUTO_HIDE_MS = 20_000;
export const FEEDBACK_THANKS_MS = 1500;
/** Chips stack one per row, full width, at this font scale and above. */
export const FEEDBACK_STACK_FONT_SCALE = 1.35;
/** Lifetime "Not now" taps that stop the prompt for good. */
export const FEEDBACK_STOP_AFTER_NOT_NOW = 3;

/** Code floors: no config value can make the prompt more frequent than this. */
export const FEEDBACK_HARD_FLOORS = {
    /** Never within 3 days of the previous feedback ask. */
    minGapMs: 3 * DAY,
    /** No ask-exposure event in the last 30 minutes. */
    recentAskMs: 30 * MINUTE,
    /** No error event in the last 5 minutes. */
    recentErrorMs: 5 * MINUTE,
    /** AppState active for at least 1 s (an OS permission sheet makes it inactive). */
    minActiveMs: 1000,
    /** "Not now" extends the global cooldown to 30 days. */
    notNowCooldownMs: 30 * DAY,
    /** Two non-answers in a row: 90 days. */
    nonAnswerCooldownMs: 90 * DAY,
    /** `max_asks_per_60d` window, also how long `shownAt` is kept. */
    capWindowMs: 60 * DAY,
} as const;

// ─── Config ──────────────────────────────────────────────────────────────────

export interface FeedbackConfig {
    enabled: true;
    audience: 'internal' | 'all';
    questions: Readonly<Record<FeedbackPromptKey, boolean>>;
    min_account_age_hours: number;
    journey_cooldown_days: number;
    global_cooldown_days: number;
    max_asks_per_60d: number;
}

/** The defaults, which are also the floors (ceilings for `max_asks_per_60d`). */
export const FEEDBACK_CONFIG_FLOORS = {
    min_account_age_hours: 72,
    journey_cooldown_days: 14,
    global_cooldown_days: 7,
    max_asks_per_60d: 3,
} as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The validated config, or null (= off). Fails closed on any shape error:
 * not an object, `enabled !== true`, an unknown audience, a malformed
 * `questions` entry, or a number that is not a finite number. A missing number
 * takes its default. Numbers are clamped so config can only make asks rarer.
 */
export function clampConfig(raw: unknown): FeedbackConfig | null {
    try {
        if (!isPlainObject(raw)) return null;
        if (raw.enabled !== true) return null;
        const audience = raw.audience;
        if (audience !== 'internal' && audience !== 'all') return null;

        if (!isPlainObject(raw.questions)) return null;
        const questions = {} as Record<FeedbackPromptKey, boolean>;
        for (const key of Object.keys(FEEDBACK_PROMPTS) as FeedbackPromptKey[]) {
            const entry = raw.questions[key];
            if (entry === undefined) {
                questions[key] = false;
                continue;
            }
            if (!isPlainObject(entry) || typeof entry.enabled !== 'boolean') return null;
            questions[key] = entry.enabled;
        }

        const numbers = {} as Record<keyof typeof FEEDBACK_CONFIG_FLOORS, number>;
        for (const name of Object.keys(FEEDBACK_CONFIG_FLOORS) as (keyof typeof FEEDBACK_CONFIG_FLOORS)[]) {
            const value = raw[name];
            if (value === undefined) {
                numbers[name] = FEEDBACK_CONFIG_FLOORS[name];
                continue;
            }
            if (typeof value !== 'number' || !Number.isFinite(value)) return null;
            numbers[name] = value;
        }

        return {
            enabled: true,
            audience,
            questions,
            min_account_age_hours: Math.max(FEEDBACK_CONFIG_FLOORS.min_account_age_hours, numbers.min_account_age_hours),
            journey_cooldown_days: Math.max(FEEDBACK_CONFIG_FLOORS.journey_cooldown_days, numbers.journey_cooldown_days),
            global_cooldown_days: Math.max(FEEDBACK_CONFIG_FLOORS.global_cooldown_days, numbers.global_cooldown_days),
            max_asks_per_60d: Math.min(
                FEEDBACK_CONFIG_FLOORS.max_asks_per_60d,
                Math.max(0, Math.floor(numbers.max_asks_per_60d)),
            ),
        };
    } catch {
        return null;
    }
}

export const FEEDBACK_CONFIG_CACHE_KEY = '@stashai:feedback_prompt_cfg_v1';
const CONFIG_CACHE_TTL_MS = HOUR;
export const FEEDBACK_READ_TIMEOUT_MS = 3000;

interface ConfigCacheEntry {
    /** The row's `value` as read, or null when there was no row. */
    raw: unknown;
    fetchedAt: number;
}

/** Reject after `ms` so a hung request can never hold the prompt (or anything else) up. */
function withTimeout<T>(work: PromiseLike<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        Promise.resolve(work).then(
            (value) => { clearTimeout(timer); resolve(value); },
            (error) => { clearTimeout(timer); reject(error); },
        );
    });
}

function supabaseClient(): typeof import('./supabase').supabase {
    // Required lazily, not imported (the lib/appUpdate.ts pattern): lib/supabase
    // throws at module scope without env vars, and the pure rules above must be
    // importable on their own.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('./supabase') as typeof import('./supabase')).supabase;
}

async function readCachedConfig(now: number): Promise<{ hit: boolean; raw: unknown }> {
    try {
        const stored = await AsyncStorage.getItem(FEEDBACK_CONFIG_CACHE_KEY);
        if (!stored) return { hit: false, raw: null };
        const parsed = JSON.parse(stored) as Partial<ConfigCacheEntry> | null;
        if (!parsed || typeof parsed.fetchedAt !== 'number' || !('raw' in parsed)) return { hit: false, raw: null };
        if (now - parsed.fetchedAt > CONFIG_CACHE_TTL_MS || parsed.fetchedAt > now) return { hit: false, raw: null };
        return { hit: true, raw: parsed.raw };
    } catch {
        return { hit: false, raw: null };
    }
}

async function writeCachedConfig(raw: unknown, now: number): Promise<void> {
    try {
        const entry: ConfigCacheEntry = { raw: raw ?? null, fetchedAt: now };
        await AsyncStorage.setItem(FEEDBACK_CONFIG_CACHE_KEY, JSON.stringify(entry));
    } catch {
        // best-effort: worst case the row is read again on the next check.
    }
}

/** The row's raw `value`; null when there is no row. Throws on a read error. */
async function fetchConfigRow(): Promise<unknown> {
    const { data, error } = await supabaseClient()
        .from('app_config')
        .select('value')
        .eq('key', FEEDBACK_CONFIG_KEY)
        .maybeSingle();
    if (error) throw new Error('app_config read failed');
    return data ? (data as { value?: unknown }).value ?? null : null;
}

/**
 * The feedback config, from a 1 h cache when fresh, else a bounded read of the
 * `app_config` row (a successful read is cached, row or no row). Read-only.
 * Any error, timeout, missing row or bad shape returns null (= off). Never throws.
 */
export async function readFeedbackConfig(now: number = Date.now()): Promise<FeedbackConfig | null> {
    try {
        const cached = await readCachedConfig(now);
        if (cached.hit) return clampConfig(cached.raw);
    } catch {
        // fall through to a live read
    }
    try {
        const raw = await withTimeout(fetchConfigRow(), FEEDBACK_READ_TIMEOUT_MS);
        await writeCachedConfig(raw, now);
        return clampConfig(raw);
    } catch {
        return null;
    }
}

// ─── Internal audience ───────────────────────────────────────────────────────

const internalCache = new Map<string, boolean>();

/**
 * `profiles.is_internal` for the `audience: 'internal'` stage, cached per user
 * for the process once a read answers. Fails closed: no user, an error, a
 * timeout or a non-boolean column all read as false (and are not cached).
 */
export async function isInternalUser(userId: string | null | undefined): Promise<boolean> {
    if (!userId) return false;
    const cached = internalCache.get(userId);
    if (cached !== undefined) return cached;
    try {
        const { data, error } = await withTimeout(
            supabaseClient().from('profiles').select('is_internal').eq('id', userId).maybeSingle(),
            FEEDBACK_READ_TIMEOUT_MS,
        );
        if (error || !data) return false;
        const value = (data as { is_internal?: unknown }).is_internal;
        if (typeof value !== 'boolean') return false;
        internalCache.set(userId, value);
        return value;
    } catch {
        return false;
    }
}

// ─── Per-user dismissal memory ───────────────────────────────────────────────

export const FEEDBACK_STATE_KEY_PREFIX = '@stashai:feedback_prompt_v1:';

export interface FeedbackPromptState {
    /** When the last feedback card (any question) became visible. */
    lastShownAt: number | null;
    /** Last showing per journey. */
    perJourney: { expense_log?: number; account?: number };
    /** Showings in the last 60 days. */
    shownAt: number[];
    /** Not now / ignored / navigated / backgrounded in a row; an answer resets it. */
    consecutiveNonAnswers: number;
    lifetimeNotNow: number;
    /** When "Not now" was last tapped (30-day cooldown). */
    lastNotNowAt: number | null;
}

/** A fresh state for a user who has never been asked. */
export function emptyFeedbackState(): FeedbackPromptState {
    return { lastShownAt: null, perJourney: {}, shownAt: [], consecutiveNonAnswers: 0, lifetimeNotNow: 0, lastNotNowAt: null };
}

export function feedbackStateKey(userId: string): string {
    return `${FEEDBACK_STATE_KEY_PREFIX}${userId}`;
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/**
 * Parse the stored state. No value yet → the empty state. Anything unreadable
 * → null, which the decision treats as "do not ask" (an unknown history could
 * otherwise ask too often).
 */
export function parseFeedbackState(stored: string | null | undefined): FeedbackPromptState | null {
    if (stored === null || stored === undefined) return emptyFeedbackState();
    try {
        const raw = JSON.parse(stored) as unknown;
        if (!isPlainObject(raw)) return null;
        const lastShownAt = raw.lastShownAt ?? null;
        const lastNotNowAt = raw.lastNotNowAt ?? null;
        if (lastShownAt !== null && !isTime(lastShownAt)) return null;
        if (lastNotNowAt !== null && !isTime(lastNotNowAt)) return null;
        const perJourneyRaw = raw.perJourney ?? {};
        if (!isPlainObject(perJourneyRaw)) return null;
        const perJourney: FeedbackPromptState['perJourney'] = {};
        for (const journey of ['expense_log', 'account'] as const) {
            const at = perJourneyRaw[journey];
            if (at === undefined || at === null) continue;
            if (!isTime(at)) return null;
            perJourney[journey] = at;
        }
        const shownAt = raw.shownAt ?? [];
        if (!Array.isArray(shownAt) || !shownAt.every(isTime)) return null;
        const consecutiveNonAnswers = raw.consecutiveNonAnswers ?? 0;
        const lifetimeNotNow = raw.lifetimeNotNow ?? 0;
        if (!isCount(consecutiveNonAnswers) || !isCount(lifetimeNotNow)) return null;
        return { lastShownAt, perJourney, shownAt: [...shownAt], consecutiveNonAnswers, lifetimeNotNow, lastNotNowAt };
    } catch {
        return null;
    }
}

/** This user's state; null when storage failed or the value is unreadable. Never throws. */
export async function readFeedbackState(userId: string): Promise<FeedbackPromptState | null> {
    if (!userId) return null;
    try {
        return parseFeedbackState(await AsyncStorage.getItem(feedbackStateKey(userId)));
    } catch {
        return null;
    }
}

let writeChain: Promise<unknown> = Promise.resolve();

/**
 * Read-modify-write this user's state, one write at a time (a show and its
 * outcome land back to back). Resolves the new state, or null when the read
 * failed (nothing is written then). Never rejects.
 */
export function updateFeedbackState(
    userId: string,
    change: (state: FeedbackPromptState) => FeedbackPromptState,
): Promise<FeedbackPromptState | null> {
    const run = async (): Promise<FeedbackPromptState | null> => {
        try {
            if (!userId) return null;
            const current = await readFeedbackState(userId);
            if (!current) return null;
            const next = change(current);
            await AsyncStorage.setItem(feedbackStateKey(userId), JSON.stringify(next));
            return next;
        } catch {
            return null;
        }
    };
    const result = writeChain.then(run, run);
    writeChain = result.catch(() => null);
    return result;
}

function recentShows(shownAt: readonly number[], now: number): number[] {
    return shownAt.filter((at) => now - at < FEEDBACK_HARD_FLOORS.capWindowMs && at <= now);
}

/** The card became visible for `journey`. Pure. */
export function applyShown(state: FeedbackPromptState, journey: FeedbackJourney, now: number): FeedbackPromptState {
    return {
        ...state,
        lastShownAt: now,
        perJourney: { ...state.perJourney, [journey]: now },
        shownAt: [...recentShows(state.shownAt, now), now],
    };
}

export type FeedbackOutcome = 'answered' | DismissHow;

/**
 * How a showing ended. Pure. An answer resets the non-answer streak (the
 * journey and global cooldowns then run from the showing). "Not now" and an
 * ignored card (timeout, navigated away, backgrounded) extend the streak; "Not
 * now" also counts toward the permanent stop. Undo is not the user's answer to
 * the question, so it changes nothing.
 */
export function applyOutcome(state: FeedbackPromptState, outcome: FeedbackOutcome, now: number): FeedbackPromptState {
    switch (outcome) {
        case 'answered':
            return { ...state, consecutiveNonAnswers: 0 };
        case 'not_now':
            return {
                ...state,
                consecutiveNonAnswers: state.consecutiveNonAnswers + 1,
                lifetimeNotNow: state.lifetimeNotNow + 1,
                lastNotNowAt: now,
            };
        case 'ignored_timeout':
        case 'navigated_away':
        case 'backgrounded':
            return { ...state, consecutiveNonAnswers: state.consecutiveNonAnswers + 1 };
        case 'undo':
        default:
            return state;
    }
}

// ─── Routes ──────────────────────────────────────────────────────────────────

/** The visible tab roots (app/(tabs)/_layout.tsx): Home, Goals, Chat, Profile. */
export const FEEDBACK_TAB_ROOTS: readonly string[] = ['/', '/goals', '/chat', '/profile'];

export function isTabRootRoute(route: string | null | undefined): boolean {
    return typeof route === 'string' && FEEDBACK_TAB_ROOTS.includes(route);
}

// ─── Decision ────────────────────────────────────────────────────────────────

export type FeedbackSkipReason =
    | 'disabled'
    | 'no_question'
    | 'signed_out'
    | 'anonymous'
    | 'audience'
    | 'too_new'
    | 'stopped'
    | 'state_unavailable'
    | 'session_cap'
    | 'session_ask'
    | 'recent_ask'
    | 'recent_error'
    | 'min_gap'
    | 'non_answer_cooldown'
    | 'not_now_cooldown'
    | 'global_cooldown'
    | 'journey_cooldown'
    | 'cap_60d'
    | 'app_inactive'
    | 'keyboard'
    | 'vault_locked'
    | 'not_tab_root'
    | 'busy_surface'
    | 'undone'
    | 'new_journey'
    | 'error';

export interface FeedbackDecisionInput {
    /** null = no row / error / bad shape / disabled. */
    config: FeedbackConfig | null;
    now: number;
    /** A session exists AND belongs to the account that logged the expense. */
    signedIn: boolean;
    isAnonymous: boolean;
    /** ms epoch of the account's creation; null = unknown (fails closed). */
    accountCreatedAt: number | null;
    /** `profiles.is_internal`; only consulted for `audience: 'internal'`. */
    isInternal: boolean;
    /** `feedback_prompt_stop_v1` nudge row exists (or the read failed). */
    stopped: boolean;
    /**
     * The discovery question is done: the `feedback_discovery_done_v1` nudge row exists (or the read failed), or the
     * first-use card's "How did you hear about Stash?" row was answered or skipped for this account
     * (acquisition_source_v1:<userId>, lib/plan/firstUseSource.ts). The host combines the two
     * (components/FeedbackPromptCard.tsx), so nobody is asked almost the same question twice.
     */
    discoveryDone: boolean;
    /** null = unreadable (fails closed). */
    state: FeedbackPromptState | null;
    /** When the current foreground session began (ms epoch). */
    sessionStartedAt: number;
    /** A feedback card was already shown in this foreground session. */
    shownThisSession: boolean;
    /** analyticsBus.lastAskAt() */
    lastAskAt: number | null;
    /** analyticsBus.lastErrorAt() */
    lastErrorAt: number | null;
    /** How long AppState has been `active` without a break; null = not active. */
    appActiveSinceMs: number | null;
    keyboardVisible: boolean;
    vaultUnlocked: boolean;
    /** The current route is a tab root and is the route the expense was logged on. */
    routeIsTabRoot: boolean;
    /** analyticsBus.isAnyBusySurfaceVisible() (PromoBanner countdown / expired / offer). */
    busySurface: boolean;
    /** The expense was undone since the trigger. */
    undone: boolean;
    /** Another expense journey started since the trigger. */
    newJourneySinceTrigger: boolean;
}

export type FeedbackDecision =
    | { show: true; key: FeedbackPromptKey }
    | { show: false; reason: FeedbackSkipReason };

const skip = (reason: FeedbackSkipReason): FeedbackDecision => ({ show: false, reason });

/** Discovery first (once per account), else intent; null when neither is enabled. */
function chooseQuestion(config: FeedbackConfig, discoveryDone: boolean): FeedbackPromptKey | null {
    if (config.questions['account.discovery'] && !discoveryDone) return 'account.discovery';
    if (config.questions['expense_log.intent']) return 'expense_log.intent';
    return null;
}

const within = (at: number | null | undefined, now: number, windowMs: number): boolean =>
    typeof at === 'number' && Number.isFinite(at) && now - at < windowMs;

/**
 * Should the card show now, and which question? PURE: every rule of
 * final_design.md §E ("Eligibility", "Hard floors", "Dismissal memory") is an
 * explicit input. Returns the FIRST failing rule. Never throws.
 */
export function decideFeedbackPrompt(input: FeedbackDecisionInput): FeedbackDecision {
    try {
        const { config, now, state } = input;
        const floors = FEEDBACK_HARD_FLOORS;

        // Config and question.
        if (!config || config.enabled !== true) return skip('disabled');
        const key = chooseQuestion(config, input.discoveryDone);
        if (!key) return skip('no_question');
        const journey = FEEDBACK_PROMPTS[key].journey;

        // Who.
        if (!input.signedIn) return skip('signed_out');
        if (input.isAnonymous) return skip('anonymous');
        if (config.audience === 'internal' && input.isInternal !== true) return skip('audience');
        if (
            typeof input.accountCreatedAt !== 'number' ||
            !Number.isFinite(input.accountCreatedAt) ||
            now - input.accountCreatedAt < config.min_account_age_hours * HOUR
        ) {
            return skip('too_new');
        }
        if (input.stopped || (state && state.lifetimeNotNow >= FEEDBACK_STOP_AFTER_NOT_NOW)) return skip('stopped');
        if (!state) return skip('state_unavailable');

        // Hard floors: one ask at a time.
        if (input.shownThisSession) return skip('session_cap');
        if (typeof input.lastAskAt === 'number' && input.lastAskAt >= input.sessionStartedAt) return skip('session_ask');
        if (within(input.lastAskAt, now, floors.recentAskMs)) return skip('recent_ask');
        if (within(input.lastErrorAt, now, floors.recentErrorMs)) return skip('recent_error');
        if (within(state.lastShownAt, now, floors.minGapMs)) return skip('min_gap');

        // Dismissal memory, cooldowns and the 60-day cap.
        if (state.consecutiveNonAnswers >= 2 && within(state.lastShownAt, now, floors.nonAnswerCooldownMs)) {
            return skip('non_answer_cooldown');
        }
        if (within(state.lastNotNowAt, now, floors.notNowCooldownMs)) return skip('not_now_cooldown');
        if (within(state.lastShownAt, now, config.global_cooldown_days * DAY)) return skip('global_cooldown');
        if (within(state.perJourney[journey], now, config.journey_cooldown_days * DAY)) return skip('journey_cooldown');
        if (recentShows(state.shownAt, now).length >= config.max_asks_per_60d) return skip('cap_60d');

        // At display time.
        if (typeof input.appActiveSinceMs !== 'number' || input.appActiveSinceMs < floors.minActiveMs) {
            return skip('app_inactive');
        }
        if (input.keyboardVisible) return skip('keyboard');
        if (!input.vaultUnlocked) return skip('vault_locked');
        if (!input.routeIsTabRoot) return skip('not_tab_root');
        if (input.busySurface) return skip('busy_surface');
        if (input.undone) return skip('undone');
        if (input.newJourneySinceTrigger) return skip('new_journey');

        return { show: true, key };
    } catch {
        return skip('error');
    }
}

// ─── Tests ───────────────────────────────────────────────────────────────────

export function __resetFeedbackPromptForTests(): void {
    internalCache.clear();
    writeChain = Promise.resolve();
}
