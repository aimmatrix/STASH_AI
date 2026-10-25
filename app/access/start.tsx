/**
 * S01 — Your free Stash Pro has started (DECISIONS D15/D16/D20; design
 * benchmark 25 Oct 2026, "14-day start notice").
 *
 * One job: tell a new member that every Pro feature is theirs for the policy's
 * days (14), with no card and nothing to pay, and when it ends. Opening this
 * screen joins the cohort (prepare_access_offer, the declared experiment
 * assignment point) and starts the grant straight away — there is no "Not now":
 * free access is not a choice anyone should have to make.
 *
 * What it shows, in order: the drawn check (one success haptic), "14 days of
 * Stash Pro, free", one date card with the three dated steps (today, the day
 * the price shows, the end), what is included, one quiet line about what stays
 * free, and the reminder line. One button, "Let's go", which asks the OS for
 * notification permission when it is still undecided and then schedules the
 * reminders (D20). No close X on the confirmation (swiping down still
 * dismisses), no fair-use fine print (it lives under Details on the membership
 * screen), no price.
 *
 * The reminder line says only what is true of the permission AS READ (F4): it is
 * left out until the permission has been read; "We'll remind you on {date}."
 * only when notifications are on; "Tap Let's go to get a reminder on {date}."
 * while the OS has not been asked yet; "We'll show a reminder on Home on {date}."
 * after a refusal. Swiping the notice away never asks the OS, but it still
 * re-syncs the reminders, so a permission that was already granted schedules.
 *
 * Starting has a deadline (8 s): past it the failed view says so and offers one
 * retry, never a spinner without an end. A refused or failed start keeps
 * everything the person already set up; Back returns to a stable Home and never
 * replays a start.
 */
