/**
 * TargetReserveNoticeModal — the "we're holding £X/day back for this" notice
 * that interrupts goal creation.
 *
 * What matters to the caller: hidden (or unresolved) means nothing rendered,
 * the two faces show the numbers that belong to each — the accepted path leads
 * with the daily amount, the unreachable path with the needed-vs-have gap — and
 * both buttons report back exactly once so the create flow can continue or hand
 * off to Atlas.
 *
 * The presentation is the other half: this notice is raised by the create
 * flow's outcome onto a screen that is itself a freshly presented stack modal,
 * which is precisely where a transparent native Modal is orphaned as a
 * tap-eating invisible window. It must stay on components/ScreenOverlay.
 *
 * Nothing below touches the fade — it is timing-driven and would flake.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

// Keys in, English out. A tiny dictionary rather than the real strings file so
// the assertions read as sentences and the {token} interpolation is visible.
const DICT: Record<string, string> = {
    target_reserve_accepted_title: 'Locked in for 28 Aug',
    target_reserve_accepted_body: 'We’ll hold {amount} back each day.',
    target_reserve_accepted_why: 'Targets with a date come first.',
    target_reserve_accepted_footnote: 'Your daily spend is now {allowance}.',
    target_reserve_accept_cta: 'Got it',
    target_reserve_atlas_cta: 'Talk to Atlas',
    target_reserve_flag_title: 'This one’s a stretch',
    target_reserve_flag_body: 'You’d need {needed} a day to get there.',
    target_reserve_flag_needed_label: 'You’d need',
    target_reserve_flag_have_label: 'You have',
    target_reserve_per_day: 'held back per day',
};

jest.mock('../context/LanguageContext', () => ({
    useTranslation: () => ({ t: (key: string) => DICT[key] ?? key }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// The overlay has its own suite; here it is a pass-through so `visible` still
// decides what reaches the tree.
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
}));

import { TargetReserveNoticeModal } from '../components/TargetReserveNoticeModal';
import type { TargetReserveNotice } from '../lib/targetReserveNotice';

const ACCEPTED = {
    outcome: 'accepted',
    titleKey: 'target_reserve_accepted_title',
    bodyKey: 'target_reserve_accepted_body',
    whyKey: 'target_reserve_accepted_why',
    footnoteKey: 'target_reserve_accepted_footnote',
    acceptKey: 'target_reserve_accept_cta',
    atlasKey: 'target_reserve_atlas_cta',
    vars: { amount: '£4.20', allowance: '£11.80' },
} as unknown as TargetReserveNotice;

const UNREACHABLE = {
    outcome: 'unreachable',
    titleKey: 'target_reserve_flag_title',
    bodyKey: 'target_reserve_flag_body',
    whyKey: null,
    footnoteKey: null,
    acceptKey: 'target_reserve_accept_cta',
    atlasKey: 'target_reserve_atlas_cta',
    vars: { needed: '£22.00', spare: '£6.50' },
} as unknown as TargetReserveNotice;

type Overrides = Partial<{
    visible: boolean;
    notice: TargetReserveNotice | null;
    onAccept: () => void;
    onTalkToAtlas: () => void;
}>;

function renderNotice(overrides: Overrides = {}) {
    const props = {
        visible: true,
        notice: ACCEPTED,
        onAccept: jest.fn(),
        onTalkToAtlas: jest.fn(),
        ...overrides,
    };
    return { ...render(<TargetReserveNoticeModal {...props} />), props };
}

describe('TargetReserveNoticeModal', () => {
    beforeEach(() => { jest.clearAllMocks(); });

    it('renders nothing while hidden', () => {
        const { queryByText } = renderNotice({ visible: false });
        expect(queryByText(DICT.target_reserve_accepted_title)).toBeNull();
        expect(queryByText(DICT.target_reserve_accept_cta)).toBeNull();
    });

    it('renders nothing when there is no notice to show', () => {
        const { queryByText } = renderNotice({ notice: null });
        expect(queryByText(DICT.target_reserve_accept_cta)).toBeNull();
    });

    it('shows the accepted face: the daily amount, the why and the new allowance', () => {
        const { getByText } = renderNotice();
        expect(getByText('Locked in for 28 Aug')).toBeTruthy();
        expect(getByText('We’ll hold £4.20 back each day.')).toBeTruthy();
        expect(getByText('£4.20')).toBeTruthy();
        expect(getByText('held back per day')).toBeTruthy();
        expect(getByText('Targets with a date come first.')).toBeTruthy();
        expect(getByText('Your daily spend is now £11.80.')).toBeTruthy();
    });

    it('shows the unreachable face: both sides of the gap, no single amount', () => {
        const { getByText, queryByText } = renderNotice({ notice: UNREACHABLE });
        expect(getByText('This one’s a stretch')).toBeTruthy();
        expect(getByText('You’d need £22.00 a day to get there.')).toBeTruthy();
        expect(getByText('£22.00')).toBeTruthy();
        expect(getByText('£6.50')).toBeTruthy();
        expect(getByText('You have')).toBeTruthy();
        // The accepted path's single-figure block must not appear here — seeing
        // one number is what stops a user judging what to change.
        expect(queryByText('held back per day')).toBeNull();
    });

    it('omits the why and footnote lines when the notice has none', () => {
        const { queryByText } = renderNotice({ notice: UNREACHABLE });
        expect(queryByText('Targets with a date come first.')).toBeNull();
        expect(queryByText('Your daily spend is now £11.80.')).toBeNull();
    });

    it('accepts once when the accept button is pressed', () => {
        const { getByText, props } = renderNotice();
        fireEvent.press(getByText('Got it'));
        expect(props.onAccept).toHaveBeenCalledTimes(1);
        expect(props.onTalkToAtlas).not.toHaveBeenCalled();
    });

    it('hands off to Atlas once when the Atlas button is pressed', () => {
        const { getByText, props } = renderNotice({ notice: UNREACHABLE });
        fireEvent.press(getByText('Talk to Atlas'));
        expect(props.onTalkToAtlas).toHaveBeenCalledTimes(1);
        expect(props.onAccept).not.toHaveBeenCalled();
    });

    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'TargetReserveNoticeModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the card.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});
