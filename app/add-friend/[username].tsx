// app/add-friend/[username].tsx
//
// Receiver screen for shared profile links. Opened when the user taps a
// stashai:///add-friend/<username> deep link (or the https://stashai.co.uk/u/<username>
// universal link via the parser in app/_layout.tsx).
//
// Looks up the target user via find_user_by_username, shows their public
// display info, and exposes a one-tap "Add friend" action that calls the
// existing sendFriendRequest RPC.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Gift, UserCheck, UserPlus, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';
import { findUserByUsername, sendFriendRequest } from '../../hooks/useFriends';
import { useAuth } from '../../context/AuthContext';
import { ProBadge } from '../../components/ProBadge';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { ReferralGrantedModal } from '../../components/referral/ReferralGrantedModal';
import {
    captureReferralFromDeepLink,
    consumeUnseenReferralGrant,
    onReferralGranted,
    resolveReferralCode,
    type ReferralGrantedPayload,
} from '../../lib/referral';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import { friendsRoute } from '../../lib/friendsTracking';

type LookupState =
    | { kind: 'loading' }
    | { kind: 'not_found' }
    | { kind: 'self' }
    | { kind: 'found'; user: { id: string; username: string; full_name: string | null; nickname?: string | null; avatar_url?: string | null; is_pro?: boolean | null; is_verified?: boolean | null }; relationship?: string }
    | { kind: 'error'; message: string };

