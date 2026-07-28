import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ArrowUpRight, PiggyBank, Target } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { Analytics } from '../lib/analytics';
import type { FindMoneyIdea, FindMoneyResult } from '../lib/findMoney';
import { translateUiString } from '../lib/i18n/translationStore';

const COLORS = {
    surface: '#111827',
    surfaceAlt: '#0F172A',
    border: '#1F2937',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textFaint: '#6B7280',
    emerald: '#10B981',
    amber: '#F59E0B',
};

interface Props {
    result: FindMoneyResult;
}

/**
 * Renders the "Find me money" answer below an Atlas bubble.
 *
 * Every idea here came back with an id validated against constants/getMoney.ts
 * (see lib/findMoney.ts), so each row deep-links straight into its section of
 * the hub — the model never gets to invent a destination, and the title shown
 * is OUR copy, not its paraphrase.
 */
export default function FindMoneyCard({ result }: Props) {
    const { t } = useTranslation();

    const openIdea = useCallback((idea: FindMoneyIdea) => {
        void Haptics.selectionAsync().catch(() => { });
        Analytics.getMoneyIdeaTapped({ section: idea.section, idea_id: idea.ideaId });
        router.push(`/get-money?section=${idea.section}&source=atlas`);
    }, []);

    const openHub = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        router.push('/get-money?source=atlas');
    }, []);

    const hasLeaks = result.leaks.length > 0;
    const hasIdeas = result.ideas.length > 0;

    return (
        <View style={styles.card} testID="find-money-card">
            {hasLeaks && (
                <View style={styles.block}>
                    <Text style={styles.blockLabel}>{t('find_money_leaks_label')}</Text>
                    {result.leaks.map((leak, i) => (
                        <View key={`leak-${i}`} style={styles.leakRow}>
                            <PiggyBank size={15} color={COLORS.emerald} />
                            <View style={styles.rowCopy}>
                                <Text style={styles.rowTitle}>
                                    {translateUiString(leak.title)}
                                    <Text style={styles.leakAmount}>
                                        {`  ${result.currencySymbol}${leak.amountPerMonth.toFixed(0)}/mo`}
                                    </Text>
                                </Text>
                                {leak.how ? (
                                    <Text style={styles.rowBody}>{translateUiString(leak.how)}</Text>
                                ) : null}
                            </View>
                        </View>
                    ))}
                </View>
            )}

            {hasIdeas && (
                <View style={styles.block}>
                    <Text style={styles.blockLabel}>{t('find_money_ideas_label')}</Text>
                    {result.ideas.map((idea) => (
                        <Pressable
                            key={idea.ideaId}
                            style={styles.ideaRow}
                            onPress={() => openIdea(idea)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString(idea.title)}
                            testID={`find-money-idea-${idea.ideaId}`}
                        >
                            <View style={styles.rowCopy}>
                                <Text style={styles.rowTitle}>{translateUiString(idea.title)}</Text>
                                {idea.whyYou ? (
                                    <Text style={styles.rowBody}>{translateUiString(idea.whyYou)}</Text>
                                ) : null}
                            </View>
                            <ArrowUpRight size={16} color={COLORS.textFaint} />
                        </Pressable>
                    ))}
                </View>
            )}

            {result.goalTie && (
                <View style={styles.goalTie}>
                    <Target size={15} color={COLORS.amber} />
                    <View style={styles.rowCopy}>
                        <Text style={styles.blockLabel}>{t('find_money_goal_label')}</Text>
                        <Text style={styles.goalTieText}>{translateUiString(result.goalTie.line)}</Text>
                    </View>
                </View>
            )}

            <Pressable
                style={styles.hubBtn}
                onPress={openHub}
                accessibilityRole="button"
                accessibilityLabel={t('find_money_open_hub')}
            >
                <Text style={styles.hubBtnText}>{t('find_money_open_hub')}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginTop: 10,
        marginHorizontal: 4,
        padding: 14,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    block: {
        marginBottom: 14,
    },
    blockLabel: {
        color: COLORS.textFaint,
        fontSize: 10.5,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        fontFamily: 'Inter_600SemiBold',
    },
    leakRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 9,
        marginTop: 9,
    },
    ideaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        marginTop: 9,
        padding: 11,
        borderRadius: 12,
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    rowCopy: {
        flex: 1,
    },
    rowTitle: {
        color: COLORS.text,
        fontSize: 13.5,
        lineHeight: 19,
        fontFamily: 'Inter_600SemiBold',
    },
    leakAmount: {
        color: COLORS.emerald,
        fontFamily: 'Inter_700Bold',
    },
    rowBody: {
        color: COLORS.textMuted,
        fontSize: 12.5,
        lineHeight: 18,
        marginTop: 3,
        fontFamily: 'Inter_400Regular',
    },
    goalTie: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 9,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    goalTieText: {
        color: COLORS.text,
        fontSize: 13,
        lineHeight: 19,
        marginTop: 3,
        fontFamily: 'Inter_400Regular',
    },
    hubBtn: {
        marginTop: 14,
        paddingVertical: 11,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    hubBtnText: {
        color: COLORS.text,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
});
