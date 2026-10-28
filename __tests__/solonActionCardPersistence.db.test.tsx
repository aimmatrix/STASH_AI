jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * Solon action cards against a real database (follow-up review, 28 Oct 2026).
 * The real ActionProposalCard runs its real write path; supabase.rpc is routed
 * to a throwaway Postgres that has the repo's own log_manual_transaction and
 * atlas_apply_plan_action migrations, called as the signed-in user
 * (role authenticated, auth.uid() from the JWT claim). The rows and wallet
 * read back below are what the database committed, not what a mock returned.
 *
 * Skipped unless SOLON_TEST_DB_URL (a local throwaway database built by
 * scripts/verification/solon-card-db/setup.cjs) and SOLON_PG_MODULE are set.
 * The tables there carry only the columns the functions touch (no RLS or
 * triggers): this proves the card's payloads against the real SQL, not the
 * live schema.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const DB_URL = process.env.SOLON_TEST_DB_URL;
const PG_MODULE = process.env.SOLON_PG_MODULE;
const USER = '0d9a6f2e-5b7c-4e1a-9c3d-000000000001';

type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
const mockRpc: { impl: Rpc; calls: { name: string; args: Record<string, unknown> }[]; failNext: 'before' | 'after' | null } = {
    impl: async () => ({ data: null, error: { message: 'no database' } }),
    calls: [],
    failNext: null,
};

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (name: string, args: Record<string, unknown>) => {
            mockRpc.calls.push({ name, args });
            return mockRpc.impl(name, args);
        },
        from: (table: string) => { throw new Error(`unexpected table ${table}`); },
    },
}));

const mockCanCreateGoal = jest.fn();
const mockCanCreatePot = jest.fn();
const mockGetManualWalletBalance = jest.fn();
const mockMoveMoneyToPot = jest.fn();
const mockSaveToGoal = jest.fn();
const mockTransactionLogged = jest.fn();
const mockPotCreated = jest.fn();
const mockDeleteTransaction = jest.fn();
const mockEditTransactionAmount = jest.fn();
const mockAfterExpenseLogged = jest.fn();
const mockTrackTransactionLogged = jest.fn();
const mockDashboardInvalidate = jest.fn();
jest.mock('../lib/goals', () => ({ emitGoalsChanged: jest.fn() }));
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));

jest.mock('../lib/subscription', () => ({
    canCreateGoal: (...a: unknown[]) => mockCanCreateGoal(...a),
    canCreatePot: (...a: unknown[]) => mockCanCreatePot(...a),
}));

jest.mock('../lib/wallet', () => ({
    getManualWalletBalance: (...a: unknown[]) => mockGetManualWalletBalance(...a),
    moveMoneyToPot: (...a: unknown[]) => mockMoveMoneyToPot(...a),
}));

jest.mock('../hooks/useGoalWithdrawals', () => ({
    useGoalWithdrawals: () => ({ saveToGoal: (...a: unknown[]) => mockSaveToGoal(...a) }),
}));

// `track`: where the expense journey's events land (lib/analytics is required lazily by the tracker).
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({
    Analytics: {
        transactionLogged: (...a: unknown[]) => mockTransactionLogged(...a),
        potCreated: (...a: unknown[]) => mockPotCreated(...a),
    },
    track: (...a: unknown[]) => mockTrack(...a),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));

jest.mock('../lib/transactionEdit', () => ({
    ...jest.requireActual('../lib/transactionEdit'),
    deleteTransaction: (...a: unknown[]) => mockDeleteTransaction(...a),
    editTransactionAmount: (...a: unknown[]) => mockEditTransactionAmount(...a),
}));

jest.mock('../lib/afterExpenseLogged', () => ({
    afterExpenseLogged: (...a: unknown[]) => mockAfterExpenseLogged(...a),
    trackTransactionLogged: (...a: unknown[]) => mockTrackTransactionLogged(...a),
}));

jest.mock('../lib/offlineEvents', () => ({
    emitDashboardInvalidate: (...a: unknown[]) => mockDashboardInvalidate(...a),
}));

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success' },
}));

