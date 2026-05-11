// Tests for the `notify-card-payments` daily cron edge function.
//
// The edge function (Codex, parallel work) is expected to live at
// `supabase/functions/notify-card-payments/index.ts` and to export pure
// helpers we can unit-test below. While that function is in flight these
// tests run against locally-redefined reference implementations that mirror
// the contract the prompt specifies. Once the edge function lands, swap the
// `// TODO(import):` lines to a real import — the test expectations should
// stay valid (they encode the contract, not the implementation).
//
// Contract:
//   - filterUsersByLeadDays(prefs, daysUntilDue) -> users to notify
//       * `prefs.notify_card_due === false` short-circuits regardless of lead.
//       * `prefs.card_due_lead_days` is an INTEGER[]; a user receives a push
//         iff `daysUntilDue` is included in that array.
//   - shouldSendForDedupeKey({ alreadyNotified, accountId, dueDate, leadDays })
//       * Returns false if the (account, due_date, lead_days) tuple exists in
//         the `notified_card_payments` dedupe table.
//   - formatDueLabel(daysUntilDue) -> "due today" | "due tomorrow"
//                                   | `due in ${n} days`
//
// The Codex edge function is expected to expose these as named exports so
// they can be imported directly here without spinning up a Deno runtime.

// TODO(import): once Codex's PR lands, replace the inline reference
// implementations below with:
//     import {
//         filterUsersByLeadDays,
//         shouldSendForDedupeKey,
//         formatDueLabel,
//     } from '../supabase/functions/notify-card-payments/helpers';

interface NotificationPref {
    user_id: string;
    notify_card_due: boolean;
    card_due_lead_days: number[];
}

interface DedupeRow {
    bank_account_id: string;
    payment_due_date: string;
    lead_days: number;
}

// --- Reference implementations (delete once helpers are imported) -----------

function filterUsersByLeadDays(prefs: NotificationPref[], daysUntilDue: number): NotificationPref[] {
    return prefs.filter(p => {
        if (p.notify_card_due === false) return false;
        if (!Array.isArray(p.card_due_lead_days) || p.card_due_lead_days.length === 0) return false;
        return p.card_due_lead_days.includes(daysUntilDue);
    });
}

function shouldSendForDedupeKey(args: {
    alreadyNotified: DedupeRow[];
    accountId: string;
    dueDate: string;
    leadDays: number;
}): boolean {
    return !args.alreadyNotified.some(r =>
        r.bank_account_id === args.accountId
        && r.payment_due_date === args.dueDate
        && r.lead_days === args.leadDays
    );
}

function formatDueLabel(daysUntilDue: number): string {
    if (daysUntilDue <= 0) return 'due today';
    if (daysUntilDue === 1) return 'due tomorrow';
    return `due in ${daysUntilDue} days`;
}

// --- Tests ------------------------------------------------------------------

