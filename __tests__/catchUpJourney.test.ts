/**
 * Catch-up journey: what the sheet and Home's row show, state by state (logging brief §3).
 * Pure functions, so each state's single primary action, the offline / restricted / gap
 * wording and the "never all caught up with rows left" rule are pinned without a screen.
 */
import {
    CATCHUP_COPY,
    daysSinceLastCredit,
    deriveCatchUpRow,
    deriveSheetView,
    isAfterGap,
    type CatchUpSheetInputs,
} from '../lib/catchUpJourney';
import type { CatchUpOutcome } from '../lib/catchUpSession';

const base: CatchUpSheetInputs = {
    online: true,
    scan: 'allowed',
    draftCount: 0,
    creditedDayCount: 5,
    daysSinceLastCredit: 1,
    noSpendOfferable: true,
    spendKnownToday: false,
    today: { status: 'none' },
    saving: false,
    writeFailed: false,
    outcome: null,
    reminderAllowed: false,
};

const outcome = (over: Partial<CatchUpOutcome> = {}): CatchUpOutcome => ({
    kind: 'reviewed_import', savedRows: 3, queuedRows: 0, unresolvedRows: 0, operationId: 'catchup:abc12345',
    factSynced: true, factFailed: false, txnId: null, noSpendDate: null, at: 1, ...over,
});

describe('the sheet shows ONE primary action per state', () => {
    const cases: [string, Partial<CatchUpSheetInputs>, string, string][] = [
        ['default', {}, 'default', 'scan'],
        ['first use', { creditedDayCount: 0, daysSinceLastCredit: null }, 'first_use', 'scan'],
        ['after a gap', { daysSinceLastCredit: 6 }, 'after_gap', 'scan'],
        ['an unsaved review', { draftCount: 4 }, 'draft', 'resume'],
        ['offline', { online: false }, 'offline', 'type'],
        ['scan restricted', { scan: 'restricted', restrictedReason: 'used' }, 'restricted', 'type'],
        ['saving', { saving: true }, 'saving', 'no_spend'],
        ['a failed write', { writeFailed: true }, 'error', 'retry'],
        ['completed', { outcome: outcome() }, 'completed', 'close'],
        ['partial', { outcome: outcome({ unresolvedRows: 2 }) }, 'partial', 'review_remaining'],
    ];
    it.each(cases)('%s', (_name, over, id, primary) => {
        const view = deriveSheetView({ ...base, ...over });
        expect(view.id).toBe(id);
        expect(view.primary.id).toBe(primary);
        // The primary is never repeated among the quiet actions.
        expect(view.secondary).not.toContain(view.primary.id);
    });
});

describe('default / first use', () => {
    it('leads with Scan a screenshot and offers Type a spend, Nothing today and Update balance quietly', () => {
        const view = deriveSheetView(base);
        expect(view.primary.label).toBe('Scan a screenshot');
        expect(view.secondary).toEqual(['type', 'no_spend', 'balance']);
        // "Import a statement" is a named option, not a fourth button.
        expect(view.showStatement).toBe(true);
    });

    it('first use carries the one-line screenshot hint, and nothing demands a bank link or reminder', () => {
        const view = deriveSheetView({ ...base, creditedDayCount: 0, daysSinceLastCredit: null });
        expect(view.note).toBe(CATCHUP_COPY.firstUseHint);
        expect(view.secondary).not.toContain('set_reminder');
    });

    it('offers Nothing today only when no spending is known for the day', () => {
        expect(deriveSheetView({ ...base, noSpendOfferable: false, spendKnownToday: true }).secondary).not.toContain('no_spend');
        const known = deriveSheetView({ ...base, noSpendOfferable: false, spendKnownToday: true });
        expect(known.showAllSpendingAdded).toBe(true);
        // ...and not again once today's no-spend already stands.
        expect(deriveSheetView({ ...base, today: { status: 'no_spend' } }).secondary).not.toContain('no_spend');
    });

    it('after the day already has a check-in the heading says Add more, with the same primary', () => {
        const view = deriveSheetView({ ...base, today: { status: 'checked_in' } });
        expect(view.title).toBe(CATCHUP_COPY.titleAddMore);
        expect(view.primary.id).toBe('scan');
    });
});