// The plan_day card reaches the engine through lib/spendPlans -> lib/safeToSpend,
// whose pay-cycle helpers import the calendar module (same stub as the engine tests).
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
const mockPlanBigDay = jest.fn();
jest.mock('../lib/spendPlanStore', () => ({
    planBigDay: (...a: unknown[]) => mockPlanBigDay(...a),
}));
const mockRequestPlanDaySheet = jest.fn();
jest.mock('../lib/planDaySheetEvents', () => ({
    requestPlanDaySheet: (...a: unknown[]) => mockRequestPlanDaySheet(...a),
}));
// Only the IO half is stubbed: planDayView / samePlanDayView stay REAL, so the card
// shows what previewPlannedDay really says for the check below.
const mockLoadPlanDayCheck = jest.fn();
jest.mock('../lib/planDayCard', () => ({
    ...jest.requireActual('../lib/planDayCard'),
    loadPlanDayCheck: (...a: unknown[]) => mockLoadPlanDayCheck(...a),
}));

import ActionProposalCard from '../components/chat/ActionProposalCard';
import type { ActionProposal } from '../lib/api/geminiWrapper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __resetAppliedProposalsForTests } from '../lib/appliedProposals';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pg = DB_URL && PG_MODULE ? require(PG_MODULE) as { Pool: new (o: { connectionString: string; max: number }) => PgPool } : null;
interface PgClient { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>; release: () => void }
interface PgPool { connect: () => Promise<PgClient>; query: PgClient['query']; end: () => Promise<void> }
let pool: PgPool | null = null;

/** One PostgREST-style call: its own transaction, as the signed-in user. */
async function realRpc(name: string, args: Record<string, unknown>) {
    if (!/^[a-z_]+$/.test(name)) throw new Error(`bad rpc name ${name}`);
    const keys = Object.keys(args);
    keys.forEach((k) => { if (!/^p_[a-z_]+$/.test(k)) throw new Error(`bad arg ${k}`); });
    const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    const client = await pool!.connect();
    try {
        await client.query('begin');
        await client.query("select set_config('role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
            [USER, JSON.stringify({ sub: USER, role: 'authenticated' })]);
        const { rows } = await client.query(`select to_jsonb(r) as out from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) r`, values);
        await client.query('commit');
        const out = rows[0]?.out as Record<string, unknown> | undefined;
        // A function returning jsonb comes back as {<name>: value}; a record as its columns.
        const data = out && name in out && Object.keys(out).length === 1 ? out[name] : out ?? null;
        return { data, error: null };
    } catch (e) {
        await client.query('rollback').catch(() => undefined);
        return { data: null, error: { message: (e as Error).message, code: (e as { code?: string }).code } };
    } finally {
        client.release();
    }
}

const db = async (sql: string, params: unknown[] = []) => (await pool!.query(sql, params)).rows;
const wallet = async () => Number((await db('select manual_wallet_balance from profiles where id = $1', [USER]))[0].manual_wallet_balance);
const txns = () => db('select amount::float as amount, merchant, category, type, external_id from transactions where user_id = $1 order by created_at', [USER]);

