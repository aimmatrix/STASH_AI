import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { supabase } from '../lib/supabase';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { checkAndProcessPayday, PaydayResult } from '../lib/paydayTrigger';
import { PaydaySuccessModal } from './PaydaySuccessModal';
import { getBiometricLockEnabled, onBiometricLockChange } from '../lib/biometricPrefs';

interface BiometricVaultProps {
    children: React.ReactNode;
    splashFinished: boolean;
    /** Called once each time the vault transitions from locked → unlocked. */
    onUnlock?: () => void;
}

export function BiometricVault({ children, splashFinished, onUnlock }: BiometricVaultProps) {
    const [isLocked, setIsLocked] = useState(true);
    const [hasBiometrics, setHasBiometrics] = useState(false);
    // FIX (BUG-26-8): user preference for biometric lock. When false, the
    // vault never locks even if hardware + enrolment are available.
    const [lockPrefEnabled, setLockPrefEnabled] = useState<boolean>(true);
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
            if (__DEV__) console.log('[PaydayWhisper] AI generation failed, using fallback');
            return `New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready.`;
        }
    }, []);

    // Run payday check after vault unlocks
    const runPaydayCheck = useCallback(async () => {
        if (paydayChecked.current) return;
        paydayChecked.current = true;

        try {
            if (__DEV__) console.log('[PaydayTrigger] Checking payday...');
            const result: PaydayResult = await checkAndProcessPayday();

            if (result.status === 'success') {
                if (__DEV__) console.log(`[PaydayTrigger] 🎉 Payday detected: ${result.currencySymbol}${result.amount}`);
                setPaydayAmount(result.amount);
                setPaydayCurrency(result.currencySymbol);

                // Generate AI whisper in parallel
                const whisper = await generateFreshStartWhisper(result.amount, result.currencySymbol);
                setAiWhisperMessage(whisper);

                // Show the modal
                setPaydayModalVisible(true);
            } else {
                if (__DEV__) console.log(`[PaydayTrigger] Status: ${result.status}`);
            }
        } catch (err) {
            console.error('[PaydayTrigger] Check failed:', err);
        }
    }, [generateFreshStartWhisper]);

    // Load the user's biometric-lock preference and subscribe to changes.
    // When the user toggles it off from Preferences, the vault unlocks
    // immediately so they don't have to quit/relaunch.
    useEffect(() => {
        getBiometricLockEnabled().then(setLockPrefEnabled);
        const unsub = onBiometricLockChange((enabled) => {
            setLockPrefEnabled(enabled);
            if (!enabled) setIsLocked(false);
        });
        return unsub;
    }, []);

    // FIX (BUG-26-1 / -3b): run hardware detection as soon as we mount —
    // do NOT gate on `splashFinished`. Detection is cheap and parallelising
    // it with the splash animation cuts perceived cold-start time by ~400ms.
    // The FaceID prompt itself still waits for splashFinished so the OS
    // modal doesn't collide with our animated splash.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            if (cancelled) return;
            if (hasHardware && isEnrolled) {
                setHasBiometrics(true);
            } else {
                setIsLocked(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    // Trigger the FaceID prompt once the splash has finished AND biometric
    // hardware is available AND the user preference is enabled.
    useEffect(() => {
        if (!splashFinished) return;
        if (!hasBiometrics) return;
        if (!lockPrefEnabled) {
            setIsLocked(false);
            return;
        }
        authenticate();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [splashFinished, hasBiometrics, lockPrefEnabled]);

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
                    // FIX (BUG-26-8): respect the user's biometric preference on
                    // resume. Without this the vault re-locks even if the user
                    // turned the pref off during the previous session.
                    if (hasBiometrics && lockPrefEnabled) {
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
    }, [hasBiometrics, lockPrefEnabled]);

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

    // FIX (BUG-26-3b): render children UNCONDITIONALLY. When the vault is
    // locked we draw the lock UI as an overlay on top, instead of swapping
    // out the entire tree. This preserves expo-router's navigation state
    // through lock/unlock cycles — critically, it means a cold-start deep
    // link to /join-goal/XXX survives FaceID and lands the user on the
    // right screen, not back on the dashboard.
    return (
        <View style={{ flex: 1 }}>
            {children}
            <PaydaySuccessModal
                visible={paydayModalVisible}
                amount={paydayAmount}
                currencySymbol={paydayCurrency}
                aiMessage={aiWhisperMessage}
                onDismiss={() => setPaydayModalVisible(false)}
            />
            {isLocked && (
                <View style={[styles.container, StyleSheet.absoluteFill]}>
                    <View style={styles.header}>
                        <Text style={styles.headerTitle}>STASH AI</Text>
                    </View>
                    <View style={styles.content}>
                        <Pressable onPress={authenticate} style={styles.iconContainer} accessibilityRole="button" accessibilityLabel="Unlock with biometrics">
                            <Fingerprint size={120} color="#10B981" strokeWidth={1} />
                        </Pressable>
                        <Text style={styles.lockedText}>Vault Locked</Text>
                        <Pressable onPress={authenticate} style={styles.unlockButton}>
                            <Text style={styles.unlockButtonText}>Tap to Unlock</Text>
                        </Pressable>
                    </View>
                </View>
            )}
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
