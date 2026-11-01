jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * Solon action cards against a real database (follow-up review, 28 Oct 2026).
 * The real ActionProposalCard runs its real write path; supabase.rpc is routed
 * to a throwaway Postgres that has the real log_manual_transaction and
 * atlas_apply_plan_action, called as the signed-in user (role authenticated,
 * auth.uid() from the JWT `sub` claim). The rows and wallet read back below are
 * what the database committed, not what a mock returned.
 *
 * Two databases, both local and disposable (never production):
 *  - reduced: scripts/verification/solon-card-db/setup.cjs. Tables carry only
 *    the columns the functions touch (no RLS or triggers).
 *  - full: scripts/verification/solon-card-db/full-schema.sh. The production
 *    schema (schema-only dump: every table, RLS policy, grant and trigger, plus
 *    the real auth schema and its triggers). Set SOLON_TEST_DB_FULL=1 to also
 *    run the "full schema" block (RLS, anon, triggers, access enforcement).
 *
 * Skipped unless SOLON_TEST_DB_URL and SOLON_PG_MODULE are set.
 * See docs/audits/solon-2026-10-28/followup/card-db-full-schema.md.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const DB_URL = process.env.SOLON_TEST_DB_URL;
const PG_MODULE = process.env.SOLON_PG_MODULE;
const FULL = process.env.SOLON_TEST_DB_FULL === '1';
const USER = '0d9a6f2e-5b7c-4e1a-9c3d-000000000001';
/** A second signed-in account (RLS checks). */
const OTHER = '0d9a6f2e-5b7c-4e1a-9c3d-000000000002';

type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string; code?: string; hint?: string } | null }>;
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
interface PgClient { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>; release: () => void }
interface PgPool { connect: () => Promise<PgClient>; query: PgClient['query']; end: () => Promise<void> }
let pool: PgPool | null = null;

interface CallAs {
    /** The signed-in account (JWT `sub`); ignored for anon. */
    user?: string;
    role?: 'authenticated' | 'anon';
    /** Runs after the function returned, before COMMIT (the write is still uncommitted). */
    beforeCommit?: () => Promise<void>;
}

/** Become the PostgREST request role inside the current transaction. */
async function becomeRequest(client: PgClient, as: CallAs) {
    const role = as.role ?? 'authenticated';
    const claims = role === 'anon' ? { role: 'anon' } : { sub: as.user ?? USER, role: 'authenticated' };
    await client.query("select set_config('role', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('request.jwt.claims', $3, true)",
        [role, role === 'anon' ? '' : (as.user ?? USER), JSON.stringify(claims)]);
}

/** One PostgREST-style call: its own transaction, as the request role. */
async function realRpc(name: string, args: Record<string, unknown>, as: CallAs = {}) {
    if (!/^[a-z_]+$/.test(name)) throw new Error(`bad rpc name ${name}`);
    const keys = Object.keys(args);
    keys.forEach((k) => { if (!/^p_[a-z_]+$/.test(k)) throw new Error(`bad arg ${k}`); });
    const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    const client = await pool!.connect();
    try {
        await client.query('begin');
        await becomeRequest(client, as);
        const { rows } = await client.query(`select to_jsonb(r) as out from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) r`, values);
        if (as.beforeCommit) await as.beforeCommit();
        await client.query('commit');
        const out = rows[0]?.out as Record<string, unknown> | undefined;
        // A function returning jsonb comes back as {<name>: value}; a record as its columns.
        const data = out && name in out && Object.keys(out).length === 1 ? out[name] : out ?? null;
        return { data, error: null };
    } catch (e) {
        await client.query('rollback').catch(() => undefined);
        const err = e as { message: string; code?: string; hint?: string };
        return { data: null, error: { message: err.message, code: err.code, ...(err.hint ? { hint: err.hint } : {}) } };
    } finally {
        client.release();
    }
}

