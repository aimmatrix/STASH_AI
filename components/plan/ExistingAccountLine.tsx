// components/plan/ExistingAccountLine.tsx
//
// "You already have a Stash account, so we kept your existing plan." (BUILD-SPEC
// H6). Someone who ran the vNext onboarding on a phone that already belongs to a
// finished account and signed in on the Save screen would otherwise see four
// screens of answers vanish without a word. The onboarding flow leaves a marker
// (lib/plan/existingAccountNotice.ts); this reads it, says the line under the
// number, and clears it as soon as it is on screen, so it is said once: it stays
// for this visit and is gone the next.

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    clearExistingAccountNotice,
    EXISTING_ACCOUNT_NOTICE,
    hasExistingAccountNotice,
} from '../../lib/plan/existingAccountNotice';
import { translateUiString } from '../../lib/i18n/translationStore';
import { QUIET } from '../dashboard/QuietCard';
import { Text } from '../Text';

export function ExistingAccountLine({ userId, focused }: { userId: string; focused: boolean }) {
    const [pending, setPending] = useState(false);

    useEffect(() => {
        let alive = true;
        void hasExistingAccountNotice(userId).then((has) => { if (alive && has) setPending(true); });
        return () => { alive = false; };
    }, [userId]);

    // Said once: cleared the moment it is actually in front of the person.
    useEffect(() => {
        if (pending && focused) void clearExistingAccountNotice(userId);
    }, [pending, focused, userId]);

    if (!pending) return null;
    return (
        <View style={styles.wrap} testID="existing-account-line" accessibilityLiveRegion="polite">
            <Text style={styles.text} translate={false}>{translateUiString(EXISTING_ACCOUNT_NOTICE)}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { marginBottom: 16, paddingHorizontal: 4 },
    text: { color: QUIET.muted, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium', textAlign: 'center' },
});

export default ExistingAccountLine;
