/**
 * components/catchUp/CatchUpHomeController.tsx -> catchup_synced: the controller watches the foundation's pending count
 * from OUTSIDE lib/catchUp/** and tells the analytics adapter when the queue has emptied. Only a fall from "something
 * waiting" to zero counts; a start at zero, a rise or an account switch does not.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockFlag }));
type Home = import('../hooks/useCatchUpHome').CatchUpHome;
let mockHome: Home;
jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHome: () => mockHome, publishCatchUpHome: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
const mockDrained = jest.fn();
jest.mock('../lib/catchUpTelemetry', () => ({ trackCatchUpQueueDrained: (...a: unknown[]) => mockDrained(...a) }));

import { CatchUpHomeController } from '../components/catchUp/CatchUpHomeController';

const homeOf = (userId: string | null, pendingCount: number): Home => ({
    userId,
    status: {
        enabled: true, ready: true, today: { status: 'none' }, week: {} as never, creditedDayCount: 0, declaredNoSpendDates: [], endedBySpendingDates: [], pendingCount,
        recordCatchUp: jest.fn(), undoCatchUp: jest.fn(), supersedeNoSpendForDate: jest.fn(), refresh: jest.fn(),
    } as unknown as Home['status'],
    daysSinceLastCredit: null, draftCount: 0, session: null, todayKey: '2026-11-04',
});

beforeEach(() => { mockFlag = true; mockDrained.mockReset(); });

it('reports the drain once, when the pending count falls from waiting to zero', () => {
    mockHome = homeOf('u1', 0);
    const ui = render(<CatchUpHomeController />);
    expect(mockDrained).not.toHaveBeenCalled(); // starting at zero is not a drain
    mockHome = homeOf('u1', 2); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).not.toHaveBeenCalled(); // rising is not
    mockHome = homeOf('u1', 1); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).not.toHaveBeenCalled(); // still waiting
    mockHome = homeOf('u1', 0); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).toHaveBeenCalledTimes(1);
    expect(mockDrained).toHaveBeenCalledWith('u1');
    mockHome = homeOf('u1', 0); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).toHaveBeenCalledTimes(1);
});

it('a different login whose count is zero is not a drain for the previous account', () => {
    mockHome = homeOf('u1', 3);
    const ui = render(<CatchUpHomeController />);
    mockHome = homeOf('u2', 0); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).not.toHaveBeenCalled();
    // And u2's own queue emptying later is reported for u2.
    mockHome = homeOf('u2', 1); ui.rerender(<CatchUpHomeController />);
    mockHome = homeOf('u2', 0); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).toHaveBeenCalledWith('u2');
});

it('signed out or flag off: nothing', () => {
    mockHome = homeOf(null, 2);
    const ui = render(<CatchUpHomeController />);
    mockHome = homeOf(null, 0); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).not.toHaveBeenCalled();
    mockFlag = false;
    mockHome = homeOf('u1', 2); ui.rerender(<CatchUpHomeController />);
    mockHome = homeOf('u1', 0); ui.rerender(<CatchUpHomeController />);
    expect(mockDrained).not.toHaveBeenCalled();
});