/** Plain SQL as a request role (RLS and grants apply). Returns rows, or the error. */
async function sqlAs(as: CallAs, sql: string, params: unknown[] = []) {
    const client = await pool!.connect();
    try {
        await client.query('begin');
        await becomeRequest(client, as);
        const res = await client.query(sql, params);
        await client.query('commit');
        return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length, error: null as null | { message: string; code?: string } };
    } catch (e) {
        await client.query('rollback').catch(() => undefined);
        return { rows: [], rowCount: 0, error: { message: (e as Error).message, code: (e as { code?: string }).code } };
    } finally {
        client.release();
    }
}

const db = async (sql: string, params: unknown[] = []) => (await pool!.query(sql, params)).rows;
const wallet = async (id = USER) => Number((await db('select manual_wallet_balance from profiles where id = $1', [id]))[0].manual_wallet_balance);
const txns = (id = USER) => db('select amount::float as amount, merchant, category, type, external_id from transactions where user_id = $1 order by created_at', [id]);

/**
 * A fresh account with a GBP profile and 100 in the wallet. On the full schema
 * the account is created the way sign-up creates it: an auth.users row, whose
 * on_auth_user_created trigger makes the profile; deleting the auth user runs
 * the real delete_user_data trigger and the foreign-key cascades.
 */
async function resetAccount(id: string, email: string) {
    if (FULL) {
        await db('delete from auth.users where id = $1', [id]);
    } else {
        await db('delete from atlas_plan_action_receipts where user_id = $1', [id]);
        await db('delete from transactions where user_id = $1', [id]);
        await db('delete from goals where user_id = $1', [id]);
        await db('delete from profiles where id = $1', [id]);
    }
    await db("insert into auth.users (id, aud, role, email) values ($1, 'authenticated', 'authenticated', $2) on conflict (id) do nothing", [id, email]);
    if (FULL) {
        // The profile came from the trigger; the onboarding answers fill it in.
        await db("update profiles set currency_code = 'GBP', timezone = 'Europe/London', manual_wallet_balance = 100, wallet_balance = 100, current_account_balance = 100 where id = $1", [id]);
    } else {
        await db("insert into profiles (id, currency_code, timezone, manual_wallet_balance, wallet_balance) values ($1, 'GBP', 'Europe/London', 100, 100)", [id]);
    }
}

