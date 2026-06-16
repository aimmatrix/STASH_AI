// lib/emailSuggestion.ts
//
// Lightweight "did you mean …?" email-typo detector for the forgot-password
// screen. Catches the most common mistake — a mistyped popular email domain
// (gmial.com → gmail.com, hotmial.com → hotmail.com, gmail.con → gmail.com) —
// entirely on-device, with ZERO server round-trip and ZERO account-existence
// leak (unlike a server-side existence check, which is an enumeration oracle).
//
// It deliberately only corrects the DOMAIN against a short allow-list of popular
// providers; a genuine custom domain (e.g. an employer's) sits far enough away
// in edit distance that no suggestion fires. Suggestions are advisory — the UI
// shows a tappable hint and never blocks sending.

// Popular consumer email domains. Anything an exact match here is treated as
// already-correct (no suggestion). Includes common legitimate look-alikes
// (ymail.com, gmx.com, mail.com) so they aren't "corrected" to a near neighbour.
const KNOWN_DOMAINS: readonly string[] = [
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'ymail.com',
    'rocketmail.com',
    'yahoo.co.uk',
    'hotmail.com',
    'hotmail.co.uk',
    'outlook.com',
    'outlook.co.uk',
    'live.com',
    'live.co.uk',
    'msn.com',
    'icloud.com',
    'me.com',
    'mac.com',
    'aol.com',
    'protonmail.com',
    'proton.me',
    'gmx.com',
    'mail.com',
    'zoho.com',
    'yandex.com',
];

// Maximum edit distance at which we'll propose a correction. 2 catches single
// transpositions (gmial → gmail) and most single insert/delete/substitute slips
// without reaching unrelated domains (popular domains are ≥7 chars, so a custom
// domain almost never lands within 2 edits of one).
const MAX_DISTANCE = 2;

/** Standard Levenshtein edit distance (iterative two-row variant). */
function levenshtein(a: string, b: string): number {
    if (a === b) return 0;
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;

    let prev = new Array<number>(b.length + 1);
    let curr = new Array<number>(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;

    for (let i = 1; i <= a.length; i++) {
        curr[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(
                prev[j] + 1, // deletion
                curr[j - 1] + 1, // insertion
                prev[j - 1] + cost, // substitution
            );
        }
        [prev, curr] = [curr, prev];
    }
    return prev[b.length];
}

/**
 * Returns a corrected email if the domain looks like a typo of a popular
 * provider, otherwise null. The local part (before the @) is preserved exactly
 * as the user typed it; only the domain is normalised/corrected.
 *
 *   suggestEmailCorrection('sam@gmial.com')  -> 'sam@gmail.com'
 *   suggestEmailCorrection('sam@gmail.com')  -> null  (already correct)
 *   suggestEmailCorrection('sam@mycorp.io')  -> null  (not close to any popular domain)
 *   suggestEmailCorrection('not-an-email')   -> null
 */
export function suggestEmailCorrection(raw: string): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    const at = trimmed.lastIndexOf('@');
    if (at <= 0 || at === trimmed.length - 1) return null;

    const local = trimmed.slice(0, at);
    const domain = trimmed.slice(at + 1).toLowerCase();

    // Need a plausible "name.tld" domain before we bother.
    if (!domain.includes('.')) return null;
    // Already a known-good domain — nothing to suggest.
    if (KNOWN_DOMAINS.includes(domain)) return null;

    let best: string | null = null;
    let bestDistance = MAX_DISTANCE + 1;
    for (const candidate of KNOWN_DOMAINS) {
        const d = levenshtein(domain, candidate);
        if (d < bestDistance) {
            bestDistance = d;
            best = candidate;
        }
    }

    if (best && bestDistance >= 1 && bestDistance <= MAX_DISTANCE) {
        return `${local}@${best}`;
    }
    return null;
}
