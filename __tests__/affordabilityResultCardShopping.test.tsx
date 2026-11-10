jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * AffordabilityResultCard — the "Find options" action (budget product recommendations,
 * 2026-11-05). The live verdict card starts shopping, and only on a tap:
 *  - no onFindOptions → no shopping UI at all (flag off / not eligible);
 *  - the action is a quiet link under the Log button, "Find cheaper options" when the
 *    answer is not a plain yes;
 *  - one tap calls onFindOptions once, and nothing runs by itself on render;
 *  - once a search has started the link is replaced by the results.
 */
/* eslint-disable import/first -- jest.mock must precede the component imports */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('../lib/afterExpenseLogged', () => ({ afterExpenseLogged: jest.fn(), trackTransactionLogged: jest.fn() }));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn().mockResolvedValue(null) }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/subscription', () => ({ canCreateGoal: jest.fn(), canCreatePot: jest.fn() }));
jest.mock('../lib/goals', () => ({ emitGoalsChanged: jest.fn() }));
jest.mock('../hooks/useGoalWithdrawals', () => ({ useGoalWithdrawals: () => ({ saveToGoal: jest.fn() }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/spendPlanStore', () => ({ planBigDay: jest.fn() }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
// A search must never start from rendering the card: the network layer fails the test if touched.
const mockInvokeAuthed = jest.fn();
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: (...a: unknown[]) => mockInvokeAuthed(...a) }));

import { AffordabilityResultCard } from '../components/chat/AffordabilityResultCard';
import { PRODUCT_OFFERS_TRANSLATIONS, PRODUCT_OFFERS_UI_STRINGS } from '../constants/i18n/productOffersStrings';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { parseAffordabilityResult, type AffordabilityResultV1 } from '../lib/affordabilityResult';
import type { ShoppingCardOffer, ShoppingCardState } from '../lib/shoppingCardState';
import type { ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

// Amounts are bidi-isolated (LRI ... PDI) so Arabic-script locales cannot reorder the digits.
const upTo = (amount: string) => `Up to \u2066${amount}\u2069`;

const result = (over: Record<string, unknown> = {}) => parseAffordabilityResult({
    version: 1, verdict: 'yes', currency: 'GBP', item: 'headphones', price: 40, per: 'once',
    split_ways: null, your_share: null, window: 'until_next_money', window_days: 10, window_budget: 100,
    left_after: 60, per_day_after: 6, ceiling: 100, next_money_date: null,
    wait_until: null, daily_impact: null, yearly_cost: null, reason_code: 'fits_until_next_money', ...over,
}) as AffordabilityResultV1;

const REQUEST: ShoppingRequestV1 = {
    v: 1, intent: 'find', query: 'headphones', mustHaves: [], quantity: 1,
    priceMin: null, priceMax: { minor: 4000, inclusive: true }, currency: 'GBP', country: 'GB',
    condition: 'new', budgetSource: 'suggested',
};

const OFFER: ShoppingCardOffer = {
    id: 'o1', provider: 'parallel', url: 'https://shop.example/p/1', merchant: 'Currys',
    title: 'Sony WH-CH520 Wireless Headphones', condition: 'new', quantity: 1, currency: 'GBP',
    itemPriceMinor: 3599, deliveryMinor: 0, feesMinor: 0, totalMinor: 3599, totalComplete: true,
    availability: 'in_stock', whyItFits: '',
    evidence: { priceText: '£35.99', sourceObservedAt: null, retrievedAt: '2026-11-05T10:00:00Z' },
    verification: 'verified', affiliateUrl: null,
    impact: { kind: 'safe', remainingAfter: 64.01 },
};

const state = (over: Partial<ShoppingCardState> = {}): ShoppingCardState => ({
    status: 'ok', request: REQUEST, offers: [OFFER], unconfirmedDelivery: [], disclosure: '', source: 'shopping_search', ...over,
});

function setup(r: AffordabilityResultV1, props: Record<string, unknown> = {}, canLog = true) {
    return render(
        <AffordabilityResultCard result={r} userId="user-1" messageRef="msg-1" canLog={canLog} {...props} />,
    );
}

beforeEach(() => jest.clearAllMocks());

describe('out-of-date figures', () => {
    it('offers no new search once the money has moved', () => {
        const ui = setup(result(), { onFindOptions: jest.fn(), moneyChanged: true });
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
    });

    it('keeps the offers but drops "leaves £X"', () => {
        const fresh = setup(result(), { onFindOptions: jest.fn(), shopping: state() });
        expect(fresh.queryByText(/Leaves/)).toBeTruthy();
        const stale = setup(result(), { onFindOptions: jest.fn(), shopping: state(), moneyChanged: true });
        expect(stale.getByText('Sony WH-CH520 Wireless Headphones')).toBeTruthy();
        expect(stale.queryByText(/Leaves/)).toBeNull();
    });

    it('logging from the card ends the search offer straight away, before the context refreshes', async () => {
        jest.requireMock('../lib/supabase').supabase.rpc.mockResolvedValue({ data: { transaction_id: 't1', inserted: true }, error: null });
        const ui = setup(result(), { onFindOptions: jest.fn() });
        expect(ui.queryByTestId('affordability-find-options')).toBeTruthy();
        fireEvent.press(ui.getByRole('button', { name: /^Log / }));
        await waitFor(() => expect(ui.getByText('Logged to your spending.')).toBeTruthy());
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
    });

    it('offers no retry, which would search with the old cap', () => {
        const ui = setup(result(), { onFindOptions: jest.fn(), onRetrySearch: jest.fn(), shopping: state({ status: 'error', offers: [] }), moneyChanged: true });
        expect(ui.queryByText('Try again')).toBeNull();
    });
});


describe('"Find options" button', () => {
    it('is hidden when onFindOptions is not passed (flag off or not eligible), nothing shopping renders', () => {
        const ui = setup(result());
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
        expect(ui.queryByText('Find options')).toBeNull();
        expect(ui.queryByText('Find cheaper options')).toBeNull();
        expect(ui.queryByText('Options we found')).toBeNull();
    });

    it('stays hidden even if a search state is passed without onFindOptions', () => {
        const ui = setup(result(), { shopping: state() });
        expect(ui.queryByText('Options we found')).toBeNull();
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
    });

    it('says "Find options" on a yes and "Find cheaper options" on not_yet / yes_if', () => {
        expect(setup(result(), { onFindOptions: jest.fn() }).getByText('Find options')).toBeTruthy();
        const notYet = result({ verdict: 'not_yet', price: 50, ceiling: 30, window_budget: 30, left_after: null, reason_code: 'over_ceiling' });
        expect(setup(notYet, { onFindOptions: jest.fn() }).getByText('Find cheaper options')).toBeTruthy();
        const yesIf = result({ verdict: 'yes_if', reason_code: 'uses_future_days' });
        expect(setup(yesIf, { onFindOptions: jest.fn() }).getByText('Find cheaper options')).toBeTruthy();
    });

    it('is reachable by its accessibility label', () => {
        const ui = setup(result(), { onFindOptions: jest.fn() });
        expect(ui.getByLabelText('Find options')).toBeTruthy();
        expect(ui.getByRole('button', { name: 'Find options' })).toBeTruthy();
    });

    it('one tap calls onFindOptions exactly once', () => {
        const onFindOptions = jest.fn();
        const ui = setup(result(), { onFindOptions });
        expect(onFindOptions).not.toHaveBeenCalled();
        fireEvent.press(ui.getByTestId('affordability-find-options'));
        expect(onFindOptions).toHaveBeenCalledTimes(1);
    });

    it('rendering never starts a search by itself', () => {
        const onFindOptions = jest.fn();
        const ui = setup(result(), { onFindOptions });
        ui.rerender(
            <AffordabilityResultCard result={result()} userId="user-1" messageRef="msg-1" canLog onFindOptions={onFindOptions} />,
        );
        expect(onFindOptions).not.toHaveBeenCalled();
        expect(mockInvokeAuthed).not.toHaveBeenCalled();
    });

    it('does not compete with Log: Log stays the only filled button and comes first', () => {
        const ui = setup(result(), { onFindOptions: jest.fn() });
        const log = ui.getByLabelText(/^Log /);
        const find = ui.getByTestId('affordability-find-options');
        expect(log).toBeTruthy();
        const order = ui.getByTestId('affordability-result-card').findAll(() => true)
            .map((n: { props: Record<string, unknown> }) => n.props.testID ?? n.props.accessibilityLabel);
        const logAt = order.findIndex((x: unknown) => typeof x === 'string' && x.startsWith('Log '));
        expect(logAt).toBeGreaterThanOrEqual(0);
        expect(logAt).toBeLessThan(order.indexOf('affordability-find-options'));
        // The find action is outlined on a faint wash: Log stays the only filled button.
        const flat = Object.assign({}, ...[find.props.style].flat(Infinity).filter(Boolean));
        expect(flat.backgroundColor).toBe('rgba(16,185,129,0.07)');
    });

    it('is offered on a reloaded answer too (no Log there)', () => {
        const ui = setup(result(), { onFindOptions: jest.fn() }, false);
        expect(ui.queryByLabelText(/^Log /)).toBeNull();
        expect(ui.getByText('Find options')).toBeTruthy();
    });
});

describe('after the search starts', () => {
    it('loading replaces the button with the progress row', () => {
        const ui = setup(result(), { onFindOptions: jest.fn(), shopping: state({ status: 'loading', offers: [] }) });
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
        expect(ui.getByText('Searching shops')).toBeTruthy();
    });

    it('shows the offers in place of the button and opens one on tap', () => {
        const onOfferPress = jest.fn();
        const ui = setup(result(), { onFindOptions: jest.fn(), shopping: state(), onOfferPress });
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
        expect(ui.getByText('Options we found')).toBeTruthy();
        fireEvent.press(ui.getByText('Sony WH-CH520 Wireless Headphones'));
        expect(onOfferPress).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }));
    });

    it('error offers "Try again", which calls onRetrySearch', () => {
        const onRetrySearch = jest.fn();
        const ui = setup(result(), { onFindOptions: jest.fn(), shopping: state({ status: 'error', offers: [] }), onRetrySearch });
        fireEvent.press(ui.getByText('Try again'));
        expect(onRetrySearch).toHaveBeenCalledTimes(1);
    });

    it('writes the wait-until date day first, not in US order', () => {
        const { shortDate } = jest.requireActual('../components/chat/ActionProposalCard');
        expect(shortDate('2026-11-07')).toMatch(/^Sat,? 7 Nov$/);
    });

    describe('changing the search with a tap', () => {
        const REQ = { ...state().request!, query: 'shoes', priceMax: { minor: 6000, inclusive: true }, budgetSource: 'stated' as const };
        const found = (request = REQ) => state({ status: 'ok', request });
        const nothing = () => state({ status: 'empty', offers: [], request: REQ });

        it('searches straight away for a lower limit, with no typing', () => {
            const onAdjustSearch = jest.fn();
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: found(), originalSearch: REQ, onAdjustSearch });
            fireEvent.press(ui.getByLabelText(upTo('£40')));
            expect(onAdjustSearch).toHaveBeenCalledWith(expect.objectContaining({ query: 'shoes', priceMax: { minor: 4000, inclusive: true } }));
            expect(ui.queryByTestId('refine-search-input')).toBeNull();
        });

        it('searches straight away for a kind of item, keeping the limit', () => {
            const onAdjustSearch = jest.fn();
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: found(), originalSearch: REQ, onAdjustSearch });
            fireEvent.press(ui.getByText('Trainers'));
            expect(onAdjustSearch).toHaveBeenCalledWith(expect.objectContaining({ query: 'Trainers', priceMax: { minor: 6000, inclusive: true } }));
        });

        it('can go back to what was first asked for', () => {
            const onAdjustSearch = jest.fn();
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: found({ ...REQ, query: 'Trainers' }), originalSearch: REQ, onAdjustSearch });
            fireEvent.press(ui.getByText('Shoes'));
            expect(onAdjustSearch).toHaveBeenCalledWith(expect.objectContaining({ query: 'Shoes' }));
        });

        it('shows the current choice as selected', () => {
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: found(), originalSearch: REQ, onAdjustSearch: jest.fn() });
            expect(ui.getByLabelText(upTo('£60')).props.accessibilityState.selected).toBe(true);
            expect(ui.getByLabelText('Shoes').props.accessibilityState.selected).toBe(true);
        });

        it('keeps the keyboard away until "Something else" is tapped', () => {
            const onAdjustSearch = jest.fn();
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: nothing(), originalSearch: REQ, onAdjustSearch });
            expect(ui.queryByTestId('refine-search-input')).toBeNull();
            fireEvent.press(ui.getByText('Something else'));
            fireEvent.changeText(ui.getByTestId('refine-search-input'), '  black trainers ');
            fireEvent.press(ui.getByTestId('refine-search-submit'));
            expect(onAdjustSearch).toHaveBeenCalledWith(expect.objectContaining({ query: 'black trainers' }));
        });

        it('is not there during the first search: nothing has been found to adjust yet', () => {
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: state({ status: 'loading', offers: [], request: REQ }), originalSearch: REQ, onAdjustSearch: jest.fn() });
            expect(ui.queryByTestId('adjust-search')).toBeNull();
        });

        it('stays mounted but disabled while a re-search is running, so the card does not jump', () => {
            const onAdjustSearch = jest.fn();
            const props = { onFindOptions: jest.fn(), originalSearch: REQ, onAdjustSearch };
            const ui = setup(result(), { ...props, shopping: nothing() });
            ui.rerender(<AffordabilityResultCard result={result()} userId="user-1" messageRef="msg-1" canLog {...props} shopping={state({ status: 'loading', offers: [], request: REQ })} />);
            expect(ui.getByTestId('adjust-search')).toBeTruthy();
            fireEvent.press(ui.getByLabelText('Trainers'));
            fireEvent.press(ui.getByLabelText(upTo('£40')));
            expect(onAdjustSearch).not.toHaveBeenCalled();
            expect(ui.getByLabelText('Trainers').props.accessibilityState.disabled).toBe(true);
        });

        it('keeps what was typed under "Something else" when a search starts and finishes', () => {
            const props = { onFindOptions: jest.fn(), originalSearch: REQ, onAdjustSearch: jest.fn() };
            const ui = setup(result(), { ...props, shopping: nothing() });
            fireEvent.press(ui.getByText('Something else'));
            fireEvent.changeText(ui.getByTestId('refine-search-input'), 'green trainers');
            ui.rerender(<AffordabilityResultCard result={result()} userId="user-1" messageRef="msg-1" canLog {...props} shopping={state({ status: 'loading', offers: [], request: REQ })} />);
            expect(ui.getByTestId('refine-search-input').props.value).toBe('green trainers');
            ui.rerender(<AffordabilityResultCard result={result()} userId="user-1" messageRef="msg-1" canLog {...props} shopping={nothing()} />);
            expect(ui.getByTestId('refine-search-input').props.value).toBe('green trainers');
        });

        it('asks Atlas afresh when the money has moved, because the limit is out of date', () => {
            const onRefineSearch = jest.fn();
            const ui = setup(result(), { onFindOptions: jest.fn(), shopping: found(), moneyChanged: true, onRefineSearch, originalSearch: REQ, onAdjustSearch: jest.fn() });
            expect(ui.queryByTestId('adjust-search')).toBeNull();
            fireEvent.press(ui.getByText('Refine search'));
            expect(onRefineSearch).toHaveBeenCalledTimes(1);
        });
    });

    it('empty offers "Refine search", which calls onRefineSearch', () => {
        const onRefineSearch = jest.fn();
        const ui = setup(result(), { onFindOptions: jest.fn(), shopping: state({ status: 'empty', offers: [] }), onRefineSearch });
        fireEvent.press(ui.getByText('Refine search'));
        expect(onRefineSearch).toHaveBeenCalledTimes(1);
    });
});

