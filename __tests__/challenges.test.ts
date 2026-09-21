// __tests__/challenges.test.ts
//
// Group challenges put one user's behaviour in front of their friends, so these
// tests pin the two classes of bug that would actually hurt someone:
//
//   1. A WRONG VERDICT. The whole group sees a ❌. So: the pass/fail rule per
//      template, the exemptions, the cap boundary, and the "no data → pass"
//      default that stops the evaluator inventing failures.
//   2. A LEAKED AMOUNT. The privacy rule is "friends see ✅/❌, never £", and it
//      is enforced by column grants + a projection view. The last block here
//      asserts the client code and the migration still hold that shape, because
//      it is the kind of invariant that gets broken by a helpful refactor.
//
// The client rule and the server rule are a documented mirror pair, so the
// mirror is tested too — the app and challenge-daily-eval disagreeing about
// whether Tuesday passed is the worst bug this feature can have.

import { readFileSync } from 'fs';
import { join } from 'path';
import {
    CHALLENGE_TEMPLATES,
    FREEZABLE_CATEGORIES,
    addDays,
    canCreateChallenge,
    challengeDays,
    completionRate,
    countsAsChallengeSpend,
    dayIndex,
    daysLeft,
    evaluateChallengeDay,
    groupStreak,
    indexResults,
    isOver,
    memberStreak,
    parseChallengeDate,
    parseSystemDayToken,
    standings,
    templateDef,
    toChallengeDate,
    totalDays,
    validateDraft,
    type ChallengeDayResult,
    type ChallengeMemberStatus,
    type ChallengeSpendRow,
} from '../lib/challenges';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** A spend row at noon UTC on `day`, so it lands unambiguously inside it. */
function spend(day: string, amount: number, category: string, extra: Partial<ChallengeSpendRow> = {}): ChallengeSpendRow {
    return {
        amount: -Math.abs(amount),
        category,
        created_at: `${day}T12:00:00.000Z`,
        ...extra,
    };
}

function dayRow(
    userId: string,
    day: string,
    passed: boolean,
    selfReported = false,
): ChallengeDayResult {
    return { challenge_id: 'c1', user_id: userId, day, passed, self_reported: selfReported };
}

const DAY = '2026-08-01';

// ─── Templates ───────────────────────────────────────────────────────────────

describe('templates', () => {
    it('ships exactly the four v1 templates', () => {
        expect(CHALLENGE_TEMPLATES.map(t => t.id)).toEqual([
            'no_spend',
            'daily_cap',
            'category_freeze',
            'make_it_last',
        ]);
    });

    it('declares the inputs each template needs', () => {
        expect(templateDef('daily_cap').needsCap).toBe(true);
        expect(templateDef('category_freeze').needsCategory).toBe(true);
        expect(templateDef('make_it_last').needsRunway).toBe(true);
        expect(templateDef('no_spend').needsCap).toBe(false);
    });

    it('never offers Savings as a category to freeze', () => {
        // Freezing "Savings" would be a challenge to stop saving.
        expect(FREEZABLE_CATEGORIES).not.toContain('Savings');
        expect(FREEZABLE_CATEGORIES).toContain('Food');
    });
});

// ─── countsAsChallengeSpend ──────────────────────────────────────────────────

