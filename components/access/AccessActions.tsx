// The access screens' one primary action (and its quiet alternative), pinned
// above the home indicator at normal text sizes. At very large accessibility
// text sizes a pinned footer would cover most of the screen and push the
// alternative off it, so the same actions move to the end of the scrolling
// content instead (ACCEPTANCE U06: reflow, not clipping).
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accessScreenStyles as styles } from './accessStyles';

const INLINE_FONT_SCALE = 1.6;

export function useInlineAccessActions(): boolean {
    return useWindowDimensions().fontScale > INLINE_FONT_SCALE;
}

/** Render where the screen puts it: `placement` 'footer' outside the ScrollView, 'inline' as its last child. */
export function AccessActions({ placement, children }: { placement: 'footer' | 'inline'; children: React.ReactNode }) {
    const insets = useSafeAreaInsets();
    const inline = useInlineAccessActions();
    if (placement === 'inline') return inline ? <View style={styles.inlineActions}>{children}</View> : null;
    return inline ? null : <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>{children}</View>;
}
