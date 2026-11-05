import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BackHandler, KeyboardAvoidingView, Modal, Text, Pressable } from 'react-native';

import { OverlayKeyboardAvoidingView, ScreenOverlay, translateSafeInsetsToFrame } from '../components/ScreenOverlay';

const noop = () => {};

describe('ScreenOverlay (in-tree replacement for transparent Modal)', () => {
    let backHandler: (() => boolean) | undefined;

    beforeEach(() => {
        backHandler = undefined;
        jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, listener: any) => {
            backHandler = listener;
            return { remove: jest.fn() } as any;
        });
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('renders nothing while hidden — no absolute view left to swallow taps', () => {
        const { queryByTestId, toJSON } = render(
            <ScreenOverlay visible={false} onRequestClose={noop} testID="overlay">
                <Text>hidden</Text>
            </ScreenOverlay>,
        );
        expect(queryByTestId('overlay')).toBeNull();
        expect(toJSON()).toBeNull();
    });

    it('renders children in-tree without a native Modal', () => {
        const { getByText, UNSAFE_queryByType } = render(
            <ScreenOverlay visible onRequestClose={noop} testID="overlay">
                <Text>shown</Text>
            </ScreenOverlay>,
        );
        expect(getByText('shown')).toBeTruthy();
        expect(UNSAFE_queryByType(Modal)).toBeNull();
    });

    it('child presses still work through the overlay container', () => {
        const onPress = jest.fn();
        const { getByText } = render(
            <ScreenOverlay visible onRequestClose={noop}>
                <Pressable onPress={onPress}><Text>tap</Text></Pressable>
            </ScreenOverlay>,
        );
        fireEvent.press(getByText('tap'));
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('hardware Back calls onRequestClose and is consumed, like Modal', () => {
        const onRequestClose = jest.fn();
        render(
            <ScreenOverlay visible onRequestClose={onRequestClose}>
                <Text>x</Text>
            </ScreenOverlay>,
        );
        expect(backHandler).toBeDefined();
        let consumed = false;
        act(() => { consumed = backHandler!(); });
        expect(consumed).toBe(true);
        expect(onRequestClose).toHaveBeenCalledTimes(1);
    });

    it('does not register a Back handler while hidden', () => {
        render(<ScreenOverlay visible={false} onRequestClose={noop}><Text>x</Text></ScreenOverlay>);
        expect(backHandler).toBeUndefined();
    });
});

/**
 * Regression guard for the dashboard freeze class: every prompt the dashboard
 * auto-presents must be an in-tree overlay, never a transparent native Modal.
 * Fails on the pre-fix source, passes once each file goes through ScreenOverlay.
 */
describe('dashboard auto-presented prompts never use a transparent native Modal', () => {
    const AUTO_PRESENTED = [
        'components/CoachMarks.tsx',
        'components/NotificationPrePrompt.tsx',
        'components/PmfSurveyModal.tsx',
        'components/WeeklyRecapModal.tsx',
        'components/SubscriptionBilledModal.tsx',
        'components/RoastMeModal.tsx',
        // Added 2026-10-07: the one-time free-scan gift, auto-presented from Home.
        'components/ScanGiftPopup.tsx',
        // Added 2026-10-10: the once-per-release "new version is ready" prompt, auto-presented from Home.
        'components/SoftUpdatePrompt.tsx',
        // Added 2026-10-28: the one-time "We've updated our Terms" notice, auto-presented from Home.
        'components/TermsUpdatedNotice.tsx',
        // Added 2026-10-08: the one-time Atlas memory opt-in, auto-presented in the Atlas chat.
        'components/chat/AtlasMemoryPrompt.tsx',
        'components/FeatureTourModal.tsx',
        // Converted 2026-09-15: the remaining auto-presented transparent Modals.
        'components/achievements/NewBadgeModal.tsx',
        'components/animations/GoalReachedCelebration.tsx',
        'components/PaydaySuccessModal.tsx',
        'components/referral/ReferralGrantedModal.tsx',
        // Converted 2026-09-17: auto-presentable from the roast prompt.
        'components/RoastHeatSheet.tsx',
        // Converted 2026-09-17: the tier-1 sites — root-mounted AND triggered
        // from outside the app (cold-start push tap, deep link, shake), i.e.
        // presented while the launch splash / Face ID sheet can still be up,
        // which is the scenario ScreenOverlay.tsx exists for. Note the assert
        // below greps the WHOLE file: a stale `<Modal>` mention left in a
        // comment fails it too, which is intended — prose describing native
        // modal behaviour is wrong once the file is in-tree.
        'components/QuickExpenseModal.tsx',
        'components/QuickSubscriptionModal.tsx',
        'components/GoalInviteCard.tsx',
        'components/HourlyHoursModal.tsx',
        // Converted 2026-09-17: the tier-2 sites that were ALREADY mounted at
        // their screen root. The rest of tier 2 followed once each mount was
        // moved — HomeWidgetNudge by splitting its card from its sheet,
        // ExitSurveyModal and BankNameSheet by hoisting to the screen root.
        //
        // ProPaywallModal is the one that will NEVER be here, and the reason is
        // not its mounts: an in-tree overlay cannot rise above a native modal or
        // a `presentation: 'modal'` route, and the paywall is raised from inside
        // one (app/solon-call.tsx is itself a modal route). It also outranks the
        // splash (zIndex 999) and the Face ID lock, so it would paint over them.
        // It stays a native Modal deliberately — see
        // claude/paywall-root-mount-blocked for the refactor that proved it.
        'components/ScanSubscriptionReconcile.tsx',
        'components/SolonMethodSheet.tsx',
        'components/SubscriptionConfirmModal.tsx',
        'components/TargetReserveNoticeModal.tsx',
        // Converted 2026-09-17 by splitting it: the nudge CARD stays in the
        // dashboard ScrollView, its how-to sheet is mounted at the screen root.
        'components/HomeWidgetNudge.tsx',
        // Converted 2026-09-17. Its profile.tsx mount was hoisted out of that
        // screen's ScrollView in the same commit — the conversion is only safe
        // with the hoist, so never split those two apart.
        'components/ExitSurveyModal.tsx',
        // Converted 2026-09-17. Its two card mounts (MainAccountCard,
        // StatementAccountPicker) were lifted to their screen roots in the same
        // commit; the conversion is only correct with those lifts.
        'components/BankNameSheet.tsx',
        // The one-time "How should Solon talk to you?" card, auto-presented
        // from the dashboard and reopened from Profile.
        'components/CoachStylePrompt.tsx',
        // Converted 2026-09-30: the root-mounted username gate collided with the
        // native Pro welcome at launch and left an empty window eating taps.
        'components/UsernameGateHost.tsx',
        // Added 2026-10-01: root-mounted in the vault gate and opened from the Why-this-
        // number sheet, the hero, Atlas and a toast — i.e. from other overlays and from
        // outside the screen that owns them.
        'components/PlanDaySheet.tsx',
        'components/ComebackSheet.tsx',
        // Added 2026-11-04: the catch-up sheet, auto-opened by a reminder tap (`?catchUp=1`) and by Home's row. It is
        // built on PlanSheet, which is the ScreenOverlay (asserted below), so it is a direct child of Home's root.
        'components/catchUp/CatchUpSheet.tsx',
        // Added 2026-11-05: Money Stretch. The "Make your money last" offer is auto-presented from
        // Home at a quiet moment; the date chooser opens from the hero (and from the offer when a
        // date has lapsed). Both must stay in-tree like every other Home prompt.
        'components/moneyStretch/MakeItLastSheet.tsx',
        'components/moneyStretch/MoneyDateSheet.tsx',
    ];

    it.each(AUTO_PRESENTED)('%s renders through ScreenOverlay, not <Modal>', (rel) => {
        const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
        expect(src).not.toMatch(/<Modal\b/);
        // Straight through ScreenOverlay, or through PlanSheet (which is one: see the next test).
        const direct = /from ['"](?:\.\.?\/)+ScreenOverlay['"]/.test(src);
        const viaPlanSheet = /from ['"](?:\.\.?\/)+(?:onboarding\/plan\/ui\/)?PlanSheet['"]/.test(src);
        expect(direct || viaPlanSheet).toBe(true);
    });

    it('PlanSheet, which the catch-up sheet is built on, is a ScreenOverlay and never a native Modal', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'components/onboarding/plan/ui/PlanSheet.tsx'), 'utf8');
        // Its own header comment names the native element, so match code (a line that opens the element), not prose.
        expect(src).not.toMatch(/^\s*<Modal\b/m);
        expect(src).not.toMatch(/import\s*\{[^}]*\bModal\b[^}]*\}\s*from 'react-native'/);
        expect(src).toMatch(/ScreenOverlay,[\s\S]*?from ['"](?:\.\.?\/)+ScreenOverlay['"]/);
        expect(src).toMatch(/<ScreenOverlay\b/);
    });

    it('app/_layout.tsx declares no native <Modal>: root auto-presented surfaces are in-tree', () => {
        // Two native modal windows presented together at launch leave an empty
        // window that swallows every tap (2026-09-30). The only native auto-modal
        // left at the root is the Pro welcome, and it lives in its own file.
        const src = fs.readFileSync(path.join(__dirname, '..', 'app/_layout.tsx'), 'utf8');
        expect(src).not.toMatch(/<Modal\b/);
    });

    // Screens converted 2026-09-15 (the shopping-list sweep). Other transparent
    // Modals still exist app-wide; add a file here as it is converted.
    const CONVERTED_SCREENS = [
        'app/(tabs)/index.tsx',
        'app/(tabs)/profile.tsx',
        'app/assistant/[id].tsx',
        'app/money-plan.tsx',
        'app/shopping-lists/[id].tsx',
    ];

    it.each(CONVERTED_SCREENS)('%s declares no transparent <Modal>', (rel) => {
        const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
        // For each <Modal, take its opening tag (up to the first `>` that is not
        // part of an arrow function) and check it never carries `transparent`.
        const blocks = src.split(/<Modal\b/).slice(1);
        const openingTags = blocks.map((b) => b.replace(/=>/g, '=_').split('>')[0]);
        const transparentTags = openingTags.filter((tag) => /\btransparent\b/.test(tag));
        expect(transparentTags).toHaveLength(0);
    });
});

describe('OverlayKeyboardAvoidingView', () => {
    it('adds the overlay window offset to the caller’s own keyboardVerticalOffset', () => {
        const { UNSAFE_getByType } = render(
            <ScreenOverlay visible onRequestClose={() => {}}>
                <OverlayKeyboardAvoidingView keyboardVerticalOffset={8} behavior="padding" />
            </ScreenOverlay>,
        );
        // Unmeasured overlay frame is y=0 — the caller's offset survives untouched.
        expect(UNSAFE_getByType(KeyboardAvoidingView).props.keyboardVerticalOffset).toBe(8);
    });
});

describe('translateSafeInsetsToFrame (overlay-space safe insets)', () => {
    const insets = { top: 59, bottom: 34, left: 0, right: 0 };
    const window = { width: 402, height: 874 };

    it('returns the raw insets until the overlay has been measured (Modal parity)', () => {
        expect(translateSafeInsetsToFrame(insets, { x: 0, y: 0, width: 0, height: 0, measured: false }, window)).toEqual(insets);
    });

    it('is an identity for a window-sized overlay', () => {
        expect(translateSafeInsetsToFrame(insets, { x: 0, y: 0, width: 402, height: 874, measured: true }, window)).toEqual(insets);
    });

    it('drops the insets that surrounding chrome already consumed', () => {
        // Header 100pt above, tab bar 83pt below — both taller than the insets.
        const frame = { x: 0, y: 100, width: 402, height: 874 - 100 - 83, measured: true };
        expect(translateSafeInsetsToFrame(insets, frame, window)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    });

    it('keeps the remainder when chrome is thinner than the inset', () => {
        const frame = { x: 0, y: 20, width: 402, height: 874 - 20 - 10, measured: true };
        expect(translateSafeInsetsToFrame(insets, frame, window)).toEqual({ top: 39, bottom: 24, left: 0, right: 0 });
    });
});