const LUNCH: ActionProposal = { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food', type: 'expense', date: null } as ActionProposal;
const GOAL: ActionProposal = { kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null } as ActionProposal;

function renderCard(proposal: ActionProposal, ref: string, opts: { userId?: string; currencyCode?: string; proposedAt?: string } = {}) {
    const onCompleted = jest.fn();
    const onDismiss = jest.fn();
    const utils = render(
        <ActionProposalCard proposal={proposal} userId={opts.userId ?? USER} proposalRef={ref} currencyCode={opts.currencyCode ?? 'GBP'} goals={[]} onCompleted={onCompleted} onDismiss={onDismiss} proposedAt={opts.proposedAt} />,
    );
    return { ...utils, onCompleted, onDismiss };
}

const suite = pg ? describe : describe.skip;
const fullSuite = pg && FULL ? describe : describe.skip;

/** Who the app is signed in as (the JWT the RPC carries). */
let session: CallAs = { user: USER };

async function commonBeforeEach() {
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    __resetAppliedProposalsForTests();
    await AsyncStorage.clear();
    mockCanCreateGoal.mockResolvedValue(true);
    mockCanCreatePot.mockResolvedValue(true);
    session = { user: USER };
    mockRpc.calls = [];
    mockRpc.failNext = null;
    mockRpc.impl = async (name, args) => {
        const mode = mockRpc.failNext;
        mockRpc.failNext = null;
        if (mode === 'before') return { data: null, error: { message: 'Network request failed' } };
        const res = await realRpc(name, args, session);
        // The write committed but the response never arrived.
        if (mode === 'after') return { data: null, error: { message: 'Network request failed' } };
        return res;
    };
    if (FULL) await db('delete from access_pilot_config');
    await resetAccount(USER, 'solon-card-test@example.invalid');
}

beforeAll(async () => {
    if (!pg) return;
    pool = new pg.Pool({ connectionString: DB_URL!, max: 8 });
    // SOLON_TEST_DB_FULL=1 against the reduced database would silently test less: refuse it.
    const [{ full }] = await db("select exists (select 1 from pg_trigger where tgname = 'on_auth_user_created') as full");
    if (FULL !== full) throw new Error(`SOLON_TEST_DB_FULL=${FULL ? 1 : 0} but the database ${full ? 'is' : 'is not'} the full schema`);
});
afterAll(async () => { await pool?.end(); });

suite('Solon action cards write to a real database', () => {
    beforeEach(commonBeforeEach);

    it('confirm commits one row and moves the wallet once', async () => {
        const { getByLabelText, getByText, onCompleted } = renderCard(LUNCH, 'solon-db-1');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(await txns()).toEqual([{ amount: -12, merchant: 'Lunch', category: 'Food', type: 'expense', external_id: 'local:solon-db-1' }]);
        expect(await wallet()).toBe(88);
        expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    it('a card confirmed days after its reply records the row at the reply time, not the tap (review follow-up 29 Oct)', async () => {
        const proposedAt = new Date(Date.now() - 3 * 86_400_000).toISOString();
        const { getByLabelText, getByText } = renderCard(LUNCH, 'solon-db-late', { proposedAt });
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        const [row] = await db("select created_at from transactions where user_id = $1 and external_id = 'local:solon-db-late'", [USER]);
        expect(new Date(row.created_at as string).toISOString()).toBe(proposedAt);
        expect(await wallet()).toBe(88);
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

// ── Full production schema only (SOLON_TEST_DB_FULL=1) ────────────────────────
// RLS, grants and every trigger on transactions / goals / profiles / auth.users
// are production's own (schema-only dump). Data rows such as access_pilot_config
// do not exist until a test seeds them.

const accountBalance = async (id = USER) => Number((await db('select current_account_balance from profiles where id = $1', [id]))[0].current_account_balance);
const receipts = async (id = USER) => Number((await db('select count(*)::int as n from atlas_plan_action_receipts where user_id = $1', [id]))[0].n);
const goalsOf = (id = USER) => db('select id, name, target_amount::float as target, current_amount::float as current, currency_code, kind, priority, is_shared from goals where user_id = $1 order by created_at', [id]);
const ACCOUNTS = [USER, OTHER];
/** What a card says when the free-Pro pilot refuses the write (lib/userFacingError accessRequired). */
const ACCESS_REFUSED = 'Adding this needs Stash Pro. Nothing was changed.';

/**
 * The 14-day pilot as production runs it: enforcement on, this account a member
 * whose free Pro has ended. The config row is a stand-in (data is not dumped);
 * the functions and triggers that read it are production's.
 */
async function lockAccount(id: string, allowance: { enabled: boolean; perWeek?: number }) {
    await db(`insert into access_pilot_config (id, enforcement_enabled, starts_enabled, expired_allowance_enabled, expired_allowance_per_week)
              values (1, true, true, $1, $2)`, [allowance.enabled, allowance.perWeek ?? 5]);
    const [{ id: member }] = await db("insert into access_pilot_members (user_id, policy_version) values ($1, 'fourteen_day_v1') returning id", [id]);
    await db(`insert into access_grants (member_id, user_id, policy_version, started_at, ends_at)
              values ($1, $2, 'fourteen_day_v1', now() - interval '20 days', now() - interval '6 days')`, [member, id]);
}

fullSuite('Solon action cards against the production schema (RLS, grants, triggers)', () => {
    beforeEach(async () => {
        await db(`delete from access_grant_events where member_id in (select id from access_pilot_members where user_id = any($1::uuid[]) or user_id is null)`, [ACCOUNTS]).catch(() => undefined);
        await db(`delete from access_grants where member_id in (select id from access_pilot_members where user_id = any($1::uuid[]) or user_id is null)`, [ACCOUNTS]);
        await db('delete from access_pilot_members where user_id = any($1::uuid[]) or user_id is null', [ACCOUNTS]);
        await commonBeforeEach();
        await resetAccount(OTHER, 'solon-card-other@example.invalid');
    });

    it('the schema under test is production\'s: RLS on, no anon execute, real triggers', async () => {
        const rls = await db("select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = any($1) order by relname",
            [['atlas_plan_action_receipts', 'goals', 'profiles', 'transactions']]);
        expect(rls.every((r) => r.relrowsecurity === true)).toBe(true);
        const fns = await db("select proname, has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as authed from pg_proc where proname in ('log_manual_transaction', 'atlas_apply_plan_action') order by proname");
        expect(fns).toEqual([
            { proname: 'atlas_apply_plan_action', anon: false, authed: true },
            { proname: 'log_manual_transaction', anon: false, authed: true },
        ]);
        const trig = (await db("select tgname from pg_trigger where tgrelid = 'public.transactions'::regclass and not tgisinternal")).map((r) => r.tgname);
        expect(trig).toEqual(expect.arrayContaining(['trg_on_transaction_insert', 'trg_stamp_transaction_currency_code', 'trg_access_enforce_core']));
    });

    it('triggers run once on a confirmed card: currency stamped, source manual, search text, account balance moves once', async () => {
        const { getByLabelText, getByText } = renderCard(LUNCH, 'solon-full-trg');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        const rows = await db('select currency_code, source, search_text, recorded_at, is_one_off from transactions where user_id = $1', [USER]);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ currency_code: 'GBP', source: 'manual', is_one_off: false });
        expect(String(rows[0].search_text)).toMatch(/^lunch\s+food$/);
        expect(rows[0].recorded_at).toBeTruthy();
        expect(await wallet()).toBe(88);
        expect(Number((await db('select wallet_balance from profiles where id = $1', [USER]))[0].wallet_balance)).toBe(88);
        // update_balance_on_transaction (AFTER INSERT) moved the account balance too, once.
        expect(await accountBalance()).toBe(88);
    });

    it('the currency stamp follows the profile: a EUR account logs a EUR row', async () => {
        await db("update profiles set currency_code = 'EUR' where id = $1", [USER]);
        const { getByLabelText, getByText } = renderCard(LUNCH, 'solon-full-eur', { currencyCode: 'EUR' });
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect((await db('select currency_code from transactions where user_id = $1', [USER]))[0].currency_code).toBe('EUR');
    });

    it('success shows only after the write commits; nothing is visible before', async () => {
        let release!: () => void;
        const gate = new Promise<void>((r) => { release = r; });
        let reached!: () => void;
        const atCommit = new Promise<void>((r) => { reached = r; });
        mockRpc.impl = (name, args) => realRpc(name, args, { ...session, beforeCommit: async () => { reached(); await gate; } });
        const { getByLabelText, getByText, queryByText, onCompleted } = renderCard(LUNCH, 'solon-full-commit');
        fireEvent.press(getByLabelText('Confirm'));
        await atCommit;
        // The function has run inside its transaction; another connection sees nothing yet.
        expect(await txns()).toHaveLength(0);
        expect(await wallet()).toBe(100);
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(onCompleted).not.toHaveBeenCalled();
        release();
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(await txns()).toHaveLength(1);
        expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    it('a transaction that never commits (connection lost at COMMIT) leaves no row, no wallet move, no success', async () => {
        mockRpc.impl = (name, args) => realRpc(name, args, { ...session, beforeCommit: async () => { throw new Error('Network request failed'); } });
        const { getByLabelText, getByText, queryByText, onCompleted } = renderCard(LUNCH, 'solon-full-nocommit');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(onCompleted).not.toHaveBeenCalled();
        expect(await txns()).toHaveLength(0);
        expect(await wallet()).toBe(100);
        expect(await accountBalance()).toBe(100);
    });

    it('a lost response then a retry: one row, and every balance (wallet and account) moves once', async () => {
        mockRpc.failNext = 'after';
        const { getByLabelText, getByText } = renderCard(LUNCH, 'solon-full-lost');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
        expect(await accountBalance()).toBe(88);
    });

    it('the same key from three connections at once: one row, each balance moves once', async () => {
        const args = { p_user_id: USER, p_amount: -12, p_merchant: 'Lunch', p_category: 'Food', p_type: 'expense', p_created_at: new Date().toISOString(), p_external_id: 'local:solon-full-race' };
        const results = await Promise.all([1, 2, 3].map(() => realRpc('log_manual_transaction', args, { user: USER })));
        expect(results.map((r) => r.error)).toEqual([null, null, null]);
        expect(results.filter((r) => (r.data as { inserted: boolean }).inserted)).toHaveLength(1);
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
        expect(await accountBalance()).toBe(88);
    });

    it('a double tap on a goal card makes one goal and one receipt', async () => {
        const { getByLabelText, getByText } = renderCard(GOAL, 'solon-full-goal-tap');
        const confirm = getByLabelText('Confirm');
        act(() => {
            fireEvent.press(confirm);
            fireEvent.press(confirm);
        });
        await waitFor(() => expect(mockRpc.calls).toHaveLength(1));
        await waitFor(async () => expect(await receipts()).toBe(1));
        expect(getByText).toBeTruthy();
        const goals = await goalsOf();
        expect(goals).toHaveLength(1);
        expect(goals[0]).toMatchObject({ name: 'Jacket', target: 180, current: 0, currency_code: 'GBP', kind: 'goal', priority: 'medium', is_shared: false });
    });

    it('another account cannot read, change or write into the first account\'s rows (RLS)', async () => {
        const log = renderCard(LUNCH, 'solon-full-rls-log');
        fireEvent.press(log.getByLabelText('Confirm'));
        await waitFor(() => expect(log.getByText('Logged to your spending.')).toBeTruthy());
        log.unmount();
        const goal = renderCard(GOAL, 'solon-full-rls-goal');
        fireEvent.press(goal.getByLabelText('Confirm'));
        await waitFor(async () => expect(await receipts()).toBe(1));
        goal.unmount();

        const asOther = { user: OTHER };
        for (const sql of [
            'select id from transactions where user_id = $1',
            'select id from goals where user_id = $1',
            'select reference from atlas_plan_action_receipts where user_id = $1',
            'select id from profiles where id = $1',
        ]) {
            const res = await sqlAs(asOther, sql, [USER]);
            expect(res.error).toBeNull();
            expect(res.rows).toHaveLength(0);
        }
        expect((await sqlAs(asOther, 'update goals set target_amount = 1 where user_id = $1', [USER])).rowCount).toBe(0);
        expect((await sqlAs(asOther, 'delete from transactions where user_id = $1', [USER])).rowCount).toBe(0);
        const insert = await sqlAs(asOther, "insert into transactions (user_id, amount, merchant, type) values ($1, -5, 'Planted', 'expense')", [USER]);
        expect(insert.error?.code).toBe('42501');
        const rpc = await realRpc('log_manual_transaction', {
            p_user_id: USER, p_amount: -5, p_merchant: 'Planted', p_category: 'Food', p_type: 'expense', p_created_at: new Date().toISOString(), p_external_id: 'local:planted',
        }, asOther);
        expect(rpc.error?.message).toBe('Not authorized');

        // The first account is exactly as its own cards left it.
        expect(await txns()).toEqual([{ amount: -12, merchant: 'Lunch', category: 'Food', type: 'expense', external_id: 'local:solon-full-rls-log' }]);
        expect(await wallet()).toBe(88);
        expect((await goalsOf()).map((g) => g.target)).toEqual([180]);
        expect(await txns(OTHER)).toHaveLength(0);
        expect(await wallet(OTHER)).toBe(100);
    });

    it('a log card confirmed under a different signed-in account fails visibly and writes to neither', async () => {
        session = { user: OTHER }; // e.g. an account switch while the chat stayed mounted
        const { getByLabelText, getByText, queryByText, onCompleted } = renderCard(LUNCH, 'solon-full-switch');
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(onCompleted).not.toHaveBeenCalled();
        expect(await txns(USER)).toHaveLength(0);
        expect(await txns(OTHER)).toHaveLength(0);
        expect(await wallet(USER)).toBe(100);
        expect(await wallet(OTHER)).toBe(100);
    });

    it('a goal reference reused by another account creates that account\'s own goal, never returns the first one\'s receipt', async () => {
        const first = await realRpc('atlas_apply_plan_action', { p_reference: 'solon-full-shared-ref', p_action: GOAL, p_currency: 'GBP' }, { user: USER });
        const second = await realRpc('atlas_apply_plan_action', { p_reference: 'solon-full-shared-ref', p_action: GOAL, p_currency: 'GBP' }, { user: OTHER });
        expect(first.error).toBeNull();
        expect(second.error).toBeNull();
        expect((second.data as { id: string }).id).not.toBe((first.data as { id: string }).id);
        expect((await goalsOf(USER)).map((g) => g.id)).toEqual([(first.data as { id: string }).id]);
        expect((await goalsOf(OTHER)).map((g) => g.id)).toEqual([(second.data as { id: string }).id]);
    });

    it('anon (signed out) cannot call either function and reads no rows', async () => {
        const log = await realRpc('log_manual_transaction', {
            p_user_id: USER, p_amount: -5, p_merchant: 'Anon', p_category: 'Food', p_type: 'expense', p_created_at: new Date().toISOString(), p_external_id: 'local:anon',
        }, { role: 'anon' });
        expect(log.error?.code).toBe('42501');
        expect(log.error?.message).toMatch(/permission denied for function log_manual_transaction/);
        const plan = await realRpc('atlas_apply_plan_action', { p_reference: 'anon-ref', p_action: GOAL, p_currency: 'GBP' }, { role: 'anon' });
        expect(plan.error?.code).toBe('42501');
        expect(plan.error?.message).toMatch(/permission denied for function atlas_apply_plan_action/);
        await realRpc('log_manual_transaction', {
            p_user_id: USER, p_amount: -12, p_merchant: 'Lunch', p_category: 'Food', p_type: 'expense', p_created_at: new Date().toISOString(), p_external_id: 'local:mine',
        }, { user: USER });
        for (const table of ['transactions', 'goals', 'profiles']) {
            const res = await sqlAs({ role: 'anon' }, `select * from ${table}`);
            expect(res.error).toBeNull();
            expect(res.rows).toHaveLength(0);
        }
        expect((await sqlAs({ role: 'anon' }, 'select * from atlas_plan_action_receipts')).error?.code).toBe('42501');
        expect(await txns()).toHaveLength(1);
        expect(await goalsOf()).toHaveLength(0);
    });

    it('after a reinstall (local state gone) the log card offers Confirm again, and the retry still makes one row', async () => {
        const first = renderCard(LUNCH, 'solon-full-reinstall');
        fireEvent.press(first.getByLabelText('Confirm'));
        await waitFor(() => expect(first.getByText('Logged to your spending.')).toBeTruthy());
        first.unmount();
        __resetAppliedProposalsForTests();
        await AsyncStorage.clear();
        const again = renderCard(LUNCH, 'solon-full-reinstall');
        fireEvent.press(again.getByLabelText('Confirm'));
        await waitFor(() => expect(again.getByText('Logged to your spending.')).toBeTruthy());
        expect(mockRpc.calls).toHaveLength(2);
        expect(await txns()).toHaveLength(1);
        expect(await wallet()).toBe(88);
        expect(await accountBalance()).toBe(88);
    });

    it('a goal card reopened after the account changed currency still reads back as done, with its one goal', async () => {
        const first = renderCard(GOAL, 'solon-full-goal-reopen');
        fireEvent.press(first.getByLabelText('Confirm'));
        await waitFor(async () => expect(await receipts()).toBe(1));
        await waitFor(() => expect(first.getByText('Goal created.')).toBeTruthy());
        first.unmount();
        await db("update profiles set currency_code = 'EUR' where id = $1", [USER]);
        __resetAppliedProposalsForTests(); // cold start
        const kept = renderCard(GOAL, 'solon-full-goal-reopen');
        await waitFor(() => expect(kept.getByText('Goal created.')).toBeTruthy());
        kept.unmount();
        // Reinstall too: the server receipt answers before the currency check.
        __resetAppliedProposalsForTests();
        await AsyncStorage.clear();
        const fresh = renderCard(GOAL, 'solon-full-goal-reopen');
        fireEvent.press(fresh.getByLabelText('Confirm'));
        await waitFor(() => expect(fresh.getByText('Goal created.')).toBeTruthy());
        expect(fresh.queryByText("That didn't work. Try again.")).toBeNull();
        const goals = await goalsOf();
        expect(goals).toHaveLength(1);
        expect(goals[0].currency_code).toBe('GBP');
    });

    it('a goal card in a changed currency writes no goal and no receipt; a new card in the new currency makes a EUR goal', async () => {
        await db("update profiles set currency_code = 'EUR' where id = $1", [USER]);
        const stale = renderCard(GOAL, 'solon-full-goal-gbp');
        fireEvent.press(stale.getByLabelText('Confirm'));
        await waitFor(() => expect(stale.getByText("That didn't work. Try again.")).toBeTruthy());
        expect(await goalsOf()).toHaveLength(0);
        expect(await receipts()).toBe(0);
        stale.unmount();
        const fresh = renderCard(GOAL, 'solon-full-goal-eur', { currencyCode: 'EUR' });
        fireEvent.press(fresh.getByLabelText('Confirm'));
        await waitFor(async () => expect(await receipts()).toBe(1));
        expect((await goalsOf()).map((g) => g.currency_code)).toEqual(['EUR']);
    });

    describe('free Pro ended (production access triggers)', () => {
        it('a locked account: the log card is refused inside the transaction, nothing lands, no success claim', async () => {
            await lockAccount(USER, { enabled: false });
            const { getByLabelText, getByText, queryByText, onCompleted } = renderCard(LUNCH, 'solon-full-locked');
            fireEvent.press(getByLabelText('Confirm'));
            await waitFor(() => expect(getByText(ACCESS_REFUSED)).toBeTruthy());
            expect(queryByText("That didn't work. Try again.")).toBeNull();
            expect(queryByText('Logged to your spending.')).toBeNull();
            expect(onCompleted).not.toHaveBeenCalled();
            expect(await txns()).toHaveLength(0);
            expect(await wallet()).toBe(100);
            expect(await accountBalance()).toBe(100);
        });

        it('a locked account: the goal card is refused and makes no goal and no receipt', async () => {
            await lockAccount(USER, { enabled: false });
            const { getByLabelText, getByText, queryByText, onCompleted } = renderCard(GOAL, 'solon-full-locked-goal');
            fireEvent.press(getByLabelText('Confirm'));
            await waitFor(() => expect(getByText(ACCESS_REFUSED)).toBeTruthy());
            expect(queryByText('Goal created.')).toBeNull();
            expect(onCompleted).not.toHaveBeenCalled();
            expect(await goalsOf()).toHaveLength(0);
            expect(await receipts()).toBe(0);
        });

        it('the weekly free allowance: a log card spends one slot, a lost-response retry spends no second one, the next card is refused', async () => {
            await lockAccount(USER, { enabled: true, perWeek: 1 });
            mockRpc.failNext = 'after';
            const first = renderCard(LUNCH, 'solon-full-allow-1');
            fireEvent.press(first.getByLabelText('Confirm'));
            await waitFor(() => expect(first.getByText("That didn't work. Try again.")).toBeTruthy());
            fireEvent.press(first.getByLabelText('Confirm'));
            await waitFor(() => expect(first.getByText('Logged to your spending.')).toBeTruthy());
            expect(await txns()).toHaveLength(1);
            expect(Number((await db('select count(*)::int as n from access_allowance_uses where user_id = $1', [USER]))[0].n)).toBe(1);
            first.unmount();
            const second = renderCard({ ...LUNCH, description: 'Coffee', amount: 3 } as ActionProposal, 'solon-full-allow-2');
            fireEvent.press(second.getByLabelText('Confirm'));
            await waitFor(() => expect(second.getByText(ACCESS_REFUSED)).toBeTruthy());
            expect(mockRpc.calls).toHaveLength(3);
            expect(mockRpc.calls[2].args.p_external_id).toBe('local:solon-full-allow-2');
            expect(second.queryByText('Logged to your spending.')).toBeNull();
            expect(await txns()).toHaveLength(1);
            expect(await wallet()).toBe(88);
        });
    });
});
