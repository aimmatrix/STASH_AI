/**
 * Logging-habit pre-pilot GATE 2: "old history vs new spending" (docs/strategy/logging-habit-plan-2026-11-03.md s12B).
 *
 * Question: a RETURNING user (not the first-use scan) has told Stash their balance (a check-in). They then add a purchase that
 * happened BEFORE that balance was stated, by scan, by the quick-expense "Yesterday" option, or through the offline queue.
 * The balance already contains that purchase. Is the wallet taken down a second time?
 *
 * The plan's example: balance entered £200 after a £20 purchase, then that purchase is scanned -> balance must stay £200.
 *
 *   `it(...)`      = behaviour is correct.
 *
 * 4 Nov 2026 FIXES (all three routes): scan applies the balance anchor on EVERY entry and falls back to the last check-in
 * when there is no plan marker; Quick Expense files an entry dated before the last check-in as history (no wallet move) and
 * asks once on the check-in's own day; the offline queue stamps the no-move decision at enqueue. No defect is left open in
 * this file. Findings: docs/verification/logging-habit/gate-report.md.
 */
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockInsert = jest.fn();
const mockRpc = jest.fn();
const mockEnqueue = jest.fn();
const actualEnqueue = (...a: unknown[]) => (jest.requireActual('../lib/offlineQueue').enqueue as (...x: unknown[]) => Promise<void>)(...a);
const mockFlushQueueSafe = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: jest.fn(() => ({
            insert: (...a: unknown[]) => mockInsert(...a),
            delete: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })),
            update: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })),
        })),
    },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/offlineQueue', () => {
    const actual = jest.requireActual('../lib/offlineQueue');
    return { ...actual, enqueue: (...a: unknown[]) => mockEnqueue(...a), flushQueueSafe: (...a: unknown[]) => mockFlushQueueSafe(...a) };
});
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
jest.mock('../lib/analytics', () => ({ Analytics: { transactionLogged: jest.fn() }, markActivatedOnce: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ buildKey: jest.fn(() => 'k'), invalidate: jest.fn() }));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn().mockResolvedValue(0) }));

import { applyScannedTransactions, type ApplyRow } from '../lib/scanTransactions';
import { flushQueue, type OfflineTransaction } from '../lib/offlineQueue';
import { alreadyCountedIds, loadBalanceAnchor, pickAnchor, splitByAnchor } from '../lib/plan/firstUseScan';

const USER = 'user-1';
const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// ─── A tiny in-memory wallet behind the mocked RPCs ───────────────────────────
// Only adjust_wallet_balance moves it, which is exactly how the app moves the manual wallet on a scan / quick expense / replay.
let wallet = 0;
function installWallet(balance: number) {
    wallet = balance;
    mockRpc.mockImplementation((fn: string, args: { p_delta?: number }) => {
        if (fn === 'adjust_wallet_balance') {
            wallet = Math.round((wallet + Number(args.p_delta)) * 100) / 100;
            return Promise.resolve({ data: wallet, error: null });
        }
        return Promise.resolve({ data: null, error: null });
    });
}

/** The scenario's calendar: the check-in was typed on 20 Oct; the £20 purchase was on 19 Oct (BEFORE it). */
const CHECK_IN_AT = '2026-10-20T09:00:00.000Z';
const row = (over: Partial<ApplyRow> = {}): ApplyRow => ({
    id: 'scan-0-cafe', merchant: 'Cafe', amount: 20, direction: 'expense', dateISO: '2026-10-19', category: 'Food',
    confidence: 0.9, duplicate: false, bankAccountId: null, ...over,
} as ApplyRow);

beforeEach(() => {
    mockInsert.mockReset().mockReturnValue({ select: () => ({ single: () => Promise.resolve({ data: { id: 'tx-1' }, error: null }) }) });
    mockRpc.mockReset();
    mockEnqueue.mockReset().mockResolvedValue(undefined);
    mockFlushQueueSafe.mockReset().mockResolvedValue({ synced: 0, failed: 0, parked: 0, started: true });
    installWallet(200); // the balance the person typed on 20 Oct, AFTER the £20 purchase
});

