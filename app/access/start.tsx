/**
 * S01 — Start your free week (docs/development/stash-experience-2026-10-23/BUILD-BRIEF.md §8).
 *
 * One job: start 168 hours of Stash Pro, explicitly, with nothing to pay.
 * Shows what is included and its fair-use limits, the exact end in the
 * viewer's time and the real price that would apply afterwards, then one
 * button. No store sheet, no card, no countdown until the server answers.
 *
 * Opening this screen is the declared experiment assignment point
 * (prepare_access_offer). A refused or failed start keeps everything the
 * person already set up; Back returns to a stable Home and never replays
 * a start or a reveal.
 */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Camera, Check, Download, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { AccessActions } from '../../components/access/AccessActions';
import { AccessCloseButton } from '../../components/access/AccessCloseButton';
import { accessScreenStyles as styles } from '../../components/access/accessStyles';
import { accent, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAccessOffer } from '../../hooks/useAccessOffer';
import { accessTermsCopy } from '../../lib/access/accessOffer';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { eligibilityMessage, formatAccessEnd, previewEnd } from '../../lib/access/accessPolicy';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { dismissModal } from '../../lib/navigation';

type View_ =
    | { kind: 'preparing' }
    | { kind: 'ready' }
    | { kind: 'ineligible'; message: string }
    | { kind: 'starting' }
    | { kind: 'started'; endsAt: number }
    | { kind: 'failed'; message: string };

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

