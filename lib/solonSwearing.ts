/**
 * lib/solonSwearing.ts
 *
 * "Let Solon swear" (2026-10-06): an opt-in under Roast me, so Solon in the app
 * says what the broke-girl skit ads show (videos/broke-girl-skit-2026-10-05).
 *
 * Stored as profiles.solon_swearing_confirmed_at: NULL is off; a timestamp is
 * on, written only after the user answered "Yes, I'm 18+". Read SERVER-SIDE by
 * gemini-proxy (roastSwearingFor), and only at the stored 'roast' tone on Solon,
 * so the switch shows only while Roast me is picked.
 *
 * VERSION GATE. The app is rated 4+ on the App Store; strong language needs a
 * higher age rating, and an age rating change only takes effect with a new
 * store version. So the switch shows only on a native build at or above
 * SOLON_SWEARING_MIN_NATIVE_VERSION, never on an older binary that received
 * this code through an OTA update. The native version comes from
 * expo-application (the installed binary), not app.json (which an OTA carries).
 * Raise the age rating in App Store Connect and Google Play for that version
 * BEFORE it ships.
 *
 * Every string here is an ENGLISH SOURCE KEY; translations live in
 * constants/i18n/supplementalStrings.ts, pinned by __tests__/solonSwearing.test.ts.
 */
/** The first store version whose age rating covers strong language. */
export const SOLON_SWEARING_MIN_NATIVE_VERSION = '2.3.2';

export function solonSwearingAvailable(nativeVersion: string | null | undefined): boolean {
    // Plain dotted digits only: anything unreadable is off. (Not lib/appUpdate's
    // compareVersions: it reads garbage as "equal", which would switch this on,
    // and it pulls expo-localization into every importer.)
    if (typeof nativeVersion !== 'string' || !/^\d+(\.\d+)*$/.test(nativeVersion.trim())) return false;
    const have = nativeVersion.trim().split('.').map(Number);
    const need = SOLON_SWEARING_MIN_NATIVE_VERSION.split('.').map(Number);
    for (let i = 0; i < Math.max(have.length, need.length); i++) {
        const a = have[i] ?? 0;
        const b = need[i] ?? 0;
        if (a !== b) return a > b;
    }
    return true;
}

/** The installed binary's version, or null where expo-application is unavailable (web, tests). */
export function readNativeAppVersion(): string | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Application = require('expo-application') as { nativeApplicationVersion?: string | null };
        return Application?.nativeApplicationVersion ?? null;
    } catch {
        return null;
    }
}

/** True only for a real timestamp: the stored record of the 18+ answer. Mirrors swearingConfirmed on the server. */
export function isSwearingOn(confirmedAt: unknown): boolean {
    return typeof confirmedAt === 'string' && confirmedAt.trim().length > 0 && Number.isFinite(Date.parse(confirmedAt));
}

/**
 * Is Solon really swearing right now? The server swears only with the 18+
 * answer stored AND Roast me as the stored style, and the app allows it only
 * on a binary whose age rating covers it. Anything the client adds on top of
 * the swearing (the character's middle finger) asks this, so it never shows
 * when Solon is not swearing.
 */
export function solonSwearingActive(opts: {
    confirmed: boolean;
    style: string | null | undefined;
    nativeVersion: string | null | undefined;
}): boolean {
    return opts.confirmed === true && opts.style === 'roast' && solonSwearingAvailable(opts.nativeVersion);
}

/**
 * The server's `solon_swearing` on a Solon reply: true or false as sent, null
 * for anything else (absent on an older server, or malformed), which means
 * "the server did not say".
 */
export function parseSolonSwearing(raw: unknown): boolean | null {
    return typeof raw === 'boolean' ? raw : null;
}

/**
 * Is the call swearing, for what the app adds on top (the middle finger)?
 * The server's latest word wins: it knows about the owner's test allowlist and
 * the stored style, which the app's own copies can miss. Until the server has
 * said (the first turn of a call), or after the user changed the style or the
 * switch mid-call, the app's own reading stands in. Either way the binary must
 * be one whose age rating covers it.
 */
export function solonSwearingForFinger(opts: {
    server: boolean | null;
    local: boolean;
    nativeVersion: string | null | undefined;
}): boolean {
    if (!solonSwearingAvailable(opts.nativeVersion)) return false;
    return opts.server ?? opts.local;
}

export const SOLON_SWEAR_ROW_TITLE = 'Let Solon swear';
export const SOLON_SWEAR_ROW_LINE = 'Strong language. 18+ only.';
export const SOLON_SWEAR_CONFIRM_TITLE = 'Are you 18 or over?';
export const SOLON_SWEAR_CONFIRM_BODY = 'Solon will swear at you. Never slurs.';
export const SOLON_SWEAR_CONFIRM_YES = "Yes, I'm 18+";
export const SOLON_SWEAR_CONFIRM_NO = 'No';
export const SOLON_SWEAR_SAVE_ERROR = "Couldn't save. Try again.";

/** Every user-facing source string in this module, for the i18n pin test. */
export const SOLON_SWEARING_UI_STRINGS: readonly string[] = [
    SOLON_SWEAR_ROW_TITLE,
    SOLON_SWEAR_ROW_LINE,
    SOLON_SWEAR_CONFIRM_TITLE,
    SOLON_SWEAR_CONFIRM_BODY,
    SOLON_SWEAR_CONFIRM_YES,
    SOLON_SWEAR_CONFIRM_NO,
    SOLON_SWEAR_SAVE_ERROR,
];
