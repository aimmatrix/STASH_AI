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
import { text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useAccessOffer } from '../../hooks/useAccessOffer';
import { accessTermsCopy } from '../../lib/access/accessOffer';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { noteMeaningfulAction } from '../../lib/access/accessMilestones';
import { formatAccessEnd, grantDays, isFirstWeekRecapOpen } from '../../lib/access/accessPolicy';
import { ACCESS_RECAP_SEEN_KEY, buildAccessRecap, loadAccessRecapFacts, type AccessRecap } from '../../lib/access/accessRecap';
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
    cardGap: { gap: 12 },
    line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: ink.muted },
    lineText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.primary },
});
