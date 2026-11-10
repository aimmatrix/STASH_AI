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
// It also guarantees every input a way to put the keyboard away:
//   · iOS: a "Done" bar above the keyboard, one per input, for EVERY keyboard
//     type (number pads have no return key; multiline keyboards use return for
//     newlines; and a consistent bar beats hunting for the return key). See
//     useKeyboardDoneAccessory in components/KeyboardDoneBar.tsx for why the bar
//     has to be per-input on Fabric and how autoFocus is handled.
//   · Both platforms: single-line inputs that don't choose a returnKeyType get
//     "done", so the keyboard's own action key also reads as a way out.
// Opt out of the bar with `doneAccessory={false}` (required under app/(auth)).
//
// When the field sits inside KeyboardSafeScroll, focus also asks that scroller
// to keep the caret above the keyboard (including the Done bar). Without that
// parent, focus is unchanged — auth and other short screens keep their own layout.

import React, { forwardRef, useCallback, useRef, useSyncExternalStore } from 'react';
import { StyleSheet, TextInput as RNTextInput, type TextInputProps } from 'react-native';
import {
    getActiveTranslationLanguage,
    subscribeActiveLanguage,
    translateUiString,
} from '../lib/i18n/translationStore';
import { useKeyboardDoneAccessory } from './KeyboardDoneBar';
import { useKeyboardSafeScroll } from './KeyboardSafeScroll';
import { MAX_FONT_SCALE } from './fontScaleCap';

export type AppTextInputProps = TextInputProps & {
    translate?: boolean;
    /** Set false to suppress the iOS "Done" bar (required under app/(auth)). */
    doneAccessory?: boolean;
};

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
        accessibilityLabel,
        accessibilityHint,
        translate,
        style,
        doneAccessory,
        autoFocus,
        multiline,
        returnKeyType,
        inputAccessoryViewID,
        inputAccessoryViewButtonLabel,
        onFocus,
        maxFontSizeMultiplier,
        ...props
    }, ref) => {
        // Re-render whenever the active language changes.
        useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
        const content = translate === false || typeof placeholder !== 'string'
            ? placeholder
            : translateUiString(placeholder);

        const innerRef = useRef<RNTextInput | null>(null);
        const setRefs = useCallback((node: RNTextInput | null) => {
            innerRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
        }, [ref]);

        const { inputProps: accessoryProps, accessory } = useKeyboardDoneAccessory(
            { doneAccessory, inputAccessoryViewID, inputAccessoryViewButtonLabel, autoFocus },
            innerRef,
        );

        const keyboardScroll = useKeyboardSafeScroll();
        const handleFocus = useCallback<NonNullable<TextInputProps['onFocus']>>((event) => {
            onFocus?.(event);
            keyboardScroll?.onInputFocus(innerRef.current);
        }, [onFocus, keyboardScroll]);

        return (
            <>
                <RNTextInput
                    ref={setRefs}
                    placeholder={content}
                    accessibilityLabel={translate === false || !accessibilityLabel ? accessibilityLabel : translateUiString(accessibilityLabel)}
                    accessibilityHint={translate === false || !accessibilityHint ? accessibilityHint : translateUiString(accessibilityHint)}
                    style={[baseStyles.input, style]}
                    multiline={multiline}
                    // The same text-size cap as components/Text.tsx: typed text and the
                    // placeholder stop growing at iOS's largest ordinary size. A caller's own cap wins.
                    maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_FONT_SCALE}
                    // Multiline keeps the platform default so return still inserts a newline.
                    returnKeyType={returnKeyType ?? (multiline ? undefined : 'done')}
                    {...props}
                    onFocus={handleFocus}
                    {...accessoryProps}
                />
                {accessory}
            </>
        );
    },
);

TextInput.displayName = 'TextInput';

// Type-position compatibility: `useRef<TextInput>(null)` etc. keep referring to
// the native instance type (values and types occupy separate namespaces).
// eslint-disable-next-line @typescript-eslint/no-redeclare -- value and type namespaces are separate; keeps useRef<TextInput> pointing at the native instance
export type TextInput = RNTextInput;

export default TextInput;
