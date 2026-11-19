// Owner phone test, 17 Nov 2026: the simulator person had no bank and no goals, so "show me my accounts" and the two-goal names could
// not be tried. SIMULATOR ONLY (the "Two banks and goals" scenario, scheduler/scenarios.ts, which is reachable only through the admin
// routes that exist with SIMULATOR=1) and the tests. Two linked banks with four accounts (one a credit card), balances read 5 minutes
// ago, and the goals "Italy holiday" and "Holiday". No credential is stored, so nothing ever tries to sync these banks.
import type { BankSync, Goal, UserState } from '../types';

export function seedTwoBanksAndGoals(state: UserState, now: Date): void {
  const at = new Date(now.getTime() - 5 * 60_000).toISOString();
  const linkedAt = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const chase: BankSync = {
    provider: 'demo', id: 'bchase01', institution: 'Chase', status: 'ok', ownNames: [], linkedAt, balanceAt: at,
    accounts: [
      { id: 'acc_chase_cur', type: 'TRANSACTION', name: 'Current account', balance: 45434, currency: 'GBP' },
      { id: 'acc_chase_sav', type: 'SAVINGS', name: 'Saver', balance: 9000, currency: 'GBP' },
    ],
  };
  const plaid: BankSync = {
    provider: 'demo', id: 'bplaid01', institution: 'Royal Bank of Plaid', status: 'ok', ownNames: [], linkedAt, balanceAt: at,
    accounts: [
      { id: 'acc_plaid_chk', type: 'TRANSACTION', name: 'Plaid Checking', balance: 1800, currency: 'GBP' },
      { id: 'acc_plaid_cc', type: 'CREDIT_CARD', name: 'Plaid Credit Card', balance: -5420, currency: 'GBP' },
    ],
  };
  state.bank = chase;
  state.moreBanks = [plaid];
  const goal = (id: string, name: string, target: number, saved: number, weekly: number): Goal => ({
    id, name, target, saved, weeklyContribution: weekly, status: 'active', createdAt: linkedAt, targetDate: '2027-06-01',
  });
  const others = state.goals.filter((g) => g.id !== 'g_italy' && g.id !== 'g_hol');
  state.goals = [...others, goal('g_italy', 'Italy holiday', 120000, 20000, 3000), goal('g_hol', 'Holiday', 50000, 5000, 1500)];
}
