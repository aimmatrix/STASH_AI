// lib/moneyStretch: the pure decision engine behind the "Make it last" offer.
//
// FLOW (the UI composes these; nothing here reads Supabase or React):
//
//   1. observedDailyPace(transactions, today)        what they really spend a day
//   2. buildStretchPreview({ cash, bills, ... })     the affordable per-day plan to the money date
//   3. assessCashRisk({ preview, pace, cashFresh, ... })
//                                                    unknown | shortfall | at_risk | ok
//   4. assessBudgetPace(categoryBudgets, today)      the quiet "this budget is running ahead" row
//   5. suggestAdjustment(transactions, gapPerWeek)   at most one believable swap from their own spending
//   6. decideOffer(state)                            sheet | row | none, with every cap and suppressor
//   7. recordOfferEvent / loadOfferHistory           device-local history that feeds step 6
//
// Money is in major units at the API edge, minor units inside. Cash freshness
// (`cashFresh`) is the caller's call: see the report notes; this module only
// consumes the boolean.

export * from './adjustment';
export * from './budgetPace';
export * from './cashRisk';
export * from './evaluate';
export * from './offerPolicy';
export * from './offerStore';
export * from './pace';
export * from './preview';
export { minorFactorFor } from './money';
