/**
 * The catch-up journey's calls through the REAL typed helpers: every event the adapter produces is valid against the
 * canonical catalogue (no policy violation), carries only approved keys, and a full journey (offer, method, offline
 * completion, later confirmation, undo) produces exactly one of each event.
 */
process.env.TZ = 'Europe/London';

import { validateCanonical } from '../lib/analyticsCatalogue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import {
    resetCatchUpTelemetryForTests,
    trackCatchUpComplete,
    trackCatchUpMethod,
    trackCatchUpQueueDrained,
    trackCatchUpReminderTap,
    trackCatchUpReminderTurnedOff,
    trackCatchUpShown,
    trackCatchUpSummaryViewed,
    trackCatchUpUndo,
} from '../lib/catchUpTelemetry';

const mockSent: { event: string; props: Record<string, unknown> }[] = [];
jest.mock('../lib/analytics', () => ({
    track: (event: string, props?: Record<string, unknown>) => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const checked = require('../lib/analyticsCatalogue').validateCanonical(event, props);
        mockSent.push({ event, props: checked.props });
    },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('../lib/catchUpPilotFlag', () => ({ catchUpPilotOn: () => true }));
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: jest.fn(async () => ({ enabled: true, hour: 20, minute: 30, cadence: 'daily' })) }));
const mockFacts: { list: { operation_id: string; undone_at: string | null; sync: string }[] } = { list: [] };
jest.mock('../lib/catchUp/storage', () => ({ loadState: jest.fn(async () => ({ facts: mockFacts.list })) }));

const OP = 'catchup:7c1c7c1c-7c1c-4c1c-8c1c-7c1c7c1c7c1c';
const flush = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); };
const sent = (event: string) => mockSent.filter(e => e.event === event).map(e => e.props);

beforeEach(() => {
    mockSent.length = 0;
    mockFacts.list = [];
    resetPolicyViolations();
    resetCatchUpTelemetryForTests();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../lib/catchUpAnalytics').__resetCatchUpAnalyticsForTests();
});

it('a whole offline journey sends one of each event, all valid, with one catchup_id and no free text', async () => {
    trackCatchUpShown({ userId: 'u1', operationId: OP, surface: 'reminder', hasDraft: false });
    trackCatchUpMethod({ operationId: OP, method: 'scan' });
    trackCatchUpComplete({ userId: 'u1', kind: 'reviewed_import', savedRows: 7, unresolvedRows: 0, synced: false, operationId: OP });
    trackCatchUpSummaryViewed({ operationId: OP, afterCompletion: true });
    await flush();
    // The server confirms it later: the stored fact is now synced.
    mockFacts.list = [{ operation_id: OP, undone_at: null, sync: 'synced' }];
    trackCatchUpQueueDrained('u1');
    await flush();
    trackCatchUpUndo({ operationId: OP });
    await flush();

    const [shown] = sent('catchup_shown');
    const [method] = sent('catchup_method_selected');
    const [done] = sent('catchup_completed');
    const [synced] = sent('catchup_synced');
    const [undone] = sent('catchup_undone');
    const [summary] = sent('catchup_summary_viewed');
    expect([shown, method, done, synced, undone, summary].every(Boolean)).toBe(true);

    expect(shown).toMatchObject({ surface: 'reminder', first_use: true, cadence: 'daily', has_draft: false });
    expect(method).toMatchObject({ catchup_method: 'scan', first_use: true });
    expect(done).toMatchObject({
        operation_id: '7c1c7c1c-7c1c-4c1c-8c1c-7c1c7c1c7c1c', kind: 'reviewed_import', catchup_method: 'scan',
        persistence: 'local_queued', first_completion: true, cadence: 'daily', items_saved_band: '6-20',
    });
    expect(synced).toMatchObject({ operation_id: done.operation_id, kind: 'reviewed_import', catchup_id: done.catchup_id });
    expect(undone).toMatchObject({ operation_id: done.operation_id, persistence: 'server_confirmed', catchup_id: done.catchup_id });
    expect(summary).toMatchObject({ after_completion: true, catchup_id: done.catchup_id });
    expect(new Set([shown.catchup_id, method.catchup_id, done.catchup_id]).size).toBe(1);
    expect(getPolicyViolations()).toEqual([]);

    // Only approved keys on every event: no amount, merchant, date, bank or text.
    const FORBIDDEN = /amount|merchant|name|date|text|note|bank|account|screenshot|balance|price|currency|email|title|label/i;
    for (const e of mockSent) for (const key of Object.keys(e.props)) expect(key).not.toMatch(FORBIDDEN);
});

it('a repeat of anything sends nothing more (retries count once)', async () => {
    for (let i = 0; i < 3; i += 1) {
        trackCatchUpShown({ userId: 'u1', operationId: OP, surface: 'home' });
        trackCatchUpMethod({ operationId: OP, method: 'type' });
        trackCatchUpComplete({ userId: 'u1', kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: true, operationId: OP });
        trackCatchUpUndo({ operationId: OP });
        await flush();
    }
    for (const name of ['catchup_shown', 'catchup_method_selected', 'catchup_completed', 'catchup_undone']) expect(sent(name)).toHaveLength(1);
    expect(sent('catchup_method_selected')[0]).toMatchObject({ catchup_method: 'manual' });
});

it('the reminder tap and the notice turn-off are valid events', () => {
    trackCatchUpReminderTap('weekly');
    trackCatchUpReminderTurnedOff('daily');
    expect(sent('catchup_reminder_response')).toEqual([{ cadence: 'weekly', response: 'tapped' }]);
    expect(sent('catchup_reminder_scheduled')).toEqual([{ cadence: 'off', outcome: 'cancelled', source: 'migration', previous_cadence: 'daily' }]);
    expect(getPolicyViolations()).toEqual([]);
    expect(validateCanonical('catchup_reminder_response', { cadence: 'weekly', response: 'tapped' }).edits).toBe(0);
});
