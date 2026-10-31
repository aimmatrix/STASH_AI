/**
 * __tests__/stress/buildFromSpendingUi.stress.test.tsx
 *
 * Stress tests for the budget editor's "Build from spending" flow and the
 * Rebalance card (outcome 7 of docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md:
 * preview before apply, draft protection, explicit saving, one primary action,
 * empty / loading / error / offline states).
 *
 * The loader (lib/budgetInputs.loadBudgetBuildInputs) is a controllable mock so a
 * request can be held, cancelled, rejected or resolved out of order; the planner
 * (lib/budgetPlan) is the REAL one unless a test needs an odd plan shape.
 * Synthetic values only. Deterministic: no network, no timers beyond Date.now.
 *
 * `// FINDING n:` marks a test that asserts the CORRECT behaviour and currently fails (six at the time of writing:
 * missing reason on a typed-meanwhile line, a bills-only "spare" claim, a silent Try again offline, the over-income
 * list and the "added" line not announced, and the focused Rebalance card's label).
 *
 * The constants/Categories mock below adds 20 very long category names, so every test renders a 30-row sheet.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EditBudgetModal } from '../../components/EditBudgetModal';
import { BudgetRebalanceCard } from '../../components/BudgetRebalanceCard';
import { CommitmentInventoryIncompleteError, CommitmentSourcesReadError } from '../../lib/commitmentInventory';
import { BUDGET_PLAN_NOTES } from '../../lib/budgetPlan';
import { BUILD_FROM_SPENDING_NOTES } from '../../lib/spendingAudit';
import { setActiveTranslationLanguage } from '../../lib/i18n/translationStore';
import { Analytics } from '../../lib/analytics';
import { buildRestructureProposal } from '../../lib/budgetRestructure';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

const DAY = 24 * 60 * 60 * 1000;
const TTL = 10 * 60 * 1000;
const realNow = Date.now.bind(Date);
const iso = (offsetDays: number) => {
    const d = new Date(realNow() + offsetDays * DAY);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const monthsAgo = (months: number, dayOfMonth: number) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, dayOfMonth, 12)).toISOString();
};

// ── Mutable fixtures read by the mocks below ──────────────────────────────────
let mockSaved: { category_name: string; monthly_limit: number }[] = [];
let mockOnline = true;
let mockIncome = 2300;
let mockUpsertResult: { error: unknown } = { error: null };
let mockPro = true;
let mockCurrencyCode = 'GBP';
let mockFocused = true;
let mockSnoozeUntil = 0;
const mockFocusListeners = new Set<() => void>();
const mockUpsert = jest.fn();
const mockLoad = jest.fn();
const mockGoalsNeed = jest.fn();
const mockPlan = jest.fn();
const mockFetchPersonality = jest.fn();
const mockFetchDrift = jest.fn();

jest.mock('../../lib/supabase', () => {
    const chain = (result: () => unknown) => {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'or', 'is', 'in']) q[m] = () => q;
        q.range = () => Promise.resolve(result());
        q.maybeSingle = () => Promise.resolve(result());
        q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject);
        return q;
    };
    return {
        supabase: {
            from: (table: string) => {
                if (table === 'category_budgets') {
                    const q = chain(() => ({ data: mockSaved, error: null }));
                    return {
                        ...q,
                        upsert: (...args: unknown[]) => { mockUpsert(...args); return Promise.resolve(mockUpsertResult); },
                        delete: () => ({ eq: () => ({ in: () => Promise.resolve({ error: null }) }) }),
                    };
                }
                if (table === 'profiles') return chain(() => ({ data: { monthly_income: mockIncome }, error: null }));
                return chain(() => ({ data: [], error: null }));
            },
            rpc: jest.fn(),
        },
    };
});
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: '2026-01-01T00:00:00Z' } }) }));
jest.mock('../../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('../../context/LanguageContext', () => ({ useTranslation: () => ({ tm: () => 'Edit Monthly Budget' }) }));
jest.mock('../../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: mockPro }) }));
jest.mock('../../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: mockCurrencyCode }) }));
jest.mock('../../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => null) }));
jest.mock('../../lib/splitBillConversion', () => ({ convertMajorDebt: jest.fn(async () => null) }));
jest.mock('../../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));
jest.mock('../../lib/analytics', () => ({ Analytics: { budgetRebalanceShown: jest.fn(), budgetRebalanceReviewed: jest.fn() } }));
jest.mock('../../lib/financialPersonality', () => ({
    fetchFinancialPersonality: (...args: unknown[]) => mockFetchPersonality(...args),
    fetchPersonalityDrift: (...args: unknown[]) => mockFetchDrift(...args),
}));
jest.mock('../../lib/budgetRebalanceSnooze', () => ({
    APPLY_SNOOZE_MS: 30 * 24 * 60 * 60 * 1000, DISMISS_SNOOZE_MS: 14 * 24 * 60 * 60 * 1000,
    getRebalanceSnoozeUntil: jest.fn(async () => mockSnoozeUntil),
    isRebalanceSnoozed: (until: number, now: number) => until > now,
    snoozeRebalance: jest.fn(async (_userId: string, duration: number) => { mockSnoozeUntil = Date.now() + duration; }),
}));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => (() => void) | undefined) => {
        const R = require('react');
        const focused = R.useSyncExternalStore((listener: () => void) => {
            mockFocusListeners.add(listener);
            return () => mockFocusListeners.delete(listener);
        }, () => mockFocused);
        R.useEffect(() => (focused ? effect() : undefined), [effect, focused]);
    },
}));
jest.mock('../../lib/budgetInputs', () => ({
    ...jest.requireActual('../../lib/budgetInputs'),
    loadBudgetBuildInputs: (...args: unknown[]) => mockLoad(...args),
    personalGoalsMonthlyNeed: (...args: unknown[]) => mockGoalsNeed(...args),
}));
jest.mock('../../lib/budgetPlan', () => {
    const actual = jest.requireActual('../../lib/budgetPlan');
    return { ...actual, planBudgetFromSpending: (...args: unknown[]) => mockPlan(...args) };
});
// 20 extra categories with very long names on top of the real ten, so EVERY test renders a 30-row sheet.
const EXTRA_CATEGORY_NAMES = Array.from({ length: 20 }, (_, i) => `Category number ${i} with a deliberately enormous name that keeps going and going`);
jest.mock('../../constants/Categories', () => {
    const actual = jest.requireActual('../../constants/Categories');
    const extra = Array.from({ length: 20 }, (_, i) => ({
        name: `Category number ${i} with a deliberately enormous name that keeps going and going`, emoji: '📦', color: '#64748B',
    }));
    const CATEGORIES = [...actual.CATEGORIES, ...extra];
    return { ...actual, CATEGORIES, CATEGORY_NAMES: CATEGORIES.map((c: { name: string }) => c.name) };
});
jest.mock('../../lib/budgetRestructure', () => {
    const actual = jest.requireActual('../../lib/budgetRestructure');
    return { ...actual, buildRestructureProposal: jest.fn(actual.buildRestructureProposal) };
});

// ── Builders ──────────────────────────────────────────────────────────────────
let seq = 0;
const txn = (createdAt: string, category: string, amount: number, merchant: string) => ({
    id: `t${++seq}`, amount: -amount, category, merchant, description: null, created_at: createdAt, type: 'expense',
    is_one_off: false, is_verified: true, bank_account_id: null, currency_code: 'GBP', exclude_from_budget: false,
});
const broadband = (amount = 30, extra: Record<string, unknown> = {}) => ({
    id: 's1', name: 'Broadband', merchant: 'Broadband', amount, cycle: 'monthly', next_billing_date: iso(8),
    is_active: true, is_sample: false, currency_code: null, category: 'Bills', ...extra,
});
const streamingEur = () => broadband(20, { id: 's2', name: 'Streaming', merchant: 'Streaming', currency_code: 'EUR', category: 'Subscriptions' });

/** Three logged months of food and rent, rent as a bill, council tax and broadband. */
function makeInputs(over: Record<string, unknown> = {}) {
    const now = new Date();
    const transactions = [] as ReturnType<typeof txn>[];
    for (let m = 3; m >= 1; m--) {
        for (const d of [3, 7, 11, 15, 19, 23]) transactions.push(txn(monthsAgo(m, d), 'Food', 20, 'Grocer'));
        transactions.push(txn(monthsAgo(m, 1), 'Housing', 1000, 'Flat payment'));
    }
    for (const d of [-9, -6, -3]) transactions.push(txn(new Date(realNow() + d * DAY).toISOString(), 'Food', 20, 'Grocer'));
    return {
        now,
        homeCurrency: 'GBP',
        transactions,
        historyStart: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 12, 1)).toISOString(),
        subscriptions: [broadband()],
        sources: {
            recurring: [],
            obligations: [
                { id: 'o1', name: 'Flat payment', total_amount: 1000, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(2), is_active: true, associated_pot_id: null },
                { id: 'o2', name: 'Council tax', total_amount: 120, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(12), is_active: true, associated_pot_id: null },
            ] as Record<string, unknown>[],
            pots: [],
            planned: [],
        },
        rates: new Map<string, number>(),
        ratesCheckedAt: null as string | null,
        cash: 3000 as number | null,
        payday: iso(20) as string | null,
        // Read with everything else, as the real loader does (re-review 2026-10-31, R1).
        monthlyIncome: mockIncome as number | null,
        ...over,
    };
}
/** No logged history and no bills at all. */
const emptyInputs = (over: Record<string, unknown> = {}) =>
    makeInputs({ transactions: [], subscriptions: [], sources: { recurring: [], obligations: [], pots: [], planned: [] }, ...over });

const actualPlan = () => (jest.requireActual('../../lib/budgetPlan') as typeof import('../../lib/budgetPlan')).planBudgetFromSpending;

function deferred<T = unknown>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

let editorRendered = false;
function renderEditor(overrides: Partial<React.ComponentProps<typeof EditBudgetModal>> = {}) {
    editorRendered = true;
    const props = {
        visible: true, onClose: jest.fn(), currencySymbol: '£', currencyCode: 'GBP',
        onUpdateBudget: jest.fn(async () => true), onSaved: jest.fn(), ...overrides,
    };
    const utils = render(<EditBudgetModal {...props} />);
    return { props, ...utils };
}
const field = (category: string) => screen.getByLabelText(`${category} monthly budget limit, in £`);
const ready = () => {
    if (!editorRendered) renderEditor();
    return waitFor(() => expect(field('Food').props.value).toBe('200'));
};
async function openPanel() {
    await ready();
    fireEvent.press(screen.getByText('Suggest limits from my spending'));
}
async function suggestAndWait() {
    await openPanel();
    fireEvent.press(screen.getByText('Get suggestions'));
    await screen.findByText('Use these limits');
}
const press = (text: string) => fireEvent.press(screen.getByText(text));
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const BUILDING = 'Checking your spending, bills and balances…';

