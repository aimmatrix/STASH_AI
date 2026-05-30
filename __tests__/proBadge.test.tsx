/**
 * Unit tests for components/ProBadge.tsx — the Stash Pro identity badge.
 *
 * Coverage:
 *  - Renders nothing when isPro is falsy (safe to place unconditionally).
 *  - Renders the "PRO" label when isPro is true.
 *  - Is a tappable button for a non-Pro viewer (the upsell hook); the default
 *    context has viewerIsPro=false.
 *  - Honours interactive={false} (static, image role) even for a non-Pro viewer.
 */

import React from 'react';
import { render } from '@testing-library/react-native';

// ProBadge → useProStatus, whose module transitively imports expo-router and
// react-native-purchases (native modules that can't load in jest). Mock the
// context so we test the badge's own branching in isolation. viewerIsPro=false
// is the "non-Pro viewer" case that drives the interactive (upsell) path.
jest.mock('../context/ProStatusContext', () => ({
  useProStatus: () => ({ viewerIsPro: false, openPaywall: jest.fn() }),
}));

// lucide-react-native renders via react-native-svg; stub the one icon we use so
// the test doesn't depend on the SVG renderer.
jest.mock('lucide-react-native', () => ({ Crown: () => null }));

import { ProBadge } from '../components/ProBadge';

describe('ProBadge', () => {
  it('renders nothing when isPro is false / null / undefined', () => {
    const { queryByText, rerender } = render(<ProBadge isPro={false} />);
    expect(queryByText('PRO')).toBeNull();

    rerender(<ProBadge isPro={null} />);
    expect(queryByText('PRO')).toBeNull();

    rerender(<ProBadge isPro={undefined} />);
    expect(queryByText('PRO')).toBeNull();
  });

  it('renders the PRO label when isPro is true', () => {
    const { getByText } = render(<ProBadge isPro />);
    expect(getByText('PRO')).toBeTruthy();
  });

  it('is a tappable button for a non-Pro viewer (default context)', () => {
    const { getByRole } = render(<ProBadge isPro />);
    // No provider mounted → viewerIsPro defaults to false → interactive upsell.
    expect(getByRole('button')).toBeTruthy();
  });

  it('renders a static (non-button) badge when interactive={false}', () => {
    const { queryByRole, getByText } = render(<ProBadge isPro interactive={false} />);
    expect(getByText('PRO')).toBeTruthy();
    expect(queryByRole('button')).toBeNull();
  });
});
