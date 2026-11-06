/**
 * A tapped catch-up reminder to an open sheet, through the real pieces: the tap handler (lib/notificationTap.ts), the one
 * route target (lib/catchUpDeepLink.ts) that app/_layout.tsx navigates to, Home's hook (hooks/useCatchUpDeepLink.ts) and
 * the visit it opens (lib/catchUpSession.ts). Pins that the two ends agree on the param, that a tap is handled once (cold
 * start included), that a tap that lands before the state is read is not lost, and that nothing opens with the flag off.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react-native';
import { CATCHUP_FALLBACK_URL, CATCHUP_ROUTE_PARAM, catchUpRouteTarget } from '../lib/catchUpDeepLink';
import { createResponseHandler, type TapDeps } from '../lib/notificationTap';
import { getCatchUpSession, resetCatchUpSessionForTests } from '../lib/catchUpSession';

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockFlag }));
let mockParams: Record<string, string | undefined> = {};
const mockSetParams = jest.fn((next: Record<string, string | undefined>) => { mockParams = { ...mockParams, ...next }; });
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ setParams: mockSetParams }) }));
let mockHome: unknown = null;
jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHomeSnapshot: () => mockHome }));

import { useCatchUpDeepLink } from '../hooks/useCatchUpDeepLink';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const ready = { userId: U, status: { enabled: true, ready: true } };
const notReady = { userId: U, status: { enabled: true, ready: false } };
const flush = () => new Promise(resolve => setImmediate(resolve));
const tap = (identifier: string, date: number) => ({
    notification: { date, request: { identifier, content: { data: { action: 'catch_up', v: 4, cadence: 'daily' } } } },
});

/** app/_layout.tsx's openCatchUpEntry, minus the router: it navigates to the shared target (the source check below pins that). */
function layoutDeps(onTap: jest.Mock): TapDeps {
    return {
        getUserId: () => U,
        isAuthPending: () => false,
        openLog: jest.fn(async () => 'check_in'),
        openCatchUp: jest.fn(async (info?: { cadence?: unknown }) => {
            onTap(info);
            const target = catchUpRouteTarget();
            mockParams = { ...mockParams, ...target.params }; // router.navigate({ pathname, params })
            return 'catch_up';
        }),
        openQuickAdd: jest.fn(),
        markWeeklyRecap: jest.fn(),
        openReview: jest.fn(),
        hourlyPrompt: jest.fn(),
        typed: jest.fn(),
        clearLast: jest.fn(),
        track: jest.fn(),
    };
}

beforeEach(() => {
    mockFlag = true; mockParams = {}; mockHome = ready; mockSetParams.mockClear(); resetCatchUpSessionForTests();
});

describe('the two ends agree', () => {
    it('the layout navigates to the same target Home reads, and the fallback URL carries the same param', () => {
        expect(catchUpRouteTarget()).toEqual({ pathname: '/(tabs)', params: { [CATCHUP_ROUTE_PARAM]: '1' } });
        expect(CATCHUP_ROUTE_PARAM).toBe('catchUp');
        expect(CATCHUP_FALLBACK_URL).toBe('stashai:///(tabs)?catchUp=1');
        const layout = readFileSync(join(__dirname, '..', 'app/_layout.tsx'), 'utf8');
        expect(layout).toContain('router.navigate(catchUpRouteTarget()');
        expect(layout).toContain('Linking.openURL(CATCHUP_FALLBACK_URL)');
        expect(layout).not.toMatch(/params:\s*\{\s*catchUp:/);
    });

    it('Home mounts the hook and the layout mounts the reminder sync and the controller', () => {
        const home = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
        expect(home).toMatch(/useCatchUpDeepLink\(user\?\.id\)/);
        const layout = readFileSync(join(__dirname, '..', 'app/_layout.tsx'), 'utf8');
        expect(layout).toMatch(/useCatchUpReminderSync\(\);/);
        expect(layout).toContain('<CatchUpHomeController />');
    });
});

describe('a tapped reminder opens the sheet', () => {
    it('cold start: handled once even when the launch tap arrives through both the pickup and the listener', async () => {
        const onTap = jest.fn();
        const handler = createResponseHandler(layoutDeps(onTap));
        const response = tap(`daily-log:${U}:2026-11-04`, 1000);
        handler.handle(response, true);   // cold-start pickup
        handler.handle(response, false);  // the same tap through the listener
        await flush();
        expect(onTap).toHaveBeenCalledTimes(1);
        expect(onTap).toHaveBeenCalledWith({ cadence: 'daily' });

        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        rerender({});
        rerender({});
        expect(getCatchUpSession(U)).toMatchObject({ open: true, surface: 'reminder' });
        expect(mockSetParams).toHaveBeenCalledTimes(1);
        expect(mockSetParams).toHaveBeenCalledWith({ [CATCHUP_ROUTE_PARAM]: undefined });
    });

    it('a tap that lands before the account state is read is kept, and opens the sheet once it is ready', async () => {
        mockHome = notReady;
        const handler = createResponseHandler(layoutDeps(jest.fn()));
        handler.handle(tap(`daily-log:${U}:2026-11-04`, 2000), true);
        await flush();
        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        expect(getCatchUpSession(U)).toBeNull();
        mockHome = ready;
        rerender({});
        expect(getCatchUpSession(U)?.open).toBe(true);
        expect(mockSetParams).toHaveBeenCalledTimes(1);
    });

    it('a second, later tap (warm, while already on Home) opens the sheet again', async () => {
        const handler = createResponseHandler(layoutDeps(jest.fn()));
        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        handler.handle(tap(`daily-log:${U}:2026-11-04`, 3000), false);
        await flush();
        rerender({});
        expect(getCatchUpSession(U)?.open).toBe(true);
        rerender({}); // the router applies the cleared param, which re-arms the gate
        // The person closes the sheet; the next day's reminder is tapped.
        act(() => { resetCatchUpSessionForTests(); });
        handler.handle(tap(`daily-log:${U}:2026-11-05`, 4000), false);
        await flush();
        rerender({});
        expect(getCatchUpSession(U)?.open).toBe(true);
        expect(mockSetParams).toHaveBeenCalledTimes(2);
    });

    it('another account\'s reminder opens nothing', async () => {
        const onTap = jest.fn();
        const handler = createResponseHandler(layoutDeps(onTap));
        handler.handle(tap('daily-log:someone-else:2026-11-04', 5000), false);
        await flush();
        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        rerender({});
        expect(onTap).not.toHaveBeenCalled();
        expect(getCatchUpSession(U)).toBeNull();
    });

    it('flag off: the param is ignored and nothing opens', async () => {
        mockFlag = false;
        const handler = createResponseHandler(layoutDeps(jest.fn()));
        handler.handle(tap(`daily-log:${U}:2026-11-04`, 6000), false);
        await flush();
        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        rerender({});
        expect(getCatchUpSession(U)).toBeNull();
        expect(mockSetParams).not.toHaveBeenCalled();
    });
});
