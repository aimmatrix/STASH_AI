/**
 * Regression guard for the numeric-keyboard dismiss fix (2026-07-29).
 *
 * iOS number pads have NO return key, so a focused numeric field used to be a
 * dead end — nothing on screen could dismiss the keyboard. components/TextInput
 * now defaults `inputAccessoryViewButtonLabel` for the four pad keyboard types,
 * which is what makes React Native build its native "Done" toolbar (see
 * -setDefaultInputAccessoryView in RCTTextInputComponentView.mm).
 *
 * It deliberately does NOT use `inputAccessoryViewID`/<KeyboardDoneBar/>: on
 * Fabric an <InputAccessoryView> binds to a single text input, once, when it
 * moves to a window, so one bar cannot serve several fields — and attaching the
 * ID is what caused the auth-screen keyboard jitter that
 * authScreensKeyboard.test.tsx guards against.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Platform } from 'react-native';
import { render } from '@testing-library/react-native';

import { TextInput } from '../components/TextInput';

const labelFor = (props: React.ComponentProps<typeof TextInput>) => {
    const { getByTestId } = render(<TextInput testID="field" {...props} />);
    return getByTestId('field').props.inputAccessoryViewButtonLabel;
};

describe('numeric keyboard Done affordance', () => {
    it('gives every iOS number pad a Done label', () => {
        // All four map to a native UIKeyboardType*Pad, which is what RN's
        // toolbar check gates on ('numeric' → DecimalPad).
        for (const keyboardType of ['numeric', 'number-pad', 'decimal-pad', 'phone-pad'] as const) {
            expect(labelFor({ keyboardType })).toBe('Done');
        }
    });

    it('leaves keyboards that already have a return key alone', () => {
        for (const keyboardType of ['default', 'email-address', 'url'] as const) {
            expect(labelFor({ keyboardType })).toBeUndefined();
        }
        expect(labelFor({})).toBeUndefined();
    });

    it('never overrides an accessory the caller set up itself', () => {
        // An explicit KeyboardDoneBar wins: RN skips its native toolbar entirely
        // when inputAccessoryViewID is present, so adding a label would be dead code.
        const { getByTestId } = render(
            <TextInput testID="field" keyboardType="decimal-pad" inputAccessoryViewID="ownBar" />,
        );
        expect(getByTestId('field').props.inputAccessoryViewID).toBe('ownBar');
        expect(getByTestId('field').props.inputAccessoryViewButtonLabel).toBeUndefined();

        expect(labelFor({ keyboardType: 'decimal-pad', inputAccessoryViewButtonLabel: 'Next' })).toBe('Next');
    });

    it('can be opted out of, which is how app/(auth) stays accessory-free', () => {
        expect(labelFor({ keyboardType: 'number-pad', doneAccessory: false })).toBeUndefined();
    });

    // The opt-out only helps if auth screens actually use it, and that is easy to
    // forget when adding a field. Auth inputs must never carry an accessory of
    // ours — see the header of authScreensKeyboard.test.tsx for why.
    it('has every numeric input under app/(auth) opted out', () => {
        const authDir = path.join(__dirname, '..', 'app', '(auth)');
        const offenders: string[] = [];

        for (const file of fs.readdirSync(authDir).filter((f) => f.endsWith('.tsx'))) {
            const source = fs.readFileSync(path.join(authDir, file), 'utf8');
            // Each chunk after a split is one element's prop list.
            source.split('<TextInput').slice(1).forEach((element, index) => {
                const props = element.split('/>')[0];
                const isNumericPad = /keyboardType="(numeric|number-pad|decimal-pad|phone-pad)"/.test(props);
                if (isNumericPad && !/doneAccessory={false}/.test(props)) {
                    offenders.push(`${file} (TextInput #${index + 1})`);
                }
            });
        }

        expect(offenders).toEqual([]);
    });

    it('adds nothing on Android, which has its own dismiss affordances', () => {
        const original = Platform.OS;
        Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
        try {
            expect(labelFor({ keyboardType: 'decimal-pad' })).toBeUndefined();
        } finally {
            Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
        }
    });
});
