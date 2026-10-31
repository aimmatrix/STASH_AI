// lib/budgetPlanNotes.ts
//
// Every sentence "Build from spending" adds to the budget editor beyond the
// builder's own notes (lib/spendingAudit.ts BUILD_FROM_SPENDING_NOTES): shared
// bills, the before-payday line, things to check, why each limit is what it is,
// and "How this was worked out". Fixed English sources, kept free of imports so
// the translation module and its tests can read them on their own
// (constants/i18n/budgetNotesStrings.ts translates them all). lib/budgetPlan.ts
// fills them.

/** Every sentence the plan can add to the editor. Fixed English sources. */
export const BUDGET_PLAN_NOTES = {
    billsOnly: 'Too little spending history for everyday limits yet, so this plan covers your bills. Scan your bank app to fill in the rest.',
    billsUnreadable: 'Could not read your bills right now, so there are no suggestions yet. Nothing has changed. Try again.',
    needsChecking: 'Some bills need checking: {names}. They are not in these limits, so this plan is not checked against them.',
    noDueDate: '{name} has no due date, so it is not in this plan. Add its date in Bills.',
    matchedByAmount: 'Your {merchant} payments are counted as {bill}. If they are different bills, add both.',
    possibleDuplicate: '{bill} may already be in your spending as {merchant}. Check it is not counted twice.',
    possibleSameBill: '{first} and {second} look like they could be one bill. Both are counted. If they are the same bill, delete one.',
    regularBill: 'Is the {amount} {category} payment to {name} a regular bill? It counts as monthly until you mark it one-off.',
    spreadBill: 'The {amount} {category} payment to {name} is spread over a year. If it repeats every month, add it in Bills.',
    regularBillNoName: 'Is the {amount} {category} payment on {date} a regular bill? It counts as monthly until you mark it one-off.',
    spreadBillNoName: 'The {amount} {category} payment on {date} is spread over a year. If it repeats every month, add it in Bills.',
    stale: 'Nothing logged since {date}, so these amounts come from older spending. Log recent spending or check them before saving.',
    incomeIrregular: 'Your income looks irregular, about {amount} a month on average. Add your usual income to plan with a confirmed figure.',
    incomeEstimated: 'Income of about {amount} a month is estimated from your history. Add your income to confirm it.',
    windowShortNamed: 'Short by {amount} on {date}: {name} is due before payday.',
    windowShortNamed30: 'Short by {amount} on {date}: {name} is due in the next 30 days.',
    windowShort: 'Bills and essentials before payday come to {amount} more than you have.',
    windowShort30: 'Bills and essentials in the next 30 days come to {amount} more than you have.',
    windowTight: 'Your monthly plan fits, but there is no flexible money left before payday.',
    windowTight30: 'Your monthly plan fits, but there is no flexible money left for the next 30 days.',
    windowFits: 'Before payday on {date}: {cash} now, {bills} of bills and about {essentials} for essentials, leaving {left}.',
    windowFits30: 'Next 30 days: {cash} now, {bills} of bills and about {essentials} for essentials, leaving {left}.',
    windowNoCash: 'Add your balance to check the {bills} of bills due before payday.',
    windowNoCash30: 'Add your balance to check the {bills} of bills due in the next 30 days.',
    reasonCommitted: 'Includes {amount} a month of bills and subscriptions.',
    reasonSpending: 'You usually spend about {amount} a month here.',
    reasonSavings: 'Sets aside {amount} a month for savings and goals.',
    reasonCutSavings: 'Below your usual spending, to make room for savings and goals.',
    reasonCutIncome: 'Below your usual spending, so the plan fits your income.',
    reasonKept: 'Kept the limit you set.',
    reasonBelowSetIncome: 'Lower than the {amount} you set, so the plan fits your income.',
    reasonBelowSetSavings: 'Lower than the {amount} you set, to make room for savings and goals.',
    reasonProvisional: 'Includes a {amount} payment to check.',
    evidenceIncomeProfile: 'Income: {amount} a month, from your profile.',
    evidenceIncomeHistory: 'Income: about {amount} a month, estimated from your history.',
    evidenceIncomeNone: 'Income: not set, so there is no savings target.',
    evidenceCoverage: 'Spending: {observed} of {window} months have records. Months with nothing logged are left out, not counted as zero.',
    evidenceMatched: '{merchant} payments are counted as {bill}, not as extra spending.',
    evidenceRate: '{currency} converted at {rate}, checked {date}.',
    evidenceCash: 'Money now: {cash}, from your wallet and linked current accounts.',
    evidenceCommitment: '{name}: {monthly} a month, next due {date}.',
    evidenceCommitmentEnds: '{name}: {monthly} this month, last payment {date}.',
    evidenceCommitmentSaving: '{name}: {monthly} a month, so the {amount} still to pay is ready by {date}.',
} as const;