describe('countsAsChallengeSpend', () => {
    it('ignores income and zero rows', () => {
        expect(countsAsChallengeSpend({ amount: 50, category: 'Food', created_at: `${DAY}T10:00:00Z` }, 'GBP')).toBe(false);
        expect(countsAsChallengeSpend({ amount: 0, category: 'Food', created_at: `${DAY}T10:00:00Z` }, 'GBP')).toBe(false);
    });

    it('ignores adjustments and internal transfers', () => {
        expect(countsAsChallengeSpend(spend(DAY, 10, 'Adjustment'), 'GBP')).toBe(false);
        expect(countsAsChallengeSpend(spend(DAY, 10, 'Manual Stash'), 'GBP')).toBe(false);
        expect(countsAsChallengeSpend(spend(DAY, 10, 'Goal'), 'GBP')).toBe(false);
    });

    it('ignores card repayments and foreign rows, but only on linked accounts', () => {
        const linked = { bank_account_id: 'acct-1' };
        expect(countsAsChallengeSpend(
            spend(DAY, 100, 'Bills', { ...linked, description: 'Credit card payment' }),
            'GBP',
        )).toBe(false);
        expect(countsAsChallengeSpend(
            spend(DAY, 20, 'Food', { ...linked, currency_code: 'EUR' }),
            'GBP',
        )).toBe(false);
        // A manual row in another currency is still the user's own entry.
        expect(countsAsChallengeSpend(spend(DAY, 20, 'Food', { currency_code: 'EUR' }), 'GBP')).toBe(true);
    });
});

// ─── The pass/fail rule ──────────────────────────────────────────────────────

describe('evaluateChallengeDay — no_spend', () => {
    const base = { template: 'no_spend' as const, currency: 'GBP', day: DAY };

    it('passes a day with nothing on it', () => {
        expect(evaluateChallengeDay({ ...base, spendRows: [] })).toEqual({ passed: true, spent: 0 });
    });

    it('fails on any discretionary spend, however small', () => {
        const result = evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 1.5, 'Food')] });
        expect(result.passed).toBe(false);
        expect(result.spent).toBe(1.5);
    });

    it('does not punish rent, bills, health or saving', () => {
        // You did not choose for the direct debit to land on a Saturday.
        const rows = [
            spend(DAY, 600, 'Housing'),
            spend(DAY, 80, 'Bills'),
            spend(DAY, 12, 'Health'),
            spend(DAY, 50, 'Savings'),
        ];
        expect(evaluateChallengeDay({ ...base, spendRows: rows })).toEqual({ passed: true, spent: 0 });
    });

    it('ignores spend from other days', () => {
        const rows = [spend(addDays(DAY, -1), 30, 'Shopping'), spend(addDays(DAY, 1), 30, 'Shopping')];
        expect(evaluateChallengeDay({ ...base, spendRows: rows }).passed).toBe(true);
    });
});

describe('evaluateChallengeDay — daily_cap', () => {
    const base = { template: 'daily_cap' as const, currency: 'GBP', day: DAY, capAmount: 5 };

    it('passes when spend is under the cap', () => {
        expect(evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 4.2, 'Food')] })).toEqual({
            passed: true,
            spent: 4.2,
        });
    });

    it('passes on exactly the cap — the rule is "under £5 a day", inclusive', () => {
        expect(evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 5, 'Food')] }).passed).toBe(true);
    });

    it('fails a penny over', () => {
        expect(evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 5.01, 'Food')] }).passed).toBe(false);
    });

    it('counts essentials too — a cap is a cap', () => {
        // Unlike no_spend, a daily cap is about total outflow, so rent counts.
        expect(evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 600, 'Housing')] }).passed).toBe(false);
    });

    it('never invents a failure when the cap is missing', () => {
        const result = evaluateChallengeDay({ ...base, capAmount: null, spendRows: [spend(DAY, 999, 'Food')] });
        expect(result.passed).toBe(true);
    });
});

describe('evaluateChallengeDay — category_freeze', () => {
    const base = {
        template: 'category_freeze' as const,
        currency: 'GBP',
        day: DAY,
        category: 'Food',
    };

    it('only looks at the frozen category', () => {
        expect(evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 200, 'Shopping')] })).toEqual({
            passed: true,
            spent: 0,
        });
    });

    it('fails on any spend in the frozen category', () => {
        expect(evaluateChallengeDay({ ...base, spendRows: [spend(DAY, 3, 'Food')] }).passed).toBe(false);
    });

    it('never invents a failure when no category is set', () => {
        expect(evaluateChallengeDay({ ...base, category: null, spendRows: [spend(DAY, 3, 'Food')] }).passed)
            .toBe(true);
    });
});