describe('every status has a next step or says why there is none', () => {
    const open = (status: ShoppingCardState['status'], props: Record<string, unknown> = {}) =>
        setup(result(), {
            onFindOptions: jest.fn(), onRefineSearch: jest.fn(), onRetrySearch: jest.fn(),
            shopping: state({ status, offers: [] }), ...props,
        });

    it('disabled: a plain line and no button (nothing that does nothing)', () => {
        const ui = open('disabled');
        expect(ui.getByText("Shop search isn't available right now.")).toBeTruthy();
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
        expect(ui.queryByText('Refine search')).toBeNull();
        expect(ui.queryByText('Try again')).toBeNull();
    });

    it('unsupported_market: a plain line and no button', () => {
        const ui = open('unsupported_market');
        expect(ui.getByText("Shop search isn't available in your country yet.")).toBeTruthy();
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
        expect(ui.queryByText('Refine search')).toBeNull();
    });

    it('offline: says so, offers Try again, and the verdict stays usable', () => {
        const onRetrySearch = jest.fn();
        const ui = open('offline', { onRetrySearch });
        expect(ui.getByText("You're offline. Connect to search shops.")).toBeTruthy();
        expect(ui.getByLabelText(/^Log /)).toBeTruthy();
        fireEvent.press(ui.getByText('Try again'));
        expect(onRetrySearch).toHaveBeenCalledTimes(1);
    });

    it('rate_limited: a plain line, no dead button', () => {
        const ui = open('rate_limited');
        expect(ui.getByText("You've used today's shop searches. Try again tomorrow.")).toBeTruthy();
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
        expect(ui.queryByText('Try again')).toBeNull();
    });

    it('with no onFindOptions (switched off for the session) a stale state still renders nothing', () => {
        const ui = setup(result(), { shopping: state({ status: 'disabled', offers: [] }) });
        expect(ui.queryByText("Shop search isn't available right now.")).toBeNull();
        expect(ui.queryByTestId('affordability-find-options')).toBeNull();
    });
});

describe('translations', () => {
    it('"Find options" and "Find cheaper options" are in the offers module and translated in all seven languages', () => {
        expect(PRODUCT_OFFERS_UI_STRINGS).toEqual(expect.arrayContaining(['Find options', 'Find cheaper options']));
        for (const lang of SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en')) {
            const table = getAutoTranslations(lang) ?? {};
            for (const src of ['Find options', 'Find cheaper options']) {
                expect(table[src]).toBeTruthy();
                expect(table[src]).not.toBe(src);
                expect(PRODUCT_OFFERS_TRANSLATIONS[lang]?.[src]).toBe(table[src]);
            }
        }
    });
});
