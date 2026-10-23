/**
 * Seven-day access pilot lifecycle pieces with their own invariants:
 *   - the two local reminders come from the grant's exact timestamps (N01, N05);
 *   - the access recap says only what was recorded (N03, U12);
 *   - the free CSV export cannot carry a spreadsheet formula out of imported text;
 *   - the gate registry falls back to the legacy answer when nothing is registered.
 */
import { planAccessReminders } from '../lib/access/accessNotifications';
import { buildAccessRecap } from '../lib/access/accessRecap';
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
    test('D16 price notice 3 days before, N01 recap 24 h before the exact end, end notice at the end, ids keyed by grant so a re-run replaces (N05)', () => {
        expect(planAccessReminders(grant, START)).toEqual([
            { kind: 'ending', identifier: 'access_period:g-1:ending', fireAt: grant.endsAt - 72 * H },
            { kind: 'recap', identifier: 'access_period:g-1:recap', fireAt: grant.endsAt - 24 * H },
            { kind: 'ended', identifier: 'access_period:g-1:ended', fireAt: grant.endsAt },
        ]);
    });

    test('a time already past is skipped, never sent late in a burst', () => {
        expect(planAccessReminders(grant, grant.endsAt - 2 * H).map(p => p.kind)).toEqual(['ended']);
        expect(planAccessReminders(grant, grant.endsAt + 1)).toEqual([]);
        // Within a minute of the fire time counts as past too.
        expect(planAccessReminders(grant, grant.endsAt - 30_000)).toEqual([]);
    });
});

describe('access recap says only what was recorded (N03, U12)', () => {
    const none = { manualExpenses: 0, scannedExpenses: 0, statementRows: 0, billsSetUp: 0, goalsCreated: 0, planSaved: false };

    test('nothing recorded: one calm line, no trend, no saving', () => {
        expect(buildAccessRecap(none)).toEqual({ coverage: 'none', lines: [{ key: 'nothing', template: "You haven't logged anything yet.", vars: {} }] });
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
