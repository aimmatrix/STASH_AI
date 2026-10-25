/**
 * E1 + R1 + S1: the floating "Add expense" button never sits on top of the first-use card, and the card always has
 * its own way to add spending.
 *
 * On a fresh account's first Home visit the button (position absolute, bottom 30, right 20) covered the card's
 * filled "Scan bank screenshot" button and its "Enter an expense instead" link, so while the card was a task (scan,
 * checking, offline, no scans left) the button was not drawn. The card's 'morning' and 'done' modes had no expense
 * entry, so the button stayed there, and then covered the done state's "How did you hear about Stash?" chips (and,
 * on an iPhone SE, the morning card's buttons, now that the card sits right under the number). Those two modes now
 * carry a quiet last-row link, "Add an expense", that opens the same expense form, and the button is hidden whenever
 * the card renders, in every mode. Home also draws the card directly under the number, above "Improve your plan" and
 * the Wallet row (R1b), so its title and button are on screen on arrival on a small phone.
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

import { QUIET } from '../components/dashboard/QuietCard';
import { FirstMoneyActionCard, type FirstMoneyActionCardProps } from '../components/plan/FirstMoneyActionCard';
import { HomeAddExpenseFab } from '../components/plan/HomeAddExpenseFab';
import { useFirstUse, type FirstUseMode, type UseFirstUseInput } from '../hooks/useFirstUse';
import { updateFirstUse } from '../lib/plan/firstUse';
import { FIRST_USE_CARD_MODES, firstUseCardOffersExpenseEntry, firstUseCardRenders, FIRST_USE_MODES_WITH_EXPENSE_ENTRY, floatingAddExpenseRenders } from '../lib/plan/firstUseCard';
import { markPlanHome } from '../lib/plan/planHome';

const HOME = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
const USE_FIRST_USE = readFileSync(join(__dirname, '..', 'hooks', 'useFirstUse.ts'), 'utf8');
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

    it('S1: the button is hidden in edit mode and whenever the card shows, in every mode; it is drawn when the card is not on screen', () => {
        for (const mode of FIRST_USE_CARD_MODES) {
            expect({ mode, drawn: floatingAddExpenseRenders({ editMode: false, firstUseCardMode: mode }) }).toEqual({ mode, drawn: false });
            expect({ mode, editing: floatingAddExpenseRenders({ editMode: true, firstUseCardMode: mode }) }).toEqual({ mode, editing: false });
        }
        expect(floatingAddExpenseRenders({ editMode: false, firstUseCardMode: null })).toBe(true);
        expect(floatingAddExpenseRenders({ editMode: true, firstUseCardMode: null })).toBe(false);
    });

    it('S1: the button is drawn exactly when the card is not (every Home state against every mode, from the one rule)', () => {
        const flags = [false, true];
        const cells: string[] = [];
        for (const editMode of flags) for (const unavailableOnly of flags) for (const focusedHome of flags)
            for (const firstUseEligible of [true, false, 'unknown'] as (boolean | 'unknown')[])
                for (const slotWinner of [null, 'first_money_action', 'runway_setup'])
                    for (const mode of FIRST_USE_CARD_MODES) {
                        const cardShown = firstUseCardRenders({ editMode, unavailableOnly, firstUseEligible, focusedHome, slotWinner });
                        const fab = floatingAddExpenseRenders({ editMode, firstUseCardMode: cardShown ? mode : null });
                        if (fab !== (!editMode && !cardShown)) cells.push(JSON.stringify({ editMode, unavailableOnly, focusedHome, firstUseEligible, slotWinner, mode, cardShown, fab }));
                    }
        expect(cells).toEqual([]);
    });

    const cardFor = (mode: FirstUseMode, over: Partial<FirstMoneyActionCardProps> = {}) => render(
        <FirstMoneyActionCard
            mode={mode} savedNotice={false} action={mode === 'done' ? { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: '' } : null} freeScansLabel={null}
            reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
            onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
            onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
            {...over}
        />,
    );

    it('S1: every mode the card can render draws an expense button or link (the card, the rule and the hook cannot drift apart)', () => {
        // The modes come from the type itself (a Record over FirstUseMode, so a new mode is a compile error until listed)
        // and, here at run time, from the hook's own union.
        const union = /export type FirstUseMode = ([^;]+);/.exec(USE_FIRST_USE)?.[1] ?? '';
        const hookModes = [...union.matchAll(/'(\w+)'/g)].map((m) => m[1]);
        expect(hookModes.length).toBeGreaterThanOrEqual(6);
        expect([...FIRST_USE_CARD_MODES].sort()).toEqual([...hookModes].sort());

        const entries = FIRST_USE_CARD_MODES.map((mode) => {
            const onManual = jest.fn();
            const onScan = jest.fn();
            const ui = cardFor(mode, { onManual, onScan });
            const manual = ui.queryAllByTestId('first-use-manual');
            const scan = ui.queryAllByTestId('first-use-scan');
            const result = { mode, manual: manual.length, scan: scan.length, role: manual[0]?.props.accessibilityRole ?? scan[0]?.props.accessibilityRole };
            if (manual[0]) { fireEvent.press(manual[0]); expect({ mode, onManual: onManual.mock.calls.length }).toEqual({ mode, onManual: 1 }); }
            ui.unmount();
            return result;
        });
        // One manual entry in each mode (scan and checking add the filled Scan button beside it), all real buttons.
        expect(entries.map(({ mode, manual, role }) => ({ mode, manual, role }))).toEqual(FIRST_USE_CARD_MODES.map((mode) => ({ mode, manual: 1, role: 'button' })));
        expect(entries.filter((e) => e.scan > 0).map((e) => e.mode)).toEqual(['scan', 'checking']);

        expect(FIRST_USE_MODES_WITH_EXPENSE_ENTRY).toEqual([...FIRST_USE_CARD_MODES]);
        for (const mode of FIRST_USE_CARD_MODES) expect({ mode, entry: firstUseCardOffersExpenseEntry(mode) }).toEqual({ mode, entry: true });
    });

    it('S1: the quiet "Add an expense" link is the last row of the morning and done cards, in every state of them', () => {
        const states: [FirstUseMode, string, Partial<FirstMoneyActionCardProps>][] = [
            ['morning', 'the offer', { morningTimeLabel: '8:00 am' }],
            ['morning', 'a reminder set', { morningTimeLabel: '8:00 am', reminderAnswered: 'set' }],
            ['morning', 'notifications refused', { morningTimeLabel: '8:00 am', reminderAnswered: 'denied' }],
            ['morning', 'notifications off', { morningTimeLabel: '8:00 am', reminderAsk: 'settings' }],
            ['done', 'the reminder question', { reminderAsk: 'ask' }],
            ['done', 'the reminder question and the source chips', { reminderAsk: 'ask', sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() }],
            ['done', 'a reminder set', { reminderAnswered: 'set', reminderTimeLabel: '9:00 pm' }],
            ['done', 'notifications refused', { reminderAnswered: 'denied' }],
            ['done', 'notifications off', { reminderAsk: 'settings' }],
            ['done', 'the daily check-in line', { reminderAsk: 'none', checkInTimeLabel: '8:30 pm', onChangeCheckIn: jest.fn(), sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() }],
            ['done', 'nothing left to ask', { reminderAsk: 'none' }],
        ];
        for (const [mode, name, over] of states) {
            const onManual = jest.fn();
            const ui = cardFor(mode, { ...over, onManual });
            const link = ui.getByTestId('first-use-manual');
            const buttons = ui.getAllByRole('button');
            // Last in reading order, after every chip, reminder button and check-in link.
            expect({ mode, name, last: buttons[buttons.length - 1] === link }).toEqual({ mode, name, last: true });
            expect(link.props.accessibilityLabel).toBe('Add an expense');
            expect(ui.getByText('Add an expense')).toBeTruthy();
            // Quiet, in the same style as "Enter an expense instead": a 44pt target, green words, no fill, no border.
            const flat = StyleSheet.flatten(link.props.style as never) as Record<string, unknown>;
            expect(flat).toMatchObject({ minHeight: 44 });
            expect(flat.backgroundColor).toBeUndefined();
            expect(flat.borderWidth).toBeUndefined();
            expect(StyleSheet.flatten(ui.getByText('Add an expense').props.style as never)).toMatchObject({ color: QUIET.accentText, fontSize: 14 });
            // The card still has no filled button here: the link is not a second primary action.
            const filled = buttons.filter((b) => /^#10b981$/i.test(String((StyleSheet.flatten(b.props.style as never) as Record<string, unknown>).backgroundColor ?? '')));
            expect({ mode, name, filled: filled.length }).toEqual({ mode, name, filled: 0 });
            fireEvent.press(link);
            expect(onManual).toHaveBeenCalledTimes(1);
            ui.unmount();
        }
    });

    it('S1: in the done state the link comes after the source chips row and the reminder line', () => {
        const ui = cardFor('done', { reminderAsk: 'ask', sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        const json = JSON.stringify(ui.toJSON());
        const at = (testID: string) => json.indexOf(`"testID":"${testID}"`);
        expect(at('first-use-source-chips')).toBeGreaterThan(-1);
        expect(at('first-use-reminder')).toBeGreaterThan(at('first-use-source-chips'));
        expect(at('first-use-manual')).toBeGreaterThan(at('first-use-reminder'));
        const checkIn = cardFor('done', { reminderAsk: 'none', checkInTimeLabel: '8:30 pm', onChangeCheckIn: jest.fn() });
        const checkInJson = JSON.stringify(checkIn.toJSON());
        expect(checkInJson.indexOf('"testID":"first-use-manual"')).toBeGreaterThan(checkInJson.indexOf('"testID":"first-use-check-in-change"'));
    });

    it('S1: every mode\'s entry opens the same expense form from Home (one handler, no mode-specific copy of it)', () => {
        expect(HOME.match(/onManual=\{\(\) => openLogSheet\('first_use', 'first_use'\)\}/g)).toHaveLength(1);
        expect(HOME.match(/<FirstMoneyActionCard/g)).toHaveLength(1);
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

    it('is not drawn over a first-use card that has its own expense entry, and nothing else answers to "Add expense"', () => {
        const ui = render(<HomeAddExpenseFab firstUseCardMode="scan" onPress={jest.fn()} />);
        expect(ui.queryByTestId(FAB_TESTID)).toBeNull();
        expect(ui.queryByText('Add expense')).toBeNull();
        expect(ui.queryByLabelText('Add expense')).toBeNull();
        expect(ui.toJSON()).toBeNull();
    });

    it('S1: is not drawn beside any mode of the card (the morning and done cards have their own Add an expense link)', () => {
        for (const mode of FIRST_USE_CARD_MODES) {
            const ui = render(<HomeAddExpenseFab firstUseCardMode={mode} onPress={jest.fn()} />);
            expect({ mode, drawn: ui.queryByTestId(FAB_TESTID) !== null }).toEqual({ mode, drawn: false });
            expect(ui.queryByLabelText('Add expense')).toBeNull();
            ui.unmount();
        }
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

describe('every mode of the card and the button (decided by the same rule)', () => {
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
        const fab = render(<HomeAddExpenseFab firstUseCardMode={cardShown ? result.current.mode : null} onPress={jest.fn()} />);
        // Every mode carries its own expense entry (S1), so the button is never drawn over the card.
        expect({ mode, fab: fab.queryByTestId(FAB_TESTID) }).toEqual({ mode, fab: null });
        expect(firstUseCardOffersExpenseEntry(mode as FirstUseMode)).toBe(true);
        // ...and the card itself draws that entry for the state this hook is in.
        const entry = render(<FirstMoneyActionCard
            mode={result.current.mode} savedNotice={false} action={result.current.action} freeScansLabel={null}
            reminderAsk={result.current.reminderAsk} reminderAnswered={null} reminderTimeLabel={null}
            onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
            onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
        />);
        expect(!!entry.queryByTestId('first-use-scan') || !!entry.queryByTestId('first-use-manual')).toBe(true);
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
        expect(render(<HomeAddExpenseFab firstUseCardMode={cardShown ? result.current.mode : null} onPress={jest.fn()} />).getByTestId(FAB_TESTID)).toBeTruthy();
    });
});

describe('Home wires it, and keeps room for the last card', () => {
    it('draws the card and the button from the one rule, and the offline screen\'s button is always there', () => {
        expect(HOME).toContain("import { firstUseCardRenders } from '../../lib/plan/firstUseCard';");
        expect(HOME).toMatch(/const firstUseCardShown = firstUseCardRenders\(\{\s*editMode, unavailableOnly, firstUseEligible: firstUse\.eligible, focusedHome, slotWinner,\s*\}\);/);
        expect(HOME).toContain('const firstUseCardMode = firstUseCardShown ? firstUse.mode : null;');
        expect(HOME).toMatch(/const firstUseCardElement = firstUseCardShown \? \(\s*<FirstMoneyActionCard/);
        expect(HOME).toContain('<HomeAddExpenseFab editMode={editMode} firstUseCardMode={firstUseCardMode} onPress={handleOpenBottomSheet} />');
        expect(HOME).not.toContain('firstUseCardShown={firstUseCardShown}');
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
