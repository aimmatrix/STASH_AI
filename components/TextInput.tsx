// App-wide TextInput that auto-translates its placeholder to the user's selected
// language. Used everywhere instead of react-native's TextInput (screens import it
// via the i18n codemod), mirroring components/Text.tsx.
//
// Source-keyed (lib/i18n/translationStore + constants/i18n): only placeholders that
// exactly match a known English UI string are translated; dynamic placeholders
// (amounts, user data) pass through unchanged. English is a no-op. Subscribes to
// the active language via useSyncExternalStore so a language switch re-translates
// every mounted input instantly. The typed VALUE is never touched.
//
// Opt out per-input with `translate={false}`.
//
// It also gives every numeric input an iOS keyboard-dismiss affordance — see
// NUMERIC_PAD_KEYBOARD_TYPES below. Opt out with `doneAccessory={false}`.

import React, { forwardRef, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, TextInput as RNTextInput, type TextInputProps } from 'react-native';
import {
    getActiveTranslationLanguage,
    subscribeActiveLanguage,
    translateUiString,
} from '../lib/i18n/translationStore';

export type AppTextInputProps = TextInputProps & {
    translate?: boolean;
    /** Set false to suppress the iOS number-pad "Done" bar (required under app/(auth)). */
    doneAccessory?: boolean;
};

// iOS number pads have NO return key, so a focused numeric field is a dead end
// unless something else can dismiss the keyboard. React Native builds a native
// "Done" toolbar for exactly those keyboard types when
// `inputAccessoryViewButtonLabel` is set — see -setDefaultInputAccessoryView in
// RCTTextInputComponentView.mm — so defaulting the label here covers every
// numeric input in the app at once. All four types below map to a native
// UIKeyboardType*Pad ('numeric' → DecimalPad), which is what that check gates on.
//
// This deliberately does NOT go through `inputAccessoryViewID`/<KeyboardDoneBar/>:
// on Fabric an <InputAccessoryView> resolves its target in didMoveToWindow and
// binds to a SINGLE text input, once, so one bar cannot serve several fields (nor
// a field mounted later); attaching the ID is also what made the auth-screen
// keyboard jitter. The native toolbar has neither problem.
const NUMERIC_PAD_KEYBOARD_TYPES: ReadonlySet<TextInputProps['keyboardType']> = new Set([
    'numeric',
    'number-pad',
    'decimal-pad',
    'phone-pad',
] as const);

// RN 0.81 New Architecture (Fabric) on iOS renders a TextInput PLACEHOLDER with
// spurious wide letter-spacing when a custom `fontFamily` is set but
// `letterSpacing` is left undefined — the placeholder's attributed string picks
// up the wrong default tracking (a <Text> with the same font is unaffected, which
// is why titles/labels look fine while the placeholder spreads out). Defaulting
// every app input to letterSpacing: 0 kills it everywhere. Merged UNDER the
// caller's style, so an input that wants real tracking (e.g. a join-code field)
// can still override it.
const baseStyles = StyleSheet.create({ input: { letterSpacing: 0 } });

export const TextInput = forwardRef<React.ComponentRef<typeof RNTextInput>, AppTextInputProps>(
    ({
        placeholder,
        translate,
        style,
        doneAccessory,
        keyboardType,
        inputAccessoryViewID,
        inputAccessoryViewButtonLabel,
        ...props
    }, ref) => {
        // Re-render whenever the active language changes.
        useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
        const content = translate === false || typeof placeholder !== 'string'
            ? placeholder
            : translateUiString(placeholder);
        // Leave the input alone if it already carries an accessory of its own.
        const wantsDoneBar = Platform.OS === 'ios'
            && doneAccessory !== false
            && inputAccessoryViewID === undefined
            && inputAccessoryViewButtonLabel === undefined
            && NUMERIC_PAD_KEYBOARD_TYPES.has(keyboardType);
        return (
            <RNTextInput
                ref={ref}
                placeholder={content}
                style={[baseStyles.input, style]}
                keyboardType={keyboardType}
                inputAccessoryViewID={inputAccessoryViewID}
                inputAccessoryViewButtonLabel={
                    wantsDoneBar ? translateUiString('Done') : inputAccessoryViewButtonLabel
                }
                {...props}
            />
        );
    },
);

TextInput.displayName = 'TextInput';

// Type-position compatibility: `useRef<TextInput>(null)` etc. keep referring to
// the native instance type (values and types occupy separate namespaces).
export type TextInput = RNTextInput;

export default TextInput;
