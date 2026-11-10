/** @jsxImportSource stash-keep-colours */ // passes styles on; callers are already translated
// App-wide Text that auto-translates static string content to the user's selected
// language. Used everywhere instead of react-native's Text (screens import it via
// the i18n codemod). This is a real component the compiled JSX references directly,
// so it works regardless of RN/React internals or JSX runtime.
//
// Source-keyed (lib/i18n/translationStore + constants/i18n): only strings that
// exactly match a known English UI key are translated; dynamic data (names,
// amounts, numbers, interpolated text) passes through unchanged. English is a
// no-op. It subscribes to the active language via useSyncExternalStore so a
// language switch re-translates every mounted <Text> instantly (no remount).
//
// Opt out per-Text with `translate={false}` (e.g. for user-entered content).
//
// Text size cap (components/fontScaleCap.tsx): every app Text stops growing with the
// system text size at MAX_FONT_SCALE unless the caller sets its own maxFontSizeMultiplier.
// A nested app Text inherits the cap of the Text it sits in, so a tighter cap on a parent
// (the tab labels, the ring figure) is never loosened by a child span; FontScaleCap sets
// the default for a whole subtree.

import React, { forwardRef, useContext, useSyncExternalStore } from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import {
    getActiveTranslationLanguage,
    subscribeActiveLanguage,
    translateUiString,
} from '../lib/i18n/translationStore';
import { FontScaleCapContext } from './fontScaleCap';

export { CHROME_FONT_SCALE, cappedFontScale, FontScaleCap, MAX_FONT_SCALE } from './fontScaleCap';

function translateChildren(children: React.ReactNode): React.ReactNode {
    if (typeof children === 'string') return translateUiString(children);
    if (typeof children === 'number') return children;
    if (Array.isArray(children)) {
        let changed = false;
        const out = children.map((child) => {
            if (typeof child === 'string') {
                const t = translateUiString(child);
                if (t !== child) changed = true;
                return t;
            }
            return child;
        });
        return changed ? out : children;
    }
    return children;
}

export type AppTextProps = TextProps & { translate?: boolean };

export const Text = forwardRef<React.ComponentRef<typeof RNText>, AppTextProps>(
    ({ children, translate, accessibilityLabel, accessibilityHint, maxFontSizeMultiplier, ...props }, ref) => {
        // Re-render this Text whenever the active language changes.
        useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
        const inheritedCap = useContext(FontScaleCapContext);
        const cap = maxFontSizeMultiplier ?? inheritedCap;
        const content = translate === false ? children : translateChildren(children);
        // Plain strings (most Text) need no provider; nested elements inherit this Text's cap.
        const nested = content != null && typeof content !== 'string' && typeof content !== 'number' && typeof content !== 'boolean';
        return (
            <RNText ref={ref} {...props}
                maxFontSizeMultiplier={cap}
                accessibilityLabel={translate === false || !accessibilityLabel ? accessibilityLabel : translateUiString(accessibilityLabel)}
                accessibilityHint={translate === false || !accessibilityHint ? accessibilityHint : translateUiString(accessibilityHint)}
            >
                {nested && cap !== inheritedCap
                    ? <FontScaleCapContext.Provider value={cap}>{content}</FontScaleCapContext.Provider>
                    : content}
            </RNText>
        );
    },
);

Text.displayName = 'Text';

export default Text;