describe('evaluateChallengeDay — make_it_last', () => {
    const base = {
        template: 'make_it_last' as const,
        currency: 'GBP',
        day: DAY,
        spendRows: [spend(DAY, 500, 'Food')],
    };

    it('passes while any of the runway is left, ignoring transactions', () => {
        // Transactions are already baked into pctRemaining by the caller, so a
        // big spend row here must not double-count against the member.
        expect(evaluateChallengeDay({ ...base, pctRemaining: 1 })).toEqual({ passed: true, spent: 0 });
    });

    it('fails once the runway is gone', () => {
        expect(evaluateChallengeDay({ ...base, pctRemaining: 0 }).passed).toBe(false);
    });

    it('does not judge a member with no runway linked yet', () => {
        // Regression: Number(null) is 0, which IS finite, so a naive
        // Number.isFinite guard marked every runway-less member ❌ in front of
        // the whole group. Both null and undefined must skip.
        expect(evaluateChallengeDay({ ...base, pctRemaining: null }).passed).toBe(true);
        expect(evaluateChallengeDay({ ...base, pctRemaining: undefined }).passed).toBe(true);
        expect(evaluateChallengeDay({ ...base }).passed).toBe(true);
    });
});

// ─── Dates ───────────────────────────────────────────────────────────────────

describe('date helpers', () => {
    it('lists the window inclusive of both ends', () => {
        const window = { start_date: '2026-08-01', end_date: '2026-08-03' };
        expect(challengeDays(window)).toEqual(['2026-08-01', '2026-08-02', '2026-08-03']);
        expect(totalDays(window)).toBe(3);
    });

    it('returns nothing for a reversed or unparseable window', () => {
        expect(challengeDays({ start_date: '2026-08-05', end_date: '2026-08-01' })).toEqual([]);
        expect(challengeDays({ start_date: 'nope', end_date: '2026-08-01' })).toEqual([]);
    });

    it('numbers the day 1-based and clamps to the window', () => {
        const window = { start_date: '2026-08-01', end_date: '2026-08-03' };
        expect(dayIndex(window, localNoon('2026-07-31'))).toBe(0); // not started
        expect(dayIndex(window, localNoon('2026-08-01'))).toBe(1);
        expect(dayIndex(window, localNoon('2026-08-03'))).toBe(3);
        expect(dayIndex(window, localNoon('2026-08-10'))).toBe(3); // clamped
    });

    it('counts days left inclusive of today, and zero once over', () => {
        const window = { start_date: '2026-08-01', end_date: '2026-08-03' };
        expect(daysLeft(window, localNoon('2026-08-01'))).toBe(3);
        expect(daysLeft(window, localNoon('2026-08-03'))).toBe(1);
        expect(daysLeft(window, localNoon('2026-08-04'))).toBe(0);
        expect(isOver(window, localNoon('2026-08-04'))).toBe(true);
        expect(isOver(window, localNoon('2026-08-03'))).toBe(false);
    });

    it('is not over before it has begun', () => {
        // daysLeft is 0 for a not-yet-started challenge too, so isOver has to
        // look at both ends or the hub files future challenges under Finished.
        const window = { start_date: '2026-09-01', end_date: '2026-09-03' };
        expect(isOver(window, localNoon('2026-08-01'))).toBe(false);
    });

    it('round-trips a local date through toChallengeDate', () => {
        expect(toChallengeDate(localNoon('2026-08-01'))).toBe('2026-08-01');
        expect(parseChallengeDate('2026-08-01')?.getUTCDate()).toBe(1);
    });
});

/** Local noon, so a date can never slide across a boundary in any timezone. */
function localNoon(iso: string): Date {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
}

// ─── Streaks ─────────────────────────────────────────────────────────────────

