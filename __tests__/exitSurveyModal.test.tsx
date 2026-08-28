/**
 * __tests__/exitSurveyModal.test.tsx
 *
 * The two-step ExitSurveyModal. The most important test here is the first
 * one: with no resolveSaveStep prop the modal must behave exactly like the
 * original single-step survey — both live call sites (customer-center and
 * profile's delete flow) depend on that being byte-identical.
 */

import React from 'react';
import { Modal } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../components/Pressable', () => ({
  Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../components/Text', () => ({
  Text: jest.requireActual('react-native').Text,
}));
jest.mock('../components/TextInput', () => ({
  TextInput: jest.requireActual('react-native').TextInput,
}));
jest.mock('../lib/i18n/translationStore', () => ({
  translateUiString: (s: string) => s,
}));

import { ExitSurveyModal } from '../components/ExitSurveyModal';
import type { SaveStepSpec } from '../lib/retentionOffers';

const REASONS = [
  { id: 'too_expensive', label: 'Too expensive' },
  { id: 'other', label: 'Other' },
] as const;

const SPEC: SaveStepSpec = {
  id: 'test_card',
  headline: 'Wait — try this',
  body: ['First paragraph.', 'Second paragraph.'],
  fix: { label: 'Take the fix', route: '/auto-save' },
  offer: { label: 'Take the offer', days: 30 },
  proceedLabel: 'Continue anyway',
};

const baseProps = {
  visible: true,
  title: 'Before you go',
  reasons: REASONS,
  primaryLabel: 'Continue',
  onSubmit: jest.fn(),
  onDismiss: jest.fn(),
};

describe('ExitSurveyModal (single-step regression)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('without resolveSaveStep, primary tap submits immediately (unchanged behaviour)', () => {
    const onSubmit = jest.fn();
    const { getByText } = render(<ExitSurveyModal {...baseProps} onSubmit={onSubmit} />);
    fireEvent.press(getByText('Too expensive'));
    fireEvent.press(getByText('Continue'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      reasonId: 'too_expensive',
      reasonLabel: 'Too expensive',
      detail: undefined,
    });
  });

  it('skipping the reason still submits with a null reason', () => {
    const onSubmit = jest.fn();
    const { getByText } = render(<ExitSurveyModal {...baseProps} onSubmit={onSubmit} />);
    fireEvent.press(getByText('Continue'));
    expect(onSubmit).toHaveBeenCalledWith({ reasonId: null, reasonLabel: null, detail: undefined });
  });

  it('wires onNativeDismissed to the native Modal dismiss event', () => {
    // customer-center presents the RevenueCat Customer Center from this
    // callback — presenting from runAfterInteractions raced the modal's
    // native dismissal and UIKit refused the present (seen live on the sim).
    const onNativeDismissed = jest.fn();
    const { UNSAFE_getByType } = render(
      <ExitSurveyModal {...baseProps} onNativeDismissed={onNativeDismissed} />,
    );
    fireEvent(UNSAFE_getByType(Modal), 'dismiss');
    expect(onNativeDismissed).toHaveBeenCalledTimes(1);
  });

  it('fires onReasonSubmitted before onSubmit', () => {
    const calls: string[] = [];
    const { getByText } = render(
      <ExitSurveyModal
        {...baseProps}
        onReasonSubmitted={() => calls.push('reason')}
        onSubmit={() => calls.push('submit')}
      />,
    );
    fireEvent.press(getByText('Continue'));
    expect(calls).toEqual(['reason', 'submit']);
  });
});

describe('ExitSurveyModal (save step)', () => {
  beforeEach(() => jest.clearAllMocks());

  const renderWithSave = (overrides: Partial<React.ComponentProps<typeof ExitSurveyModal>> = {}) => {
    const onSubmit = jest.fn();
    const onSaveAction = jest.fn();
    const utils = render(
      <ExitSurveyModal
        {...baseProps}
        onSubmit={onSubmit}
        resolveSaveStep={() => SPEC}
        onSaveAction={onSaveAction}
        {...overrides}
      />,
    );
    return { ...utils, onSubmit, onSaveAction };
  };

  it('renders the card instead of submitting, and proceed carries the ORIGINAL result', () => {
    const { getByText, onSubmit, onSaveAction } = renderWithSave();
    fireEvent.press(getByText('Too expensive'));
    fireEvent.press(getByText('Continue'));
    // Not submitted yet — we are on the card.
    expect(onSubmit).not.toHaveBeenCalled();
    expect(getByText('Wait — try this')).toBeTruthy();
    expect(getByText('Second paragraph.')).toBeTruthy();

    fireEvent.press(getByText('Continue anyway'));
    expect(onSaveAction).toHaveBeenCalledWith('proceeded', SPEC, {
      reasonId: 'too_expensive',
      reasonLabel: 'Too expensive',
      detail: undefined,
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ reasonId: 'too_expensive' }),
    );
  });

  it('a resolver returning null submits immediately (no card)', () => {
    const { getByText, onSubmit } = renderWithSave({ resolveSaveStep: () => null });
    fireEvent.press(getByText('Continue'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('double-tapping proceed on the card submits exactly once', () => {
    const { getByText, onSubmit } = renderWithSave();
    fireEvent.press(getByText('Continue'));
    const proceed = getByText('Continue anyway');
    fireEvent.press(proceed);
    fireEvent.press(proceed);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('fix tap fires fix_tapped and never onSubmit', () => {
    const { getByText, onSubmit, onSaveAction } = renderWithSave();
    fireEvent.press(getByText('Continue'));
    fireEvent.press(getByText('Take the fix'));
    expect(onSaveAction).toHaveBeenCalledWith('fix_tapped', SPEC, expect.anything());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offer tap fires offer_accepted and never onSubmit', () => {
    const { getByText, onSubmit, onSaveAction } = renderWithSave();
    fireEvent.press(getByText('Continue'));
    fireEvent.press(getByText('Take the offer'));
    expect(onSaveAction).toHaveBeenCalledWith('offer_accepted', SPEC, expect.anything());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('backing out of the card fires dismissed then onDismiss', () => {
    const onDismiss = jest.fn();
    const { getByText, onSaveAction, UNSAFE_getByType } = renderWithSave({ onDismiss });
    fireEvent.press(getByText('Continue'));
    // The card has no dismiss button; the back gesture / backdrop path is
    // Modal.onRequestClose → handleDismiss.
    fireEvent(UNSAFE_getByType(Modal), 'requestClose');
    expect(onSaveAction).toHaveBeenCalledWith('dismissed', SPEC, expect.anything());
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('re-opening the modal resets back to the reason step', () => {
    const { getByText, queryByText, rerender } = renderWithSave();
    fireEvent.press(getByText('Continue'));
    expect(getByText('Wait — try this')).toBeTruthy();

    rerender(
      <ExitSurveyModal
        {...baseProps}
        resolveSaveStep={() => SPEC}
        onSaveAction={jest.fn()}
        visible={false}
      />,
    );
    rerender(
      <ExitSurveyModal
        {...baseProps}
        resolveSaveStep={() => SPEC}
        onSaveAction={jest.fn()}
        visible
      />,
    );
    expect(queryByText('Wait — try this')).toBeNull();
    expect(getByText('Before you go')).toBeTruthy();
  });
});
