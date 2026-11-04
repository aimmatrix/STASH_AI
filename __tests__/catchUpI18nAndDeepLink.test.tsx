/**
 * Two small guarantees for the catch-up journey:
 *   - every string the sheet, Home row and freshness line draw resolves to a real translation in every
 *     language (an untranslated source would silently show English, and template literals never translate);
 *   - a reminder tap arriving as ?catchUp=1 opens the sheet once, only for the signed-in account, never with
 *     the flag off.
 */
import React from 'react';
import { renderHook } from '@testing-library/react-native';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { CATCHUP_UI_STRINGS } from '../constants/i18n/catchUpStrings';
import { CATCHUP_COPY } from '../lib/catchUpJourney';
import { FRESHNESS_COPY } from '../lib/catchUpFreshness';
import { translateUiString } from '../lib/i18n/translationStore';
import { createCatchUpParamGate, wantsCatchUp } from '../lib/catchUpDeepLink';
import { getCatchUpSession, resetCatchUpSessionForTests } from '../lib/catchUpSession';

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockFlag }));
let mockParams: { catchUp?: string | string[] } = {};
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ setParams: mockSetParams }) }));
let mockHome: unknown = null;
jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHomeSnapshot: () => mockHome }));

import { useCatchUpDeepLink } from '../hooks/useCatchUpDeepLink';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const ready = (userId = U) => ({ userId, status: { enabled: true, ready: true } });

describe('translations', () => {
    // Already translated by the app's generic layers, used verbatim by the catch-up screens.
    const GENERIC = ['Today', 'Yesterday', 'Discard', 'Keep it', 'Undo', 'Add more', 'Try again', 'Set a reminder', 'Update balance', 'Saving…', 'Scanning needs internet.', 'Replace'];
    const sources = [...new Set([...Object.values(CATCHUP_COPY), ...Object.values(FRESHNESS_COPY), ...CATCHUP_UI_STRINGS, ...GENERIC])];
    const others = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

    it.each(others)('%s: every source the catch-up screens draw has a translation', (code) => {
        const missing = sources.filter((s) => translateUiString(s, code) === s);
        expect(missing).toEqual([]);
    });
});

describe('the param gate', () => {
    it('recognises only catchUp=1', () => {
        expect(wantsCatchUp('1')).toBe(true);
        expect(wantsCatchUp(['1', '2'])).toBe(true);
        for (const v of [undefined, null, '', '0', 'true', 'yes']) expect(wantsCatchUp(v)).toBe(false);
    });

    it('fires once per arrival, waits (without losing the tap) until it can open, and re-arms after the param is cleared', () => {
        const gate = createCatchUpParamGate();
        expect(gate.take('1', false)).toBe(false);   // not ready yet: still pending
        expect(gate.take('1', true)).toBe(true);     // ready: opens
        expect(gate.take('1', true)).toBe(false);    // re-render: not again
        expect(gate.take(undefined, true)).toBe(false); // param cleared: re-armed
        expect(gate.take('1', true)).toBe(true);     // the next tap opens once more
    });
});

describe('Home hook', () => {
    beforeEach(() => {
        mockFlag = true; mockParams = {}; mockHome = ready(); mockSetParams.mockReset(); resetCatchUpSessionForTests();
    });

    it('opens the sheet once on ?catchUp=1 and clears the param', () => {
        mockParams = { catchUp: '1' };
        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        expect(getCatchUpSession(U)?.open).toBe(true);
        expect(mockSetParams).toHaveBeenCalledTimes(1);
        // The sheet is closed again; a re-render with the param still present must not reopen it.
        resetCatchUpSessionForTests();
        rerender({});
        rerender({});
        expect(getCatchUpSession(U)).toBeNull();
        expect(mockSetParams).toHaveBeenCalledTimes(1);
    });

    it('waits for the account state to be read, then opens', () => {
        mockParams = { catchUp: '1' };
        mockHome = { userId: U, status: { enabled: true, ready: false } };
        const { rerender } = renderHook(() => useCatchUpDeepLink(U));
        expect(getCatchUpSession(U)).toBeNull();
        mockHome = ready();
        rerender({});
        expect(getCatchUpSession(U)?.open).toBe(true);
    });

    it('flag off: the param is ignored and nothing opens', () => {
        mockFlag = false;
        mockParams = { catchUp: '1' };
        renderHook(() => useCatchUpDeepLink(U));
        expect(getCatchUpSession(U)).toBeNull();
        expect(mockSetParams).not.toHaveBeenCalled();
    });

    it('never opens for another account than the one signed in', () => {
        mockParams = { catchUp: '1' };
        mockHome = ready('bbbbbbbb-0000-4000-8000-000000000002');
        renderHook(() => useCatchUpDeepLink(U));
        expect(getCatchUpSession(U)).toBeNull();
    });

    it('without the param nothing happens', () => {
        renderHook(() => useCatchUpDeepLink(U));
        expect(getCatchUpSession(U)).toBeNull();
    });
});
