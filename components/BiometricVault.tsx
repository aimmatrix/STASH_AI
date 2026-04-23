import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { checkAndProcessPayday, PaydayResult } from '../lib/paydayTrigger';
import { PaydaySuccessModal } from './PaydaySuccessModal';

interface BiometricVaultProps {
    children: React.ReactNode;
    splashFinished: boolean;
    /** Called once each time the vault transitions from locked → unlocked. */
    onUnlock?: () => void;
}

export function BiometricVault({ children, splashFinished, onUnlock }: BiometricVaultProps) {
    const [isLocked, setIsLocked] = useState(true);
    const [hasBiometrics, setHasBiometrics] = useState(false);
    const appState = useRef(AppState.currentState);
    const wasBackgrounded = useRef(false);
    const paydayChecked = useRef(false);

    // Payday modal state
    const [paydayModalVisible, setPaydayModalVisible] = useState(false);
    const [paydayAmount, setPaydayAmount] = useState(0);
    const [paydayCurrency, setPaydayCurrency] = useState('$');
    const [aiWhisperMessage, setAiWhisperMessage] = useState('');

    // Generate a "Fresh Start" AI whisper message
    const generateFreshStartWhisper = useCallback(async (amount: number, currencySymbol: string) => {
        try {
            const userMessage = `The user just received their payday of ${currencySymbol}${amount.toLocaleString()}. Generate ONE short, motivating "Fresh Start" message (max 25 words). Be warm, encouraging, and specific to the amount. No emojis. Example: "New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready to work for you."`;
            const { data, error } = await invokeAuthedFunction('gemini-proxy', {
                body: { action: 'chat', payload: { history: [], userContext: '', userMessage } },
            });
            if (error) throw error;
            if (data?.error) throw new Error(data.error);
            return (data?.result ?? '').trim();
        } catch {
            console.log('[PaydayWhisper] AI generation failed, using fallback');
            return `New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready.`;
        }
    }, []);

    // Run payday check after vault unlocks
    const runPaydayCheck = useCallback(async () => {
        if (paydayChecked.current) return;
        paydayChecked.current = true;

        try {
            console.log('[PaydayTrigger] Checking payday...');
            const result: PaydayResult = await checkAndProcessPayday();

            if (result.status === 'success') {
                console.log(`[PaydayTrigger] 🎉 Payday detected: ${result.currencySymbol}${result.amount}`);
                setPaydayAmount(result.amount);
                setPaydayCurrency(result.currencySymbol);

                // Generate AI whisper in parallel
                const whisper = await generateFreshStartWhisper(result.amount, result.currencySymbol);
                setAiWhisperMessage(whisper);

                // Show the modal
                setPaydayModalVisible(true);
            } else {
                console.log(`[PaydayTrigger] Status: ${result.status}`);
            }
        } catch (err) {
            console.error('[PaydayTrigger] Check failed:', err);
        }
    }, [generateFreshStartWhisper]);

    // Initial check for hardware support — wait until splash is fully gone
    useEffect(() => {
        if (!splashFinished) return;
        async function checkBiometrics() {
            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();

            if (hasHardware && isEnrolled) {
                setHasBiometrics(true);
                authenticate();
            } else {
                setIsLocked(false);
            }
        }
        checkBiometrics();
    }, [splashFinished]);

    // Trigger payday check + onUnlock callback when vault unlocks
    useEffect(() => {
        if (!isLocked) {
            runPaydayCheck();
            onUnlock?.();
        }
    }, [isLocked, runPaydayCheck, onUnlock]);

    // AppState listener for background/foreground
    useEffect(() => {
        const subscription = AppState.addEventListener('change', nextAppState => {
            if (nextAppState === 'background') {
                wasBackgrounded.current = true;
            }

            if (nextAppState === 'active') {
                if (wasBackgrounded.current) {
                    if (hasBiometrics) {
                        setIsLocked(true);
                        authenticate();
                    }
                    wasBackgrounded.current = false;
                }
            }

            appState.current = nextAppState;
        });

        return () => {
            subscription.remove();
        };
    }, [hasBiometrics]);

    const authenticate = async () => {
        try {
            const result = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Unlock Stash AI',
                disableDeviceFallback: false,
                cancelLabel: 'Cancel',
            });

            if (result.success) {
                setIsLocked(false);
            } else {
                setIsLocked(true);
            }
        } catch (error) {
            console.error('Authentication Error:', error);
            setIsLocked(true);
        }
    };

    if (!isLocked) {
        return (
            <>
                {children}
                <PaydaySuccessModal
                    visible={paydayModalVisible}
                    amount={paydayAmount}
                    currencySymbol={paydayCurrency}
                    aiMessage={aiWhisperMessage}
                    onDismiss={() => setPaydayModalVisible(false)}
                />
            </>
        );
    }

    // Lock Screen UI
    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>STASH AI</Text>
            </View>

            {/* Lock Content */}
            <View style={styles.content}>
                <Pressable onPress={authenticate} style={styles.iconContainer}>
                    <Fingerprint size={120} color="#10B981" strokeWidth={1} />
                </Pressable>
                <Text style={styles.lockedText}>Vault Locked</Text>
                <Pressable onPress={authenticate} style={styles.unlockButton}>
                    <Text style={styles.unlockButtonText}>Tap to Unlock</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    header: {
        paddingTop: 60,
        paddingHorizontal: 24,
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 2,
        fontFamily: 'Inter_700Bold', // Assuming font is available globally
    },
    content: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 32,
    },
    iconContainer: {
        // Pulse effect or interaction could go here
    },
    lockedText: {
        fontSize: 24,
        fontWeight: '600',
        color: '#FFFFFF',
        marginTop: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    unlockButton: {
        paddingVertical: 12,
        paddingHorizontal: 32,
        borderRadius: 24,
        backgroundColor: 'rgba(16, 185, 129, 0.1)', // Subtle tint
        borderWidth: 1,
        borderColor: '#10B981',
    },
    unlockButtonText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    }
});
