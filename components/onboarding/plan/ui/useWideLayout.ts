// components/onboarding/plan/ui/useWideLayout.ts
//
// Wide screens (an unfolded foldable, an iPad) lay the vNext steps out in two
// panes: the plan on one side, the step and its one button on the other.
// Large text keeps the phone column, which already scrolls. Kept apart from
// VNextScreens so the Save screen can ask without pulling the steps in.

import { useWindowDimensions } from 'react-native';

/** From this window width the steps go two-pane. */
export const WIDE_MIN_WIDTH = 700;
/** Above this text size the phone column stays (it matches the lead paragraphs' cap). */
export const WIDE_MAX_FONT_SCALE = 1.5;

export function useWideLayout(): boolean {
    const { width, fontScale } = useWindowDimensions();
    return width >= WIDE_MIN_WIDTH && fontScale <= WIDE_MAX_FONT_SCALE;
}
