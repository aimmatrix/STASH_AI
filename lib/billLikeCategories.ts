// lib/billLikeCategories.ts
//
// The categories whose payments are scheduled bills, not everyday spending: they
// are paid once a month, so a weekly slice of them is meaningless (£600 rent
// against a £138 week reads "433%") and they never count towards a daily
// spending pace. Pure and import-free so the light-weight money modules
// (lib/moneyStretch, lib/budgetInputs) can share ONE definition without pulling
// in the safe-to-spend engine.
//
// hooks/useDashboardData.ts keeps its own MONTHLY_BILL_CATEGORIES copy of the
// same three names for its budget warnings; point it here when that file is next
// edited.

export const BILL_LIKE_CATEGORIES: ReadonlySet<string> = new Set(['Housing', 'Bills', 'Subscriptions']);
