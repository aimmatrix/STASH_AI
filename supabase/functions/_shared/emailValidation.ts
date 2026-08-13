// Shared email-address validation for sign-up and edge functions.
//
// Deno-free on purpose so Jest can import it directly and the React Native
// client can too — the same file decides "is this address worth sending to"
// on both sides of the auth boundary.
//
// Scope note: this catches addresses that can NEVER receive mail (reserved
// TLDs, documentation domains) and near-misses of the big providers. It does
// NOT catch a well-formed domain that simply does not exist (e.g. gmjy.com) —
// nothing short of an MX lookup does, and email confirmation covers that case.

/** Format check. Deliberately the same shape as lib/authValidation's rule, plus a TLD length floor. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** TLDs reserved by RFC 2606 / RFC 6761 — mail to these is undeliverable by definition. */
const RESERVED_TLDS = ['test', 'local', 'invalid', 'example', 'localhost'];

/** Domains reserved for documentation, plus junk seen in this project's own signups. */
const RESERVED_DOMAINS = [
    'example.com', 'example.org', 'example.net',
    'testing.com', 'test.com', 'email.com',
];

/** The providers worth spell-checking against — covers ~90% of this user base. */
const COMMON_DOMAINS = [
    'gmail.com', 'googlemail.com',
    'icloud.com', 'me.com', 'mac.com',
    'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
    'yahoo.com', 'yahoo.co.uk',
    'proton.me', 'protonmail.com',
    'aol.com',
];

export type EmailVerdict = 'ok' | 'malformed' | 'reserved' | 'likely_typo';

export type EmailClassification = {
    verdict: EmailVerdict;
    /** Full corrected address, present only when verdict is 'likely_typo'. */
    suggestion: string | null;
    /** User-facing explanation. Empty string when verdict is 'ok'. */
    message: string;
};

/**
 * Optimal string alignment distance (Damerau-Levenshtein without unbounded
 * transposition). Enough to catch adjacent-key slips and dropped letters.
 */
function editDistance(a: string, b: string): number {
    const rows = a.length + 1;
    const cols = b.length + 1;
    const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    for (let i = 0; i < rows; i++) d[i][0] = i;
    for (let j = 0; j < cols; j++) d[0][j] = j;

    for (let i = 1; i < rows; i++) {
        for (let j = 1; j < cols; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(
                d[i - 1][j] + 1,      // deletion
                d[i][j - 1] + 1,      // insertion
                d[i - 1][j - 1] + cost, // substitution
            );
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); // transposition
            }
        }
    }
    return d[a.length][b.length];
}

/**
 * Returns the corrected domain when the input looks like a near-miss of a
 * common provider, else null. Threshold scales with length so short domains
 * (gn.com) do not get "corrected" into something entirely different.
 */
export function suggestDomainCorrection(domain: string): string | null {
    const d = domain.trim().toLowerCase();
    if (!d) return null;
    if (COMMON_DOMAINS.includes(d)) return null;

    // A label this short carries too little signal to safely "correct": two
    // edits can turn one real short domain into a different real one (e.g.
    // gn.com is distance 2 from both me.com and msn.com), so the length-diff
    // guard below isn't enough on its own — skip suggestion entirely first.
    const label = d.split('.')[0] ?? '';
    if (label.length < 3) return null;

    let best: string | null = null;
    let bestDistance = Infinity;

    for (const candidate of COMMON_DOMAINS) {
        // Only compare against domains of broadly similar length; this stops
        // 'gn.com' matching 'gmail.com' on a permissive threshold.
        if (Math.abs(candidate.length - d.length) > 2) continue;
        const dist = editDistance(d, candidate);
        if (dist < bestDistance) {
            bestDistance = dist;
            best = candidate;
        }
    }

    return best !== null && bestDistance > 0 && bestDistance <= 2 ? best : null;
}

export function classifyEmailAddress(rawEmail: string): EmailClassification {
    const email = rawEmail.trim().toLowerCase();

    if (!EMAIL_SHAPE.test(email)) {
        return { verdict: 'malformed', suggestion: null, message: 'That does not look like an email address.' };
    }

    const domain = email.split('@')[1];
    const tld = domain.split('.').pop() ?? '';

    if (RESERVED_TLDS.includes(tld) || RESERVED_DOMAINS.includes(domain)) {
        return {
            verdict: 'reserved',
            suggestion: null,
            message: 'That email domain cannot receive mail. Please use a real address.',
        };
    }

    const corrected = suggestDomainCorrection(domain);
    if (corrected) {
        return {
            verdict: 'likely_typo',
            suggestion: `${email.split('@')[0]}@${corrected}`,
            message: `Did you mean ${corrected}?`,
        };
    }

    return { verdict: 'ok', suggestion: null, message: '' };
}

/** Server-side hard gate: reject only what can never receive mail. */
export function isSendableAddress(rawEmail: string | null | undefined): boolean {
    if (!rawEmail) return false;
    const verdict = classifyEmailAddress(rawEmail).verdict;
    return verdict === 'ok' || verdict === 'likely_typo';
}
