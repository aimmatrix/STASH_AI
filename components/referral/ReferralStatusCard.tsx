import { Check, ChevronRight, Copy, Share2, UserPlus } from 'lucide-react-native';
import { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { useAuth } from '../../context/AuthContext';
import {
    REFERRAL_EXTRA_FRIEND_DAYS,
    REFERRAL_FIRST_FRIEND_DAYS,
    REFERRAL_MAX_REWARDED_FRIENDS,
    getMyReferralCode,
    referralRewardProgress,
    referrerRewardDaysForNthFriend,
    shareInvite,
} from '../../lib/referral';
import { translateUiString } from '../../lib/i18n/translationStore';
import { supabase } from '../../lib/supabase';

interface ReferralStats {
    referralCode: string | null;
    referralCount: number;
    proUntil: string | null;
}

function formatProUntil(iso: string | null): string | null {
    if (!iso) return null;
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) return null;
        return d.toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return null;
    }
}

/**
 * The remaining-invite headline. This is the number the user actually asks for
 * ("how many invites have I got left"), so it leads the card in every state —
 * including before the first referral, where the old copy pitched the tier but
 * never showed a count.
 */
function slotsHeadline(slotsRemaining: number): string {
    if (slotsRemaining <= 0) return translateUiString('No invites left');
    if (slotsRemaining === 1) return translateUiString('1 invite left');
    return translateUiString('{count} invites left').replace('{count}', String(slotsRemaining));
}

/**
 * The referrer's side of the tier: invites still available, the Pro days already
 * earned, and when the window ends. The pre-first-referral state sells the tier
 * instead of reporting zero days, since there is nothing to report yet.
 */
function statusSubtitle(count: number, proUntilLabel: string | null): string {
    const { daysEarned, maxedOut } = referralRewardProgress(count);

    if (count <= 0) {
        return translateUiString(
            'Your first friend earns you {first} days of Pro, the next two {extra} days each.',
        )
            .replace('{first}', String(REFERRAL_FIRST_FRIEND_DAYS))
            .replace('{extra}', String(REFERRAL_EXTRA_FRIEND_DAYS));
    }

    const parts = [
        maxedOut
            ? translateUiString('All {max} invites used').replace('{max}', String(REFERRAL_MAX_REWARDED_FRIENDS))
            : translateUiString('{count} of {max} friends joined')
                .replace('{count}', String(referralRewardProgress(count).rewardedFriends))
                .replace('{max}', String(REFERRAL_MAX_REWARDED_FRIENDS)),
        translateUiString('{days} days of Pro earned').replace('{days}', String(daysEarned)),
    ];
    if (proUntilLabel) {
        parts.push(translateUiString('Pro until {date}').replace('{date}', proUntilLabel));
    }
    return parts.join(' · ');
}

/**
 * One pip per rewarded invite, so the allowance is legible at a glance rather
 * than only as prose: claimed slots read as filled/checked, remaining slots show
 * the days that slot is still worth (14 / 7 / 7).
 *
 * Memoised with primitive-only props — this renders inside the profile tab,
 * which is never frozen once visited, so it re-renders on every shared context
 * change (see CLAUDE.md render budget).
 */
const InviteSlots = memo(function InviteSlots({ rewardedFriends }: { rewardedFriends: number }) {
    const slots = [];
    for (let n = 1; n <= REFERRAL_MAX_REWARDED_FRIENDS; n += 1) {
        const claimed = n <= rewardedFriends;
        slots.push(
            <View key={n} style={[styles.slot, claimed && styles.slotClaimed]}>
                {claimed ? (
                    <Check size={14} color="#020617" />
                ) : (
                    <Text style={styles.slotDays}>
                        {translateUiString('{days}d').replace('{days}', String(referrerRewardDaysForNthFriend(n)))}
                    </Text>
                )}
            </View>,
        );
    }
    return (
        <View
            style={styles.slotsRow}
            accessibilityRole="text"
            accessibilityLabel={translateUiString('{used} of {max} invites used')
                .replace('{used}', String(rewardedFriends))
                .replace('{max}', String(REFERRAL_MAX_REWARDED_FRIENDS))}
        >
            {slots}
        </View>
    );
});

