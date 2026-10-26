// hooks/useWideLayout.ts
//
// Wide screens (an unfolded foldable, an iPad) lay the app out side by side:
// the vNext onboarding steps go two-pane from WIDE_MIN_WIDTH, and Home (with
// the tab bar as a rail on the right) from HOME_WIDE_MIN_WIDTH, where both of
// its columns still have a phone's width. Large text keeps the phone layout,
// which already scrolls.

import { useWindowDimensions } from 'react-native';

/** From this window width the onboarding steps go two-pane. */
export const WIDE_MIN_WIDTH = 700;
/** From this window width Home splits into a fixed number column and a scrolling one, and the tabs move to a right-hand rail. */
export const HOME_WIDE_MIN_WIDTH = 900;
/** Above this text size the phone column stays (it matches the lead paragraphs' cap). */
export const WIDE_MAX_FONT_SCALE = 1.5;

export function useWideLayout(minWidth: number = WIDE_MIN_WIDTH): boolean {
    const { width, fontScale } = useWindowDimensions();
    return width >= minWidth && fontScale <= WIDE_MAX_FONT_SCALE;
}
