import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useBiometricUnlock } from '../../context/BiometricUnlockContext';
import { emitGoalsChanged } from '../../lib/goals';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { supabase } from '../../lib/supabase';

// Key used to hand off a pending invite code across the auth flow
export const PENDING_INVITE_KEY = 'pending_invite_code';

type JoinState =
    | 'loading'        // fetching the preview
    | 'preview'        // preview loaded; waiting for user to tap "Join Goal"
    | 'joining'        // user tapped Join — RPC in flight
    | 'success'
    | 'already_member'
    | 'invalid_code'
    | 'own_goal'
    | 'free_tier'
    | 'error';

interface GoalPreview {
    goal_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    percent_complete: number;
}

export default function JoinGoalScreen() {
    const { code } = useLocalSearchParams<{ code: string }>();
    const { user } = useAuth();
    const router = useRouter();
    const { subscribe } = useBiometricUnlock();

    const [state, setState] = useState<JoinState>('loading');
    const [goalName, setGoalName] = useState('');
    const [goalEmoji, setGoalEmoji] = useState('🎯');
    const [goalId, setGoalId] = useState('');
    const [preview, setPreview] = useState<GoalPreview | null>(null);
    const [joinError, setJoinError] = useState<string | null>(null);

    const pendingHapticsRef = useRef(false);
    const vaultUnlockedRef = useRef(false);

    useEffect(() => {
        const unsub = subscribe(() => {
            vaultUnlockedRef.current = true;
            if (pendingHapticsRef.current) {
                pendingHapticsRef.current = false;
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            }
        });
        return unsub;
    }, [subscribe]);

    // Extracted so the inline Retry button (transient/network failures) can
    // re-run the exact same fetch without duplicating the RPC + branching logic.
    const loadPreview = useCallback(async (upperCode: string) => {
        try {
            const { data } = await supabase.rpc('get_goal_preview_by_code', {
                p_invite_code: upperCode,
            });
            // The RPC returns 'not_found' for a code with no match; 'invalid_code'
            // was the originally-assumed shape. Accept both so a real miss lands
            // on the "Code Not Found" screen instead of the generic error dead-end.
            if (!data || data.error === 'invalid_code' || data.error === 'not_found') {
                setState('invalid_code');
                return;
            }
            if (data.error) {
                setState('error');
                return;
            }
            setPreview(data as GoalPreview);
            setGoalEmoji(data.emoji || '🎯');
            setGoalName(data.name || '');
            setGoalId(data.goal_id || '');
            setState('preview');
        } catch {
            setState('error');
        }
    }, []);

    // FIX (BUG-26-3a): fetch the goal PREVIEW first. Do NOT auto-join. The
    // user confirms by tapping the "Join Goal" button below — this matches
    // the behaviour of every other share-invite surface (Notion, Figma,
    // Google Docs, etc.) and prevents accidental joins from misclicks.
    useEffect(() => {
        if (!code) {
            setState('invalid_code');
            return;
        }

        const upperCode = code.toUpperCase();

        // Persist so the goals tab can still pick it up if auth redirects.
        AsyncStorage.setItem(PENDING_INVITE_KEY, upperCode).catch(() => {});

        if (!user) return; // redirect to login; preview loads after auth

        loadPreview(upperCode);
    }, [user, code, loadPreview]);

    // Inline Retry for transient/network failures (NOT a definitive rejection
    // like invalid_code/own_goal/free_tier — those have their own dead-end screens).
    const handleRetry = useCallback(() => {
        if (!code) return;
        setState('loading');
        loadPreview(code.toUpperCase());
    }, [code, loadPreview]);

    // "Not now" / decline: clear the pending invite so the Goals tab doesn't
    // instantly reopen the same invite on next launch.
    const handleDecline = useCallback(() => {
        AsyncStorage.removeItem(PENDING_INVITE_KEY).catch(() => {});
        router.replace('/(tabs)/goals');
    }, [router]);

    // Generic "leave this screen" for states with no other exit (loading spinner,
    // dead-end error screens). Does NOT clear the pending invite — this is not a
    // decline, just an escape hatch so the user is never trapped.
    const handleBack = useCallback(() => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/(tabs)/goals');
        }
    }, [router]);

    // Invoked when the user taps "Join Goal" on the preview screen.
    const handleJoin = useCallback(async () => {
        if (!code) return;
        setJoinError(null);
        setState('joining');
        try {
            const { data, error } = await supabase.rpc('join_shared_goal', {
                p_invite_code: code.toUpperCase(),
            });
            await AsyncStorage.removeItem(PENDING_INVITE_KEY).catch(() => {});

            if (error) {
                setJoinError('Something went wrong. Please try again.');
                setState('preview');
                return;
            }

            // A joined goal adds its hold to safe-to-spend: tell the dashboard.
            if (data?.success || data?.error === 'already_member') emitDashboardInvalidate('goal-joined');

            switch (data?.error) {
                case 'invalid_code':
                    setState('invalid_code');
                    break;
                case 'own_goal':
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
                        setJoinError('Something went wrong. Please try again.');
                        setState('preview');
                    }
            }
        } catch {
            setJoinError('Something went wrong. Please try again.');
            setState('preview');
        }
    }, [code]);

    // Format currency-agnostic amounts from the RPC (which returns numeric values).
    const formatAmount = (amount: number): string => {
        if (amount >= 1000) return `${(amount / 1000).toFixed(1).replace(/\.0$/, '')}k`;
        return amount.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    };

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

    // ── Loading (fetching preview) ──────────────────────────────────────────

    if (state === 'loading') {
        return (
            <SafeAreaView style={styles.container}>
                <Pressable
                    style={styles.backBtn}
                    onPress={handleBack}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
                <ActivityIndicator size="large" color="#10B981" />
                <Text style={styles.loadingText}>Opening invite…</Text>
            </SafeAreaView>
        );
    }

    // ── Preview (NOT joined yet — user must tap the button) ─────────────────

    if (state === 'preview' || state === 'joining') {
        return (
            <SafeAreaView style={styles.container}>
                <Text style={styles.bigEmoji}>{preview?.emoji || '🎯'}</Text>
                <Text style={styles.title}>{preview?.name || 'Shared Goal'}</Text>
                {preview && (
                    <>
                        <Text style={styles.subtitle}>
                            {preview.percent_complete}% of {formatAmount(preview.target_amount)} saved
                        </Text>
                        <View style={styles.progressBarTrack}>
                            <View
                                style={[
                                    styles.progressBarFill,
                                    { width: `${Math.min(preview.percent_complete, 100)}%` as any },
                                ]}
                            />
                        </View>
                        <Text style={styles.progressCaption}>
                            {formatAmount(preview.current_amount)} of {formatAmount(preview.target_amount)} so far
                        </Text>
                    </>
                )}
                <View style={styles.trackingNotice}>
                    <Text style={styles.trackingNoticeText}>
                        📊 Tracking only — no real money moves yet. Virtual wallet coming soon.
                    </Text>
                </View>
                {joinError && (
                    <Text style={styles.errorText}>{joinError}</Text>
                )}
                <Pressable
                    style={[styles.primaryBtn, state === 'joining' && styles.primaryBtnLoading]}
                    onPress={handleJoin}
                    disabled={state === 'joining'}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Join the shared goal ${preview?.name ?? ''}`}
                >
                    {state === 'joining' ? (
                        <ActivityIndicator color="#000000" />
                    ) : (
                        <Text style={styles.primaryBtnText}>Join Goal</Text>
                    )}
                </Pressable>
                <Pressable
                    style={styles.secondaryBtn}
                    onPress={handleDecline}
                    disabled={state === 'joining'}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel="Cancel and go to my goals"
                >
                    <Text style={styles.secondaryBtnText}>Not now</Text>
                </Pressable>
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
                <Pressable
                    style={styles.backBtn}
                    onPress={handleBack}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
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
            <Pressable
                style={styles.backBtn}
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel="Go back"
            >
                <ChevronLeft size={22} color="#F9FAFB" />
            </Pressable>
            <Text style={styles.bigEmoji}>😔</Text>
            <Text style={styles.title}>Something Went Wrong</Text>
            <Text style={styles.subtitle}>
                We couldn't process this invite. Please try again or enter the code manually in the Goals screen.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={handleRetry}>
                <Text style={styles.primaryBtnText}>Retry</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={goToGoals}>
                <Text style={styles.secondaryBtnText}>Go to Goals</Text>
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
    backBtn: {
        position: 'absolute',
        top: 16,
        left: 16,
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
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
    primaryBtnLoading: {
        opacity: 0.7,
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
    // Progress preview
    progressBarTrack: {
        width: '100%',
        height: 8,
        backgroundColor: '#374151',
        borderRadius: 4,
        overflow: 'hidden',
        marginTop: 8,
    },
    progressBarFill: {
        height: 8,
        backgroundColor: '#10B981',
        borderRadius: 4,
    },
    progressCaption: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
    },
    errorText: {
        fontSize: 13,
        color: '#EF4444',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});
