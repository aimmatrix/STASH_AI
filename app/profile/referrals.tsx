// Invite friends — pushed from the Profile index. Same data as the retired
// the old dashboard card (code + copy, friends joined, Pro-until reward), laid
// out as a ledger card in the profile's vocabulary.
import { Stack } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { CopyButton } from '../../components/ui/ActionButtons';
import { useAuth } from '../../context/AuthContext';
import { translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import { getMyReferralCode, shareInvite } from '../../lib/referral';
import { supabase } from '../../lib/supabase';

const C = {
    screen: '#111827',
    card: '#1F2937',
    divider: '#374151',
    text: '#F9FAFB',
    label: '#9CA3AF',
    accent: '#10B981',
    onAccent: '#04140E',
    note: '#94A3B8',
} as const;

function formatProUntil(iso: string | null): string | null {
    if (!iso) return null;
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) return null;
        return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
        return null;
    }
}

export default function ReferralsScreen() {
    const { user, username, nickname } = useAuth();
    const [loading, setLoading] = useState(true);
    const [code, setCode] = useState<string | null>(null);
    const [count, setCount] = useState(0);
    const [proUntil, setProUntil] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!user?.id) { setLoading(false); return; }
        setLoading(true);
        try {
            const myCode = await getMyReferralCode();
            const { data: profile } = await supabase
                .from('profiles')
                .select('referral_pro_until')
                .eq('id', user.id)
                .maybeSingle();
            const { data: countData, error: countErr } = await supabase.rpc('count_my_referrals');
            setCode(myCode);
            setProUntil((profile?.referral_pro_until as string | null) ?? null);
            if (!countErr && typeof countData === 'number') setCount(countData);
        } catch {
            // keep last values
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    useEffect(() => { void load(); }, [load]);

    const proUntilLabel = formatProUntil(proUntil);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Invite friends</Text>
                <View style={{ width: 44 }} />
            </View>

            <View style={styles.content}>
                <Text style={styles.note}>Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.</Text>

                <View style={styles.card}>
                    <View style={[styles.row, styles.rowDivider]}>
                        <Text style={styles.rowLabel}>Your code</Text>
                        {loading ? (
                            <ActivityIndicator color={C.label} />
                        ) : code ? (
                            <View style={styles.rowFigure}>
                                <Text style={styles.rowValueMono} selectable translate={false}>{code}</Text>
                                <CopyButton value={code} iconOnly accessibilityLabel={translateUiString('Copy invite code')} />
                            </View>
                        ) : (
                            <Text style={styles.rowValue}>Not ready yet</Text>
                        )}
                    </View>
                    <View style={[styles.row, proUntilLabel ? styles.rowDivider : null]}>
                        <Text style={styles.rowLabel}>Friends joined</Text>
                        <Text style={styles.rowValue} translate={false}>{String(count)}</Text>
                    </View>
                    {proUntilLabel ? (
                        <View style={styles.row}>
                            <Text style={styles.rowLabel}>Pro until</Text>
                            <Text style={styles.rowValue} translate={false}>{proUntilLabel}</Text>
                        </View>
                    ) : null}
                </View>

                <View style={{ flex: 1 }} />

                <Pressable
                    onPress={() => { void shareInvite(username, nickname, 'profile'); }}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Share invite link')}
                    style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
                >
                    <Text style={styles.primaryText}>Share invite link</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.screen },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 44 },
    backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 17, color: C.text, fontFamily: 'Inter_600SemiBold' },
    content: { flex: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 34 },
    note: { fontSize: 14, lineHeight: 20, color: C.note, fontFamily: 'Inter_400Regular', marginBottom: 16, marginHorizontal: 4 },
    card: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 16 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.divider },
    rowLabel: { flexShrink: 1, fontSize: 14, color: C.label, fontFamily: 'Inter_400Regular' },
    rowFigure: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rowValue: { fontSize: 16, color: C.text, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    rowValueMono: { fontSize: 16, color: C.text, fontFamily: 'JetBrainsMono_700Bold', letterSpacing: 1 },
    primary: { minHeight: 52, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontSize: 16, color: C.onAccent, fontFamily: 'Inter_600SemiBold' },
});
