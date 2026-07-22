// Onboarding v3 step configuration — pure data, zero RN/expo imports. Lives
// here (not inside components/onboarding/OnboardingFlow.tsx) for two reasons:
//  1. signup.tsx (U5) needs SIGNUP_GATE_PROGRESS_PCT for its progress strip,
//     and importing the full OnboardingFlow component would drag in
//     expo-document-picker → expo-modules-core, which breaks the
//     authScreensKeyboard jest suite's native-module mocking.
//  2. Single source of truth: the progress strip's percentage is DERIVED from
//     the same STEPS_PRE.length used for the in-flow progress bar, so it can
//     never drift out of sync with a future step being added/removed.

export type OnboardingStep = {
    id: string;
    title: string;
    subtitle: string;
    type: string;
    options?: string[];
    placeholder?: string;
};

export const STEPS_PRE: OnboardingStep[] = [
    {
        id: 'welcome_name',
        title: "Let's build your money plan",
        subtitle: 'Pick a display name we can greet you with. You can change it later.',
        type: 'welcome_name',
    },
    {
        id: 'age',
        title: 'How old are you?',
        subtitle: 'This helps us tailor budgeting advice to your life stage.',
        type: 'age_bands',
    },
    {
        id: 'primary_goal',
        title: 'What is your #1 financial goal?',
        subtitle: 'We will prioritize this in your dashboard.',
        type: 'card_selection',
        options: [
            'Saving Money',
            'Build Emergency Fund',
            'Save for a House',
            'Clear Debt',
            'Travel',
            'Other',
        ],
    },
    {
        id: 'living_situation',
        title: 'What is your living situation?',
        subtitle: 'Helps us estimate your essential costs.',
        type: 'list_selection',
        options: [
            'Renting (Private)',
            'Renting (Social)',
            'Homeowner (Mortgage)',
            'Homeowner (Outright)',
            'Living with Family',
            'Flatshare',
            'Student Housing',
            'Other',
        ],
    },
    {
        id: 'signup_gate',
        title: "You're almost set",
        subtitle: 'Create your account to save your plan and unlock the rest of setup.',
        type: 'signup_gate',
    },
];

export const STEPS_POST: OnboardingStep[] = [
    {
        id: 'identity_finish',
        title: 'Claim your username',
        subtitle: 'Pick a username so friends can find you on Stash — and enter an invite code if you have one.',
        type: 'identity_finish',
    },
    {
        id: 'income_details',
        title: "Let's set up your income",
        subtitle: 'This helps us predict your cash flow.',
        type: 'custom_income',
    },
    {
        id: 'your_cards',
        title: 'Add your accounts',
        subtitle: 'Add the bank accounts and cards you want Stash to track.',
        type: 'your_cards',
    },
    {
        id: 'statement_scan',
        title: 'Get your Spending Score',
        subtitle: "Upload a recent bank statement (PDF or CSV) and see how you're really spending. Free during setup.",
        type: 'statement_scan',
    },
];

// +1 credits the signup event that sits between the two phases. Used for the
// progress bar + "Step X of Y" so a user sees one continuous journey.
export const TOTAL_ONBOARDING_STEPS = STEPS_PRE.length + STEPS_POST.length + 1;
export const PROGRESS_FLOOR = 0.12; // never render the pre-phase bar below 12%

// signup_gate is the last STEPS_PRE entry — global step number there is
// STEPS_PRE.length, out of TOTAL_ONBOARDING_STEPS.
export const SIGNUP_GATE_PROGRESS_PCT = Math.round(
    Math.max(PROGRESS_FLOOR, STEPS_PRE.length / TOTAL_ONBOARDING_STEPS) * 100,
);

// Age is collected as a band, not a raw number (U2) — formData.age stores the
// band midpoint as an int so every downstream consumer (handleFinalSave's
// parseInt(formData.age), profile.age column) keeps working unchanged.
export const AGE_BANDS: { label: string; mid: number }[] = [
    { label: '18–24', mid: 21 },
    { label: '25–34', mid: 29 },
    { label: '35–44', mid: 39 },
    { label: '45–54', mid: 49 },
    { label: '55+', mid: 60 },
];
export const DEFAULT_AGE_BAND = AGE_BANDS[1]; // 25–34, preselected on arrival

// U7 — Spending Score grade caption, shared by the component and its tests.
export function scoreGrade(score: number): string {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Solid';
    if (score >= 40) return 'Needs attention';
    return 'At risk';
}