// ─── 1. Scan, returning user ──────────────────────────────────────────────────
describe('GATE 2 / scan save, returning user (not ?from=first_use)', () => {
    /** What the scan screen does for a returning user: load the anchor (no plan marker, only a check-in), place the rows, save. */
    async function scanLikeTheScreen(rows: ApplyRow[], sameDayIncluded: boolean | null = null) {
        (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) =>
            key === `@stashai:balance_checkin_last:${USER}` ? CHECK_IN_AT : null);
        const anchor = await loadBalanceAnchor(USER);
        const split = anchor ? splitByAnchor(rows, anchor.day) : null;
        const counted = split ? alreadyCountedIds(split, sameDayIncluded) : null;
        return { anchor, counted, result: counted === null && split ? null : await applyScannedTransactions(USER, rows, '£', 'GBP', counted ? { alreadyCountedIds: counted } : {}) };
    }

    it('£200 typed after the £20 purchase, then the 19 Oct purchase is scanned -> wallet stays £200 (the check-in alone anchors a returning user)', async () => {
        const { anchor, result } = await scanLikeTheScreen([row()]);
        expect(anchor).toMatchObject({ day: expect.any(String), source: 'check_in' });
        expect(result?.inserted).toBe(1);
        expect(result?.alreadyCounted).toBe(1);
        expect(wallet).toBe(200);
        expect(mockInsert.mock.calls[0][0]).toMatchObject({ source: 'statement_import' });
    });

    it('seven weeks before the check-in is history too, and saves no wallet call at all', async () => {
        await scanLikeTheScreen([row({ dateISO: '2026-09-01' })]);
        expect(wallet).toBe(200);
        expect(mockRpc).not.toHaveBeenCalledWith('adjust_wallet_balance', expect.anything());
    });

    it('a mixed batch moves the wallet only for the rows AFTER the check-in (£200 - £5 = £195)', async () => {
        const { result } = await scanLikeTheScreen([row({ id: 'old' }), row({ id: 'new', amount: 5, dateISO: '2026-10-22' })]);
        expect(result?.inserted).toBe(2);
        expect(result?.alreadyCounted).toBe(1);
        expect(wallet).toBe(195);
    });

    it('rows on the check-in\'s own day are ASKED about: nothing saves until answered; "already included" = history, "spent after" = debit', async () => {
        const sameDay = row({ dateISO: pickAnchor(null, CHECK_IN_AT)!.day }); // the check-in's own local day, whatever the device timezone
        const unanswered = await scanLikeTheScreen([sameDay], null);
        expect(unanswered.result).toBeNull();
        expect(wallet).toBe(200);
        await scanLikeTheScreen([sameDay], true);
        expect(wallet).toBe(200);
        mockInsert.mockClear();
        await scanLikeTheScreen([{ ...sameDay, id: 'scan-1-cafe' }], false);
        expect(wallet).toBe(180);
    });

    it('a purchase AFTER the check-in correctly takes the balance down (£200 -> £180)', async () => {
        await applyScannedTransactions(USER, [row({ dateISO: '2026-10-22' })], '£', 'GBP', {});
        expect(wallet).toBe(180);
    });

    it('CONTROL: the protection exists in the save function. Rows named in alreadyCountedIds are saved as history, no wallet move', async () => {
        const result = await applyScannedTransactions(USER, [row()], '£', 'GBP', { alreadyCountedIds: new Set(['scan-0-cafe']) });
        expect(result.alreadyCounted).toBe(1);
        expect(wallet).toBe(200);
        expect(mockInsert.mock.calls[0][0]).toMatchObject({ source: 'statement_import' });
    });

    it('CONTROL: queued (offline) scan rows keep the history flag, so replay moves nothing either', async () => {
        await applyScannedTransactions(USER, [row()], '£', 'GBP', { offline: true, alreadyCountedIds: new Set(['scan-0-cafe']) });
        expect(mockEnqueue.mock.calls[0][0]).toMatchObject({ source: 'statement_import', skipWalletAdjust: true });
    });

    it('...but WITHOUT the flag an offline scan row replays as a normal wallet debit', async () => {
        await applyScannedTransactions(USER, [row()], '£', 'GBP', { offline: true });
        expect(mockEnqueue.mock.calls[0][0]).not.toHaveProperty('skipWalletAdjust');
    });
});

