// components/CatchUpRow.tsx
//
// Home's one neutral "Catch up today" row (logging habit plan, section 3). It is a navigation
// row, not a card: it ends in a chevron, has no filled button and takes no part in the next-step
// slot's arbitration, so it never displaces the Pro banner or a first-use card. After today's
// qualifying check-in it becomes a quiet status ("Today's catch-up done") with an "Add more" link.
// Flag off renders nothing.

import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { accent, border, radius, surface, text } from '../constants/designTokens';
import { catchUpEnabled, type CatchUpRowState } from '../lib/catchUp';
import { translateUiString } from '../lib/i18n/translationStore';

interface Props {
    state: CatchUpRowState;
    /** Opens the sheet (both states: the done state's "Add more" opens it too). */
    onPress: () => void;
}

export function CatchUpRow({ state, onPress }: Props) {
    if (!catchUpEnabled()) return null;

    if (state === 'done') {
        return (
            <View style={styles.status} testID="catch-up-row-done">
                <Text style={styles.statusText}>Today’s catch-up done</Text>
                <Pressable
                    ph-label="home.catch-up-add-more"
                    style={styles.addMore}
                    onPress={onPress}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Add more')}
                    testID="catch-up-row-add-more"
                >
                    <Text style={styles.addMoreText}>Add more</Text>
                </Pressable>
            </View>
        );
    }

    return (
        <Pressable
            ph-label="home.catch-up"
            style={styles.row}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('Catch up today')}
            accessibilityHint={translateUiString('Add anything you spent today')}
            testID="catch-up-row"
        >
            <Text style={styles.rowText}>Catch up today</Text>
            <ChevronRight size={18} color={text.secondary} strokeWidth={2} />
        </Pressable>
    );
}

export default CatchUpRow;

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 52,
        marginBottom: 20,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.card,
    },
    rowText: { flexShrink: 1, color: text.primary, fontSize: 15, lineHeight: 21, fontFamily: 'Inter_500Medium' },
    status: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 44,
        marginBottom: 20,
        paddingHorizontal: 4,
    },
    statusText: { flexShrink: 1, color: text.secondary, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular' },
    addMore: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center' },
    addMoreText: { color: accent.light, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium' },
});
