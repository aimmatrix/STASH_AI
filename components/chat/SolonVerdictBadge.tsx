/**
 * components/chat/SolonVerdictBadge.tsx
 *
 * The one-glance version of a Solon reply: a small go / wait / skip tag that
 * sits at the top of the bubble, above the prose. A verdict thread used to be
 * a column of identical amber bubbles — you had to read every one to find the
 * "no". The tag makes the thread scannable and gives the decision a colour the
 * user learns after two or three replies.
 *
 * Renders from the validated `verdict` field only (lib/solon/verdictSignal.ts),
 * never sniffed out of the prose — same contract as every other chat card.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    SOLON_VERDICT_PRESENTATION,
    type SolonVerdictSignal,
} from '../../lib/solon/verdictSignal';

interface SolonVerdictBadgeProps {
    verdict: SolonVerdictSignal;
}

function SolonVerdictBadgeImpl({ verdict }: SolonVerdictBadgeProps) {
    const p = SOLON_VERDICT_PRESENTATION[verdict];
    return (
        <View
            style={[styles.tag, { backgroundColor: p.background, borderColor: p.color }]}
            accessibilityRole="text"
            accessibilityLabel={translateUiString(p.a11yLabel)}
            testID={`solon-verdict-${verdict}`}
        >
            <View style={[styles.dot, { backgroundColor: p.color }]} />
            <Text style={[styles.label, { color: p.color }]}>{translateUiString(p.label)}</Text>
        </View>
    );
}

export const SolonVerdictBadge = memo(SolonVerdictBadgeImpl);

const styles = StyleSheet.create({
    tag: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
        marginBottom: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    label: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
    },
});
