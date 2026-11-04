/**
 * "Nothing spent today" does not outlive real spending: spending from another source (Siri, another device, the bank)
 * wins on display, ends the claim for real, and never earns credit by itself.
 */
import React from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { declaredNoSpendDates, todayState } from '../lib/catchUp/derive';
import type { LocalFact } from '../lib/catchUp/types';
import { getKnownSpendDates, setKnownSpendDates, useKnownSpendDates } from '../lib/catchUpKnownSpend';

const TODAY = '2026-11-04';
const fact = (over: Partial<LocalFact> = {}): LocalFact => ({
    operation_id: 'catchup:00000000-0000-4000-8000-000000000001', user_id: 'u1', kind: 'no_spend', local_day: TODAY, time_zone: 'Europe/London',
    no_spend_date: TODAY, scope: { v: 1, all_tracked: true }, linked_operation_id: null, captured_at: '2026-11-04T09:00:00.000Z',
    undone_at: null, superseded_at: null, sync: 'synced', ...over,
});

describe('todayState / declaredNoSpendDates with known spending', () => {
    it('a synced claim stands when no spending is known', () => {
        expect(todayState([fact()], TODAY)).toMatchObject({ status: 'no_spend', noSpendSuperseded: false });
        expect(declaredNoSpendDates([fact()])).toEqual([TODAY]);
    });

    it('spending that landed from elsewhere wins on display: the day keeps its credit, the claim is gone', () => {
        const known = new Set([TODAY]);
        expect(todayState([fact()], TODAY, known)).toMatchObject({ status: 'checked_in', kind: 'no_spend', noSpendSuperseded: true });
        expect(declaredNoSpendDates([fact()], known)).toEqual([]);
    });

    it('spending on another day does not touch today\'s claim', () => {
        expect(todayState([fact()], TODAY, new Set(['2026-11-03']))).toMatchObject({ status: 'no_spend' });
    });

    it('a claim that exists only on this phone is marked superseded too, not shown as standing', () => {
        expect(todayState([fact({ sync: 'pending' })], TODAY, new Set([TODAY]))).toMatchObject({ status: 'queued', noSpendSuperseded: true });
    });

    it('known spending alone never creates a credit', () => {
        expect(todayState([], TODAY, new Set([TODAY]))).toMatchObject({ status: 'none' });
    });
});

describe('the known-spend store', () => {
    beforeEach(() => { setKnownSpendDates(null, []); });

    it('is keyed by account: another login never sees the previous account\'s days', () => {
        setKnownSpendDates('u1', [TODAY]);
        expect(getKnownSpendDates('u1')?.has(TODAY)).toBe(true);
        expect(getKnownSpendDates('u2')).toBeUndefined();
        expect(getKnownSpendDates(null)).toBeUndefined();
    });

    it('keeps a stable reference when nothing changed, so consumers do not recompute', () => {
        setKnownSpendDates('u1', [TODAY, '2026-11-03']);
        const first = getKnownSpendDates('u1');
        expect(setKnownSpendDates('u1', ['2026-11-03', TODAY])).toBe(false);
        expect(getKnownSpendDates('u1')).toBe(first);
        expect(setKnownSpendDates('u1', [TODAY])).toBe(true);
    });

    it('the hook follows changes', () => {
        const { result } = renderHook(() => useKnownSpendDates('u1'));
        expect(result.current).toBeUndefined();
        act(() => { setKnownSpendDates('u1', [TODAY]); });
        expect(result.current?.has(TODAY)).toBe(true);
        act(() => { setKnownSpendDates(null, []); });
        expect(result.current).toBeUndefined();
    });
});

describe('Home publishes day keys only, behind the flag', () => {
    it('is wired from the expense feed and cleared on unmount', () => {
        const home = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
        expect(home).toMatch(/if \(!isCatchUpPilotEnabled\(\)\) return;\s*setKnownSpendDates\(catchUpSpendUserId, catchUpSpendUserId \? spendDayKeys\(knownSpendRows \?\? \[\]\) : \[\]\);/);
        expect(home).toMatch(/useEffect\(\(\) => \(\) => \{ setKnownSpendDates\(null, \[\]\); \}, \[\]\);/);
    });
});

describe('CatchUpHomeController ends the claim for real', () => {
    let mockHome: unknown;
    jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => true }));
    jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHome: () => mockHome, publishCatchUpHome: jest.fn() }));
    jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
    jest.mock('../lib/catchUpTelemetry', () => ({ trackCatchUpQueueDrained: jest.fn() }));

    const home = (over: Record<string, unknown>, supersede: jest.Mock, record: jest.Mock) => ({
        userId: 'u1',
        status: {
            enabled: true, ready: true, today: { status: 'none' }, week: {}, creditedDayCount: 1, declaredNoSpendDates: [], endedBySpendingDates: [],
            pendingCount: 0, recordCatchUp: record, undoCatchUp: jest.fn(), supersedeNoSpendForDate: supersede, refresh: jest.fn(), ...over,
        },
        daysSinceLastCredit: 0, draftCount: 0, session: null, todayKey: TODAY,
    });

    it('calls supersedeNoSpendForDate once per overridden date, records nothing, and skips an unready or signed-out state', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { CatchUpHomeController } = require('../components/catchUp/CatchUpHomeController');
        const supersede = jest.fn(async () => ({ ok: true, affectedLocally: 1 }));
        const record = jest.fn();
        mockHome = home({ ready: false, endedBySpendingDates: [TODAY] }, supersede, record);
        const ui = render(<CatchUpHomeController />);
        expect(supersede).not.toHaveBeenCalled(); // not ready: never act on a state that is still loading
        mockHome = home({ endedBySpendingDates: [TODAY] }, supersede, record);
        ui.rerender(<CatchUpHomeController />);
        expect(supersede).toHaveBeenCalledTimes(1);
        expect(supersede).toHaveBeenCalledWith(TODAY);
        mockHome = home({ endedBySpendingDates: [TODAY] }, supersede, record);
        ui.rerender(<CatchUpHomeController />);
        expect(supersede).toHaveBeenCalledTimes(1); // once per date
        mockHome = home({ endedBySpendingDates: [TODAY, '2026-11-03'] }, supersede, record);
        ui.rerender(<CatchUpHomeController />);
        expect(supersede).toHaveBeenCalledTimes(2);
        expect(record).not.toHaveBeenCalled(); // spending from any source never earns credit by itself
    });
});
