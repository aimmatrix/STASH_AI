import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import type { SubGoal } from '../hooks/useSubGoals';

interface SubGoalPickerProps {
    subGoals: SubGoal[];
    value: string | null;            // sub_goal_id or null = unallocated
    onChange: (subGoalId: string | null) => void;
}

export function SubGoalPicker({ subGoals, value, onChange }: SubGoalPickerProps) {
    if (subGoals.length === 0) return null;
    return (
        <View style={styles.wrap}>
            <Text style={styles.label}>Earmark to</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
                <Chip label="All goal" selected={value === null} onPress={() => onChange(null)} />
                {subGoals.map((sg) => (
                    <Chip
                        key={sg.sub_goal_id}
                        label={sg.name}
                        selected={value === sg.sub_goal_id}
                        onPress={() => onChange(sg.sub_goal_id)}
                    />
                ))}
            </ScrollView>
        </View>
    );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
    return (
        <Pressable
            accessibilityRole="button"
            onPress={onPress}
            style={[styles.chip, selected && styles.chipSelected]}
        >
            <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    wrap: { marginTop: 12 },
    label: { color: '#9CA3AF', fontSize: 12, marginBottom: 6, paddingHorizontal: 4 },
    row: { gap: 8, paddingHorizontal: 4 },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    chipSelected: { backgroundColor: '#10B981', borderColor: '#10B981' },
    chipText: { color: '#D1D5DB', fontSize: 13, fontWeight: '500' },
    chipTextSelected: { color: '#fff', fontWeight: '700' },
});
