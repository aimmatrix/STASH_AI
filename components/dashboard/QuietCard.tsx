// components/dashboard/QuietCard.tsx
//
// The dashboard stack's one card vocabulary, taken from the runway and wallet
// cards: #1F2937, radius 16, no border, no glow, a 20pt icon and a 15pt title.
// The stack used to give every card its own surface, border, type size and side
// inset, which is what made it look unfinished. Two shapes cover it:
//
//   QuietRow    opens something: icon, label, an optional value or count, and a
//               chevron. A second line only for a problem, never for news.
//   QuietNotice a dismissible tip: title, optional detail, one emerald action
//               line, and an X in the corner. The whole card is the tap target.
//
// A new dashboard card should start from one of these, not a fresh surface.
//
// VoiceOver reads what the card shows: the label defaults to the visible text
// (title, value or count, detail, action), each part translated, so an amount
// or a count is never hidden behind a shorter custom label.

import { ChevronRight, X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';

/** Visible text in reading order, each part translated before joining: a
 *  joined string never matches a translation key on its own. */
function spoken(parts: (string | number | null | undefined)[]): string {
    return parts
        .filter((part): part is string | number => part !== null && part !== undefined && part !== '')
        .map((part) => (typeof part === 'number' ? String(part) : translateUiString(part)))
        .join(', ');
}

export const QUIET = {
    surface: '#1F2937',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    dim: '#6B7280',
    accent: '#10B981',
    accentText: '#34D399',
    accentWash: 'rgba(16,185,129,0.15)',
    warn: '#F59E0B',
} as const;

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

interface QuietRowProps {
    icon: Icon;
    title: string;
    /** Right-aligned text before the chevron ("1 active list"). */
    value?: string | null;
    /** Shown as a small emerald pill instead of `value`: news, not an alarm. */
    count?: number;
    /** A muted second line, for a problem only ("Open your lists or try again."). */
    detail?: string | null;
    onPress: () => void;
    /** Defaults to the visible text; override only to say more, never less. */
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

export function QuietRow({ icon: RowIcon, title, value, count, detail, onPress, accessibilityLabel, style, testID }: QuietRowProps) {
    return (
        <Pressable
            style={[styles.card, styles.row, style]}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? spoken([title, count ?? value, detail])}
            testID={testID}
        >
            <RowIcon size={20} color={QUIET.accent} strokeWidth={2} />
            <View style={styles.text}>
                <Text style={styles.title}>{title}</Text>
                {detail ? <Text style={styles.detail}>{detail}</Text> : null}
            </View>
            {count !== undefined ? (
                <View style={styles.count}>
                    <Text style={styles.countText} translate={false}>{String(count)}</Text>
                </View>
            ) : value ? (
                <Text style={styles.value}>{value}</Text>
            ) : null}
            <ChevronRight size={18} color={QUIET.dim} />
        </Pressable>
    );
}

interface QuietNoticeProps {
    icon: Icon;
    /** Defaults to the emerald accent; a warning passes QUIET.warn. */
    iconColor?: string;
    title: string;
    detail?: string | null;
    /** What tapping the card does, in the user's words ("Show me how"). */
    action: string;
    onPress: () => void;
    onDismiss: () => void;
    /** Defaults to the visible text; override only to say more, never less. */
    accessibilityLabel?: string;
    dismissLabel: string;
    style?: StyleProp<ViewStyle>;
    testID?: string;
    pressTestID?: string;
    dismissTestID?: string;
}

export function QuietNotice({
    icon: NoticeIcon, iconColor = QUIET.accent, title, detail, action, onPress, onDismiss,
    accessibilityLabel, dismissLabel, style, testID, pressTestID, dismissTestID,
}: QuietNoticeProps) {
    // The X is a sibling of the card's Pressable, not a child: nested
    // touchables fight over the press on Fabric.
    return (
        <View style={[styles.card, style]} testID={testID}>
            <Pressable
                style={styles.notice}
                onPress={onPress}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel ?? spoken([title, detail, action])}
                testID={pressTestID}
            >
                <NoticeIcon size={20} color={iconColor} strokeWidth={2} />
                <View style={styles.text}>
                    <Text style={styles.title}>{title}</Text>
                    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
                    <Text style={styles.action}>{action}</Text>
                </View>
            </Pressable>
            <Pressable
                onPress={onDismiss}
                hitSlop={10}
                style={styles.dismiss}
                accessibilityRole="button"
                accessibilityLabel={dismissLabel}
                testID={dismissTestID}
            >
                <X size={16} color={QUIET.dim} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    // No side margin: the dashboard's scroll content already pads by 20, and
    // the runway card these sit under runs edge to edge inside it. The 20
    // below matches every other stack card, since users can reorder the stack.
    card: {
        marginBottom: 20,
        borderRadius: 16,
        backgroundColor: QUIET.surface,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    notice: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        paddingVertical: 14,
        paddingLeft: 16,
        // Clears the corner X.
        paddingRight: 44,
    },
    text: {
        flex: 1,
    },
    title: {
        color: QUIET.text,
        fontSize: 15,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    detail: {
        marginTop: 2,
        color: QUIET.muted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    action: {
        marginTop: 6,
        color: QUIET.accent,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    value: {
        color: QUIET.muted,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    count: {
        minWidth: 24,
        height: 24,
        paddingHorizontal: 8,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: QUIET.accentWash,
    },
    countText: {
        color: QUIET.accentText,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    dismiss: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 28,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
