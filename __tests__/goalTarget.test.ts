/**
 * Goal detail › Edit target: the rules (lib/goalTarget), the write
 * (lib/goals updateGoalTarget) and the copy. The sheet's behaviour is in
 * __tests__/goalTargetSheet.test.tsx.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DeviceEventEmitter } from 'react-native';
import { GOALS_CHANGED_EVENT, updateGoalTarget } from '../lib/goals';
import {
    MAX_GOAL_TARGET,
    initialGoalTargetText,
    isGoalTargetDirty,
    parseGoalTarget,
    previewGoalTarget,
} from '../lib/goalTarget';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { GOAL_TARGET_TRANSLATIONS, GOAL_TARGET_UI_STRINGS } from '../constants/i18n/goalTargetStrings';

const mockSelect = jest.fn();
const mockEq = jest.fn(() => ({ select: mockSelect }));
const mockUpdate = jest.fn((_patch: Record<string, unknown>) => ({ eq: mockEq }));
const mockFrom = jest.fn((_table: string) => ({ update: mockUpdate }));
jest.mock('../lib/supabase', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));
const mockInvalidate = jest.fn();
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (r: string) => mockInvalidate(r) }));

describe('parseGoalTarget', () => {
    it.each([
        ['', 'blank'],
        ['   ', 'blank'],
        ['abc', 'not_a_number'],
        ['0', 'not_positive'],
        ['0.001', 'not_positive'],
        ['-50', 'not_positive'],
        [String(MAX_GOAL_TARGET + 1), 'too_large'],
    ])('refuses %p as %s', (raw, error) => {
        expect(parseGoalTarget(raw, 'GBP')).toEqual({ ok: false, error });
    });

    it('accepts whole, decimal and locale-formatted amounts, rounded to the minor unit', () => {
        expect(parseGoalTarget('650', 'GBP')).toEqual({ ok: true, value: 650 });
        expect(parseGoalTarget('649.999', 'GBP')).toEqual({ ok: true, value: 650 });
        expect(parseGoalTarget('12,50', 'EUR')).toEqual({ ok: true, value: 12.5 });
        expect(parseGoalTarget('1,250.75', 'GBP')).toEqual({ ok: true, value: 1250.75 });
        expect(parseGoalTarget(String(MAX_GOAL_TARGET), 'GBP')).toEqual({ ok: true, value: MAX_GOAL_TARGET });
    });
});

describe('previewGoalTarget', () => {
    it('raising £500 → £650 with £100 saved keeps the £100 and leaves £550 to go', () => {
        expect(previewGoalTarget(100, 500, 650, 'GBP')).toEqual({ saved: 100, remaining: 550, percent: 15, statusChange: null });
    });

    it('lowering to or below what is saved reaches the goal, never touching the balance', () => {
        expect(previewGoalTarget(100, 500, 80, 'GBP')).toEqual({ saved: 100, remaining: 0, percent: 100, statusChange: 'reaches' });
        expect(previewGoalTarget(100, 500, 100, 'GBP').statusChange).toBe('reaches');
    });

    it('raising a reached goal above its saved balance reopens it', () => {
        expect(previewGoalTarget(500, 500, 650, 'GBP')).toEqual({ saved: 500, remaining: 150, percent: 77, statusChange: 'reopens' });
    });

    it('a reached goal lowered further stays reached with no status change', () => {
        expect(previewGoalTarget(500, 500, 400, 'GBP').statusChange).toBeNull();
    });
});

describe('isGoalTargetDirty / initialGoalTargetText', () => {
    it('prefills the saved target without trailing zeros', () => {
        expect(initialGoalTargetText(500)).toBe('500');
        expect(initialGoalTargetText(499.99)).toBe('499.99');
        expect(initialGoalTargetText(0)).toBe('');
    });

    it('treats the same amount, however typed, as no edit', () => {
        expect(isGoalTargetDirty('500', 500, 'GBP')).toBe(false);
        expect(isGoalTargetDirty('500.00', 500, 'GBP')).toBe(false);
        expect(isGoalTargetDirty('', 500, 'GBP')).toBe(false);
        expect(isGoalTargetDirty('650', 500, 'GBP')).toBe(true);
        expect(isGoalTargetDirty('65o', 500, 'GBP')).toBe(true);
    });
});

describe('updateGoalTarget', () => {
    let changed: jest.Mock;
    let sub: { remove: () => void };
    beforeEach(() => {
        jest.clearAllMocks();
        changed = jest.fn();
        sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, changed);
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => sub.remove());

    it('writes ONLY target_amount and returns the database row', async () => {
        mockSelect.mockResolvedValue({ data: [{ id: 'g1', target_amount: '650', current_amount: '100', completed_at: null }], error: null });
        const res = await updateGoalTarget('g1', 650);
        expect(mockFrom).toHaveBeenCalledWith('goals');
        expect(mockUpdate).toHaveBeenCalledWith({ target_amount: 650 });
        expect(mockEq).toHaveBeenCalledWith('id', 'g1');
        expect(res).toEqual({ ok: true, targetAmount: 650, currentAmount: 100, completedAt: null });
        expect(changed).toHaveBeenCalledWith({ goalId: 'g1', reason: 'updated' });
        expect(mockInvalidate).toHaveBeenCalledWith('goal-target');
    });

    it('a write RLS skipped (not the owner) is a failure, not a silent success', async () => {
        mockSelect.mockResolvedValue({ data: [], error: null });
        await expect(updateGoalTarget('g1', 650)).resolves.toEqual({ ok: false, reason: 'not_allowed' });
        expect(changed).not.toHaveBeenCalled();
    });

    it('reports a database or network error as failed', async () => {
        mockSelect.mockResolvedValue({ data: null, error: { message: 'boom' } });
        await expect(updateGoalTarget('g1', 650)).resolves.toEqual({ ok: false, reason: 'failed' });
        mockSelect.mockRejectedValue(new Error('Network request failed'));
        await expect(updateGoalTarget('g1', 650)).resolves.toEqual({ ok: false, reason: 'failed' });
        expect(changed).not.toHaveBeenCalled();
    });

    it('never sends an invalid amount', async () => {
        await expect(updateGoalTarget('g1', 0)).resolves.toEqual({ ok: false, reason: 'failed' });
        await expect(updateGoalTarget('g1', -5)).resolves.toEqual({ ok: false, reason: 'failed' });
        expect(mockUpdate).not.toHaveBeenCalled();
    });
});

describe('Edit target copy', () => {
    const used = ['components/GoalTargetSheet.tsx', 'lib/goalTarget.ts', 'app/(tabs)/goals/[id].tsx']
        .map((f) => readFileSync(join(__dirname, '..', f), 'utf8'))
        .join('\n');

    it('every source string is rendered verbatim somewhere', () => {
        for (const src of GOAL_TARGET_UI_STRINGS) {
            expect({ src, used: used.includes(src) })
                .toEqual({ src, used: true });
        }
    });

    it('is translated into every non-English language with its {slots} kept', () => {
        for (const code of SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en')) {
            const dict = GOAL_TARGET_TRANSLATIONS[code] ?? {};
            for (const src of GOAL_TARGET_UI_STRINGS) {
                const out = dict[src];
                const slots = src.match(/\{\w+\}/g) ?? [];
                expect({ code, src, ok: !!out && out !== src && slots.every((s) => out.includes(s)) })
                    .toEqual({ code, src, ok: true });
            }
        }
    });
});

describe('goal detail wiring', () => {
    const screen = readFileSync(join(__dirname, '..', 'app/(tabs)/goals/[id].tsx'), 'utf8');

    it('both detail screens take completed_at from the save, so the reached banner updates at once', () => {
        // Shared detail keeps completedAt in its own state (loadRetention), which
        // loadDetail never refreshes; personal detail reads goalRow.completed_at.
        const saves = screen.split('<GoalTargetSheet').slice(1).map((s) => s.slice(0, s.indexOf('/>')));
        expect(saves).toHaveLength(2);
        expect(saves.some((s) => s.includes('setCompletedAt(res.completedAt)'))).toBe(true);
        expect(saves.some((s) => s.includes('completed_at: res.completedAt'))).toBe(true);
    });

    it('shows Edit target on a shared goal only to its owner', () => {
        expect(screen).toMatch(/\{callerIsCreator \? \(\s*<EditTargetButton/);
        expect(screen).toMatch(/\{callerIsCreator \? \(\s*<GoalTargetSheet/);
    });
});
