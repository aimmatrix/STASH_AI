/** @jsxImportSource stash-keep-colours */ // already written light
import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

type Variant = 'card' | 'inline-strip';

type Props = {
    emoji: string;
    title?: string;
    body: string;
    ctaLabel: string;
    onPressCta: () => void;
    onDismiss: () => void;
    variant?: Variant;
};

export function FeatureNudgeCard({
    emoji,
    title,
    body,
    ctaLabel,
    onPressCta,
    onDismiss,
    variant = 'card',
}: Props) {
    if (variant === 'inline-strip') {
        return (
            <View style={styles.stripContainer}>
                <Pressable
                    onPress={onPressCta}
                    style={styles.stripPressable}
                    accessibilityRole="button"
                    accessibilityLabel={ctaLabel}
                    hitSlop={6}
                >
                    <Text style={styles.stripEmoji}>{emoji}</Text>
                    {/* 3 lines: advice-length bodies (rent re-timing) truncate at 2,
                        and the strip variant never renders its ctaLabel visibly. */}
                    <Text style={styles.stripBody} numberOfLines={3}>
                        {body}
                    </Text>
                </Pressable>
                <Pressable onPress={onDismiss} style={styles.stripClose} hitSlop={10} accessibilityLabel="Dismiss tip">
                    <X size={14} color="rgba(0,0,0,0.45)" />
                </Pressable>
            </View>
        );
    }

    return (
        <View style={styles.cardContainer}>
            <View style={styles.cardHeader}>
                <Text style={styles.cardEmoji}>{emoji}</Text>
                <View style={styles.cardTextWrap}>
                    {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
                    <Text style={styles.cardBody}>{body}</Text>
                </View>
                <Pressable
                    onPress={onDismiss}
                    style={styles.cardClose}
                    hitSlop={10}
                    accessibilityLabel="Dismiss tip"
                >
                    <X size={16} color="rgba(0,0,0,0.45)" />
                </Pressable>
            </View>
            <Pressable
                onPress={onPressCta}
                style={({ pressed }) => [styles.cardCta, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={ctaLabel}
            >
                <Text style={styles.cardCtaText}>{ctaLabel}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    cardContainer: {
        backgroundColor: '#F0FDF4',
        borderColor: '#BBF7D0',
        borderWidth: 1,
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    cardEmoji: {
        fontSize: 24,
        lineHeight: 28,
    },
    cardTextWrap: {
        flex: 1,
        paddingRight: 24,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0F172A',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
    },
    cardBody: {
        fontSize: 13,
        color: '#334155',
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    cardClose: {
        position: 'absolute',
        top: 0,
        right: 0,
        padding: 4,
    },
    cardCta: {
        marginTop: 12,
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 10,
        alignItems: 'center',
    },
    cardCtaText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    stripContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F0FDF4',
        borderColor: '#BBF7D0',
        borderWidth: 1,
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 12,
        marginBottom: 12,
        gap: 8,
    },
    stripPressable: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    stripEmoji: {
        fontSize: 16,
    },
    stripBody: {
        flex: 1,
        fontSize: 12,
        color: '#0F172A',
        lineHeight: 16,
        fontFamily: 'Inter_500Medium',
    },
    stripClose: {
        padding: 4,
    },
});
