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
