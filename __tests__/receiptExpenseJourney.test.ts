/**
 * Receipt into Quick Expense (hooks/useReceiptExpense.ts), analytics schema 2
 * (final_design.md §A.2, expense_contract.md §1.3, package E2): every receipt
 * attempt is one `expense_capture_result` on the journey the caller passes,
 * input method `receipt_scan`:
 *   - the Pro gate (blocked pro_required), Cancel on the method choice,
 *     a denied permission, a cancelled picker;
 *   - a read: rows, with foreign_currency and the receipt day's delay bucket
 *     (never the date), plus the legacy `expense_receipt_scanned` + journey_id;
 *   - a failed read: the closed error code only (never the message).
 * Alerts, the paywall and the prefill are asserted unchanged alongside, and
 * every captured canonical event passes the catalogue on its own (RULE 7).
 */
process.env.TZ = 'Europe/London';

import { Alert } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

const mockCapture = jest.fn();
const mockScanReceipt = jest.fn();
const mockOpenGlobalPaywall = jest.fn();
let mockIsPro = true;
let mockPermission = true;

jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn(), ready: jest.fn(async () => {}), getDistinctId: jest.fn(() => 'u1') } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) },
}));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-image-picker', () => ({
    requestCameraPermissionsAsync: jest.fn(async () => ({ granted: mockPermission })),
    requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: mockPermission })),
}));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));
jest.mock('../lib/receiptScan', () => ({
    // The real message constants: the error-code mapping is checked against them.
    ...jest.requireActual('../lib/receiptScan'),
    captureReceiptImage: (...a: unknown[]) => mockCapture(...a),
    scanReceipt: (...a: unknown[]) => mockScanReceipt(...a),
}));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: mockIsPro }),
    openGlobalPaywall: (...a: unknown[]) => mockOpenGlobalPaywall(...a),
}));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP' }) }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
// The journey tracker requires lib/analytics lazily and sends through track().
jest.mock('../lib/analytics', () => ({ Analytics: { expenseReceiptScanned: jest.fn() }, track: jest.fn() }));

import { useReceiptExpense } from '../hooks/useReceiptExpense';
import { Analytics } from '../lib/analytics';
import { __resetExpenseJourneysForTests, beginExpenseJourney, type JourneyHandle } from '../lib/expenseJourney';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';
import {
    IMAGE_TOO_LARGE_MSG, IMAGE_UNREADABLE_MSG, RECEIPT_UNREADABLE_MSG, RUN_TOO_LARGE_MSG, TOO_MANY_PAGES_MSG,
} from '../lib/receiptScan';

const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock };
const IMAGE = { uri: 'file:///cache/receipt.jpg', base64: 'AAAA', mimeType: 'image/jpeg' };

function captures(): Record<string, unknown>[] {
    const list = track.mock.calls
        .filter(([name]) => name === 'expense_capture_result')
        .map(([, props]) => props as Record<string, unknown>);
    for (const props of list) {
        const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
        expect(validateCanonical('expense_capture_result', props).edits).toBe(0);
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
    }
    return list;
}
const lastCapture = () => captures().pop();

let journey: JourneyHandle;
let alertSpy: jest.SpyInstance;
const onResult = jest.fn();
const onProRequired = jest.fn();

function setup(opts: { journey?: () => JourneyHandle | null } = { journey: () => journey }) {
    return renderHook(() => useReceiptExpense({ surface: 'quick_expense', onResult, onProRequired, ...opts }));
}
/** run() then the Alert's button with this text. */
async function choose(hook: ReturnType<typeof setup>, text: 'Take a photo' | 'Choose from library') {
    act(() => { hook.result.current.run(); });
    const buttons = alertSpy.mock.calls.at(-1)[2] as { text: string; onPress?: () => void }[];
    await act(async () => {
        buttons.find((b) => b.text === text)!.onPress!();
        await jest.advanceTimersByTimeAsync(2000);
    });
}

beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-10-12T10:00:00.000Z') });
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    mockIsPro = true;
    mockPermission = true;
    mockCapture.mockResolvedValue([IMAGE]);
    mockScanReceipt.mockResolvedValue({ merchant: 'Pret', total: 12.5, currency: 'GBP', date: '2026-10-12', lineItems: [] });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    journey = beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'u1', entryPoint: 'home_fab' });
});

