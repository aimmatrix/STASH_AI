import { BlurView } from 'expo-blur';
import { isWhiteTheme, keepColors } from '../../lib/theme/applyTheme';
import * as Haptics from 'expo-haptics';
import { Lock } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { Achievement } from '../../hooks/useAchievements';

interface BadgeGridProps {
    achievements: Achievement[];
}

export const BadgeGrid: React.FC<BadgeGridProps> = ({ achievements }) => {
    const [selectedBadge, setSelectedBadge] = useState<Achievement | null>(null);

    const handlePressBadge = (badge: Achievement) => {
        Haptics.selectionAsync();
        setSelectedBadge(badge);
    };

    const renderBadge = (item: Achievement) => {
        const isEarned = item.unlocked;

        return (
            <Pressable
                key={item.id}
                style={styles.badgeContainer}
                onPress={() => handlePressBadge(item)}
            >
                <View style={[styles.badgeCircle, isEarned ? (isWhiteTheme() ? WHITE_EARNED : styles.earnedBadge) : [styles.lockedBadge, isWhiteTheme() && WHITE_LOCKED]]}>
                    <Text style={styles.badgeEmoji}>{item.icon}</Text>
                    {!isEarned && (
                        <View style={styles.lockOverlay}>
                            <Lock size={14} color="#999999" />
                        </View>
                    )}
                </View>
                <Text style={[styles.badgeName, !isEarned && styles.badgeNameLocked]} numberOfLines={1}>
                    {item.title}
                </Text>
            </Pressable>
        );
    };

    // Chunk achievements into rows of 4 for the grid
    const rows: Achievement[][] = [];
    for (let i = 0; i < achievements.length; i += 4) {
        rows.push(achievements.slice(i, i + 4));
    }

    return (
        <>
            <View style={styles.gridContainer}>
                {rows.map((row, rowIndex) => (
                    <View key={rowIndex} style={styles.row}>
                        {row.map((badge) => (
                            <React.Fragment key={badge.id}>
                                {renderBadge(badge)}
                            </React.Fragment>
                        ))}
                    </View>
                ))}
            </View>

            {/* Detail Modal */}
            <Modal
                visible={!!selectedBadge}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedBadge(null)}
            >
                <Pressable style={() => styles.modalOverlay} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={() => setSelectedBadge(null)}>
                    <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill} />
                    <Pressable style={styles.modalContent} onPress={(e) => e.stopPropagation()}>
                        <View style={styles.modalHeader}>
                            <View style={[styles.modalBadgeCircle, selectedBadge?.unlocked ? (isWhiteTheme() ? WHITE_EARNED : styles.earnedBadge) : styles.lockedBadge]}>
                                <Text style={styles.modalEmoji}>{selectedBadge?.icon}</Text>
                            </View>
                        </View>

                        <Text style={styles.modalTitle}>{selectedBadge?.title}</Text>
                        <Text style={styles.modalDescription}>{selectedBadge?.description}</Text>

                        {selectedBadge?.unlocked ? (
                            <View style={styles.earnedDateContainer}>
                                <Text style={styles.earnedEmoji}>🏆</Text>
                                <Text style={styles.earnedDateText}>
                                    {selectedBadge.earnedAt
                                        ? `Earned on ${new Date(selectedBadge.earnedAt).toLocaleDateString(undefined, {
                                            year: 'numeric',
                                            month: 'long',
                                            day: 'numeric'
                                        })}`
                                        : 'Unlocked'}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.lockedContainer}>
                                <Lock size={16} color="#666666" />
                                <Text style={styles.lockedText}>Locked</Text>
                            </View>
                        )}

                        <Pressable style={styles.closeButton} onPress={() => setSelectedBadge(null)}>
                            <Text style={styles.closeButtonText}>Close</Text>
                        </Pressable>
                    </Pressable>
                </Pressable>
            </Modal>
        </>
    );
};

// Earned badges on White: soft mint, so a full grid doesn't read as black discs.
const WHITE_LOCKED = keepColors({ borderColor: '#949495', opacity: 0.6 });
const WHITE_EARNED = keepColors({ backgroundColor: 'rgba(16,185,129,0.13)', borderColor: 'rgba(16,185,129,0.35)' });

const styles = StyleSheet.create({
    gridContainer: {
        paddingVertical: 10,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        gap: 8,
        marginBottom: 16,
    },
    badgeContainer: {
        width: '23%',
        alignItems: 'center',
    },
    badgeCircle: {
        width: 68,
        height: 68,
        borderRadius: 34,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
        borderWidth: 1,
    },
    earnedBadge: {
        backgroundColor: '#10B981',
        borderColor: '#059669',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
    lockedBadge: {
        backgroundColor: '#1A1A1A',
        borderColor: '#333333',
        opacity: 0.45,
    },
    badgeEmoji: {
        fontSize: 28,
    },
    lockOverlay: {
        position: 'absolute',
        bottom: -4,
        right: -4,
        backgroundColor: '#222222',
        borderRadius: 10,
        padding: 3,
        borderWidth: 2,
        borderColor: '#111827',
    },
    badgeName: {
        color: '#E5E5E5',
        fontSize: 11,
        fontWeight: '600',
        textAlign: 'center',
        fontFamily: 'Inter_600SemiBold',
    },
    badgeNameLocked: {
        color: '#666666',
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalContent: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 32,
        width: '100%',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
        elevation: 10,
    },
    modalHeader: {
        marginBottom: 20,
    },
    modalBadgeCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
    },
    modalEmoji: {
        fontSize: 44,
    },
    modalTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#FFFFFF',
        marginBottom: 8,
        textAlign: 'center',
        fontFamily: 'Inter_700Bold',
    },
    modalDescription: {
        fontSize: 16,
        color: '#A3A3A3',
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    earnedDateContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        gap: 8,
        marginBottom: 24,
    },
    earnedEmoji: {
        fontSize: 16,
    },
    earnedDateText: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    lockedContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#262626',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        gap: 8,
        marginBottom: 24,
    },
    lockedText: {
        color: '#A3A3A3',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    closeButton: {
        width: '100%',
        backgroundColor: '#1A1A1A',
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
    },
    closeButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