export function ReferralStatusCard() {
    const { user, username, nickname } = useAuth();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<ReferralStats>({
        referralCode: null,
        referralCount: 0,
        proUntil: null,
    });

    const loadStats = useCallback(async () => {
        if (!user?.id) {
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const code = await getMyReferralCode();
            let referralCount = 0;
            let proUntil: string | null = null;

            const { data: profile } = await supabase
                .from('profiles')
                .select('referral_pro_until')
                .eq('id', user.id)
                .maybeSingle();

            if (profile?.referral_pro_until) {
                proUntil = profile.referral_pro_until as string;
            }

            const { data: countData, error: countErr } = await supabase.rpc('count_my_referrals');
            if (!countErr && typeof countData === 'number') {
                referralCount = countData;
            }

            setStats({ referralCode: code, referralCount, proUntil });
        } catch {
            // keep last stats
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    useEffect(() => {
        void loadStats();
    }, [loadStats]);

    const handleShare = useCallback(() => {
        void shareInvite(username, nickname, 'profile');
    }, [username, nickname]);

    const handleCopyCode = useCallback(async () => {
        if (!stats.referralCode) return;
        await Clipboard.setStringAsync(stats.referralCode);
        Alert.alert(
            translateUiString('Copied'),
            translateUiString('Your invite code is on the clipboard.'),
        );
    }, [stats.referralCode]);

    const proUntilLabel = formatProUntil(stats.proUntil);
    const subtitle = statusSubtitle(stats.referralCount, proUntilLabel);
    // Three rewarded invites is the whole allowance, so the share action retires
    // once they're spent rather than pitching a reward that can't be earned.
    const { maxedOut, rewardedFriends, slotsRemaining } = referralRewardProgress(stats.referralCount);

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <View style={styles.iconWrap}>
                    <UserPlus size={20} color="#10B981" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{translateUiString('Invite friends, get Pro')}</Text>
                    {loading ? (
                        <ActivityIndicator color="#10B981" style={{ alignSelf: 'flex-start', marginTop: 6 }} />
                    ) : (
                        <>
                            <Text style={styles.headline}>{slotsHeadline(slotsRemaining)}</Text>
                            <Text style={styles.subtitle}>{subtitle}</Text>
                        </>
                    )}
                </View>
            </View>

            {loading ? null : <InviteSlots rewardedFriends={rewardedFriends} />}

            {stats.referralCode && !maxedOut ? (
                <View style={styles.codeRow}>
                    <Text style={styles.codeLabel}>{translateUiString('Your code')}</Text>
                    <Text style={styles.codeValue} selectable>{stats.referralCode}</Text>
                    <Pressable
                        onPress={() => { void handleCopyCode(); }}
                        style={styles.copyBtn}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Copy invite code')}
                    >
                        <Copy size={16} color="#10B981" />
                    </Pressable>
                </View>
            ) : null}

            {maxedOut ? (
                <View style={styles.spentNote}>
                    <Check size={16} color="#10B981" />
                    <Text style={styles.spentNoteText}>
                        {translateUiString("That's every invite reward claimed — thanks for spreading the word.")}
                    </Text>
                </View>
            ) : (
                <Pressable
                    onPress={handleShare}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Share invite link')}
                    style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.85 }]}
                >
                    <Share2 size={16} color="#020617" />
                    <Text style={styles.shareBtnText}>{translateUiString('Share invite link')}</Text>
                    <ChevronRight size={16} color="#020617" />
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 16,
        marginBottom: 16,
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
        gap: 14,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
    },
    iconWrap: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
    },
    title: { color: '#F9FAFB', fontSize: 15, fontWeight: '700' },
    headline: { color: '#10B981', fontSize: 13.5, fontWeight: '700', marginTop: 4 },
    subtitle: { color: '#9CA3AF', fontSize: 12.5, marginTop: 3, lineHeight: 17 },
    slotsRow: {
        flexDirection: 'row',
        gap: 8,
    },
    slot: {
        flex: 1,
        height: 34,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.28)',
    },
    slotClaimed: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    slotDays: {
        color: '#10B981',
        fontSize: 12.5,
        fontWeight: '700',
    },
    codeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#111827',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    codeLabel: { color: '#6B7280', fontSize: 12 },
    codeValue: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 15,
        fontWeight: '700',
        letterSpacing: 1,
    },
    copyBtn: {
        padding: 6,
    },
    shareBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    shareBtnText: {
        flex: 1,
        color: '#020617',
        fontSize: 14,
        fontWeight: '700',
    },
    spentNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    spentNoteText: {
        flex: 1,
        color: '#A7F3D0',
        fontSize: 12.5,
        lineHeight: 17,
    },
});
