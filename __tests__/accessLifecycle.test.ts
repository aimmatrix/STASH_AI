/**
 * Seven-day access pilot lifecycle pieces with their own invariants:
 *   - the two local reminders come from the grant's exact timestamps (N01, N05);
 *   - the access recap says only what was recorded (N03, U12);
 *   - the free CSV export cannot carry a spreadsheet formula out of imported text;
 *   - the gate registry falls back to the legacy answer when nothing is registered.
 */
import { accessReminderCopy, daytimeFireAt, planAccessReminders } from '../lib/access/accessNotifications';
import { accessPersonalLine, accessRecapStats, buildAccessRecap } from '../lib/access/accessRecap';
import { csvField, toCsv } from '../lib/access/exportRecords';
import { accessBlocks, accessDoor, openAccessFor, paywallRedirectsToAccess, setAccessGateRegistry } from '../lib/access/accessGateRegistry';

// jest.mock calls below are hoisted above these imports by babel-jest.
jest.mock('expo-notifications', () => ({ SchedulableTriggerInputTypes: { DATE: 'date' } }));
jest.mock('../lib/notificationPermission', () => ({ canDeliver: jest.fn(), getNotificationPermissionState: jest.fn() }));
jest.mock('../lib/notificationService', () => ({ supportsLocalNotifications: jest.fn(() => true) }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('expo-sharing', () => ({}));

const H = 3_600_000;
const START = Date.parse('2026-10-23T12:00:00Z');
const grant = { id: 'g-1', startedAt: START, endsAt: START + 336 * H };

describe('free-Pro reminders (local, from the grant timestamps)', () => {
    test('D16 price notice 3 days before, last day 24 h before, end notice at the end, ids keyed by grant so a re-run replaces (N05)', () => {
        expect(planAccessReminders(grant, START + 8 * 24 * H)).toEqual([
            { kind: 'ending', identifier: 'access_period:g-1:ending', fireAt: grant.endsAt - 72 * H },
            { kind: 'lastday', identifier: 'access_period:g-1:lastday', fireAt: grant.endsAt - 24 * H },
            { kind: 'ended', identifier: 'access_period:g-1:ended', fireAt: grant.endsAt },
        ]);
    });

    test('P7 a first-week note lands on day 7 in waking hours, before the final recap and the price', () => {
        const plans = planAccessReminders(grant, START);
        expect(plans.map(p => p.kind)).toEqual(['recap', 'ending', 'lastday', 'ended']);
        const first = plans[0];
        expect(first.identifier).toBe('access_period:g-1:recap');
        expect(first.fireAt).toBeGreaterThanOrEqual(START + 7 * 24 * H);
        expect(first.fireAt).toBeLessThan(grant.endsAt - 72 * H);
        // A grant too short to hold it before the price has no first-week note.
        const week = { id: 'w', startedAt: START, endsAt: START + 168 * H };
        expect(planAccessReminders(week, START).map(p => p.kind)).toEqual(['ending', 'lastday', 'ended']);
    });

    test('a night-time clock time moves to the morning, a daytime one stays', () => {
        const at = (h: number, day = 10) => new Date(2026, 10, day, h, 30).getTime();
        expect(daytimeFireAt(at(14))).toBe(at(14));
        expect(new Date(daytimeFireAt(at(3))).getHours()).toBe(10);
        expect(new Date(daytimeFireAt(at(3))).getDate()).toBe(10);
        expect(new Date(daytimeFireAt(at(22))).getHours()).toBe(10);
        expect(new Date(daytimeFireAt(at(22))).getDate()).toBe(11);
    });

    test('a time already past is skipped, never sent late in a burst', () => {
        expect(planAccessReminders(grant, grant.endsAt - 2 * H).map(p => p.kind)).toEqual(['ended']);
        expect(planAccessReminders(grant, grant.endsAt + 1)).toEqual([]);
        // Within a minute of the fire time counts as past too.
        expect(planAccessReminders(grant, grant.endsAt - 30_000)).toEqual([]);
    });

    test('P7 the copy names the weekday (and the time on the last day), never a price or a relative word, and says the records stay', () => {
        expect(accessReminderCopy('ending', grant)).toEqual({
            title: expect.stringMatching(/^Your free Stash Pro ends [A-Z][a-z]+day$/),
            body: 'Your records stay either way. See what it costs.',
        });
        expect(accessReminderCopy('lastday', grant)).toEqual({
            title: expect.stringMatching(/^Free Stash Pro ends [A-Z][a-z]+day at \d{2}:\d{2}$/),
            body: 'Your records stay free to view and export.',
        });
        expect(accessReminderCopy('ended', grant)).toEqual({
            title: 'Your free Stash Pro has ended',
            body: 'Nothing was charged. Your records are still here.',
        });
        expect(accessReminderCopy('recap', grant).title).toBe('Your first week with Stash');
        for (const kind of ['recap', 'ending', 'lastday', 'ended'] as const) {
            const { title, body } = accessReminderCopy(kind, grant);
            expect(title.length).toBeLessThanOrEqual(40);
            expect(`${title} ${body}`).not.toMatch(/[£$€]|\d+\.\d\d/);
        }
    });
});

describe('access recap says only what was recorded (N03, U12)', () => {
    const none = { manualExpenses: 0, scannedExpenses: 0, statementRows: 0, billsSetUp: 0, goalsCreated: 0, planSaved: false };

    test('nothing recorded: one calm line, no trend, no saving', () => {
        expect(buildAccessRecap(none)).toEqual({ coverage: 'none', lines: [{ key: 'nothing', template: "You haven't logged anything yet.", vars: {} }], stats: [] });
    });

    test('P6 what you built: up to three tiles, only counts above zero, expenses include imported rows', () => {
        expect(accessRecapStats(none)).toEqual([]);
        expect(accessRecapStats({ ...none, planSaved: true })).toEqual([]);
        expect(accessRecapStats({ ...none, manualExpenses: 2, scannedExpenses: 4, statementRows: 10, billsSetUp: 3, goalsCreated: 1 })).toEqual([
            { key: 'expenses', count: 16, label: 'Expenses saved' },
            { key: 'bills', count: 3, label: 'Bills set up' },
            { key: 'goals', count: 1, label: 'Goals started' },
        ]);
        expect(accessRecapStats({ ...none, billsSetUp: 1 })).toEqual([{ key: 'bills', count: 1, label: 'Bills set up' }]);
        expect(buildAccessRecap({ ...none, billsSetUp: 2 }).stats).toHaveLength(1);
    });

    test('P5 the personal line of the ending-soon banner: counts when there are some, never a zero or a blank', () => {
        expect(accessPersonalLine({ ...none, manualExpenses: 20, scannedExpenses: 3, billsSetUp: 4 })).toBe("You've logged 23 expenses and set up 4 bills.");
        expect(accessPersonalLine({ ...none, manualExpenses: 1, billsSetUp: 1 })).toBe("You've logged 1 expense and set up 1 bill.");
        expect(accessPersonalLine({ ...none, scannedExpenses: 5 })).toBe("You've logged 5 expenses.");
        expect(accessPersonalLine({ ...none, billsSetUp: 2 })).toBe("You've set up 2 bills.");
    });

    // F9: the fallback used to claim bills that might not exist, and said something before the facts were read.
    test('F9 with no bills (or nothing countable) the line is about the plan only; unread facts give no line at all', () => {
        expect(accessPersonalLine(none)).toBe('Your plan is set up.');
        expect(accessPersonalLine({ ...none, planSaved: true })).toBe('Your plan is set up.');
        // Goals and imported rows are not "bills or expenses logged": the honest fallback again.
        expect(accessPersonalLine({ ...none, goalsCreated: 2 })).toBe('Your plan is set up.');
        expect(accessPersonalLine(null)).toBeNull();
        // Whatever it says, it never names a bill that was not set up.
        for (const facts of [none, { ...none, scannedExpenses: 3 }, { ...none, manualExpenses: 1 }]) {
            expect(accessPersonalLine(facts)).not.toMatch(/\bbills?\b/i);
        }
    });

    test('a plan only is setup, not activity', () => {
        expect(buildAccessRecap({ ...none, planSaved: true })).toMatchObject({ coverage: 'setup_only', lines: [{ key: 'plan' }] });
    });

    test('exact counts with singular and plural templates, screenshot share named', () => {
        const r = buildAccessRecap({ ...none, manualExpenses: 2, scannedExpenses: 4, statementRows: 1, billsSetUp: 3, goalsCreated: 1 });
        expect(r.coverage).toBe('some');
        expect(r.lines).toEqual([
            { key: 'expenses', template: 'You logged {count} expenses ({scanned} from screenshots).', vars: { '{count}': '6', '{scanned}': '4' } },
            { key: 'statement', template: 'You imported 1 transaction from a statement.', vars: { '{count}': '1' } },
            { key: 'bills', template: 'You set up {count} bills to plan around.', vars: { '{count}': '3' } },
            { key: 'goals', template: 'You started 1 goal.', vars: { '{count}': '1' } },
        ]);
    });
});

describe('basic CSV export', () => {
    test('formula-looking imported text is neutralised; real negative amounts stay numbers', () => {
        expect(csvField('=HYPERLINK("http://x","y")')).toBe('"\'=HYPERLINK(""http://x"",""y"")"');
        expect(csvField('+44 shop')).toBe("'+44 shop");
        expect(csvField('@cmd')).toBe("'@cmd");
        expect(csvField(-12.5)).toBe('-12.5');
        expect(csvField('-12.50')).toBe('-12.50');
        expect(csvField(null)).toBe('');
    });

    test('RFC 4180 quoting and a header row', () => {
        const csv = toCsv([{ created_at: '2026-10-23T10:00:00Z', type: 'expense', amount: -3.2, currency_code: 'GBP',
            category: 'Food', merchant: 'Café, "Deli"', description: 'line1\nline2', source: 'manual' }]);
        expect(csv).toBe('Date,Type,Amount,Currency,Category,Merchant,Description,Source\r\n'
            + '2026-10-23T10:00:00Z,expense,-3.2,GBP,Food,"Café, ""Deli""","line1\nline2",manual\r\n');
    });
});

describe('gate registry (plain modules read the pilot decision)', () => {
    afterEach(() => setAccessGateRegistry(null));

    test('nothing registered (pilot off, tests, before mount): legacy answers', () => {
        expect(accessDoor('coreWrite')).toBe('allow');
        expect(accessBlocks('premium')).toBe(false);
        expect(paywallRedirectsToAccess()).toBe(false);
        expect(() => openAccessFor('x')).not.toThrow();
    });

    test('only start / subscribe block; wait does not (legacy-safe while state loads)', () => {
        const open = jest.fn();
        setAccessGateRegistry({ door: k => (k === 'coreWrite' ? 'wait' : 'subscribe'), redirectsPaywall: () => true, openFor: open });
        expect(accessBlocks('coreWrite')).toBe(false);
        expect(accessBlocks('premium')).toBe(true);
        expect(paywallRedirectsToAccess()).toBe(true);
        openAccessFor('atlas');
        expect(open).toHaveBeenCalledWith('atlas');
    });

    test('a throwing resolver falls back to allow / no redirect', () => {
        setAccessGateRegistry({ door: () => { throw new Error('x'); }, redirectsPaywall: () => { throw new Error('x'); }, openFor: () => { throw new Error('x'); } });
        expect(accessDoor('premium')).toBe('allow');
        expect(paywallRedirectsToAccess()).toBe(false);
        expect(() => openAccessFor('x')).not.toThrow();
    });
});
