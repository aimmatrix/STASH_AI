/**
 * The hidden Sentry check must work in a release build WITHOUT re-initialising Sentry
 * (a second Sentry.init would replace the scrubbing client in lib/sentry.ts).
 */
const mockCaptureMessage = jest.fn(() => 'evt123');
const mockFlush = jest.fn(async () => true);
const mockSetTag = jest.fn();
const mockSetLevel = jest.fn();
const mockInit = jest.fn();
let mockClient: { getOptions: () => { enabled?: boolean } } | undefined;

jest.mock('@sentry/react-native', () => ({
    init: (...a: unknown[]) => mockInit(...a),
    getClient: () => mockClient,
    withScope: (cb: (s: unknown) => unknown) => cb({ setTag: mockSetTag, setLevel: mockSetLevel }),
    captureMessage: (...a: unknown[]) => (mockCaptureMessage as any)(...a),
    captureException: jest.fn(),
    flush: (...a: unknown[]) => (mockFlush as any)(...a),
}));

import { sendReleaseSentryTest } from '../lib/sentryDebug';

beforeEach(() => jest.clearAllMocks());

describe('sendReleaseSentryTest', () => {
    it('sends one tagged message through the existing client and never calls init', async () => {
        mockClient = { getOptions: () => ({ enabled: true }) };
        const r = await sendReleaseSentryTest();
        expect(r).toMatchObject({ sent: true, eventId: 'evt123' });
        expect(mockSetTag).toHaveBeenCalledWith('debug_verify', 'true');
        expect(mockInit).not.toHaveBeenCalled();
        expect(mockFlush).toHaveBeenCalled();
    });

    it('says so when Sentry is not set up or is disabled', async () => {
        mockClient = undefined;
        expect((await sendReleaseSentryTest()).sent).toBe(false);
        mockClient = { getOptions: () => ({ enabled: false }) };
        const r = await sendReleaseSentryTest();
        expect(r.sent).toBe(false);
        expect(mockCaptureMessage).not.toHaveBeenCalled();
    });

    it('reports an unconfirmed flush as not sent', async () => {
        mockClient = { getOptions: () => ({ enabled: true }) };
        mockFlush.mockResolvedValueOnce(false);
        expect((await sendReleaseSentryTest()).sent).toBe(false);
    });
});
