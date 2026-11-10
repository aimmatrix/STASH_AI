// Validation shared by the sign-up and sign-in screens.
//
// The password rules live here rather than inside a submit handler because the
// sign-up screen shows them LIVE: the field tells you the first rule you have
// not met yet while you type, instead of rejecting you one rule at a time on
// each submit. Both screens use the same email check so "looks valid" means the
// same thing on either side of the auth boundary.

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
    return EMAIL_REGEX.test(email.trim());
}

/** Ordered: the first failing rule is the one worth naming to the user. */
const PASSWORD_RULES: { test: (p: string) => boolean; unmet: string }[] = [
    { test: (p) => p.length >= 8, unmet: 'At least 8 characters' },
    { test: (p) => /[A-Z]/.test(p), unmet: 'Add an uppercase letter' },
    { test: (p) => /[0-9]/.test(p), unmet: 'Add a number' },
    { test: (p) => /[^A-Za-z0-9]/.test(p), unmet: 'Add a symbol' },
];

export function isValidPassword(password: string): boolean {
    return PASSWORD_RULES.every((rule) => rule.test(password));
}

export type PasswordHint = {
    /** Helper line shown under the password field. */
    message: string;
    /** True once every rule passes — the caller styles this state differently. */
    satisfied: boolean;
};

/**
 * The live helper line. Before typing it states the whole requirement up front;
 * while typing it names only the first unmet rule; once everything passes it
 * confirms rather than going silent, so the field never looks unfinished.
 */
export function describePassword(password: string): PasswordHint {
    if (password.length === 0) {
        return { message: '8+ characters, with a number and a symbol.', satisfied: false };
    }
    const failing = PASSWORD_RULES.find((rule) => !rule.test(password));
    if (failing) return { message: failing.unmet, satisfied: false };
    return { message: `${password.length} characters — strong enough.`, satisfied: true };
}

// Supabase returns raw English auth errors ("Password is known to be weak and
// easy to guess, please choose a different one." — the HIBP leaked-password
// check). Map the expected ones to copy that says what to DO next.
export function friendlySignUpError(raw: string): string {
    if (/weak|easy to guess|pwned|breach|compromised/i.test(raw)) {
        return 'That password is too easy to guess — make it longer or mix in a few unexpected words.';
    }
    if (/already registered|already exists/i.test(raw)) {
        return 'That email already has an account — log in below instead.';
    }
    return raw || 'Could not create your account. Please try again.';
}

// Re-exported so the sign-up screen and the edge functions apply the SAME
// rules. The module lives under supabase/functions/_shared because edge
// functions cannot import from lib/, but the client can import from there.
export {
    classifyEmailAddress,
    suggestDomainCorrection,
    isSendableAddress,
    type EmailVerdict,
    type EmailClassification,
} from '../supabase/functions/_shared/emailValidation';

/** Supabase errors carry `code` / `status` on the Error object; plain Errors don't. */
type AuthErrorLike = { message?: unknown; code?: unknown; status?: unknown; name?: unknown };

/**
 * Turns a sign-in failure into one line the person can act on (English source;
 * translated at render by AuthError). Never shows Supabase's raw wording, e.g.
 * "Invalid login credentials".
 */
export function friendlySignInError(error: unknown): string {
    const e = (error && typeof error === 'object' ? error : {}) as AuthErrorLike;
    const code = typeof e.code === 'string' ? e.code : '';
    const status = typeof e.status === 'number' ? e.status : undefined;
    const msg = typeof e.message === 'string' ? e.message : typeof error === 'string' ? error : '';

    if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
        return 'That email and password don’t match. Check them, or tap Forgot password?';
    }
    if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
        return 'Confirm your email first. Tap the link we sent you, then log in.';
    }
    if (
        status === 429
        || code === 'over_request_rate_limit'
        || code === 'over_email_send_rate_limit'
        || /rate limit|too many requests/i.test(msg)
    ) {
        return 'Too many tries. Wait a minute, then try again.';
    }
    if (
        e.name === 'AuthRetryableFetchError'
        || /network request failed|failed to fetch|network|timed? ?out|offline/i.test(msg)
    ) {
        return 'Couldn’t reach Stash. Check your connection and try again.';
    }
    return 'Something went wrong. Please try again.';
}