const LUNCH: ActionProposal = { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food', type: 'expense', date: null } as ActionProposal;
const GOAL: ActionProposal = { kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null } as ActionProposal;

function renderCard(proposal: ActionProposal, ref: string) {
    const onCompleted = jest.fn();
    const onDismiss = jest.fn();
    const utils = render(
        <ActionProposalCard proposal={proposal} userId={USER} proposalRef={ref} currencyCode="GBP" goals={[]} onCompleted={onCompleted} onDismiss={onDismiss} />,
    );
    return { ...utils, onCompleted, onDismiss };
}

const suite = pg ? describe : describe.skip;

suite('Solon action cards write to a real database', () => {
    beforeAll(async () => {
        pool = new pg!.Pool({ connectionString: DB_URL!, max: 6 });
    });
    afterAll(async () => { await pool?.end(); });

    beforeEach(async () => {
        jest.clearAllMocks();
        __resetExpenseJourneysForTests();
        __resetAppliedProposalsForTests();
        await AsyncStorage.clear();
        mockCanCreateGoal.mockResolvedValue(true);
        mockCanCreatePot.mockResolvedValue(true);
        mockRpc.calls = [];
        mockRpc.failNext = null;
        mockRpc.impl = async (name, args) => {
            const mode = mockRpc.failNext;
            mockRpc.failNext = null;
            if (mode === 'before') return { data: null, error: { message: 'Network request failed' } };
            const res = await realRpc(name, args);
            // The write committed but the response never arrived.
            if (mode === 'after') return { data: null, error: { message: 'Network request failed' } };
            return res;
        };
        await db('delete from atlas_plan_action_receipts where user_id = $1', [USER]);
        await db('delete from transactions where user_id = $1', [USER]);
        await db('delete from goals where user_id = $1', [USER]);
        await db('delete from profiles where id = $1', [USER]);
        await db("insert into auth.users (id, aud, role, email) values ($1, 'authenticated', 'authenticated', 'solon-card-test@example.invalid') on conflict (id) do nothing", [USER]);
        await db("insert into profiles (id, currency_code, timezone, manual_wallet_balance, wallet_balance) values ($1, 'GBP', 'Europe/London', 100, 100)", [USER]);
    });

    it('confirm commits one row and moves the wallet once', async () => {
        const { getByLabelText, getByText, onCompleted } = renderCard(LUNCH, 'solon-db-1');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(await txns()).toEqual([{ amount: -12, merchant: 'Lunch', category: 'Food', type: 'expense', external_id: 'local:solon-db-1' }]);
        expect(await wallet()).toBe(88);
        expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    it('a double tap commits one row', async () => {
        const { getByLabelText, getByText } = renderCard(LUNCH, 'solon-db-2');
        const confirm = getByLabelText('Confirm');
        act(() => {
            fireEvent.press(confirm);
            fireEvent.press(confirm);
        });
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockRpc.calls).toHaveLength(1);
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
    });

    it('the same key sent twice at once (two devices, or a retry racing the first) still commits one row', async () => {
        const args = { p_user_id: USER, p_amount: -12, p_merchant: 'Lunch', p_category: 'Food', p_type: 'expense', p_created_at: new Date().toISOString(), p_external_id: 'local:solon-db-race' };
        const results = await Promise.all([realRpc('log_manual_transaction', args), realRpc('log_manual_transaction', args)]);
        expect(results.map((r) => (r.data as { inserted: boolean }).inserted).sort()).toEqual([false, true]);
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
    });

    it('a write that never reached the server says so, writes nothing, and the retry commits once', async () => {
        mockRpc.failNext = 'before';
        const { getByLabelText, getByText, queryByText, onCompleted } = renderCard(LUNCH, 'solon-db-3');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(await txns()).toHaveLength(0);
        expect(await wallet()).toBe(100);
        expect(onCompleted).not.toHaveBeenCalled();
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
    });

    it('a lost response: the retry finds the committed row and the wallet moves once', async () => {
        mockRpc.failNext = 'after';
        const { getByLabelText, getByText } = renderCard(LUNCH, 'solon-db-4');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(await txns()).toHaveLength(1); // it did commit
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockRpc.calls).toHaveLength(2);
        expect(mockRpc.calls[0].args.p_external_id).toBe(mockRpc.calls[1].args.p_external_id);
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
    });

    it('dismiss writes nothing', async () => {
        const { getByLabelText, onDismiss } = renderCard(LUNCH, 'solon-db-5');
        fireEvent.press(getByLabelText('Dismiss suggestion'));
        expect(onDismiss).toHaveBeenCalled();
        expect(mockRpc.calls).toHaveLength(0);
        expect(await txns()).toHaveLength(0);
        expect(await wallet()).toBe(100);
    });

    it('a reopened chat shows the card as done and cannot log it again', async () => {
        const first = renderCard(LUNCH, 'solon-db-6');
        fireEvent.press(first.getByLabelText('Confirm'));
        await waitFor(() => expect(first.getByText('Logged to your spending.')).toBeTruthy());
        first.unmount();
        __resetAppliedProposalsForTests(); // a cold start: memory gone, AsyncStorage kept
        const again = renderCard(LUNCH, 'solon-db-6');
        await waitFor(() => expect(again.queryByLabelText('Confirm')).toBeNull());
        expect(mockRpc.calls).toHaveLength(1);
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
    });

    it('a goal card creates one goal; a lost response and a retry still make one', async () => {
        mockRpc.failNext = 'after';
        const { getByLabelText, getByText, queryByText } = renderCard(GOAL, 'solon-db-goal');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(queryByText("That didn't work. Try again.")).toBeNull());
        await waitFor(async () => expect((await db('select count(*)::int as n from atlas_plan_action_receipts where user_id = $1', [USER]))[0].n).toBe(1));
        const goals = await db('select name, target_amount::float as target, current_amount::float as current, currency_code, kind from goals where user_id = $1', [USER]);
        expect(goals).toEqual([{ name: 'Jacket', target: 180, current: 0, currency_code: 'GBP', kind: 'goal' }]);
    });

    it('a goal card in a changed currency fails visibly and creates nothing', async () => {
        await db("update profiles set currency_code = 'EUR' where id = $1", [USER]);
        const { getByLabelText, getByText } = renderCard(GOAL, 'solon-db-goal-eur');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(await db('select id from goals where user_id = $1', [USER])).toHaveLength(0);
    });
});