export default function StartAccessScreen() {
    const insets = useSafeAreaInsets();
    const params = useLocalSearchParams<{ source?: string }>();
    const source = typeof params.source === 'string' ? params.source : 'unknown';
    const access = useAccess();
    const [view, setView] = useState<View_>({ kind: 'preparing' });
    const offer = useAccessOffer(access.state?.experiment ?? null, view.kind !== 'preparing');
    const viewedRef = useRef(false);

    // Assignment point + eligibility, once per opening.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (access.grant) {
                setView({ kind: 'started', endsAt: access.grant.endsAt });
                return;
            }
            const state = await access.prepareOffer();
            if (cancelled) return;
            if (!state) {
                setView({ kind: 'failed', message: t("We couldn't reach Stash. Check your connection and try again. Nothing has changed on your account.") });
                return;
            }
            if (state.grant) {
                setView({ kind: 'started', endsAt: state.grant.endsAt });
                return;
            }
            if (!state.member) {
                setView({ kind: 'ineligible', message: t(eligibilityMessage(state.eligibility) ?? 'The free week is not available for this account.') });
                return;
            }
            setView({ kind: 'ready' });
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (view.kind !== 'ready' || offer.status === 'loading' || viewedRef.current) return;
        viewedRef.current = true;
        emitAccessEvent('access_offer_viewed', {
            source,
            arm: access.state?.experiment?.arm ?? 'none',
            offer_status: offer.status,
            terms_kind: offer.status === 'ready' ? offer.terms.kind : 'none',
            arm_mismatch: offer.status === 'ready' ? offer.terms.armMismatch : false,
        });
    }, [view.kind, offer, source, access.state?.experiment?.arm]);

    const handleStart = useCallback(async () => {
        if (view.kind !== 'ready') return;
        setView({ kind: 'starting' });
        const res = await access.start();
        emitAccessEvent('access_start_result', {
            result: res.ok ? res.status : 'refused',
            reason: res.ok ? undefined : res.status,
            arm: access.state?.experiment?.arm ?? 'none',
        });
        if (res.ok && res.state.grant) {
            setView({ kind: 'started', endsAt: res.state.grant.endsAt });
            AccessibilityInfo.announceForAccessibility(fillTokens(t('Your free week has started. Pro until {date}.'), {
                '{date}': formatAccessEnd(res.state.grant.endsAt, locale()),
            }));
            return;
        }
        const message = res.status === 'offline'
            ? t("You're offline, so your free week hasn't started. Nothing has changed — try again when you're connected.")
            : res.status === 'starts_paused'
                ? t('Starting the free week is paused right now. Nothing has changed on your account.')
                : res.state && eligibilityMessage(res.status as never)
                    ? t(eligibilityMessage(res.status as never) as string)
                    : t("Your free week didn't start. Nothing has changed — please try again.");
        setView({ kind: 'failed', message });
    }, [view.kind, access]);

    const close = useCallback(() => dismissModal(), []);
    const goScan = useCallback(() => {
        dismissModal();
        setTimeout(() => router.push('/scan-expenses' as Href), 50);
    }, []);

    if (view.kind === 'preparing') {
        return (
            <View style={[styles.root, styles.center]} testID="access-start-preparing">
                <ActivityIndicator color={ink.secondary} accessibilityLabel={t('Checking your free week')} />
            </View>
        );
    }

    const endPreview = view.kind === 'started'
        ? view.endsAt
        : previewEnd(access.serverNow());
    const endLabel = formatAccessEnd(endPreview, locale());

    if (view.kind === 'started') {
        const startedActions = (
            <>
                <Pressable ph-label="access-start.scan" onPress={goScan} accessibilityRole="button"
                    accessibilityLabel={t('Scan my bank app')} style={styles.cta} testID="access-start-scan">
                    <Text style={styles.ctaText}>{t('Scan my bank app')}</Text>
                </Pressable>
                <Pressable ph-label="access-start.later" onPress={close} accessibilityRole="button"
                    accessibilityLabel={t('Back to my plan')} style={styles.quiet} testID="access-start-later">
                    <Text style={styles.quietText}>{t('Back to my plan')}</Text>
                </Pressable>
            </>
        );
        return (
            <View style={styles.root} testID="access-start-started">
                <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}>
                    <AccessCloseButton onPress={close} />
                    <View style={styles.iconBadge}><Check size={22} color={accent.base} strokeWidth={3} /></View>
                    <Text style={styles.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('Your free week has started')}</Text>
                    <View style={styles.timeline}>
                        <Text style={styles.timelineLabel}>{t('Stash Pro until')}</Text>
                        <Text style={styles.timelineValue}>{endLabel}</Text>
                        <Text style={styles.timelineNote}>{t('No payment was taken and nothing renews. Subscribe afterwards only if you want to continue.')}</Text>
                    </View>
                    <Text style={styles.subtitle}>{t('Start with what you spent recently: a screenshot of your bank app is the quickest way.')}</Text>
                    <AccessActions placement="inline">{startedActions}</AccessActions>
                </ScrollView>
                <AccessActions placement="footer">{startedActions}</AccessActions>
            </View>
        );
    }

    const ineligible = view.kind === 'ineligible';
    const terms = offer.status === 'ready' ? accessTermsCopy(offer.terms) : null;
    const included = [
        { icon: Camera, text: t('Screenshot your bank app to log spending') },
        { icon: Sparkles, text: t('Atlas, Solon calls and your weekly recap') },
        { icon: Download, text: t('Plans, bills and goals, and your records to export any time') },
    ];

    const mainActions = (
        <>
            {ineligible ? (
                <Pressable ph-label="access-start.close" onPress={close} accessibilityRole="button"
                    accessibilityLabel={t('Back to my plan')} style={styles.cta} testID="access-start-back">
                    <Text style={styles.ctaText}>{t('Back to my plan')}</Text>
                </Pressable>
            ) : (
                <Pressable ph-label="access-start.start"
                    onPress={view.kind === 'failed' ? () => setView({ kind: 'ready' }) : handleStart}
                    disabled={view.kind === 'starting'}
                    accessibilityRole="button"
                    accessibilityState={{ busy: view.kind === 'starting', disabled: view.kind === 'starting' }}
                    accessibilityLabel={view.kind === 'failed' ? t('Try again') : t('Start my 7 free days')}
                    style={[styles.cta, view.kind === 'starting' && styles.ctaBusy]} testID="access-start-cta">
                    {view.kind === 'starting'
                        ? <ActivityIndicator color={accent.onAccent} accessibilityLabel={t('Starting your free week')} />
                        : <Text style={styles.ctaText}>{view.kind === 'failed' ? t('Try again') : t('Start my 7 free days')}</Text>}
                </Pressable>
            )}
            {!ineligible && view.kind !== 'starting' ? (
                <Pressable ph-label="access-start.not-now" onPress={close} accessibilityRole="button"
                    accessibilityLabel={t('Not now')} style={styles.quiet} testID="access-start-not-now">
                    <Text style={styles.quietText}>{t('Not now')}</Text>
                </Pressable>
            ) : null}
        </>
    );

    return (
        <View style={styles.root} testID="access-start">
            <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}
                showsVerticalScrollIndicator={false}>
                <AccessCloseButton onPress={close} />
                <Text style={styles.eyebrow}>{t('Stash Pro')}</Text>
                <Text style={styles.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('7 days of Stash Pro, free')}</Text>
                <Text style={styles.subtitle}>{t('No payment required. Subscribe afterwards to continue.')}</Text>

                {!ineligible ? (
                    <View style={styles.timeline} accessible accessibilityLabel={fillTokens(t('If you start now, your free week ends {date}.'), { '{date}': endLabel })}>
                        <Text style={styles.timelineLabel}>{t('If you start now, it ends')}</Text>
                        <Text style={styles.timelineValue}>{endLabel}</Text>
                        <Text style={styles.timelineNote}>{t('Exactly 7 days (168 hours). Nothing is charged when it ends.')}</Text>
                    </View>
                ) : null}

                <View style={styles.list}>
                    {included.map(({ icon: Icon, text }) => (
                        <View key={text} style={styles.row}>
                            <View style={styles.rowIcon}><Icon size={15} color={accent.base} strokeWidth={2.4} /></View>
                            <Text style={styles.rowText}>{text}</Text>
                        </View>
                    ))}
                </View>
                <Text style={styles.fine}>{t('Fair use applies: up to 2,500 AI requests and 100 statement scans a month.')}</Text>

                {!ineligible ? (
                    <View style={styles.after} testID="access-start-terms">
                        <Text style={styles.afterLabel}>{t('After your free week')}</Text>
                        {offer.status === 'loading' ? (
                            <ActivityIndicator color={ink.secondary} style={styles.afterSpinner} accessibilityLabel={t('Loading the price')} />
                        ) : terms ? (
                            <Text style={styles.afterText}>{fillTokens(t(terms.template), terms.vars)}</Text>
                        ) : (
                            <>
                                <Text style={styles.afterText}>
                                    {t("The price after your free week couldn't load. You'll see it, and choose, before anything is charged.")}
                                </Text>
                                <Pressable ph-label="access-start.retry-terms" onPress={() => void offer.reload()} accessibilityRole="button"
                                    accessibilityLabel={t('Try loading the price again')} style={styles.inlineLink}>
                                    <Text style={styles.inlineLinkText}>{t('Try again')}</Text>
                                </Pressable>
                            </>
                        )}
                        <Text style={styles.afterNote}>{t('You only pay if you choose to subscribe. Your records stay yours either way.')}</Text>
                    </View>
                ) : null}

                {view.kind === 'ineligible' || view.kind === 'failed' ? (
                    <View style={styles.notice} accessibilityLiveRegion="polite" accessibilityRole="alert" testID="access-start-notice">
                        <Text style={styles.noticeText}>{view.message}</Text>
                    </View>
                ) : null}
                <AccessActions placement="inline">{mainActions}</AccessActions>
            </ScrollView>
            <AccessActions placement="footer">{mainActions}</AccessActions>
        </View>
    );
}
