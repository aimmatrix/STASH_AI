// components/InvitesBanner.tsx
//
// Lightweight in-app toast for split-bill invites, PLUS the trigger for the
// goal-invite CARD (components/GoalInviteCard.tsx — a modal, not a toast).
//   1. Goal invites (goal_invites table, status=pending, recipient=me): this
//      component only DETECTS unseen ones and asks GoalInviteCard to present
//      via presentGoalInviteCard() — it never marks them seen itself (that's
//      the card's job, once it has actually shown/responded to them; see
//      lib/goalInviteStore.ts's header comment for why the ordering matters).
//   2. Incoming friend→family requests (family_links, status=pending, someone
//      else did the requesting): the ONLY unprompted surface for a request —
//      the push needs notification permission and the dashboard FamilyHubCard
//      needs the widget visible, so without this a request can sit unseen.
//      Shown once per request (seen-tracked); the card is the standing
//      reminder after that.
//   3. Split bills where I'm a participant and the row is < 60 s old (taken
//      as a proxy for "just invited"; the push notification covers the
//      real-time case, this banner covers users who missed the push).
//
// Tapping the toast navigates to the relevant screen. Auto-dismisses after
// 10 seconds. Split-bill checks run in parallel with the goal-invite fetch.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, InteractionManager, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { Receipt, UserPlus, X } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { resolveFirstName } from '../lib/userDisplay';
import { fetchPendingFamilyLinks } from '../lib/family';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    clearGoalInvitesCache,
    fetchGoalInvites,
    presentGoalInviteCard,
    readSeenGoalInvites,
    shouldCheckOnForeground,
} from '../lib/goalInviteStore';

const ACCENT = '#10B981';
const SURFACE = '#1F2937';
const TEXT_PRIMARY = '#FFFFFF';
const TEXT_MUTED = '#9CA3AF';

const AUTO_DISMISS_MS = 10_000;
// Cold-start check is deferred so it never competes with initial network/render.
const INITIAL_CHECK_DELAY_MS = 1500;

// Each split-bill invite's transient banner is shown ONCE (tracked here);
// the persistent reminder thereafter is the badge + highlight on the dashboard
// SplitBillCard. Keyed per-user so accounts don't share seen-state on a shared
// device.
const SEEN_SPLIT_INVITES_KEY = (userId: string) => `@stashai:seen_split_invites:${userId}`;

// Same once-per-invite contract for family requests, keyed by link id.
const SEEN_FAMILY_REQUESTS_KEY = (userId: string) => `@stashai:seen_family_requests:${userId}`;

async function readSeenIds(key: string): Promise<Set<string>> {
    try {
        const raw = await AsyncStorage.getItem(key);
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set();
    }
}

async function markIdsSeen(key: string, ids: string[]): Promise<void> {
    try {
        const seen = await readSeenIds(key);
        ids.forEach((id) => seen.add(id));
        // Cap growth — keep the most-recent 100 ids.
        await AsyncStorage.setItem(key, JSON.stringify(Array.from(seen).slice(-100)));
    } catch {
        // best-effort; a failed write just means the banner may show again.
    }
}

type BannerContent =
    | {
        kind: 'split';
        count: number;
        firstSenderLabel: string;
        firstBillTitle: string;
        firstBillId: string;
        // Join code for the bill, when the joined row exposed one. Tapping
        // routes to /join-split/<code> so the invite can actually be
        // accepted; without it we fall back to the read-only detail screen.
        firstBillInviteCode: string | null;
    }
    | { kind: 'family'; count: number; firstSenderName: string };

