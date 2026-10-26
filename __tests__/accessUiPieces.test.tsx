/**
 * __tests__/accessUiPieces.test.tsx
 *
 * The small parts the free-Pro screens are built from:
 *   - the store hint helpers (lib/access/storefrontHint.ts; P1, P2);
 *   - the Home ring and the starting ring (components/access/AccessRing.tsx):
 *     Reduce Motion starts AND stays at the final state;
 *   - the dated timeline (components/access/AccessTimeline.tsx), mirrored in RTL;
 *   - the legal links (components/access/AccessLegalLinks.tsx).
 */
import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { deviceRegionHint, reuseLastGoodHint } from '../lib/access/storefrontHint';
import { AccessProgressRing, AccessStartingRing } from '../components/access/AccessRing';
import { AccessTimeline } from '../components/access/AccessTimeline';
import { AccessLegalLinks } from '../components/access/AccessLegalLinks';

let mockReduceMotion = false;
let mockRtl = false;
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({
    __esModule: true,
    useReducedMotion: () => mockReduceMotion,
    default: () => mockReduceMotion,
}));
jest.mock('../components/onboarding/plan/ui/useIsRtl', () => ({ useIsRtl: () => mockRtl }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: 'GB' }] }));

beforeEach(() => {
    mockReduceMotion = false;
    mockRtl = false;
});

describe('the store hint helpers', () => {
    it('a lookup that came back empty reuses the last hint that had a currency', () => {
        const good = { storefront: 'GBR', currency: 'GBP' };
        expect(reuseLastGoodHint({ storefront: null, currency: null }, good)).toEqual(good);
        // A fresh storefront is kept; only the missing currency is filled in.
        expect(reuseLastGoodHint({ storefront: 'IRL', currency: null }, good)).toEqual({ storefront: 'IRL', currency: 'GBP' });
        // A fresh answer with a currency always wins; with nothing remembered nothing is invented.
        expect(reuseLastGoodHint({ storefront: 'USA', currency: 'USD' }, good)).toEqual({ storefront: 'USA', currency: 'USD' });
        expect(reuseLastGoodHint({ storefront: null, currency: null }, null)).toEqual({ storefront: null, currency: null });
        expect(reuseLastGoodHint({ storefront: null, currency: null }, { storefront: 'GBR', currency: null })).toEqual({ storefront: null, currency: null });
    });

    it('the device region stands in for the store only for GB (D21)', () => {
        expect(deviceRegionHint('GB')).toEqual({ storefront: 'GBR', currency: 'GBP' });
        expect(deviceRegionHint(' gb ')).toEqual({ storefront: 'GBR', currency: 'GBP' });
        for (const region of ['US', 'IE', 'FR', '', null]) expect(deviceRegionHint(region)).toBeNull();
        // Nothing passed: the device's own region is read.
        expect(deviceRegionHint()).toEqual({ storefront: 'GBR', currency: 'GBP' });
    });
});

type Live = { value?: Record<string, unknown> };
/** The arc's live strokeDashoffset (Reanimated's jest mode keeps live values on jestAnimatedProps). */
function arcOffsets(root: { findAll: (p: (n: { props: Record<string, unknown> }) => boolean) => { props: Record<string, unknown> }[] }): number[] {
    return root.findAll(n => {
        const live = n.props.jestAnimatedProps as Live | undefined;
        return !!live?.value && 'strokeDashoffset' in live.value;
    }).map(n => (n.props.jestAnimatedProps as Live).value!.strokeDashoffset as number);
}
const CIRC_8 = 2 * Math.PI * 8;
const CIRC_START = 2 * Math.PI * 34.4;

