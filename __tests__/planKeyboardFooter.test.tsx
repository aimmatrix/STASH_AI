/**
 * Regression guard: the plan-onboarding sticky footer must stay above the
 * Android keyboard (2026-09-15).
 *
 * MoneyTodayScreen, BuildBudgetScreen and SavePlanScreen all share one shape —
 * a KeyboardAvoidingView (planStyles.body, flex:1) holding a flex:1 ScrollView
 * above a sticky <PlanFooter>. The footer carries the ONLY way forward: the
 * number pad has no return key, so Continue is the submit, and PlanFooter's
 * <KeyboardDone/> is the only dismiss.
 *
 * All three passed `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`.
 * `undefined` hits KeyboardAvoidingView's `default` branch, which renders a
 * plain View and applies nothing (RN 0.81
 * Libraries/Components/Keyboard/KeyboardAvoidingView.js) — so Android got zero
 * JS-side handling. The only native mitigation is app.json's
 * `softwareKeyboardLayoutMode: "pan"`, which pans the window to keep the
 * FOCUSED view visible without resizing the layout. These money fields sit near
 * the top of the screen, so they are already clear of the keyboard and Android
 * pans by zero — leaving the footer, Continue and Done alike, under the pad,
 * and outside the ScrollView so it cannot be scrolled to. The only reachable
 * control left is the header Back arrow, which leaves the flow.
 *
 * 'height' shrinks the avoider by the keyboard overlap (flex:0 + explicit
 * height), which lifts the footer and shrinks the ScrollView. It is what
 * components/KeyboardSafeScroll and the six other Android KAVs in the app
 * already use.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { render } from '@testing-library/react-native';

import { MoneyTodayScreen } from '../components/onboarding/plan/screens/MoneyTodayScreen';

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const ROOT = path.join(__dirname, '..');

const withPlatform = (os: typeof Platform.OS, run: () => void) => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    try {
        run();
    } finally {
        Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
};

const moneyScreen = () => (
    <MoneyTodayScreen
        currencySymbol="£" currencyCode="GBP" onOpenLocale={jest.fn()}
        budget={null} buildBudget={false} onChooseBuilder={jest.fn()} onChangeBudget={jest.fn()}
        balanceText="" onChangeBalance={jest.fn()} balance={null} showError={false}
        onOpenAddUp={jest.fn()} onBack={jest.fn()} onContinue={jest.fn()}
    />
);

/** Anything other than these three is a no-op render in KeyboardAvoidingView. */
const REAL_BEHAVIOURS = ['height', 'padding', 'position'];

describe('plan onboarding keeps its footer above the keyboard', () => {
    it('gives the money screen a real avoiding behaviour on Android', () => {
        withPlatform('android', () => {
            const ui = render(moneyScreen());
            const kav = ui.UNSAFE_getByType(KeyboardAvoidingView);
            expect(REAL_BEHAVIOURS).toContain(kav.props.behavior);
            ui.unmount();
        });
    });

    it('still uses padding on iOS', () => {
        withPlatform('ios', () => {
            const ui = render(moneyScreen());
            expect(ui.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe('padding');
            ui.unmount();
        });
    });

    it('leaves no plan screen with a no-op Android behaviour', () => {
        const dir = path.join(ROOT, 'components/onboarding/plan');
        const walk = (d: string): string[] =>
            fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
                e.isDirectory() ? walk(path.join(d, e.name))
                    : /\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []);
        const offenders = walk(dir).filter((file) => {
            const src = fs.readFileSync(file, 'utf8');
            if (!src.includes('KeyboardAvoidingView')) return false;
            // `? 'padding' : undefined` — the Android branch that does nothing.
            return /behavior=\{[^}]*:\s*undefined\s*\}/.test(src);
        }).map((f) => path.relative(ROOT, f));
        expect(offenders).toEqual([]);
    });
});
