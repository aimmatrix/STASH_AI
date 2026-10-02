import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { PlanHomeSection } from '../components/plan/PlanHomeSection';
import { PlanProCard } from '../components/plan/PlanProCard';
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ isRtl: false }) }));

const mockPro = { viewerIsPro: false };
const mockPaywall = jest.fn();
const mockOffer = jest.fn();
const mockSnoozed = jest.fn();
const mockSnooze = jest.fn();
const mockSubscription = jest.fn();
let mockPromo = false;
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro, openGlobalPaywall: (...args: unknown[]) => mockPaywall(...args) }));
jest.mock('../lib/subscription', () => ({ getCurrentOffering: () => mockOffer(), getSubscriptionStatus: () => mockSubscription() }));
jest.mock('../lib/promo', () => ({ isPromoWindowActive: () => mockPromo, promoPhase: () => mockPromo ? 'active' : 'over' }));
jest.mock('../lib/plan/planHome', () => ({ isProCardSnoozed: () => mockSnoozed(), snoozeProCard: () => mockSnooze() }));

beforeEach(() => {
    mockPro.viewerIsPro = false; mockPromo = false;
    mockOffer.mockResolvedValue({ availablePackages: [{ identifier: 'student_annual', packageType: 'ANNUAL', product: { identifier: 'stash_ai_pro_student_annual', priceString: '£29.99' } }] });
    mockSnoozed.mockResolvedValue(false); mockSnooze.mockResolvedValue(undefined);
    mockSubscription.mockResolvedValue({ expiresAt: new Date(2026, 9, 8), customerInfo: { entitlements: { active: { stash_ai_pro: { periodType: 'TRIAL' } } } } });
    mockPaywall.mockClear();
});

test('ready plan accounts get the compact headline and See plans, retaining paywall and snooze behavior', async () => {
    const ui = render(<PlanHomeSection planStatus="ready" />);
    fireEvent.press(await ui.findByRole('button', { name: 'See plans' }));
    expect(mockPaywall).toHaveBeenCalledWith('weeklyPlan');
    expect(ui.getByText('Keep your plan current with Pro')).toBeTruthy();
    expect(ui.queryByText('a year · see plans for offer terms')).toBeNull();
    fireEvent.press(ui.getByRole('button', { name: 'Not now' }));
    expect(mockSnooze).toHaveBeenCalled();
    expect(ui.queryByText('Keep your plan current with Pro')).toBeNull();
});

test.each(['none', 'loading', 'expired', 'error'] as const)('%s keeps the existing no-Pro-ask audience', async planStatus => {
    const ui = render(<PlanHomeSection planStatus={planStatus} />);
    await act(async () => {});
    expect(ui.queryByText('See plans')).toBeNull();
});

test('a missing offering, a snooze, and a paid entitlement each keep the ask hidden', async () => {
    for (const state of ['missing', 'snoozed', 'paid']) {
        mockOffer.mockResolvedValue(state === 'missing' ? null : { availablePackages: [{ packageType: 'ANNUAL', product: { priceString: '£39.99' } }] });
        mockSnoozed.mockResolvedValue(state === 'snoozed');
        const ui = render(<PlanProCard isPro={state === 'paid'} />);
        await act(async () => {});
        expect(ui.queryByText('See plans')).toBeNull();
        ui.unmount();
    }
});

test('trial expiry still comes from the entitlement detail', async () => {
    mockPro.viewerIsPro = true;
    const ui = render(<PlanHomeSection planStatus="ready" />);
    expect(await ui.findByText('7 days free · ends 8 October')).toBeTruthy();
    expect(ui.queryByText('See plans')).toBeNull();
});

test('promo eligibility still wins over the trial strip and paid subscribers see no promotion', async () => {
    mockPromo = true;
    const ui = render(<PlanProCard isPro isTrial />);
    expect(ui.getByText('Everything is free until 30 September')).toBeTruthy();
    ui.rerender(<PlanProCard isPro isTrial={false} />);
    expect(ui.queryByText('Everything is free until 30 September')).toBeNull();
    await act(async () => {});
});