export default function AddFriendScreen() {
    const params = useLocalSearchParams<{ username: string; ref?: string }>();
    const router = useRouter();
    const { user: me, username: myUsername } = useAuth();

    const usernameParam = (params?.username as string | undefined)?.trim().replace(/^@/, '') ?? '';
    const refParam = (params?.ref as string | undefined)?.trim() ?? '';

    const [state, setState] = useState<LookupState>({ kind: 'loading' });
    const [sending, setSending] = useState(false);
    const [refReward, setRefReward] = useState(false);
    const [grantPayload, setGrantPayload] = useState<ReferralGrantedPayload | null>(null);
    const [grantVisible, setGrantVisible] = useState(false);

    const linkOpenTracked = useRef(false);
    useEffect(() => {
        if (!refParam) return;
        if (!linkOpenTracked.current) {
            // Effect re-runs when auth resolves (me?.id) — count the open once.
            linkOpenTracked.current = true;
            try { Analytics.referralLinkOpened({ via: 'add_friend_screen' }); } catch { /* noop */ }
        }
        void captureReferralFromDeepLink(refParam);
        let alive = true;
        resolveReferralCode(refParam).then((referrerId) => {
            if (alive && referrerId && referrerId !== me?.id) setRefReward(true);
        }).catch(() => {});
        return () => { alive = false; };
    }, [refParam, me?.id]);

    useEffect(() => {
        let alive = true;
        void consumeUnseenReferralGrant().then((payload) => {
            if (alive && payload) {
                setGrantPayload(payload);
                setGrantVisible(true);
            }
        });
        const unsub = onReferralGranted((payload) => {
            if (alive) {
                setGrantPayload(payload);
                setGrantVisible(true);
            }
        });
        return () => {
            alive = false;
            unsub();
        };
    }, []);

    useEffect(() => {
        let alive = true;
        if (!usernameParam) {
            setState({ kind: 'not_found' });
            return;
        }
        if (myUsername && usernameParam.toLowerCase() === myUsername.toLowerCase()) {
            setState({ kind: 'self' });
            return;
        }
        findUserByUsername(usernameParam).then((res) => {
            if (!alive) return;
            if (!res.found || !res.user) {
                if (res.reason === 'self') setState({ kind: 'self' });
                else setState({ kind: 'not_found' });
                return;
            }
            setState({ kind: 'found', user: res.user, relationship: res.relationship });
        }).catch((err) => {
            if (!alive) return;
            setState({ kind: 'error', message: err instanceof Error ? err.message : 'lookup_failed' });
        });
        return () => { alive = false; };
    }, [usernameParam, myUsername]);

    const handleAdd = useCallback(async () => {
        if (state.kind !== 'found' || sending) return;
        setSending(true);
        const res = await sendFriendRequest(state.user.username, { source: 'shared_link' });
        setSending(false);
        if (!res.ok) {
            const msg = res.code === 'already_friends' ? "You're already friends."
                : res.code === 'already_pending' ? 'A request is already pending.'
                : res.code === 'self' ? "You can't add yourself."
                : res.code === 'not_found' ? 'User not found.'
                : 'Could not send the request.';
            Alert.alert('Friend request', msg);
            return;
        }
        const friendlyName = state.user.nickname || state.user.username;
        if (res.result === 'accepted_reciprocal') {
            Alert.alert('Friends!', `You and ${friendlyName} are now friends.`, [
                { text: 'OK', onPress: () => router.replace(friendsRoute('shared_link') as never) },
            ]);
        } else {
            Alert.alert('Request sent', `We'll let you know when ${friendlyName} responds.`, [
                { text: 'OK', onPress: () => router.replace(friendsRoute('shared_link') as never) },
            ]);
        }
    }, [state, sending, router]);

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <View style={styles.header}>
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerBtn}>
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
                <Text style={styles.headerTitle}>Add friend</Text>
                <View style={{ width: 40 }} />
            </View>

            {refReward && (
                <View style={styles.refBanner}>
                    <Gift size={18} color="#10B981" />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.refBannerTitle}>{translateUiString("You've been invited 🎉")}</Text>
                        <Text style={styles.refBannerBody}>{translateUiString("Join Stash AI and you'll both get 14 days of Pro, free.")}</Text>
                    </View>
                </View>
            )}

            <View style={styles.body}>
                {!me ? (
                    <View style={styles.centerBox}>
                        <Text style={styles.bigText}>Sign in to add @{usernameParam}</Text>
                        <Text style={styles.muted}>You'll be brought back here once you do.</Text>
                    </View>
                ) : state.kind === 'loading' ? (
                    <View style={styles.centerBox}>
                        <ActivityIndicator color="#10B981" />
                    </View>
                ) : state.kind === 'not_found' ? (
                    <View style={styles.centerBox}>
                        <X size={36} color="#9CA3AF" />
                        <Text style={styles.bigText}>No user @{usernameParam}</Text>
                        <Text style={styles.muted}>The link may be old or the username changed.</Text>
                    </View>
                ) : state.kind === 'self' ? (
                    <View style={styles.centerBox}>
                        <Text style={styles.bigText}>That's you</Text>
                        <Text style={styles.muted}>You can't add yourself as a friend.</Text>
                    </View>
                ) : state.kind === 'error' ? (
                    <View style={styles.centerBox}>
                        <Text style={styles.bigText}>Couldn't load</Text>
                        <Text style={styles.muted}>{state.message}</Text>
                    </View>
                ) : (
                    <View style={styles.card}>
                        {state.user.avatar_url ? (
                            <Image source={{ uri: state.user.avatar_url }} style={styles.avatar} />
                        ) : (
                            <View style={[styles.avatar, { backgroundColor: avatarColor(state.user.username) }]}>
                                <Text style={styles.avatarTxt}>{avatarInitial(state.user.username)}</Text>
                            </View>
                        )}
                        <View style={styles.nameRow}>
                            <Text style={styles.name}>{state.user.nickname || state.user.full_name || state.user.username}</Text>
                            <VerifiedBadge isVerified={state.user.is_verified} size="md" style={{ marginLeft: 6 }} />
                            <ProBadge isPro={state.user.is_pro} size="md" style={{ marginLeft: 6 }} />
                        </View>
                        <Text style={styles.handle}>@{state.user.username}</Text>

                        {state.relationship === 'friends' ? (
                            <View style={[styles.actionBtn, styles.actionBtnGhost]}>
                                <UserCheck size={18} color="#10B981" />
                                <Text style={[styles.actionText, { color: '#10B981' }]}>Already friends</Text>
                            </View>
                        ) : state.relationship === 'pending_sent' ? (
                            <View style={[styles.actionBtn, styles.actionBtnGhost]}>
                                <Text style={[styles.actionText, { color: '#9CA3AF' }]}>Request pending</Text>
                            </View>
                        ) : (
                            <Pressable
                                accessibilityRole="button"
                                onPress={handleAdd}
                                disabled={sending}
                                style={[styles.actionBtn, sending && { opacity: 0.6 }]}
                            >
                                {sending ? (
                                    <ActivityIndicator color="#020617" />
                                ) : (
                                    <>
                                        <UserPlus size={18} color="#020617" />
                                        <Text style={styles.actionText}>Send friend request</Text>
                                    </>
                                )}
                            </Pressable>
                        )}
                    </View>
                )}
            </View>

            <ReferralGrantedModal
                visible={grantVisible}
                payload={grantPayload}
                onDismiss={() => {
                    setGrantVisible(false);
                    setGrantPayload(null);
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0A0A0A' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { flex: 1, color: '#F9FAFB', fontSize: 17, fontWeight: '600', textAlign: 'center' },
    body: { flex: 1, padding: 24, justifyContent: 'center' },
    refBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginHorizontal: 16,
        marginTop: 12,
        padding: 14,
        borderRadius: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    refBannerTitle: { color: '#F9FAFB', fontSize: 15, fontWeight: '700' },
    refBannerBody: { color: '#9CA3AF', fontSize: 13, marginTop: 2 },
    centerBox: { alignItems: 'center', gap: 8 },
    bigText: { color: '#F9FAFB', fontSize: 18, fontWeight: '600' },
    muted: { color: '#9CA3AF', fontSize: 13, textAlign: 'center', maxWidth: 280 },
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 20,
        padding: 24,
        alignItems: 'center',
        gap: 12,
    },
    avatar: {
        width: 88, height: 88, borderRadius: 44,
        alignItems: 'center', justifyContent: 'center',
        marginBottom: 4,
    },
    avatarTxt: { color: '#F9FAFB', fontSize: 32, fontWeight: '700' },
    nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
    name: { color: '#F9FAFB', fontSize: 20, fontWeight: '700', flexShrink: 1 },
    handle: { color: '#9CA3AF', fontSize: 14, marginBottom: 12 },
    actionBtn: {
        flexDirection: 'row',
        gap: 8,
        backgroundColor: '#10B981',
        paddingHorizontal: 20, paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        minWidth: 220,
        justifyContent: 'center',
    },
    actionBtnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#374151' },
    actionText: { color: '#020617', fontSize: 15, fontWeight: '700' },
});
