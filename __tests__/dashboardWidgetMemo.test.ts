/**
 * Regression guard for the dashboard render LIVELOCK (2026-07-24).
 *
 * The freeze was not a single runaway effect — it was capacity collapse. Tab
 * screens are never frozen once visited (the app deliberately does not call
 * `enableFreeze()`; see the tab-perf audit, where react-freeze was measured and
 * refuted), so every visited tab stays live and re-renders on shared context
 * changes. Cost per render pass is therefore a SHARED budget across tabs, and
 * `components/Pressable.tsx` uses `unstable_pressDelay`, so once that budget
 * blows, no press can be recognised and the app reads as frozen while the JS
 * thread is still alive.
 *
 * The structural fix was to memoize the dashboard's widget layer so that a
 * re-render of the ~4,000-line dashboard screen does not cascade into
 * re-rendering every widget subtree. That fix is invisible: nothing fails, the
 * app just gets slower, and it silently regresses the moment someone adds a
 * widget card without a `memo()` wrap.
 *
 * This test makes the invariant enforceable:
 *   1. Every persistent dashboard widget card is wrapped in React.memo.
 *   2. The widget registry has not grown without this list being updated — so a
 *      NEW widget forces a conscious memo decision instead of silently
 *      inheriting the freeze.
 *
 * Deliberately source-text inspection rather than importing the components:
 * importing dashboard widgets drags Expo native modules into jest and the suite
 * fails to load (same reason the other guards in this folder read source).
 *
 * NOT covered on purpose: modals (RN `Modal` already returns null when hidden,
 * so they cost nothing while closed, and memoizing them breaks nothing but buys
 * nothing), primitives like `components/Text.tsx` / `components/Pressable.tsx`
 * (wrapping those would add a comparison on the hottest components in the app),
 * and one-shot banners that only mount once per user.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..');

/** Reads a repo-relative source file. */
function read(rel: string): string {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

/**
 * True when the file's EXPORTED component is wrapped in React.memo.
 *
 * Checks the export, not merely the presence of a `memo(` call, so a file that
 * memoizes an internal sub-component (e.g. SubscriptionCarousel's row) while
 * leaving its own export unwrapped still fails. Covers every form used in this
 * repo — `memo(function X(`, `memo(Base)`, `memo(forwardRef(...))`, and the
 * `const X = memo(...)` + `export default X` split.
 */
function exportsMemoizedComponent(source: string): boolean {
    // export const X = memo(...) / export default memo(...) / React.memo variants
    if (/export\s+(?:const|default)\s[^\n]*?(?:React\.)?memo\s*\(/.test(source)) return true;

    // const X = memo(...) ... later re-exported as default or named
    const assigned = [...source.matchAll(/const\s+(\w+)\s*=\s*(?:React\.)?memo\s*\(/g)].map(
        (m) => m[1],
    );
    return assigned.some((name) =>
        new RegExp(`export\\s+default\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b`).test(source),
    );
}

/**
 * The persistent widget cards — the components that render inside the
 * dashboard's scrolling widget stack and therefore re-render on every
 * dashboard render pass unless memoized.
 */
const WIDGET_CARD_FILES = [
    'components/AIWhisper.tsx',
    'components/BalanceHeader.tsx',
    'components/BudgetRebalanceCard.tsx',
    'components/CategoryBudgetProgress.tsx',
    'components/CreditCardDashboardCard.tsx',
    'components/DebtSummaryCard.tsx',
    'components/FirstWinsCard.tsx',
    'components/HabitChangeCard.tsx',
    'components/MoneyProfileTile.tsx',
    'components/MonthlyReviewCardNew.tsx',
    'components/RegionTaxCard.tsx',
    'components/ReviewTransactionsBtn.tsx',
    'components/SolonCallCard.tsx',
    'components/SolonFlagsCard.tsx',
    'components/SplitBillCard.tsx',
    'components/SubscriptionCarousel.tsx',
    'components/UkTaxCard.tsx',
    'components/dashboard/AsyncProTileError.tsx',
];

/**
 * Widget bodies that live inside the dashboard screen itself rather than in
 * their own file. They are just as exposed to the render budget, so they carry
 * the same requirement.
 */
const LOCAL_TILE_COMPONENTS = ['CashflowTile', 'NetWorthTile', 'AsyncProTileSkeleton'];

/**
 * Number of entries in DASHBOARD_WIDGETS at the time this guard was written.
 * Bump it together with WIDGET_CARD_FILES above — the point of the assertion is
 * that adding a widget cannot silently skip the memo requirement.
 */
const KNOWN_WIDGET_REGISTRY_SIZE = 14;

describe('dashboard widget memoization (freeze regression guard)', () => {
    it.each(WIDGET_CARD_FILES)('%s exports a React.memo-wrapped component', (rel) => {
        expect(exportsMemoizedComponent(read(rel))).toBe(true);
    });

    it.each(LOCAL_TILE_COMPONENTS)(
        'local dashboard tile %s is wrapped in React.memo',
        (name) => {
            const source = read('app/(tabs)/index.tsx');
            // `const Name = React.memo(function Name(` / `= memo(function Name(`
            const pattern = new RegExp(
                `const\\s+${name}\\s*=\\s*(?:React\\.)?memo\\(\\s*function\\s+${name}\\b`,
            );
            expect(source).toMatch(pattern);
        },
    );

    it('widget registry has not grown without this guard being updated', () => {
        const registry = read('lib/dashboardWidgets.ts');
        const ids = registry.match(/^\s{4}id: '/gm) ?? [];
        expect(ids.length).toBe(KNOWN_WIDGET_REGISTRY_SIZE);
    });

    it('the tab layout still does not call enableFreeze()', () => {
        // react-freeze was measured and REFUTED as a fix for this class: it
        // re-runs layout effects at the moment of focus, i.e. on the very tab
        // switch it is supposed to speed up. If someone reaches for it as a
        // freeze fix, this fails and points them back at memoization instead.
        const layout = read('app/(tabs)/_layout.tsx');
        expect(layout).not.toMatch(/enableFreeze|freezeOnBlur/);
    });
});