// ── Tree inspection ───────────────────────────────────────────────────────────
function collect(visit: (node: any) => void) {
    const walk = (n: any) => {
        if (!n || typeof n === 'string') return;
        visit(n);
        (n.children ?? []).forEach(walk);
    };
    const tree = screen.toJSON() as any;
    (Array.isArray(tree) ? tree : [tree]).forEach(walk);
}
function allText(): string {
    const out: string[] = [];
    const walk = (n: any) => {
        if (n == null) return;
        if (typeof n === 'string') { out.push(n); return; }
        if (Array.isArray(n)) { n.forEach(walk); return; }
        (n.children ?? []).forEach(walk);
    };
    walk(screen.toJSON());
    return out.join('\n');
}
function allLabels(): string[] {
    const out: string[] = [];
    collect((n) => { if (typeof n.props?.accessibilityLabel === 'string') out.push(n.props.accessibilityLabel); });
    return out;
}
const flat = (s: any): Record<string, any> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : (s ?? {}));
const isBright = (color: unknown) => {
    if (typeof color !== 'string') return false;
    const hex = /^#([0-9a-f]{6})$/i.exec(color);
    if (!hex) return false; // transparent / rgba tints are not "filled"
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    return Math.max(r, g, b) > 150;
};
function textOf(node: any): string {
    if (typeof node === 'string') return node;
    return (node?.children ?? []).map(textOf).join(' ');
}
/** Buttons painted with a bright solid background: the "filled primary" actions. */
function filledPrimaries(): string[] {
    const names: string[] = [];
    collect((n) => {
        if (n.props?.accessibilityRole === 'button' && isBright(flat(n.props.style).backgroundColor)) {
            names.push(n.props.accessibilityLabel ?? (textOf(n).trim() || '(unnamed)'));
        }
    });
    return names;
}
function buttonsMissingNames(): string[] {
    const bad: string[] = [];
    collect((n) => {
        if (n.props?.accessibilityRole === 'button') {
            const name = (n.props.accessibilityLabel ?? textOf(n)).toString().trim();
            if (!name) bad.push(JSON.stringify(flat(n.props.style)));
        }
    });
    return bad;
}
/** Tappable things (Pressable hosts) that do not announce themselves as a button. */
function tappableWithoutRole(): string[] {
    const bad: string[] = [];
    collect((n) => {
        if (typeof n.props?.onClick === 'function' && n.props.accessible !== false && !n.props.accessibilityRole && !n.props.role) {
            bad.push(textOf(n).trim() || '(no text)');
        }
    });
    return bad;
}
function expectCleanCopy(language = 'en') {
    const text = [allText(), ...allLabels()].join('\n');
    expect(text).not.toMatch(/\{[A-Za-z0-9_]+\}/);
    expect(text).not.toMatch(/\bNaN\b/);
    expect(text).not.toMatch(/\bundefined\b/);
    expect(text).not.toMatch(/\bInfinity\b/);
    expect(text).not.toMatch(/\[object /);
    // "null" is a real German word ("zero"), so only English copy is checked for it.
    if (language === 'en') expect(text).not.toMatch(/\bnull\b/);
}
function setClock(offsetMs: number) {
    jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offsetMs);
}

beforeEach(() => {
    jest.clearAllMocks();
    editorRendered = false;
    mockSaved = [
        { category_name: 'Food', monthly_limit: 200 },
        { category_name: 'Bills', monthly_limit: 50 },
        { category_name: 'Savings', monthly_limit: 100 },
    ];
    mockOnline = true;
    mockIncome = 2300;
    mockUpsertResult = { error: null };
    mockPro = true;
    mockCurrencyCode = 'GBP';
    mockFocused = true;
    mockSnoozeUntil = 0;
    mockLoad.mockReset().mockImplementation(async () => makeInputs());
    mockGoalsNeed.mockReset().mockResolvedValue(0);
    mockPlan.mockReset().mockImplementation((...args: unknown[]) => (actualPlan() as any)(...args));
    mockFetchPersonality.mockReset();
    mockFetchDrift.mockReset().mockResolvedValue([]);
    setActiveTranslationLanguage('en');
});
afterEach(() => {
    jest.restoreAllMocks();
    setActiveTranslationLanguage('en');
});

