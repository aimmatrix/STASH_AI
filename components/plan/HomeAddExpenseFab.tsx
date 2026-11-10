// components/plan/HomeAddExpenseFab.tsx
//
// Home's one persistent, labelled action for daily logging: the floating "Add expense"
// button at the bottom right. It is not drawn in dashboard edit mode (Home draws its own
// edit chrome there), not while Home's scan-first card is (it carries "Add one manually"), and
// not while the vNext first-use card is on screen, in any mode: the
// button used to sit on top of the card's buttons, links and source chips, so every mode of
// the card has its own expense entry (a button, or the quiet "Add an expense" link in the
// morning and done modes). lib/plan/firstUseCard.ts holds the rule.
//
// Position: bottom 30, 56pt tall, so it occupies 30-86pt above the tab bar. Home's scroll
// content keeps 100pt (124pt on focused Home) of bottom padding, which clears it. It stays
// 56pt at every text size: the label is one line and capped (components/Text.tsx MAX_FONT_SCALE:
// 16pt x 1.35 = 21.6pt, about a 26pt line inside 28pt of vertical padding).

import * as Haptics from 'expo-haptics';
import { Plus } from 'lucide-react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import type { FirstUseMode } from '../../hooks/useFirstUse';
import { floatingAddExpenseRenders } from '../../lib/plan/firstUseCard';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

export interface HomeAddExpenseFabProps {
    /** Dashboard edit mode. Omitted: not editing. */
    editMode?: boolean;
    /** The first-use card's mode while the card is on screen (lib/plan/firstUseCard.ts firstUseCardRenders). Omitted or null: it is not, and the button is drawn. */
    firstUseCardMode?: FirstUseMode | null;
    /** Home's scan-first card is on screen (it has its own "Add one manually"): the button is not drawn. */
    scanFirstShown?: boolean;
    onPress: () => void;
    /** PostHog autocapture label; the offline fallback screen uses its own. */
    phLabel?: string;
    /** Wide Home: a full-width button under the number in the fixed left column, not floating over the feed. */
    docked?: boolean;
}

export function HomeAddExpenseFab({ editMode = false, firstUseCardMode = null, scanFirstShown = false, onPress, phLabel = 'home.add-expense', docked = false }: HomeAddExpenseFabProps) {
    if (!floatingAddExpenseRenders({ editMode, firstUseCardMode, scanFirstShown })) return null;
    return (
        <Pressable
            ph-label={phLabel}
            testID="home-add-expense-fab"
            style={[styles.fab, docked && styles.docked]}
            onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onPress();
            }}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Add expense"
        >
            <Plus color="#000000" size={22} strokeWidth={2.5} />
            {/* One line, always: two lines made the button taller than the scroll room Home keeps for it (at
                the largest text sizes it wrapped over the card above). A long translation shrinks to fit instead. */}
            <Text style={styles.fabLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>Add expense</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    fab: {
        position: 'absolute',
        bottom: 30,
        right: 20,
        minHeight: 56,
        maxWidth: '90%',
        paddingHorizontal: 22,
        paddingVertical: 14,
        flexDirection: 'row',
        gap: 8,
        borderRadius: 28,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 8,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    docked: { position: 'relative', bottom: 0, right: 0, maxWidth: '100%', alignSelf: 'stretch', borderRadius: 16, elevation: 0, shadowOpacity: 0 },
    fabLabel: { color: '#04140E', fontSize: 16, fontWeight: '700', flexShrink: 1 },
});

export default HomeAddExpenseFab;
