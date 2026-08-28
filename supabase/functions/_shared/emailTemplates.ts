// Copy for the six transactional emails. Deno-free so Jest imports it directly.
//
// Greeting note: only 3 of 234 profiles have a name set, so "Hi there" is the
// normal case, not the fallback. Never render an empty or literal-null name.
//
// Class note: 'transactional' mail is service correspondence about something
// the user did (payment, deletion, password) and bypasses marketing consent.
// 'marketing' mail respects notify_lifecycle_email.

export type EmailTemplateKey =
    | 'welcome'
    | 'password_changed'
    | 'pro_thanks'
    | 'subscription_cancelled'
    | 'account_deleted'
    | 'promo_ending';

export type EmailClass = 'transactional' | 'marketing';

export type TemplateVars = {
    name?: string | null;
    /** Human-formatted date, e.g. "1 October 2026". Used by subscription_cancelled and promo_ending. */
    accessEndsOn?: string | null;
};

export type RenderedEmail = {
    subject: string;
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaPath: string;
};

export const EMAIL_TEMPLATES: Record<EmailTemplateKey, { class: EmailClass }> = {
    welcome: { class: 'marketing' },
    password_changed: { class: 'transactional' },
    pro_thanks: { class: 'transactional' },
    subscription_cancelled: { class: 'transactional' },
    account_deleted: { class: 'transactional' },
    promo_ending: { class: 'marketing' },
};

function greeting(name?: string | null): string {
    const trimmed = (name ?? '').trim();
    return trimmed.length > 0 ? `Hi ${trimmed},` : 'Hi there,';
}

export function renderTemplate(key: EmailTemplateKey, vars: TemplateVars): RenderedEmail {
    const hi = greeting(vars.name);
    const endsOn = (vars.accessEndsOn ?? '').trim();

    switch (key) {
        case 'welcome':
            return {
                subject: 'Welcome to Stash',
                heading: 'You’re in.',
                paragraphs: [
                    `${hi} thanks for signing up to Stash.`,
                    'Stash reads your spending and tells you what it actually means — what you can safely spend, what is quietly draining you, and where the money went.',
                    'The fastest start is to scan a bank statement. It takes about a minute and everything else builds on it.',
                ],
                cta: 'Scan your first statement',
                ctaPath: '/scanner',
            };

        case 'password_changed':
            return {
                subject: 'Your Stash password was changed',
                heading: 'Password changed',
                paragraphs: [
                    `${hi} your Stash password was just changed.`,
                    'If this was you, there is nothing to do.',
                    'If it was not you, reset your password immediately and check that your email account is secure.',
                ],
                cta: 'Reset your password',
                ctaPath: '/forgot-password',
            };

        case 'pro_thanks':
            return {
                subject: 'You’re on Stash Pro',
                heading: 'Thanks for going Pro.',
                paragraphs: [
                    `${hi} your Stash Pro subscription is active.`,
                    'That unlocks unlimited statement scans, the full Solon voice assistant, cashflow forecasting and net worth tracking.',
                    'You can manage or cancel your subscription any time from your profile.',
                ],
                cta: 'Open Stash',
                ctaPath: '/',
            };

        case 'subscription_cancelled':
            return {
                subject: 'Your Stash Pro subscription is cancelled',
                heading: 'Subscription cancelled',
                paragraphs: [
                    `${hi} your Stash Pro subscription has been cancelled and will not renew.`,
                    endsOn
                        ? `You keep full Pro access until ${endsOn}. Nothing changes before then.`
                        : 'You keep full Pro access until the end of your current billing period.',
                    // Win-back: name what actually stops working, and when —
                    // most cancellations happen in iOS Settings, so this email
                    // is the only save surface those users ever see.
                    'After that, unlimited Atlas chat, statement scanning, Solon voice and cashflow forecasting switch off. Your data stays exactly where it is — resubscribe whenever you like and everything is still here.',
                ],
                cta: 'Keep Stash Pro',
                ctaPath: '/paywall',
            };

        case 'account_deleted':
            return {
                subject: 'Your Stash account has been deleted',
                heading: 'Account deleted',
                paragraphs: [
                    `${hi} your Stash account and its data have been permanently deleted, as you asked.`,
                    'This cannot be undone. If you had an active subscription, cancel it in your App Store or Google Play account — deleting the account here does not stop store billing.',
                    'If you did not request this, contact us straight away.',
                ],
                cta: 'Contact support',
                ctaPath: '/support',
            };

        case 'promo_ending':
            return {
                subject: 'Your free Stash Pro ends soon',
                heading: 'Your free Pro is ending.',
                paragraphs: [
                    `${hi} you have had Stash Pro free through September.`,
                    endsOn
                        ? `That ends on ${endsOn}. After it does, unlimited scans, Solon voice, forecasting and net worth tracking go back to Pro-only.`
                        : 'That ends on 1 October. After it does, the Pro features go back to Pro-only.',
                    'If it earned its place this month, keeping it takes one tap.',
                ],
                cta: 'Keep Stash Pro',
                ctaPath: '/paywall',
            };
    }
}