describe('filterUsersByLeadDays', () => {
    const baseUser: NotificationPref = {
        user_id: 'u1',
        notify_card_due: true,
        card_due_lead_days: [7, 3, 1, 0],
    };

    it('notifies the user when daysUntilDue matches a configured lead', () => {
        expect(filterUsersByLeadDays([baseUser], 7)).toHaveLength(1);
        expect(filterUsersByLeadDays([baseUser], 3)).toHaveLength(1);
        expect(filterUsersByLeadDays([baseUser], 0)).toHaveLength(1);
    });

    it('does NOT notify a user with card_due_lead_days=[7] at lead_days=3', () => {
        const userSeven: NotificationPref = { ...baseUser, card_due_lead_days: [7] };
        expect(filterUsersByLeadDays([userSeven], 3)).toEqual([]);
    });

    it('does NOT notify when daysUntilDue is not in the array', () => {
        expect(filterUsersByLeadDays([baseUser], 5)).toEqual([]);
        expect(filterUsersByLeadDays([baseUser], 14)).toEqual([]);
    });

    it('short-circuits when notify_card_due === false regardless of lead-days match', () => {
        const muted: NotificationPref = {
            ...baseUser,
            notify_card_due: false,
            card_due_lead_days: [7, 3, 1, 0],
        };
        expect(filterUsersByLeadDays([muted], 7)).toEqual([]);
        expect(filterUsersByLeadDays([muted], 0)).toEqual([]);
        expect(filterUsersByLeadDays([muted], 1)).toEqual([]);
    });

    it('skips users with empty or missing card_due_lead_days', () => {
        const empty: NotificationPref = { ...baseUser, card_due_lead_days: [] };
        expect(filterUsersByLeadDays([empty], 0)).toEqual([]);
    });

    it('returns only the subset of users matching a given lead day', () => {
        const a: NotificationPref = { user_id: 'a', notify_card_due: true, card_due_lead_days: [7] };
        const b: NotificationPref = { user_id: 'b', notify_card_due: true, card_due_lead_days: [3] };
        const c: NotificationPref = { user_id: 'c', notify_card_due: true, card_due_lead_days: [7, 3, 0] };
        const result = filterUsersByLeadDays([a, b, c], 7);
        expect(result.map(u => u.user_id).sort()).toEqual(['a', 'c']);
    });
});

describe('shouldSendForDedupeKey', () => {
    const accountId = 'acct-123';
    const dueDate = '2026-05-18';

    it('returns true when no prior notification exists', () => {
        expect(shouldSendForDedupeKey({
            alreadyNotified: [],
            accountId,
            dueDate,
            leadDays: 7,
        })).toBe(true);
    });

    it('returns false when an exact (account, due_date, lead_days) row already exists', () => {
        const row: DedupeRow = {
            bank_account_id: accountId,
            payment_due_date: dueDate,
            lead_days: 7,
        };
        expect(shouldSendForDedupeKey({
            alreadyNotified: [row],
            accountId,
            dueDate,
            leadDays: 7,
        })).toBe(false);
    });

    it('returns true when only lead_days differs (same account+date, different lead)', () => {
        const row: DedupeRow = {
            bank_account_id: accountId,
            payment_due_date: dueDate,
            lead_days: 7,
        };
        expect(shouldSendForDedupeKey({
            alreadyNotified: [row],
            accountId,
            dueDate,
            leadDays: 3,
        })).toBe(true);
    });

    it('returns true when only payment_due_date differs (next billing cycle)', () => {
        const row: DedupeRow = {
            bank_account_id: accountId,
            payment_due_date: '2026-04-18',
            lead_days: 7,
        };
        expect(shouldSendForDedupeKey({
            alreadyNotified: [row],
            accountId,
            dueDate,
            leadDays: 7,
        })).toBe(true);
    });

    it('returns true when account differs', () => {
        const row: DedupeRow = {
            bank_account_id: 'acct-other',
            payment_due_date: dueDate,
            lead_days: 7,
        };
        expect(shouldSendForDedupeKey({
            alreadyNotified: [row],
            accountId,
            dueDate,
            leadDays: 7,
        })).toBe(true);
    });
});

describe('formatDueLabel', () => {
    it('returns "due today" for 0', () => {
        expect(formatDueLabel(0)).toBe('due today');
    });

    it('returns "due today" for negative (overdue still framed as "today" for the user)', () => {
        // Defensive: edge function should not call this with negatives, but if it
        // does (e.g. timezone slop), "due today" is the safest user-facing string.
        expect(formatDueLabel(-1)).toBe('due today');
    });

    it('returns "due tomorrow" for 1', () => {
        expect(formatDueLabel(1)).toBe('due tomorrow');
    });

    it('returns "due in N days" for N >= 2', () => {
        expect(formatDueLabel(2)).toBe('due in 2 days');
        expect(formatDueLabel(3)).toBe('due in 3 days');
        expect(formatDueLabel(7)).toBe('due in 7 days');
        expect(formatDueLabel(14)).toBe('due in 14 days');
    });
});