describe('streaks', () => {
    const days = ['2026-08-01', '2026-08-02', '2026-08-03'];

    it('counts consecutive passes back from the latest evaluated day', () => {
        const byDay = new Map([
            ['2026-08-01', dayRow('u1', '2026-08-01', true)],
            ['2026-08-02', dayRow('u1', '2026-08-02', true)],
        ]);
        expect(memberStreak(days, byDay, '2026-08-03')).toBe(2);
    });

    it('does not let a not-yet-evaluated today reset the streak', () => {
        // The evaluator runs on yesterday's data; today is simply absent. Zeroing
        // the number the group is looking at every morning would be a lie.
        const byDay = new Map([['2026-08-02', dayRow('u1', '2026-08-02', true)]]);
        expect(memberStreak(days, byDay, '2026-08-03')).toBe(1);
    });

    it('breaks on a fail', () => {
        const byDay = new Map([
            ['2026-08-01', dayRow('u1', '2026-08-01', true)],
            ['2026-08-02', dayRow('u1', '2026-08-02', false)],
        ]);
        expect(memberStreak(days, byDay, '2026-08-02')).toBe(0);
    });

    it('breaks on a missing PAST day', () => {
        const byDay = new Map([['2026-08-01', dayRow('u1', '2026-08-01', true)]]);
        expect(memberStreak(days, byDay, '2026-08-03')).toBe(0);
    });

    it('counts a group streak only where every member passed', () => {
        const results = indexResults([
            dayRow('u1', '2026-08-01', true),
            dayRow('u2', '2026-08-01', true),
            dayRow('u1', '2026-08-02', true),
            dayRow('u2', '2026-08-02', false),
        ]);
        expect(groupStreak(days, ['u1', 'u2'], results, '2026-08-02')).toBe(0);
    });

    it('counts the group streak up to the last complete day', () => {
        const results = indexResults([
            dayRow('u1', '2026-08-01', true),
            dayRow('u2', '2026-08-01', true),
            dayRow('u1', '2026-08-02', true),
            dayRow('u2', '2026-08-02', true),
        ]);
        expect(groupStreak(days, ['u1', 'u2'], results, '2026-08-03')).toBe(2);
    });

    it('is zero with no members', () => {
        expect(groupStreak(days, [], indexResults([]), '2026-08-03')).toBe(0);
    });
});

// ─── Standings ───────────────────────────────────────────────────────────────

describe('standings', () => {
    const window = { start_date: '2026-08-01', end_date: '2026-08-02' };
    const member = (
        id: string,
        pct: number | null = null,
        status: ChallengeMemberStatus = 'active',
    ) => ({ user_id: id, pct_remaining: pct, status });

    it('ranks on days passed for the spend templates', () => {
        const results = indexResults([
            dayRow('a', '2026-08-01', true),
            dayRow('a', '2026-08-02', false),
            dayRow('b', '2026-08-01', true),
            dayRow('b', '2026-08-02', true),
        ]);
        const rows = standings(
            { ...window, template: 'no_spend' },
            [member('a'), member('b')],
            results,
        );
        expect(rows.map(r => r.userId)).toEqual(['b', 'a']);
        expect(rows[0].passedDays).toBe(2);
    });

    it('ranks make_it_last on percentage, not days', () => {
        // The whole point: someone stretching £40 can beat someone stretching
        // £400, so mixed-wealth groups stay fair.
        const results = indexResults([
            dayRow('rich', '2026-08-01', true),
            dayRow('rich', '2026-08-02', true),
            dayRow('broke', '2026-08-01', true),
        ]);
        const rows = standings(
            { ...window, template: 'make_it_last' },
            [member('rich', 10), member('broke', 80)],
            results,
        );
        expect(rows[0].userId).toBe('broke');
    });

    it('drops members who left', () => {
        const rows = standings(
            { ...window, template: 'no_spend' },
            [member('a'), member('gone', null, 'left')],
            indexResults([]),
        );
        expect(rows.map(r => r.userId)).toEqual(['a']);
    });

    it('breaks ties in favour of the member with fewer self-reported days', () => {
        const results = indexResults([
            dayRow('verified', '2026-08-01', true),
            dayRow('claimed', '2026-08-01', true, true),
        ]);
        const rows = standings(
            { ...window, template: 'no_spend' },
            [member('claimed'), member('verified')],
            results,
        );
        expect(rows[0].userId).toBe('verified');
    });

    it('computes completion rate over evaluated member-days only', () => {
        const results = indexResults([
            dayRow('a', '2026-08-01', true),
            dayRow('a', '2026-08-02', false),
            dayRow('b', '2026-08-01', true),
        ]);
        const rows = standings(
            { ...window, template: 'no_spend' },
            [member('a'), member('b')],
            results,
        );
        // 2 passes out of 3 recorded days — the unrecorded day is not a failure.
        expect(completionRate(rows)).toBeCloseTo(0.67, 2);
    });

    it('reports a zero completion rate rather than NaN when nothing is recorded', () => {
        expect(completionRate([])).toBe(0);
    });
});

