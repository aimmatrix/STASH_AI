// components/JoinGoalSheet.tsx
//
// "Join a shared goal" sheet — port of the Claude Design comp
// (claude.ai/design/p/116a1e98-0c8a-436c-a0f4-cd655799486a,
// "Join Shared Goal Sheet.dc.html"), which specifies three states:
//
//   01  pending invites + empty code   — caret blinking in the first cell
//   --  code rejected                  — cells go red and the row shakes
//   02  code verified                  — cells go green, "Goal found", and a
//                                        goal preview card + CTA rise in
//
// Two behavioural changes fall out of the comp rather than being invented here:
//
//  * A 6-character code that matches nothing now fails AT THE CELLS, on lookup,
//    instead of staying silent until the user taps Join. The comp draws that
//    rejection as a first-class state, and it is strictly better UX — the user
//    finds out while their attention is still on the code they just typed.
//  * The CTA is only drawn once a goal is found. It is still rendered when the
//    preview lookup fails for a NON-rejection reason (network), so a transient
//    failure can never trap someone holding a valid code.
//
// The tracking-only disclosure the previous sheet carried is dropped: the comp
// has no room for it, and the goal detail screen the user lands on immediately
// after joining shows it twice (app/(tabs)/goals/[id].tsx).

import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    cancelAnimation,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { useCurrency } from '../context/CurrencyContext';
import { respondToGoalInvite, useGoalInvites } from '../hooks/useGoalInvites';
import { emitGoalsChanged } from '../lib/goals';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { supabase } from '../lib/supabase';
import { resolveDisplayName } from '../lib/userDisplay';
import { parseLocalDate } from '../utils/paydayLogic';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { ResetOnResize } from './ResetOnResize';

const CODE_LENGTH = 6;

export interface JoinGoalSheetRef {
    /** Pass a pre-filled code (e.g. from a deep link) to skip manual entry. */
    open: (prefillCode?: string) => void;
    close: () => void;
}

interface JoinGoalSheetProps {
    onJoined: (goalId?: string) => void;
    onUpgradeNeeded: () => void;
}

/**
 * Shape returned by get_goal_preview_by_code.
 *
 * `target_date`, `member_count` and `members` come from migration
 * 20260810120000_goal_preview_social_proof.sql and are OPTIONAL here on
 * purpose: until that migration is applied the live RPC omits them, and every
 * consumer below degrades to a card without the member stack / date rather
 * than rendering "undefined".
 */
interface GoalPreview {
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    currency_code?: string | null;
    percent_complete: number;
    target_date?: string | null;
    member_count?: number | null;
    /** First names only, owner first, capped at 4 by the RPC. */
    members?: string[] | null;
}

type CodeStatus = 'idle' | 'checking' | 'found' | 'notfound';

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

// Avatar chips in the preview card cycle these three skins (comp: the joiner's
// slot is the emerald one, everyone else alternates two neutral greys).
const AVATAR_SKINS = [
    { bg: 'rgba(16,185,129,0.20)', fg: '#34D399' },
    { bg: '#374151', fg: '#E5E7EB' },
    { bg: '#4B5563', fg: '#F9FAFB' },
] as const;