export function InvitesBanner() {
    const { user } = useAuth();
    const router = useRouter();
    const [banner, setBanner] = useState<BannerContent | null>(null);
    const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const dismiss = useCallback(() => {
        setBanner(null);
        if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    }, []);

    // Different user signed in on this device (or signed out) — the shared
    // goal-invite cache is a plain module var, so it must not leak across
    // that boundary. This component is root-mounted for the app's lifetime,
    // so it's a reliable place to catch every transition.
    const previousUserIdRef = useRef<string | undefined>(undefined);
    useEffect(() => {
        if (previousUserIdRef.current !== undefined && previousUserIdRef.current !== user?.id) {
            clearGoalInvitesCache();
        }
        previousUserIdRef.current = user?.id;
    }, [user?.id]);

    const checkAndShow = useCallback(async () => {
        if (!user?.id) return;
        try {
            const [goalOverview, familyRequests, splitPartsResult] = await Promise.all([
                fetchGoalInvites(),
                // Throws on a query error (and on a pre-migration backend) —
                // swallowed here so one dead read never costs the user the
                // other two banners.
                fetchPendingFamilyLinks().catch(() => []),
                supabase
                    .from('split_bill_participants')
                    .select('split_bill_id, status, split_bills:split_bill_id(id, title, creator_id, status, invite_code)')
                    .eq('user_id', user.id)
                    .eq('status', 'pending')
                    .order('created_at', { ascending: false })
                    .limit(10),
            ]);

            // Goal invites — only DETECT unseen ones and ask the modal card
            // to present. Do not mark seen here; see file header.
            if (goalOverview.incoming.length > 0) {
                const seenGoalInvites = await readSeenGoalInvites(user.id);
                const hasUnseen = goalOverview.incoming.some((inv) => !seenGoalInvites.has(inv.invite_id));
                if (hasUnseen) {
                    presentGoalInviteCard();
                    return;
                }
            }

            // Incoming family requests — someone else asked to link, and the
            // viewer hasn't answered. Shown once each; the dashboard
            // FamilyHubCard row is the standing reminder afterwards.
            const incomingFamily = familyRequests.filter((r) => r.direction === 'incoming');
            if (incomingFamily.length > 0) {
                const seenFamily = await readSeenIds(SEEN_FAMILY_REQUESTS_KEY(user.id));
                const unseenFamily = incomingFamily.filter((r) => !seenFamily.has(r.id));
                if (unseenFamily.length > 0) {
                    setBanner({
                        kind: 'family',
                        count: unseenFamily.length,
                        firstSenderName: unseenFamily[0].counterpart.name || 'A friend',
                    });
                    await markIdsSeen(SEEN_FAMILY_REQUESTS_KEY(user.id), unseenFamily.map((r) => r.id));
                    return;
                }
            }

            // Pending split-bill invites — bills where I'm a participant who
            // hasn't responded yet (status='pending') and the bill is still
            // open. Each is shown as a banner ONCE (seen-tracked); the dashboard
            // SplitBillCard badge is the persistent reminder thereafter. This is
            // why it no longer re-pops after you join — joining flips the
            // participant status to 'accepted', dropping it from this query.
            const { data: parts } = splitPartsResult;

            if (parts && parts.length > 0) {
                // PostgREST returns the related row as either an object or an
                // array depending on the join shape — normalise and keep only
                // open bills I didn't create.
                type JoinedBill = {
                    id: string;
                    title: string;
                    creator_id: string;
                    status: string;
                    invite_code: string | null;
                };
                type Joined = {
                    split_bill_id: string;
                    split_bills: JoinedBill | JoinedBill[] | null;
                };
                type SplitRow = {
                    bill_id: string;
                    title: string;
                    creator_id: string;
                    status: string;
                    invite_code: string | null;
                };
                const normalised = (parts as unknown as Joined[])
                    .map((p) => {
                        const bill = Array.isArray(p.split_bills) ? p.split_bills[0] : p.split_bills;
                        return bill
                            ? {
                                bill_id: bill.id,
                                title: bill.title,
                                creator_id: bill.creator_id,
                                status: bill.status,
                                invite_code: bill.invite_code ?? null,
                            }
                            : null;
                    })
                    .filter(
                        (row): row is SplitRow =>
                            !!row && row.creator_id !== user.id && row.status === 'open',
                    );

                // Show the banner ONCE per invite — skip any already surfaced.
                const seen = await readSeenIds(SEEN_SPLIT_INVITES_KEY(user.id));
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
                        firstBillInviteCode: (first.invite_code ?? '').trim() || null,
                    });
                    // Mark them surfaced so the banner won't re-pop; the dashboard
                    // SplitBillCard badge keeps reminding them to join or decline.
                    await markIdsSeen(SEEN_SPLIT_INVITES_KEY(user.id), unseen.map((row) => row.bill_id));
                    return;
                }
            }

            // Nothing to show — clear any stale banner.
            setBanner(null);
        } catch {
            // Network errors are non-fatal; just don't show a banner.
        }
    }, [user?.id]);

    // Cold start: defer the first check so it never competes with initial
    // network/render — matches the same "don't slow down the first paint"
    // rule the rest of the dashboard follows.
    useEffect(() => {
        const handle = InteractionManager.runAfterInteractions(() => {
            setTimeout(() => { void checkAndShow(); }, INITIAL_CHECK_DELAY_MS);
        });
        const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
            if (next === 'active' && shouldCheckOnForeground()) void checkAndShow();
        });
        return () => {
            handle.cancel();
            sub.remove();
        };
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

    // Family branch first: its copy is JSX (name + literal fragment as
    // separate children) so the fragment translator can reach it, which a
    // `${name} wants…` template literal could never be.
    if (banner.kind === 'family') {
        const familyTap = () => {
            dismiss();
            router.push('/family' as never);
        };
        return (
            <View pointerEvents="box-none" style={styles.wrap}>
                <Pressable
                    onPress={familyTap}
                    style={styles.card}
                    accessibilityRole="button"
                    accessibilityLabel={`${banner.firstSenderName} wants to add you as family. Tap to accept or decline.`}
                    testID="invites-banner-family"
                >
                    <View style={styles.iconBubble}>
                        <UserPlus size={18} color="#000000" />
                    </View>
                    <View style={{ flex: 1 }}>
                        {banner.count > 1 ? (
                            <Text style={styles.title} numberOfLines={1} translate={false}>
                                {translateUiString('{count} family requests').replace('{count}', String(banner.count))}
                            </Text>
                        ) : (
                            <Text style={styles.title} numberOfLines={1}>
                                {banner.firstSenderName} wants to add you as family
                            </Text>
                        )}
                        <Text style={styles.body} numberOfLines={2}>Tap to accept or decline</Text>
                    </View>
                    <Pressable
                        onPress={dismiss}
                        hitSlop={10}
                        style={styles.dismissBtn}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Dismiss invite banner')}
                    >
                        <X size={16} color={TEXT_MUTED} />
                    </Pressable>
                </Pressable>
            </View>
        );
    }

    const handleTap = () => {
        dismiss();
        // The banner fires on a PENDING invite, so send the user where they can
        // accept or decline it. /split-bill/<id> only shows the bill.
        if (banner.firstBillInviteCode) {
            router.push(`/join-split/${encodeURIComponent(banner.firstBillInviteCode)}` as never);
            return;
        }
        router.push(`/split-bill/${banner.firstBillId}` as never);
    };

    // Source-keyed i18n: interpolate AFTER translating a fixed template, never
    // hand a template literal to <Text> (it can't match a registry key).
    const title = banner.count > 1
        ? translateUiString('{count} new split bills').replace('{count}', String(banner.count))
        : translateUiString('{name} wants to split a bill').replace('{name}', banner.firstSenderLabel);

    const body = banner.count > 1
        ? translateUiString('Open the Split Bill list to review.')
        : translateUiString('"{bill}" — tap to view.').replace('{bill}', banner.firstBillTitle ?? '');

    return (
        <View pointerEvents="box-none" style={styles.wrap}>
            <Pressable onPress={handleTap} style={styles.card} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`}>
                <View style={styles.iconBubble}>
                    <Receipt size={18} color="#000000" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1} translate={false}>{title}</Text>
                    <Text style={styles.body} numberOfLines={2} translate={false}>{body}</Text>
                </View>
                <Pressable
                    onPress={dismiss}
                    hitSlop={10}
                    style={styles.dismissBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Dismiss invite banner')}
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
