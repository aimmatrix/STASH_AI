/**
 * NudgeBanner — inline contextual banner for the feature-discovery infra
 * (spec: docs/superpowers/specs/2026-05-03-feature-discovery-design.md).
 *
 * Use this for "show once, then never again" tips that sit next to the
 * surface where the feature lives — e.g. a Siri-setup hint inside the
 * Quick Expense sheet, or a "turn this into a shared goal" strip on the
 * Goals tab. If the user dismisses or acts on it, the useFeatureNudge
 * hook persists the state to user_nudge_state so it never renders again
 * for this user.
 *
 * Wire it up like:
 *   const nudge = useFeatureNudge(NUDGE_KEYS.siriQuickExpense, {
 *     enabled: Platform.OS === 'ios',
 *   });
 *   return nudge.shouldShow ? (
 *     <NudgeBanner
 *       emoji="💡"
 *       title="Log expenses with Siri"
 *       body="Say 'Hey Siri, log expense' from anywhere."
 *       ctaLabel="Set it up"
 *       onPressCta={() => { openSetupSheet(); nudge.markActed(); }}
 *       onDismiss={nudge.dismiss}
 *     />
 *   ) : null;
 *
 * Design-token references pulled from components/QuickExpenseModal.tsx:
 *   - Panel background `#1F2937`
 *   - Input-shell background `#111827`
 *   - Border `#374151`
 *   - Primary `#10B981`
 *   - Secondary text `#9CA3AF`
 *   - Radius 12
 *   - Inter type family
 */

import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

type Props = {
    emoji?: string;
    title?: string;
    body: string;
    ctaLabel: string;
    onPressCta: () => void;
    onDismiss: () => void;
    /** Optional test ID for integration tests. */
    testID?: string;
    /** Focused Home: outlined action button (emerald border + text). False = today's filled button. */
    focused?: boolean;
};

export function NudgeBanner({
    emoji,
    title,
    body,
    ctaLabel,
    onPressCta,
    onDismiss,
    testID,
    focused = false,
}: Props) {
    return (
        <View
            style={styles.container}
            accessibilityRole="summary"
            accessibilityLabel={title ? `${title}. ${body}` : body}
            testID={testID}
        >
            <View style={styles.headerRow}>
                {emoji ? <Text style={styles.emoji}>{emoji}</Text> : null}
                <View style={styles.textWrap}>
                    {title ? <Text style={styles.title}>{title}</Text> : null}
                    <Text style={styles.body}>{body}</Text>
                </View>
                <Pressable
                    onPress={onDismiss}
                    style={styles.close}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss tip"
                >
                    <X size={16} color="#9CA3AF" />
                </Pressable>
            </View>

            <Pressable
                onPress={onPressCta}
                style={({ pressed }) => [focused ? styles.ctaOutlined : styles.cta, pressed && styles.ctaPressed]}
                accessibilityRole="button"
                accessibilityLabel={ctaLabel}
            >
                <Text style={focused ? styles.ctaOutlinedText : styles.ctaText}>{ctaLabel}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#1F2937',
        borderColor: '#374151',
        borderWidth: 1,
        borderRadius: 12,
        padding: 14,
        gap: 12,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
    },
    emoji: {
        fontSize: 22,
        lineHeight: 26,
    },
    textWrap: {
        flex: 1,
        paddingRight: 24,
    },
    title: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    body: {
        fontSize: 13,
        color: '#9CA3AF',
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    close: {
        position: 'absolute',
        top: -4,
        right: -4,
        padding: 6,
    },
    cta: {
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 10,
        alignItems: 'center',
    },
    ctaPressed: {
        opacity: 0.85,
    },
    ctaText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    // Focused Home only: outlined, 44pt tall, same action as the filled button.
    ctaOutlined: {
        height: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaOutlinedText: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
