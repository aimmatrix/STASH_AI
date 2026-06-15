// ============================================================================
// Lifecycle push/email touch catalog + scheduling logic (growth plan §6)
// ============================================================================
// PURE, dependency-free TypeScript — NO Deno globals, NO remote imports — so it
// can be imported by BOTH the `lifecycle-push` edge function (Deno) AND the jest
// unit suite (`__tests__/lifecyclePush.test.ts`). Keep it that way: anything
// that touches Deno.env / fetch / Supabase belongs in the edge function, not
// here.
//
// The lifecycle sequence is a server-driven D0–D14 onboarding + win-back drip
// layered on the EXISTING Expo-Push + pg_cron stack (the same pipeline the
// notify-* functions already use). Each "touch" is windowed by ACCOUNT AGE (not
// a fixed calendar instant) so that:
//   • new infra rollout does NOT backfill the whole sequence to existing users
//     — a user only ever matches touches whose [minAgeHours, maxAgeHours) window
//     currently contains their age, so a 10-day-old account only gets the D8–D14
//     win-back, never the D0 intro burst.
//   • there is no per-user timezone dependency (we don't store one). The edge
//     function additionally gates time-sensitive sends to a daytime UTC window
//     so nobody gets a 3am ping; the wide windows guarantee a daytime slot.
//
// DAYS 0–7 PUSH = HABIT ONLY, ZERO PROMO (per the growth plan). Trial /
// conversion messaging lives in the EMAIL arm (softer channel) and in WS3's
// paywall nudges — never in the push drip's first week.
// ============================================================================

export type LifecycleChannel = 'push' | 'email';

/** A condition that must hold for a touch to be eligible for a given user. */
export type TouchRequirement = 'not_activated' | 'not_pro' | 'has_email';

/** Where a tapped push should land the user (mapped to routes client-side). */
export type LifecycleTarget = 'dashboard' | 'atlas' | 'solon' | 'audit' | 'weekly';

export interface LifecycleTouch {
    /** Stable id — also the dedupe key in the lifecycle_messages table. */
    key: string;
    channel: LifecycleChannel;
    /** Inclusive lower bound (hours since signup). */
    minAgeHours: number;
    /** Exclusive upper bound (hours since signup). */
    maxAgeHours: number;
    /** All requirements must hold. Empty/omitted = unconditional. */
    requires?: TouchRequirement[];
    /** Push-only: deep-link target for the tap. */
    target?: LifecycleTarget;
}

/** Cohort row returned by the get_lifecycle_cohort() SQL function. */
export interface CohortUser {
    user_id: string;
    email: string | null;
    language: string | null;
    full_name: string | null;
    nickname: string | null;
    currency_symbol: string | null;
    is_pro: boolean;
    has_push: boolean;
    activated: boolean;
    account_age_hours: number;
}

// ─── Touch catalog ──────────────────────────────────────────────────────────
// Ordered earliest→latest. The edge function sends at most ONE push per user per
// run (the first eligible, unsent touch), so the ordering here IS the priority.
//
// Hxx in comments = approximate day. Windows are deliberately wide (≥24h) so the
// hourly cron + daytime gate always finds a slot inside the window.

export const PUSH_TOUCHES: LifecycleTouch[] = [
    // D0 +30min — first-value nudge. Unconditional.
    { key: 'd0_intro', channel: 'push', minAgeHours: 0.5, maxAgeHours: 24, target: 'dashboard' },
    // D0 evening — the headline differentiator. Unconditional (habit framing).
    { key: 'd0_solon', channel: 'push', minAgeHours: 8, maxAgeHours: 30, target: 'solon' },
    // D1 — the Strategic Audit is ready.
    { key: 'd1_audit', channel: 'push', minAgeHours: 24, maxAgeHours: 48, target: 'audit' },
    // D2 — only if they still haven't reached their first AI insight.
    { key: 'd2_no_aha', channel: 'push', minAgeHours: 44, maxAgeHours: 72, requires: ['not_activated'], target: 'atlas' },
    // D6–7 — the weekly money check-in (strongest week-1 habit hook).
    { key: 'd6_checkin', channel: 'push', minAgeHours: 132, maxAgeHours: 168, target: 'weekly' },
    // D8–D14 — dormant win-back.
    { key: 'd8_winback', channel: 'push', minAgeHours: 192, maxAgeHours: 360, target: 'atlas' },
];

