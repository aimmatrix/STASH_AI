// Onboarding v4 step configuration — pure data, zero RN/expo imports. Lives
// here (not inside components/onboarding/OnboardingFlow.tsx) so screens and
// tests can import step math without dragging in expo-document-picker →
// expo-modules-core, which breaks jest native-module mocking.
//
// v4 (2026-07-22, auth-first restructure): the account is created BEFORE the
// funnel — a fresh install lands on the signup entry screen (email / Apple /
// Google), so the anonymous pre-phase and the mid-flow signup_gate are gone.
// One authenticated step array, ordered so the flow opens with the prefilled
// "already done for you" steps and ends on the statement scan → Spending
// Score reveal (public score, Pro-gated breakdown).

export type OnboardingStep = {
    id: string;
    title: string;
    subtitle: string;
    type: string;
    options?: string[];
    placeholder?: string;
};

export const ONBOARDING_STEPS: OnboardingStep[] = [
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

export const TOTAL_ONBOARDING_STEPS = ONBOARDING_STEPS.length;
export const PROGRESS_FLOOR = 0.12; // never render the bar below 12%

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
