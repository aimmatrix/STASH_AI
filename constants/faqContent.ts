// constants/faqContent.ts
//
// In-app FAQ, English source. Every question and answer is a plain string so
// translateUiString can key on it — no template literals, no interpolation.
// Answers are short on purpose: one idea, one action. Deep detail lives on the
// screens the answers point at, not here.
//
// Rendered by app/profile/faq.tsx (Profile → Frequently asked questions).
// Translations: constants/i18n/profileScreensStrings.ts, except the entries
// reworded when Open Banking was hidden (constants/i18n/openBankingHideStrings.ts).

export type FaqEntry = { q: string; a: string };
export type FaqSection = { title: string; entries: FaqEntry[] };

export const FAQ_SECTIONS: FaqSection[] = [
    {
        title: 'Getting started',
        entries: [
            {
                q: 'What does Stash actually do?',
                a: 'Stash shows how much you can safely spend until your next payday, after bills, subscriptions and savings. Add your balance, income and payments once, then log what you spend and Stash keeps the number honest.',
            },
            {
                q: 'Does Stash need access to my bank?',
                a: 'No. Everything works with a manual balance. Scanning a bank statement saves you typing. You can add accounts by hand under Money tools > Connected accounts.',
            },
            {
                q: 'Is Stash built for students?',
                a: 'Yes. Weekly plans, loan drops, a student overdraft and a shared house all have a home here. You can set your plan to run until your next loan instalment instead of a payday.',
            },
        ],
    },
    {
        title: 'Bills & subscriptions',
        entries: [
            {
                q: 'Where do I see everything I pay each month?',
                a: 'Money tools > Bills & obligations lists every subscription and bill with its next date and the total committed each month. Tap the plus button to add one.',
            },
            {
                q: 'How do I edit or remove a subscription?',
                a: 'Open the Subscriptions card on your dashboard and tap the subscription. From there you can change the name, amount or date, or remove it. Removing it in Stash does not cancel it with the company.',
            },
            {
                q: 'A subscription was showing without a name. Why?',
                a: 'Some imports saved the name in a different field. That is fixed: every subscription now shows its name, and you can rename any of them from the Subscriptions card.',
            },
            {
                q: 'Can Stash find subscriptions for me?',
                a: 'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.',
            },
        ],
    },
    {
        title: 'Debt & overdrafts',
        entries: [
            {
                q: 'Where do I add a credit card, loan or overdraft?',
                a: 'Profile > Money tools > Debts & overdraft, or the + Debt button on your dashboard. Choose the type, enter what you owe and the interest rate, and Stash puts it in your payoff order.',
            },
            {
                q: 'How do I track my student overdraft?',
                a: 'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.',
            },
            {
                q: 'What is the difference between avalanche and snowball?',
                a: 'Avalanche pays the highest interest rate first and costs the least overall. Snowball clears the smallest balance first so you feel progress sooner. You can switch per debt at any time.',
            },
            {
                q: 'How do I log a payment towards a debt?',
                a: 'Open Debts & overdraft and tap Pay on the debt. Choose whether the money came from your wallet or a bank account. When a debt reaches zero Stash removes it and celebrates with you.',
            },
            {
                q: 'I am struggling with debt. Is there free help?',
                a: 'Yes, and it is free. In the UK, StepChange and National Debtline give free, confidential debt advice. Stash is not a regulated adviser, so speak to them about anything serious.',
            },
        ],
    },
    {
        title: 'Friends & sharing',
        entries: [
            {
                q: 'Can I use Stash with friends or housemates?',
                a: 'Yes. Tap Friends on your Dashboard to add friends, then split a bill with them. Splitting is free. Saving towards a shared goal together needs Pro. Only what you choose to share is visible to them.',
            },
            {
                q: 'How does splitting a bill work?',
                a: 'Open Split bills from Money tools where it is available, add the total and who was there, and Stash works out each share. Send a request to your friend and settle through your usual app or bank. Splitting is free; Pro adds receipt scanning.',
            },
            {
                q: 'What do my friends see?',
                a: 'Only what you share with them: a bill you split, or a goal you invited them to. Your balance, transactions and plan stay private.',
            },
            {
                q: 'How do I invite someone?',
                a: 'Profile > Invite friends shows your code and a share button. When a friend joins with it you each get free Pro time.',
            },
        ],
    },
    {
        title: 'Stash Pro',
        entries: [
            {
                q: 'What is included in Stash Pro?',
                a: 'Unlimited AI coaching with Solon, the debt payoff planner, receipt scanning for splits, shared goals, and deeper insights. The core budget is free and stays free.',
            },
            {
                q: 'How do I manage or cancel my subscription?',
                a: 'If you are subscribed, Profile > Stash Pro > Manage subscription opens the store subscription page. Cancelling keeps Pro until the end of the period you already paid for.',
            },
            {
                q: 'Is there a student price?',
                a: 'Yes. The paywall shows the student annual plan where it is available. Your data and features are the same as on any other Pro plan.',
            },
        ],
    },
    {
        title: 'Privacy & your data',
        entries: [
            {
                q: 'Is my money data safe?',
                a: "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.",
            },
            {
                q: 'How do I delete my account?',
                a: 'Profile > Delete account removes your profile and every record with it. This cannot be undone, so export your transactions first if you want a copy.',
            },
            {
                q: 'How do I contact support?',
                a: 'Profile > Help & feedback opens an email to the team. Include what you expected and what happened, and a screenshot if you have one.',
            },
        ],
    },
];

/**
 * Answers that differ for an account in the seven-day access pilot (lib/access,
 * docs/implementation/stash-experience/ACCESS-MATRIX.md): after the free Pro period,
 * new entries, scans, Atlas and Solon, and new plans, bills, goals and splits
 * need Pro, while records, export and settling an existing split stay free.
 * Keyed by the question; app/profile/faq.tsx swaps them in only for pilot
 * members. Translations: constants/i18n/accessPilotStrings.ts.
 */
export const FAQ_ACCESS_PILOT_ANSWERS: Record<string, string> = {
    'What is included in Stash Pro?':
        'Stash Pro includes logging and scanning spending, your plan, bills and goals, Atlas and Solon, splits, shared goals and the debt payoff planner. Your free Pro includes all of it. Afterwards you can still view and export your records without paying.',
    'Can I use Stash with friends or housemates?':
        'Yes. Tap Friends on your Dashboard to add friends, then split a bill or save towards a goal together. After your free Pro ends, new splits and shared goals need Pro; settling a split that already exists stays free. Only what you choose to share is visible to them.',
    'How does splitting a bill work?':
        'Open Split bills from Money tools where it is available, add the total and who was there, and Stash works out each share. Send a request to your friend and settle through your usual app or bank. After your free Pro ends, a new split needs Pro; settling one that already exists stays free.',
};
