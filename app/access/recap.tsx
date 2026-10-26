/**
 * S07 — Your free Pro recap (BUILD-BRIEF §8/§11, ACCEPTANCE N01–N03, U12;
 * DECISIONS D22).
 *
 * The free Pro period's own recap, open from 72 hours before its exact end — the
 * moment the first price appears, so the person's own results sit next to it —
 * on whatever weekday that falls, and for a week after. It says only what the
 * person actually did in that window; with little data it recaps setup, not
 * a trend. The decision it leads to is the real one: keep Pro on its real
 * terms, or not. Opening it marks the weekly recap for the same days as seen,
 * so the two never compete (N02).
 *
 * From day 7 until then it is the "first week" recap: the same facts, no price
 * and no decision (the price first appears in the last 3 days, D16).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessActions } from '../../components/access/AccessActions';
import { AccessCloseButton } from '../../components/access/AccessCloseButton';
import { accessScreenStyles as base } from '../../components/access/accessStyles';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { PlanButton } from '../../components/onboarding/plan/ui/PlanFooter';
import { moneyFont, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useAccessOffer } from '../../hooks/useAccessOffer';
import { accessTermsCopy } from '../../lib/access/accessOffer';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { noteMeaningfulAction } from '../../lib/access/accessMilestones';
import { formatAccessEnd, grantDays, isFirstWeekRecapOpen } from '../../lib/access/accessPolicy';
import {
    ACCESS_RECAP_SEEN_KEY,
    buildAccessRecap,
    loadAccessRecapFacts,
    loadPlanSpendSince,
    planDaysGone,
    planUnderBy,
    type AccessRecap,
    type PlanSpend,
} from '../../lib/access/accessRecap';
import { splitAtToken } from '../../components/access/AccessStatusBanner';
import { PlanAmount } from '../../components/onboarding/plan/ui/PlanAmount';
import { formatMoney } from '../../components/onboarding/plan/ui/format';
import { usePlanWeek } from '../../hooks/usePlanWeek';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

export default function AccessRecapScreen() {
    const insets = useSafeAreaInsets();
    const access = useAccess();
    const { user } = useAuth();
    const grant = access.grant;
    // The first-week recap (day 7 until the last 3 days) carries no price (D16).
    const firstWeek = access.phase === 'active' && isFirstWeekRecapOpen(grant, access.serverNow());
    const offer = useAccessOffer(access.state?.experiment ?? null, access.phase !== 'subscribed' && !firstWeek);
    const [recap, setRecap] = useState<AccessRecap | null>(null);
    // The plan (the onboarding plan's money and days) and what was logged against it since it was saved.
    const plan = usePlanWeek(user?.id);
    const [spend, setSpend] = useState<PlanSpend | null>(null);
    useEffect(() => {
        if (!user?.id || plan.status !== 'ready' || !plan.savedAt) return;
        let cancelled = false;
        void loadPlanSpendSince(user.id, plan.savedAt, new Date()).then(s => { if (!cancelled) setSpend(s); });
        return () => { cancelled = true; };
    }, [user?.id, plan.status, plan.savedAt]);

    useEffect(() => {
        if (!grant) return;
        if (!user?.id) {
            // No account to read (only a __DEV__ fixture review): say so plainly, never spin.
            setRecap(buildAccessRecap({ manualExpenses: 0, scannedExpenses: 0, statementRows: 0, billsSetUp: 0, goalsCreated: 0, planSaved: false }));
            return;
        }
        let cancelled = false;
        void loadAccessRecapFacts(user.id, grant, access.serverNow()).then(f => {
            if (cancelled) return;
            const r = buildAccessRecap(f);
            setRecap(r);
            emitAccessEvent('access_recap_viewed', { phase: access.phase, coverage: r.coverage, lines: r.lines.length });
        });
        void AsyncStorage.setItem(ACCESS_RECAP_SEEN_KEY(grant.id), String(Date.now())).catch(() => {});
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, grant?.id]);

    const close = () => safeGoBack('/(tabs)');

    if (!grant) {
        return (
            <View style={[base.root, base.center]}>
                <Text style={base.subtitle}>{t('Your weekly summary is on your Home screen.')}</Text>
                <Pressable ph-label="access-recap.home" onPress={close} accessibilityRole="button" accessibilityLabel={t('Back to my plan')} style={base.quiet}>
                    <Text style={base.quietText}>{t('Back to my plan')}</Text>
                </Pressable>
            </View>
        );
    }

    const ended = access.phase === 'expired';
    const terms = offer.status === 'ready' ? accessTermsCopy(offer.terms) : null;
    const subscribed = access.phase === 'subscribed';

    // "You've spent £37.36 less than your plan allowed": the template decides where the amount sits.
    const now = new Date();
    const daysGone = planDaysGone(plan.savedAt, now);
    const under = plan.status === 'ready' ? planUnderBy({ left: plan.left, daysLeft: plan.days, spend, daysGone }) : null;
    const underTemplate = t("You've spent {amount} less than your plan allowed");
    const [underHead, underTail] = splitAtToken(underTemplate, '{amount}').map(part => part.trim());
    const underSpoken = under !== null
        ? `${fillTokens(underTemplate, { '{amount}': formatMoney(under, plan.currencySymbol, getActiveTranslationLanguage()) })}. ${t('Going by the spending you logged.')}`
        : '';
    // The person's counts, one per row: expenses, the days they logged spending, bills, goals (only those above zero).
    const stats: { key: string; label: string; value: string }[] = recap ? recap.stats.flatMap(stat => {
        const row = { key: stat.key, label: t(stat.label), value: String(stat.count) };
        if (stat.key !== 'expenses' || !spend || spend.days === 0) return [row];
        return [row, {
            key: 'days',
            label: t('Days you logged spending'),
            value: fillTokens(t('{count} of {total}'), { '{count}': String(spend.days), '{total}': String(daysGone + 1) }),
        }];
    }) : [];

    const decides = !subscribed && !firstWeek;
    const actions = (
        <>
            {decides ? (
                <PlanButton title="See how to keep Pro" onPress={() => {
                    if (user?.id) void noteMeaningfulAction(user.id, { action: 'recap_decision', phase: access.phase, grantStartedAt: grant.startedAt });
                    router.push('/access?source=recap' as Href);
                }} />
            ) : null}
            <PlanButton title="Back to my plan" onPress={close} variant={decides ? 'quiet' : 'primary'} />
        </>
    );

    return (
        <View style={base.root} testID="access-recap">
            <ScrollView contentContainerStyle={[base.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}>
                <AccessCloseButton onPress={close} />
                <Text style={base.eyebrow}>{t('Your free Pro')}</Text>
                <Text style={base.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>
                    {firstWeek
                        ? t('Your first week with Stash')
                        : fillTokens(t('Your {days} days with Stash'), { '{days}': String(grantDays(grant)) })}
                </Text>
                <Text style={base.subtitle}>
                    {ended
                        ? fillTokens(t('Your free Pro ended {date}. No payment was taken.'), { '{date}': formatAccessEnd(grant.endsAt, locale()) })
                        : fillTokens(t('Free until {date}. No payment is taken when it ends.'), { '{date}': formatAccessEnd(grant.endsAt, locale()) })}
                </Text>

                {/* Their own numbers first (owner, 25 Oct): how their logged spending compares with their plan,
                    said only when it is under (lib/access/accessRecap.planUnderBy), then what they did. */}
                {under !== null ? (
                    <View style={[base.card, styles.underCard]} testID="access-recap-under" accessible accessibilityLabel={underSpoken}>
                        {underHead ? <Text style={styles.underHead} translate={false}>{underHead}</Text> : null}
                        <PlanAmount amount={under} symbol={plan.currencySymbol} language={getActiveTranslationLanguage()} size="large" />
                        {underTail ? <Text style={styles.underTail} translate={false}>{underTail}</Text> : null}
                        <Text style={styles.underNote}>{t('Going by the spending you logged.')}</Text>
                    </View>
                ) : null}

                {recap && stats.length > 0 ? (
                    <View style={[base.card, styles.statsCard]} testID="access-recap-stats">
                        {stats.map((stat, i) => (
                            <View key={stat.key} style={[styles.statRow, i > 0 && styles.statDivider]} accessible
                                accessibilityLabel={`${stat.label}: ${stat.value}`} testID={`access-recap-stat-${stat.key}`}>
                                <Text style={styles.statLabel} translate={false}>{stat.label}</Text>
                                <Text style={styles.statValue} translate={false}>{stat.value}</Text>
                            </View>
                        ))}
                    </View>
                ) : (
                    <>
                        <View style={[base.card, styles.cardGap]}>
                            {recap ? recap.lines.map(line => (
                                <View key={line.key} style={styles.line}>
                                    <View style={styles.dot} />
                                    <Text style={styles.lineText}>{fillTokens(t(line.template), line.vars)}</Text>
                                </View>
                            )) : <ActivityIndicator color={ink.secondary} accessibilityLabel={t('Loading your recap')} />}
                        </View>
                        {recap?.coverage === 'none' || recap?.coverage === 'setup_only' ? (
                            <Text style={base.fine}>{t("There isn't enough logged yet to show your spending pattern — that's fine.")}</Text>
                        ) : null}
                    </>
                )}

                {decides ? (
                    <View style={base.after}>
                        <Text style={base.afterLabel}>{t('To keep Pro')}</Text>
                        <Text style={base.afterText}>{terms ? fillTokens(t(terms.template), terms.vars) : t('Your price is shown before you choose.')}</Text>
                        <Text style={base.afterNote}>{t('If you do nothing, Pro ends and nothing is charged. Your records stay.')}</Text>
                    </View>
                ) : null}

                <AccessActions placement="inline">{actions}</AccessActions>
            </ScrollView>
            <AccessActions placement="footer">{actions}</AccessActions>
        </View>
    );
}

const styles = StyleSheet.create({
    underCard: { gap: 4, backgroundColor: 'rgba(16, 185, 129, 0.07)', borderColor: 'rgba(16, 185, 129, 0.18)' },
    underHead: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.secondary },
    underTail: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: ink.primary },
    underNote: { marginTop: 4, fontSize: 13, lineHeight: 18, fontWeight: '400', color: ink.muted },
    statsCard: { paddingVertical: 4 },
    statRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, minHeight: 48 },
    statDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(148, 163, 184, 0.16)' },
    statLabel: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.secondary },
    statValue: { fontFamily: moneyFont, fontSize: 16, lineHeight: 22, fontWeight: '700', color: ink.bright },
    cardGap: { gap: 12 },
    line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: ink.muted },
    lineText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.primary },
});
