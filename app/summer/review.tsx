// app/summer/review.tsx
//
// Founder flag-review queue — the human half of the anti-abuse stack.
// Reached ONLY by the hidden deep link stashai://summer/review (no entry
// point in the app). Access is enforced SERVER-side: summer-review requires
// the caller to be in ADMIN_USER_IDS (fail-closed), so this screen is inert
// for everyone else — they see the error shell, never data.
//
// Verdicts: Clear (innocent — shot approved, points awarded under the normal
// cap rules) or Guilty (revoked + 1-day ban). Guilty asks for confirmation;
// both go through the summer_review_resolve RPC in one transaction.

import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, border, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';
import {
    fetchReviewQueue,
    resolveReview,
    type ReviewItem,
} from '../../lib/summerChallenge';

const t = translateUiString;

function SummerReviewScreenInner() {
    const [items, setItems] = useState<ReviewItem[]>([]);
    const [flaggedTotal, setFlaggedTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(async (asRefresh = false) => {
        if (asRefresh) setRefreshing(true);
        setErrorMsg(null);
        try {
            const q = await fetchReviewQueue();
            setItems(q.items);
            setFlaggedTotal(q.flagged_total);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (isSummerChallengeEnabled()) void load();
    }, [load]);

    const resolve = useCallback(async (item: ReviewItem, verdict: 'clear' | 'guilty') => {
        setBusyId(item.id);
        try {
            await resolveReview(item.id, verdict);
            setItems((prev) => prev.filter((i) => i.id !== item.id));
            setFlaggedTotal((n) => Math.max(0, n - 1));
        } catch (e) {
            Alert.alert(t('Review failed'), e instanceof Error ? e.message : String(e));
        } finally {
            setBusyId(null);
        }
    }, []);

    const onGuilty = useCallback((item: ReviewItem) => {
        Alert.alert(
            t('Mark as cheating?'),
            t('Points from this shot are revoked and the player is banned for 1 day.'),
            [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Guilty'), style: 'destructive', onPress: () => void resolve(item, 'guilty') },
            ],
        );
    }, [resolve]);

    if (!isSummerChallengeEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header onBack={() => safeGoBack()} />
                <View style={styles.centerFill}>
                    <Text style={styles.subText}>{t('Coming soon.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <Header onBack={() => safeGoBack()} count={flaggedTotal} />
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={text.secondary} />}
            >
                {errorMsg ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                    </View>
                ) : loading ? (
                    <Text style={styles.subText}>{t('Loading…')}</Text>
                ) : items.length === 0 ? (
                    <View style={styles.centerPad}>
                        <Text style={{ fontSize: 34 }}>✅</Text>
                        <Text style={styles.subText}>{t('Queue clear — nothing flagged.')}</Text>
                    </View>
                ) : (
                    items.map((item) => (
                        <FlagCard
                            key={item.id}
                            item={item}
                            busy={busyId === item.id}
                            onClear={() => void resolve(item, 'clear')}
                            onGuilty={() => onGuilty(item)}
                        />
                    ))
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

function Header({ onBack, count }: { onBack: () => void; count?: number }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle}>{t('Flag review')}</Text>
            <View style={styles.countPill}>
                <Text style={styles.countText}>{count ?? 0}</Text>
            </View>
        </View>
    );
}

function FlagCard({
    item, busy, onClear, onGuilty,
}: {
    item: ReviewItem;
    busy: boolean;
    onClear: () => void;
    onGuilty: () => void;
}) {
    const c = item.checks;
    const who = item.profile?.username
        ? `@${item.profile.username}`
        : item.profile?.full_name ?? item.user_id.slice(0, 8);
    const reasons: string[] = [];
    if (c?.screen_recapture) reasons.push(t('screen re-capture'));
    if ((c?.ai_generated_suspicion ?? 0) > 0) reasons.push(`${t('AI suspicion')} ${c?.ai_generated_suspicion}%`);
    if (c?.gps === 'outside') reasons.push(t('outside radius'));
    if (c?.gps === 'missing') reasons.push(t('no GPS'));
    if (c && !c.selfie_present) reasons.push(t('no person in selfie'));

    return (
        <View style={styles.card}>
            {item.photo_url ? (
                <Image source={{ uri: item.photo_url }} style={styles.photo} resizeMode="cover" />
            ) : (
                <View style={[styles.photo, styles.photoMissing]}>
                    <Text style={styles.subText}>{t('No photo')}</Text>
                </View>
            )}
            <View style={styles.cardBody}>
                <Text style={styles.taskTitle} numberOfLines={2}>
                    {item.task?.emoji} {item.task?.title ?? item.task_id}
                </Text>
                <Text style={styles.metaLine}>
                    {who} · {item.task?.day_key} · {t('attempt')} {item.attempt_no} · {item.confidence}%
                </Text>
                {reasons.length > 0 ? (
                    <View style={styles.reasonRow}>
                        {reasons.map((r) => (
                            <View key={r} style={styles.reasonChip}>
                                <Text style={styles.reasonText}>{r}</Text>
                            </View>
                        ))}
                    </View>
                ) : null}
                {c?.notes ? <Text style={styles.notes} numberOfLines={3}>{c.notes}</Text> : null}
                <View style={styles.btnRow}>
                    <Pressable onPress={onClear} disabled={busy} style={[styles.clearBtn, busy && styles.btnDim]}>
                        <Text style={styles.clearLabel}>{busy ? '…' : t('Clear — award points')}</Text>
                    </Pressable>
                    <Pressable onPress={onGuilty} disabled={busy} style={[styles.guiltyBtn, busy && styles.btnDim]}>
                        <Text style={styles.guiltyLabel}>{t('Guilty')}</Text>
                    </Pressable>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 26, gap: 12 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    centerPad: { alignItems: 'center', paddingTop: 60, gap: 10 },
    subText: { color: text.secondary, fontSize: 13 },

    headerRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        marginTop: 10, marginBottom: 12, paddingHorizontal: 18,
    },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },
    countPill: {
        minWidth: 34, height: 26, borderRadius: 13, paddingHorizontal: 9,
        backgroundColor: 'rgba(239,68,68,0.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
        alignItems: 'center', justifyContent: 'center',
    },
    countText: { color: '#ef4444', fontFamily: moneyFont, fontSize: 11 },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, overflow: 'hidden',
    },
    photo: { width: '100%', height: 190, backgroundColor: '#0c1526' },
    photoMissing: { alignItems: 'center', justifyContent: 'center' },
    cardBody: { padding: 12, gap: 6 },
    taskTitle: { color: text.primary, fontSize: 13, fontWeight: '600', lineHeight: 17 },
    metaLine: { color: text.weekday, fontSize: 10.5 },
    reasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
    reasonChip: {
        borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.30)',
    },
    reasonText: { color: '#ef4444', fontSize: 10, fontWeight: '600' },
    notes: { color: text.secondary, fontSize: 11, lineHeight: 15 },

    btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    clearBtn: {
        flex: 1, height: 40, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    clearLabel: { color: accent.onAccent, fontSize: 12.5, fontWeight: '600' },
    guiltyBtn: {
        width: 92, height: 40, borderRadius: radius.control,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
        alignItems: 'center', justifyContent: 'center',
    },
    guiltyLabel: { color: '#ef4444', fontSize: 12.5, fontWeight: '600' },
    btnDim: { opacity: 0.5 },

    errorBox: {
        borderRadius: radius.control, padding: 12,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
    },
    errorText: { color: '#ef4444', fontSize: 12 },
});


export default function SummerReviewScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerReviewScreenInner />;
}
