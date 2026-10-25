/**
 * R1b: while the first-use card shows, Home draws it directly under the daily number, above "Improve your
 * plan" and the Wallet row, so its title and its button are as high on the screen as they can be (on an
 * iPhone SE the card used to sit under the ring, "Improve your plan" and Wallet, below the fold).
 *
 * The card is PlanHomeRow's `beforeRow`: after the number's own qualifier ("Before remaining bills" belongs to the
 * number), before the "Improve your plan" row, and BalanceHeader draws all of that before the Wallet row. A plan
 * with no row (the offline fallback) still draws the card.
 *
 * S4: the card is in the same hero as the number but is NOT inside the view that pulses when the first saved expense moves
 * the number (components/plan/HeroPulse.tsx). Only the ring and the figure in it scale; the card, "Improve your plan" and
 * the Wallet row stay still.
 */

import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, render, screen, within } from '@testing-library/react-native';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ isRtl: false, language: 'en' }) }));
jest.mock('../components/onboarding/plan/sheets/DateSheet', () => ({ DateSheet: () => null }));

import { BalanceHeader } from '../components/BalanceHeader';
import { FirstMoneyActionCard } from '../components/plan/FirstMoneyActionCard';
import { HERO_PULSE_DOWN_MS, HERO_PULSE_UP_MS, useHeroPulse } from '../components/plan/HeroPulse';
import { PlanHomeRow } from '../components/plan/PlanHomeRow';
import type { UsePlanWeek } from '../hooks/usePlanWeek';

// BalanceHeader animates its ring: fake timers keep the animation inside act (the other hero tests do the same).
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const HOME = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');

const plan = (over: Partial<UsePlanWeek> = {}): UsePlanWeek => ({
    status: 'ready', daily: 20, weekly: 140, kind: 'estimate', shortBy: 0, beforeBills: false, shortfallCause: null,
    endDate: '2026-11-12', periodLabel: '4 weeks', nextPayment: null, ticks: [], currencySymbol: '£',
    checkedInToday: false, checkInDaysThisWeek: 0, refresh: jest.fn(), setEndDate: jest.fn(async () => {}), ...over,
});
const card = (
    <FirstMoneyActionCard
        mode="scan" savedNotice={false} action={null} freeScansLabel={null}
        reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
        onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
        onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
    />
);
const where = (json: string, testID: string) => json.indexOf(`"testID":"${testID}"`);

describe('PlanHomeRow draws the card between the qualifier and the row', () => {
    it('qualifier, then the card, then Improve your plan', () => {
        const ui = render(<PlanHomeRow plan={plan({ flow: 'vnext', billsUnknown: true })} onSetDate={jest.fn()} beforeRow={card} />);
        const json = JSON.stringify(ui.toJSON());
        const q = where(json, 'plan-home-qualifier');
        const c = where(json, 'first-money-action-card');
        const r = where(json, 'plan-home-row');
        expect(q).toBeGreaterThan(-1);
        expect(c).toBeGreaterThan(q);
        expect(r).toBeGreaterThan(c);
    });

    it('with no card the row is unchanged, and with no plan row (the offline fallback) the card still draws', () => {
        expect(render(<PlanHomeRow plan={plan()} onSetDate={jest.fn()} />).queryByTestId('first-money-action-card')).toBeNull();
        const offline = render(<PlanHomeRow plan={plan({ status: 'error' })} onSetDate={jest.fn()} beforeRow={card} />);
        expect(offline.getByTestId('first-money-action-card')).toBeTruthy();
        expect(offline.queryByTestId('plan-home-row')).toBeNull();
        expect(render(<PlanHomeRow plan={plan({ status: 'error' })} onSetDate={jest.fn()} />).toJSON()).toBeNull();
    });
});

describe('the focused hero: ring, then the card, then Improve your plan, then Wallet', () => {
    it('draws them in that order', () => {
        const ui = render(
            <BalanceHeader
                safeToSpend={45.83} walletBalance={850} walletName="Wallet" currencyCode="GBP" dailyBudget={30} onEditWallet={jest.fn()}
                focused focusedUntil="2026-11-12"
                belowRing={<PlanHomeRow plan={plan()} onSetDate={jest.fn()} beforeRow={card} />}
            />,
        );
        const json = JSON.stringify(ui.toJSON());
        const ring = json.indexOf('a day until 12 November');
        const c = where(json, 'first-money-action-card');
        const row = where(json, 'plan-home-row');
        const wallet = where(json, 'focused-hero-wallet');
        expect(ring).toBeGreaterThan(-1);
        expect(c).toBeGreaterThan(ring);
        expect(row).toBeGreaterThan(c);
        expect(wallet).toBeGreaterThan(row);
    });
});

