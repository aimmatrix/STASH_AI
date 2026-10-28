/**
 * __tests__/exitSurveyModal.test.tsx
 *
 * The two-step exit survey. The most important test here is the first one:
 * with no resolveSaveStep prop the survey must behave exactly like the
 * original single-step version — both live call sites (customer-center and
 * profile's delete flow) depend on that being unchanged.
 *
 * The other thing worth locking down is the presentation. This auto-opens on
 * arrival at /customer-center?intent=cancel and then sends the user out to
 * Apple's subscription sheet and back, so it must stay on ScreenOverlay: a
 * transparent native modal window across that backgrounding crossing is the
 * invisible-window freeze class. The overlay's own entry fade is timing-driven
 * and is deliberately left untouched below.
 */

import React from 'react';
import fs from 'fs';
import path from 'path';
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
// The overlay has its own suite; here it only has to pass children through and
// hand back onRequestClose, which is the hardware-Back / a11y-escape path the
// survey's dismiss handler hangs off.
jest.mock('../components/ScreenOverlay', () => {
  const ReactActual = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    ScreenOverlay: ({ visible, children, ...rest }: any) =>
      visible ? ReactActual.createElement(View, { testID: 'exit-survey-overlay', ...rest }, children) : null,
    OverlayKeyboardAvoidingView: ({ children, ...rest }: any) =>
      ReactActual.createElement(View, rest, children),
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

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
  fix: { label: 'Take the fix', route: '/(tabs)/chat' },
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

  it('fires onNativeDismissed when it goes away, and not before', () => {
    // customer-center presents the RevenueCat Customer Center from this
    // callback; if it never fires, the cancel flow dead-ends on a blank screen.
    // In-tree there is no native dismissal to wait on, so the signal is the
    // visible -> hidden transition. (Platform.OS is 'ios' under the RN jest
    // preset, which is the platform this callback is scoped to.)
    const onNativeDismissed = jest.fn();
    const { rerender } = render(
      <ExitSurveyModal {...baseProps} onNativeDismissed={onNativeDismissed} />,
    );
    expect(onNativeDismissed).not.toHaveBeenCalled();

    rerender(
      <ExitSurveyModal {...baseProps} onNativeDismissed={onNativeDismissed} visible={false} />,
    );
    expect(onNativeDismissed).toHaveBeenCalledTimes(1);
  });

  it('does not fire onNativeDismissed for a survey that was never shown', () => {
    const onNativeDismissed = jest.fn();
    const { rerender } = render(
      <ExitSurveyModal {...baseProps} onNativeDismissed={onNativeDismissed} visible={false} />,
    );
    rerender(
      <ExitSurveyModal {...baseProps} onNativeDismissed={onNativeDismissed} visible={false} />,
    );
    expect(onNativeDismissed).not.toHaveBeenCalled();
  });

  it('renders nothing while hidden', () => {
    const { queryByText, queryByTestId } = render(
      <ExitSurveyModal {...baseProps} visible={false} />,
    );
    expect(queryByTestId('exit-survey-overlay')).toBeNull();
    expect(queryByText('Before you go')).toBeNull();
    expect(queryByText('Too expensive')).toBeNull();
    expect(queryByText('Continue')).toBeNull();
  });

  it('shows the title, every reason and both actions while visible', () => {
    const { getByText, getByTestId } = render(<ExitSurveyModal {...baseProps} />);
    expect(getByTestId('exit-survey-overlay')).toBeTruthy();
    expect(getByText('Before you go')).toBeTruthy();
    expect(getByText('Too expensive')).toBeTruthy();
    expect(getByText('Other')).toBeTruthy();
    expect(getByText('Continue')).toBeTruthy();
    expect(getByText('Cancel')).toBeTruthy();
  });

  it('backs out on hardware Back', () => {
    // ScreenOverlay owns hardware Back while visible and routes it here, the
    // same contract the native presentation had.
    const onDismiss = jest.fn();
    const { getByTestId } = render(<ExitSurveyModal {...baseProps} onDismiss={onDismiss} />);
    fireEvent(getByTestId('exit-survey-overlay'), 'requestClose');
    expect(onDismiss).toHaveBeenCalledTimes(1);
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
    const { getByText, onSaveAction, getByTestId } = renderWithSave({ onDismiss });
    fireEvent.press(getByText('Continue'));
    // The card has no dismiss button; the back gesture / backdrop path is
    // the overlay's onRequestClose → handleDismiss.
    fireEvent(getByTestId('exit-survey-overlay'), 'requestClose');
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

describe('ExitSurveyModal (presentation)', () => {
  // Auto-presented on arrival at the cancel route, and alive across the trip
  // out to Apple's subscription sheet — the exact window in which a transparent
  // native modal is orphaned as a tap-eating invisible one.
  it('presents through ScreenOverlay, never a transparent native modal window', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'components', 'ExitSurveyModal.tsx'),
      'utf8',
    );
    expect(src).not.toMatch(/<Modal\b/);
    expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
    // Raw window insets inside an overlay double-pad; RN's own KAV misses the
    // overlay's window offset.
    expect(src).not.toMatch(/useSafeAreaInsets/);
    expect(src).not.toMatch(/<KeyboardAvoidingView\b/);
  });
});
