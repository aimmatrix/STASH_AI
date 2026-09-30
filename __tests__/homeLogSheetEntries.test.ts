/**
 * Home's logging entry points (launch review 2026-09-27, 5.2): every one opens
 * the one expense form, Quick Expense, and says where it came from. Pinned at
 * the source level because the Home screen is too large to render in a unit
 * test (same approach as homeFirstDaysGuards.test.ts).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const HOME = readFileSync(join(__dirname, '../app/(tabs)/index.tsx'), 'utf8');

describe('Home opens Quick Expense for every "log a spend"', () => {
    it('no longer mounts the old dashboard sheet or the shake prompt', () => {
        expect(HOME).not.toMatch(/TransactionBottomSheet/);
        expect(HOME).not.toMatch(/Enable shake to add\?/);
        expect(HOME).not.toMatch(/bottomSheetRef/);
    });

    it('opens through requestQuickExpenseOpen with an entry', () => {
        expect(HOME).toMatch(/requestQuickExpenseOpen\(\{\s*entry,/);
        expect(HOME).toMatch(/useCallback\(\(\) => openLogSheet\('home'\)/);
        expect(HOME).toMatch(/useCallback\(\(\) => openLogSheet\('plan_card'\)/);
        expect(HOME).toMatch(/useCallback\(\(\) => openLogSheet\('weekly_recap'\)/);
        expect(HOME).toMatch(/openLogSheet\('offline'\)/);
        expect(HOME).toMatch(/openLogSheet\('first_wins'\)/);
    });

    it('has no review queue left: no swipe queue, no hold-to-review on the Add expense button', () => {
        expect(HOME).not.toMatch(/SwipeQueue/);
        expect(HOME).not.toMatch(/ReviewTransactionsBtn/);
        expect(HOME).not.toMatch(/review queue/i);
    });

    it('offers Add money everywhere except the offline fallback, which has no add-cash sheet', () => {
        expect(HOME).toMatch(/onAddMoney: entry === 'offline' \? undefined : \(\) => setAddCashVisible\(true\)/);
    });

    it('keeps the retention S4 wiring: the FAB waits while a plan check-in is due', () => {
        expect(HOME).toMatch(/\{!editMode && !planCheckInDue && \(/);
        expect(HOME).toMatch(/onAddSpend=\{handlePlanAddSpend\}/);
    });

    it('refreshes the feed after a Quick Expense save or Undo', () => {
        expect(HOME).toMatch(/event\?\.reason !== 'quick-expense' && event\?\.reason !== 'quick-expense-undo'/);
    });
});
