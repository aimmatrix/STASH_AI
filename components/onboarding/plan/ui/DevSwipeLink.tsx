// components/onboarding/plan/ui/DevSwipeLink.tsx
//
// A quiet text link on the welcome screen that starts the swipe variant of the
// plan onboarding (lib/plan/swipeCards.ts) for one run. It exists only in
// development builds: outside __DEV__ it renders nothing, so it can never
// reach a store build. Not translated and not user-facing copy, on purpose.

import React from 'react';
import { StyleSheet } from 'react-native';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { planStyles as p } from './planStyles';

export function DevSwipeLink({ onPress }: { onPress: () => void }) {
    if (!__DEV__) return null;
    return (
        <Pressable
            ph-label="onboarding.welcome-try-swipe"
            style={styles.link}
            onPress={onPress}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel="Try swipe setup (dev)"
        >
            <Text style={p.meta} translate={false}>Try swipe setup (dev)</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    link: { alignItems: 'center', justifyContent: 'center', height: 32 },
});

export default DevSwipeLink;
