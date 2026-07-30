import * as Haptics from 'expo-haptics';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import {
    INCOME_SOURCE_EMOJI,
    INCOME_SOURCE_ORDER,
    deriveIncomeMode,
    toggleIncomeSource,
    type IncomeSource,
} from '../lib/incomeMode';
import type { StringKey } from '../constants/i18n/strings';

const SOURCE_LABEL_KEY: Record<IncomeSource, StringKey> = {
    job: 'income_mode_source_job',
    pocket_money: 'income_mode_source_pocket_money',
    student_loan: 'income_mode_source_student_loan',
    side_hustle: 'income_mode_source_side_hustle',
    gifts: 'income_mode_source_gifts',
    benefits: 'income_mode_source_benefits',
    other: 'income_mode_source_other',
    nothing_regular: 'income_mode_source_nothing_regular',
};

interface Props {
    value: IncomeSource[];
    onChange: (next: IncomeSource[]) => void;
    /** Show the "built for money that comes in weird" line once a non-salary option is picked. */
    showReassurance?: boolean;
}

/**
 * The multi-select "How does money reach you?" chips, shared by the onboarding
 * `money_sources` step, the profile Income sheet and the dashboard catch-up card
 * so all three stay in sync. Exclusivity of "It just appears sometimes" is enforced
 * by lib/incomeMode#toggleIncomeSource, not here.
 */
export default function IncomeSourceChips({ value, onChange, showReassurance = true }: Props) {
    const { t } = useTranslation();
    const derived = deriveIncomeMode(value);
    const reassure = showReassurance && value.length > 0 && derived !== 'salary';

    return (
        <View>
            <View style={styles.chipWrap}>
                {INCOME_SOURCE_ORDER.map((source) => {
                    const selected = value.includes(source);
                    return (
                        <Pressable
                            key={source}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={t(SOURCE_LABEL_KEY[source])}
                            testID={`income-source-${source}`}
                            style={({ pressed }) => [
                                styles.chip,
                                selected && styles.chipSelected,
                                pressed && styles.pressed,
                            ]}
                            onPress={() => {
                                void Haptics.selectionAsync().catch(() => { });
                                onChange(toggleIncomeSource(value, source));
                            }}
                        >
                            <Text style={styles.chipEmoji}>{INCOME_SOURCE_EMOJI[source]}</Text>
                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                {t(SOURCE_LABEL_KEY[source])}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {reassure && (
                <Text style={styles.reassurance} testID="income-mode-reassurance">
                    {t('income_mode_reassurance')}
                </Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    chipWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 20,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    chipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    chipEmoji: {
        fontSize: 16,
    },
    chipText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    chipTextSelected: {
        color: '#000000',
    },
    pressed: {
        opacity: 0.7,
    },
    reassurance: {
        marginTop: 14,
        fontSize: 14,
        lineHeight: 20,
        color: '#10B981',
        fontFamily: 'Inter_500Medium',
    },
});
