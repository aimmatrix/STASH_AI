/**
 * __tests__/useScanAccessPilot.test.tsx
 *
 * The free-scan story for a member of the 14-day free-Pro pilot
 * (hooks/useScanAccess.ts; P8, GAP P-G05):
 *   - during the free days scanning is included: no count, no label, no gift;
 *   - once they have ended (or before they start) and the server enforces, a scan
 *     needs Stash Pro: canScan is false and NO free-scan count is offered, so no
 *     screen promises a scan the server would refuse;
 *   - with enforcement off the legacy rules still apply, but the "3 free scans"
 *     gift is never announced to a pilot member;
 *   - an account outside the pilot is untouched.
 */
import { renderHook, waitFor } from '@testing-library/react-native';

let mockViewerIsPro = false;
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', is_anonymous: false } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: mockViewerIsPro, proStatusLoading: false }) }));
let mockPilot: { enabled: boolean; phase: string; premium: 'allow' | 'start' | 'subscribe' | 'wait' } = { enabled: false, phase: 'not_in_pilot', premium: 'allow' };
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({ enabled: mockPilot.enabled, phase: mockPilot.phase, capabilities: { coreWrite: 'allow', premium: mockPilot.premium, preserved: 'allow' } }),
}));
// The server still says "3 of 3 free scans left" for a member: it is untouched during the free days.
jest.mock('../lib/scanAllowance', () => ({
    readCachedScanAllowance: async () => ({ remaining: 3, cap: 3 }),
    readLiveScanAllowance: async () => ({ allowance: { remaining: 3, cap: 3 }, live: true }),
    applyServerScanAllowance: async () => {},
}));

jest.mock('../lib/featureNudges', () => ({
    SCAN_ANNOUNCEMENT_NUDGE_KEY: 'scan_allowance_3_v1',
    readNudgeSeen: jest.fn(),
    markNudgeSeenChecked: jest.fn(),
}));

import { useScanAccess } from '../hooks/useScanAccess';
import { scanAnnouncementFor } from '../lib/scanGiftPopup';

beforeEach(() => {
    mockViewerIsPro = false;
    mockPilot = { enabled: false, phase: 'not_in_pilot', premium: 'allow' };
});

describe('during the free days', () => {
    it.each(['active', 'ending_soon'])('%s: scanning is included, with no count and no gift', async phase => {
        mockPilot = { enabled: true, phase, premium: 'allow' };
        const { result } = renderHook(() => useScanAccess());
        expect(result.current).toMatchObject({ loading: false, isPro: true, canScan: true, freeLeft: null, cap: null, fromServer: false, pilotMember: true });
        expect(scanAnnouncementFor(result.current, 'not_acked')).toBeNull();
    });
});

describe('after the free days (or before they start), under enforcement', () => {
    it.each([['expired', 'subscribe'], ['not_started', 'start']] as const)('%s: no scan, no free-scan count, no gift', async (phase, premium) => {
        mockPilot = { enabled: true, phase, premium };
        const { result } = renderHook(() => useScanAccess());
        expect(result.current).toMatchObject({ loading: false, isPro: false, canScan: false, freeLeft: null, cap: null, pilotMember: true });
        expect(scanAnnouncementFor(result.current, 'not_acked')).toBeNull();
    });
});

describe('with enforcement off (a soft pilot, the operator\'s pause)', () => {
    it('legacy rules apply, but the gift is never announced to a pilot member', async () => {
        mockPilot = { enabled: true, phase: 'expired', premium: 'allow' };
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.fromServer).toBe(true));
        expect(result.current).toMatchObject({ canScan: true, freeLeft: 3, cap: 3, pilotMember: true });
        expect(scanAnnouncementFor(result.current, 'not_acked')).toBeNull();
    });
});

describe('outside the pilot', () => {
    it.each([['pilot off', { enabled: false, phase: 'not_in_pilot' }], ['not in the pilot', { enabled: true, phase: 'not_in_pilot' }], ['eligible, not started yet', { enabled: true, phase: 'eligible' }]])(
        '%s: the free-scan count and the gift are as they were', async (_name, pilot) => {
            mockPilot = { ...pilot, premium: 'allow' };
            const { result } = renderHook(() => useScanAccess());
            await waitFor(() => expect(result.current.fromServer).toBe(true));
            expect(result.current).toMatchObject({ canScan: true, freeLeft: 3, cap: 3, pilotMember: false });
            expect(scanAnnouncementFor(result.current, 'not_acked')).toEqual({ variant: 'unlocked', remaining: 3, cap: 3 });
        },
    );
});
