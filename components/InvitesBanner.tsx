// components/InvitesBanner.tsx
//
// Lightweight in-app toast that surfaces pending invites when the user opens
// the app or returns from background. Two sources today:
//   1. Goal invites (goal_invites table, status=pending, recipient=me)
//   2. Split bills where I'm a participant and the row is < 60 s old (taken
//      as a proxy for "just invited"; the push notification covers the
//      real-time case, this banner covers users who missed the push).
//
// Tapping the banner navigates to the relevant screen. Auto-dismisses after
// 10 seconds.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { Target, Receipt, X } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { resolveDisplayName, resolveFirstName } from '../lib/userDisplay';

const ACCENT = '#10B981';
const SURFACE = '#1F2937';
const TEXT_PRIMARY = '#FFFFFF';
const TEXT_MUTED = '#9CA3AF';

const AUTO_DISMISS_MS = 10_000;

// Each split-bill invite's transient banner is shown ONCE (tracked here);
// the persistent reminder thereafter is the badge + highlight on the dashboard
// SplitBillCard. Keyed per-user so accounts don't share seen-state on a shared
// device.
const SEEN_SPLIT_INVITES_KEY = (userId: string) => `@stashai:seen_split_invites:${userId}`;

async function readSeenSplitInvites(userId: string): Promise<Set<string>> {
    try {
        const raw = await AsyncStorage.getItem(SEEN_SPLIT_INVITES_KEY(userId));
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set();
    }
}

async function markSplitInvitesSeen(userId: string, billIds: string[]): Promise<void> {
    try {
        const seen = await readSeenSplitInvites(userId);
        billIds.forEach((id) => seen.add(id));
        // Cap growth — keep the most-recent 100 ids.
        const arr = Array.from(seen).slice(-100);
        await AsyncStorage.setItem(SEEN_SPLIT_INVITES_KEY(userId), JSON.stringify(arr));
    } catch {
        // best-effort; a failed write just means the banner may show again.
    }
}

// Same mechanism for goal invites — dismissing (X) or simply seeing the
// banner once silences that invite across app restarts. Accepting/declining
// via the Join Goal sheet already removes it from `list_goal_invites`, so
// this only matters for the "I saw it, I'll deal with it later" path.
const SEEN_GOAL_INVITES_KEY = (userId: string) => `@stashai:seen_goal_invites:${userId}`;

async function readSeenGoalInvites(userId: string): Promise<Set<string>> {
    try {
        const raw = await AsyncStorage.getItem(SEEN_GOAL_INVITES_KEY(userId));
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set();
    }
}

async function markGoalInvitesSeen(userId: string, inviteIds: string[]): Promise<void> {
    try {
        const seen = await readSeenGoalInvites(userId);
        inviteIds.forEach((id) => seen.add(id));
        const arr = Array.from(seen).slice(-100);
        await AsyncStorage.setItem(SEEN_GOAL_INVITES_KEY(userId), JSON.stringify(arr));
    } catch {
        // best-effort; a failed write just means the banner may show again.
    }
}

type BannerContent =
    | { kind: 'goal'; count: number; firstSenderLabel: string; firstGoalName: string }
    | { kind: 'split'; count: number; firstSenderLabel: string; firstBillTitle: string; firstBillId: string };