describe('S4: only the number pulses', () => {
    type Live = { value?: { transform?: { scale: number }[] } };
    const PULSE = 'home-hero-pulse';
    const scaleOfPulse = () => ((screen.getByTestId(PULSE).props.jestAnimatedStyle as Live).value?.transform ?? [{ scale: 1 }])[0].scale;

    // Home's own wiring in miniature: the hook is called by the owner, BalanceHeader draws the pulsing view around the ring.
    function Hero({ pulse, focused = true }: { pulse: boolean; focused?: boolean }) {
        const numberPulseStyle = useHeroPulse(pulse);
        return (
            <BalanceHeader
                safeToSpend={45.83} walletBalance={850} walletName="Wallet" currencyCode="GBP" dailyBudget={30} onEditWallet={jest.fn()}
                focused={focused} focusedUntil="2026-11-12"
                numberPulseStyle={numberPulseStyle}
                belowRing={<PlanHomeRow plan={plan()} onSetDate={jest.fn()} beforeRow={card} />}
            />
        );
    }

    const ancestors = (node: { parent: unknown }) => {
        const found: string[] = [];
        for (let n = node.parent as { props?: { testID?: string }; parent: unknown } | null; n; n = n.parent as typeof n) {
            if (n.props?.testID) found.push(n.props.testID);
        }
        return found;
    };

    it('the ring is inside the pulsing view; the card, Improve your plan and the Wallet row are not', () => {
        render(<Hero pulse={false} />);
        const pulse = screen.getByTestId(PULSE);
        // The number's block is inside it...
        expect(within(pulse).getByText('Today', { includeHiddenElements: true })).toBeTruthy();
        // ...and nothing the first-use card or its neighbours draw is.
        for (const id of ['first-money-action-card', 'first-use-scan', 'first-use-manual', 'plan-home-row', 'focused-hero-wallet']) {
            expect({ id, inside: within(pulse).queryByTestId(id) !== null }).toEqual({ id, inside: false });
            expect({ id, underPulse: ancestors(screen.getByTestId(id)).includes(PULSE) }).toEqual({ id, underPulse: false });
        }
        // The card is still the second thing in the hero: ring, card, Improve your plan, Wallet.
        const json = JSON.stringify(screen.toJSON());
        expect(json.indexOf(`"testID":"${PULSE}"`)).toBeLessThan(json.indexOf('"testID":"first-money-action-card"'));
        expect(json.indexOf('"testID":"first-money-action-card"')).toBeLessThan(json.indexOf('"testID":"plan-home-row"'));
        expect(json.indexOf('"testID":"plan-home-row"')).toBeLessThan(json.indexOf('"testID":"focused-hero-wallet"'));
    });

    it('the pulse scales that view once and settles; the card has no transform of its own or from an ancestor', () => {
        const ui = render(<Hero pulse={false} />);
        expect(scaleOfPulse()).toBe(1);
        ui.rerender(<Hero pulse />);
        act(() => { jest.advanceTimersByTime(HERO_PULSE_UP_MS); });
        expect(scaleOfPulse()).toBeGreaterThan(1.01);
        const cardNode = screen.getByTestId('first-money-action-card');
        expect(ancestors(cardNode)).not.toContain(PULSE);
        // No ancestor of the card carries an animated style at all while the number is mid-pulse.
        for (let n = cardNode.parent as { props?: { jestAnimatedStyle?: unknown }; parent: unknown } | null; n; n = n.parent as typeof n) {
            expect(n.props?.jestAnimatedStyle).toBeUndefined();
        }
        act(() => { jest.advanceTimersByTime(HERO_PULSE_DOWN_MS + 50); });
        expect(scaleOfPulse()).toBeCloseTo(1, 2);
    });

    it('the pulse works on the unfocused hero too, and a hero given no pulse draws no pulsing view at all', () => {
        render(<Hero pulse={false} focused={false} />);
        expect(within(screen.getByTestId(PULSE)).queryByTestId('first-money-action-card')).toBeNull();
        screen.unmount();
        const plain = render(
            <BalanceHeader
                safeToSpend={45.83} walletBalance={850} walletName="Wallet" currencyCode="GBP" dailyBudget={30} onEditWallet={jest.fn()}
                focused focusedUntil="2026-11-12" belowRing={<PlanHomeRow plan={plan()} onSetDate={jest.fn()} beforeRow={card} />}
            />,
        );
        expect(plain.queryByTestId(PULSE)).toBeNull();
        expect(plain.getByTestId('first-money-action-card')).toBeTruthy();
    });
});

describe('Home hands the card to the hero, and draws it nowhere else', () => {
    it('beforeRow is the one place, and the old position under the hero is gone', () => {
        const checks = {
            handedToTheRow: /<PlanHomeRow key=\{user\?\.id\} plan=\{plan\} onSetDate=\{.*\} beforeRow=\{heroBeforeRow\} \/>/.test(HOME) && HOME.includes('{firstUseCardElement}'),
            drawnOnce: HOME.match(/<FirstMoneyActionCard/g)?.length === 1,
            notUnderTheHero: !/\{firstUseCardShown \? \(\s*<FirstMoneyActionCard/.test(HOME),
            // Defined once, before the tree that uses it, and only when the rule says the card shows.
            definedByTheRule: HOME.includes('const firstUseCardElement = firstUseCardShown ? ('),
            definedBeforeTheTree: HOME.indexOf('const firstUseCardElement') < HOME.indexOf('const dashboardTree'),
            // The hero it sits in is drawn before the existing-account line and the rest of Home: it is a prop of the one
            // BalanceHeader, beside the pulse style (the pulsing view is drawn by BalanceHeader around the ring only).
            insideTheHero: HOME.indexOf('beforeRow={heroBeforeRow}') > HOME.indexOf('<BalanceHeader')
                && HOME.indexOf('beforeRow={heroBeforeRow}') < HOME.indexOf('numberPulseStyle={heroPulseStyle}'),
            // S4: no pulse wrapper in Home that the card could be a child of.
            notInThePulse: !/<\/?HeroPulse[\s>]/.test(HOME) && !HOME.includes('HeroPulseView') && HOME.includes('const heroPulseStyle = useHeroPulse('),
        };
        expect(checks).toEqual({ handedToTheRow: true, drawnOnce: true, notUnderTheHero: true, definedByTheRule: true, definedBeforeTheTree: true, insideTheHero: true, notInThePulse: true });
    });
});