import { Camera, Download, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { AccessActions } from '../../components/access/AccessActions';
import { AccessCloseButton } from '../../components/access/AccessCloseButton';
import { AccessStartingRing, STARTING_COMPLETE_MS } from '../../components/access/AccessRing';
import { AccessTimeline, type AccessTimelineRow } from '../../components/access/AccessTimeline';
import { accessScreenStyles as styles, flowCardStyle } from '../../components/access/accessStyles';
import { DrawnCheck } from '../../components/ui/DrawnCheck';
import { PlanButton } from '../../components/onboarding/plan/ui/PlanFooter';
import { useIsRtl } from '../../components/onboarding/plan/ui/useIsRtl';
import { useReducedMotion } from '../../components/onboarding/plan/ui/useReducedMotion';
import { accent, border, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import {
    ACCESS_ENDING_SOON_MS,
    eligibilityMessage,
    formatAccessDateLong,
    formatAccessDay,
    formatAccessEnd,
    formatAccessTime,
    grantDays,
    type AccessEligibility,
    type AccessGrant,
    type AccessServerState,
} from '../../lib/access/accessPolicy';
import { hapticSuccess } from '../../lib/haptics';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { dismissModal } from '../../lib/navigation';
import { canDeliver, getNotificationPermissionState, requestFullPermission, syncNotificationStateToProfile, type NotificationPermissionState } from '../../lib/notificationPermission';

/** Preparing and starting together may take this long before the failed view takes over. */
export const START_DEADLINE_MS = 8000;

type View_ =
    | { kind: 'starting'; completing: boolean }
    | { kind: 'ineligible'; message: string; retryable: boolean }
    | { kind: 'started'; grant: AccessGrant }
    | { kind: 'failed'; message: string };

/** Answers that are not a verdict on the account: asking again later can change them. */
const RETRYABLE: readonly AccessEligibility[] = ['storefront_unknown', 'enrollment_closed', 'full', 'verification_required', 'profile_pending'];

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export default function StartAccessScreen() {
    const insets = useSafeAreaInsets();
    const params = useLocalSearchParams<{ source?: string }>();
    const source = typeof params.source === 'string' ? params.source : 'unknown';
    const access = useAccess();
    const { user } = useAuth();
    const isRtl = useIsRtl();
    const reduceMotion = useReducedMotion();
    const [view, setView] = useState<View_>({ kind: 'starting', completing: false });
    const [permission, setPermission] = useState<NotificationPermissionState | null>(null);
    const [going, setGoing] = useState(false);
    const viewedRef = useRef(false);
    const celebratedRef = useRef(false);
    // True when THIS opening started the grant (so the success haptic is earned, not replayed).
    const startedHereRef = useRef(false);
    const runIdRef = useRef(0);
    // Swipe-down dismissal (no "Let's go"): re-sync the reminders on the way out, without asking the OS.
    const viewKindRef = useRef<View_['kind']>('starting');
    viewKindRef.current = view.kind;
    const reminderSyncedRef = useRef(false);
    const accessRef = useRef(access);
    accessRef.current = access;
    // The effects and timers below read the latest values without re-running the start.
    const reduceMotionRef = useRef(reduceMotion);
    reduceMotionRef.current = reduceMotion;

    /** The whole start: prepare (join the cohort), eligibility, start. Resolves to the view to show. */
    const attempt = useCallback(async (): Promise<View_> => {
        if (access.grant) return { kind: 'started', grant: access.grant };
        // Join (assignment point) and eligibility first; nothing starts for an ineligible account.
        const prepared: AccessServerState | null = await access.prepareOffer();
        if (!prepared) {
            return { kind: 'failed', message: t("We couldn't reach Stash. Check your connection and try again. Nothing has changed on your account.") };
        }
        if (prepared.grant) return { kind: 'started', grant: prepared.grant };
        if (!prepared.member) {
            return {
                kind: 'ineligible',
                message: t(eligibilityMessage(prepared.eligibility) ?? 'Free Pro is not available for this account.'),
                retryable: RETRYABLE.includes(prepared.eligibility),
            };
        }
        const res = await access.start();
        emitAccessEvent('access_start_result', {
            result: res.ok ? res.status : 'refused',
            reason: res.ok ? undefined : res.status,
            arm: res.state?.experiment?.arm ?? prepared.experiment?.arm ?? 'none',
        });
        if (res.ok && res.state.grant) {
            startedHereRef.current = true;
            return { kind: 'started', grant: res.state.grant };
        }
        const message = res.status === 'offline'
            ? t("You're offline, so your free Pro hasn't started. Nothing has changed — try again when you're connected.")
            : res.status === 'starts_paused'
                ? t('Free Pro is paused right now. Nothing has changed on your account.')
                : res.state && eligibilityMessage(res.status as never)
                    ? t(eligibilityMessage(res.status as never) as string)
                    : t("Your free Pro didn't start. Nothing has changed — please try again.");
        return { kind: 'failed', message };
    }, [access]);

    const run = useCallback(async () => {
        const runId = ++runIdRef.current;
        setView({ kind: 'starting', completing: false });
        let timer: ReturnType<typeof setTimeout> | undefined;
        const deadline = new Promise<'deadline'>(resolve => { timer = setTimeout(() => resolve('deadline'), START_DEADLINE_MS); });
        let outcome: View_ | 'deadline';
        try {
            outcome = await Promise.race([attempt(), deadline]);
        } catch {
            // Never a spinner without an end: an unexpected throw is a failed start like any other.
            outcome = { kind: 'failed', message: t("Your free Pro didn't start. Nothing has changed — please try again.") };
            access.noteStartFailed();
        } finally {
            if (timer) clearTimeout(timer);
        }
        if (runId !== runIdRef.current) return;
        if (outcome === 'deadline') {
            // Still waiting on the network: stop showing a spinner. If the start lands later the grant
            // arrives through the context and the effect below swaps in the confirmation.
            access.noteStartFailed();
            setView({
                kind: 'failed',
                message: t("We couldn't reach Stash. Check your connection and try again. Nothing has changed on your account."),
            });
            return;
        }
        if (outcome.kind === 'started') {
            if (startedHereRef.current && !reduceMotionRef.current) {
                // The turning arc closes into a ring, then the check draws inside it.
                setView({ kind: 'starting', completing: true });
                await wait(STARTING_COMPLETE_MS);
                if (runId !== runIdRef.current) return;
            }
            setView(outcome);
            if (startedHereRef.current) {
                AccessibilityInfo.announceForAccessibility(fillTokens(t('Your free Pro has started. Pro until {date}.'), {
                    '{date}': formatAccessEnd(outcome.grant.endsAt, locale()),
                }));
            }
            return;
        }
        setView(outcome);
    }, [attempt, access]);

    useEffect(() => {
        void run();
        // Once per opening; Try again re-runs it explicitly.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // A start that landed after the deadline: the grant is here, show it.
    useEffect(() => {
        if (access.grant && view.kind === 'failed') setView({ kind: 'started', grant: access.grant });
    }, [access.grant, view.kind]);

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

    // One success haptic when the confirmation first appears after a start made here.
    useEffect(() => {
        if (view.kind !== 'started' || celebratedRef.current) return;
        celebratedRef.current = true;
        if (startedHereRef.current) hapticSuccess();
    }, [view.kind]);

    // Whether a reminder can be promised: granted or still to be asked, never after a refusal.
    useEffect(() => {
        if (view.kind !== 'started') return;
        let alive = true;
        void getNotificationPermissionState().then(state => { if (alive) setPermission(state); });
        return () => { alive = false; };
    }, [view.kind]);

    // Leaving the confirmation any way but "Let's go" (the swipe-down): a permission that is
    // already granted still gets its reminders scheduled. syncReminders only READS the
    // permission and schedules, so nothing here can raise an OS prompt.
    useEffect(() => () => {
        if (viewKindRef.current !== 'started' || reminderSyncedRef.current) return;
        reminderSyncedRef.current = true;
        try {
            void Promise.resolve(accessRef.current.syncReminders()).catch(() => { /* the provider re-runs it on the next read */ });
        } catch {
            // Same: a failed re-sync never matters to a screen that is already gone.
        }
    }, []);

    const close = useCallback(() => dismissModal(), []);

    /** "Let's go": ask for notification permission if undecided, schedule the reminders, leave. */
    const go = useCallback(async () => {
        if (going) return;
        setGoing(true);
        reminderSyncedRef.current = true; // this path schedules them itself
        try {
            let state = await getNotificationPermissionState();
            if (state === 'none') state = await requestFullPermission();
            setPermission(state);
            if (user?.id) void syncNotificationStateToProfile(user.id);
            await access.syncReminders();
        } catch {
            // The reminder is a bonus: a failed prompt never traps the person on this screen.
        } finally {
            setGoing(false);
            dismissModal();
        }
    }, [going, user?.id, access]);

    const top = Platform.OS === 'ios' ? 16 : insets.top + 12;

    if (view.kind === 'starting') {
        return (
            <View style={[styles.root, styles.center]} testID="access-start-preparing" accessibilityLiveRegion="polite">
                <AccessStartingRing complete={view.completing} />
                <Text style={local.startingText}>{t('Starting your free Pro')}</Text>
            </View>
        );
    }

    if (view.kind === 'started') {
        const grant = view.grant;
        const days = grantDays(grant);
        const lang = locale();
        const endLabel = formatAccessEnd(grant.endsAt, lang);
        const priceAt = grant.endsAt - ACCESS_ENDING_SOON_MS;
        // The price shows in the last three days; a grant that short has no separate step for it.
        const showPriceStep = days > 3;
        // Only what the permission, as READ, supports: nothing is promised before it has been read.
        const remindable = permission !== null && canDeliver(permission);
        const reminderLine = permission === null || !showPriceStep ? null
            : canDeliver(permission) ? "We'll remind you on {date}."
                : permission === 'denied' ? "We'll show a reminder on Home on {date}."
                    : "Tap Let's go to get a reminder on {date}.";
        const rows: AccessTimelineRow[] = [
            { key: 'today', date: t('Today'), text: t('Every Pro feature is on'), tone: 'today' },
            ...(showPriceStep
                ? [{
                    key: 'price',
                    date: formatAccessDay(priceAt, lang),
                    text: remindable ? t('We remind you and show the price') : t('We show the price on Home'),
                    tone: 'price' as const,
                }]
                : []),
            { key: 'end', date: formatAccessDay(grant.endsAt, lang), text: t('Pro ends. Nothing is charged. Your records stay.'), tone: 'end' },
        ];
        const included = [
            { icon: Camera, text: t('Screenshot your bank app to log spending') },
            { icon: Sparkles, text: t('Atlas, Solon calls and your weekly recap') },
            { icon: Download, text: t('Plans, bills and goals, and your records to export any time') },
        ];
        const rtlText = isRtl ? local.rtlText : null;
        const startedActions = (
            <PlanButton title="Let's go" onPress={() => void go()} disabled={going} off={going} />
        );
        return (
            <View style={styles.root} testID="access-start-started">
                <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: top + 8, paddingBottom: 24 }]} showsVerticalScrollIndicator={false}>
                    <View style={[local.checkRow, isRtl && local.checkRowRtl]}>
                        <DrawnCheck size={72} animate={startedHereRef.current} />
                    </View>
                    <Text style={[styles.heading, local.heading, rtlText]} accessibilityRole="header" maxFontSizeMultiplier={1.6} translate={false}>
                        {fillTokens(t('{days} days of Stash Pro, free'), { '{days}': String(days) })}
                    </Text>
                    <Text style={[styles.subtitle, rtlText]} maxFontSizeMultiplier={1.6}>{t('Every Pro feature is yours. No card, nothing to pay.')}</Text>

                    <View style={[flowCardStyle, local.dateCard]} testID="access-start-date-card">
                        <View
                            accessible
                            accessibilityLabel={fillTokens(t('Stash Pro until {date}'), { '{date}': endLabel })}
                        >
                            <Text style={[local.dateLabel, rtlText]}>{t('Stash Pro until')}</Text>
                            <Text style={[local.dateValue, rtlText]} translate={false} maxFontSizeMultiplier={1.4}>
                                {formatAccessDateLong(grant.endsAt, lang)}
                            </Text>
                            <Text style={[local.dateTime, rtlText]} translate={false}>
                                {fillTokens(t('at {time}'), { '{time}': formatAccessTime(grant.endsAt, lang) })}
                            </Text>
                        </View>
                        <AccessTimeline rows={rows} testID="access-start-timeline" />
                    </View>

                    <View style={local.list}>
                        {included.map(({ icon: Icon, text }) => (
                            <View key={text} style={[local.row, isRtl && local.rowRtl]}>
                                <View style={local.rowIcon}><Icon size={15} color={accent.base} strokeWidth={2.4} /></View>
                                <Text style={[local.rowText, rtlText]} translate={false}>{text}</Text>
                            </View>
                        ))}
                    </View>

                    <View style={local.quiet} testID="access-start-after">
                        <Text style={[local.quietText, rtlText]}>{t('After that, you can still see and export everything. Adding new things needs Stash Pro.')}</Text>
                        {reminderLine ? (
                            <Text style={[local.quietText, rtlText]} translate={false} testID="access-start-reminder">
                                {fillTokens(t(reminderLine), { '{date}': formatAccessDay(priceAt, lang) })}
                            </Text>
                        ) : null}
                    </View>
                    <AccessActions placement="inline">{startedActions}</AccessActions>
                </ScrollView>
                <AccessActions placement="footer">{startedActions}</AccessActions>
            </View>
        );
    }

    const failed = view.kind === 'failed';
    const canRetry = failed || view.retryable;
    const actions = (
        <>
            {canRetry ? <PlanButton title="Try again" onPress={() => void run()} /> : null}
            <PlanButton title="Back to my plan" onPress={close} variant={canRetry ? 'quiet' : 'primary'} />
        </>
    );
    return (
        <View style={styles.root} testID={failed ? 'access-start-failed' : 'access-start-ineligible'}>
            <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: top, paddingBottom: 24 }]}>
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

const local = StyleSheet.create({
    startingText: { marginTop: 20, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.secondary },
    checkRow: { alignItems: 'flex-start' },
    checkRowRtl: { alignItems: 'flex-end' },
    rtlText: { textAlign: 'right' },
    heading: { marginTop: 20 },
    dateCard: { marginTop: 24, borderColor: border.accent, borderTopColor: border.accent },
    dateLabel: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: ink.secondary },
    dateValue: { marginTop: 2, fontSize: 28, lineHeight: 34, fontWeight: '700', color: ink.bright },
    dateTime: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.secondary },
    list: { marginTop: 24, gap: 14 },
    row: { flexDirection: 'row', alignItems: 'center', columnGap: 14 },
    rowRtl: { flexDirection: 'row-reverse' },
    rowIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: accent.washStrong, alignItems: 'center', justifyContent: 'center' },
    rowText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.primary },
    quiet: { marginTop: 20, gap: 6 },
    quietText: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.muted },
});
