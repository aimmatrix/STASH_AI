// components/dashboard/SlotCard.tsx
//
// Focused Home's next-step slot card (docs/design/home-focused-build-spec-2026-10-08.md §1):
// the dashboard surface, a title, a line, outlined buttons (never filled: Add
// expense is the only filled green button on Home) and an X in the corner.
// Shared by the reminders-off and friend-request slot cards. Kept in its own
// light module so neither card pulls in the other's dependencies.

import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { QUIET } from './QuietCard';

export interface SlotCardAction {
    label: string;
    onPress: () => void;
    phLabel: string;
    busy?: boolean;
    /** A quiet text link instead of the outlined button (a "No thanks" next to the real action). */
    quiet?: boolean;
    testID?: string;
    accessibilityLabel?: string;
}

/**
 * Focused Home's next-step slot card (docs/design/home-focused-build-spec-2026-10-08.md §1):
 * the dashboard surface, a title, a line, outlined buttons (never filled: Add
 * expense is the only filled green button on Home) and an X in the corner.
 * Shared by the reminders-off and friend-request slot cards.
 */
export function SlotCard({
    title,
    detail,
    actions,
    onDismiss,
    dismissLabel,
    dismissPhLabel,
    testID,
    dismissTestID,
    translateTitle = true,
    children,
}: {
    title: string;
    /** False for a person's name, which is never in the translation catalogue. */
    translateTitle?: boolean;
    detail?: string | null;
    actions: SlotCardAction[];
    onDismiss: () => void;
    dismissLabel: string;
    dismissPhLabel: string;
    testID?: string;
    dismissTestID?: string;
    /** Optional content between the text and the buttons (an avatar row). */
    children?: React.ReactNode;
}) {
    return (
        <View style={slotStyles.card} testID={testID}>
            <View style={slotStyles.headerRow}>
                <Text style={slotStyles.title} translate={translateTitle}>{title}</Text>
                <Pressable
                    ph-label={dismissPhLabel}
                    onPress={onDismiss}
                    hitSlop={8}
                    style={slotStyles.dismiss}
                    accessibilityRole="button"
                    accessibilityLabel={dismissLabel}
                    testID={dismissTestID}
                >
                    <X size={18} color={QUIET.muted} />
                </Pressable>
            </View>
            {detail ? <Text style={slotStyles.detail}>{detail}</Text> : null}
            {children}
            <View style={slotStyles.actions}>
                {actions.map((action) => (
                    <Pressable
                        key={action.phLabel}
                        ph-label={action.phLabel}
                        onPress={action.onPress}
                        disabled={action.busy}
                        style={[action.quiet ? slotStyles.quiet : slotStyles.outlined, action.busy && slotStyles.busy]}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !!action.busy, busy: !!action.busy }}
                        accessibilityLabel={action.accessibilityLabel}
                        testID={action.testID}
                    >
                        <Text style={action.quiet ? slotStyles.quietText : slotStyles.outlinedText} numberOfLines={1}>{action.label}</Text>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

const slotStyles = StyleSheet.create({
    card: {
        marginBottom: 20,
        padding: 16,
        borderRadius: 16,
        backgroundColor: QUIET.surface,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    title: {
        flex: 1,
        color: QUIET.text,
        fontSize: 15,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    dismiss: {
        // 44pt touch target, glyph pulled to the corner.
        width: 44,
        height: 44,
        marginTop: -12,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    detail: {
        marginTop: 4,
        color: QUIET.muted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    actions: {
        marginTop: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    outlined: {
        minHeight: 44,
        paddingHorizontal: 18,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: QUIET.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    outlinedText: {
        color: QUIET.accentText,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    quiet: {
        minHeight: 44,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    quietText: {
        color: QUIET.muted,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    busy: {
        opacity: 0.5,
    },
});

