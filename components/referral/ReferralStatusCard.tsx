import { ChevronRight, Copy, Share2, UserPlus } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { useAuth } from '../../context/AuthContext';
import { getMyReferralCode, shareInvite } from '../../lib/referral';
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

function statusSubtitle(count: number, proUntilLabel: string | null): string {
    if (count <= 0) {
        return translateUiString('You and a friend each get 14 days of Pro free when they join.');
    }
    const friendLabel = count === 1
        ? translateUiString('1 friend joined')
        : translateUiString('{count} friends joined').replace('{count}', String(count));
    if (proUntilLabel) {
        return translateUiString('{friends} · Pro until {date}')
            .replace('{friends}', friendLabel)
            .replace('{date}', proUntilLabel);
    }
    return friendLabel;
}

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
                        <Text style={styles.subtitle}>{subtitle}</Text>
                    )}
                </View>
            </View>

            {stats.referralCode ? (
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
    subtitle: { color: '#9CA3AF', fontSize: 12.5, marginTop: 3, lineHeight: 17 },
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
});
