import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { CreatorPromoCard } from '../components/CreatorPromoCard';
const mockGet = jest.fn();
const mockRedeem = jest.fn();
const mockRefresh = jest.fn();
const mockStart = jest.fn();
const TERMS = '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';
jest.mock('../lib/creatorPromo', () => ({
  CREATOR_RENEWAL_TERMS_TEMPLATE: TERMS,
  getCreatorPromo: () => mockGet(), redeemCreatorPromo: (...args: unknown[]) => mockRedeem(...args),
  refreshCreatorPromo: (...args: unknown[]) => mockRefresh(...args), startCreatorTrial: (...args: unknown[]) => mockStart(...args),
  creatorPromoError: () => 'Code unavailable. Try again.',
}));
jest.mock('../components/auth/AuthUI', () => {
  const { TextInput, Text } = jest.requireActual('react-native');
  return { AuthField: ({label,...props}: any) => <TextInput accessibilityLabel={label} {...props} />,
    AuthError: ({message}: any) => <Text>{message}</Text> };
});
const PENDING_GIFT = { status:'pending', code:'JSMCC', delivery:'app_store', offer_mode:'gift', apple_code:'JSMCC' };
beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({status:'none'});
  mockStart.mockResolvedValue(undefined);
});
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
    apple_code:'JSMCC', renewal_terms:'x', renewal_price:'£6.99', renewal_period:'month' });
  const ui = render(<CreatorPromoCard code="JSMCC" onChangeCode={jest.fn()} userId="user1" />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  expect(ui.getByText('Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.')).toBeTruthy();
  fireEvent.press(ui.getByText('Check creator code'));
  await waitFor(() => expect(ui.getByText('Start your free month')).toBeTruthy());
  expect(ui.getByText('1 month free, then £6.99 per month. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.')).toBeTruthy();
  expect(mockStart).not.toHaveBeenCalled();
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
