// UNCERTAIN_MONEY_RULE (task 2.2, orchestrator rule): budgets are conservative.
//  - Uncertain money OUT counts as spending while its question waits, and is corrected when the user answers.
//  - Uncertain money IN is not income until the user answers.
// This is the ONE place that says so; engine/moves.ts (transfers out Stash cannot place) and engine/income.ts (credits Stash
// cannot place) both ask it. To change what an unanswered question does to the budget, change this function.
export function provisionalTreatment(direction: 'out' | 'in'): 'count' | 'hold' {
  return direction === 'out' ? 'count' : 'hold';
}
