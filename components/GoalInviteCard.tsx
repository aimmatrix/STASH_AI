// components/GoalInviteCard.tsx
//
// Root-mounted modal invite CARD (not the toast) for incoming goal invites.
// Triggered via lib/goalInviteStore's presentGoalInviteCard() — from a tapped
// `goal_invite` push notification (app/_layout.tsx's handleTypedNotificationTap)
// or from InvitesBanner detecting unseen pending invites on foreground.
// Visual idiom copied from InvitesBanner/JoinGoalSheet (dark surface + green
// accent); entrance animation copied from
// components/achievements/NewBadgeModal.tsx (a reanimated spring).
//
// It presents through components/ScreenOverlay, never a transparent native RN
// modal. A tapped `goal_invite` push is a cold-start entry point: the card is
// asked to present while the launch splash and the Face ID gate are still up,
// which is exactly when a transparent native modal gets orphaned as an
// invisible window that keeps swallowing every tap while its children stop
// painting — the screen underneath looks normal and is frozen (the class
// documented in ScreenOverlay.tsx). In-tree there is nothing to orphan.
//
// Deltas from the native modal it replaced:
//
//  • None on animation. The entrance and exit are this component's own
//    reanimated opacity/scale/translate, not the presenter's — `animationType`
//    was already "none" — and closeModal() still holds the card mounted for
//    EXIT_MS before flipping `visible`, so the fade-out survives intact.
//    ScreenOverlay's own lack of an exit animation costs nothing here.
//
//  • Coverage. ScreenOverlay fills the screen's CONTENT BOX, not the window.
//    This card is mounted at app/_layout.tsx as a direct child of the app's
//    GestureHandlerRootView, whose other children are the navigator and
//    absolutely positioned banners, so the box IS the window and the backdrop
//    still covers everything. On Android it now also dims under the status
//    bar, which the old modal did not (it was not statusBarTranslucent) —
//    consistent with every other overlay in the app. Move this mount under
//    navigator chrome and the dim would stop at that chrome's edge.
//
//  • Hardware Back still dismisses: ScreenOverlay owns and consumes it while
//    visible, as the modal's onRequestClose did.
//
// "Seen" ownership: this component is the ONLY writer of the goal-invite seen
// set (lib/goalInviteStore's markGoalInvitesSeen) — an invite is marked seen
// once it has actually been shown/accepted/declined/dismissed HERE, never
// merely detected. InvitesBanner only asks this card to check; if it marked
// invites seen itself it would race this card and filter them out before
// they're ever displayed.

import * as Haptics from 'expo-haptics';
import { Check, Target, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_CURRENCIES } from '../constants/Currencies';
import {
    fetchGoalInvites,
    markGoalInvitesSeen,
    onPresentGoalInviteCard,
    readSeenGoalInvites,
} from '../lib/goalInviteStore';
import { emitGoalsChanged } from '../lib/goals';
import { SPRING } from '../lib/motion';
import { respondToGoalInvite, type IncomingGoalInvite } from '../hooks/useGoalInvites';
import { resolveDisplayName } from '../lib/userDisplay';
import { translateUiString } from '../lib/i18n/translationStore';

const ACCENT = '#10B981';
const SURFACE = '#1F2937';
const SURFACE_DEEP = '#111827';
const TEXT_PRIMARY = '#FFFFFF';
const TEXT_MUTED = '#9CA3AF';
const DANGER = '#EF4444';

// Entrance/exit timings — kept in one place so the JS-thread setTimeout used
// to flip `visible` (see NewBadgeModal) stays in lockstep with the worklet
// animation durations below.
const EXIT_MS = 180;
const SUCCESS_HOLD_MS = 900;

type Phase = 'invite' | 'success';