describe('after a gap', () => {
    it('says start with today or scan recent spending: no backlog, no punishing copy', () => {
        const view = deriveSheetView({ ...base, daysSinceLastCredit: 9 });
        expect(view.body).toBe('Start with today, or scan recent spending.');
        const copy = JSON.stringify(view).toLowerCase();
        for (const word of ['missed', 'behind', 'lost', 'broke', 'streak', 'backlog', 'overdue']) expect(copy).not.toContain(word);
    });

    it('only after the person has caught up before, and only from three days away', () => {
        expect(isAfterGap(0, null)).toBe(false);
        expect(isAfterGap(3, 2)).toBe(false);
        expect(isAfterGap(3, 3)).toBe(true);
    });

    it('counts whole days between credited days by calendar arithmetic', () => {
        expect(daysSinceLastCredit(['2026-10-30', '2026-11-01'], '2026-11-04')).toBe(3);
        expect(daysSinceLastCredit([], '2026-11-04')).toBeNull();
        // The 25-hour autumn day cannot make yesterday into today.
        expect(daysSinceLastCredit(['2026-10-24'], '2026-10-25')).toBe(1);
    });
});

describe('a draft', () => {
    it('opens at Resume review with the count, and switching method keeps it', () => {
        const view = deriveSheetView({ ...base, draftCount: 3 });
        expect(view.primary.label).toBe('Resume review');
        expect(view.body).toBe(CATCHUP_COPY.draftMany);
        expect(view.note).toBe(CATCHUP_COPY.draftKept);
        expect(view.secondary).toEqual(['scan', 'type', 'discard_draft']);
        // Discarding is an explicit, separate action. Nothing else touches the draft.
        expect(view.secondary.filter((id) => id === 'discard_draft')).toHaveLength(1);
    });

    it('says one expense, not 1 expenses', () => {
        expect(deriveSheetView({ ...base, draftCount: 1 }).body).toBe(CATCHUP_COPY.draftOne);
    });
});

describe('offline', () => {
    it('says scanning needs internet and makes Type a spend the primary action', () => {
        const view = deriveSheetView({ ...base, online: false });
        expect(view.body).toBe('Scanning needs internet.');
        expect(view.primary.id).toBe('type');
        expect(view.secondary).not.toContain('scan');
        // Nothing today saves on this phone, so it stays; Update balance needs the network, so it goes.
        expect(view.secondary).toContain('no_spend');
        expect(view.secondary).not.toContain('balance');
        expect(view.showStatement).toBe(false);
    });
});

describe('scan allowance exhausted or restricted', () => {
    it.each([['used', CATCHUP_COPY.scanUsedUp], ['unavailable', CATCHUP_COPY.scanUnavailable]] as const)(
        '%s: explains the limit, shows the allowed manual path, never offers scanning',
        (reason, line) => {
            const view = deriveSheetView({ ...base, scan: 'restricted', restrictedReason: reason });
            expect(view.body).toContain(line);
            expect(view.body).toContain(CATCHUP_COPY.stillType);
            expect(view.primary.id).toBe('type');
            expect(view.secondary).not.toContain('scan');
            expect(view.showStatement).toBe(false);
        },
    );

    it('while access is still being read the scan primary waits instead of guessing', () => {
        const view = deriveSheetView({ ...base, scan: 'checking' });
        expect(view.primary.id).toBe('scan');
        expect(view.primary.disabled).toBe(true);
    });
});

