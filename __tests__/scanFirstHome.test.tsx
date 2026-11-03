/**
 * __tests__/scanFirstHome.test.tsx
 *
 * Home's scan-first card for an empty new account (stream F, 2 Nov 2026): lib/scanFirstHome.ts (who gets it),
 * hooks/useScanFirstDismissed.ts (hidden stays hidden, per account), components/plan/ScanFirstCard.tsx (one filled
 * "Scan a bank screenshot", a quiet "Add one manually"), the floating Add expense button yielding to it, the copy
 * in every language, and Home's wiring (the card shares the next-step slot, under the first-use card).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(async () => {}),
    ImpactFeedbackStyle: { Light: 'light' },
}));

import { ScanFirstCard } from '../components/plan/ScanFirstCard';
import { HomeAddExpenseFab } from '../components/plan/HomeAddExpenseFab';
import { SCAN_FIRST_HOME_TRANSLATIONS, SCAN_FIRST_HOME_UI_STRINGS } from '../constants/i18n/scanFirstHomeStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { useScanFirstDismissed } from '../hooks/useScanFirstDismissed';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { updateFirstUse } from '../lib/plan/firstUse';
import { floatingAddExpenseRenders } from '../lib/plan/firstUseCard';
import { pickNextStep, type NextStepCandidate, NEXT_STEP_PRIORITY } from '../lib/homeNextStep';
import {
    hasSpending, inScanFirstCohort, readScanFirstDismissed, SCAN_FIRST_HOME_FROM, scanFirstEligibility, writeScanFirstDismissed,
    type ScanFirstInput,
} from '../lib/scanFirstHome';

const HOME = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');

beforeEach(async () => { await AsyncStorage.clear(); });
afterEach(() => setActiveTranslationLanguage('en'));

describe('who is in the cohort: new accounts only, so no existing Home changes', () => {
    it('starts on the day the 2.3.5 onboarding went live', () => {
        expect(SCAN_FIRST_HOME_FROM).toBe('2026-10-27');
        expect(inScanFirstCohort('2026-10-27T00:00:00Z')).toBe(true);
        expect(inScanFirstCohort('2026-11-02T10:00:00.000+00:00')).toBe(true);
        expect(inScanFirstCohort('2026-10-26T23:59:59Z')).toBe(false);
    });
    it('a missing or broken date is "not in it"', () => {
        expect(inScanFirstCohort(null)).toBe(false);
        expect(inScanFirstCohort(undefined)).toBe(false);
        expect(inScanFirstCohort('yesterday')).toBe(false);
        expect(inScanFirstCohort('2026-11-02T00:00:00Z', 'soon')).toBe(false);
    });
});

describe('what counts as spending', () => {
    it('any expense row, typed, scanned or imported, or anything spent this month', () => {
        expect(hasSpending([{ amount: -4.5, type: 'expense', description: 'Pret' }], 0)).toBe(true);
        expect(hasSpending([], 12)).toBe(true);
    });
    it('the plan\'s own Starting Balance, income, a transfer and nothing at all are not', () => {
        expect(hasSpending([
            { amount: -50, type: 'expense', description: 'Starting Balance' },
            { amount: 900, type: 'income', description: 'Pay' },
            { amount: -20, type: 'transfer', description: 'Balance check-in' },
        ], 0)).toBe(false);
        expect(hasSpending([], null)).toBe(false);
        expect(hasSpending([], Number.NaN)).toBe(false);
    });
});

describe('when the card may take the next-step slot', () => {
    const base: ScanFirstInput = {
        focusedHome: true, inCohort: true, dataLoaded: true, hasSpending: false, firstUseEligible: false,
        dismissed: false, pilotHold: false, isOnline: true, scanLoading: false, canScan: true,
    };
    const e = (over: Partial<ScanFirstInput>) => scanFirstEligibility({ ...base, ...over });

    it('an empty new account on focused Home, online with a scan to spend', () => {
        expect(e({})).toBe(true);
    });
    it('never for an existing account, the classic Home, or once there is spending', () => {
        expect(e({ inCohort: false })).toBe(false);
        expect(e({ focusedHome: false })).toBe(false);
        expect(e({ hasSpending: true })).toBe(false);
    });
    it('the first-use card owns the job while it is shown, or still being worked out', () => {
        expect(e({ firstUseEligible: true })).toBe(false);
        expect(e({ firstUseEligible: 'unknown' })).toBe(false);
    });
    it('hidden stays hidden', () => {
        expect(e({ dismissed: true })).toBe(false);
    });
    it('offline or out of scans: nothing to lead with, so the Add expense button stays the one action', () => {
        expect(e({ isOnline: false })).toBe(false);
        expect(e({ canScan: false })).toBe(false);
    });
    it('holds the slot (unknown) while a fact is still being read, so nothing lower flashes up and away', () => {
        expect(e({ dataLoaded: false })).toBe('unknown');
        expect(e({ dismissed: null })).toBe('unknown');
        expect(e({ pilotHold: true })).toBe('unknown');
        expect(e({ scanLoading: true })).toBe('unknown');
    });
    it('in the slot it ranks second, right under the first-use card, and holds back what is below', () => {
        expect(NEXT_STEP_PRIORITY.indexOf('scan_first')).toBe(1);
        const all = (scan: boolean | 'unknown'): NextStepCandidate[] =>
            NEXT_STEP_PRIORITY.map((id) => ({ id, eligible: id === 'scan_first' ? scan : id !== 'first_money_action' }));
        expect(pickNextStep(all(true))).toBe('scan_first');
        expect(pickNextStep(all('unknown'))).toBeNull();
        expect(pickNextStep(all(false))).toBe('income_question');
    });
});

describe('hidden, per account and on this phone', () => {
    it('X hides it for good on this account only', async () => {
        const { result } = renderHook(() => useScanFirstDismissed('u1'));
        await waitFor(() => expect(result.current.dismissed).toBe(false));
        act(() => result.current.dismiss());
        expect(result.current.dismissed).toBe(true);
        await waitFor(async () => expect(await readScanFirstDismissed('u1')).toBe(true));
        expect(await readScanFirstDismissed('u2')).toBe(false);
    });
    it('an account that hid the week-one scan card already said no: it is not asked again under another name', async () => {
        await updateFirstUse('u1', { dismissedAt: '2026-11-01T09:00:00Z' });
        const { result } = renderHook(() => useScanFirstDismissed('u1'));
        await waitFor(() => expect(result.current.dismissed).toBe(true));
    });
    it('reads null while loading, and for another account never shows the previous account\'s answer', async () => {
        await writeScanFirstDismissed('u1');
        const { result, rerender } = renderHook(({ id }: { id: string }) => useScanFirstDismissed(id), { initialProps: { id: 'u1' } });
        expect(result.current.dismissed).toBeNull();
        await waitFor(() => expect(result.current.dismissed).toBe(true));
        rerender({ id: 'u2' });
        expect(result.current.dismissed).toBeNull();
        await waitFor(() => expect(result.current.dismissed).toBe(false));
    });
});

describe('the card', () => {
    const props = () => ({ freeScansLabel: null as string | null, onScan: jest.fn(), onManual: jest.fn(), onDismiss: jest.fn() });

    it('one filled scan button, typing as the quiet link, and a way to hide it', () => {
        const p = props();
        const view = render(<ScanFirstCard {...p} />);
        expect(view.getByText('Add your spending in one go')).toBeTruthy();
        fireEvent.press(view.getByTestId('scan-first-scan'));
        fireEvent.press(view.getByTestId('scan-first-manual'));
        fireEvent.press(view.getByTestId('scan-first-dismiss'));
        expect(p.onScan).toHaveBeenCalledTimes(1);
        expect(p.onManual).toHaveBeenCalledTimes(1);
        expect(p.onDismiss).toHaveBeenCalledTimes(1);
        expect(view.getByRole('button', { name: 'Scan a bank screenshot' })).toBeTruthy();
        expect(view.getByRole('button', { name: 'Add one manually' })).toBeTruthy();
    });
    it('says the free scans left before any screenshot is chosen, and nothing when there is no count', () => {
        const withCount = render(<ScanFirstCard {...props()} freeScansLabel="3 free scans left" />);
        expect(withCount.getByTestId('scan-first-scans-left').props.children).toBe('3 free scans left');
        withCount.unmount();
        expect(render(<ScanFirstCard {...props()} />).queryByTestId('scan-first-scans-left')).toBeNull();
    });
    it('in Arabic (right to left) every word is translated', () => {
        setActiveTranslationLanguage('ar');
        const view = render(<ScanFirstCard {...props()} />);
        for (const src of SCAN_FIRST_HOME_UI_STRINGS) {
            const ar = SCAN_FIRST_HOME_TRANSLATIONS.ar![src];
            if (src === 'Scan a bank screenshot' || src === 'Add one manually' || src === 'Add your spending in one go' || src.startsWith('Screenshot')) {
                expect(view.getByText(ar)).toBeTruthy();
            }
        }
    });
});

describe('the floating Add expense button yields to it', () => {
    it('is not drawn while the card is on screen (the card has its own "Add one manually"), and is back after', () => {
        expect(floatingAddExpenseRenders({ editMode: false, firstUseCardMode: null, scanFirstShown: true })).toBe(false);
        expect(floatingAddExpenseRenders({ editMode: false, firstUseCardMode: null, scanFirstShown: false })).toBe(true);
        expect(floatingAddExpenseRenders({ editMode: false, firstUseCardMode: null })).toBe(true);
        expect(render(<HomeAddExpenseFab scanFirstShown onPress={jest.fn()} />).toJSON()).toBeNull();
    });
});

describe('copy', () => {
    it('every new source resolves in every app language', () => {
        for (const code of SUPPORTED_LANGUAGE_CODES) {
            if (code === 'en') continue;
            for (const src of SCAN_FIRST_HOME_UI_STRINGS) {
                const translated = SCAN_FIRST_HOME_TRANSLATIONS[code]?.[src];
                expect({ code, src, ok: !!translated && translated !== src }).toEqual({ code, src, ok: true });
                expect(translateUiString(src, code)).toBe(translated);
            }
            expect(translateUiString('Hide this card', code)).not.toBe('Hide this card');
            expect(translateUiString('{count} free scans left', code)).not.toBe('{count} free scans left');
        }
    });
});

describe('Home wires it', () => {
    it('into the next-step slot, under the number, with the Pro banners still above the hero', () => {
        expect(HOME).toContain("import { ScanFirstCard } from '../../components/plan/ScanFirstCard';");
        expect(HOME).toContain('const scanFirstDismissal = useScanFirstDismissed(user?.id);');
        expect(HOME).toMatch(/scan_first: scanFirstEligible,/);
        expect(HOME).toContain("const scanFirstShown = !editMode && !unavailableOnly && slotWinner === 'scan_first';");
        expect(HOME).toMatch(/\{firstUseCardElement\}\s*\{scanFirstElement\}/);
        // The Pro status banner renders before the hero block in the scroll view.
        expect(HOME.indexOf('<AccessStatusBanner />')).toBeLessThan(HOME.indexOf('{wideHome ? null : heroBlock}'));
        // Its "Add one manually" opens the same expense form as the floating button.
        expect(HOME).toMatch(/onManual=\{\(\) => openLogSheet\('home'\)\}\s*onDismiss=\{\(\) => \{ scanFirstDismissal\.dismiss\(\); dismissSlot\('scan_first'\); \}\}/);
    });
});
