// The app-wide text-size cap (owner decision, 10 Nov 2026), used by components/Text.tsx,
// components/TextInput.tsx and components/BottomSheetTextInput.tsx.
//
// Every app Text honours the system text size up to MAX_FONT_SCALE and stops there. At the
// largest iOS accessibility sizes (font scale up to ~3.6) fixed-size chrome sliced glyphs,
// tab labels read "Da…" and the Add expense button wrapped over its card. 1.35 is iOS's
// largest ordinary size (Settings > Display > Text Size, the last stop before Larger
// Accessibility Sizes, is 1.353), so every ordinary setting still renders in full and only
// the accessibility sizes are held there. A caller's own `maxFontSizeMultiplier` (or
// `allowFontScaling={false}`) still wins.
//
// Kept apart from Text.tsx so screens can import the numbers and FontScaleCap while their
// tests replace Text with react-native's (86 suites mock '../components/Text').
import React, { createContext } from 'react';

/** App-wide ceiling on system text scaling: iOS's largest non-accessibility size (1.353). */
export const MAX_FONT_SCALE = 1.35;

/**
 * Tighter ceiling for fixed-size chrome that cannot grow with its text: the tab bar's labels,
 * the brand header, everything inside the 210pt safe-to-spend ring, the Log expense tiles.
 */
export const CHROME_FONT_SCALE = 1.2;

/** The system font scale as a capped Text actually renders it (for sizing a box around one). */
export function cappedFontScale(fontScale: number, cap: number = MAX_FONT_SCALE): number {
    if (!(fontScale > 0)) return 1;
    return cap > 0 ? Math.min(fontScale, cap) : fontScale;
}

/**
 * The cap an app Text without its own maxFontSizeMultiplier takes: the enclosing Text's (so
 * nested spans inherit and never loosen a parent's tighter cap), else the nearest
 * FontScaleCap, else MAX_FONT_SCALE.
 */
export const FontScaleCapContext = createContext<number>(MAX_FONT_SCALE);

/** Sets the default text-size cap for every app Text inside it (an explicit prop still wins). */
export function FontScaleCap({ max, children }: { max: number; children: React.ReactNode }) {
    return <FontScaleCapContext.Provider value={max}>{children}</FontScaleCapContext.Provider>;
}