// ─── Free tier ───────────────────────────────────────────────────────────────

describe('canCreateChallenge', () => {
    it('lets a free user run one at a time', () => {
        expect(canCreateChallenge({ isPro: false, activeCreatedCount: 0 })).toBe(true);
        expect(canCreateChallenge({ isPro: false, activeCreatedCount: 1 })).toBe(false);
    });

    it('does not cap Pro', () => {
        expect(canCreateChallenge({ isPro: true, activeCreatedCount: 9 })).toBe(true);
    });
});

// ─── Draft validation ────────────────────────────────────────────────────────

describe('validateDraft', () => {
    const good = {
        template: 'no_spend' as const,
        name: 'No spending this weekend',
        capAmount: null,
        category: null,
        startDate: '2026-08-01',
        endDate: '2026-08-02',
    };

    it('accepts a good draft', () => {
        expect(validateDraft(good)).toBeNull();
    });

    it('rejects the DB constraints before Postgres has to', () => {
        expect(validateDraft({ ...good, name: '  ' })).toBe('challenge_err_name_required');
        expect(validateDraft({ ...good, name: 'x'.repeat(61) })).toBe('challenge_err_name_too_long');
        expect(validateDraft({ ...good, endDate: '2026-08-01' })).toBe('challenge_err_end_before_start');
        expect(validateDraft({ ...good, endDate: '2027-08-01' })).toBe('challenge_err_too_long');
        expect(validateDraft({ ...good, startDate: 'junk' })).toBe('challenge_err_dates_invalid');
    });

    it('demands the inputs each template needs', () => {
        expect(validateDraft({ ...good, template: 'daily_cap' })).toBe('challenge_err_cap_required');
        expect(validateDraft({ ...good, template: 'daily_cap', capAmount: 0 })).toBe('challenge_err_cap_required');
        expect(validateDraft({ ...good, template: 'category_freeze' })).toBe('challenge_err_category_required');
        expect(validateDraft({ ...good, template: 'category_freeze', category: 'Nonsense' }))
            .toBe('challenge_err_category_invalid');
    });
});

// ─── System messages ─────────────────────────────────────────────────────────

describe('parseSystemDayToken', () => {
    it('parses the evaluator tokens', () => {
        expect(parseSystemDayToken('#day|pass|3|user-1')).toEqual({ kind: 'pass', day: 3, userId: 'user-1' });
        expect(parseSystemDayToken('#day|fail|4|user-2')).toEqual({ kind: 'fail', day: 4, userId: 'user-2' });
        expect(parseSystemDayToken('#day|all|3|')).toEqual({ kind: 'all', day: 3, userId: '' });
    });

    it('returns null for anything else, so the raw body renders instead', () => {
        expect(parseSystemDayToken('hey everyone')).toBeNull();
        expect(parseSystemDayToken('#day|weird|3|u')).toBeNull();
        expect(parseSystemDayToken('#day|pass|nope|u')).toBeNull();
        expect(parseSystemDayToken('#day|pass|0|u')).toBeNull();
    });
});

