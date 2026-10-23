/**
 * S01 — Your free Stash Pro has started (DECISIONS D15/D16).
 *
 * One job: tell a new member that every Pro feature is theirs for the
 * policy's days (14), with no card and nothing to pay, and when it ends.
 * Opening this screen joins the cohort (prepare_access_offer, the declared
 * experiment assignment point) and starts the grant straight away — there is
 * no "Not now": free access is not a choice anyone should have to make.
 *
 * No price here. The price first appears in the last 3 days (ending_soon),
 * once Stash has had the chance to be useful. A refused or failed start keeps
 * everything the person already set up and offers one retry; Back returns to
 * a stable Home and never replays a start.
 */
import { Camera, Check, Download, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { AccessActions } from '../../components/access/AccessActions';
import { AccessCloseButton } from '../../components/access/AccessCloseButton';
import { accessScreenStyles as styles } from '../../components/access/accessStyles';
import { accent, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { eligibilityMessage, formatAccessEnd, grantDays, type AccessGrant } from '../../lib/access/accessPolicy';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { dismissModal } from '../../lib/navigation';

type View_ =
    | { kind: 'starting' }
    | { kind: 'ineligible'; message: string }
    | { kind: 'started'; grant: AccessGrant }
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
    const [view, setView] = useState<View_>({ kind: 'starting' });
    const viewedRef = useRef(false);

    const run = useCallback(async () => {
        setView({ kind: 'starting' });
        if (access.grant) {
            setView({ kind: 'started', grant: access.grant });
            return;
        }
        // Join (assignment point) and eligibility first; nothing starts for an ineligible account.
        const prepared = await access.prepareOffer();
        if (!prepared) {
            setView({ kind: 'failed', message: t("We couldn't reach Stash. Check your connection and try again. Nothing has changed on your account.") });
            return;
        }
        if (prepared.grant) {
            setView({ kind: 'started', grant: prepared.grant });
            return;
        }
        if (!prepared.member) {
            setView({ kind: 'ineligible', message: t(eligibilityMessage(prepared.eligibility) ?? 'Free Pro is not available for this account.') });
            return;
        }
        const res = await access.start();
        emitAccessEvent('access_start_result', {
            result: res.ok ? res.status : 'refused',
            reason: res.ok ? undefined : res.status,
            arm: res.state?.experiment?.arm ?? prepared.experiment?.arm ?? 'none',
        });
        if (res.ok && res.state.grant) {
            setView({ kind: 'started', grant: res.state.grant });
            AccessibilityInfo.announceForAccessibility(fillTokens(t('Your free Pro has started. Pro until {date}.'), {
                '{date}': formatAccessEnd(res.state.grant.endsAt, locale()),
            }));
            return;
        }
        const message = res.status === 'offline'
            ? t("You're offline, so your free Pro hasn't started. Nothing has changed — try again when you're connected.")
            : res.status === 'starts_paused'
                ? t('Free Pro is paused right now. Nothing has changed on your account.')
                : res.state && eligibilityMessage(res.status as never)
                    ? t(eligibilityMessage(res.status as never) as string)
                    : t("Your free Pro didn't start. Nothing has changed — please try again.");
        setView({ kind: 'failed', message });
    }, [access, source]);

    useEffect(() => {
        void run();
        // Once per opening; Try again re-runs it explicitly.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (view.kind === 'starting' || viewedRef.current) return;
        viewedRef.current = true;
        emitAccessEvent('access_offer_viewed', {
            source,
            arm: access.state?.experiment?.arm ?? 'none',
            // The notice carries no price any more (D16): 'ready' = started.
            offer_status: view.kind === 'started' ? 'ready' : 'unavailable',
            terms_kind: 'none',
            arm_mismatch: false,
        });
    }, [view.kind, source, access.state?.experiment?.arm]);

    const close = useCallback(() => dismissModal(), []);

    if (view.kind === 'starting') {
        return (
            <View style={[styles.root, styles.center]} testID="access-start-preparing">
                <ActivityIndicator color={ink.secondary} accessibilityLabel={t('Starting your free Pro')} />
            </View>
        );
    }

    if (view.kind === 'started') {
        const days = grantDays(view.grant);
        const endLabel = formatAccessEnd(view.grant.endsAt, locale());
        const included = [
            { icon: Camera, text: t('Screenshot your bank app to log spending') },
            { icon: Sparkles, text: t('Atlas, Solon calls and your weekly recap') },
            { icon: Download, text: t('Plans, bills and goals, and your records to export any time') },
        ];
        const startedActions = (
            <Pressable ph-label="access-start.go" onPress={close} accessibilityRole="button"
                accessibilityLabel={t("Let's go")} style={styles.cta} testID="access-start-go">
                <Text style={styles.ctaText}>{t("Let's go")}</Text>
            </Pressable>
        );
        return (
            <View style={styles.root} testID="access-start-started">
                <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}
                    showsVerticalScrollIndicator={false}>
                    <AccessCloseButton onPress={close} />
                    <View style={styles.iconBadge}><Check size={22} color={accent.base} strokeWidth={3} /></View>
                    <Text style={styles.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>
                        {fillTokens(t('{days} days of Stash Pro, free'), { '{days}': String(days) })}
                    </Text>
                    <Text style={styles.subtitle}>{t('Every Pro feature is yours. No card, nothing to pay.')}</Text>
                    <View style={styles.timeline} accessible accessibilityLabel={fillTokens(t('Stash Pro until {date}'), { '{date}': endLabel })}>
                        <Text style={styles.timelineLabel}>{t('Stash Pro until')}</Text>
                        <Text style={styles.timelineValue}>{endLabel}</Text>
                        <Text style={styles.timelineNote}>{t('Nothing renews and nothing is charged when it ends.')}</Text>
                    </View>
                    <View style={styles.list}>
                        {included.map(({ icon: Icon, text }) => (
                            <View key={text} style={styles.row}>
                                <View style={styles.rowIcon}><Icon size={15} color={accent.base} strokeWidth={2.4} /></View>
                                <Text style={styles.rowText}>{text}</Text>
                            </View>
                        ))}
                    </View>
                    <Text style={styles.fine}>{t('Fair use applies: up to 2,500 AI requests and 100 statement scans a month.')}</Text>
                    <View style={styles.after} testID="access-start-after">
                        <Text style={styles.afterLabel}>{t('When it ends')}</Text>
                        <Text style={styles.afterText}>{t('You can still see and export everything. Adding new things needs Stash Pro, and we will show you the price a few days before.')}</Text>
                    </View>
                    <AccessActions placement="inline">{startedActions}</AccessActions>
                </ScrollView>
                <AccessActions placement="footer">{startedActions}</AccessActions>
            </View>
        );
    }

    const failed = view.kind === 'failed';
    const actions = (
        <>
            {failed ? (
                <Pressable ph-label="access-start.retry" onPress={() => void run()} accessibilityRole="button"
                    accessibilityLabel={t('Try again')} style={styles.cta} testID="access-start-retry">
                    <Text style={styles.ctaText}>{t('Try again')}</Text>
                </Pressable>
            ) : null}
            <Pressable ph-label="access-start.close" onPress={close} accessibilityRole="button"
                accessibilityLabel={t('Back to my plan')} style={failed ? styles.quiet : styles.cta} testID="access-start-back">
                <Text style={failed ? styles.quietText : styles.ctaText}>{t('Back to my plan')}</Text>
            </Pressable>
        </>
    );
    return (
        <View style={styles.root} testID={failed ? 'access-start-failed' : 'access-start-ineligible'}>
            <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}>
                <AccessCloseButton onPress={close} />
                <Text style={styles.eyebrow}>{t('Stash Pro')}</Text>
                <Text style={styles.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>
                    {failed ? t("Your free Pro hasn't started yet") : t('Free Pro')}
                </Text>
                <View style={styles.notice} accessibilityLiveRegion="polite" accessibilityRole="alert" testID="access-start-notice">
                    <Text style={styles.noticeText}>{view.message}</Text>
                </View>
                <AccessActions placement="inline">{actions}</AccessActions>
            </ScrollView>
            <AccessActions placement="footer">{actions}</AccessActions>
        </View>
    );
}
