import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useBiometricUnlock } from '../../context/BiometricUnlockContext';
import { emitGoalsChanged } from '../../lib/goals';
import { supabase } from '../../lib/supabase';

// Key used to hand off a pending invite code across the auth flow
export const PENDING_INVITE_KEY = 'pending_invite_code';

type JoinState =
    | 'loading'
    | 'success'
    | 'already_member'
    | 'invalid_code'
    | 'own_goal'
    | 'free_tier'
    | 'error';

export default function JoinGoalScreen() {
    const { code } = useLocalSearchParams<{ code: string }>();
    const { user } = useAuth();
    const router = useRouter();
    const { subscribe } = useBiometricUnlock();

    const [state, setState] = useState<JoinState>('loading');
    const [goalName, setGoalName] = useState('');
    const [goalEmoji, setGoalEmoji] = useState('🎯');
    const [goalId, setGoalId] = useState('');

    // FIX 1: track whether haptics/animation has fired yet; defer until vault unlocks
    const pendingHapticsRef = useRef(false);
    const vaultUnlockedRef = useRef(false);

    useEffect(() => {
        // Subscribe to biometric unlock events. When the vault unlocks:
        // if we already have a pending success, fire the haptics then.
        const unsub = subscribe(() => {
            vaultUnlockedRef.current = true;
            if (pendingHapticsRef.current) {
                pendingHapticsRef.current = false;
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            }
        });
        return unsub;
    }, [subscribe]);

    useEffect(() => {
        if (!code) {
            setState('invalid_code');
            return;
        }

        const upperCode = code.toUpperCase();

        // Always persist the code so that if the user is sent to login first,
        // the goals screen can pick it up after authentication completes.
        AsyncStorage.setItem(PENDING_INVITE_KEY, upperCode);

        // If the user isn't logged in, useProtectedRoute (in AuthContext) will
        // redirect to login. We've already saved the code above — nothing else to do.
        if (!user) return;

        // ── Authenticated: try to join immediately ──────────────────────────
        const doJoin = async () => {
            try {
                const { data, error } = await supabase.rpc('join_shared_goal', {
                    p_invite_code: upperCode,
                });

                // Code is being handled — remove from pending storage
                await AsyncStorage.removeItem(PENDING_INVITE_KEY);

                if (error) {
                    setState('error');
                    return;
                }

                switch (data?.error) {
                    case 'invalid_code':
                        setState('invalid_code');
                        break;

                    case 'own_goal':
                        // Still useful to navigate to the goal they own
                        emitGoalsChanged({ reason: 'created', goalId: data.goal_id });
                        setGoalId(data.goal_id || '');
                        setState('own_goal');
                        break;

                    case 'already_member':
                        emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                        setGoalEmoji(data.goal_emoji || '🎯');
                        setGoalName(data.goal_name || '');
                        setGoalId(data.goal_id || '');
                        setState('already_member');
                        break;

                    case 'free_tier_limit':
                        setState('free_tier');
                        break;

                    default:
                        if (data?.success) {
                            // FIX 1: only fire haptics immediately if vault is already unlocked;
                            // otherwise defer until the onUnlock event fires.
                            emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                            setGoalEmoji(data.goal_emoji || '🎯');
                            setGoalName(data.goal_name || '');
                            setGoalId(data.goal_id || '');
                            setState('success');

                            if (vaultUnlockedRef.current) {
                                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                            } else {
                                pendingHapticsRef.current = true;
                            }
                        } else {
                            setState('error');
                        }
                }
            } catch {
                setState('error');
            }
        };

        doJoin();
    }, [user, code]);

    // ── Navigation helpers ─────────────────────────────────────────────────

    const goToGoals = () => router.replace('/(tabs)/goals');

    // FIX 2: navigate directly to the goal detail page without an intermediate
    // redirect to the goals index. We use replace so the join-goal screen is
    // removed from the stack — the user cannot go "back" to the join screen.
    const goToGoalDetail = () => {
        if (goalId) {
            router.replace({ pathname: '/(tabs)/goals/[id]', params: { id: goalId } });
        } else {
            goToGoals();
        }
    };

    // ── Loading ─────────────────────────────────────────────────────────────

    if (state === 'loading') {
        return (
            <SafeAreaView style={styles.container}>
                <ActivityIndicator size="large" color="#10B981" />
                <Text style={styles.loadingText}>Opening invite…</Text>
            </SafeAreaView>
        );
    }

    // ── Success / already a member ──────────────────────────────────────────

    if (state === 'success' || state === 'already_member') {
        return (
            <SafeAreaView style={styles.container}>
                <Text style={styles.bigEmoji}>{goalEmoji}</Text>
                <Text style={styles.title}>
                    {state === 'success' ? "You're in! 🎉" : 'Already a member'}
                </Text>
                <Text style={styles.subtitle}>
                    {state === 'success'
                        ? `You've joined "${goalName}". Tap below to start contributing.`
                        : `You're already contributing to "${goalName}".`}
                </Text>
                <View style={styles.trackingNotice}>
                    <Text style={styles.trackingNoticeText}>
                        📊 Tracking only — no real money moves yet. Virtual wallet coming soon.
                    </Text>
                </View>
                <Pressable style={styles.primaryBtn} onPress={goToGoalDetail}>
                    <Text style={styles.primaryBtnText}>View Goal</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} onPress={goToGoals}>
                    <Text style={styles.secondaryBtnText}>Go to Goals</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    // ── Invalid code ────────────────────────────────────────────────────────

    if (state === 'invalid_code') {
        return (
            <SafeAreaView style={styles.container}>
                <Text style={styles.bigEmoji}>❓</Text>
                <Text style={styles.title}>Code Not Found</Text>
                <Text style={styles.subtitle}>
                    This invite code doesn't match any shared goal. It may have expired or been typed incorrectly.
                </Text>
                <Pressable style={styles.primaryBtn} onPress={goToGoals}>
                    <Text style={styles.primaryBtnText}>Go to Goals</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    // ── Own goal ────────────────────────────────────────────────────────────

    if (state === 'own_goal') {
        return (
            <SafeAreaView style={styles.container}>
                <Text style={styles.bigEmoji}>👑</Text>
                <Text style={styles.title}>That's Your Goal!</Text>
                <Text style={styles.subtitle}>
                    You created this goal — you're already the group leader.
                </Text>
                <Pressable style={styles.primaryBtn} onPress={goToGoalDetail}>
                    <Text style={styles.primaryBtnText}>View Goal</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    // ── Free tier limit ─────────────────────────────────────────────────────

    if (state === 'free_tier') {
        return (
            <SafeAreaView style={styles.container}>
                <Text style={styles.bigEmoji}>⭐</Text>
                <Text style={styles.title}>Pro Required</Text>
                <Text style={styles.subtitle}>
                    Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.
                </Text>
                <Pressable style={styles.primaryBtn} onPress={goToGoals}>
                    <Text style={styles.primaryBtnText}>View My Goals</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    // ── Generic error ───────────────────────────────────────────────────────

    return (
        <SafeAreaView style={styles.container}>
            <Text style={styles.bigEmoji}>😔</Text>
            <Text style={styles.title}>Something Went Wrong</Text>
            <Text style={styles.subtitle}>
                We couldn't process this invite. Please try again or enter the code manually in the Goals screen.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={goToGoals}>
                <Text style={styles.primaryBtnText}>Go to Goals</Text>
            </Pressable>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        gap: 16,
    },
    loadingText: {
        fontSize: 16,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        marginTop: 16,
    },
    bigEmoji: {
        fontSize: 80,
        marginBottom: 8,
    },
    title: {
        fontSize: 26,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 4,
    },
    trackingNotice: {
        backgroundColor: '#1E3A2F',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#10B98140',
        width: '100%',
    },
    trackingNoticeText: {
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 18,
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        paddingHorizontal: 40,
        width: '100%',
        alignItems: 'center',
        marginTop: 8,
    },
    primaryBtnText: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        color: '#000000',
    },
    secondaryBtn: {
        paddingVertical: 12,
        paddingHorizontal: 40,
        width: '100%',
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    secondaryBtnText: {
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
    },
});