describe('GATE 2 / the anchor rules (lib/plan/firstUseScan.ts), now wired for every scan entry', () => {
    const anchor = pickAnchor({ at: '2026-10-10T08:00:00.000Z', amount: 150 }, CHECK_IN_AT)!;

    it('a later balance check-in re-anchors (the later of plan-balance and check-in wins)', () => {
        expect(anchor).toMatchObject({ day: '2026-10-20', source: 'check_in' });
    });

    it('rows split before / same-day / after the anchor day; the same-day rows are ASKED about, never guessed', () => {
        const split = splitByAnchor([
            { id: 'a', dateISO: '2026-10-19' }, { id: 'b', dateISO: '2026-10-20' }, { id: 'c', dateISO: '2026-10-21' },
        ], anchor.day);
        expect(split).toEqual({ before: ['a'], sameDay: ['b'], after: ['c'] });
        expect(alreadyCountedIds(split, null)).toBeNull();                 // unanswered: nothing may save
        expect([...alreadyCountedIds(split, true)!].sort()).toEqual(['a', 'b']);
        expect([...alreadyCountedIds(split, false)!]).toEqual(['a']);
    });

    it('SOURCE PIN: app/scan-expenses.tsx loads the anchor for every entry (no first_use condition) and still holds saves until it is known', () => {
        const src = read('app/scan-expenses.tsx');
        expect(src).toMatch(/const \[anchorLoading, setAnchorLoading\] = useState\(true\);/);
        expect(src).toMatch(/if \(!user\?\.id\) \{ setAnchorLoading\(false\); return; \}/);
        expect(src).not.toMatch(/if \(!firstUse \|\| !user\?\.id\)/);
        expect(src).toMatch(/const anchorQuestionOpen = anchorLoading \|\|/);
        // the anchor-dependent set that reaches applyScannedTransactions: only wallet rows outside first use
        expect(src).toMatch(/anchor \? splitByAnchor\(firstUse \? includedRows : includedRows\.filter\(\(r\) => !r\.bankAccountId\), anchor\.day\) : null/);
    });

    it('loadBalanceAnchor returns a check-in-only anchor when there is no plan-home marker (and null when there is neither)', () => {
        const src = read('lib/plan/firstUseScan.ts');
        expect(src).toMatch(/if \(!marker \|\| marker\.userId !== userId \|\| !marker\.savedAt\) return pickAnchor\(null, checkInAt\);/);
        expect(pickAnchor(null, CHECK_IN_AT)).toMatchObject({ day: '2026-10-20', source: 'check_in', amount: null });
        expect(pickAnchor(null, null)).toBeNull();
    });

    it('SOURCE PIN: every other entry point to the scanner passes no anchor (home pill, catch-up, QuickExpense, assistant)', () => {
        const entries = ['app/(tabs)/index.tsx', 'components/QuickExpenseModal.tsx', 'app/assistant/[id].tsx'];
        const pushes = entries.flatMap((f) => read(f).match(/'\/scan-expenses[^']*'/g) ?? []);
        expect(pushes.length).toBeGreaterThan(0);
        // Only the first-use pill carries ?from=first_use; the plain '/scan-expenses' entries are what returning users hit.
        expect(pushes.filter((p) => p !== "'/scan-expenses'").every((p) => p.includes('from=first_use'))).toBe(true);
        expect(pushes).toContain("'/scan-expenses'");
    });
});

// ─── 2. Quick expense, "Yesterday" ───────────────────────────────────────────
describe('GATE 2 / QuickExpenseModal backdated ("Yesterday") entry', () => {
    const src = read('components/QuickExpenseModal.tsx');

    it('SOURCE PIN: "Yesterday" files the row 24h earlier (created_at = now - 1 day)', () => {
        expect(src).toMatch(/const loggedAtIso = new Date\(Date\.now\(\) - \(backdated \? DAY_MS : 0\)\)\.toISOString\(\);/);
    });

    it('SOURCE PIN: the wallet is then debited by the full amount with no look at the date', () => {
        expect(src).toMatch(/supabase\.rpc\('adjust_wallet_balance', \{\s*p_user_id: user\.id,\s*p_delta: -Math\.abs\(amountValue\),/);
    });

    it('FIX: an entry dated before the last check-in is filed as history: statement_import + skipWalletAdjust, and the wallet RPC is skipped', () => {
        expect(src).toMatch(/const NO_BALANCE_MOVE_FIELDS = \{ source: 'statement_import', skipWalletAdjust: true \} as const;/);
        expect(src).toMatch(/placeAgainstCheckIn\(loggedAtIso, await lastCheckInAt\(user\.id, isOnline\)\)/);
        expect(src).toMatch(/\} else if \(!expenseSnapshot\.noBalanceMove\) \{\s*\/\/ Wallet-funded: debit the manual wallet balance/);
        // every queue copy of the row carries the same decision, so a replay cannot debit either
        expect(src.match(/NO_BALANCE_MOVE_FIELDS : \{\}/g)?.length).toBe(3);
        expect(src).toMatch(/\.\.\.\(expenseSnapshot\.noBalanceMove \? \{ source: NO_BALANCE_MOVE_FIELDS\.source \} : \{\}\)/);
    });

    it('FIX: same day as the check-in asks the two-choice question once; "Before" = history, "After" = a normal debit; today\'s entries never ask', () => {
        expect(src).toMatch(/if \(backdated && !selectedBankAccountId\) \{/);
        expect(src).toMatch(/placement === 'same_day'\) noBalanceMove = \(await askBeforeOrAfterBalanceUpdate\(\)\) === 'before'/);
        expect(src).toMatch(/Was this before or after you updated your balance\?/);
        expect(src).toMatch(/\{ cancelable: false \}/);
    });

    it('the typed purchase is dated by clock, not by the person: only today / yesterday exist (no earlier date picker)', () => {
        expect(src).toMatch(/day === 'yesterday'/);
        expect(src).not.toMatch(/DateTimePicker/);
    });
});

// ─── 3. Offline queue replay ─────────────────────────────────────────────────
describe('GATE 2 / offline queue replay', () => {
    const queueOf = (txns: OfflineTransaction[]) => (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(txns));
    const queued = (over: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
        localId: 'l1', user_id: USER, amount: -20, merchant: 'Cafe', category: 'Food', type: 'expense',
        created_at: '2026-10-19T00:00:00.000Z', queued_at: '2026-10-21T09:00:00.000Z', ...over, // before the 20 Oct check-in in every timezone
    });
    function client() {
        return {
            rpc: (...a: unknown[]) => mockRpc(...a),
            auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } } }) },
            from: jest.fn(() => ({ insert: jest.fn().mockResolvedValue({ error: null }) })),
        };
    }
    beforeEach(() => { (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined); });

    /** Queue a row through the real enqueue (which stamps the decision), then replay it. */
    async function enqueueThenFlush(txn: OfflineTransaction, checkInAt: string | null) {
        const stored: string[] = [];
        (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) => {
            if (key === `@stashai:balance_checkin_last:${USER}`) return checkInAt;
            return stored.length ? stored[stored.length - 1] : null;
        });
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async (key: string, value: string) => {
            if (key.includes('offline') || key.includes('queue')) stored.push(value);
        });
        await actualEnqueue(txn);
        await flushQueue(client() as never);
        return JSON.parse(stored[0]) as OfflineTransaction[];
    }

    it('FIX: a row queued offline AFTER the check-in but dated BEFORE it is stamped history at enqueue, so the replay does not debit (£200 stays £200)', async () => {
        const [row0] = await enqueueThenFlush(queued(), CHECK_IN_AT);
        expect(row0).toMatchObject({ source: 'statement_import', skipWalletAdjust: true });
        expect(wallet).toBe(200);
    });

    it('FIX: ...a row dated AFTER the check-in is left alone and debits as before (£200 -> £180)', async () => {
        const [row0] = await enqueueThenFlush(queued({ created_at: '2026-10-22T12:00:00.000Z' }), CHECK_IN_AT);
        expect(row0).not.toHaveProperty('skipWalletAdjust');
        expect(wallet).toBe(180);
    });

    it('FIX: ...no check-in on this phone: nothing is stamped, behaviour unchanged', async () => {
        const [row0] = await enqueueThenFlush(queued(), null);
        expect(row0).not.toHaveProperty('skipWalletAdjust');
        expect(wallet).toBe(180);
    });

    it('FIX: ...a row that already carries a decision (scan history / an explicit source / a card row) is never re-decided', async () => {
        const [scanRow] = await enqueueThenFlush(queued({ source: 'statement_scan' }), CHECK_IN_AT);
        expect(scanRow).toMatchObject({ source: 'statement_scan' });
        expect(scanRow).not.toHaveProperty('skipWalletAdjust');
        const [cardRow] = await enqueueThenFlush(queued({ bank_account_id: 'acct-1' }), CHECK_IN_AT);
        expect(cardRow).not.toHaveProperty('skipWalletAdjust');
    });

    it('...pinned: a row WITHOUT the stamp (e.g. queued by an older build) still replays by amount and ignores created_at', async () => {
        queueOf([queued({ created_at: '2026-08-19T12:00:00.000Z' })]);
        await flushQueue(client() as never);
        expect(wallet).toBe(180);
    });

    it('CONTROL: a row flagged skipWalletAdjust (history) is inserted and moves nothing', async () => {
        queueOf([queued({ skipWalletAdjust: true, source: 'statement_import' })]);
        await flushQueue(client() as never);
        expect(wallet).toBe(200);
    });

    it('SOURCE PIN: a balance check-in flushes the queue FIRST and refuses while spends are still pending, so rows queued BEFORE the check-in cannot be replayed after it', () => {
        const src = read('lib/balanceCheckInSave.ts');
        expect(src).toMatch(/if \(\(await getPendingCount\(\)\.catch\(\(\) => 0\)\) > 0\) \{\s*queueFlushedFirst = true;\s*await flushQueueSafe/);
        expect(src).toMatch(/throw new PendingSpendsError\(\)/);
    });
});

