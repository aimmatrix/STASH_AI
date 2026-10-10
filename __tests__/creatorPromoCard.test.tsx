import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { CreatorPromoCard } from '../components/CreatorPromoCard';
const mockGet = jest.fn();
const mockRedeem = jest.fn();
const mockRefresh = jest.fn();
const mockStart = jest.fn();
const mockRelease = jest.fn();
const TERMS = '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';
jest.mock('../lib/creatorPromo', () => ({
  CREATOR_RENEWAL_TERMS_TEMPLATE: TERMS,
  clampCreatorCode: (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32),
  getCreatorPromo: () => mockGet(), redeemCreatorPromo: (...args: unknown[]) => mockRedeem(...args),
  refreshCreatorPromo: (...args: unknown[]) => mockRefresh(...args), startCreatorTrial: (...args: unknown[]) => mockStart(...args),
  releaseCreatorPromo: () => mockRelease(),
  creatorPromoError: (status: string) => status === 'not_started'
    ? 'This creator code becomes available on {date}, after the current free-Pro promotion ends.'
    : `Code unavailable. Try again. [${status}]`,
}));
jest.mock('../components/auth/AuthUI', () => {
  const { TextInput, Text } = jest.requireActual('react-native');
  return { AuthField: ({label,...props}: any) => <TextInput accessibilityLabel={label} {...props} />,
    AuthError: ({message}: any) => <Text>{message}</Text> };
});
// lib/analytics pulls lib/posthog → expo-constants, which cannot load under jest.
const mockCreatorCodeRedeemed = jest.fn();
const mockRecordCodeTouch = jest.fn();
jest.mock('../lib/analytics', () => ({
  Analytics: { creatorCodeRedeemed: (...args: unknown[]) => mockCreatorCodeRedeemed(...args) },
}));
// The touch rules live in lib/installAttribution.ts; the card only records one.
jest.mock('../lib/installAttributionCapture', () => ({
  recordCodeTouch: (...args: unknown[]) => mockRecordCodeTouch(...args),
}));
const PENDING_GIFT = { status:'pending', code:'JSMCC', delivery:'app_store', offer_mode:'gift', apple_code:'JSMCC' };
beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({status:'none'});
  mockStart.mockResolvedValue({ outcome: 'started' });
});
const SHOWN_TERMS = TERMS.replace('{price}', '£6.99').replace('{period}', 'month');
test('code is captured before signup without claiming or granting access', () => {
  const onChangeCode = jest.fn();
  const ui = render(<CreatorPromoCard code="" onChangeCode={onChangeCode} userId={null} />);
  fireEvent.changeText(ui.getByLabelText('Creator code (optional)'), 'jsmcc');
  expect(onChangeCode).toHaveBeenCalledWith('JSMCC');
  expect(mockGet).not.toHaveBeenCalled();
  expect(mockRedeem).not.toHaveBeenCalled();
});
test('a gift hand-off stays pending until a verified confirmation arrives', async () => {
  const onConfirmed = jest.fn();
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  mockRefresh.mockResolvedValue({status:'confirmed',code:'JSMCC',creator:'JSMCC',offer_mode:'gift',pro_until:'2099-11-01T00:00:00Z'});
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" onConfirmed={onConfirmed} />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
  expect(mockStart).not.toHaveBeenCalled();
  fireEvent.press(ui.getByText('Redeem gift in App Store'));
  await waitFor(() => expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ code: 'JSMCC' }), 'user1'));
  await waitFor(() => expect(ui.getByText('Waiting for your store to confirm the offer. Confirmation can take a moment.')).toBeTruthy());
  expect(onConfirmed).not.toHaveBeenCalled();
  expect(ui.queryByText('Your creator offer is confirmed')).toBeNull();
  fireEvent.press(ui.getByText('Check redemption'));
  await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
  expect(ui.getByText(/^Offer access ends .*2099\.$/)).toBeTruthy();
  expect(onConfirmed).toHaveBeenCalledTimes(1);
  expect(ui.queryByText('Check redemption')).toBeNull();
});
test('a renewing trial shows the one-month terms and price before checkout can start', async () => {
  mockRedeem.mockResolvedValue({ status:'pending', code:'JSMCC', delivery:'app_store', offer_mode:'renewing_trial',
    apple_code:'JSMCC', renewal_terms:SHOWN_TERMS, renewal_price:'£6.99', renewal_period:'month' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  // Not before the server says so: the typed code could equally be a gift.
  expect(ui.queryByText(/eligible subscription/)).toBeNull();
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Start your free month')).toBeTruthy());
  expect(ui.getByText('Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.')).toBeTruthy();
  expect(ui.getByText(SHOWN_TERMS)).toBeTruthy();
  expect(mockStart).not.toHaveBeenCalled();
});

test('a pre-launch code explains its actual date and cannot start store checkout', async () => {
  mockRedeem.mockResolvedValue({ status:'not_started', code:'JSMCC', starts_at:'2026-11-15T00:00:00Z' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText(
    'This creator code becomes available on November 15, 2026, after the current free-Pro promotion ends.',
  )).toBeTruthy());
  expect(ui.queryByText('Start your free month')).toBeNull();
  expect(ui.queryByText('Redeem gift in App Store')).toBeNull();
  expect(mockStart).not.toHaveBeenCalled();
});

test('MIS-SELLING INVARIANT: the sentence compared before checkout is the sentence on screen', async () => {
  mockRedeem.mockResolvedValue({ status:'pending', code:'JSMCC', delivery:'app_store', offer_mode:'renewing_trial',
    apple_code:'JSMCC', renewal_terms:SHOWN_TERMS, renewal_price:'£6.99', renewal_period:'month' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Start your free month')).toBeTruthy());
  // Read the disclosure OFF THE SCREEN rather than restating it, so this test
  // cannot pass while the rendered price and the compared price diverge.
  const onScreen = ui.getByText(/^1 month free, then/).props.children as string;
  fireEvent.press(ui.getByText('Start your free month'));
  await waitFor(() => expect(mockStart).toHaveBeenCalled());
  expect(mockStart.mock.calls[0][0].renewal_terms).toBe(onScreen);
  expect(onScreen).toContain('£6.99');
});
test('once the store hand-off has begun, moving on is explained as safe rather than as giving the offer up', async () => {
  const onSkip = jest.fn();
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  mockRefresh.mockResolvedValue(PENDING_GIFT);
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" onSkip={onSkip} />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
  // Before the store opens there is nothing in flight, so no reassurance is shown.
  expect(ui.queryByText(/Already finished in your store/)).toBeNull();
  fireEvent.press(ui.getByText('Redeem gift in App Store'));
  await waitFor(() => expect(ui.getByText(/Waiting for your store/)).toBeTruthy());
  expect(ui.getByText(/Already finished in your store\? You can continue now/)).toBeTruthy();
  fireEvent.press(ui.getByText('Continue without this offer'));
  expect(onSkip).toHaveBeenCalledTimes(1);
});
test('a failed request keeps retry and an explicit skip available', async () => {
  const onSkip = jest.fn();
  const onConfirmed = jest.fn();
  mockRedeem.mockRejectedValue(new Error('Connection lost. Try again.'));
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" onSkip={onSkip} onConfirmed={onConfirmed} />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Connection lost. Try again.')).toBeTruthy());
  expect(ui.getByText('Check creator code')).toBeTruthy();
  fireEvent.press(ui.getByText('Continue without this offer'));
  expect(onSkip).toHaveBeenCalledTimes(1);
  expect(onConfirmed).not.toHaveBeenCalled();
});
test('an account can recover a pending code after losing its local draft', async () => {
  mockGet.mockResolvedValue({status:'pending',code:'JSMCC',delivery:'app_store',offer_mode:'renewing_trial'});
  const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(ui.getByDisplayValue('JSMCC')).toBeTruthy());
  expect(ui.getByText('Check redemption')).toBeTruthy();
  // Terms were never shown on this device, so checkout cannot start yet.
  expect(ui.getByText('Check creator code')).toBeTruthy();
  expect(ui.queryByText('Start your free month')).toBeNull();
});

describe('creator attribution (W8)', () => {
  test('a claim the account already had when the card loaded is never reported', async () => {
    mockGet.mockResolvedValue({ status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'gift',
      pro_until:'2099-11-01T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(mockCreatorCodeRedeemed).not.toHaveBeenCalled();
    expect(mockRecordCodeTouch).not.toHaveBeenCalled();
  });

  test('a pending claim recovered on mount is not reported, even when checked again; its confirmation is', async () => {
    mockGet.mockResolvedValue(PENDING_GIFT);
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByDisplayValue('JSMCC')).toBeTruthy());
    expect(mockCreatorCodeRedeemed).not.toHaveBeenCalled();
    expect(mockRecordCodeTouch).not.toHaveBeenCalled();

    // The same pending claim, checked again after a restart, is the redemption
    // an earlier session already reported.
    mockRefresh.mockResolvedValueOnce({ ...PENDING_GIFT });
    fireEvent.press(ui.getByText('Check redemption'));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
    expect(mockCreatorCodeRedeemed).not.toHaveBeenCalled();
    expect(mockRecordCodeTouch).not.toHaveBeenCalled();

    // Its confirmation happens on this card, so it is reported, once.
    mockRefresh.mockResolvedValueOnce({ status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'gift',
      pro_until:'2099-11-01T00:00:00Z' });
    fireEvent.press(ui.getByText('Check redemption'));
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(mockCreatorCodeRedeemed).toHaveBeenCalledTimes(1);
    expect(mockCreatorCodeRedeemed).toHaveBeenLastCalledWith({ code:'JSMCC', status:'confirmed' });
  });

  test('offline on load, the redeem goes straight to the server without re-reading the claim first', async () => {
    const CONFIRMED = { status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'gift',
      pro_until:'2099-11-01T00:00:00Z' };
    mockGet.mockRejectedValueOnce(new Error('Could not check your creator offer. Please try again.'));
    // A second read would hang: the redeem must neither make one nor wait on it.
    mockGet.mockImplementation(() => new Promise(() => {}));
    // The server answers a code already on the account with that same claim.
    mockRedeem.mockResolvedValue(CONFIRMED);
    const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockRedeem).toHaveBeenCalledTimes(1);
    // Accepted trade-off (W8 review, 23 Sep): with the load read lost, a claim
    // the account already had is reported as this redemption, once.
    expect(mockCreatorCodeRedeemed).toHaveBeenCalledTimes(1);
  });

  test('offline on load, a fresh redemption is still reported', async () => {
    mockGet.mockRejectedValueOnce(new Error('Could not check your creator offer. Please try again.'));
    mockRedeem.mockResolvedValue(PENDING_GIFT);
    const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(mockCreatorCodeRedeemed).toHaveBeenCalledTimes(1));
    expect(mockCreatorCodeRedeemed).toHaveBeenLastCalledWith({ code:'JSMCC', status:'pending' });
    expect(mockRecordCodeTouch).toHaveBeenCalledWith('creator', 'JSMCC');
  });

  test('redeeming on the card reports pending, then confirmed, once each, with the creator source', async () => {
    mockRedeem.mockResolvedValue(PENDING_GIFT);
    mockRefresh.mockResolvedValue({ status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'gift',
      pro_until:'2099-11-01T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="jsmcc" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(mockCreatorCodeRedeemed).toHaveBeenCalledTimes(1));
    expect(mockCreatorCodeRedeemed).toHaveBeenLastCalledWith({ code:'JSMCC', status:'pending' });
    expect(mockRecordCodeTouch).toHaveBeenCalledWith('creator', 'JSMCC');

    // Checking the same pending claim again is not a second redemption.
    await waitFor(() => expect(ui.getByText('Check redemption')).toBeTruthy());
    mockRefresh.mockResolvedValueOnce({ ...PENDING_GIFT });
    fireEvent.press(ui.getByText('Check redemption'));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    // Settled (not busy) again before the next check.
    await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
    expect(mockCreatorCodeRedeemed).toHaveBeenCalledTimes(1);

    fireEvent.press(ui.getByText('Check redemption'));
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(mockCreatorCodeRedeemed).toHaveBeenCalledTimes(2);
    expect(mockCreatorCodeRedeemed).toHaveBeenLastCalledWith({ code:'JSMCC', status:'confirmed' });
    // Counts and states only: the payload is the code and the status, nothing else.
    for (const [props] of mockCreatorCodeRedeemed.mock.calls) expect(Object.keys(props).sort()).toEqual(['code', 'status']);
  });

  test('a refused code is never reported', async () => {
    mockRedeem.mockResolvedValue({ status:'not_started', code:'JSMCC', starts_at:'2026-11-15T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(mockRedeem).toHaveBeenCalled());
    await waitFor(() => expect(ui.getByText(/becomes available on/)).toBeTruthy());
    expect(mockCreatorCodeRedeemed).not.toHaveBeenCalled();
    expect(mockRecordCodeTouch).not.toHaveBeenCalled();
  });
});

test('DEFECT 2: recovery polling stops after ~30s instead of restarting on every tick', async () => {
  jest.useFakeTimers();
  // React Native's jest mock leaves AppState.currentState as a mock function, so
  // the interval's "only poll in the foreground" guard would never pass.
  const realCurrentState = Object.getOwnPropertyDescriptor(AppState, 'currentState');
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  try {
    mockRedeem.mockResolvedValue(PENDING_GIFT);
    // Each poll returns a NEW object: the old effect rebuilt its interval on
    // every one of these and polled forever.
    mockRefresh.mockImplementation(async () => ({ ...PENDING_GIFT }));
    const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(ui.getByText('Check creator code'));
    await act(async () => { await Promise.resolve(); });
    fireEvent.press(ui.getByText('Redeem gift in App Store'));
    await act(async () => { await Promise.resolve(); });
    mockRefresh.mockClear();
    // 20 ticks (100s) — the budget is 6 polls over ~30s.
    for (let i = 0; i < 20; i++) await act(async () => { await jest.advanceTimersByTimeAsync(5000); });
    // Bounded AND non-zero: a poll that never ran would pass a cap-only assertion.
    expect(mockRefresh.mock.calls.length).toBeGreaterThan(0);
    expect(mockRefresh.mock.calls.length).toBeLessThanOrEqual(6);
    // The AppState foreground route still works after the interval gives up.
    const listener = (AppState.addEventListener as jest.Mock).mock.calls.at(-1)?.[1];
    mockRefresh.mockClear();
    await act(async () => { listener?.('active'); await Promise.resolve(); });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  } finally {
    if (realCurrentState) Object.defineProperty(AppState, 'currentState', realCurrentState);
    jest.useRealTimers();
  }
});

test('DEFECT 1: busy always returns to false — on unmount and on a purchase that never settles', async () => {
  const onBusyChange = jest.fn();
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  mockStart.mockImplementation(() => new Promise(() => { /* a store sheet that never returns */ }));
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1"
    onBusyChange={onBusyChange} onSkip={jest.fn()} />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
  onBusyChange.mockClear();
  fireEvent.press(ui.getByText('Redeem gift in App Store'));
  await waitFor(() => expect(onBusyChange).toHaveBeenCalledWith(true));
  expect(onBusyChange).not.toHaveBeenCalledWith(false);
  // The escape hatch is local state, so a wedged purchase must not disable it.
  expect(ui.getByText('Continue without this offer').props.accessibilityState?.disabled).toBeFalsy();
  ui.unmount();
  expect(onBusyChange).toHaveBeenLastCalledWith(false);
});

test('DEFECT 3: an error over a recovered pending claim never erases it', async () => {
  // Claimed on an iPhone, opened on Android: the redeem answers with an error.
  mockGet.mockResolvedValue({ status:'pending', code:'JSMCC', delivery:'app_store', offer_mode:'gift' });
  mockRedeem.mockResolvedValue({ status:'delivery_mismatch', code:'JSMCC', delivery:'app_store' });
  const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(ui.getByDisplayValue('JSMCC')).toBeTruthy());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText(/delivery_mismatch/)).toBeTruthy());
  // The claim, its code and the button that finishes it all survive the error.
  expect(ui.getByDisplayValue('JSMCC')).toBeTruthy();
  expect(ui.getByText('Check redemption')).toBeTruthy();
  expect(ui.getByText('Check creator code').props.accessibilityState?.disabled).toBeFalsy();
  // The recovered claim's delivery is passed back, so the client never
  // re-redeems as the wrong store.
  expect(mockRedeem).toHaveBeenCalledWith('JSMCC', 'user1', 'app_store');
});

test('DEFECT 6: a code typed against an already-linked account is not silently swallowed', async () => {
  const onConfirmed = jest.fn();
  mockGet.mockResolvedValue({ status:'confirmed', code:'OLIVIA14', creator:'Olivia', offer_mode:'gift',
    pro_until:'2099-11-01T00:00:00Z' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" onConfirmed={onConfirmed} />);
  await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
  expect(ui.getByText(/the code you entered was not applied/)).toBeTruthy();
  // The gate still clears: the account genuinely has an offer, so saving must
  // not be blocked forever.
  expect(onConfirmed).toHaveBeenCalledTimes(1);
});

test('DEFECT 7: changed terms refresh themselves in place, with no extra server attempt', async () => {
  mockRedeem.mockResolvedValue({ status:'pending', code:'JSMCC', delivery:'app_store', offer_mode:'renewing_trial',
    apple_code:'JSMCC', renewal_terms:SHOWN_TERMS, renewal_price:'£6.99', renewal_period:'month' });
  const newTerms = TERMS.replace('{price}', '£7.99').replace('{period}', 'month');
  mockStart.mockResolvedValue({ outcome:'terms_changed', terms:newTerms, price:'£7.99', period:'month' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Start your free month')).toBeTruthy());
  expect(mockRedeem).toHaveBeenCalledTimes(1);
  fireEvent.press(ui.getByText('Start your free month'));
  await waitFor(() => expect(ui.getByText(newTerms)).toBeTruthy());
  expect(ui.getByText(/The renewal price changed/)).toBeTruthy();
  // No redemption attempt spent recovering from the mismatch, and the next tap
  // compares the price that is now on screen.
  expect(mockRedeem).toHaveBeenCalledTimes(1);
  mockStart.mockResolvedValue({ outcome:'started' });
  fireEvent.press(ui.getByText('Start your free month'));
  await waitFor(() => expect(mockStart.mock.calls.at(-1)?.[0].renewal_terms).toBe(newTerms));
});

test('DEFECT 8: a cancelled store purchase produces no error UI', async () => {
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  mockStart.mockResolvedValue({ outcome:'cancelled' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
  fireEvent.press(ui.getByText('Redeem gift in App Store'));
  await waitFor(() => expect(mockStart).toHaveBeenCalled());
  expect(ui.queryByText(/Waiting for your store/)).toBeNull();
  expect(ui.queryByText(/cancel/i)).toBeNull();
  expect(ui.getByText('Redeem gift in App Store')).toBeTruthy();
});

test('an expired confirmed offer is described in the past tense', async () => {
  mockGet.mockResolvedValue({ status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'gift',
    pro_until:'2020-01-05T00:00:00Z' });
  const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(ui.getByText('Your creator offer has ended')).toBeTruthy());
  expect(ui.getByText(/^Offer access ended .*2020\.$/)).toBeTruthy();
  expect(ui.queryByText(/^Offer access ends /)).toBeNull();
});

// ── A gift banked before its start date (JSMCC during the all-Pro promotion) ──
// The claim is confirmed the moment it is made, but the month begins on
// 2026-10-01. Without the scheduled panel the card says only "Offer access ends
// 1 November", six weeks out, with nothing to explain why — and because the
// promotion already makes the claimer Pro, absolutely nothing else on screen
// changes to show the code worked.
const BANKED = {
  status: 'confirmed', code: 'JSMCC', creator: 'JSMCC', offer_mode: 'gift', delivery: 'gift',
  starts_at: '2026-10-01T00:00:00Z', pro_until: '2026-11-01T00:00:00Z',
};
test('a banked gift says when the free month starts, not just when it ends', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-09-19T12:00:00Z'));
  try {
    const onConfirmed = jest.fn();
    mockGet.mockResolvedValue(BANKED);
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" onConfirmed={onConfirmed} />);
    await waitFor(() => expect(ui.getByText('Your free month is saved')).toBeTruthy());
    // Formatted from a UTC midnight boundary: under TZ=America/Los_Angeles a
    // local-time format would read "September 30" and "October 31" instead.
    expect(ui.getByText(/^Your free month starts .*October.*2026.* and ends .*November.*2026\.$/)).toBeTruthy();
    expect(ui.queryByText(/September/)).toBeNull();
    expect(ui.getByText('Everything in Stash is free right now, so your month is saved for later.')).toBeTruthy();
    // The bare end date on its own would read as "access ends in six weeks".
    expect(ui.queryByText(/^Offer access ends/)).toBeNull();
    expect(ui.queryByText('Your creator offer is confirmed')).toBeNull();
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});
test('once the month is running the card goes back to the plain end date', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-10-09T12:00:00Z'));
  try {
    mockGet.mockResolvedValue(BANKED);
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(ui.getByText(/^Offer access ends .*November.*2026\.$/)).toBeTruthy();
    expect(ui.queryByText(/October 31/)).toBeNull();
    expect(ui.queryByText('Your free month is saved')).toBeNull();
  } finally { jest.useRealTimers(); }
});
test('before the server answers, the card promises neither a gift nor a subscription', () => {
  const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId={null} />);
  expect(ui.getByText('Free Stash Pro from your creator. Enter the code they gave you.')).toBeTruthy();
  // This is what every JSMCC redeemer used to read first: a renewal price and a
  // subscription that a gift never has.
  expect(ui.queryByText(/eligible subscription/)).toBeNull();
});

describe('gift length wording', () => {
  test('a 7-day gift says 7 days, never a month', async () => {
    mockGet.mockResolvedValue({ status:'confirmed', code:'HAMZIZI', creator:'Hamzizi', offer_mode:'gift', gift_days:7,
      starts_at:'2026-10-07T00:00:00Z', pro_until:'2099-10-14T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(ui.getByText('7 days of Stash Pro, free. This gift ends automatically with no charge.')).toBeTruthy();
    expect(ui.getByText('Offer access ends October 14, 2099.')).toBeTruthy();
    expect(ui.queryByText(/month/i)).toBeNull();
  });

  test('JSMCC stays one month', async () => {
    mockGet.mockResolvedValue({ status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'gift', gift_days:null,
      starts_at:'2026-10-01T00:00:00Z', pro_until:'2099-11-01T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(ui.getByText('Offer access ends November 1, 2099.')).toBeTruthy();
    expect(ui.getByText('One month of Stash Pro, free. This gift ends automatically with no charge.')).toBeTruthy();
    expect(ui.queryByText(/\bdays\b/)).toBeNull();
  });

  test('before a code is typed the card promises no length', async () => {
    mockGet.mockResolvedValue({ status:'none' });
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Free Stash Pro from your creator. Enter the code they gave you.')).toBeTruthy());
    expect(ui.queryByText(/month/i)).toBeNull();
  });
});

// ── A store trial with its own length (QUIET = 7 days, card-backed) ─────────
// The same renewing-trial path as a month, but every sentence the customer reads
// before and after the store sheet has to say days and trial: promising "a free
// month" for a 7-day offer would be mis-selling.
describe('a 7-day store trial (trial_days)', () => {
  const { renewalTerms } = jest.requireActual('../lib/creatorTrialTerms') as typeof import('../lib/creatorTrialTerms');
  const SEVEN_TERMS = renewalTerms('£6.99', 'month', 7);
  const PENDING_SEVEN = { status:'pending', code:'QUIET', delivery:'app_store', offer_mode:'renewing_trial', trial_days:7,
    apple_code:'QUIET', renewal_terms:SEVEN_TERMS, renewal_price:'£6.99', renewal_period:'month' };

  test('the terms, label and button all say 7 days and trial, never a free month', async () => {
    mockRedeem.mockResolvedValue(PENDING_SEVEN);
    const ui = render(<CreatorPromoCard code="QUIET" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(ui.getByText('Start your free trial')).toBeTruthy());
    expect(ui.getByText('7 days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.')).toBeTruthy();
    expect(ui.getByText(SEVEN_TERMS)).toBeTruthy();
    expect(SEVEN_TERMS).toMatch(/^7 days free, then £6\.99 per month\./);
    expect(ui.queryByText(/free month/i)).toBeNull();
    expect(ui.queryByText(/one month|1 month/i)).toBeNull();
    expect(mockStart).not.toHaveBeenCalled();
  });

  test('MIS-SELLING INVARIANT: the 7-day sentence compared before checkout is the sentence on screen', async () => {
    mockRedeem.mockResolvedValue(PENDING_SEVEN);
    const ui = render(<CreatorPromoCard code="QUIET" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(ui.getByText('Start your free trial')).toBeTruthy());
    const onScreen = ui.getByText(/^7 days free, then/).props.children as string;
    fireEvent.press(ui.getByText('Start your free trial'));
    await waitFor(() => expect(mockStart).toHaveBeenCalled());
    expect(mockStart.mock.calls[0][0].renewal_terms).toBe(onScreen);
    expect(mockStart.mock.calls[0][0].trial_days).toBe(7);
  });

  test('changed terms are re-shown with the trial wording, not the month wording', async () => {
    mockRedeem.mockResolvedValue(PENDING_SEVEN);
    const newTerms = renewalTerms('£7.99', 'month', 7);
    mockStart.mockResolvedValue({ outcome:'terms_changed', terms:newTerms, price:'£7.99', period:'month' });
    const ui = render(<CreatorPromoCard code="QUIET" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    fireEvent.press(ui.getByText('Check creator code'));
    await waitFor(() => expect(ui.getByText('Start your free trial')).toBeTruthy());
    fireEvent.press(ui.getByText('Start your free trial'));
    await waitFor(() => expect(ui.getByText(newTerms)).toBeTruthy());
    expect(ui.getByText(/review them, then start your free trial\.$/)).toBeTruthy();
    expect(ui.queryByText(/free month/i)).toBeNull();
  });

  test('once confirmed it names the trial end date, not a free month', async () => {
    mockGet.mockResolvedValue({ status:'confirmed', code:'QUIET', creator:'Quiet', offer_mode:'renewing_trial', trial_days:7,
      starts_at:'2026-10-07T00:00:00Z', pro_until:'2099-10-14T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
    expect(ui.getByText('Your free trial ends October 14, 2099.')).toBeTruthy();
    expect(ui.getByText('7 days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.')).toBeTruthy();
    expect(ui.queryByText(/free month/i)).toBeNull();
  });

  test('an ended 7-day trial is described in the past tense', async () => {
    mockGet.mockResolvedValue({ status:'confirmed', code:'QUIET', creator:'Quiet', offer_mode:'renewing_trial', trial_days:7,
      starts_at:'2020-01-01T00:00:00Z', pro_until:'2020-01-08T00:00:00Z' });
    const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
    await waitFor(() => expect(ui.getByText('Your creator offer has ended')).toBeTruthy());
    expect(ui.getByText(/^Your free trial ended .*2020\.$/)).toBeTruthy();
    expect(ui.queryByText(/^Your free trial ends /)).toBeNull();
  });

  test('a code with no usable trial_days (null, 1, junk) keeps the month wording', async () => {
    for (const bad of [null, undefined, 1, 0, -3, 7.5, '7' as unknown as number]) {
      mockGet.mockResolvedValue({ status:'confirmed', code:'JSMCC', creator:'JSMCC', offer_mode:'renewing_trial', trial_days: bad,
        starts_at:'2026-10-07T00:00:00Z', pro_until:'2099-11-07T00:00:00Z' });
      const ui = render(<CreatorPromoCard code="" onChangeCode={jest.fn()} userId="user1" />);
      await waitFor(() => expect(ui.getByText('Your creator offer is confirmed')).toBeTruthy());
      expect(ui.getByText('Your free month ends November 7, 2099.')).toBeTruthy();
      expect(ui.queryByText(/free trial ends/i)).toBeNull();
      ui.unmount();
    }
  });
});

test('a checked but unconfirmed code can be swapped for a different one', async () => {
  const onChangeCode = jest.fn();
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  mockRelease.mockResolvedValue({ status: 'none' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={onChangeCode} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Use a different code')).toBeTruthy());
  fireEvent.press(ui.getByText('Use a different code'));
  await waitFor(() => expect(mockRelease).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(onChangeCode).toHaveBeenCalledWith(''));
  expect(ui.queryByText('Use a different code')).toBeNull();
  expect(ui.getByLabelText('Creator code (optional)').props.editable).toBe(true);
});

test('no code swap once the store sheet has opened for the held code', async () => {
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Redeem gift in App Store')).toBeTruthy());
  fireEvent.press(ui.getByText('Redeem gift in App Store'));
  await waitFor(() => expect(ui.getByText(/Waiting for your store/)).toBeTruthy());
  expect(ui.queryByText('Use a different code')).toBeNull();
});

test('a refused code does not freeze the field on the refused value', async () => {
  mockRedeem.mockResolvedValue({ status: 'not_started', code: 'JSMCC', starts_at: '2026-11-15T00:00:00Z' });
  const ui = render(<CreatorPromoCard code="OTHER1" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText(/becomes available/)).toBeTruthy());
  expect(ui.getByLabelText('Creator code (optional)').props.value).toBe('OTHER1');
});

test('a refused release keeps the held code and says why', async () => {
  const onChangeCode = jest.fn();
  mockRedeem.mockResolvedValue(PENDING_GIFT);
  mockRelease.mockResolvedValue({ status: 'unauthenticated' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={onChangeCode} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Use a different code')).toBeTruthy());
  fireEvent.press(ui.getByText('Use a different code'));
  await waitFor(() => expect(ui.getByText('Code unavailable. Try again. [unauthenticated]')).toBeTruthy());
  expect(onChangeCode).not.toHaveBeenCalledWith('');
  expect(ui.getByText('Use a different code')).toBeTruthy();
});
