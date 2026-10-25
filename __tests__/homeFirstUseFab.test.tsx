/**
 * E1: the floating "Add expense" button never sits on top of the vNext first-use card.
 *
 * On a fresh account's first Home visit the button (position absolute, bottom 30, right 20) covered the
 * card's filled "Scan bank screenshot" button and its "Enter an expense instead" link, and after the first
 * expense it covered "Not now". The card offers both ways to add spending itself, in every mode, so while it
 * is on screen the button is not drawn at all; it is there whenever the card is not.
 */

import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';
import { fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (fn: () => void) => { const React = jest.requireActual('react'); React.useEffect(fn, [fn]); },
}));
let mockAsk: 'ask' | 'settings' | 'on' = 'ask';
jest.mock('../components/dashboard/RemindersOffBanner', () => ({ readNotificationAsk: async () => mockAsk }));
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: async () => null }));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }) }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(async () => {}),
    selectionAsync: jest.fn(async () => {}),
    impactAsync: jest.fn(async () => {}),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

import { HomeAddExpenseFab } from '../components/plan/HomeAddExpenseFab';
import { useFirstUse, type UseFirstUseInput } from '../hooks/useFirstUse';
import { updateFirstUse } from '../lib/plan/firstUse';
import { firstUseCardRenders, floatingAddExpenseRenders } from '../lib/plan/firstUseCard';
import { markPlanHome } from '../lib/plan/planHome';

const HOME = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
const FAB_TESTID = 'home-add-expense-fab';

const SAVED_AT = '2026-10-25T09:00:00.000Z';
const SAVED = Date.parse(SAVED_AT);
const HOUR = 3_600_000;
const READY = { status: 'ready' as const, flow: 'vnext' as const, kind: 'estimate' as const, daily: 45.83, billsUnknown: false, estimatedBills: false };
const base = (nowMs: number, over: Partial<UseFirstUseInput> = {}): UseFirstUseInput => ({
    userId: 'u1', plan: READY, isOnline: true, scan: { loading: false, canScan: true }, loggedSince: 0, now: () => nowMs, ...over,
});

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAsk = 'ask';
    await markPlanHome({ userId: 'u1', endDate: '2026-11-06', dateMode: 'date', savedAt: SAVED_AT, flow: 'vnext' });
});

describe('the rule (lib/plan/firstUseCard.ts)', () => {
    const input = { editMode: false, unavailableOnly: false, firstUseEligible: true as boolean | 'unknown', focusedHome: false, slotWinner: null as string | null };

    it('the card renders only for an eligible account, outside edit mode and the unavailable state', () => {
        expect(firstUseCardRenders(input)).toBe(true);
        expect(firstUseCardRenders({ ...input, firstUseEligible: false })).toBe(false);
        expect(firstUseCardRenders({ ...input, firstUseEligible: 'unknown' })).toBe(false);
        expect(firstUseCardRenders({ ...input, editMode: true })).toBe(false);
        expect(firstUseCardRenders({ ...input, unavailableOnly: true })).toBe(false);
    });

    it('on focused Home the card renders only while it wins the next-step slot', () => {
        expect(firstUseCardRenders({ ...input, focusedHome: true, slotWinner: 'first_money_action' })).toBe(true);
        expect(firstUseCardRenders({ ...input, focusedHome: true, slotWinner: 'runway_setup' })).toBe(false);
        expect(firstUseCardRenders({ ...input, focusedHome: true, slotWinner: null })).toBe(false);
    });

    it('the button is hidden while the card renders, and in edit mode; otherwise it is there', () => {
        expect(floatingAddExpenseRenders({ editMode: false, firstUseCardShown: true })).toBe(false);
        expect(floatingAddExpenseRenders({ editMode: false, firstUseCardShown: false })).toBe(true);
        expect(floatingAddExpenseRenders({ editMode: true, firstUseCardShown: false })).toBe(false);
    });
});