describe('the Home ring', () => {
    it('Reduce Motion: the arc is at its share from the first frame', () => {
        mockReduceMotion = true;
        const r = render(<AccessProgressRing share={0.25} testID="ring" />);
        expect(arcOffsets(r.UNSAFE_root)[0]).toBeCloseTo(CIRC_8 * 0.75, 3);
    });

    it('a share outside 0 to 1 (or not a number) is clamped, never a broken arc', () => {
        mockReduceMotion = true;
        expect(arcOffsets(render(<AccessProgressRing share={4} />).UNSAFE_root)[0]).toBeCloseTo(0, 3);
        expect(arcOffsets(render(<AccessProgressRing share={-1} />).UNSAFE_root)[0]).toBeCloseTo(CIRC_8, 3);
        expect(arcOffsets(render(<AccessProgressRing share={Number.NaN} />).UNSAFE_root)[0]).toBeCloseTo(CIRC_8, 3);
    });

    it('is decoration: hidden from screen readers (the row\'s label carries the days left)', () => {
        const r = render(<AccessProgressRing share={0.5} testID="ring" />);
        expect(r.getByTestId('ring', { includeHiddenElements: true }).props.importantForAccessibility).toBe('no');
    });

    it('with motion allowed it starts empty and draws toward the share', () => {
        jest.useFakeTimers();
        try {
            const r = render(<AccessProgressRing share={0.5} />);
            expect(arcOffsets(r.UNSAFE_root)[0]).toBeCloseTo(CIRC_8, 1);
            act(() => { jest.advanceTimersByTime(600); });
            expect(arcOffsets(r.UNSAFE_root)[0]).toBeCloseTo(CIRC_8 * 0.5, 1);
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('the starting ring', () => {
    it('Reduce Motion: a complete ring, nothing turning', () => {
        mockReduceMotion = true;
        const r = render(<AccessStartingRing testID="starting" />);
        expect(arcOffsets(r.UNSAFE_root)[0]).toBeCloseTo(0, 3);
    });

    it('while starting it is a quarter arc; once complete it closes the circle', () => {
        jest.useFakeTimers();
        try {
            const r = render(<AccessStartingRing />);
            expect(arcOffsets(r.UNSAFE_root)[0]).toBeCloseTo(CIRC_START * 0.75, 1);
            r.rerender(<AccessStartingRing complete />);
            act(() => { jest.advanceTimersByTime(400); });
            expect(arcOffsets(r.UNSAFE_root)[0]).toBeCloseTo(0, 1);
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('the dated timeline', () => {
    const rows = [
        { key: 'today', date: 'Today', text: 'Every Pro feature is on', tone: 'today' as const },
        { key: 'price', date: 'Tue 3 Nov', text: 'We remind you and show the price', tone: 'price' as const },
        { key: 'end', date: 'Fri 6 Nov', text: 'Pro ends. Nothing is charged. Your records stay.', tone: 'end' as const },
    ];
    const flat = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean));

    it('shows every row with its date and what happens then, in order', () => {
        render(<AccessTimeline rows={rows} testID="tl" />);
        for (const row of rows) {
            expect(screen.getByText(row.date)).toBeTruthy();
            expect(screen.getByText(row.text)).toBeTruthy();
        }
        const ids = (screen.getByTestId('tl').children as { props: { testID?: string } }[]).map(c => c.props.testID);
        expect(ids).toEqual(['access-timeline-today', 'access-timeline-price', 'access-timeline-end']);
    });

    it('mirrors in right-to-left: rows reverse and text aligns right', () => {
        mockRtl = true;
        render(<AccessTimeline rows={rows} />);
        expect(flat(screen.getByTestId('access-timeline-today')).flexDirection).toBe('row-reverse');
        expect(flat(screen.getByText('Today')).textAlign).toBe('right');
        mockRtl = false;
    });

    it('left to right by default', () => {
        render(<AccessTimeline rows={rows} />);
        expect(flat(screen.getByTestId('access-timeline-today')).flexDirection).toBe('row');
    });
});

describe('the legal links', () => {
    it('open the Terms of Use and the Privacy Policy', () => {
        const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
        render(<AccessLegalLinks />);
        fireEvent.press(screen.getByTestId('access-link-terms'));
        fireEvent.press(screen.getByTestId('access-link-privacy'));
        expect(open).toHaveBeenNthCalledWith(1, 'https://stashai.co.uk/terms');
        expect(open).toHaveBeenNthCalledWith(2, 'https://stashai.co.uk/privacy');
        open.mockRestore();
    });

    it('are 44pt targets announced as links', () => {
        render(<AccessLegalLinks />);
        for (const id of ['access-link-terms', 'access-link-privacy']) {
            const link = screen.getByTestId(id);
            expect(link.props.accessibilityRole).toBe('link');
            expect(Object.assign({}, ...[link.props.style].flat(Infinity).filter(Boolean)).minHeight).toBe(44);
        }
    });
});
