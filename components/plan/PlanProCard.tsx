// components/plan/PlanProCard.tsx
//
// The Pro ask on Home, for students who just finished the weekly plan. Three
// states, exactly as the prototype's pro.card / pro.promo / pro.trial blocks:
//
//   promo window open  → a strip: everything is free until 30 September.
//   Pro / trial active → a strip while the trial runs, nothing once it is a
//                        plain paid subscription (they already bought it).
//   otherwise          → the card: "Never redo this by hand." + price + trial.
//
// Two rules this file exists to hold:
//  1. THE ASK COMES AFTER THE VALUE. The parent renders this only once the week
//     card is 'ready'; a price with no number above it is just a paywall.
//  2. THE PRICE IS NEVER HARDCODED. It comes from the live RevenueCat offering
//     (student annual if the offering has one, else the annual package). With
//     no offering there is no price sentence, and no card.

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { planStyles as p } from '../onboarding/plan/ui/planStyles';
import { t, tf } from '../onboarding/plan/ui/format';
import { accent, control, moneyFont, radius, text as textToken, type as typeToken } from '../../constants/designTokens';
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
            <View style={[p.panel, styles.strip]}>
                <View style={[p.pill, p.pillGreen]}>
                    <Text style={[p.pillText, p.pillGreenText]}>PRO</Text>
                </View>
                <View style={p.rowFill}>
                    <Text style={styles.stripTitle}>Everything is free until 30 September</Text>
                    {price ? (
                        <Text style={p.meta} translate={false}>
                            {tf("Annual plans from {price}. See plans for eligibility and renewal terms.", { '{price}': price })}
                        </Text>
                    ) : null}
                </View>
            </View>
        );
    }

    // ── Trial running: say when it ends ──────────────────────────────────
    if (isPro) {
        return (
            <View style={[p.panel, styles.strip]}>
                <View style={[p.pill, p.pillGreen]}>
                    <Text style={[p.pillText, p.pillGreenText]}>PRO TRIAL</Text>
                </View>
                <View style={p.rowFill}>
                    <Text style={styles.stripTitle} translate={false}>
                        {expiresAt
                            ? tf('Pro trial · ends {date}', { '{date}': formatDayMonth(isoOf(expiresAt)) })
                            : t('Pro trial active')}
                    </Text>
                    <Text style={p.meta}>Cancel any time in Settings.</Text>
                </View>
            </View>
        );
    }

    // ── The ask ──────────────────────────────────────────────────────────
    // Wait for both async reads: a card that appears then vanishes is worse
    // than one that appears a beat late. No price = no card (never £29.99).
    if (snoozed === null || snoozed || !price) return null;

    return (
        <View style={[p.panel, styles.card]}>
            <View style={p.rowBetween}>
                <View style={[p.pill, p.pillGreen]}>
                    <Text style={[p.pillText, p.pillGreenText]}>STASH PRO</Text>
                </View>
                <Pressable
                    onPress={() => { void snoozeProCard(); setSnoozed(true); }}
                    accessibilityRole="button"
                    accessibilityLabel={t('Not now')}
                >
                    <Text style={p.meta}>Not now</Text>
                </Pressable>
            </View>

            <Text style={styles.title}>Never redo this by hand.</Text>
            <Text style={p.label}>
                A fresh statement each month keeps your payments current, Solon coaches you through the week, and you hear before rent lands.
            </Text>

            <View style={p.rowBaseline}>
                <Text style={styles.price} translate={false}>{price}</Text>
                <Text style={[p.label, styles.priceNote]}>a year · see plans for offer terms</Text>
            </View>

            <Pressable
                style={styles.secondary}
                onPress={() => { openGlobalPaywall('weeklyPlan'); }}
                accessibilityRole="button"
                accessibilityLabel={t('See plans')}
            >
                <Text style={styles.secondaryText}>See plans</Text>
            </Pressable>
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
    strip: { padding: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
    stripTitle: { ...typeToken.label, fontWeight: '600', color: textToken.primary },
    card: { padding: 18, flexDirection: 'column', gap: 10, marginBottom: 16 },
    title: { fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2, color: textToken.primary },
    price: { fontFamily: moneyFont, fontSize: 20, lineHeight: 26, color: textToken.bright },
    priceNote: { marginLeft: 6 },
    secondary: {
        height: control.socialHeight,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
    },
    secondaryText: { ...typeToken.button, color: accent.light },
});

export default PlanProCard;