/** "Nov 2027" from a target date. */
function formatTargetMonth(iso: string | null | undefined): string | null {
    if (!iso) return null;
    // goals.target_date is TIMESTAMPTZ, not a bare date. parseLocalDate is the
    // helper the rest of the goal surfaces use (goalDeadlines, the calendar),
    // so the month shown here always agrees with the date shown on the goal
    // itself — it only special-cases a bare YYYY-MM-DD, which would otherwise
    // land a day early for users at a positive UTC offset.
    const d = parseLocalDate(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

/** "Sara, Marco and 2 others are already in" — or null when we know nobody. */
function buildSocialProof(members: string[] | null | undefined, total: number | null | undefined): string | null {
    const names = (members ?? []).filter(Boolean);
    if (names.length === 0) return null;
    const count = Math.max(total ?? names.length, names.length);
    const shown = names.slice(0, 2);
    const rest = count - shown.length;

    if (rest <= 0) {
        const list = shown.length === 1 ? shown[0] : `${shown[0]} and ${shown[1]}`;
        return `${list} ${shown.length === 1 ? 'is' : 'are'} already in`;
    }
    const others = rest === 1 ? '1 other' : `${rest} others`;
    return `${shown.join(', ')} and ${others} are already in`;
}

// ── Blinking caret for the active code cell ─────────────────────────────────

function CodeCaret() {
    const opacity = useSharedValue(1);

    useEffect(() => {
        // Hard on/off (the comp uses steps(1, end)), 500ms lit / 600ms dark.
        opacity.value = withRepeat(
            withSequence(
                withTiming(1, { duration: 0 }),
                withDelay(500, withTiming(0, { duration: 0 })),
                withDelay(600, withTiming(1, { duration: 0 })),
            ),
            -1,
        );
        return () => cancelAnimation(opacity);
    }, [opacity]);

    const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
    return <Animated.View style={[styles.caret, style]} />;
}

// ── Emerald bloom behind the top of the sheet in the verified state ─────────

function SheetGlow({ width }: { width: number }) {
    const h = 260;
    return (
        <Svg
            width={width}
            height={h}
            style={[styles.sheetGlow, { width, height: h, marginLeft: -width / 2 }]}
            pointerEvents="none"
        >
            <Defs>
                <RadialGradient id="joinGoalGlow" cx="50%" cy="50%" rx="50%" ry="50%">
                    <Stop offset="0" stopColor="#10B981" stopOpacity={0.22} />
                    <Stop offset="0.6" stopColor="#10B981" stopOpacity={0.07} />
                    <Stop offset="1" stopColor="#10B981" stopOpacity={0} />
                </RadialGradient>
            </Defs>
            <Ellipse cx={width / 2} cy={h / 2} rx={width / 2} ry={h / 2} fill="url(#joinGoalGlow)" />
        </Svg>
    );
}

export const JoinGoalSheet = forwardRef<JoinGoalSheetRef, JoinGoalSheetProps>(
    function JoinGoalSheet({ onJoined, onUpgradeNeeded }, ref) {
        const router = useRouter();
        const { currencyCode } = useCurrency();
        const [code, setCode] = useState('');
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState<string | null>(null);
        const [joinedGoalName, setJoinedGoalName] = useState<string | null>(null);
        const [joinedGoalEmoji, setJoinedGoalEmoji] = useState<string>('🎯');
        const [joinedGoalId, setJoinedGoalId] = useState<string | null>(null);
        const { data: invitesData, refresh: refreshInvites } = useGoalInvites();
        const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);

        const [preview, setPreview] = useState<GoalPreview | null>(null);
        const [status, setStatus] = useState<CodeStatus>('idle');
        const [focused, setFocused] = useState(false);
        const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
        // Guards against a slow lookup for an abandoned code landing on top of a
        // newer one (user backspaces and retypes while the first RPC is still up).
        const lookupSeqRef = useRef(0);

        const bottomSheetRef = useRef<BottomSheet>(null);
        const inputRef = useRef<any>(null);
        const focusInput = () => {
            requestAnimationFrame(() => inputRef.current?.focus());
        };

        // ── Animations ──────────────────────────────────────────────────────
        const shake = useSharedValue(0);
        const previewIn = useSharedValue(0);

        const runShake = useCallback(() => {
            shake.value = withSequence(
                withTiming(-7, { duration: 72 }),
                withTiming(6, { duration: 72 }),
                withTiming(-4, { duration: 72 }),
                withTiming(3, { duration: 72 }),
                withTiming(-1, { duration: 96 }),
                withTiming(0, { duration: 96 }),
            );
        }, [shake]);

        const codeRowStyle = useAnimatedStyle(() => ({
            transform: [{ translateX: shake.value }],
        }));

        const previewStyle = useAnimatedStyle(() => ({
            opacity: previewIn.value,
            transform: [{ translateY: (1 - previewIn.value) * 14 }],
        }));

        useEffect(() => {
            if (preview && status === 'found') {
                previewIn.value = 0;
                previewIn.value = withTiming(1, { duration: 420, easing: EASE_OUT });
            } else {
                previewIn.value = 0;
            }
        }, [preview, status, previewIn]);

        useEffect(() => () => {
            if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
        }, []);

        // ── Code lookup ─────────────────────────────────────────────────────

        const fetchPreview = useCallback(async (fullCode: string) => {
            const seq = ++lookupSeqRef.current;
            setStatus('checking');
            setPreview(null);
            try {
                const { data } = await supabase.rpc('get_goal_preview_by_code', {
                    p_invite_code: fullCode,
                });
                if (seq !== lookupSeqRef.current) return; // superseded

                // The RPC answers 'not_found' for a code with no match;
                // 'invalid_code' was the originally-assumed shape. Accept both.
                if (data && !data.error) {
                    setPreview(data as GoalPreview);
                    setStatus('found');
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                    return;
                }
                if (!data || data.error === 'not_found' || data.error === 'invalid_code') {
                    setStatus('notfound');
                    runShake();
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
                    return;
                }
                // Any other server-side error: don't accuse the user's code.
                // Fall back to idle so the CTA still renders and Join can run.
                setStatus('idle');
            } catch {
                // Network failure — same reasoning as above.
                if (seq !== lookupSeqRef.current) return;
                setStatus('idle');
            }
        }, [runShake]);

        const resetCodeState = useCallback(() => {
            lookupSeqRef.current++;
            if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
            setPreview(null);
            setStatus('idle');
        }, []);

        useImperativeHandle(ref, () => ({
            open: (prefillCode?: string) => {
                const initial = prefillCode
                    ? prefillCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)
                    : '';
                setCode(initial);
                setError(null);
                setJoinedGoalName(null);
                setJoinedGoalId(null);
                resetCodeState();
                // snapToIndex(0) is more deterministic than expand() on RN-Web —
                // expand() relies on internal animated-value state that can be
                // half-initialized when this is called immediately after mount.
                bottomSheetRef.current?.snapToIndex(0);
                if (initial.length === CODE_LENGTH) {
                    fetchPreview(initial);
                } else if (!initial) {
                    setTimeout(focusInput, 350);
                }
            },
            close: () => {
                Keyboard.dismiss();
                bottomSheetRef.current?.close();
            },
        }));

        const handleCodeChange = (text: string) => {
            const cleaned = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
            setCode(cleaned);
            if (error) setError(null);

            if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
            if (cleaned.length === CODE_LENGTH) {
                setPreview(null);
                setStatus('checking');
                previewDebounceRef.current = setTimeout(() => fetchPreview(cleaned), 300);
            } else {
                resetCodeState();
            }
        };

        // ── Join ────────────────────────────────────────────────────────────

        const handleJoin = async () => {
            if (code.length < CODE_LENGTH) {
                setError('Please enter the full 6-character code.');
                return;
            }

            Keyboard.dismiss();
            setLoading(true);
            setError(null);

            try {
                const { data, error: rpcError } = await supabase.rpc('join_shared_goal', {
                    p_invite_code: code,
                });

                if (rpcError) {
                    setError('Something went wrong. Please try again.');
                    return;
                }

                // A joined goal adds its hold to safe-to-spend: tell the dashboard.
                if (data?.success || data?.error === 'already_member') emitDashboardInvalidate('goal-joined');

                switch (data?.error) {
                    case 'invalid_code':
                        // Same rejection the lookup draws — keep the two in sync
                        // so the cells go red here too rather than only inline.
                        setStatus('notfound');
                        setPreview(null);
                        runShake();
                        break;

                    case 'own_goal':
                        setError('That\'s your own goal — you\'re already the creator.');
                        break;

                    case 'already_member':
                        // Treat as success — navigate them to the goal
                        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        setJoinedGoalEmoji(data.goal_emoji || '🎯');
                        setJoinedGoalName(data.goal_name);
                        setJoinedGoalId(data.goal_id || null);
                        emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                        await Promise.resolve(onJoined(data.goal_id));
                        break;

                    case 'free_tier_limit':
                        // Close sheet and show paywall
                        bottomSheetRef.current?.close();
                        setTimeout(() => onUpgradeNeeded(), 300);
                        break;

                    default:
                        if (data?.success) {
                            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setJoinedGoalEmoji(data.goal_emoji || '🎯');
                            setJoinedGoalName(data.goal_name);
                            setJoinedGoalId(data.goal_id || null);
                            emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                            await Promise.resolve(onJoined(data.goal_id));
                        } else {
                            setError('Something went wrong. Please try again.');
                        }
                }
            } catch {
                setError('Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
        };

        const handleInviteResponse = async (inviteId: string, accept: boolean, goalName: string, emoji?: string) => {
            setRespondingInviteId(inviteId);
            const res = await respondToGoalInvite(inviteId, accept);
            setRespondingInviteId(null);
            if (!res.ok) {
                if (res.code === 'free_tier_limit') {
                    Alert.alert('Pro Required', res.message || 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.');
                } else {
                    Alert.alert('Could not respond to invite', res.message || 'Something went wrong. Please try again.');
                }
                return;
            }
            await refreshInvites();
            if (accept) {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setJoinedGoalEmoji(emoji || '🎯');
                setJoinedGoalName(goalName);
                setJoinedGoalId(res.goal_id || null);
                emitGoalsChanged({ reason: 'joined', goalId: res.goal_id });
                await Promise.resolve(onJoined(res.goal_id));
            }
        };

        // ── Derived render data ─────────────────────────────────────────────

        const previewCurrency = preview?.currency_code || currencyCode;
        // The comp renders whole figures ("$4,000", not "$4,000.00"). That is not
        // only cosmetic: the invite row packs sender + dot + amount onto one
        // line, and the two trailing zeros are what push the sender name into an
        // ellipsis. Only stripped when the amount genuinely has no minor units,
        // so pence are never silently hidden. \b keeps the thousands separator
        // safe in both "4,000.00" and "4.000,00" locale orders.
        const money = (amount: number, curr?: string | null) => {
            const formatted = formatMoneyAnyCurrency(amount, (curr || currencyCode) as string);
            return Number.isInteger(amount) ? formatted.replace(/[.,]00\b/, '') : formatted;
        };

        const memberNames = (preview?.members ?? []).filter(Boolean);
        const memberCount = preview?.member_count ?? null;
        const socialProof = buildSocialProof(memberNames, memberCount);
        const targetMonth = formatTargetMonth(preview?.target_date);
        // The comp draws at most 3 avatars, then a "+N" chip for everyone else.
        // The RPC caps `members` at 4 names but `member_count` is the true total,
        // so the chip is derived from the count, not from the names array.
        const shownAvatars = memberNames.slice(0, 3);
        const overflowMembers = (memberCount ?? memberNames.length) - shownAvatars.length;
        // Only shown when the RPC actually reported a count (pre-migration it
        // doesn't, and "1 friend saving together" would be a fabricated fact).
        const memberLine = memberCount != null
            ? (memberCount === 1 ? '1 person saving' : `${memberCount} friends saving together`)
            : `${preview?.percent_complete ?? 0}% saved so far`;

        const incoming = invitesData.incoming;
        const showCaret = focused && status !== 'found' && code.length < CODE_LENGTH;

        return (
            <>
            <ResetOnResize>
            <BottomSheet
                ref={bottomSheetRef}
                index={-1}
                // Two snap points on purpose: keyboardBehavior="extend" needs
                // somewhere to extend INTO, otherwise the code cells and the CTA
                // sit under the keyboard on smaller devices.
                snapPoints={['70%', '92%']}
                enablePanDownToClose
                backgroundStyle={styles.sheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="extend"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                {status === 'found' && !joinedGoalName ? <SheetGlow width={420} /> : null}
                <BottomSheetScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                >
                    {joinedGoalName ? (
                        // ── Success ────────────────────────────────────────────────
                        <View style={styles.successContainer}>
                            <Text style={styles.successEmoji}>{joinedGoalEmoji}</Text>
                            <Text style={styles.successTitle}>You're in!</Text>
                            <Text style={styles.successSubtitle}>
                                You've joined{' '}
                                <Text style={styles.successGoalName} translate={false}>{joinedGoalName}</Text>.
                                {'\n'}Tap the goal to see the group and contribute.
                            </Text>
                            <Pressable
                                style={[styles.primaryButton, styles.successButton]}
                                onPress={() => {
                                    Keyboard.dismiss();
                                    bottomSheetRef.current?.close();
                                    if (joinedGoalId) {
                                        // Small delay so the close animation can
                                        // start before the route changes.
                                        setTimeout(() => {
                                            router.push({
                                                pathname: '/(tabs)/goals/[id]',
                                                params: { id: joinedGoalId },
                                            });
                                        }, 150);
                                    }
                                }}
                                accessibilityRole="button"
                                accessibilityLabel="View the goal you just joined"
                            >
                                <Text style={styles.primaryButtonText}>View Goal</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <>
                            {/* ── Header ───────────────────────────────────────── */}
                            <View style={styles.header}>
                                <Text style={styles.title}>Join a shared goal</Text>
                                <Pressable
                                    onPress={() => {
                                        Keyboard.dismiss();
                                        bottomSheetRef.current?.close();
                                    }}
                                    style={styles.cancelButton}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close"
                                >
                                    <Text style={styles.cancelButtonText}>Cancel</Text>
                                </Pressable>
                            </View>

                            {/* ── Pending friend invites ───────────────────────── */}
                            {incoming.length > 0 ? (
                                <View style={styles.invitesSection}>
                                    <View style={styles.invitesHeaderRow}>
                                        <Text style={styles.sectionLabel}>Waiting for you</Text>
                                        <View style={styles.countPill}>
                                            <Text style={styles.countPillText} translate={false}>
                                                {String(incoming.length)}
                                            </Text>
                                        </View>
                                    </View>

                                    {incoming.map((inv) => {
                                        // Prefer nickname (when the invites RPC
                                        // eventually surfaces it) over @username
                                        // over full_name. The helper degrades
                                        // gracefully when nickname is absent.
                                        const resolved = resolveDisplayName(
                                            {
                                                nickname: (inv as { sender_nickname?: string | null }).sender_nickname ?? null,
                                                username: inv.sender_username,
                                                full_name: inv.sender_full_name,
                                            },
                                            '',
                                        ).trim();
                                        // First name only, like the comp and like
                                        // the names the preview RPC returns —
                                        // "Sara invited you · £4,000" fits the row,
                                        // "Sara Ali invited you · £4,000" doesn't.
                                        // A @username is never split.
                                        const senderLabel = resolved
                                            ? (resolved === inv.sender_username ? `@${resolved}` : resolved.split(' ')[0])
                                            : 'A friend';
                                        const senderInitial = (resolved || '?').trim().charAt(0).toUpperCase();
                                        const busy = respondingInviteId === inv.invite_id;
                                        const target = inv.goal_target != null
                                            ? money(Number(inv.goal_target), inv.goal_currency)
                                            : null;

                                        return (
                                            <View key={inv.invite_id} style={styles.inviteCard}>
                                                <View style={styles.inviteEmojiTile}>
                                                    <Text style={styles.inviteEmoji}>🎯</Text>
                                                </View>

                                                <View style={styles.inviteBody}>
                                                    <Text style={styles.inviteGoal} numberOfLines={1} translate={false}>
                                                        {inv.goal_name}
                                                    </Text>
                                                    <View style={styles.inviteMetaRow}>
                                                        <View style={styles.inviteSenderAvatar}>
                                                            <Text style={styles.inviteSenderAvatarText} translate={false}>
                                                                {senderInitial}
                                                            </Text>
                                                        </View>
                                                        <Text style={styles.inviteSender} numberOfLines={1}>
                                                            <Text style={styles.inviteSender} translate={false}>{senderLabel}</Text>
                                                            {' invited you'}
                                                        </Text>
                                                        {target ? (
                                                            <>
                                                                <View style={styles.metaDot} />
                                                                <Text style={styles.inviteTarget} translate={false}>
                                                                    {target}
                                                                </Text>
                                                            </>
                                                        ) : null}
                                                    </View>
                                                </View>

                                                <View style={styles.inviteActions}>
                                                    <Pressable
                                                        onPress={() => handleInviteResponse(inv.invite_id, false, inv.goal_name)}
                                                        disabled={busy}
                                                        style={styles.inviteDecline}
                                                        hitSlop={6}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Decline invite to ${inv.goal_name}`}
                                                    >
                                                        <X size={15} color="#EF4444" strokeWidth={2.2} />
                                                    </Pressable>
                                                    <Pressable
                                                        onPress={() => handleInviteResponse(inv.invite_id, true, inv.goal_name)}
                                                        disabled={busy}
                                                        style={styles.inviteAccept}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Accept invite to ${inv.goal_name}`}
                                                    >
                                                        {busy ? (
                                                            <ActivityIndicator size="small" color="#000000" />
                                                        ) : (
                                                            <Check size={16} color="#000000" strokeWidth={2.6} />
                                                        )}
                                                    </Pressable>
                                                </View>
                                            </View>
                                        );
                                    })}

                                    <View style={styles.divider} />
                                </View>
                            ) : null}

                            {/* ── Code entry ───────────────────────────────────── */}
                            <View style={styles.codeSection}>
                                <Text style={styles.sectionLabelMuted}>Have a code?</Text>

                                <View style={styles.codeArea}>
                                    <Animated.View style={[styles.codeRow, codeRowStyle]} pointerEvents="none">
                                        {Array.from({ length: CODE_LENGTH }).map((_, i) => {
                                            const char = code[i] || '';
                                            const isActive = i === code.length && showCaret;
                                            return (
                                                <View
                                                    key={i}
                                                    style={[
                                                        styles.codeBox,
                                                        (char || status === 'found') && styles.codeBoxFilled,
                                                        isActive && styles.codeBoxActive,
                                                        status === 'notfound' && styles.codeBoxError,
                                                    ]}
                                                >
                                                    {char ? (
                                                        <Text style={styles.codeChar} translate={false}>{char}</Text>
                                                    ) : isActive ? (
                                                        <CodeCaret />
                                                    ) : null}
                                                </View>
                                            );
                                        })}
                                    </Animated.View>

                                    {/* Transparent overlay input — captures the keyboard, renders nothing */}
                                    <BottomSheetTextInput
                                        ref={inputRef}
                                        style={styles.hiddenInput}
                                        value={code}
                                        onChangeText={handleCodeChange}
                                        onFocus={() => {
                                            setFocused(true);
                                            // keyboardBehavior="extend" is supposed to raise the
                                            // sheet to the top snap point when the keyboard shows,
                                            // but on device (Fabric, RN 0.81) it doesn't fire and
                                            // the code cells sit under the keyboard until the user
                                            // drags the sheet up by hand (TestFlight 2.1.4/102).
                                            // Snap explicitly — deterministic, and a no-op if the
                                            // sheet is already at the top.
                                            bottomSheetRef.current?.snapToIndex(1);
                                        }}
                                        onBlur={() => setFocused(false)}
                                        maxLength={CODE_LENGTH}
                                        autoCapitalize="characters"
                                        autoCorrect={false}
                                        spellCheck={false}
                                        keyboardType="default"
                                        onSubmitEditing={handleJoin}
                                        returnKeyType="join"
                                        contextMenuHidden={false}
                                        selectTextOnFocus
                                        underlineColorAndroid="transparent"
                                        editable={!loading}
                                        accessibilityLabel="Six character goal invite code"
                                    />
                                </View>

                                {/* Status line under the cells */}
                                {error ? (
                                    <Text style={styles.statusError}>{error}</Text>
                                ) : status === 'notfound' ? (
                                    <Text style={styles.statusError}>That code doesn't match a goal</Text>
                                ) : status === 'found' ? (
                                    <View style={styles.statusFoundRow}>
                                        <Check size={14} color="#34D399" strokeWidth={2.6} />
                                        <Text style={styles.statusFound}>Goal found</Text>
                                    </View>
                                ) : status === 'checking' ? (
                                    <View style={styles.statusFoundRow}>
                                        <ActivityIndicator size="small" color="#10B981" />
                                        <Text style={styles.statusHint}>Looking up goal…</Text>
                                    </View>
                                ) : (
                                    <Text style={styles.statusHint}>Ask your friend for their goal code</Text>
                                )}
                            </View>

                            {/* ── Goal preview ─────────────────────────────────── */}
                            {preview && status === 'found' ? (
                                <Animated.View style={[styles.previewCard, previewStyle]}>
                                    <View style={styles.previewHead}>
                                        <View style={styles.previewEmojiTile}>
                                            <Text style={styles.previewEmoji}>{preview.emoji || '🎯'}</Text>
                                        </View>
                                        <View style={styles.previewHeadText}>
                                            <Text style={styles.previewName} numberOfLines={1} translate={false}>
                                                {preview.name}
                                            </Text>
                                            <Text style={styles.previewSub} numberOfLines={1}>{memberLine}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.previewMidRow}>
                                        <View style={styles.avatarStack}>
                                            {shownAvatars.map((name, i) => {
                                                const skin = AVATAR_SKINS[i % AVATAR_SKINS.length];
                                                return (
                                                    <View
                                                        key={`${name}-${i}`}
                                                        style={[
                                                            styles.avatar,
                                                            { backgroundColor: skin.bg },
                                                            i > 0 && styles.avatarOverlap,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[styles.avatarText, { color: skin.fg }]}
                                                            translate={false}
                                                        >
                                                            {name.charAt(0).toUpperCase()}
                                                        </Text>
                                                    </View>
                                                );
                                            })}
                                            {overflowMembers > 0 ? (
                                                <View style={[styles.avatar, styles.avatarOverflow, styles.avatarOverlap]}>
                                                    <Text style={styles.avatarOverflowText} translate={false}>
                                                        {`+${overflowMembers}`}
                                                    </Text>
                                                </View>
                                            ) : null}
                                            {memberNames.length > 0 ? (
                                                <View style={styles.avatarYou}>
                                                    <Text style={styles.avatarYouText} translate={false}>+</Text>
                                                </View>
                                            ) : null}
                                        </View>

                                        <View style={styles.targetBlock}>
                                            <Text style={styles.targetLabel}>Target</Text>
                                            <Text style={styles.targetValue} translate={false}>
                                                {money(preview.target_amount, previewCurrency)}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.progressBlock}>
                                        <View style={styles.progressTrack}>
                                            <View
                                                style={[
                                                    styles.progressFill,
                                                    { width: `${Math.max(0, Math.min(preview.percent_complete, 100))}%` },
                                                ]}
                                            />
                                        </View>
                                        <View style={styles.progressFooter}>
                                            <Text style={styles.progressSaved} translate={false}>
                                                {`${money(preview.current_amount, previewCurrency)} saved`}
                                            </Text>
                                            <Text style={styles.progressDate} translate={false}>
                                                {targetMonth ?? `${preview.percent_complete}%`}
                                            </Text>
                                        </View>
                                    </View>
                                </Animated.View>
                            ) : null}

                            {/* ── CTA ──────────────────────────────────────────── */}
                            {code.length === CODE_LENGTH && status !== 'notfound' ? (
                                <View style={styles.ctaBlock}>
                                    <Pressable
                                        style={[styles.primaryButton, loading && styles.primaryButtonDisabled]}
                                        onPress={handleJoin}
                                        disabled={loading}
                                        accessibilityRole="button"
                                        accessibilityLabel={preview ? `Join the shared goal ${preview.name}` : 'Join goal'}
                                    >
                                        {loading ? (
                                            <ActivityIndicator color="#000000" />
                                        ) : (
                                            <Text style={styles.primaryButtonText}>Join goal</Text>
                                        )}
                                    </Pressable>
                                    {socialProof ? (
                                        <Text style={styles.socialProof} translate={false}>{socialProof}</Text>
                                    ) : null}
                                </View>
                            ) : null}
                        </>
                    )}
                </BottomSheetScrollView>
            </BottomSheet>
            </ResetOnResize>
            </>
        );
    }
);

JoinGoalSheet.displayName = 'JoinGoalSheet';

const styles = StyleSheet.create({
    sheetBackground: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
    },
    handleIndicator: {
        backgroundColor: '#666666',
        width: 40,
        height: 4,
    },
    sheetGlow: {
        position: 'absolute',
        top: -120,
        left: '50%',
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 6,
        paddingBottom: 40,
    },
    // ── Header ──────────────────────────────────────────────────────────────
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    title: {
        fontSize: 20,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.3,
    },
    cancelButton: {
        paddingVertical: 6,
        paddingLeft: 12,
    },
    cancelButtonText: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    // ── Section labels ──────────────────────────────────────────────────────
    sectionLabel: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
    sectionLabelMuted: {
        fontSize: 11,
        color: '#666666',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 12,
    },
    // ── Pending invites ─────────────────────────────────────────────────────
    invitesSection: {
        marginTop: 24,
    },
    invitesHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    countPill: {
        minWidth: 18,
        height: 18,
        paddingHorizontal: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(16,185,129,0.15)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    countPillText: {
        fontSize: 11,
        color: '#34D399',
        fontFamily: 'Inter_700Bold',
    },
    inviteCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
        borderRadius: 16,
        padding: 14,
        marginBottom: 8,
    },
    inviteEmojiTile: {
        width: 46,
        height: 46,
        borderRadius: 14,
        backgroundColor: 'rgba(16,185,129,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    inviteEmoji: {
        fontSize: 23,
    },
    inviteBody: {
        flex: 1,
        gap: 5,
        minWidth: 0,
    },
    inviteGoal: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
    },
    inviteMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    inviteSenderAvatar: {
        width: 18,
        height: 18,
        borderRadius: 999,
        backgroundColor: 'rgba(16,185,129,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    inviteSenderAvatarText: {
        fontSize: 9,
        color: '#34D399',
        fontFamily: 'Inter_700Bold',
    },
    inviteSender: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        flexShrink: 1,
    },
    metaDot: {
        width: 3,
        height: 3,
        borderRadius: 999,
        backgroundColor: '#666666',
        flexShrink: 0,
    },
    inviteTarget: {
        fontSize: 13,
        color: '#F9FAFB',
        fontFamily: 'JetBrainsMono_700Bold',
        // The amount is the fact worth keeping whole — let the sender name take
        // the ellipsis instead when the row is tight.
        flexShrink: 0,
    },
    inviteActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    inviteDecline: {
        width: 30,
        height: 30,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
    },
    inviteAccept: {
        width: 40,
        height: 34,
        borderRadius: 999,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#10B981',
        shadowOpacity: 0.28,
        shadowRadius: 9,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    divider: {
        height: 1,
        backgroundColor: '#374151',
        opacity: 0.6,
        marginTop: 18,
    },
    // ── Code entry ──────────────────────────────────────────────────────────
    codeSection: {
        marginTop: 22,
    },
    codeArea: {
        position: 'relative',
        height: 62,
    },
    codeRow: {
        flexDirection: 'row',
        gap: 10,
        height: 62,
    },
    codeBox: {
        flex: 1,
        height: 62,
        borderRadius: 12,
        backgroundColor: '#111827',
        borderWidth: 1.5,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeBoxFilled: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderColor: '#10B981',
    },
    codeBoxActive: {
        backgroundColor: 'rgba(16,185,129,0.08)',
        borderColor: '#10B981',
        borderWidth: 2,
    },
    codeBoxError: {
        backgroundColor: 'rgba(239,68,68,0.08)',
        borderColor: '#EF4444',
        borderWidth: 1.5,
    },
    codeChar: {
        fontSize: 24,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    caret: {
        width: 2,
        height: 26,
        borderRadius: 2,
        backgroundColor: '#10B981',
    },
    hiddenInput: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        opacity: 0.02,
        color: 'transparent',
        backgroundColor: 'transparent',
    },
    // ── Status line ─────────────────────────────────────────────────────────
    statusHint: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 14,
    },
    statusError: {
        fontSize: 13,
        color: '#EF4444',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 14,
    },
    statusFoundRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        marginTop: 14,
    },
    statusFound: {
        fontSize: 13,
        color: '#34D399',
        fontFamily: 'Inter_600SemiBold',
    },
    // ── Goal preview card ───────────────────────────────────────────────────
    previewCard: {
        marginTop: 20,
        backgroundColor: '#0F1116',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.30)',
        borderRadius: 20,
        padding: 20,
        shadowColor: '#10B981',
        shadowOpacity: 0.10,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 16 },
        elevation: 3,
    },
    previewHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    previewEmojiTile: {
        width: 56,
        height: 56,
        borderRadius: 17,
        backgroundColor: 'rgba(16,185,129,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    previewEmoji: {
        fontSize: 27,
    },
    previewHeadText: {
        flex: 1,
        gap: 5,
    },
    previewName: {
        fontSize: 18,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.3,
    },
    previewSub: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    previewMidRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 20,
    },
    avatarStack: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 30,
        height: 30,
        borderRadius: 999,
        borderWidth: 2,
        borderColor: '#0F1116',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarOverlap: {
        marginLeft: -8,
    },
    avatarText: {
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
    },
    avatarOverflow: {
        backgroundColor: '#111827',
    },
    avatarOverflowText: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
    },
    avatarYou: {
        width: 30,
        height: 30,
        borderRadius: 999,
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 6,
    },
    avatarYouText: {
        fontSize: 14,
        color: '#34D399',
        fontFamily: 'Inter_700Bold',
    },
    targetBlock: {
        alignItems: 'flex-end',
        gap: 3,
    },
    targetLabel: {
        fontSize: 11,
        color: '#666666',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
    targetValue: {
        fontSize: 26,
        color: '#34D399',
        fontFamily: 'JetBrainsMono_700Bold',
        letterSpacing: -0.5,
    },
    progressBlock: {
        marginTop: 18,
    },
    progressTrack: {
        height: 6,
        borderRadius: 999,
        backgroundColor: '#111827',
        overflow: 'hidden',
    },
    progressFill: {
        height: 6,
        borderRadius: 999,
        backgroundColor: '#10B981',
    },
    progressFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 9,
    },
    progressSaved: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'JetBrainsMono_700Bold',
    },
    progressDate: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_600SemiBold',
    },
    // ── CTA ─────────────────────────────────────────────────────────────────
    ctaBlock: {
        marginTop: 22,
    },
    primaryButton: {
        height: 54,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#10B981',
        shadowOpacity: 0.35,
        shadowRadius: 15,
        shadowOffset: { width: 0, height: 10 },
        elevation: 6,
    },
    primaryButtonDisabled: {
        opacity: 0.6,
    },
    primaryButtonText: {
        fontSize: 17,
        color: '#000000',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
    },
    socialProof: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 14,
    },
    // ── Success ─────────────────────────────────────────────────────────────
    successContainer: {
        alignItems: 'center',
        paddingVertical: 16,
        gap: 12,
    },
    successEmoji: {
        fontSize: 64,
        marginBottom: 4,
    },
    successTitle: {
        fontSize: 26,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    successSubtitle: {
        fontSize: 15,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
        marginBottom: 8,
    },
    successGoalName: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    // successContainer centres its children, which would shrink the shared
    // primaryButton to hug its label — stretch it back to the sheet width.
    successButton: {
        alignSelf: 'stretch',
    },
});
