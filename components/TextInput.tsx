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
import { TextInput as RNTextInput, type TextInputProps } from 'react-native';
import {
    getActiveTranslationLanguage,
    subscribeActiveLanguage,
    translateUiString,
} from '../lib/i18n/translationStore';

export type AppTextInputProps = TextInputProps & { translate?: boolean };

export const TextInput = forwardRef<React.ComponentRef<typeof RNTextInput>, AppTextInputProps>(
    ({ placeholder, translate, ...props }, ref) => {
        // Re-render whenever the active language changes.
        useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
        const content = translate === false || typeof placeholder !== 'string'
            ? placeholder
            : translateUiString(placeholder);
        return <RNTextInput ref={ref} placeholder={content} {...props} />;
    },
);

TextInput.displayName = 'TextInput';

// Type-position compatibility: `useRef<TextInput>(null)` etc. keep referring to
// the native instance type (values and types occupy separate namespaces).
export type TextInput = RNTextInput;

export default TextInput;
