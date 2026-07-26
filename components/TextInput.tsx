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

import React, { forwardRef, useSyncExternalStore } from 'react';
import { StyleSheet, TextInput as RNTextInput, type TextInputProps } from 'react-native';
import {
    getActiveTranslationLanguage,
    subscribeActiveLanguage,
    translateUiString,
} from '../lib/i18n/translationStore';

export type AppTextInputProps = TextInputProps & { translate?: boolean };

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
    ({ placeholder, translate, style, ...props }, ref) => {
        // Re-render whenever the active language changes.
        useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
        const content = translate === false || typeof placeholder !== 'string'
            ? placeholder
            : translateUiString(placeholder);
        return <RNTextInput ref={ref} placeholder={content} style={[baseStyles.input, style]} {...props} />;
    },
);

TextInput.displayName = 'TextInput';

// Type-position compatibility: `useRef<TextInput>(null)` etc. keep referring to
// the native instance type (values and types occupy separate namespaces).
// no-redeclare is a false positive here for exactly that reason — the value
// above and this type alias live in different namespaces and cannot collide.
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type TextInput = RNTextInput;

export default TextInput;
