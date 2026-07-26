import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { supabase } from '../lib/supabase';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { checkAndProcessPayday, PaydayResult } from '../lib/paydayTrigger';
import { getPendingHourlyCheckin, type HourlyCheckinPending } from '../lib/hourlyCheckin';
import { notifyCheckinResolved, onRequestCheckinSheet } from '../lib/checkinPrompt';
import { toDateString } from '../utils/paydayLogic';
import { PaydayCheckinSheet } from './PaydayCheckinSheet';
import { PaydaySuccessModal } from './PaydaySuccessModal';
import { getBiometricLockEnabled, onBiometricLockChange } from '../lib/biometricPrefs';

// Dev-only scaffold to visually verify the check-in sheet without a real
// hourly-pay profile / payday. ALWAYS false in committed code — flip locally,
// cold-relaunch to see the sheet, then flip back before committing.
const DEV_FORCE_CHECKIN_SHEET = false;

/** Local YYYY-MM-DD guard: at most one AUTOMATIC check-in prompt per day. An
 *  explicit request (dashboard chip tap) always presents regardless. */
const CHECKIN_LAST_PROMPT_KEY = '@stashai:checkin_last_prompt';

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
    // FIX (push-notif-batch U1): guards against re-entrant native FaceID calls.
    // Without this, a hung `authenticateAsync` (backgrounded mid-prompt, double-
    // background) leaves the lock overlay's retry button re-entering the same
    // stuck call forever — the app looks frozen until force-close.
    const authInFlight = useRef(false);
    const [authPending, setAuthPending] = useState(false);

    // Payday modal state
    const [paydayModalVisible, setPaydayModalVisible] = useState(false);
    const [paydayAmount, setPaydayAmount] = useState(0);
    const [paydayCurrency, setPaydayCurrency] = useState('$');
    const [aiWhisperMessage, setAiWhisperMessage] = useState('');

    // Hourly payday check-in sheet state.
    const [checkinPending, setCheckinPending] = useState<HourlyCheckinPending | null>(null);
    const [checkinSheetVisible, setCheckinSheetVisible] = useState(false);

    // Generate a "Fresh Start" AI whisper message
    const generateFreshStartWhisper = useCallback(async (amount: number, currencySymbol: string) => {
        try {
            const userMessage = `The user just received their payday of ${currencySymbol}${amount.toLocaleString()}. Generate ONE short, motivating "Fresh Start" message (max 25 words). Be warm, encouraging, and specific to the amount. No emojis. Example: "New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready to work for you."`;
            // Timeout race: this runs on the post-unlock path, and a hung edge
            // call would silently swallow the payday modal forever. Late
            // resolution is discarded (fallback already shown).
            const { data, error } = await Promise.race([
                invokeAuthedFunction('gemini-proxy', {
                    body: { action: 'chat', payload: { history: [], userContext: '', userMessage } },
                }),
                new Promise<never>((_, reject) =>
                    setTimeout(() => reject(new Error('whisper timeout')), 8000)
                ),
            ]);
            if (error) throw error;
            if (data?.error) throw new Error(data.error);
            return (data?.result ?? '').trim();
        } catch {
            if (__DEV__) console.log('[PaydayWhisper] AI generation failed, using fallback');
            return `New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready.`;
        }
    }, []);

    // Present the hourly check-in sheet if a check-in is actually pending.
    // `auto` gates automatic (post-unlock) prompts to once per local day via
    // CHECKIN_LAST_PROMPT_KEY; an explicit request (dashboard chip tap, via
    // lib/checkinPrompt.ts) always re-checks and presents regardless — the
    // user asked for it. Always re-fetches rather than trusting a caller's
    // stale snapshot, so a request from a screen that hasn't refreshed can
    // never open the sheet with nothing pending.
    const presentCheckinIfPending = useCallback(async (auto: boolean) => {
        if (auto) {
            try {
                const lastPrompt = await AsyncStorage.getItem(CHECKIN_LAST_PROMPT_KEY);
                if (lastPrompt === toDateString(new Date())) return;
            } catch {
                // best-effort guard; fall through to the pending check
            }
        }

        const pending = await getPendingHourlyCheckin();
        if (!pending) return;

        setCheckinPending(pending);
        setCheckinSheetVisible(true);
        AsyncStorage.setItem(CHECKIN_LAST_PROMPT_KEY, toDateString(new Date())).catch(() => {});
    }, []);

    // Run payday check after vault unlocks, and again on every resume from
    // background (the AppState listener clears paydayChecked). Mobile apps sit
    // in memory for days, so a once-per-process check meant an hourly earner
    // who never cold-started never got the check-in sheet on payday — the one
    // moment the whole feature exists for.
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
            } else if (result.status === 'checkin_due') {
                if (__DEV__) console.log('[PaydayTrigger] Hourly check-in due');
                void presentCheckinIfPending(true);
            } else {
                if (__DEV__) console.log(`[PaydayTrigger] Status: ${result.status}`);
            }
        } catch (err) {
            console.error('[PaydayTrigger] Check failed:', err);
        }
    }, [generateFreshStartWhisper, presentCheckinIfPending]);

    // Dashboard chip (or any future surface) asks us to open the sheet.
    useEffect(() => {
        const unsub = onRequestCheckinSheet(() => {
            void presentCheckinIfPending(false);
        });
        return unsub;
    }, [presentCheckinIfPending]);

    // Dev-only: force the sheet open with a mock pending check-in so the UI
    // can be screenshotted without a real hourly profile/payday. Always a
    // no-op when DEV_FORCE_CHECKIN_SHEET is false (committed state).
    useEffect(() => {
        if (!__DEV__ || !DEV_FORCE_CHECKIN_SHEET) return;
        setCheckinPending({
            cadence: 'weekly',
            stepDays: 7,
            hourlyRate: 12.21,
            currencySymbol: '£',
            typicalHours: 22,
            paydayDate: new Date(),
            missedCount: 1,
            newNextPayday: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            priorNextPayday: toDateString(new Date()),
            priorLastProcessed: null,
        });
        setCheckinSheetVisible(true);
    }, []);

    // Once the hourly check-in succeeds, drive the SAME celebration modal
    // fixed-pay users get on payday — same state, same AI whisper.
    const handleCheckinSuccess = useCallback((result: { amount: number; currencySymbol: string }) => {
        setPaydayAmount(result.amount);
        setPaydayCurrency(result.currencySymbol);
        generateFreshStartWhisper(result.amount, result.currencySymbol)
            .then(setAiWhisperMessage)
            .catch(() => {});
        setPaydayModalVisible(true);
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
                    // A payday may have arrived while we were backgrounded, so
                    // let the check run again on this resume.
                    paydayChecked.current = false;
                    // FIX (BUG-26-8): respect the user's biometric preference on
                    // resume. Without this the vault re-locks even if the user
                    // turned the pref off during the previous session.
                    if (hasBiometrics && lockPrefEnabled) {
                        setIsLocked(true);
                        authenticate();
                        // The post-unlock effect runs the check once isLocked
                        // flips back to false.
                    } else {
                        // Never locks, so nothing else will trigger the check.
                        void runPaydayCheck();
                    }
                    wasBackgrounded.current = false;
                }
            }

            appState.current = nextAppState;
        });

        return () => {
            subscription.remove();
        };
    }, [hasBiometrics, lockPrefEnabled, runPaydayCheck]);

    // FIX (push-notif-batch U1): re-entrancy guard + 30s timeout race.
    //
    // Without a guard, every background→active transition (and every retry tap)
    // called `authenticateAsync()` again with no way to tell a call was already
    // in flight. If the native promise never settles (backgrounded mid-prompt,
    // double-background), the overlay stayed up forever and the "Tap to Unlock"
    // button just re-entered the same stuck call.
    //
    // authInFlight makes concurrent calls a no-op. The 30s race means a hung
    // native call can no longer permanently brick the overlay: on timeout we
    // reset the guard (so a fresh tap issues a NEW native call) but leave
    // isLocked true. On timeout we also best-effort cancelAuthenticate() the
    // hung native session (Android implements it; elsewhere it throws
    // UnavailabilityError, swallowed) — without this, the post-timeout retry
    // stacked a SECOND concurrent native prompt on top of the hung one, which
    // some Android versions reject outright, re-freezing the overlay. If the
    // original promise somehow still resolves successfully we still unlock
    // (spec: don't discard a late success). A late FAILURE/error is only
    // applied if we didn't already time out, so it can't re-lock the vault
    // after a subsequent fresh attempt has already succeeded.
    const AUTH_TIMEOUT_MS = 30000;

    const authenticate = async () => {
        if (authInFlight.current) return;
        authInFlight.current = true;
        // Surfaced on the overlay button ("Unlocking…") so the guard's no-op
        // window doesn't read as a dead button while a native call is pending.
        setAuthPending(true);
        try {
            let timedOut = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timeoutPromise = new Promise<'timeout'>((resolve) => {
                timer = setTimeout(() => {
                    timedOut = true;
                    LocalAuthentication.cancelAuthenticate().catch(() => {});
                    resolve('timeout');
                }, AUTH_TIMEOUT_MS);
            });

            const authPromise = LocalAuthentication.authenticateAsync({
                promptMessage: 'Unlock Stash AI',
                disableDeviceFallback: false,
                cancelLabel: 'Cancel',
            })
                .then((result) => {
                    if (result.success) {
                        // A success always wins, even late — don't discard it.
                        setIsLocked(false);
                    } else if (!timedOut) {
                        setIsLocked(true);
                    }
                })
                .catch((error) => {
                    console.error('Authentication Error:', error);
                    if (!timedOut) setIsLocked(true);
                })
                .finally(() => {
                    if (timer) clearTimeout(timer);
                });

            await Promise.race([authPromise, timeoutPromise]);
            // If the timeout won the race, `authPromise` is still running in the
            // background and will apply its own result via the handlers above
            // whenever it eventually settles — we just don't block on it here.
        } finally {
            authInFlight.current = false;
            setAuthPending(false);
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
            <PaydayCheckinSheet
                visible={checkinSheetVisible}
                pending={checkinPending}
                onClose={() => {
                    setCheckinSheetVisible(false);
                    notifyCheckinResolved();
                }}
                onSuccess={handleCheckinSuccess}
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
                        <Pressable onPress={authenticate} style={[styles.unlockButton, authPending && styles.unlockButtonPending]}>
                            <Text style={styles.unlockButtonText}>{authPending ? 'Unlocking…' : 'Tap to Unlock'}</Text>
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
    unlockButtonPending: {
        opacity: 0.6,
    },
    unlockButtonText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    }
});
