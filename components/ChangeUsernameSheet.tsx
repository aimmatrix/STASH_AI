// components/ChangeUsernameSheet.tsx
//
// Half-sheet shown from the Profile screen. Hosts UsernameForm in 'change'
// mode. If the user is still inside the 7-day cooldown, renders a read-only
// summary with the unlock date instead of the form.

import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { UsernameForm } from './UsernameGate';

interface Props {
    visible: boolean;
    onClose: () => void;
    currentUsername: string | null;
    /** ISO string of when the cooldown ends (null = no cooldown active). */
    cooldownUnlocksAt: string | null;
}

function formatUnlockDate(iso: string): string {
    try {
        const d = new Date(iso);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
        return iso;
    }
}

export function ChangeUsernameSheet({ visible, onClose, currentUsername, cooldownUnlocksAt }: Props) {
    const inCooldown = !!cooldownUnlocksAt && new Date(cooldownUnlocksAt).getTime() > Date.now();

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
                        <Text style={styles.closeText}>Close</Text>
                    </Pressable>
                </View>

                {inCooldown ? (
                    <View style={styles.cooldownBox}>
                        <Text style={styles.heading}>Username</Text>
                        <Text style={styles.currentUsername}>@{currentUsername ?? ''}</Text>
                        <Text style={styles.cooldownText}>
                            You can change your username again on {formatUnlockDate(cooldownUnlocksAt!)}.
                        </Text>
                    </View>
                ) : (
                    <UsernameForm mode="change" onSuccess={onClose} onCancel={onClose} />
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0A0A0A',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        padding: 16,
    },
    closeText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    cooldownBox: {
        padding: 24,
        gap: 12,
    },
    heading: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    currentUsername: {
        fontSize: 18,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    cooldownText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
});
