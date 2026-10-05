// components/plan/PlanProCard.tsx
//
// Compact Pro ask above the circle for a ready weekly-plan account. Paid,
// trial, promotion, offering availability and snooze eligibility are unchanged.
// Opening See plans shows prices and renewal terms before any purchase.

import { X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import { useTranslation } from '../../context/LanguageContext';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { planStyles as p } from '../onboarding/plan/ui/planStyles';
import { t, tf } from '../onboarding/plan/ui/format';
import { accent, radius, text as textToken, type as typeToken } from '../../constants/designTokens';
import { openGlobalPaywall } from '../../context/ProStatusContext';
import { getCurrentOffering } from '../../lib/subscription';
import { isPromoWindowActive, promoPhase } from '../../lib/promo';
import { isProCardSnoozed, snoozeProCard } from '../../lib/plan/planHome';
import { formatDayMonth } from '../../lib/plan/planMath';

/**
 * Substring that marks the student annual on the RevenueCat offering. The
 * product is `stash_ai_pro_student_annual` and the package `student_annual`
 * (docs/MONETISATION_READINESS_2026-10.md); ProPaywallModal matches the same
 * way, so the two surfaces can never disagree about which package is "student".
 */
const STUDENT_MARKER = 'student';

function isStudentPackage(pkg: PurchasesPackage): boolean {
    const ids = [pkg?.product?.identifier, pkg?.identifier];
    return ids.some((v) => typeof v === 'string' && v.toLowerCase().includes(STUDENT_MARKER));
}

function isAnnualPackage(pkg: PurchasesPackage): boolean {
    if (pkg?.packageType === 'ANNUAL') return true;
    const id = pkg?.identifier;
    return typeof id === 'string' && id.toLowerCase().includes('annual');
}

/** The price string to advertise, or null when the offering has no usable one. */
function offerPriceString(offering: PurchasesOffering | null): string | null {
    const packages = offering?.availablePackages ?? [];
    const pick = packages.find(pkg => isStudentPackage(pkg) && isAnnualPackage(pkg)) ?? packages.find(isAnnualPackage) ?? null;
    const priceString = pick?.product?.priceString;
    return typeof priceString === 'string' && priceString !== '' ? priceString : null;
}

export interface PlanProCardProps {
    /** From useProStatus(): the viewer already holds the Pro entitlement. */
    isPro: boolean;
    /** Entitlement end date, when known — drives the trial strip's date. */
    expiresAt?: Date | null;
    /** True while the viewer is inside a free trial rather than a paid period. */
    isTrial?: boolean;
}

export function PlanProCard({ isPro, expiresAt = null, isTrial = false }: PlanProCardProps) {
    const { isRtl, language } = useTranslation();
    const { fontScale } = useWindowDimensions();
    const largeText = fontScale > 1.3;
    const [offering, setOffering] = useState<PurchasesOffering | null>(null);
    const [snoozed, setSnoozed] = useState<boolean | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const [offer, snooze] = await Promise.all([
                getCurrentOffering().catch(() => null),
                isProCardSnoozed().catch(() => false),
            ]);
            if (cancelled) return;
            setOffering(offer);
            setSnoozed(snooze);
        })();
        return () => { cancelled = true; };
    }, []);

    const price = offerPriceString(offering);

    // ── Already paying: say nothing at all ───────────────────────────────
    // BEFORE the promo branch on purpose. A subscriber told "everything is
    // free until 30 September" is being told their money bought nothing.
    if (isPro && !isTrial) return null;

    // ── Promo window: nothing to sell yet, just the honest end date ──────
    if (isPromoWindowActive() && promoPhase() !== 'over') {
        return (
            <View style={[p.panel, styles.strip, isRtl && styles.rowRTL]}>
                <View style={[p.pill, p.pillGreen]}>
                    <Text style={[p.pillText, p.pillGreenText]}>PRO</Text>
                </View>
                <View style={p.rowFill}>
                    <Text style={[styles.stripTitle, isRtl && styles.textRTL]}>Everything is free until 30 September</Text>
                </View>
            </View>
        );
    }

    // ── Trial running: say when it ends ──────────────────────────────────
    if (isPro) {
        return (
            <View style={[p.panel, styles.strip, isRtl && styles.rowRTL]}>
                <View style={[p.pill, p.pillGreen]}>
                    <Text style={[p.pillText, p.pillGreenText]}>PRO TRIAL</Text>
                </View>
                <View style={p.rowFill}>
                    <Text style={[styles.stripTitle, isRtl && styles.textRTL]} translate={false}>
                        {expiresAt
                            ? tf('Pro trial · ends {date}', { '{date}': formatDayMonth(isoOf(expiresAt), language) })
                            : t('Pro trial active')}
                    </Text>
                </View>
            </View>
        );
    }

    // ── The ask ──────────────────────────────────────────────────────────
    // Wait for both async reads: a card that appears then vanishes is worse
    // than one that appears a beat late. No price = no card (never £29.99).
    if (snoozed === null || snoozed || !price) return null;

    return (
        <View style={[p.panel, styles.card, isRtl && styles.rowRTL, largeText && styles.cardLarge]}>
            <Text style={[styles.title, isRtl && styles.textRTL, largeText && styles.titleLarge]}>Keep your plan current with Pro</Text>
            <Pressable
                style={[styles.secondary, largeText && styles.secondaryLarge]}
                onPress={() => { openGlobalPaywall('weeklyPlan'); }}
                accessibilityRole="button"
                accessibilityLabel={t('See plans')}
            >
                <Text style={styles.secondaryText}>See plans</Text>
            </Pressable>
            <Pressable
                style={styles.dismiss}
                onPress={() => { void snoozeProCard(); setSnoozed(true); }}
                accessibilityRole="button"
                accessibilityLabel={t('Not now')}
            ><X size={16} color={textToken.muted} /></Pressable>
        </View>
    );
}

/** Local calendar date of a Date, for formatDayMonth (which parses YYYY-MM-DD). */
function isoOf(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

const styles = StyleSheet.create({
    rowRTL: { flexDirection: 'row-reverse' },
    textRTL: { textAlign: 'right' },
    strip: { padding: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
    stripTitle: { ...typeToken.label, fontWeight: '600', color: textToken.primary },
    card: { paddingVertical: 4, paddingStart: 12, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    cardLarge: { flexWrap: 'wrap', paddingEnd: 12, paddingVertical: 12 },
    titleLarge: { flexBasis: '100%', flexGrow: 0, flexShrink: 0 },
    secondaryLarge: { flexGrow: 1 },
    title: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: textToken.primary },
    dismiss: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    secondary: {
        minHeight: 44,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexShrink: 1,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
    },
    secondaryText: { ...typeToken.label, fontWeight: '600', color: accent.light },
});

export default PlanProCard;
