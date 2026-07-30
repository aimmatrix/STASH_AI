// components/WishlistPanel.tsx
//
// Everything a wishlist item gets that an ordinary goal does not: the reality
// check, "what can I actually get for this?", and a way to argue with Atlas
// about the answer.
//
// Mounted on the personal goal detail screen when goals.kind = 'wishlist'.

import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MessageCircle, Sparkles } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { WishlistRealityCheck } from './WishlistRealityCheck';
import { useTranslation } from '../context/LanguageContext';
import { useWishlistProjection } from '../hooks/useWishlistProjection';
import { getWishlistGuidance, type WishlistGuidance } from '../lib/wishlistGuidance';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { GoalPriority } from '../lib/goalPriority';
import { Analytics } from '../lib/analytics';

interface Props {
    goalId: string;
    name: string;
    itemNote?: string | null;
    targetAmount: number;
    currentAmount: number;
    targetDate: string | null;
    priority: GoalPriority;
    currencyCode: CurrencyCode;
    region?: string | null;
}

export function WishlistPanel({
    goalId, name, itemNote, targetAmount, currentAmount, targetDate, priority, currencyCode, region,
}: Props) {
    const { t, language } = useTranslation();
    const router = useRouter();

    const focus = useMemo(() => ({
        id: goalId,
        targetAmount,
        currentAmount,
        targetDate,
        priority,
    }), [goalId, targetAmount, currentAmount, targetDate, priority]);

    const { projection, loading } = useWishlistProjection(focus);

    const [guidance, setGuidance] = useState<WishlistGuidance | null>(null);
    const [guidanceLoading, setGuidanceLoading] = useState(false);
    const [guidanceFailed, setGuidanceFailed] = useState(false);

    // The figure the whole feature turns on: what they will REALISTICALLY have.
    //
    // 'no_capacity' counts as a REAL answer, not a missing one. It previously
    // fell through to the asking price here, so a user the app had just told
    // "nothing spare right now" was asked "what can I get for £500?" — and got
    // told £500 was a realistic goal. That is precisely the flattering advice
    // this feature exists to replace, produced by the feature itself.
    //
    // Only genuinely-unknown capacity falls back to the asking price, because
    // there is no better figure to reason from — and the reality check is
    // already saying out loud that it does not know.
    const realisticAmount = projection && (projection.basis === 'ok' || projection.basis === 'no_capacity')
        ? projection.projectedAmount
        : targetAmount;

    const handleSuggest = useCallback(async () => {
        setGuidanceLoading(true);
        setGuidanceFailed(false);
        Analytics.wishlistAiSuggested({
            reachable: projection?.reachable ?? null,
            basis: projection?.basis ?? null,
        });

        const result = await getWishlistGuidance({
            itemName: name,
            itemNote,
            askingPrice: targetAmount,
            realisticAmount,
            currencyCode,
            targetDate,
            region,
            language,
        });

        setGuidance(result);
        setGuidanceFailed(result === null);
        setGuidanceLoading(false);
    }, [name, itemNote, targetAmount, realisticAmount, currencyCode, targetDate, region, language, projection]);

    /**
     * Hand the whole situation to Atlas, pre-seeded, so the user's first message
     * is the argument rather than the setup. Uses the existing ?ask= deep link —
     * no new plumbing.
     */
    const handleDiscuss = useCallback(() => {
        const price = formatMoney(targetAmount, currencyCode);
        // Built from the LEADING 'YYYY-MM-DD' parts, not `new Date(string)`.
        // ECMAScript parses a date-only string as UTC midnight, so west-of-UTC
        // readers would see the day BEFORE the deadline — and the projection
        // (lib/wishlistProjection.parseTargetDay) builds from parts, so Atlas
        // would have been handed a different date than the card above it just
        // showed. Same trap goals.target_date has bitten this repo with before.
        const when = (() => {
            if (!targetDate) return null;
            const parts = targetDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
            const d = parts
                ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
                : new Date(targetDate);
            return Number.isNaN(d.getTime())
                ? null
                : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
        })();

        const parts = [
            t('wishlist_seed_open').replace('{name}', name).replace('{price}', price),
            when ? t('wishlist_seed_when').replace('{date}', when) : '',
            itemNote ? t('wishlist_seed_note').replace('{note}', itemNote) : '',
            projection && projection.basis === 'ok' && !projection.reachable
                ? t('wishlist_seed_gap')
                    .replace('{realistic}', formatMoney(projection.projectedAmount, currencyCode))
                    .replace('{price}', price)
                : '',
            projection?.reachable
                ? t('wishlist_seed_reachable')
                : '',
            t('wishlist_seed_ask'),
        ].filter(Boolean);

        Analytics.wishlistAtlasHandoff({ reachable: projection?.reachable ?? null });
        router.push(`/assistant/atlas?ask=${encodeURIComponent(parts.join(' '))}` as never);
    }, [name, itemNote, targetAmount, targetDate, currencyCode, projection, router, t]);

    return (
        <View style={styles.wrap}>
            {/* `loading` alone, not `loading && !projection`: the projection is
                now withheld until the data is in, so the old form could never
                pick the spinner and the card rendered a premature verdict. */}
            {loading ? (
                <View style={styles.loadingCard}>
                    <ActivityIndicator color="#10B981" />
                </View>
            ) : projection ? (
                <WishlistRealityCheck
                    projection={projection}
                    itemName={name}
                    currencyCode={currencyCode}
                />
            ) : null}

            {/* ── AI Suggest ─────────────────────────────────────────────── */}
            {guidance ? (
                <View style={styles.guidanceCard}>
                    <View style={styles.headRow}>
                        <Sparkles color="#A78BFA" size={16} />
                        <Text style={styles.guidanceTitle}>{t('wishlist_ai_title')}</Text>
                    </View>

                    {!!guidance.verdict && <Text style={styles.body}>{guidance.verdict}</Text>}

                    {guidance.bands.map((band, i) => (
                        <View key={`${band.label}-${i}`} style={styles.band}>
                            <View style={styles.bandHead}>
                                <Text style={styles.bandLabel}>{band.label}</Text>
                                <Text style={styles.bandRange}>
                                    {formatMoney(band.from, currencyCode)}–{formatMoney(band.to, currencyCode)}
                                </Text>
                            </View>
                            <Text style={styles.body}>{band.whatYouGet}</Text>
                            {!!band.lookFor && (
                                <Text style={styles.meta}>
                                    <Text style={styles.metaKey}>{t('wishlist_ai_lookfor')}: </Text>{band.lookFor}
                                </Text>
                            )}
                            {!!band.compromise && (
                                <Text style={styles.meta}>
                                    <Text style={styles.metaKey}>{t('wishlist_ai_compromise')}: </Text>{band.compromise}
                                </Text>
                            )}
                        </View>
                    ))}

                    {!!guidance.avoid && (
                        <Text style={styles.meta}>
                            <Text style={styles.metaKey}>{t('wishlist_ai_avoid')}: </Text>{guidance.avoid}
                        </Text>
                    )}

                    {/* Non-negotiable: this is guidance, not a price quote and
                        not a listing. Stated every time, not once on first use. */}
                    <Text style={styles.disclaimer}>{t('wishlist_ai_disclaimer')}</Text>
                </View>
            ) : (
                <Pressable
                    style={[styles.suggestBtn, guidanceLoading && styles.btnDisabled]}
                    onPress={handleSuggest}
                    disabled={guidanceLoading}
                    accessibilityRole="button"
                    accessibilityLabel={t('wishlist_ai_suggest')}
                >
                    {guidanceLoading ? (
                        <ActivityIndicator color="#A78BFA" />
                    ) : (
                        <>
                            <Sparkles color="#A78BFA" size={18} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.suggestTitle}>{t('wishlist_ai_suggest')}</Text>
                                <Text style={styles.meta}>{t('wishlist_ai_suggest_hint')}</Text>
                            </View>
                        </>
                    )}
                </Pressable>
            )}

            {guidanceFailed && <Text style={styles.failed}>{t('wishlist_ai_failed')}</Text>}

            {/* ── Discuss with Atlas ─────────────────────────────────────── */}
            <Pressable
                style={styles.discussBtn}
                onPress={handleDiscuss}
                accessibilityRole="button"
                accessibilityLabel={t('wishlist_discuss_atlas')}
            >
                <MessageCircle color="#10B981" size={18} />
                <Text style={styles.discussText}>{t('wishlist_discuss_atlas')}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12, marginBottom: 20 },
    loadingCard: {
        borderRadius: 14,
        padding: 24,
        backgroundColor: '#1F2937',
        alignItems: 'center',
    },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    guidanceCard: {
        borderRadius: 14,
        padding: 16,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#A78BFA30',
        gap: 10,
    },
    guidanceTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#C4B5FD' },
    band: {
        gap: 4,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#FFFFFF10',
    },
    bandHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    bandLabel: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
    bandRange: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: '#A78BFA' },
    body: { fontSize: 14, lineHeight: 20, color: '#E5E7EB', fontFamily: 'Inter_400Regular' },
    meta: { fontSize: 12, lineHeight: 17, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    metaKey: { color: '#D1D5DB', fontFamily: 'Inter-SemiBold' },
    disclaimer: {
        fontSize: 11,
        lineHeight: 15,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    suggestBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#A78BFA10',
        borderWidth: 1,
        borderColor: '#A78BFA50',
        minHeight: 60,
        justifyContent: 'center',
    },
    suggestTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#C4B5FD' },
    btnDisabled: { opacity: 0.6 },
    failed: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular', textAlign: 'center' },
    discussBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 14,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#10B98150',
        backgroundColor: '#10B98110',
    },
    discussText: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#10B981' },
});