describe('the button', () => {
    it('is drawn when the card is not on screen, and opens the expense form', () => {
        const onPress = jest.fn();
        const ui = render(<HomeAddExpenseFab onPress={onPress} />);
        const fab = ui.getByTestId(FAB_TESTID);
        expect(ui.getByText('Add expense')).toBeTruthy();
        expect(fab.props.accessibilityLabel).toBe('Add expense');
        fireEvent.press(fab);
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('is not drawn while the first-use card is on screen, and nothing else answers to "Add expense"', () => {
        const ui = render(<HomeAddExpenseFab firstUseCardShown onPress={jest.fn()} />);
        expect(ui.queryByTestId(FAB_TESTID)).toBeNull();
        expect(ui.queryByText('Add expense')).toBeNull();
        expect(ui.queryByLabelText('Add expense')).toBeNull();
        expect(ui.toJSON()).toBeNull();
    });

    it('is not drawn in dashboard edit mode either', () => {
        expect(render(<HomeAddExpenseFab editMode onPress={jest.fn()} />).toJSON()).toBeNull();
    });

    it('keeps the offline screen\'s own label, and stays at the bottom right where Home\'s scroll padding clears it', () => {
        const ui = render(<HomeAddExpenseFab phLabel="home.add-expense-offline" onPress={jest.fn()} />);
        expect(ui.getByTestId(FAB_TESTID).props['ph-label']).toBe('home.add-expense-offline');
        const style = StyleSheet.flatten(ui.getByTestId(FAB_TESTID).props.style as never) as Record<string, number | string>;
        expect(style).toMatchObject({ position: 'absolute', bottom: 30, right: 20, minHeight: 56 });
    });
});

describe('every mode of the card hides the button (card and button decided by the same rule)', () => {
    type Case = [string, string, () => Promise<void>, Partial<UseFirstUseInput>, number];
    const cases: Case[] = [
        ['scan', 'scan', async () => {}, {}, SAVED + HOUR],
        ['checking (scan access is still being read)', 'checking', async () => {}, { scan: { loading: true, canScan: false } }, SAVED + HOUR],
        ['manual (offline)', 'manual_offline', async () => {}, { isOnline: false }, SAVED + HOUR],
        ['manual (no scans left)', 'manual_no_scans', async () => {}, { scan: { loading: false, canScan: false } }, SAVED + HOUR],
        ['done (one expense saved, the reminder question)', 'done', async () => {
            await updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: new Date(SAVED + HOUR).toISOString() } });
        }, {}, SAVED + 2 * HOUR],
        ['morning (a day has passed with nothing done)', 'morning', async () => {}, {}, SAVED + 25 * HOUR],
    ];

    it.each(cases)('%s', async (_name, mode, seed, over, nowMs) => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base(nowMs, over)));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.mode).toBe(mode);
        // Home's decision for this state, for both places.
        const cardShown = firstUseCardRenders({ editMode: false, unavailableOnly: false, firstUseEligible: result.current.eligible, focusedHome: false, slotWinner: null });
        expect(cardShown).toBe(true);
        expect(render(<HomeAddExpenseFab firstUseCardShown={cardShown} onPress={jest.fn()} />).toJSON()).toBeNull();
        // Focused Home: the card wins the slot, same answer.
        const focusedShown = firstUseCardRenders({ editMode: false, unavailableOnly: false, firstUseEligible: result.current.eligible, focusedHome: true, slotWinner: 'first_money_action' });
        expect(focusedShown).toBe(true);
    });

    it('and the button is back once the card is gone (an answered reminder, or an ineligible account)', async () => {
        await updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: new Date(SAVED + HOUR).toISOString() }, reminder: 'not_now' });
        const { result } = renderHook(() => useFirstUse(base(SAVED + 2 * HOUR)));
        await waitFor(() => expect(result.current.reminderAsk).toBe('ask'));
        expect(result.current.eligible).toBe(false);
        const cardShown = firstUseCardRenders({ editMode: false, unavailableOnly: false, firstUseEligible: result.current.eligible, focusedHome: false, slotWinner: null });
        expect(cardShown).toBe(false);
        expect(render(<HomeAddExpenseFab firstUseCardShown={cardShown} onPress={jest.fn()} />).getByTestId(FAB_TESTID)).toBeTruthy();
    });
});

describe('Home wires it, and keeps room for the last card', () => {
    it('draws the card and the button from the one rule, and the offline screen\'s button is always there', () => {
        expect(HOME).toContain("import { firstUseCardRenders } from '../../lib/plan/firstUseCard';");
        expect(HOME).toMatch(/const firstUseCardShown = firstUseCardRenders\(\{\s*editMode, unavailableOnly, firstUseEligible: firstUse\.eligible, focusedHome, slotWinner,\s*\}\);/);
        expect(HOME).toMatch(/\{firstUseCardShown \? \(\s*<FirstMoneyActionCard/);
        expect(HOME).toContain('<HomeAddExpenseFab editMode={editMode} firstUseCardShown={firstUseCardShown} onPress={handleOpenBottomSheet} />');
        expect(HOME).toContain('<HomeAddExpenseFab phLabel="home.add-expense-offline" onPress={() => openLogSheet(\'offline\')} />');
        // The old "quiet" variant (a second look for the same button) and the inline copies are gone.
        expect(HOME).not.toMatch(/fabQuiet|fabLabelQuiet|firstUseHoldsScan/);
        expect(HOME).not.toContain('styles.fab');
    });

    it('the scroll content clears the button (86pt: bottom 30 + 56 tall) and the tab bar dock, with room to spare', () => {
        const pad = (name: string) => {
            const m = new RegExp(`\\n  ${name}: \\{[^}]*?paddingBottom: (\\d+)`).exec(HOME);
            expect(m).not.toBeNull();
            return Number(m![1]);
        };
        // The dock is a sibling above the scene (not over the scroll view); its Stash Bot head overhangs the
        // scene by 18pt at most (84pt face standing 4pt up in a 62pt dock under 8pt of padding).
        const FAB_TOP = 30 + 56;
        const DOCK_OVERHANG = 18;
        expect(pad('content')).toBeGreaterThanOrEqual(FAB_TOP + 8);
        expect(pad('content')).toBeGreaterThanOrEqual(DOCK_OVERHANG + 8);
        expect(pad('contentFocused')).toBeGreaterThanOrEqual(FAB_TOP + 8);
    });
});