describe('saving and success', () => {
    it('while a write is in flight there is no success, only a busy, disabled Saving…', () => {
        const view = deriveSheetView({ ...base, saving: true });
        expect(view.id).toBe('saving');
        expect(view.primary).toMatchObject({ label: 'Saving…', busy: true, disabled: true });
        expect(JSON.stringify(view)).not.toMatch(/saved|nothing spent today|up to date/i);
    });

    it('a failed write names what to do and records nothing', () => {
        const view = deriveSheetView({ ...base, writeFailed: true });
        expect(view.id).toBe('error');
        expect(view.body).toContain('Nothing was recorded');
        expect(view.primary.id).toBe('retry');
    });

    it('success exists only with a durable outcome, stated as fact', () => {
        expect(deriveSheetView({ ...base, outcome: null }).id).not.toBe('completed');
        expect(deriveSheetView({ ...base, outcome: outcome({ savedRows: 3 }) }).title).toBe(CATCHUP_COPY.savedMany);
        expect(deriveSheetView({ ...base, outcome: outcome({ savedRows: 1 }) }).title).toBe(CATCHUP_COPY.savedOne);
    });

    it('a saved-on-this-phone result says will sync, never synced', () => {
        const queued = deriveSheetView({ ...base, outcome: outcome({ queuedRows: 3 }) });
        expect(queued.note).toBe(CATCHUP_COPY.onPhone);
        const factOnly = deriveSheetView({ ...base, outcome: outcome({ factSynced: false }) });
        expect(factOnly.note).toBe(CATCHUP_COPY.onPhone);
        expect(deriveSheetView({ ...base, outcome: outcome() }).note).toBeNull();
    });

    it('a failed fact write keeps the expenses saved and says so', () => {
        const view = deriveSheetView({ ...base, outcome: outcome({ factFailed: true }) });
        expect(view.id).toBe('completed');
        expect(view.note).toBe(CATCHUP_COPY.progressNotSaved);
    });

    it('completed offers Undo (no-spend only here) and Add more as quiet actions, with no forced reminder', () => {
        const done = deriveSheetView({ ...base, outcome: outcome({ kind: 'no_spend', savedRows: 0 }) });
        expect(done.title).toBe(CATCHUP_COPY.noSpendDone);
        expect(done.secondary).toEqual(['undo', 'add_more']);
        expect(done.primary.id).toBe('close');
        const batch = deriveSheetView({ ...base, outcome: outcome() });
        expect(batch.secondary).toEqual(['add_more']);
    });

    it('the quiet reminder appears only when nothing else owns attention', () => {
        expect(deriveSheetView({ ...base, outcome: outcome(), reminderAllowed: true }).secondary).toContain('set_reminder');
        expect(deriveSheetView({ ...base, outcome: outcome(), reminderAllowed: false }).secondary).not.toContain('set_reminder');
    });

    it('a duplicate-only review reads Already up to date, not an expense save', () => {
        const view = deriveSheetView({ ...base, outcome: outcome({ kind: 'up_to_date', savedRows: 0 }) });
        expect(view.title).toBe(CATCHUP_COPY.upToDate);
        expect(view.title).not.toMatch(/expense/);
    });
});

describe('a partial save is never "All caught up"', () => {
    it('names the rows left and offers the one action that finishes them', () => {
        const view = deriveSheetView({ ...base, outcome: outcome({ savedRows: 3, unresolvedRows: 2 }) });
        expect(view.id).toBe('partial');
        expect(view.title).toBe(CATCHUP_COPY.partial);
        expect(view.primary.id).toBe('review_remaining');
        const text = JSON.stringify(view).toLowerCase();
        for (const phrase of ['all caught up', 'up to date', 'nothing spent']) expect(text).not.toContain(phrase);
    });
});

describe("Home's catch-up row", () => {
    const row = { enabled: true, ready: true, draftCount: 0, today: { status: 'none' as const }, creditedDayCount: 4, daysSinceLastCredit: 1 };

    it('is absent with the flag off or before the phone has read its state', () => {
        expect(deriveCatchUpRow({ ...row, enabled: false })).toBeNull();
        expect(deriveCatchUpRow({ ...row, ready: false })).toBeNull();
    });

    it.each([
        ['start', {}, 'start'],
        ['a draft', { draftCount: 2 }, 'draft'],
        ['done today', { today: { status: 'checked_in' as const } }, 'done'],
        ['nothing today', { today: { status: 'no_spend' as const } }, 'no_spend'],
        ['queued', { today: { status: 'queued' as const } }, 'queued'],
        ['after a gap', { daysSinceLastCredit: 8 }, 'gap'],
    ])('%s', (_name, over, kind) => {
        expect(deriveCatchUpRow({ ...row, ...over })?.kind).toBe(kind);
    });

    it('never claims the records are complete', () => {
        for (const over of [{}, { today: { status: 'checked_in' as const } }, { today: { status: 'no_spend' as const } }]) {
            const model = deriveCatchUpRow({ ...row, ...over });
            expect(JSON.stringify(model).toLowerCase()).not.toMatch(/all caught up|fully|complete|up to date/);
        }
    });
});