export function GoalInviteCard() {
    const { user } = useAuth();
    const router = useRouter();

    const [visible, setVisible] = useState(false);
    const [queue, setQueue] = useState<IncomingGoalInvite[]>([]);
    const [index, setIndex] = useState(0);
    const [phase, setPhase] = useState<Phase>('invite');
    const [busy, setBusy] = useState(false);
    const [successGoalName, setSuccessGoalName] = useState<string>('');
    // Guards against a second presentGoalInviteCard() call (e.g. an AppState
    // oscillation re-firing InvitesBanner's check) resetting a queue the user
    // is already mid-way through.
    const presentingRef = useRef(false);

    const opacity = useSharedValue(0);
    const scale = useSharedValue(0.92);
    const translateY = useSharedValue(16);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: opacity.value,
        transform: [{ translateY: translateY.value }, { scale: scale.value }],
    }));

    const animateIn = useCallback(() => {
        opacity.value = withTiming(1, { duration: 220 });
        scale.value = withSpring(1, SPRING.gentle);
        translateY.value = withSpring(0, SPRING.gentle);
    }, [opacity, scale, translateY]);

    const closeModal = useCallback((after?: () => void) => {
        opacity.value = withTiming(0, { duration: EXIT_MS });
        scale.value = withTiming(0.94, { duration: EXIT_MS });
        translateY.value = withTiming(12, { duration: EXIT_MS });
        setTimeout(() => {
            setVisible(false);
            setQueue([]);
            setIndex(0);
            setPhase('invite');
            presentingRef.current = false;
            after?.();
        }, EXIT_MS);
    }, [opacity, scale, translateY]);

    // Sign-out / account switch while the card is up: this card is mounted at
    // the root, not on a screen, so the navigator swapping to the login screen
    // does not tear it down — without this it would stay stranded over the
    // login screen showing the previous user's invite.
    useEffect(() => {
        if (!user?.id && visible) closeModal();
    }, [user?.id, visible, closeModal]);

    const advance = useCallback(() => {
        setIndex((i) => {
            const next = i + 1;
            if (next >= queue.length) {
                closeModal();
                return i;
            }
            return next;
        });
    }, [queue.length, closeModal]);

    const handlePresent = useCallback(async (inviteId?: string) => {
        if (!user?.id || presentingRef.current) return;
        presentingRef.current = true;
        try {
            let overview = await fetchGoalInvites();
            if (inviteId && !overview.incoming.some((inv) => inv.invite_id === inviteId)) {
                // A just-received invite's push may beat the 30s cache —
                // force a fresh read before concluding it's gone.
                overview = await fetchGoalInvites({ force: true });
            }
            const seen = await readSeenGoalInvites(user.id);
            let pendingUnseen = overview.incoming.filter((inv) => !seen.has(inv.invite_id));

            if (inviteId) {
                const target = pendingUnseen.find((inv) => inv.invite_id === inviteId);
                if (target) {
                    pendingUnseen = [target, ...pendingUnseen.filter((inv) => inv.invite_id !== inviteId)];
                }
                // If the tapped invite isn't pending+unseen (already handled
                // elsewhere, or invalid), fall through to whatever else is
                // queued — never navigate to a broken state.
            }

            if (pendingUnseen.length === 0) {
                presentingRef.current = false;
                return;
            }

            setQueue(pendingUnseen);
            setIndex(0);
            setPhase('invite');
            opacity.value = 0;
            scale.value = 0.92;
            translateY.value = 16;
            setVisible(true);
            requestAnimationFrame(animateIn);
        } catch {
            presentingRef.current = false;
        }
    }, [user?.id, animateIn, opacity, scale, translateY]);

    useEffect(() => {
        const unsub = onPresentGoalInviteCard((payload) => {
            void handlePresent(payload.inviteId);
        });
        return unsub;
    }, [handlePresent]);

    const handleDecline = useCallback(async () => {
        const current = queue[index];
        if (!current || busy) return;
        setBusy(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        const res = await respondToGoalInvite(current.invite_id, false);
        setBusy(false);
        if (!res.ok) {
            Alert.alert(
                translateUiString('Could not respond to invite'),
                res.message || translateUiString('Something went wrong. Please try again.'),
            );
            return;
        }
        if (user?.id) void markGoalInvitesSeen(user.id, [current.invite_id]);
        void fetchGoalInvites({ force: true });
        advance();
    }, [queue, index, busy, user?.id, advance]);

    const handleAccept = useCallback(async () => {
        const current = queue[index];
        if (!current || busy) return;
        setBusy(true);
        const res = await respondToGoalInvite(current.invite_id, true);
        setBusy(false);
        if (!res.ok) {
            if (res.code === 'free_tier_limit') {
                Alert.alert(
                    translateUiString('Pro Required'),
                    res.message || translateUiString('Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.'),
                );
            } else {
                Alert.alert(
                    translateUiString('Could not respond to invite'),
                    res.message || translateUiString('Something went wrong. Please try again.'),
                );
            }
            return;
        }

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (user?.id) void markGoalInvitesSeen(user.id, [current.invite_id]);
        void fetchGoalInvites({ force: true });
        emitGoalsChanged({ reason: 'joined', goalId: res.goal_id });
        setSuccessGoalName(current.goal_name);
        setPhase('success');

        const goalId = res.goal_id;
        setTimeout(() => {
            // Close BEFORE navigating. This predates the overlay (a visible
            // native modal blocked the route transition on iOS), but the order
            // still matters: the card is root-mounted, so it would otherwise
            // sit over the goal screen it just pushed.
            closeModal(() => {
                if (goalId) {
                    router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goalId } });
                }
            });
        }, SUCCESS_HOLD_MS);
    }, [queue, index, busy, user?.id, closeModal, router]);

    const dismissAll = useCallback(() => {
        // During the success hold a close is already scheduled (with the
        // navigation attached) — a backdrop tap here would double-close and
        // then navigate late.
        if (busy || phase === 'success') return;
        Haptics.selectionAsync().catch(() => {});
        if (user?.id && queue.length > 0) {
            void markGoalInvitesSeen(user.id, queue.map((inv) => inv.invite_id));
        }
        closeModal();
    }, [busy, phase, user?.id, queue, closeModal]);

    if (!visible) return null;
    const current = queue[index];
    if (!current) return null;

    const senderLabel = resolveDisplayName(
        { username: current.sender_username, full_name: current.sender_full_name },
        translateUiString('A friend'),
    );
    const initials = (senderLabel.replace('@', '')[0] || '?').toUpperCase();
    const currencyMeta = SUPPORTED_CURRENCIES[current.goal_currency as keyof typeof SUPPORTED_CURRENCIES];
    const targetLabel = current.goal_target != null && currencyMeta
        ? `${currencyMeta.symbol}${current.goal_target.toLocaleString('en-GB', { maximumFractionDigits: 0 })}`
        : null;

    return (
        <ScreenOverlay
            visible={visible}
            animationType="none"
            onRequestClose={dismissAll}
            testID="goal-invite-overlay"
        >
            <Pressable
                style={styles.backdrop}
                onPress={dismissAll}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Dismiss')}
            >
                {/* Inner Pressable with no-op onPress absorbs taps on the card
                    itself so they don't bubble to the backdrop dismiss. */}
                <Pressable onPress={() => {}} style={styles.cardWrap}>
                    <Animated.View style={[styles.card, animatedStyle]}>
                        {phase === 'success' ? (
                            <View style={styles.successContainer}>
                                <Text style={styles.successEmoji}>🎯</Text>
                                <Text style={styles.successTitle}>{translateUiString("You're in!")}</Text>
                                <Text style={styles.successSubtitle}>
                                    {translateUiString("You've joined")}{' '}
                                    <Text style={styles.successGoalName}>{successGoalName}</Text>.
                                </Text>
                            </View>
                        ) : (
                            <>
                                <View style={styles.header}>
                                    <View style={styles.iconBubble}>
                                        <Target size={20} color="#000000" />
                                    </View>
                                    {queue.length > 1 ? (
                                        <Text style={styles.queueIndicator}>
                                            {index + 1} {translateUiString('of')} {queue.length}
                                        </Text>
                                    ) : null}
                                </View>

                                <View style={styles.senderRow}>
                                    <View style={styles.avatar}>
                                        <Text style={styles.avatarText}>{initials}</Text>
                                    </View>
                                    <Text style={styles.headline}>
                                        <Text style={styles.headlineSender}>{senderLabel}</Text>
                                        {' '}{translateUiString('invited you to join')}
                                    </Text>
                                </View>

                                <Text style={styles.goalName} numberOfLines={2} translate={false}>{current.goal_name}</Text>

                                {targetLabel ? (
                                    <View style={styles.targetPill}>
                                        <Text style={styles.targetPillText}>
                                            {translateUiString('Target')} {targetLabel}
                                        </Text>
                                    </View>
                                ) : null}

                                <Pressable
                                    onPress={handleAccept}
                                    disabled={busy}
                                    style={[styles.acceptButton, busy && styles.buttonDisabled]}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Accept invite')}
                                >
                                    <Check size={18} color="#000000" />
                                    <Text style={styles.acceptButtonText}>{translateUiString('Accept')}</Text>
                                </Pressable>

                                <Pressable
                                    onPress={handleDecline}
                                    disabled={busy}
                                    style={[styles.declineButton, busy && styles.buttonDisabled]}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Decline invite')}
                                >
                                    <X size={16} color={DANGER} />
                                    <Text style={styles.declineButtonText}>{translateUiString('Decline')}</Text>
                                </Pressable>

                                <Pressable
                                    onPress={dismissAll}
                                    disabled={busy}
                                    style={styles.maybeLaterButton}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Maybe later')}
                                >
                                    <Text style={styles.maybeLaterText}>{translateUiString('Maybe later')}</Text>
                                </Pressable>
                            </>
                        )}
                    </Animated.View>
                </Pressable>
            </Pressable>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    cardWrap: {
        width: '100%',
        maxWidth: 380,
    },
    card: {
        backgroundColor: SURFACE,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#10B98140',
        padding: 24,
        gap: 14,
        shadowColor: '#000',
        shadowOpacity: 0.5,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
        elevation: 12,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    iconBubble: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: ACCENT,
        alignItems: 'center',
        justifyContent: 'center',
    },
    queueIndicator: {
        fontSize: 12,
        color: TEXT_MUTED,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    senderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: SURFACE_DEEP,
        borderWidth: 1,
        borderColor: '#10B98140',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        color: ACCENT,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    headline: {
        flex: 1,
        fontSize: 14,
        color: TEXT_MUTED,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    headlineSender: {
        color: TEXT_PRIMARY,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    goalName: {
        fontSize: 22,
        color: TEXT_PRIMARY,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    targetPill: {
        alignSelf: 'flex-start',
        backgroundColor: SURFACE_DEEP,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#10B98140',
        paddingHorizontal: 12,
        paddingVertical: 6,
        marginTop: -6,
    },
    targetPillText: {
        fontSize: 12,
        color: ACCENT,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    acceptButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: ACCENT,
        borderRadius: 14,
        paddingVertical: 15,
        marginTop: 4,
    },
    acceptButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    declineButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: DANGER,
        borderRadius: 14,
        paddingVertical: 13,
    },
    declineButtonText: {
        fontSize: 15,
        fontWeight: '700',
        color: DANGER,
        fontFamily: 'Inter_700Bold',
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    maybeLaterButton: {
        alignItems: 'center',
        paddingVertical: 6,
    },
    maybeLaterText: {
        fontSize: 13,
        color: TEXT_MUTED,
        fontFamily: 'Inter_400Regular',
    },
    successContainer: {
        alignItems: 'center',
        paddingVertical: 12,
        gap: 10,
    },
    successEmoji: {
        fontSize: 56,
        marginBottom: 2,
    },
    successTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: TEXT_PRIMARY,
        fontFamily: 'Inter_700Bold',
    },
    successSubtitle: {
        fontSize: 15,
        color: TEXT_MUTED,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
    },
    successGoalName: {
        color: ACCENT,
        fontFamily: 'Inter_600SemiBold',
    },
});