export function InvitesBanner() {
    const { user } = useAuth();
    const router = useRouter();
    const [banner, setBanner] = useState<BannerContent | null>(null);
    const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const dismiss = useCallback(() => {
        setBanner(null);
        if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    }, []);

    const checkAndShow = useCallback(async () => {
        if (!user?.id) {
            if (__DEV__) console.log('[InvitesBanner] no user, skipping check');
            return;
        }
        if (__DEV__) console.log('[InvitesBanner] checking invites for', user.id);
        try {
            // Goal invites
            const { data: goalData, error: goalErr } = await supabase.rpc('list_goal_invites');
            if (__DEV__) console.log('[InvitesBanner] list_goal_invites raw:', JSON.stringify(goalData), 'err:', goalErr?.message ?? null);
            const incoming = (goalData as { incoming?: {
                invite_id: string;
                goal_name: string;
                sender_username: string | null;
                sender_full_name: string | null;
                sender_nickname?: string | null;
            }[] })?.incoming ?? [];
            if (incoming.length > 0) {
                const seenGoalInvites = await readSeenGoalInvites(user.id);
                const unseenIncoming = incoming.filter((inv) => !seenGoalInvites.has(inv.invite_id));

                if (unseenIncoming.length > 0) {
                    const first = unseenIncoming[0];
                    // Prefer nickname (if RPC ever surfaces it) → @username →
                    // full_name. resolveDisplayName already handles missing
                    // nickname via fall-through.
                    const resolved = resolveDisplayName(
                        {
                            nickname: first.sender_nickname ?? null,
                            username: first.sender_username,
                            full_name: first.sender_full_name,
                        },
                        '',
                    ).trim();
                    const senderLabel = resolved
                        ? (resolved === first.sender_username ? `@${resolved}` : resolved)
                        : 'A friend';
                    setBanner({ kind: 'goal', count: unseenIncoming.length, firstSenderLabel: senderLabel, firstGoalName: first.goal_name });
                    // Mark surfaced so the banner (and the X) truly silences this
                    // invite across app restarts — same mechanism as split invites.
                    await markGoalInvitesSeen(user.id, unseenIncoming.map((inv) => inv.invite_id));
                    return;
                }
            }

            // Pending split-bill invites — bills where I'm a participant who
            // hasn't responded yet (status='pending') and the bill is still
            // open. Each is shown as a banner ONCE (seen-tracked); the dashboard
            // SplitBillCard badge is the persistent reminder thereafter. This is
            // why it no longer re-pops after you join — joining flips the
            // participant status to 'accepted', dropping it from this query.
            const { data: parts } = await supabase
                .from('split_bill_participants')
                .select('split_bill_id, status, split_bills:split_bill_id(id, title, creator_id, status)')
                .eq('user_id', user.id)
                .eq('status', 'pending')
                .order('created_at', { ascending: false })
                .limit(10);

            if (parts && parts.length > 0) {
                // PostgREST returns the related row as either an object or an
                // array depending on the join shape — normalise and keep only
                // open bills I didn't create.
                type Joined = {
                    split_bill_id: string;
                    split_bills:
                        | { id: string; title: string; creator_id: string; status: string }
                        | { id: string; title: string; creator_id: string; status: string }[]
                        | null;
                };
                const normalised = (parts as unknown as Joined[])
                    .map((p) => {
                        const bill = Array.isArray(p.split_bills) ? p.split_bills[0] : p.split_bills;
                        return bill
                            ? { bill_id: bill.id, title: bill.title, creator_id: bill.creator_id, status: bill.status }
                            : null;
                    })
                    .filter(
                        (row): row is { bill_id: string; title: string; creator_id: string; status: string } =>
                            !!row && row.creator_id !== user.id && row.status === 'open',
                    );

                // Show the banner ONCE per invite — skip any already surfaced.
                const seen = await readSeenSplitInvites(user.id);
                const unseen = normalised.filter((row) => !seen.has(row.bill_id));

                if (unseen.length > 0) {
                    const first = unseen[0];
                    const { data: creator } = await supabase
                        .from('profiles')
                        .select('username, full_name, nickname')
                        .eq('id', first.creator_id)
                        .maybeSingle();
                    // Nickname first; otherwise @username; otherwise first
                    // name from full_name; otherwise generic.
                    const senderLabel = creator?.nickname
                        ? creator.nickname
                        : creator?.username
                            ? `@${creator.username}`
                            : (resolveFirstName(creator ?? null, 'A friend'));
                    setBanner({
                        kind: 'split',
                        count: unseen.length,
                        firstSenderLabel: senderLabel,
                        firstBillTitle: first.title,
                        firstBillId: first.bill_id,
                    });
                    // Mark them surfaced so the banner won't re-pop; the dashboard
                    // SplitBillCard badge keeps reminding them to join or decline.
                    await markSplitInvitesSeen(user.id, unseen.map((row) => row.bill_id));
                    return;
                }
            }

            // Nothing to show — clear any stale banner.
            setBanner(null);
        } catch {
            // Network errors are non-fatal; just don't show a banner.
        }
    }, [user?.id]);

    // Show banner on mount + every time the app comes back to the foreground.
    useEffect(() => {
        void checkAndShow();
        const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
            if (next === 'active') void checkAndShow();
        });
        return () => sub.remove();
    }, [checkAndShow]);

    // Auto-dismiss after 10 s when a banner appears.
    useEffect(() => {
        if (!banner) return;
        if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = setTimeout(dismiss, AUTO_DISMISS_MS);
        return () => {
            if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
        };
    }, [banner, dismiss]);

    if (!banner) return null;

    const handleTap = () => {
        dismiss();
        if (banner.kind === 'goal') {
            // openInvites=1 is read by app/(tabs)/goals/index.tsx and auto-opens
            // the Join Goal sheet, which renders the pending-invite list at the
            // top with Accept / Decline actions.
            router.push('/(tabs)/goals?openInvites=1' as never);
        } else {
            router.push(`/split-bill/${banner.firstBillId}` as never);
        }
    };

    const title = banner.kind === 'goal'
        ? (banner.count > 1
            ? `${banner.count} goal invites`
            : `${banner.firstSenderLabel} invited you`)
        : (banner.count > 1
            ? `${banner.count} new split bills`
            : `${banner.firstSenderLabel} wants to split a bill`);

    const body = banner.kind === 'goal'
        ? (banner.count > 1
            ? `Open Goals to see all of them.`
            : `Join the goal "${banner.firstGoalName}"?`)
        : (banner.count > 1
            ? `Open the Split Bill list to review.`
            : `"${banner.firstBillTitle}" — tap to view.`);

    const Icon = banner.kind === 'goal' ? Target : Receipt;

    return (
        <View pointerEvents="box-none" style={styles.wrap}>
            <Pressable onPress={handleTap} style={styles.card} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`}>
                <View style={styles.iconBubble}>
                    <Icon size={18} color="#000000" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1}>{title}</Text>
                    <Text style={styles.body} numberOfLines={2}>{body}</Text>
                </View>
                <Pressable
                    onPress={dismiss}
                    hitSlop={10}
                    style={styles.dismissBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss invite banner"
                >
                    <X size={16} color={TEXT_MUTED} />
                </Pressable>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        top: 60,
        left: 16,
        right: 16,
        zIndex: 1000,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: SURFACE,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#10B98140',
        paddingHorizontal: 14,
        paddingVertical: 12,
        shadowColor: '#000',
        shadowOpacity: 0.4,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
    },
    iconBubble: {
        width: 32, height: 32, borderRadius: 16,
        backgroundColor: ACCENT,
        alignItems: 'center', justifyContent: 'center',
    },
    title: {
        color: TEXT_PRIMARY,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    body: {
        color: TEXT_MUTED,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    dismissBtn: {
        padding: 4,
    },
});
