// components/GoalListTabs.tsx
//
// The Goals tab's switcher: Active · Date passed (N) · Reached (N).
//
// A tab only exists while it has goals in it, and the whole switcher hides when
// Active would be alone, so a user with only current goals never sees it. The
// counts are the reason to look: amber for goals that need a new date, green
// for goals that are done.

import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { C } from './chat/chatTokens';
import type { GoalListTab } from '../lib/goalDeadlines';

interface GoalListTabsProps {
    selected: GoalListTab;
    passedCount: number;
    reachedCount: number;
    onSelect: (tab: GoalListTab) => void;
}

const BADGE: Record<Exclude<GoalListTab, 'active'>, { fg: string; bg: string }> = {
    passed: { fg: '#FCD34D', bg: 'rgba(251,191,36,0.12)' },
    reached: { fg: C.mintDim, bg: 'rgba(16,185,129,0.14)' },
};

export function GoalListTabs({ selected, passedCount, reachedCount, onSelect }: GoalListTabsProps) {
    const tabs: { key: GoalListTab; label: string; count: number }[] = [
        { key: 'active', label: 'Active', count: 0 },
        { key: 'passed', label: 'Date passed', count: passedCount },
        { key: 'reached', label: 'Reached', count: reachedCount },
    ];
    const shown = tabs.filter(t => t.key === 'active' || t.count > 0);
    if (shown.length < 2) return null;

    return (
        <View style={styles.bar} accessibilityRole="tablist">
            {shown.map(tab => {
                const on = tab.key === selected;
                const badge = tab.key === 'active' ? null : BADGE[tab.key];
                return (
                    <Pressable
                        key={tab.key}
                        style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && !on && styles.tabPressed]}
                        onPress={() => onSelect(tab.key)}
                        accessible={true}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                    >
                        <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>{tab.label}</Text>
                        {badge && (
                            <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                                <Text style={[styles.badgeText, { color: badge.fg }]} translate={false}>{tab.count}</Text>
                            </View>
                        )}
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        gap: 4,
        padding: 4,
        borderRadius: 14,
        backgroundColor: C.surfaceLow,
        borderWidth: 1,
        borderColor: C.hairline,
        marginBottom: 18,
    },
    tab: {
        flex: 1,
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 6,
        borderRadius: 10,
    },
    tabOn: {
        backgroundColor: C.surfaceHighest,
    },
    tabPressed: {
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    label: {
        flexShrink: 1,
        fontSize: 14,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    labelOn: {
        color: C.onSurface,
        fontFamily: 'Inter_700Bold',
    },
    badge: {
        minWidth: 20,
        height: 20,
        paddingHorizontal: 6,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgeText: {
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
    },
});
