// Moves screen-reader focus onto a sheet's title when the sheet opens, so VoiceOver
// and TalkBack start inside it instead of on whatever sits behind the scrim.
// ScreenOverlay already marks itself a modal view; this is the "land on the heading" half.

import { useEffect, useRef } from 'react';
import { AccessibilityInfo, findNodeHandle, type Text as RNText } from 'react-native';

/** `focusKey`: change it when the sheet swaps its content, so focus lands on the new title too. */
export function useFocusOnMount(focusKey?: unknown): React.RefObject<RNText | null> {
    const ref = useRef<RNText | null>(null);
    useEffect(() => {
        const timer = setTimeout(() => {
            const node = ref.current ? findNodeHandle(ref.current) : null;
            if (node) AccessibilityInfo.setAccessibilityFocus(node);
        }, 150);
        return () => clearTimeout(timer);
    }, [focusKey]);
    return ref;
}