afterEach(() => {
    alertSpy.mockRestore();
    jest.useRealTimers();
});

describe('method choice', () => {
    it('not Pro: the paywall as before, and a blocked pro_required attempt', () => {
        mockIsPro = false;
        const hook = setup();
        act(() => { hook.result.current.run(); });
        expect(onProRequired).toHaveBeenCalledTimes(1);
        expect(alertSpy).not.toHaveBeenCalled();
        expect(lastCapture()).toMatchObject({
            journey_id: journey.id, attempt_index: 1, surface: 'quick_expense', input_method: 'receipt_scan',
            outcome: 'blocked', error_code: 'pro_required',
        });
    });

    it('Pro: the same three-button alert; Cancel (analytics only) is cancelled at method_choice', () => {
        const hook = setup();
        act(() => { hook.result.current.run(); });
        expect(alertSpy).toHaveBeenCalledWith('Scan a receipt', undefined, [
            expect.objectContaining({ text: 'Take a photo' }),
            expect.objectContaining({ text: 'Choose from library' }),
            expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
        ]);
        expect(captures()).toEqual([]);
        const cancel = (alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[]).find((b) => b.text === 'Cancel')!;
        act(() => { cancel.onPress!(); });
        expect(mockCapture).not.toHaveBeenCalled();
        expect(lastCapture()).toMatchObject({ outcome: 'cancelled', cancel_point: 'method_choice', input_method: 'receipt_scan' });
    });
});

describe('capture', () => {
    it('a denied permission: the Settings alert as before, and blocked permission', async () => {
        mockPermission = false;
        const hook = setup();
        await choose(hook, 'Choose from library');
        expect(alertSpy).toHaveBeenLastCalledWith('Photo access is off', 'Allow access in Settings to scan a receipt.', expect.any(Array));
        expect(mockCapture).not.toHaveBeenCalled();
        expect(lastCapture()).toMatchObject({ outcome: 'blocked', error_code: 'permission', image_source: 'library' });
    });

    it('a cancelled picker: cancelled at the picker', async () => {
        mockCapture.mockResolvedValueOnce([]);
        const hook = setup();
        await choose(hook, 'Take a photo');
        expect(mockScanReceipt).not.toHaveBeenCalled();
        expect(lastCapture()).toMatchObject({ outcome: 'cancelled', cancel_point: 'picker', image_source: 'camera' });
    });

    it('a read: the prefill as before; rows with the delay bucket; legacy event with journey_id', async () => {
        mockScanReceipt.mockResolvedValueOnce({ merchant: 'Pret', total: 12.5, currency: 'GBP', date: '2026-10-05', lineItems: [] });
        const hook = setup();
        await choose(hook, 'Choose from library');
        expect(onResult).toHaveBeenCalledWith({ merchant: 'Pret', total: 12.5, amountText: '12.50', date: '2026-10-05' });
        expect(hook.result.current.status).toBe('done');
        expect(Analytics.expenseReceiptScanned).toHaveBeenCalledWith({ surface: 'quick_expense' }, { journey_id: journey.id });
        expect(lastCapture()).toEqual({
            journey_id: journey.id, attempt_index: 1, surface: 'quick_expense', input_method: 'receipt_scan', outcome: 'rows',
            net: 'unknown', image_source: 'library', image_count: 1, result_count_band: '1', foreign_currency: false,
            source_date_delay: '2_7d', extract_ms: expect.any(Number),
        });
        // The read itself, not the beam's minimum sweep.
        expect(lastCapture()!.extract_ms).toBeLessThan(1600);
        const sent = JSON.stringify(captures());
        for (const value of ['Pret', '12.5', '2026-10-05', 'receipt.jpg']) expect(sent).not.toContain(value);
    });

    it('a foreign receipt: the currency alert and name-only prefill as before; foreign_currency true', async () => {
        mockScanReceipt.mockResolvedValueOnce({ merchant: 'Café', total: 9, currency: 'EUR', date: null, lineItems: [] });
        const hook = setup();
        await choose(hook, 'Take a photo');
        expect(alertSpy).toHaveBeenLastCalledWith('Different currency', 'This receipt is in another currency. Enter the amount you paid in your own currency.');
        expect(onResult).toHaveBeenCalledWith({ merchant: 'Café', total: 9, amountText: '', date: null });
        expect(lastCapture()).toMatchObject({ outcome: 'rows', foreign_currency: true, source_date_delay: 'unknown', image_source: 'camera' });
    });

    it('a read that lands after Quick Expense closed is marked after_journey_end', async () => {
        let finish: (r: unknown) => void = () => {};
        mockScanReceipt.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        const hook = setup();
        act(() => { hook.result.current.run(); });
        const buttons = alertSpy.mock.calls.at(-1)[2] as { text: string; onPress?: () => void }[];
        await act(async () => { buttons.find((b) => b.text === 'Take a photo')!.onPress!(); });
        journey.end({ exitVia: 'close_button' });
        await act(async () => {
            finish({ merchant: 'Pret', total: 3, currency: 'GBP', date: '2026-10-12', lineItems: [] });
            await jest.advanceTimersByTimeAsync(2000);
        });
        expect(lastCapture()).toMatchObject({ outcome: 'rows', after_journey_end: true, source_date_delay: 'same_day' });
    });
});