// ═══════════════════════════════════════════════════════════════════════════════
// 1. Rapid taps: one result, latest request wins, no duplicate preview, no stuck spinner
// ═══════════════════════════════════════════════════════════════════════════════
describe('rapid taps on Get suggestions', () => {
    test('a double tap inside one frame: both requests start, the LATEST wins even when it resolves first', async () => {
        const first = deferred<any>();
        const second = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
        await openPanel();
        const button = screen.getByText('Get suggestions');
        act(() => { fireEvent.press(button); fireEvent.press(button); });
        expect(mockLoad).toHaveBeenCalledTimes(2);
        expect(screen.getAllByText(BUILDING)).toHaveLength(1);

        await act(async () => { second.resolve(makeInputs({ subscriptions: [broadband(45)] })); });
        expect(await screen.findByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
        expect(screen.queryByText(BUILDING)).toBeNull();

        // The first request lands late: it must not replace, duplicate or re-open anything.
        await act(async () => { first.resolve(makeInputs({ subscriptions: [broadband(30)] })); });
        expect(screen.getByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.queryByText('£50.00 → £150.00')).toBeNull();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
        expect(screen.queryByText(BUILDING)).toBeNull();
        expectCleanCopy();
    });

    test('a double tap: the OLDER request resolving first shows nothing and does not drop the spinner', async () => {
        const first = deferred<any>();
        const second = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
        await openPanel();
        const button = screen.getByText('Get suggestions');
        act(() => { fireEvent.press(button); fireEvent.press(button); });
        await act(async () => { first.resolve(makeInputs({ subscriptions: [broadband(30)] })); });
        // Still waiting for the latest request.
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.getByText(BUILDING)).toBeTruthy();
        await act(async () => { second.resolve(makeInputs({ subscriptions: [broadband(45)] })); });
        expect(await screen.findByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.queryByText(BUILDING)).toBeNull();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
    });

    test('a triple tap: only the third request counts, whatever order they resolve in', async () => {
        const d = [deferred<any>(), deferred<any>(), deferred<any>()];
        mockLoad.mockReset();
        d.forEach((x) => mockLoad.mockImplementationOnce(() => x.promise));
        await openPanel();
        const button = screen.getByText('Get suggestions');
        act(() => { fireEvent.press(button); fireEvent.press(button); fireEvent.press(button); });
        expect(mockLoad).toHaveBeenCalledTimes(3);
        await act(async () => { d[1].resolve(makeInputs({ subscriptions: [broadband(35)] })); });
        expect(screen.queryByText('Use these limits')).toBeNull();
        await act(async () => { d[2].resolve(makeInputs({ subscriptions: [broadband(45)] })); });
        await act(async () => { d[0].resolve(makeInputs({ subscriptions: [broadband(30)] })); });
        expect(screen.getByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
        expect(screen.queryByText(BUILDING)).toBeNull();
    });

    test('after the first render a second tap is impossible: the button is replaced by the loading row', async () => {
        const first = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => first.promise);
        await openPanel();
        press('Get suggestions');
        expect(screen.queryByText('Get suggestions')).toBeNull();
        expect(mockLoad).toHaveBeenCalledTimes(1);
        await act(async () => { first.resolve(makeInputs()); });
        expect(await screen.findByText('Use these limits')).toBeTruthy();
    });

    test('asking again from an open preview (Try again) replaces it with ONE new preview, no duplicate card, no stale lines', async () => {
        mockLoad.mockReset()
            .mockImplementationOnce(async () => makeInputs({ subscriptions: [broadband(30, { currency_code: 'EUR' })] }))
            .mockImplementationOnce(async () => makeInputs({ subscriptions: [broadband(45)] }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        press('Try again');
        expect(await screen.findByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
        expect(screen.getAllByText('Keep mine')).toHaveLength(1);
        expect(screen.queryByText('Check before saving')).toBeNull();
    });

    test('a double tap on Use these limits fills the form once and leaves a single "added" line', async () => {
        await suggestAndWait();
        const button = screen.getByText('Use these limits');
        act(() => { fireEvent.press(button); fireEvent.press(button); });
        expect(field('Housing').props.value).toBe('1000');
        expect(field('Bills').props.value).toBe('150');
        expect(screen.getAllByText('Suggestions added. Check them, then tap Save budget.')).toHaveLength(1);
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(mockLoad).toHaveBeenCalledTimes(1);
    });

    test('two quick taps on Save budget write once', async () => {
        const { props } = renderEditor();
        await ready();
        fireEvent.changeText(field('Food'), '240');
        const save = screen.getByLabelText('Save budget');
        act(() => { fireEvent.press(save); fireEvent.press(save); });
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        expect(mockUpsert).toHaveBeenCalledTimes(1);
        expect(props.onUpdateBudget).toHaveBeenCalledTimes(1);
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. Cancel mid-load
// ═══════════════════════════════════════════════════════════════════════════════
describe('cancelling a load', () => {
    test('a cancelled request that resolves late fills nothing and overwrites nothing', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        fireEvent.changeText(field('Housing'), '650');
        press('Cancel');
        expect(screen.queryByText(BUILDING)).toBeNull();
        expect(screen.getByText('Get suggestions')).toBeTruthy();

        await act(async () => { held.resolve(makeInputs()); });
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText('Keep mine')).toBeNull();
        expect(field('Housing').props.value).toBe('650');
        expect(field('Bills').props.value).toBe('50');
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Get suggestions')).toBeTruthy();
        expect(screen.queryByText('Suggestions added. Check them, then tap Save budget.')).toBeNull();
    });

    test('a cancelled request that REJECTS late shows no error and logs nothing', async () => {
        const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        press('Cancel');
        await act(async () => { held.reject(new Error('network gone')); });
        expect(screen.queryByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeNull();
        expect(screen.queryByText(BUDGET_PLAN_NOTES.billsUnreadable)).toBeNull();
        expect(screen.getByText('Get suggestions')).toBeTruthy();
        expect(errorLog).not.toHaveBeenCalled();
    });

    test('cancel, then ask again: the cancelled request landing mid-way neither fills the preview nor drops the new spinner', async () => {
        const old = deferred<any>();
        const fresh = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => old.promise).mockImplementationOnce(() => fresh.promise);
        await openPanel();
        press('Get suggestions');
        press('Cancel');
        press('Get suggestions');
        expect(screen.getByText(BUILDING)).toBeTruthy();

        await act(async () => { old.resolve(makeInputs({ subscriptions: [broadband(30)] })); });
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.getByText(BUILDING)).toBeTruthy();

        await act(async () => { fresh.resolve(makeInputs({ subscriptions: [broadband(45)] })); });
        expect(await screen.findByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.queryByText('£50.00 → £150.00')).toBeNull();
        expect(screen.queryByText(BUILDING)).toBeNull();
    });

    test('Cancel can be tapped twice in a frame and the next request still works', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        const cancel = screen.getByText('Cancel');
        act(() => { fireEvent.press(cancel); fireEvent.press(cancel); });
        expect(screen.queryByText(BUILDING)).toBeNull();
        mockLoad.mockImplementationOnce(async () => makeInputs());
        press('Get suggestions');
        expect(await screen.findByText('Use these limits')).toBeTruthy();
        await act(async () => { held.resolve(makeInputs({ subscriptions: [broadband(99)] })); });
        expect(screen.getByText('£50.00 → £150.00')).toBeTruthy();
    });

    test('collapsing and re-opening the panel mid-load keeps the spinner and Cancel working', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        press('Suggest limits from my spending'); // collapse
        press('Suggest limits from my spending'); // re-open
        expect(screen.getByText(BUILDING)).toBeTruthy();
        press('Cancel');
        expect(screen.getByText('Get suggestions')).toBeTruthy();
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. Draft protection
// ═══════════════════════════════════════════════════════════════════════════════
describe('draft protection', () => {
    test('typed limits stay while the preview is open; nothing is saved; Use these limits changes only suggested lines', async () => {
        await openPanel();
        fireEvent.changeText(field('Housing'), '500');
        fireEvent.changeText(field('Shopping'), '80');
        press('Get suggestions');
        expect(await screen.findByText('£500.00 → £1,000.00')).toBeTruthy();
        expect(field('Housing').props.value).toBe('500');
        expect(field('Shopping').props.value).toBe('80');
        expect(mockUpsert).not.toHaveBeenCalled();

        press('Use these limits');
        expect(field('Housing').props.value).toBe('1000');
        expect(field('Bills').props.value).toBe('150');
        // A typed value the plan had no opinion on is untouched.
        expect(field('Shopping').props.value).toBe('80');
        expect(mockUpsert).not.toHaveBeenCalled();
    });

    test('a value typed WHILE the request loads is shown as what would be replaced, and survives Keep mine', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        fireEvent.changeText(field('Housing'), '700');
        await act(async () => { held.resolve(makeInputs()); });
        expect(await screen.findByText('£700.00 → £1,000.00')).toBeTruthy();
        expect(field('Housing').props.value).toBe('700');
        press('Keep mine');
        expect(field('Housing').props.value).toBe('700');
        expect(field('Bills').props.value).toBe('50');
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(mockUpsert).not.toHaveBeenCalled();
    });

    test('Keep mine leaves EVERY typed value, brings the button back, and Save writes only what was typed', async () => {
        const { props } = renderEditor();
        await openPanel();
        fireEvent.changeText(field('Food'), '260');
        fireEvent.changeText(field('Housing'), '450');
        fireEvent.changeText(field('Other'), '15');
        press('Get suggestions');
        await screen.findByText('Use these limits');
        press('Keep mine');
        expect(field('Food').props.value).toBe('260');
        expect(field('Housing').props.value).toBe('450');
        expect(field('Other').props.value).toBe('15');
        expect(field('Bills').props.value).toBe('50');
        expect(screen.getByText('Get suggestions')).toBeTruthy();
        expect(screen.queryByText('Suggestions added. Check them, then tap Save budget.')).toBeNull();

        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
        const by = Object.fromEntries(rows.map((r) => [r.category_name, r.monthly_limit]));
        expect(by).toMatchObject({ Food: 260, Housing: 450, Other: 15, Bills: 50, Savings: 100 });
    });

    test('after Use these limits the user can still edit; Save writes the EDITED value, not the suggestion', async () => {
        const { props } = renderEditor();
        await suggestAndWait();
        press('Use these limits');
        fireEvent.changeText(field('Housing'), '900');
        expect(field('Housing').props.value).toBe('900');
        expect(mockUpsert).not.toHaveBeenCalled();
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
        expect(rows.find((r) => r.category_name === 'Housing')?.monthly_limit).toBe(900);
        expect(rows.find((r) => r.category_name === 'Bills')?.monthly_limit).toBe(150);
        expect(props.onSaved).toHaveBeenCalledTimes(1);
    });

    test('pressing Save budget with the preview still open saves what is in the form, never the suggestion', async () => {
        const { props } = renderEditor();
        await openPanel();
        fireEvent.changeText(field('Housing'), '500');
        press('Get suggestions');
        await screen.findByText('Use these limits');
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
        expect(rows.find((r) => r.category_name === 'Housing')?.monthly_limit).toBe(500);
        expect(rows.find((r) => r.category_name === 'Bills')?.monthly_limit).toBe(50);
    });

    test('Use these limits makes the form dirty: closing asks before discarding, and the values stay', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        const { props } = renderEditor();
        await suggestAndWait();
        press('Use these limits');
        fireEvent.press(screen.getByLabelText('Close'));
        expect(alert).toHaveBeenCalledWith('Discard your changes?', 'Your budget stays as it was.', expect.any(Array));
        expect(props.onClose).not.toHaveBeenCalled();
        expect(field('Housing').props.value).toBe('1000');
    });

    test('a preview alone is not a draft: closing with only a preview open does not nag and saves nothing', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        const { props } = renderEditor();
        await suggestAndWait();
        fireEvent.press(screen.getByLabelText('Close'));
        expect(alert).not.toHaveBeenCalled();
        expect(props.onClose).toHaveBeenCalled();
        expect(mockUpsert).not.toHaveBeenCalled();
    });

    // No saved Savings line here, so the 15% aim is the third change (a Savings line the person
    // set replaces the aim since the stress review).
    const withoutSavedSavings = () => { mockSaved = mockSaved.filter((r) => r.category_name !== 'Savings'); };

    test('typing a value that equals a suggestion removes that line from the preview, and the other lines stay', async () => {
        withoutSavedSavings();
        await suggestAndWait();
        expect(screen.getByText('3 suggested changes')).toBeTruthy();
        fireEvent.changeText(field('Housing'), '1000');
        expect(screen.queryByText('£0.00 → £1,000.00')).toBeNull();
        expect(screen.getByText('2 suggested changes')).toBeTruthy();
        expect(screen.getByText('£50.00 → £150.00')).toBeTruthy();
    });

    test('a half-typed decimal in the form is previewed as typed ("12." is 12), not as NaN', async () => {
        await openPanel();
        fireEvent.changeText(field('Housing'), '12.');
        press('Get suggestions');
        expect(await screen.findByText('£12.00 → £1,000.00')).toBeTruthy();
        expectCleanCopy();
        press('Use these limits');
        expect(field('Housing').props.value).toBe('1000');
    });

    test('an unreadable value in the form ("1.2.5") never becomes NaN in the preview; Save stays blocked until it is fixed', async () => {
        const { props } = renderEditor();
        await openPanel();
        fireEvent.changeText(field('Other'), '1.2.5');
        press('Get suggestions');
        await screen.findByText('Use these limits');
        expectCleanCopy();
        press('Keep mine');
        fireEvent.press(screen.getByLabelText('Save budget'));
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(props.onClose).not.toHaveBeenCalled();
        expect(screen.getByText('Enter an amount like 250 or 12.50')).toBeTruthy();
    });

    // FINDING 1, fixed: the plan is built from the form as it is when the load lands, so a value typed
    // meanwhile is the saved limit it keeps. No unexplained "£260.00 → £200.00" line, and Use cannot
    // revert what was typed.
    test('FINDING 1: a value typed while suggestions load is kept by the plan, and every line has a reason', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        fireEvent.changeText(field('Food'), '260');
        await act(async () => { held.resolve(makeInputs()); });
        await screen.findByText('Use these limits');
        expect(screen.queryByText('£260.00 → £200.00')).toBeNull();
        expect(allLabels().find((l) => l.startsWith('Food: '))).toBeUndefined();
        for (const label of allLabels().filter((l) => /→/.test(l))) expect(label.split('. ').length).toBeGreaterThan(1);
        press('Use these limits');
        expect(field('Food').props.value).toBe('260');
    });

    test('every untouched previewed line has a reason in its accessibility label', async () => {
        withoutSavedSavings();
        await suggestAndWait();
        const lines = allLabels().filter((l) => /→/.test(l));
        expect(lines).toHaveLength(3);
        for (const label of lines) expect(label.split('. ').length).toBeGreaterThan(1);
        expect(lines.find((l) => l.startsWith('Housing: '))).toContain('£0.00 → £1,000.00 a month');
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. Errors
// ═══════════════════════════════════════════════════════════════════════════════
describe('errors', () => {
    test('unreadable bills: the bills-unreadable copy, the form is untouched, Try again recovers', async () => {
        const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset()
            .mockRejectedValueOnce(new CommitmentSourcesReadError('obligations', 'boom'))
            .mockImplementation(async () => makeInputs());
        await openPanel();
        fireEvent.changeText(field('Housing'), '650');
        press('Get suggestions');
        expect(await screen.findByText(BUDGET_PLAN_NOTES.billsUnreadable)).toBeTruthy();
        expect(screen.queryByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeNull();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText(BUILDING)).toBeNull();
        expect(field('Housing').props.value).toBe('650');
        expect(errorLog).toHaveBeenCalled();
        expect(screen.queryByText('Get suggestions')).toBeNull();

        press('Try again');
        expect(await screen.findByText('£650.00 → £1,000.00')).toBeTruthy();
        expect(screen.queryByText(BUDGET_PLAN_NOTES.billsUnreadable)).toBeNull();
        expectCleanCopy();
    });

    test('an incomplete-inventory error (rates missing) reads as bills-unreadable too', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset().mockRejectedValueOnce(new CommitmentInventoryIncompleteError(['Streaming']));
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(BUDGET_PLAN_NOTES.billsUnreadable)).toBeTruthy();
    });

    test('a generic failure: the failed copy, Try again, the form untouched; success clears the note', async () => {
        const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset().mockRejectedValueOnce(new Error('timeout')).mockImplementation(async () => makeInputs());
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        expect(errorLog).toHaveBeenCalledTimes(1);
        expect(field('Housing').props.value).toBe('');
        press('Try again');
        await screen.findByText('Use these limits');
        expect(screen.queryByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeNull();
        expect(screen.queryByText('Try again')).toBeNull();
    });

    test('a goals-conversion failure and a planner crash both end in the failed copy, never a stuck spinner', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockGoalsNeed.mockReset().mockRejectedValueOnce(new Error('Could not convert goal from EUR')).mockResolvedValue(0);
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        expect(screen.queryByText(BUILDING)).toBeNull();

        mockPlan.mockReset().mockImplementationOnce(() => { throw new TypeError('cannot read x of undefined'); });
        press('Try again');
        await settle();
        expect(screen.getByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        expect(screen.queryByText(BUILDING)).toBeNull();
        // The raw error text is never shown to the user.
        expect(allText()).not.toMatch(/cannot read|TypeError|Could not convert/);
    });

    test('a loader that rejects with a bare string or undefined still ends cleanly', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset().mockRejectedValueOnce('nope').mockRejectedValueOnce(undefined);
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        press('Try again');
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
        await settle();
        expect(screen.getByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        expect(screen.queryByText(BUILDING)).toBeNull();
    });

    test('a failed load after a SUCCESSFUL one: the old preview is gone, not left beside the error', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset()
            .mockImplementationOnce(async () => makeInputs({ subscriptions: [broadband(30, { currency_code: 'EUR' })] }))
            .mockRejectedValueOnce(new Error('offline blip'));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        press('Try again');
        expect(await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText('Check before saving')).toBeNull();
    });

    test('a failed save after Use these limits keeps the form and Save budget retries', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockUpsertResult = { error: { message: 'rls' } };
        const { props } = renderEditor();
        await suggestAndWait();
        press('Use these limits');
        fireEvent.press(screen.getByLabelText('Save budget'));
        await screen.findByText(/Your budget wasn.t saved/);
        expect(props.onClose).not.toHaveBeenCalled();
        expect(field('Housing').props.value).toBe('1000');
        mockUpsertResult = { error: null };
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. Planner outcomes
// ═══════════════════════════════════════════════════════════════════════════════
describe('planner outcomes', () => {
    test('over income: the gap, what makes it up, no Use / Keep mine, the form untouched, can ask again', async () => {
        mockIncome = 900;
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(/more than comes in, so this needs a manual review before saving\./)).toBeTruthy();
        expect(screen.getByText('Essentials and bills in this plan')).toBeTruthy();
        expect(screen.getByText('Housing £1,000.00')).toBeTruthy();
        expect(screen.getByText('Bills £150.00')).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText('Keep mine')).toBeNull();
        expect(field('Housing').props.value).toBe('');
        expect(screen.getByText('Get suggestions')).toBeTruthy();
        expectCleanCopy();
    });

    test('over income with a bill that needs a rate: the check is shown beside the gap, nothing says it fits', async () => {
        mockIncome = 900;
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(30), streamingEur()] }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText(/more than comes in/);
        expect(screen.getByText(/Some bills need checking: Streaming\./)).toBeTruthy();
        expect(allText()).not.toMatch(/already fits|spare|Before payday on/);
    });

    test('one tracked purchase and no bills: needs more history, with the singular copy, nothing to apply', async () => {
        mockSaved = [];
        mockIncome = 0;
        mockLoad.mockReset().mockImplementation(async () => emptyInputs({ transactions: [txn(new Date().toISOString(), 'Food', 20, 'Grocer')] }));
        renderEditor();
        await waitFor(() => expect(field('Food').props.value).toBe(''));
        press('Suggest limits from my spending');
        press('Get suggestions');
        expect(await screen.findByText(/You have 1 tracked purchase; keep logging/)).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText('Keep mine')).toBeNull();
        expectCleanCopy();
    });

    test('three tracked purchases and no bills: the plural copy names the count', async () => {
        mockSaved = [];
        mockIncome = 0;
        const few = [1, 2, 3].map((d) => txn(new Date(realNow() - d * DAY).toISOString(), 'Food', 20, 'Grocer'));
        mockLoad.mockReset().mockImplementation(async () => emptyInputs({ transactions: few }));
        renderEditor();
        await waitFor(() => expect(field('Food').props.value).toBe(''));
        press('Suggest limits from my spending');
        press('Get suggestions');
        expect(await screen.findByText(/You have 3 tracked purchases; keep logging/)).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
    });

    test('no history at all: says so, offers nothing to apply and no fits / spare claim', async () => {
        mockSaved = [];
        mockIncome = 0;
        mockLoad.mockReset().mockImplementation(async () => emptyInputs());
        renderEditor();
        await waitFor(() => expect(field('Food').props.value).toBe(''));
        press('Suggest limits from my spending');
        press('Get suggestions');
        expect(await screen.findByText(BUILD_FROM_SPENDING_NOTES.noHistory)).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(allText()).not.toMatch(/already fits|spare/);
        expect(screen.getByText('Get suggestions')).toBeTruthy();
    });

    test('bills only (thin history, no saved plan): a preview of the bills with the bills-only note', async () => {
        mockSaved = [];
        mockIncome = 3000;
        const few = [1, 2].map((d) => txn(new Date(realNow() - d * DAY).toISOString(), 'Food', 20, 'Grocer'));
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ transactions: few }));
        renderEditor();
        await waitFor(() => expect(field('Food').props.value).toBe(''));
        press('Suggest limits from my spending');
        press('Get suggestions');
        expect(await screen.findByText(/^Too little spending history for everyday limits yet/)).toBeTruthy();
        expect(screen.getByText('Use these limits')).toBeTruthy();
        expectCleanCopy();
        press('Use these limits');
        // Only bills are suggested (rent has no past payments here, so it is filed by name under Bills):
        // no Food guess from two purchases.
        expect(field('Food').props.value).toBe('');
        expect(field('Bills').props.value).toBe('1150');
    });

    // FINDING 2: in the bills-only state nothing is planned for food, transport or health, yet the note keeps
    // the builder's "Your spending already fits ... That leaves £1,400 a month spare: keep it as a buffer" and
    // the payday line says "about £0 for essentials, leaving £1,850". Only an unresolved BILL removes those
    // claims (lib/budgetPlan.ts, `validated`); a plan that deliberately leaves out everyday spending is no
    // more checked than one with a missing bill.
    test('FINDING 2: a bills-only plan does not claim the spending fits, that money is spare, or what is left before payday', async () => {
        mockSaved = [];
        mockIncome = 3000;
        const few = [1, 2].map((d) => txn(new Date(realNow() - d * DAY).toISOString(), 'Food', 20, 'Grocer'));
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ transactions: few }));
        renderEditor();
        await waitFor(() => expect(field('Food').props.value).toBe(''));
        press('Suggest limits from my spending');
        press('Get suggestions');
        await screen.findByText(/^Too little spending history for everyday limits yet/);
        const text = allText();
        expect(text).not.toMatch(/already fits/);
        expect(text).not.toMatch(/a month spare/);
        expect(text).not.toMatch(/for essentials, leaving/);
    });

    test('nothing to change: the honest heading, no Use button, Keep mine dismisses it', async () => {
        await suggestAndWait();
        press('Use these limits');
        press('Get suggestions');
        expect(await screen.findByText('No changes suggested from the information available.')).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText('Your limits already match your spending.')).toBeNull();
        press('Keep mine');
        expect(screen.getByText('Get suggestions')).toBeTruthy();
        expect(field('Housing').props.value).toBe('1000');
    });

    test('unresolved currency bill: named under "Check before saving", no fits / spare / payday-fits claim, Try again until the rate is found', async () => {
        mockLoad.mockReset()
            .mockImplementationOnce(async () => makeInputs({ subscriptions: [broadband(), streamingEur()] }))
            .mockImplementationOnce(async () => makeInputs({
                subscriptions: [broadband(), streamingEur()], rates: new Map([['EUR', 0.85]]), ratesCheckedAt: new Date().toISOString(),
            }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        expect(screen.getByText('• Some bills need checking: Streaming. They are not in these limits, so this plan is not checked against them.')).toBeTruthy();
        expect(allText()).not.toMatch(/already fits|spare|Before payday on|leaving/);
        expect(screen.getByText('Try again')).toBeTruthy();
        expectCleanCopy();

        press('Try again');
        await waitFor(() => expect(screen.queryByText('Check before saving')).toBeNull());
        expect(screen.getByText(/^Before payday on/)).toBeTruthy();
        press('How this was worked out');
        expect(screen.getByText(/^EUR converted at 0\.85, checked /)).toBeTruthy();
    });

    test('an unresolved bill whose name is blank still reads sensibly (falls back to its currency)', async () => {
        const unnamed = broadband(20, { id: 's2', name: '', merchant: '', currency_code: 'EUR', category: 'Subscriptions' });
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), unnamed] }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        expect(screen.getByText(/Some bills need checking: EUR\./)).toBeTruthy();
        expectCleanCopy();
    });

    test('a bill with no due date is named and the plan says it is not in it (no Try again for a rate)', async () => {
        const undated = { id: 'o9', name: 'Dentist plan', total_amount: 45, currency_code: 'GBP', frequency: 'monthly', next_due_date: null, is_active: true, associated_pot_id: null };
        mockLoad.mockReset().mockImplementation(async () => {
            const inputs = makeInputs();
            inputs.sources.obligations.push(undated);
            return inputs;
        });
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        expect(screen.getByText('• Dentist plan has no due date, so it is not in this plan. Add its date in Bills.')).toBeTruthy();
        expect(screen.queryByText('Try again')).toBeNull();
    });

    test('a bill due before payday that does not fit shows the shortfall with its date in the warning line', async () => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ cash: 600 }));
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(/^Short by £[\d,.]+ on .+: Flat payment is due before payday\.$/)).toBeTruthy();
        expectCleanCopy();
    });

    test('no balance known: asks for it instead of inventing a "leaving £" figure', async () => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ cash: null }));
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText(/^Add your balance to check the £[\d,.]+ of bills due before payday\.$/)).toBeTruthy();
        expect(allText()).not.toMatch(/leaving/);
        expectCleanCopy();
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. Offline
// ═══════════════════════════════════════════════════════════════════════════════
describe('offline', () => {
    test('the suggestion button is disabled with the explanation; typing and Save still work; coming back online re-enables it', async () => {
        mockOnline = false;
        const { props, rerender } = renderEditor();
        await openPanel();
        expect(screen.getByText('Suggestions need internet. You can still type limits.')).toBeTruthy();
        const button = screen.getByRole('button', { name: /Get suggestions/ });
        expect(button.props.accessibilityState?.disabled ?? button.props['aria-disabled']).toBe(true);
        fireEvent.press(screen.getByText('Get suggestions'));
        expect(mockLoad).not.toHaveBeenCalled();
        expect(screen.queryByText(BUILDING)).toBeNull();

        fireEvent.changeText(field('Food'), '240');
        expect(field('Food').props.value).toBe('240');
        expect(screen.getByText("You're offline. Budget changes need internet to save.")).toBeTruthy();
        // Save is NOT disabled offline: the write is attempted and reports its own failure.
        const save = screen.getByLabelText('Save budget');
        expect(save.props.accessibilityState?.disabled).toBe(false);

        mockOnline = true;
        rerender(<EditBudgetModal {...props} />);
        expect(screen.queryByText('Suggestions need internet. You can still type limits.')).toBeNull();
        expect(screen.queryByText("You're offline. Budget changes need internet to save.")).toBeNull();
        expect(field('Food').props.value).toBe('240');
        press('Get suggestions');
        expect(await screen.findByText('Use these limits')).toBeTruthy();
        expect(field('Food').props.value).toBe('240');
    });

    test('offline Save budget still attempts the write (manual entry works offline)', async () => {
        mockOnline = false;
        const { props } = renderEditor();
        await ready();
        fireEvent.changeText(field('Food'), '240');
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        expect(mockUpsert).toHaveBeenCalledTimes(1);
    });

    test('going offline while a request is loading: the spinner and Cancel stay, the result still lands and applies', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        mockOnline = false;
        rerender(<EditBudgetModal {...props} />);
        expect(screen.getByText(BUILDING)).toBeTruthy();
        expect(screen.getByText('Cancel')).toBeTruthy();
        await act(async () => { held.resolve(makeInputs()); });
        expect(await screen.findByText('Use these limits')).toBeTruthy();
        // A fresh suggestion needs no network to apply.
        press('Use these limits');
        expect(field('Housing').props.value).toBe('1000');
    });

    // FINDING 3: with an unresolved exchange rate the preview offers "Try again". If the phone goes offline
    // afterwards, handleSuggest returns at once (isOnline guard), so the tap does nothing, and the
    // "Suggestions need internet" line lives in the OTHER branch (no preview), so nothing explains why.
    test('FINDING 3: offline with a preview open, the preview\'s Try again is not a silent dead end', async () => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), streamingEur()] }));
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        mockOnline = false;
        rerender(<EditBudgetModal {...props} />);
        const callsBefore = mockLoad.mock.calls.length;
        fireEvent.press(screen.getByText('Try again'));
        await settle();
        expect(mockLoad.mock.calls.length).toBe(callsBefore); // it cannot reload offline
        const explained = !!screen.queryByText('Suggestions need internet. You can still type limits.');
        const disabled = !!screen.getByRole('button', { name: /Try again/ }).props.accessibilityState?.disabled;
        expect(explained || disabled).toBe(true);
    });

    test('a stale suggestion used offline is dropped (never applied) and the offline line says why', async () => {
        const { props, rerender } = renderEditor();
        await suggestAndWait();
        setClock(TTL + 60_000);
        mockOnline = false;
        rerender(<EditBudgetModal {...props} />);
        press('Use these limits');
        expect(field('Housing').props.value).toBe('');
        expect(field('Bills').props.value).toBe('50');
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.getByText('Suggestions need internet. You can still type limits.')).toBeTruthy();
        expect(screen.queryByText('Suggestions added. Check them, then tap Save budget.')).toBeNull();
        expect(mockLoad).toHaveBeenCalledTimes(1);
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. Stale suggestions
// ═══════════════════════════════════════════════════════════════════════════════
describe('stale suggestions', () => {
    test('exactly ten minutes old still applies; one millisecond more is rebuilt first', async () => {
        const T0 = realNow();
        const clock = jest.spyOn(Date, 'now').mockReturnValue(T0);
        await suggestAndWait();
        clock.mockReturnValue(T0 + TTL);
        press('Use these limits');
        expect(field('Housing').props.value).toBe('1000');
        expect(mockLoad).toHaveBeenCalledTimes(1);

        // A second suggestion, built at T0 + TTL, used one millisecond past its limit.
        fireEvent.changeText(field('Housing'), '800');
        press('Get suggestions');
        await screen.findByText(/suggested change/);
        expect(mockLoad).toHaveBeenCalledTimes(2);
        clock.mockReturnValue(T0 + TTL + TTL);
        press('Use these limits');
        expect(mockLoad).toHaveBeenCalledTimes(2); // exactly TTL: still fresh
        expect(field('Housing').props.value).toBe('1000');
    });

    test('one millisecond past ten minutes the suggestion is rebuilt, not applied', async () => {
        const T0 = realNow();
        const clock = jest.spyOn(Date, 'now').mockReturnValue(T0);
        await suggestAndWait();
        clock.mockReturnValue(T0 + TTL + 1);
        press('Use these limits');
        expect(field('Housing').props.value).toBe('');
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
    });

    test('stale: the form is not filled from the old build; the rebuilt plan is what Use then applies', async () => {
        mockLoad.mockReset()
            .mockImplementationOnce(async () => makeInputs({ subscriptions: [broadband(30)] }))
            .mockImplementationOnce(async () => makeInputs({ subscriptions: [broadband(45)] }));
        await suggestAndWait();
        expect(screen.getByText('£50.00 → £150.00')).toBeTruthy();
        setClock(TTL + 1000);
        press('Use these limits');
        expect(field('Bills').props.value).toBe('50');
        expect(field('Housing').props.value).toBe('');
        expect(await screen.findByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.queryByText('£50.00 → £150.00')).toBeNull();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
        press('Use these limits');
        expect(field('Bills').props.value).toBe('165');
        expect(field('Housing').props.value).toBe('1000');
    });

    test('stale and the rebuild FAILS: the form is not filled, the failed copy and Try again are shown, no spinner', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await suggestAndWait();
        mockLoad.mockReset().mockRejectedValueOnce(new Error('timeout'));
        setClock(TTL + 1000);
        press('Use these limits');
        expect(await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed)).toBeTruthy();
        expect(field('Housing').props.value).toBe('');
        expect(field('Bills').props.value).toBe('50');
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText(BUILDING)).toBeNull();
        expect(screen.getByText('Try again')).toBeTruthy();
    });

    test('stale and the rebuild is unreadable-bills: the old plan is gone, and a later retry still applies nothing by itself', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await suggestAndWait();
        mockLoad.mockReset().mockRejectedValueOnce(new CommitmentSourcesReadError('subscriptions', 'x'));
        setClock(TTL + 1000);
        press('Use these limits');
        expect(await screen.findByText(BUDGET_PLAN_NOTES.billsUnreadable)).toBeTruthy();
        mockLoad.mockReset().mockImplementation(async () => makeInputs());
        press('Try again');
        await screen.findByText('Use these limits');
        expect(field('Housing').props.value).toBe(''); // still nothing applied
    });

    test('stale and the rebuilt plan is "over income": the old suggestion is withdrawn and the form untouched', async () => {
        await suggestAndWait();
        mockPlan.mockReset().mockImplementation((...args: unknown[]) => {
            const plan = (actualPlan() as any)(...args);
            return { ...plan, status: 'over_income', limits: null, windowNote: null, reasons: {} };
        });
        setClock(TTL + 1000);
        press('Use these limits');
        await settle();
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(field('Housing').props.value).toBe('');
        expect(field('Bills').props.value).toBe('50');
    });

    test('stale detection survives a typed edit: the preview is rebuilt against the CURRENT form, not the old one', async () => {
        await suggestAndWait();
        fireEvent.changeText(field('Housing'), '400');
        setClock(TTL + 1000);
        press('Use these limits');
        expect(await screen.findByText('£400.00 → £1,000.00')).toBeTruthy();
        expect(field('Housing').props.value).toBe('400');
        expect(mockPlan).toHaveBeenCalledTimes(2);
        expect((mockPlan.mock.calls[1][0] as any).currentBudgets.Housing).toBe(400);
    });

    test('goals changing while a preview is open invalidates it (rebuild on Use)', async () => {
        const { props, rerender } = renderEditor({ goals: [] });
        await suggestAndWait();
        mockGoalsNeed.mockResolvedValue(150);
        rerender(<EditBudgetModal {...props} goals={[{ id: 'g1', name: 'Holiday', target_amount: 900, current_amount: 0, deadline: iso(180) } as never]} />);
        press('Use these limits');
        expect(field('Housing').props.value).toBe('');
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
        expect(await screen.findByText('Use these limits')).toBeTruthy();
    });

    test('a double tap on a stale Use: two rebuilds start, one preview results, no spinner left, nothing applied', async () => {
        await suggestAndWait();
        setClock(TTL + 1000);
        const d = [deferred<any>(), deferred<any>()];
        mockLoad.mockReset().mockImplementationOnce(() => d[0].promise).mockImplementationOnce(() => d[1].promise);
        const use = screen.getByText('Use these limits');
        act(() => { fireEvent.press(use); fireEvent.press(use); });
        await act(async () => { d[1].resolve(makeInputs({ subscriptions: [broadband(45)] })); });
        await act(async () => { d[0].resolve(makeInputs({ subscriptions: [broadband(30)] })); });
        expect(screen.getByText('£50.00 → £165.00')).toBeTruthy();
        expect(screen.getAllByText('Use these limits')).toHaveLength(1);
        expect(screen.queryByText(BUILDING)).toBeNull();
        expect(field('Housing').props.value).toBe('');
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. Unmount / close / reopen
// ═══════════════════════════════════════════════════════════════════════════════
describe('unmount and reopen', () => {
    test('unmounting while loading, then the request resolving: no act / unmounted-update warnings', async () => {
        const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
        const warnLog = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        const { unmount } = renderEditor();
        await openPanel();
        press('Get suggestions');
        unmount();
        await act(async () => { held.resolve(makeInputs()); });
        await settle();
        expect(errorLog).not.toHaveBeenCalled();
        expect(warnLog).not.toHaveBeenCalled();
    });

    test('unmounting while loading, then the request rejecting: no React act / unmounted-update warning', async () => {
        const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        const { unmount } = renderEditor();
        await openPanel();
        press('Get suggestions');
        unmount();
        await act(async () => { held.reject(new Error('late failure')); });
        await settle();
        const reactWarnings = errorLog.mock.calls.filter((c) => /act\(|unmounted|not wrapped/i.test(String(c[0])));
        expect(reactWarnings).toHaveLength(0);
    });

    test('closing and reopening mid-load: the late result is dropped, no stuck spinner, the new session works', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise).mockImplementation(async () => makeInputs());
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        rerender(<EditBudgetModal {...props} visible={false} />);
        rerender(<EditBudgetModal {...props} visible />);
        await ready();
        await act(async () => { held.resolve(makeInputs({ subscriptions: [broadband(99)] })); });
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText(BUILDING)).toBeNull();
        fireEvent.press(screen.getByText('Suggest limits from my spending'));
        press('Get suggestions');
        expect(await screen.findByText('£50.00 → £150.00')).toBeTruthy();
    });

    test('closing with a preview open and reopening: no preview, no applied line, the form is back to what is saved', async () => {
        const { props, rerender } = renderEditor();
        await suggestAndWait();
        press('Use these limits');
        press('Get suggestions');
        await screen.findByText('No changes suggested from the information available.');
        rerender(<EditBudgetModal {...props} visible={false} />);
        rerender(<EditBudgetModal {...props} visible />);
        await ready();
        expect(field('Housing').props.value).toBe('');
        fireEvent.press(screen.getByText('Suggest limits from my spending'));
        expect(screen.queryByText('Suggestions added. Check them, then tap Save budget.')).toBeNull();
        expect(screen.queryByText('No changes suggested from the information available.')).toBeNull();
        expect(screen.getByText('Get suggestions')).toBeTruthy();
    });

    test('Save while a request is loading, then the sheet closes: the late result does not resurrect a preview on reopen', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        const { props, rerender } = renderEditor();
        await openPanel();
        fireEvent.changeText(field('Food'), '260');
        press('Get suggestions');
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        rerender(<EditBudgetModal {...props} visible={false} />);
        await act(async () => { held.resolve(makeInputs()); });
        rerender(<EditBudgetModal {...props} visible />);
        await ready(); // the fake database does not take the upsert, so the saved Food is still 200
        fireEvent.press(screen.getByText('Suggest limits from my spending'));
        expect(screen.queryByText('Use these limits')).toBeNull();
        expect(screen.queryByText(BUILDING)).toBeNull();
        expect(screen.getByText('Get suggestions')).toBeTruthy();
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. One primary action, roles, labels, copy
// ═══════════════════════════════════════════════════════════════════════════════
describe('hierarchy, accessibility and copy', () => {
    const onlySave = () => expect(filledPrimaries()).toEqual(['Save budget']);

    test('exactly one filled primary (Save budget) in every state of the flow', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        jest.spyOn(console, 'error').mockImplementation(() => {});
        const { props, rerender } = renderEditor();
        await ready();
        onlySave(); // sheet closed
        fireEvent.press(screen.getByText('Suggest limits from my spending'));
        onlySave(); // button visible
        press('Get suggestions');
        onlySave(); // loading
        await act(async () => { held.resolve(makeInputs()); });
        await screen.findByText('Use these limits');
        onlySave(); // preview
        press('How this was worked out');
        onlySave(); // evidence open
        press('Use these limits');
        onlySave(); // applied
        mockLoad.mockReset().mockRejectedValueOnce(new Error('x'));
        press('Get suggestions');
        await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed);
        onlySave(); // error + Try again
        mockOnline = false;
        rerender(<EditBudgetModal {...props} />);
        onlySave(); // offline
    });

    test('exactly one filled primary with an unresolved bill (and a single Try again)', async () => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), streamingEur()] }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        onlySave();
        expect(screen.getAllByText('Try again')).toHaveLength(1);
    });

    test('exactly one filled primary over income and with a save in flight', async () => {
        mockIncome = 900;
        const pending = deferred<{ error: unknown }>();
        await openPanel();
        press('Get suggestions');
        await screen.findByText(/more than comes in/);
        onlySave();
        fireEvent.changeText(field('Food'), '150');
        mockUpsertResult = pending.promise as never;
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
        onlySave();
        expect(screen.getByLabelText('Save budget').props.accessibilityState).toMatchObject({ busy: true, disabled: true });
        await act(async () => { pending.resolve({ error: null }); });
    });

    test('Use these limits is outlined (not filled) and does not save; Keep mine is neutral', async () => {
        await suggestAndWait();
        let use: any; let keep: any;
        collect((n) => {
            if (n.props?.accessibilityRole !== 'button') return;
            const label = textOf(n).trim();
            if (label === 'Use these limits') use = flat(n.props.style);
            if (label === 'Keep mine') keep = flat(n.props.style);
        });
        expect(use.backgroundColor).toBeUndefined();
        expect(use.borderWidth).toBe(1);
        expect(keep.backgroundColor).toBeUndefined();
        expect(use.borderColor).not.toBe(keep.borderColor);
        press('Use these limits');
        expect(mockUpsert).not.toHaveBeenCalled();
    });

    test('every button has a role and a name; the suggestion tap targets are 44 high; no tappable lacks a role', async () => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), streamingEur()] }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        press('How this was worked out');
        expect(buttonsMissingNames()).toEqual([]);
        expect(tappableWithoutRole()).toEqual([]);
        const heights: Record<string, number> = {};
        collect((n) => {
            if (n.props?.accessibilityRole !== 'button') return;
            const label = textOf(n).trim();
            if (['Use these limits', 'Keep mine', 'Try again'].includes(label)) heights[label] = Number(flat(n.props.style).minHeight ?? 0);
        });
        expect(heights).toEqual({ 'Use these limits': 44, 'Keep mine': 44, 'Try again': 44 });
        expect(screen.getByText('Check before saving').props.accessibilityRole).toBe('header');
    });

    test('Cancel in the loading row has a role, a name and a 44pt target, and the row is a polite live region', async () => {
        const held = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => held.promise);
        await openPanel();
        press('Get suggestions');
        let cancel: any;
        let live = false;
        collect((n) => {
            if (n.props?.accessibilityRole === 'button' && textOf(n).trim() === 'Cancel') cancel = n;
            if (n.props?.accessibilityLiveRegion === 'polite' && textOf(n).includes(BUILDING)) live = true;
        });
        expect(cancel).toBeTruthy();
        expect(flat(cancel.props.style).minHeight).toBe(44);
        expect(live).toBe(true);
    });

    test('Get suggestions announces its disabled state offline and is enabled online', async () => {
        const { props, rerender } = renderEditor();
        await openPanel();
        let button = screen.getByRole('button', { name: /Get suggestions/ });
        expect(button.props.accessibilityState?.disabled).toBeFalsy();
        mockOnline = false;
        rerender(<EditBudgetModal {...props} />);
        button = screen.getByRole('button', { name: /Get suggestions/ });
        expect(button.props.accessibilityState?.disabled).toBe(true);
    });

    test('the rendered copy never contains a raw {token}, NaN, undefined or null in any state', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await openPanel();
        expectCleanCopy();
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), streamingEur()], cash: 500 }));
        press('Get suggestions');
        await screen.findByText('Use these limits');
        press('How this was worked out');
        expectCleanCopy();
        press('Keep mine');
        mockLoad.mockReset().mockRejectedValueOnce(new Error('x'));
        press('Get suggestions');
        await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed);
        expectCleanCopy();
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ cash: null, payday: null }));
        press('Try again');
        await screen.findByText('Use these limits');
        expectCleanCopy();
    });

    // The sheet re-renders on a language change (LanguageContext), so each switch is followed by a re-render here.
    const ENGLISH_PREVIEW_MARKERS = [
        'Check before saving', 'How this was worked out', 'Use these limits', 'Keep mine', 'suggested change', 'Some bills need checking',
        'bills and subscriptions', 'Sets aside', 'Bills, income and evidence behind these suggestions', 'Suggest limits from my spending',
        'Income:', 'Money now', 'Spending:', 'months have records', 'a month, next due', 'Before payday', 'They are not in these limits',
    ];
    test.each(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr'] as const)('%s: the preview, checks and evidence are translated and fill every token', async (language) => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), streamingEur()], cash: 400 }));
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        press('How this was worked out');
        act(() => { setActiveTranslationLanguage(language); });
        rerender(<EditBudgetModal {...props} />);
        expectCleanCopy(language);
        const text = `${allText()}\n${allLabels().join('\n')}`;
        expect(ENGLISH_PREVIEW_MARKERS.filter((marker) => text.includes(marker))).toEqual([]);
        // The money still shows its currency and every previewed line keeps its arrow and reason.
        const lines = allLabels().filter((l) => /→/.test(l));
        expect(lines.length).toBeGreaterThan(0);
        for (const label of lines) expect(label).toMatch(/£/);
    });

    test.each(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr'] as const)('%s: the over-income note and its essentials list are translated and fill every token', async (language) => {
        mockIncome = 900;
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        await screen.findByText(/more than comes in/);
        act(() => { setActiveTranslationLanguage(language); });
        rerender(<EditBudgetModal {...props} />);
        expectCleanCopy(language);
        const text = allText();
        expect(text).not.toMatch(/more than comes in|Essentials and bills in this plan|manual review/);
        expect(text).toMatch(/£1,000\.00/);
    });

    test.each(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr'] as const)('%s: the failure, offline and loading lines are translated', async (language) => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset().mockRejectedValueOnce(new Error('x'));
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed);
        mockOnline = false;
        act(() => { setActiveTranslationLanguage(language); });
        rerender(<EditBudgetModal {...props} />);
        const text = allText();
        expect(text).not.toMatch(/Could not analyse your spending|Suggestions need internet|You're offline|Try again/);
        expectCleanCopy(language);
    });

    // FINDING 4: the over-income card is one `accessible` node whose label is only the sentence and the checks,
    // so a screen reader never reads the list of essentials and bills that make up the gap (the very thing
    // the spec asks the card to show). The list is visible but not announced.
    test('FINDING 4: the over-income card announces the essentials and bills that make up the gap', async () => {
        mockIncome = 900;
        await openPanel();
        press('Get suggestions');
        await screen.findByText(/more than comes in/);
        const card = allLabels().find((l) => /more than comes in/.test(l));
        expect(card).toBeTruthy();
        expect(card).toContain('£1,000.00');
        expect(card).toContain('£150.00');
    });

    // FINDING 5: tapping Use these limits removes the button that had focus and swaps the preview for a plain
    // line; nothing announces the confirmation (the loading and error lines are live regions, this one is not).
    test('FINDING 5: the "Suggestions added" confirmation is a live region', async () => {
        await suggestAndWait();
        press('Use these limits');
        const line = screen.getByText('Suggestions added. Check them, then tap Save budget.');
        expect(line.props.accessibilityLiveRegion).toBe('polite');
    });

    test('a failure note offline: Try again is disabled and the offline line explains it', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        mockLoad.mockReset().mockRejectedValueOnce(new Error('x'));
        const { props, rerender } = renderEditor();
        await openPanel();
        press('Get suggestions');
        await screen.findByText(BUILD_FROM_SPENDING_NOTES.failed);
        mockOnline = false;
        rerender(<EditBudgetModal {...props} />);
        const retry = screen.getByRole('button', { name: /Try again/ });
        expect(retry.props.accessibilityState?.disabled).toBe(true);
        expect(screen.getByText('Suggestions need internet. You can still type limits.')).toBeTruthy();
        fireEvent.press(screen.getByText('Try again'));
        expect(mockLoad).toHaveBeenCalledTimes(1);
    });

    test('a three-decimal currency (OMR): the preview, the filled field and the saved row keep exact baisa', async () => {
        mockSaved = [{ category_name: 'Food', monthly_limit: 200 }];
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ homeCurrency: 'OMR', subscriptions: [broadband(12.345)] }));
        const { props } = renderEditor({ currencySymbol: 'OMR ', currencyCode: 'OMR' });
        await waitFor(() => expect(screen.getByLabelText(/^Food monthly budget limit/).props.value).toBe('200'));
        press('Suggest limits from my spending');
        press('Get suggestions');
        await screen.findByText('Use these limits');
        expectCleanCopy();
        press('Use these limits');
        expect(screen.getByLabelText(/^Bills monthly budget limit/).props.value).toBe('132.345');
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
        expect(rows.find((r) => r.category_name === 'Bills')?.monthly_limit).toBe(132.345);
    });

    test('plural: three changes read "3 suggested changes"; one reads "1 suggested change"', async () => {
        mockSaved = mockSaved.filter((r) => r.category_name !== 'Savings');
        await suggestAndWait();
        expect(screen.getByText('3 suggested changes')).toBeTruthy();
        fireEvent.changeText(field('Housing'), '1000');
        fireEvent.changeText(field('Bills'), '150');
        expect(screen.getByText('1 suggested change')).toBeTruthy();
    });

    test('a very long bill name does not break the check line, the evidence or the labels', async () => {
        const longName = 'The Extraordinarily Long Named Streaming And Entertainment Bundle Subscription '.repeat(3).trim();
        const bundle = broadband(20, { id: 's2', name: longName, merchant: longName, currency_code: 'EUR', category: 'Subscriptions' });
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(), bundle] }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        expect(screen.getByText(new RegExp(`Some bills need checking: ${longName.slice(0, 30)}`))).toBeTruthy();
        expectCleanCopy();
    });

    test('30 bills with long names: the check list, evidence and preview all render', async () => {
        const subs = Array.from({ length: 30 }, (_, i) => broadband(10 + i, {
            id: `bulk${i}`, name: `Long-named subscription number ${i} with an unreasonably descriptive title`,
            merchant: `Long-named subscription number ${i} with an unreasonably descriptive title`,
            currency_code: i % 3 === 0 ? 'EUR' : null, category: i % 2 ? 'Subscriptions' : 'Bills',
        }));
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: subs }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Check before saving');
        press('How this was worked out');
        expectCleanCopy();
        expect(screen.getByText(/Some bills need checking: Long-named subscription number 0 with an unreasonably descriptive title/)).toBeTruthy();
        expect(screen.getAllByText(/Long-named subscription number \d+ with an unreasonably descriptive title: £[\d,.]+ a month, next due/).length).toBeGreaterThanOrEqual(19);
        press('Use these limits');
        expect(Number(field('Bills').props.value)).toBeGreaterThan(0);
    });

    test('a huge amount renders without exponent notation or NaN', async () => {
        mockLoad.mockReset().mockImplementation(async () => makeInputs({ subscriptions: [broadband(9_999_999)], cash: 1e12 }));
        mockIncome = 1e9;
        await openPanel();
        press('Get suggestions');
        await screen.findByText(/suggested change/);
        expect(allText()).not.toMatch(/e\+\d+/);
        expectCleanCopy();
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. Odd plan shapes (planner mocked)
// ═══════════════════════════════════════════════════════════════════════════════
function fakePlan(over: Record<string, unknown> = {}) {
    const limits = { Housing: 900, Bills: 0, Transport: 0, Health: 0, Food: 300, Shopping: 0, Entertainment: 0, Subscriptions: 0, Other: 0, Savings: 300 };
    return {
        status: 'ready', limits, adviceParts: [], checks: [], windowNote: null, evidence: [], reasons: {},
        commitments: [], committedMonthly: {}, matches: [], possible: [], unresolved: [], essentials: [],
        window: { from: '', until: '', untilIsPayday: false, cash: null, items: [], billsDue: 0, potFunded: 0, essentials: 0, left: null, shortfall: null },
        audit: {}, provisional: false, validated: true,
        ...over,
    };
}

describe('code review fixes (2026-10-30)', () => {
    test('a plan that does not fit income still shows the dated payday warning, and reads it out', async () => {
        mockPlan.mockReset().mockReturnValue(fakePlan({
            status: 'over_income', limits: null,
            adviceParts: [{ text: "Your essentials and the bills you've signed up for come to about {amount} more than comes in, so this needs a manual review before saving.", tokens: { '{amount}': '£145' } }],
            essentials: [{ category: 'Housing', amount: 900 }],
            windowNote: { text: 'Short by {amount} on {date}: {name} is due before payday.', tokens: { '{amount}': '£638.18', '{date}': '1 Nov', '{name}': 'Rent' } },
        }));
        await openPanel();
        press('Get suggestions');
        expect(await screen.findByText('Short by £638.18 on 1 Nov: Rent is due before payday.')).toBeTruthy();
        expect(allLabels().some((l) => l.includes('Short by £638.18 on 1 Nov: Rent is due before payday.'))).toBe(true);
        expect(screen.queryByText('Use these limits')).toBeNull();
    });

    test('moving a goal date while a suggestion waits makes Use rebuild it instead of filling old limits', async () => {
        const goal = { target_amount: 1200, current_amount: 0, target_date: '2027-10-30', currency_code: 'GBP' };
        const { rerender, props } = renderEditor({ goals: [goal] });
        await suggestAndWait();
        expect(mockLoad).toHaveBeenCalledTimes(1);
        rerender(<EditBudgetModal {...props} goals={[{ ...goal, target_date: '2027-01-30' }]} />);
        press('Use these limits');
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
    });
});

describe('odd plan shapes', () => {
    test('a ready plan with limits for categories the editor does not show changes nothing there and does not crash', async () => {
        mockPlan.mockReset().mockReturnValue(fakePlan({ limits: { Housing: 900, 'Pet care': 40, Food: 300, Savings: 300 } }));
        await openPanel();
        press('Get suggestions');
        await screen.findByText('Use these limits');
        expect(screen.queryByText('Pet care')).toBeNull();
        press('Use these limits');
        expect(field('Housing').props.value).toBe('900');
        expectCleanCopy();
    });

    test('a ready plan with NaN / negative / string limits never prints NaN or fills a broken value', async () => {
        mockPlan.mockReset().mockReturnValue(fakePlan({ limits: { Housing: NaN, Bills: -5, Food: 'abc', Transport: null, Savings: 300 } }));
        await openPanel();
        press('Get suggestions');
        await settle();
        expectCleanCopy();
        if (screen.queryByText('Use these limits')) press('Use these limits');
        for (const category of ['Housing', 'Bills', 'Food', 'Transport']) {
            expect(String(field(category).props.value)).not.toMatch(/NaN|Infinity|-|abc|null/);
        }
    });

    test('a shortfall line is announced politely and is amber', async () => {
        mockPlan.mockReset().mockReturnValue(fakePlan({
            windowNote: { text: BUDGET_PLAN_NOTES.windowShort, tokens: { '{amount}': '£80' } },
            window: { from: '', until: '', untilIsPayday: true, cash: 100, items: [], billsDue: 180, potFunded: 0, essentials: 0, left: -80, shortfall: { date: iso(3), amount: 80, name: null } },
        }));
        await openPanel();
        press('Get suggestions');
        const line = await screen.findByText('Bills and essentials before payday come to £80 more than you have.');
        expect(line.props.accessibilityLiveRegion).toBe('polite');
        expect(flat(line.props.style).color).toBe('#FBBF24');
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12. Rebalance card
// ═══════════════════════════════════════════════════════════════════════════════
describe('Rebalance card', () => {
    const baselines = [
        { category: 'Housing', mean_monthly: 500, sample_count: 3 },
        { category: 'Bills', mean_monthly: 50, sample_count: 3 },
        { category: 'Food', mean_monthly: 300, sample_count: 3 },
    ];
    const props = { currentBudgets: {}, monthlyIncome: 4000, goals: [] as any[], currencySymbol: '£', onApply: jest.fn() };
    const build = jest.mocked(buildRestructureProposal);
    const realBuild = (jest.requireActual('../../lib/budgetRestructure') as typeof import('../../lib/budgetRestructure')).buildRestructureProposal;
    const ROW = 'budget-rebalance-row';

    function setFocus(focused: boolean) {
        act(() => { mockFocused = focused; mockFocusListeners.forEach((l) => l()); });
    }
    const refocus = () => { setFocus(false); setFocus(true); };
    const PHONE = { id: 'sub-1', name: 'Phone plan', merchant: 'Phone plan', amount: 40, cycle: 'monthly', category: 'Bills',
        next_billing_date: iso(10), is_active: true, is_sample: false, currency_code: null };
    function billsLoaded(over: { subscriptions?: Record<string, unknown>[]; obligations?: Record<string, unknown>[] } = {}) {
        return (_c: unknown, _u: string, opts: { homeCurrency: string; now: Date }) => Promise.resolve({
            now: opts.now, homeCurrency: opts.homeCurrency, transactions: [], historyStart: opts.now.toISOString(),
            subscriptions: over.subscriptions ?? [PHONE],
            sources: { recurring: [], obligations: over.obligations ?? [], pots: [], planned: [] },
            rates: new Map(), ratesCheckedAt: null, cash: null, payday: null,
        });
    }

    beforeEach(() => {
        build.mockReset().mockImplementation(realBuild);
        mockFetchPersonality.mockResolvedValue({ baselines });
        mockLoad.mockReset().mockImplementation(billsLoaded());
    });

    test('an unresolved foreign bill: no proposal, the engine is never asked, no impression is logged', async () => {
        mockLoad.mockImplementation(billsLoaded({ subscriptions: [{ ...PHONE, currency_code: 'USD' }] }));
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        await settle();
        expect(ui.queryByTestId(ROW)).toBeNull();
        expect(build).not.toHaveBeenCalled();
        expect(Analytics.budgetRebalanceShown).not.toHaveBeenCalled();
    });

    test('a bill with no usable date is also unresolved: no proposal', async () => {
        mockLoad.mockImplementation(billsLoaded({ subscriptions: [], obligations: [{ id: 'o1', name: 'Gym', total_amount: 30, currency_code: 'GBP', frequency: 'monthly', next_due_date: null, is_active: true }] }));
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        await settle();
        expect(ui.queryByTestId(ROW)).toBeNull();
        expect(build).not.toHaveBeenCalled();
    });

    test.each([
        ['a read error', () => Promise.reject(new CommitmentSourcesReadError('obligations', 'x'))],
        ['a synchronous throw', () => { throw new Error('sync'); }],
        ['a bare string rejection', () => Promise.reject('nope')],
        ['an undefined result', () => Promise.resolve(undefined)],
    ])('a loader failure (%s): nothing shown, no crash, nothing logged as shown', async (_name, impl) => {
        mockLoad.mockImplementation(impl as never);
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        await settle();
        expect(ui.queryByTestId(ROW)).toBeNull();
        expect(build).not.toHaveBeenCalled();
        expect(Analytics.budgetRebalanceShown).not.toHaveBeenCalled();
    });

    test('a goals-conversion failure hides the card instead of building without the goals', async () => {
        mockGoalsNeed.mockRejectedValue(new Error('Could not convert goal from EUR'));
        const ui = render(<BudgetRebalanceCard {...props} goals={[{ id: 'g1' }] as never} />);
        await waitFor(() => expect(mockGoalsNeed).toHaveBeenCalled());
        await settle();
        expect(ui.queryByTestId(ROW)).toBeNull();
        expect(build).not.toHaveBeenCalled();
    });

    test('goals are passed in full (shared ones too) and their need reaches the engine uncapped', async () => {
        const goals = [
            { id: 'g1', name: 'Wedding', target_amount: 30000, current_amount: 0, deadline: iso(365), is_shared: false },
            { id: 'g2', name: 'Group trip', target_amount: 5000, current_amount: 0, deadline: iso(100), is_shared: true },
            { id: 'g3', name: 'Euro car', target_amount: 9000, current_amount: 0, deadline: iso(300), currency_code: 'EUR' },
        ];
        mockGoalsNeed.mockResolvedValue(2500); // 62.5% of the £4,000 income, far above the old 25% cap
        render(<BudgetRebalanceCard {...props} goals={goals} />);
        await waitFor(() => expect(build).toHaveBeenCalled());
        expect(mockGoalsNeed.mock.calls[0][0]).toEqual(goals);
        expect(mockGoalsNeed.mock.calls[0][0]).toHaveLength(3);
        expect(mockGoalsNeed.mock.calls[0][1]).toBe('GBP');
        expect(build.mock.calls[0][0].monthlyGoalsNeed).toBe(2500);
        expect(build.mock.calls[0][0].monthlyIncome).toBe(4000);
    });

    test('goals / currentBudgets undefined (a caller that has not loaded yet) do not crash', async () => {
        mockGoalsNeed.mockResolvedValue(0);
        const ui = render(<BudgetRebalanceCard {...props} goals={undefined as never} currentBudgets={undefined as never} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        await settle();
        expect(mockGoalsNeed.mock.calls[0][0]).toEqual([]);
        expect(ui.queryByTestId(ROW)).not.toBeNull();
    });

    // Code review 2026-10-31, finding 2: from the start of the three complete
    // months the learned baselines average, so their bill payments can be taken out.
    test('history is read from the baselines\' three complete months, in the home currency, for the signed-in user', async () => {
        render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        const [, userId, opts] = mockLoad.mock.calls[0];
        expect(userId).toBe('u1');
        expect(opts.homeCurrency).toBe('GBP');
        const now: Date = opts.now;
        expect(opts.historyFrom.toISOString()).toBe(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1)).toISOString());
    });

    test('a non-Pro viewer never reads bills or history', async () => {
        mockPro = false;
        const ui = render(<BudgetRebalanceCard {...props} />);
        await settle();
        expect(mockLoad).not.toHaveBeenCalled();
        expect(mockFetchPersonality).not.toHaveBeenCalled();
        expect(ui.queryByTestId(ROW)).toBeNull();
    });

    test('a snoozed card never reads bills or history', async () => {
        mockSnoozeUntil = realNow() + DAY;
        const ui = render(<BudgetRebalanceCard {...props} />);
        await settle();
        expect(mockLoad).not.toHaveBeenCalled();
        expect(ui.queryByTestId(ROW)).toBeNull();
    });

    test('a slow bill read from an older set of inputs cannot overwrite the newer proposal', async () => {
        const slow = deferred<any>();
        mockLoad.mockReset()
            .mockImplementationOnce(() => slow.promise)
            .mockImplementation(billsLoaded({ subscriptions: [{ ...PHONE, amount: 400 }] }));
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(1));
        ui.rerender(<BudgetRebalanceCard {...props} monthlyIncome={4100} />);
        await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
        expect(build.mock.calls[0][0].monthlyIncome).toBe(4100);
        await act(async () => { slow.resolve(await billsLoaded({ subscriptions: [{ ...PHONE, amount: 1 }] })(null, 'u1', { homeCurrency: 'GBP', now: new Date() })); });
        await settle();
        expect(build).toHaveBeenCalledTimes(1);
        expect(ui.queryByTestId(ROW)).not.toBeNull();
    });

    test('losing focus mid-load drops the result (no row, no proposal built)', async () => {
        const slow = deferred<any>();
        mockLoad.mockReset().mockImplementationOnce(() => slow.promise);
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(1));
        setFocus(false);
        await act(async () => { slow.resolve(await billsLoaded()(null, 'u1', { homeCurrency: 'GBP', now: new Date() })); });
        await settle();
        expect(build).not.toHaveBeenCalled();
        expect(ui.queryByTestId(ROW)).toBeNull();
    });

    test('five quick refocus cycles: exactly one impression and one row', async () => {
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        for (let i = 0; i < 5; i++) refocus();
        await settle();
        expect(ui.getAllByTestId(ROW)).toHaveLength(1);
        expect(Analytics.budgetRebalanceShown).toHaveBeenCalledTimes(1);
    });

    test('a refresh that fails keeps the last settled proposal (documented design in the component)', async () => {
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        mockLoad.mockImplementation(() => Promise.reject(new CommitmentSourcesReadError('obligations', 'x')));
        refocus();
        await settle();
        expect(ui.queryByTestId(ROW)).not.toBeNull();
    });

    // Answered (code review 2026-10-30): an unconvertible bill is a settled fact, not a failed read,
    // so the old proposal, built without that bill, is hidden.
    test('a refresh that finds a bill with no exchange rate hides the old proposal', async () => {
        const ui = render(<BudgetRebalanceCard {...props} />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        mockLoad.mockImplementation(billsLoaded({ subscriptions: [PHONE, { ...PHONE, id: 'sub-2', name: 'US tool', merchant: 'US tool', currency_code: 'USD' }] }));
        refocus();
        await settle();
        expect(ui.queryByTestId(ROW)).toBeNull();
    });

    test('opening the review hands the proposal to the editor with a sentence-complete rationale and snoozes the row', async () => {
        const onApply = jest.fn();
        const ui = render(<BudgetRebalanceCard {...props} onApply={onApply} />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        fireEvent.press(ui.getByTestId(ROW));
        expect(onApply).toHaveBeenCalledTimes(1);
        const [limits, rationale] = onApply.mock.calls[0];
        expect(Object.values(limits).every((v) => Number.isFinite(Number(v)) && Number(v) >= 0)).toBe(true);
        expect(rationale).not.toMatch(/\{[A-Za-z]+\}|NaN|undefined/);
        expect(ui.queryByTestId(ROW)).toBeNull();
        expect(Analytics.budgetRebalanceReviewed).toHaveBeenCalledTimes(1);
    });

    test('the focused card is a labelled button', async () => {
        const ui = render(<BudgetRebalanceCard {...props} focused />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        expect(ui.getByTestId(ROW).props.accessibilityRole).toBe('button');
        expect(String(ui.getByTestId(ROW).props.accessibilityLabel)).toMatch(/Rebalance your budget|Your budget is ready/);
    });

    // FINDING 6 (pre-existing at HEAD, not introduced by this change): the focused card's accessibilityLabel is the
    // title only, so VoiceOver never reads "3 changes" or the over-income warning that the visible card shows
    // (the non-focused QuietRow does speak them).
    test('FINDING 6: the focused card announces its change count and the over-income warning', async () => {
        const targetMonth = new Date().toISOString().slice(0, 7);
        mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3,
            forecast: { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
                method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } }] });
        mockLoad.mockImplementation(billsLoaded({ subscriptions: [], obligations: [{ id: 'o1', name: 'Rent', total_amount: 1000, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(12), is_active: true }] }));
        const ui = render(<BudgetRebalanceCard {...props} currentBudgets={{ Food: 300, Housing: 100 }} monthlyIncome={1200} focused />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        expect(ui.getByText('Your costs are more than your income.')).toBeTruthy();
        expect(ui.getByText(/^\d+ changes?$/)).toBeTruthy();
        const label = String(ui.getByTestId(ROW).props.accessibilityLabel);
        expect(label).toMatch(/more than your income/);
        expect(label).toMatch(/\d+ changes?/);
    });

    test('the unfocused row speaks its title, change count and the over-income warning', async () => {
        const targetMonth = new Date().toISOString().slice(0, 7);
        mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3,
            forecast: { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
                method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } }] });
        mockLoad.mockImplementation(billsLoaded({ subscriptions: [], obligations: [{ id: 'o1', name: 'Rent', total_amount: 1000, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(12), is_active: true }] }));
        const ui = render(<BudgetRebalanceCard {...props} currentBudgets={{ Food: 300, Housing: 100 }} monthlyIncome={1200} />);
        await waitFor(() => expect(ui.queryByTestId(ROW)).not.toBeNull());
        expect(ui.getByTestId(ROW).props.accessibilityRole).toBe('button');
        expect(String(ui.getByTestId(ROW).props.accessibilityLabel)).toMatch(/Rebalance your budget.*\d+ changes?.*more than your income/);
    });

    test('the editor opened from a proposal: Keep my saved limits while a suggestion preview is open stays consistent', async () => {
        mockSaved = [{ category_name: 'Food', monthly_limit: 200 }, { category_name: 'Savings', monthly_limit: 100 }];
        mockLoad.mockReset().mockImplementation(async () => makeInputs());
        const { props: editorProps } = renderEditor({ proposedCategoryLimits: { Food: 350, Housing: 900, Savings: 100 }, proposalRationale: 'Built from how you spend.' });
        await waitFor(() => expect(field('Food').props.value).toBe('350'));
        fireEvent.press(screen.getByText('Suggest limits from my spending'));
        press('Get suggestions');
        await screen.findByText('Use these limits');
        press('Keep my saved limits');
        expect(field('Food').props.value).toBe('200');
        expect(field('Housing').props.value).toBe('');
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(editorProps.onClose).not.toHaveBeenCalled();
        expectCleanCopy();
    });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 13. 30 categories with very long names (the constants mock above gives every test a 30-row sheet)
// ═══════════════════════════════════════════════════════════════════════════════
describe('30 categories with very long names', () => {
    test('all 30 rows render with their long names and an input each', async () => {
        renderEditor();
        await ready();
        for (const name of EXTRA_CATEGORY_NAMES) {
            expect(screen.getAllByText(name).length).toBeGreaterThanOrEqual(1);
            expect(screen.getByLabelText(`${name} monthly budget limit, in £`)).toBeTruthy();
        }
        expectCleanCopy();
    });

    test('a 30-line preview with a reason on each line, Use fills all 30, Save writes all 30', async () => {
        const all = ['Housing', 'Bills', 'Transport', 'Health', 'Food', 'Shopping', 'Entertainment', 'Subscriptions', 'Other', 'Savings', ...EXTRA_CATEGORY_NAMES];
        const limits = Object.fromEntries(all.map((n, i) => [n, 10 + i]));
        const reasons = Object.fromEntries(all.map((n) => [n, { text: BUDGET_PLAN_NOTES.reasonSpending, tokens: { '{amount}': '£40' } }]));
        mockPlan.mockReset().mockReturnValue(fakePlan({ limits, reasons }));
        const { props } = renderEditor();
        await suggestAndWait();
        expect(screen.getByText('30 suggested changes')).toBeTruthy();
        expect(screen.getAllByText('You usually spend about £40 a month here.')).toHaveLength(30);
        expect(allLabels().filter((l) => /→/.test(l))).toHaveLength(30);
        expectCleanCopy();
        press('Use these limits');
        expect(screen.getByLabelText(`${EXTRA_CATEGORY_NAMES[19]} monthly budget limit, in £`).props.value).toBe('39');
        fireEvent.press(screen.getByLabelText('Save budget'));
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
        expect(rows).toHaveLength(30);
        expect(rows.find((r) => r.category_name === EXTRA_CATEGORY_NAMES[5])?.monthly_limit).toBe(25);
    });

    test('the long names do not break the filled-primary rule or the button names', async () => {
        renderEditor();
        await suggestAndWait();
        expect(filledPrimaries()).toEqual(['Save budget']);
        expect(buttonsMissingNames()).toEqual([]);
    });
});