// ─── The privacy invariant ───────────────────────────────────────────────────
//
// "Friends see ✅/❌, never £." These assertions are deliberately source-level:
// the rule is enforced by column grants and a projection view, and the failure
// mode is a well-meaning refactor adding `spent` back to a select list or a
// table-level grant. A unit test cannot see a Postgres grant, but it can see the
// text that creates one.

describe('privacy: cross-user amounts are unreachable', () => {
    const root = join(__dirname, '..');
    const migration = readFileSync(
        join(root, 'supabase/migrations/20260728160000_challenges.sql'),
        'utf8',
    );
    const store = readFileSync(join(root, 'lib/challengeStore.ts'), 'utf8');

    it('grants authenticated a column list on challenge_days, never the table', () => {
        expect(migration).toMatch(
            /grant select \(challenge_id, user_id, day, passed, self_reported, evaluated_at\)\s*\n?\s*on public\.challenge_days to authenticated;/,
        );
        // A table-level grant would cover `spent` and silently undo everything.
        expect(migration).not.toMatch(/grant select on public\.challenge_days to authenticated/);
        expect(migration).not.toMatch(/grant select\s*,[^(]*on public\.challenge_days to authenticated/);
    });

    it('keeps security_invoker on the projection view', () => {
        // CREATE OR REPLACE VIEW resets the flag to false, which turns the view
        // into an RLS bypass — the ALTER must stay in this migration.
        expect(migration).toMatch(/create or replace view public\.challenge_day_results/);
        expect(migration).toMatch(
            /alter view public\.challenge_day_results set \(security_invoker = true\);/,
        );
    });

    it('does not project spent through the view', () => {
        const viewBody = migration.slice(
            migration.indexOf('create or replace view public.challenge_day_results'),
            migration.indexOf('alter view public.challenge_day_results'),
        );
        expect(viewBody).not.toMatch(/\bspent\b/);
    });

    it('never selects spent from the client', () => {
        const selectLists = store.match(/^const \w+_COLS =[\s\S]*?;$/gm) ?? [];
        expect(selectLists.length).toBeGreaterThan(0);
        for (const list of selectLists) {
            expect(list).not.toMatch(/\bspent\b/);
        }
    });

    it('reads roster results from the amount-free view, not the base table', () => {
        expect(store).toMatch(/from\('challenge_day_results'\)/);
        expect(store).not.toMatch(/from\('challenge_days'\)/);
    });

    it('has no client write path to challenge_days', () => {
        // Self-reports go through the RPC, which pins spent to NULL.
        expect(migration).toMatch(/insert into challenge_days \(challenge_id, user_id, day, spent, passed, self_reported\)\s*\n\s*values \(p_challenge_id, v_caller, p_day, null,/);
        expect(migration).not.toMatch(/create policy challenge_days_(insert|update|delete)/);
    });
});

// ─── Dormant-until-migrated ──────────────────────────────────────────────────
//
// The migration is applied by the user, not the client, so the client ships
// first and must stay dormant until the schema exists. The original build got
// half of this right: the store swallowed the missing-table error, but the
// surfaces never asked, so a DB with no challenge tables still advertised the
// feature on the Friends tab and offered a create button that could only fail.
//
// "Empty list" and "no such table" are the same value to a caller, which is
// precisely why availability has to be its own signal. These tests pin the
// surfaces to that signal rather than to an empty list.

describe('dormant until the migration is applied', () => {
    const root = join(__dirname, '..');
    const store = readFileSync(join(root, 'lib/challengeStore.ts'), 'utf8');
    const hooks = readFileSync(join(root, 'hooks/useChallenges.ts'), 'utf8');
    const availabilityHook = readFileSync(join(root, 'hooks/useChallengesAvailable.ts'), 'utf8');
    const friends = readFileSync(join(root, 'app/(tabs)/friends.tsx'), 'utf8');
    const hub = readFileSync(join(root, 'app/challenges/index.tsx'), 'utf8');

    it('exposes availability as its own signal, not an empty list', () => {
        expect(store).toMatch(/export async function challengesAvailable\(\)/);
        expect(store).toMatch(/export function resetChallengesAvailability\(\)/);
    });

    it('treats a missing table as unavailable but a transient error as unknown', () => {
        // A dropped connection must not hide the feature for the whole session:
        // only isMissingTableError may latch the cache to false.
        const probe = store.slice(store.indexOf('export async function challengesAvailable'));
        expect(probe).toMatch(/isMissingTableError\(error\)[\s\S]{0,120}noteAvailability\(false\)/);
    });

    it('has no entry point on the Friends tab', () => {
        // Changed 2026-09-21 by the "Friends, simplified" redesign. The entry
        // row was cut deliberately: useChallengesAvailable() is hardcoded to
        // `return false` during the early-user rollout, so the row had never
        // rendered for anyone, and it was the only thing standing between the
        // Friends tab and a single readable list.
        //
        // CONSEQUENCE, and it is intentional: /challenges now has NO route into
        // it anywhere in the app. Restoring the feature means giving it its own
        // home, not putting this row back. Until then this test pins the
        // absence so nobody re-adds a dead promo by accident.
        // Matches code, not prose — the screen's header comment explains the
        // removal and would otherwise trip a bare /challenges search.
        expect(friends).not.toMatch(/router\.push\(\s*['"`]\/challenges/);
        expect(friends).not.toMatch(/from '.*hooks\/useChallenges/);
    });

    it('gates the hub on availability rather than on an empty list', () => {
        expect(hub).toMatch(/available === false \?/);
        // The create CTA must not be the thing an un-migrated user is offered.
        const unavailableBranch = hub.slice(
            hub.indexOf('available === false ?'),
            hub.indexOf('challenges_subtitle'),
        );
        expect(unavailableBranch).toMatch(/challenges_unavailable_title/);
        expect(unavailableBranch).not.toMatch(/challenges_new_cta/);
    });

    it('surfaces availability through the hub hook', () => {
        expect(hooks).toMatch(/available: boolean \| null/);
        expect(availabilityHook).toMatch(/export function useChallengesAvailable\(\)/);
    });

    it('keeps the availability hook free of the analytics import chain', () => {
        // The hub and hooks/useChallenges import this module; pulling
        // lib/analytics in behind it drags posthog + expo-modules-core into
        // surfaces that need neither and breaks unrelated tests at load time.
        // (The Friends tab was the original importer — see the entry-point test
        // above for why it no longer is.)
        expect(availabilityHook).not.toMatch(/from '\.\.\/lib\/analytics'/);
    });

    it('has an unavailable string in every locale', () => {
        const strings = readFileSync(join(root, 'constants/i18n/strings.ts'), 'utf8');
        const titles = strings.match(/challenges_unavailable_title:/g) ?? [];
        const empties = strings.match(/challenges_empty_title:/g) ?? [];
        // One per locale, matching the coverage of the string it sits beside.
        expect(titles.length).toBe(empties.length);
    });
});

// ─── The client ↔ server mirror ──────────────────────────────────────────────

describe('server mirror stays in step', () => {
    const server = readFileSync(
        join(__dirname, '..', 'supabase/functions/_shared/challengeEval.ts'),
        'utf8',
    );

    it('shares the no-spend exemption set with the client', () => {
        // Divergence here means the app and the evaluator disagree about whether
        // rent broke someone's weekend — a ❌ the whole group can see.
        expect(server).toMatch(
            /NO_SPEND_EXEMPT_CATEGORIES = new Set\(\['Bills', 'Housing', 'Health', 'Savings'\]\)/,
        );
    });

    it('shares the internal-transfer and card-repayment filters', () => {
        expect(server).toMatch(/INTERNAL_TRANSFER_CATEGORIES = new Set\(\['Manual Stash', 'Goal'\]\)/);
        expect(server).toMatch(/CARD_REPAYMENT_RE/);
    });

    it('clamps make_it_last percentages into 0-100', () => {
        // Nobody should see "-40%" next to their name in front of their friends.
        expect(server).toMatch(/Math\.max\(0, Math\.min\(100,/);
    });
});