describe('a failed read: the closed error code, the alert unchanged', () => {
    it.each([
        ['scan', RECEIPT_UNREADABLE_MSG, 'receipt_unreadable'],
        ['scan', IMAGE_UNREADABLE_MSG, 'image_unreadable'],
        ['capture', IMAGE_TOO_LARGE_MSG, 'image_too_large'],
        ['capture', RUN_TOO_LARGE_MSG, 'image_too_large'],
        ['capture', TOO_MANY_PAGES_MSG, 'too_many_pages'],
        ['scan', 'Network request failed', 'network'],
        ['scan', 'something odd happened', 'unknown'],
    ])('%s throws %s → %s', async (where, message, code) => {
        (where === 'scan' ? mockScanReceipt : mockCapture).mockRejectedValueOnce(new Error(message));
        const hook = setup();
        await choose(hook, 'Choose from library');
        const known = [RECEIPT_UNREADABLE_MSG, IMAGE_UNREADABLE_MSG, IMAGE_TOO_LARGE_MSG, RUN_TOO_LARGE_MSG, TOO_MANY_PAGES_MSG];
        expect(alertSpy).toHaveBeenLastCalledWith("Couldn't read that receipt", known.includes(message) ? message : RECEIPT_UNREADABLE_MSG);
        expect(hook.result.current.status).toBe('idle');
        expect(lastCapture()).toMatchObject({ outcome: 'error', error_code: code });
        expect(JSON.stringify(captures())).not.toContain(message);
    });

    it('a total of 0 is unreadable', async () => {
        mockScanReceipt.mockResolvedValueOnce({ merchant: 'Pret', total: 0, currency: 'GBP', date: null, lineItems: [] });
        const hook = setup();
        await choose(hook, 'Choose from library');
        expect(lastCapture()).toMatchObject({ outcome: 'error', error_code: 'receipt_unreadable' });
        expect(Analytics.expenseReceiptScanned).not.toHaveBeenCalled();
    });

    it('PRO_REQUIRED from the server: the paywall, no alert, blocked pro_required', async () => {
        mockScanReceipt.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        const hook = setup();
        await choose(hook, 'Choose from library');
        expect(onProRequired).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledTimes(1); // only the method choice
        expect(lastCapture()).toMatchObject({ outcome: 'blocked', error_code: 'pro_required' });
    });
});

describe('analytics never changes the receipt path', () => {
    it('without a journey: no events, the same prefill and legacy event', async () => {
        const hook = setup({});
        await choose(hook, 'Choose from library');
        expect(onResult).toHaveBeenCalledTimes(1);
        expect(Analytics.expenseReceiptScanned).toHaveBeenCalledWith({ surface: 'quick_expense' }, { journey_id: undefined });
        expect(captures()).toEqual([]);
    });

    it('a throwing journey getter, legacy builder and track(): the read still prefills, with no extra alert', async () => {
        (Analytics.expenseReceiptScanned as jest.Mock).mockImplementationOnce(() => { throw new Error('builder down'); });
        track.mockImplementation(() => { throw new Error('track down'); });
        const hook = setup({ journey: () => { throw new Error('getter down'); } });
        await choose(hook, 'Choose from library');
        track.mockReset();
        expect(onResult).toHaveBeenCalledTimes(1);
        expect(hook.result.current.status).toBe('done');
        expect(alertSpy).toHaveBeenCalledTimes(1); // only the method choice
    });
});
