// lib/onboardingSteps.ts
//
// The onboarding step list, extracted from OnboardingFlow so the order and
// the auth boundary are pure data that jest can assert on. v5 ("deferred
// auth", 2026-08-26) moves the sign-up wall from before the questions to
// after the reveal: everything in phase 'pre_auth' must run with NO session
// and NO network — answers live only in the local draft until the user
// chooses to keep them.
//
// Steps carry `field` when the formData key differs from the step id (the
// Continue-button validation reads formData[field ?? id]; renaming an id
// without this silently disables the button forever).

import type { IncomeSource } from './incomeMode';

export type StepPhase = 'pre_auth' | 'post_auth';

export type OnboardingStep = {
    id: string;
    /** formData key validated/read for this step when it differs from `id`. */
    field?: string;
    phase: StepPhase;
    title: string;
    subtitle: string;
    type: string;
    options?: string[];
    placeholder?: string;
    /**
     * Label on the footer's primary button. Every step names its own next
     * move (2026-09-01 clarity pass) — an anonymous chevron was the single
     * biggest "what happens now?" complaint. Defaults to "Continue".
     */
    cta?: string;
    /**
     * True for the steps that actually ask the user something. Drives the
     * "2 of 5" counter beside the progress bar — display/hook steps (score
     * intro, reveal, tease, wall) are deliberately NOT counted so the promise
     * "five quick questions" on the language step stays honest.
     */
    question?: boolean;
};

/**
 * Analytics tag carried on every onboarding event so the pre/post funnel
 * comparison is unambiguous in PostHog.
 */
export const ONBOARDING_FLOW_VERSION = 'v5_deferred_auth';

/**
 * How lump-sum money arrives. Deliberately region-neutral: "monthly" covers
 * SAAS and BAföG, "termly" covers SLC and US semester disbursements,
 * "varies" covers family transfers — no country's funding body is ever
 * named (39% of users are outside the UK).
 */
export type LumpCadence = 'monthly' | 'termly' | 'yearly' | 'varies';

export function buildOnboardingSteps(ctx: {
    incomeSources: IncomeSource[];
    hasSession: boolean;
}): OnboardingStep[] {
    const steps: OnboardingStep[] = [
        {
            id: 'language',
            phase: 'pre_auth',
            title: 'Choose your language',
            subtitle: 'Five quick questions — no account needed yet. We’ll show you your number first.',
            type: 'language_select',
            cta: 'Continue',
        },
        {
            // The hook that carries users through the questions (item 7,
            // 2026-08-27): promise the Money Score up front so the wall at
            // the end pays off something already wanted. Pure display — the
            // real score still only lands with the post-auth statement scan.
            id: 'score_intro',
            phase: 'pre_auth',
            title: 'Discover your Money Score',
            subtitle: 'Answer a few quick questions and Stash scores how you handle money — with a plan to push it higher.',
            type: 'score_intro',
            cta: 'Let’s go',
        },
        {
            id: 'focus',
            field: 'primary_goal',
            phase: 'pre_auth',
            title: 'What are you trying to sort?',
            subtitle: 'Pick the one that stings most. You can change it later.',
            type: 'card_selection',
            question: true,
            options: [
                'Make it last until payday',
                'Stop being surprised by bills',
                'Save for something',
                'Clear debt or an overdraft',
                'Just see where it goes',
            ],
        },
        {
            // Name moved BEFORE the wall (user feedback 2026-08-27, item 5):
            // asking after signup felt backwards. Display name only — username
            // stays post-auth (set_username has a 7-day cooldown an abandoned
            // anonymous flow must never burn). Age lives here too (item 4,
            // 2026-08-27) — same 13+ rule the signup step used to enforce,
            // asked earlier so the wall stays a single decision.
            id: 'nickname',
            phase: 'pre_auth',
            title: 'What should we call you?',
            subtitle: 'First name or nickname — skip it if you like. Your age tailors the advice to your life stage.',
            type: 'nickname',
            question: true,
        },
        {
            id: 'money_sources',
            phase: 'pre_auth',
            title: 'How does money reach you?',
            subtitle: 'No wrong answers — pick everything that applies.',
            type: 'money_sources',
            question: true,
        },
        {
            id: 'income_details',
            phase: 'pre_auth',
            title: 'When does it land, and how much?',
            subtitle: 'This helps us predict your cash flow.',
            type: 'custom_income',
            question: true,
        },
        {
            id: 'standing',
            phase: 'pre_auth',
            title: 'What’s already spoken for?',
            subtitle: 'Rent is the one that decides everything. The rest you can add later.',
            type: 'standing',
            question: true,
            cta: 'Show my number',
        },
        {
            id: 'reveal',
            phase: 'pre_auth',
            title: 'Here’s your number',
            subtitle: '',
            type: 'reveal',
            cta: 'Continue',
        },
        {
            // The activation hook (canvas 2026-08-27): the score exists, the
            // wall unlocks it. Pure display step — no network, no claims of a
            // computed number (the real score lands with the statement scan).
            id: 'score_tease',
            phase: 'pre_auth',
            title: 'Your Money Score is ready',
            subtitle: 'Scored from how you handle money — with a plan to push it higher.',
            type: 'score_tease',
            cta: 'Save my plan',
        },
        {
            id: 'signup',
            phase: 'pre_auth',
            title: 'Keep your plan',
            subtitle: 'It lives on your account, not just this phone.',
            type: 'signup',
        },
        {
            // First thing past the wall (item 7, 2026-08-27): the statement
            // scan is what unlocks the promised score, so it runs while the
            // signup momentum is still warm. Completing OR skipping it lands
            // on identity — the full save stays after identity.
            id: 'smart_import',
            phase: 'post_auth',
            title: 'Want the real numbers?',
            subtitle: 'Your plan is built from what you typed. Upload up to 3 months of bank statements (PDF or CSV) and Stash AI replaces the estimates with what actually happened.',
            type: 'smart_import_upsell',
            cta: 'Skip for now',
        },
        {
            id: 'identity',
            phase: 'post_auth',
            title: 'How should we know you?',
            subtitle: 'Pick a display name we can greet you with, and a username so friends can find you on Stash.',
            type: 'identity',
            cta: 'Build my plan',
        },
    ];
    return steps;
}

/** Index of the first post-auth step (the step after the signup wall). */
export function firstPostAuthIndex(steps: OnboardingStep[]): number {
    const i = steps.findIndex((s) => s.phase === 'post_auth');
    return i === -1 ? steps.length : i;
}

/** -1 when the id is unknown — callers fall back to step 0. */
export function indexOfStepId(steps: OnboardingStep[], id: string): number {
    return steps.findIndex((s) => s.id === id);
}

/**
 * Back-navigation guard: once a session exists, back must never walk from a
 * post-auth step across the wall into pre-auth territory (the answers there
 * are already persisted, and the signup step would render for a signed-in
 * user).
 */
export function canGoBack(steps: OnboardingStep[], index: number, hasSession: boolean): boolean {
    if (index <= 0) return false;
    if (!hasSession) return true;
    const prev = steps[index - 1];
    const cur = steps[index];
    if (cur?.phase === 'post_auth' && prev?.phase === 'pre_auth') return false;
    return true;
}

/**
 * Position of `index` among the question steps, or null when the step at
 * `index` isn't one (hook/reveal/wall steps show the bar alone).
 */
export function questionProgress(
    steps: OnboardingStep[],
    index: number,
): { current: number; total: number } | null {
    const step = steps[index];
    if (!step?.question) return null;
    const questions = steps.filter((s) => s.question);
    const current = questions.indexOf(step) + 1;
    return { current, total: questions.length };
}