// ─── 4. Statement import ─────────────────────────────────────────────────────
describe('GATE 2 / statement import ("Add to Recent Activity", components/BankImportScreen.tsx)', () => {
    const src = read('components/BankImportScreen.tsx');
    const start = src.indexOf('const handleBackfillActivity = async');
    const end = src.indexOf('\n    const ', start + 50);
    const fn = src.slice(start, end > start ? end : undefined);

    it('SOURCE PIN: backfill rows are written source=statement_import', () => {
        expect(start).toBeGreaterThan(0);
        expect(fn).toMatch(/source: 'statement_import'/);
    });

    it('SOURCE PIN: and the backfill function makes no wallet / account balance call at all', () => {
        expect(fn).not.toMatch(/adjust_wallet_balance|apply_transaction_to_account|add_income_to_account|manual_wallet_balance|set_manual_wallet/);
    });

    it('SOURCE PIN: the database trigger skips statement_import rows (migration 20260810100000)', () => {
        const sql = read('supabase/migrations/20260810100000_transactions_statement_import_source.sql');
        expect(sql).toMatch(/IF COALESCE\(NEW\.source, 'manual'\) = 'statement_import' THEN/i);
    });

    it('CHARACTERIZATION: the OTHER import action, logPassedCharge ("not yet in my history"), intentionally moves the balance and is not a statement_import row', () => {
        expect(src).toMatch(/logPassedCharge\(\), which stays exactly as it\s+\* was: that one records a charge the user says is NOT yet in their history/);
    });
});