export const EMAIL_TOUCHES: LifecycleTouch[] = [
    // Welcome → aha.
    { key: 'email_welcome', channel: 'email', minAgeHours: 0.25, maxAgeHours: 24, requires: ['has_email'] },
    // D1 setup.
    { key: 'email_d1_setup', channel: 'email', minAgeHours: 24, maxAgeHours: 48, requires: ['has_email'] },
    // D3 trial conversion (the ONE promo in the first week — email only, free users only).
    { key: 'email_d3_trial', channel: 'email', minAgeHours: 68, maxAgeHours: 96, requires: ['has_email', 'not_pro'] },
    // D7 habit + invite-a-friend.
    { key: 'email_d7_invite', channel: 'email', minAgeHours: 168, maxAgeHours: 216, requires: ['has_email'] },
    // D14 win-back (still not activated).
    { key: 'email_d14_winback', channel: 'email', minAgeHours: 336, maxAgeHours: 420, requires: ['has_email', 'not_activated'] },
];

export const ALL_TOUCHES: LifecycleTouch[] = [...PUSH_TOUCHES, ...EMAIL_TOUCHES];

// ─── Eligibility ─────────────────────────────────────────────────────────────

function meetsRequirements(touch: LifecycleTouch, user: CohortUser): boolean {
    for (const req of touch.requires ?? []) {
        if (req === 'not_activated' && user.activated) return false;
        if (req === 'not_pro' && user.is_pro) return false;
        if (req === 'has_email' && !user.email) return false;
    }
    return true;
}

function inWindow(touch: LifecycleTouch, ageHours: number): boolean {
    return ageHours >= touch.minAgeHours && ageHours < touch.maxAgeHours;
}

export interface SelectOptions {
    channel: LifecycleChannel;
    /** Touch keys already recorded as sent for this user+channel. */
    sentKeys?: ReadonlySet<string> | string[];
    /**
     * Current UTC hour (0–23). Push is gated to a daytime window so we never
     * fire at an antisocial hour for the UK/EU-heavy base. Pass for push;
     * ignored for email (email is hour-insensitive).
     */
    nowUtcHour?: number;
}

/** Daytime gate for push: 08:00–20:59 UTC covers UK/EU daytime. */
export const PUSH_SEND_HOUR_START = 8;
export const PUSH_SEND_HOUR_END = 21; // exclusive

export function isPushSendableHour(utcHour: number): boolean {
    return utcHour >= PUSH_SEND_HOUR_START && utcHour < PUSH_SEND_HOUR_END;
}

/**
 * Returns the ordered list of touches that are DUE for `user` on `channel` right
 * now: age inside the touch window, all requirements met, and not already sent.
 * Push callers should send only the FIRST element (one push per run); email
 * callers may send all returned (windows make multi-email-per-run rare).
 *
 * Pure + deterministic — the unit suite pins this contract.
 */
export function selectDueTouches(user: CohortUser, opts: SelectOptions): LifecycleTouch[] {
    const sent = opts.sentKeys instanceof Set
        ? opts.sentKeys
        : new Set(opts.sentKeys ?? []);

    // Push respects the daytime gate; email does not.
    if (opts.channel === 'push' && typeof opts.nowUtcHour === 'number' && !isPushSendableHour(opts.nowUtcHour)) {
        return [];
    }

    const catalog = opts.channel === 'push' ? PUSH_TOUCHES : EMAIL_TOUCHES;
    return catalog.filter((touch) =>
        !sent.has(touch.key) &&
        inWindow(touch, user.account_age_hours) &&
        meetsRequirements(touch, user)
    );
}

// ─── Copy ────────────────────────────────────────────────────────────────────
// English is authoritative. Other locales fall back to English per-key until the
// localized catalog is filled (see the localization pass). Keep brand names
// "Atlas" / "Stash" / "Solon" untranslated.

export interface PushCopy {
    title: string;
    body: string;
}

export interface EmailCopy {
    subject: string;
    heading: string;
    /** Body paragraphs (plain text; the edge function wraps them in HTML). */
    body: string[];
    cta: string;
}

/** Substitution vars available to copy. `{name}` resolves to the friendly name. */
export interface CopyVars {
    name: string;
}

type PushCatalog = Record<string, Record<string, PushCopy>>;
type EmailCatalog = Record<string, Record<string, EmailCopy>>;

// English copy. `{name}` is interpolated at render time.
const PUSH_COPY_EN: Record<string, PushCopy> = {
    d0_intro: {
        title: 'Your AI money team is ready',
        body: 'Want Atlas and Solon to keep an eye on your money for you? Open the app and meet your team.',
    },
    d0_solon: {
        title: 'Solon is ready to call you',
        body: 'Talk through your money out loud — Solon listens and helps. Tap to start your first call.',
    },
    d1_audit: {
        title: 'Your Strategic Audit is ready',
        body: 'Atlas crunched your numbers into a money health score. See what stood out.',
    },
    d2_no_aha: {
        title: "You're 1 step from your first AI insight",
        body: 'Add one expense or ask Atlas a question — your first insight is waiting.',
    },
    d6_checkin: {
        title: 'Your weekly money check-in is ready',
        body: 'See how this week went and plan the next in under a minute.',
    },
    d8_winback: {
        title: 'Atlas spotted a couple of things',
        body: "It's been a few days. Atlas looked over your spending — come see what it found.",
    },
};

