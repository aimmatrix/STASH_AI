/**
 * Home's catch-up wiring that is decided by pure rules: which scheduling outcome becomes which first-use answer (an Off
 * pick is Off, never a permission denial), and when the one-time purpose notice may draw (it yields to every other
 * first-session prompt and never with the flag off). Plus a source check that Home mounts it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { catchUpNoticeAllowed, catchUpRowAllowed, type CatchUpNoticeGate } from '../lib/homeNextStep';
import { reminderAnswerForOutcome } from '../lib/plan/firstUseReminder';

jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
jest.mock('../lib/loggingReminder', () => ({}));
jest.mock('../lib/notificationPermission', () => ({}));
jest.mock('../lib/notificationPrePromptState', () => ({}));

describe('reminderAnswerForOutcome', () => {
    it('stores each scheduling outcome as what it was', () => {
        expect(reminderAnswerForOutcome('set')).toBe('set');
        expect(reminderAnswerForOutcome('off')).toBe('off');
        expect(reminderAnswerForOutcome('denied')).toBe('denied');
    });

    it('a failure to schedule leaves the question open', () => {
        expect(reminderAnswerForOutcome('failed')).toBeNull();
    });
});

describe('catchUpNoticeAllowed', () => {
    const open: CatchUpNoticeGate = {
        enabled: true, focusedHome: true, editMode: false, unavailableOnly: false, slotWinner: null,
        firstUseOwners: [false, false], holdUpsells: false, promptOpen: false,
    };

    it('draws on a quiet Home', () => {
        expect(catchUpNoticeAllowed(open)).toBe(true);
    });

    it('never with the flag off', () => {
        expect(catchUpNoticeAllowed({ ...open, enabled: false })).toBe(false);
    });

    it.each<[string, Partial<CatchUpNoticeGate>]>([
        ['the first-money-action card owns the screen', { firstUseOwners: [true, false] }],
        ['the scan-first card owns the screen', { firstUseOwners: [false, true] }],
        ['a first-use read is still pending', { firstUseOwners: ['unknown', false] }],
        ['any next-step card won the slot', { slotWinner: 'plan_check' }],
        ['the access arrival holds other messages back', { holdUpsells: true }],
        ['the reminder sheet or the notification ask is open', { promptOpen: true }],
        ['Home is being edited', { editMode: true }],
        ['Home is not in front', { focusedHome: false }],
        ['only errors and money risks may show', { unavailableOnly: true }],
    ])('yields when %s', (_name, over) => {
        expect(catchUpNoticeAllowed({ ...open, ...over })).toBe(false);
    });

    it('is never looser than the row it sits above', () => {
        for (const slotWinner of [null, 'plan_check', 'scan_first', 'first_money_action'] as const) {
            const gate = { ...open, slotWinner };
            if (catchUpNoticeAllowed(gate)) expect(catchUpRowAllowed(gate)).toBe(true);
        }
    });
});

describe('Home mounts the notice', () => {
    const home = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');

    it('behind the gate, directly above the quiet row, and maps the reminder outcome through the shared rule', () => {
        expect(home).toMatch(/catchUpNoticeAllowed\(\{[\s\S]*?\}\) \? <CatchUpReminderChangeNotice \/> : null\}\s*<CatchUpHomeRow/);
        expect(home).toContain('reminderAnswerForOutcome(outcome)');
        expect(home).not.toMatch(/outcome === 'set' \? 'set' : 'denied'/);
    });
});
