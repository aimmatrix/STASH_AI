/**
 * NudgeEmptyStateCTA — the empty-state variant of a feature nudge.
 *
 * Spec (docs/superpowers/specs/2026-05-03-feature-discovery-design.md,
 * "Approach Decisions" table):
 *   > "Empty-state CTAs may re-appear if the underlying state stays empty
 *   > (e.g. zero subscriptions); inline tips fire once max."
 *
 * Intentionally stateless with respect to useFeatureNudge — the host screen
 * controls visibility based on whether the underlying collection is empty.
 * Example wiring:
 *   {subscriptions.length === 0 && (
 *     <NudgeEmptyStateCTA
 *       emoji="🔍"
 *       title="Find your subscriptions automatically"
 *       body="Don't add them one by one — upload a recent bank statement and we'll detect every subscription you have."
 *       ctaLabel="Import a statement"
 *       onPressCta={openImportHistory}
 *     />
 *   )}
 *
 * There is no close button — empty-state CTAs are the primary surface of
 * the screen while it has nothing to show, so dismissing them would leave
 * the user staring at an empty pane. They vanish the moment the
 * underlying state is no longer empty.
 *
 * Design tokens match components/QuickExpenseModal.tsx (see NudgeBanner.tsx
 * for the colour+radius rationale).
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

type Props = {
    emoji?: string;
    title: string;
    body: string;
    ctaLabel: string;
    onPressCta: () => void;
    testID?: string;
};

export function NudgeEmptyStateCTA({
    emoji,
    title,
    body,
    ctaLabel,
    onPressCta,
    testID,
}: Props) {
    return (
        <View
            style={styles.container}
            accessibilityRole="summary"
            accessibilityLabel={`${title}. ${body}`}
            testID={testID}
        >
            {emoji ? <Text style={styles.emoji}>{emoji}</Text> : null}
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.body}>{body}</Text>

            <Pressable
                onPress={onPressCta}
                style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
                accessibilityRole="button"
                accessibilityLabel={ctaLabel}
            >
                <Text style={styles.ctaText}>{ctaLabel}</Text>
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
        paddingVertical: 24,
        paddingHorizontal: 20,
        alignItems: 'center',
        gap: 8,
    },
    emoji: {
        fontSize: 32,
        marginBottom: 4,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    body: {
        fontSize: 13,
        color: '#9CA3AF',
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginBottom: 12,
        paddingHorizontal: 8,
    },
    cta: {
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 24,
        alignItems: 'center',
        alignSelf: 'stretch',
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
});