const EMAIL_COPY_EN: Record<string, EmailCopy> = {
    email_welcome: {
        subject: 'Welcome to Stash — meet your AI money team',
        heading: 'Welcome, {name} 👋',
        body: [
            'Stash gives you a personal AI money team: Atlas reads your spending and finds insights, and Solon will actually call you to talk it through.',
            'The fastest way to your first "aha": add one expense or ask Atlas a question. It takes about 30 seconds.',
        ],
        cta: 'Open Stash',
    },
    email_d1_setup: {
        subject: 'Get the most out of Stash in 2 minutes',
        heading: 'A quick head start, {name}',
        body: [
            'Two things make Stash click: set your payday so your safe-to-spend is accurate, and snap a screenshot of your bank app so Atlas can read a whole month in seconds.',
            'Do those and your Strategic Audit gets a lot sharper.',
        ],
        cta: 'Finish setup',
    },
    email_d3_trial: {
        subject: 'Your Stash Pro trial — here\'s what you\'d unlock',
        heading: '{name}, here\'s what Pro adds',
        body: [
            'Your free Strategic Audit gave you a money health score. Stash Pro turns that into an everyday team: unlimited Atlas chats, Solon voice calls whenever you want, and deeper audits.',
            'Start your free trial and keep your AI money team on call.',
        ],
        cta: 'Start free trial',
    },
    email_d7_invite: {
        subject: 'One week in — keep the momentum (and bring a friend)',
        heading: 'Nice work this week, {name}',
        body: [
            "You've started building a money habit — the hardest part. Keep your weekly check-in going and you'll see the difference within a month.",
            'Saving is more fun with someone. Invite a friend to a shared goal and you both get a Pro month.',
        ],
        cta: 'Invite a friend',
    },
    email_d14_winback: {
        subject: 'Atlas noticed a few things in your spending',
        heading: 'Still here for you, {name}',
        body: [
            "It's been a couple of weeks. Atlas looked over your spending and flagged a few things worth a glance.",
            'It only takes a minute to catch back up — your money team is ready when you are.',
        ],
        cta: 'See what Atlas found',
    },
};

const PUSH_COPY: PushCatalog = { en: PUSH_COPY_EN };
const EMAIL_COPY: EmailCatalog = { en: EMAIL_COPY_EN };

/** Normalise a profiles.language value (e.g. "en-GB", "AR") to a catalog key. */
export function normaliseLang(language: string | null | undefined): string {
    if (!language) return 'en';
    return language.toLowerCase().split('-')[0];
}

function friendlyName(user: Pick<CohortUser, 'nickname' | 'full_name'>): string {
    const raw = (user.nickname || user.full_name || '').trim();
    if (!raw) return 'there';
    // First token only, and never echo an email-looking value.
    const first = raw.split(/\s+/)[0];
    return first.includes('@') ? 'there' : first;
}

function interpolate(template: string, vars: CopyVars): string {
    return template.replace(/\{name\}/g, vars.name);
}

/** Localized push copy for a touch, falling back to English per-key. */
export function getPushCopy(touchKey: string, language: string | null | undefined, user: CohortUser): PushCopy {
    const lang = normaliseLang(language);
    const entry = PUSH_COPY[lang]?.[touchKey] ?? PUSH_COPY.en[touchKey];
    if (!entry) return { title: 'Stash', body: '' };
    const vars: CopyVars = { name: friendlyName(user) };
    return { title: interpolate(entry.title, vars), body: interpolate(entry.body, vars) };
}

/** Localized email copy for a touch, falling back to English per-key. */
export function getEmailCopy(touchKey: string, language: string | null | undefined, user: CohortUser): EmailCopy {
    const lang = normaliseLang(language);
    const entry = EMAIL_COPY[lang]?.[touchKey] ?? EMAIL_COPY.en[touchKey];
    const vars: CopyVars = { name: friendlyName(user) };
    const base = entry ?? EMAIL_COPY.en[touchKey];
    return {
        subject: interpolate(base.subject, vars),
        heading: interpolate(base.heading, vars),
        body: base.body.map((p) => interpolate(p, vars)),
        cta: base.cta,
    };
}

/**
 * Register a localized catalog (used by the localization pass to add es/fr/de/…
 * without editing the English source). Exposed so the locale files can augment
 * the in-memory catalog at import time if we later split them out.
 */
export function registerPushLocale(lang: string, copy: Record<string, PushCopy>): void {
    PUSH_COPY[normaliseLang(lang)] = copy;
}
export function registerEmailLocale(lang: string, copy: Record<string, EmailCopy>): void {
    EMAIL_COPY[normaliseLang(lang)] = copy;
}
