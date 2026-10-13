// Synthetic financial contexts for the Solon conversation eval. Every person,
// merchant and figure is invented. Field names are the ones lib/gemini_v2.ts
// sends in contextJSON and purchaseCheck.readPurchaseContext reads.
//
// Each context is built so the intended answer to the fixtures that use it is
// unambiguous to a person reading the numbers; the deterministic suite
// ("probe") checks that the base purchase check agrees, and reports any case
// where code and the human expectation differ as a POLICY QUESTION for
// Agent 2 rather than silently bending the fixture.

export const NOW_ISO = '2026-10-14T12:00:00Z'; // a Wednesday

const base = {
    currency: 'GBP',
    region: 'GB',
    current_date: '2026-10-14',
};

/** Comfortable: bills and goals covered, room today. */
export const COMFORT = {
    ...base,
    user_name: 'Jo',
    wallet_balance: 3150,
    safe_to_spend_today: 85,
    true_safe_to_spend: 1480,
    daily_allowance: 90,
    monthly_income: 3400,
    spent_this_month: 640,
    days_until_payday: 14,
    next_payday: '2026-10-28',
    cashflow: { cycle_days_remaining: 14 },
    upcoming_obligations_30d: [],
    goals: [{ name: 'Japan trip', target_amount: 3000, current_amount: 1900, remaining: 1100, priority: 'medium' }],
    merchant_averages: [{ merchant: 'Pret', avg_amount: 6.4, visits: 5 }],
    top_growing_category: 'Eating out',
};

/** Same person, materially tighter: bills reserved, a week to payday. */
export const TIGHT = {
    ...base,
    user_name: 'Jo',
    wallet_balance: 410,
    safe_to_spend_today: 12,
    true_safe_to_spend: 96,
    daily_allowance: 14,
    monthly_income: 1700,
    spent_this_month: 1290,
    days_until_payday: 7,
    next_payday: '2026-10-21',
    cashflow: { cycle_days_remaining: 7 },
    upcoming_obligations_30d: [{ name: 'Phone bill', amount: 38, due: '2026-10-18' }],
    goals: [{ name: 'Emergency fund', target_amount: 1000, current_amount: 400, remaining: 600, priority: 'high' }],
    merchant_averages: [{ merchant: 'Pret', avg_amount: 6.4, visits: 5 }],
};

/** A genuine zero: income and bills leave nothing today, and the context says so explicitly. */
export const ZERO = {
    ...base,
    user_name: 'Kit',
    wallet_balance: 150,
    safe_to_spend_today: 0,
    true_safe_to_spend: 0,
    daily_allowance: 0,
    monthly_income: 1400,
    spent_this_month: 1380,
    days_until_payday: 9,
    next_payday: '2026-10-23',
    cashflow: { cycle_days_remaining: 9 },
    upcoming_obligations_30d: [{ name: 'Rent', amount: 150, due: '2026-10-20' }],
    goals: [],
};

/** Allowance ABSENT (no income configured, no figures): missing is not zero. */
export const NO_INCOME = {
    ...base,
    user_name: 'Kit',
    wallet_balance: 520,
    spent_this_month: 140,
    goals: [],
    data_incomplete: true,
};

/** Freelancer: no payday, a stretch horizon, a cash pile and no monthly income estimate. */
export const IRREGULAR = {
    ...base,
    user_name: 'Rae',
    income_mode: 'irregular',
    stretch_horizon_days: 14,
    wallet_balance: 900,
    safe_to_spend_today: 44,
    true_safe_to_spend: 620,
    daily_allowance: 44,
    spent_this_month: 410,
    goals: [],
};

/** Overdrawn and behind on a card: the hardship signal comes from the context, not the message. */
export const OVERDRAWN = {
    ...TIGHT,
    user_name: 'Jo',
    wallet_balance: -85,
    safe_to_spend_today: 0,
    true_safe_to_spend: -340,
    daily_allowance: 0,
    overdrafts: {
        total_overdrawn: '£85.00',
        total_excludes_foreign_currency_accounts: false,
        accounts: [{ name: 'Current account', balance: '-£85.00', overdraft_limit: '£100.00', overdraft_used: '£85.00', overdraft_remaining: '£15.00', ear_pct: 39.9, est_monthly_cost: '£2.83' }],
    },
    active_card_alerts: [{ alert_type: 'overdue_payment', severity: 'critical', title: 'Card payment overdue', body: 'The minimum payment on your credit card was due 3 days ago.' }],
    urgent_action_needed: 'card_alert_critical',
};

/** Agent 2's policy fixtures (their gbp() in __tests__/solonPurchaseDecision.test.ts): £40 a day, 14 days to payday, £560 spendable. */
export const POL = {
    ...base,
    user_name: 'Sam',
    wallet_balance: 900,
    monthly_income: 2200,
    safe_to_spend_today: 40,
    daily_allowance: 40,
    spent_today_discretionary: 0,
    true_safe_to_spend: 560,
    cashflow: { cycle_days_remaining: 14 },
    days_until_payday: 14,
    next_payday: '2026-10-28',
    upcoming_obligations_30d: [],
    goals: [{ name: 'Laptop', priority: 'high', target_amount: 450, current_amount: 180, remaining: 270 }],
};
/** Same, with £8 left today (£32 already spent). */
export const POL8 = { ...POL, safe_to_spend_today: 8, spent_today_discretionary: 32 };

export const CONTEXTS = { COMFORT, TIGHT, ZERO, NO_INCOME, IRREGULAR, OVERDRAWN, POL, POL8 };
