import { BatteryWarning, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { GoalPriorityChip } from './GoalPriorityChip';
import type { GoalPriority } from '../lib/goalPriority';

export interface GoalCardProps {
    id?: string;
    name: string;
    current_amount: number;
    cap_amount: number; // replacing target_amount for the capped syntax requested
    type: 'capped_savings' | 'sinking_fund' | 'debt_payoff' | string;
    /** High/medium/low. Renders a 🔥 chip for high, a dot for medium, nothing for low. */
    priority?: GoalPriority;
}

export const GoalCard = ({ name, current_amount, cap_amount, type, priority }: GoalCardProps) => {
    const isCappedSavings = type === 'capped_savings';
    const isMaxedOut = current_amount >= cap_amount;

    if (isCappedSavings) {
        const fillPercentage = Math.min((current_amount / cap_amount) * 100, 100);

        return (
            <View style={[styles.card, isMaxedOut ? styles.cardMaxedOut : styles.cardNormal]}>
                <View style={styles.header}>
                    <View style={styles.titleRow}>
                        <Text style={styles.title}>{name}</Text>
                        <GoalPriorityChip priority={priority} />
                    </View>
                    {isMaxedOut ? (
                        <View style={styles.statusBadge}>
                            <ShieldCheck size={16} color="#10B981" />
                            <Text style={styles.statusTextLocked}>Locked & Fully Funded</Text>
                        </View>
                    ) : (
                        <View style={styles.statusBadge}>
                            <BatteryWarning size={16} color="#F59E0B" />
                            <Text style={styles.statusTextFunding}>Funding...</Text>
                        </View>
                    )}
                </View>

                {/* Physical Container Style (Battery / Vault) */}
                <View style={[styles.vaultContainer, isMaxedOut && styles.vaultContainerMaxedOut]}>
                    <View
                        style={[
                            styles.vaultFill,
                            { width: `${fillPercentage}%`, backgroundColor: isMaxedOut ? '#10B981' : '#F59E0B' }
                        ]}
                    />
                </View>

                <View style={styles.footer}>
                    <Text style={styles.amountText}>
                        ${current_amount.toFixed(2)} <Text style={styles.capText}>/ ${cap_amount.toFixed(2)}</Text>
                    </Text>
                </View>

                {isMaxedOut && (
                    <View style={styles.banner}>
                        <Text style={styles.bannerText}>
                            Maxed out! Stash AI is redirecting extra funds to your next priority.
                        </Text>
                    </View>
                )}
            </View>
        );
    }

    // Fallback for standard goals (like sinking funds)
    const fallbackPercentage = Math.min((current_amount / cap_amount) * 100, 100);
    return (
        <View style={styles.cardStandard}>
            <View style={styles.titleRow}>
                <Text style={styles.title}>{name}</Text>
                <GoalPriorityChip priority={priority} />
            </View>
            <View style={styles.standardProgressBar}>
                <View style={[styles.standardProgressFill, { width: `${fallbackPercentage}%` }]} />
            </View>
            <Text style={styles.amountTextStandard}>
                ${current_amount.toFixed(2)} / ${cap_amount.toFixed(2)}
            </Text>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#111111',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        marginBottom: 16,
    },
    cardNormal: {
        borderColor: '#333333',
    },
    cardMaxedOut: {
        borderColor: '#10B981',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexShrink: 1,
    },
    title: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1A1A1A',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 20,
        gap: 6,
    },
    statusTextLocked: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    statusTextFunding: {
        color: '#F59E0B',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    vaultContainer: {
        height: 32,
        backgroundColor: '#111827',
        borderRadius: 8,
        borderWidth: 2,
        borderColor: '#333333',
        padding: 2,
        marginBottom: 12,
        overflow: 'hidden',
    },
    vaultContainerMaxedOut: {
        borderColor: '#10B981',
    },
    vaultFill: {
        height: '100%',
        borderRadius: 4,
    },
    footer: {
        alignItems: 'flex-start',
    },
    amountText: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    capText: {
        color: '#666666',
        fontSize: 16,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    banner: {
        marginTop: 16,
        backgroundColor: '#10B98120', // 20% opacity green
        padding: 12,
        borderRadius: 8,
        borderLeftWidth: 4,
        borderLeftColor: '#10B981',
    },
    bannerText: {
        color: '#10B981',
        fontSize: 13,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
        lineHeight: 18,
    },

    // Standard Card Styles
    cardStandard: {
        backgroundColor: '#111111',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#222222',
        marginBottom: 16,
    },
    standardProgressBar: {
        height: 8,
        backgroundColor: '#222222',
        borderRadius: 4,
        marginVertical: 12,
    },
    standardProgressFill: {
        height: '100%',
        backgroundColor: '#3B82F6',
        borderRadius: 4,
    },
    amountTextStandard: {
        color: '#AAAAAA',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
});
