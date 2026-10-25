// components/plan/FirstMoneyActionCard.tsx
//
// Home's vNext first-use task (hooks/useFirstUse.ts; brief S6–S8). One card,
// one job at a time:
//   scan            "Scan bank screenshot" is the one filled button on Home
//                   while it shows (Home does not draw its floating Add expense
//                   button while this card is on screen, in any mode: the card
//                   offers both ways to add spending); entering an expense by
//                   hand is a quiet link.
//   checking        scan access is still being read: say so, promise nothing.
//   manual_offline  scanning needs internet; Add expense (filled, below) leads.
//   manual_no_scans no scans left: Enter an expense, and a quiet way to see
//                   scan access before choosing any screenshots.
//   done            "{count} expenses saved." and what that did to the plan
//                   ("£33.28 → £30.10 a day" when the number moved), then ONE
//                   quiet question: a daily reminder, or not now.
//   morning         the one card that follows a task nobody did (hidden, or a
//                   day gone by): a morning reminder at a time you can see. It
//                   OFFERS ("Get a reminder at 8:00 am...") and only says the
//                   reminder exists once it does; with notifications off it
//                   explains Settings instead of promising anything.
// "Plan saved." heads the card once, on the first visit after onboarding, with
// the journey's drawn check, and only until there is a first action: from then
// on the card's one success row is the action ("1 expense saved." with its own
// check), never two success rows stacked. No haptic here: the Save screen, the
// scanner and the log sheet already buzz at the moment of the outcome, and a
// second buzz on Home would double it.

import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { moneyFont } from '../../constants/designTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { FirstAction, ReminderAnswer } from '../../lib/plan/firstUse';
import type { FirstUseMode, FirstUseReminderAsk } from '../../hooks/useFirstUse';
import { QUIET } from '../dashboard/QuietCard';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { DrawnCheck } from '../ui/DrawnCheck';

export interface FirstMoneyActionCardProps {
    mode: FirstUseMode;
    savedNotice: boolean;
    action: FirstAction | null;
    /** "3 free scans left" etc., already translated; null for Pro or unknown. */
    freeScansLabel: string | null;
    reminderAsk: FirstUseReminderAsk | null;
    reminderAnswered: ReminderAnswer | null;
    /** "8:30 pm", for the confirmation once a reminder is set. */
    reminderTimeLabel: string | null;
    /** The daily number before and after the first action, already formatted; null when it did not move. */
    aha?: { from: string; to: string } | null;
    /** Draw the done state's check now (the action was just saved); later visits show it still. */
    celebrate?: boolean;
    /** "8:00 am": the morning card's visible time. */
    morningTimeLabel?: string;
    /** A reminder is being scheduled: the button says so and waits. */
    reminderBusy?: boolean;
    onScan: () => void;
    onManual: () => void;
    onSeeScanAccess: () => void;
    onSetReminder: () => void;
    onReminderNotNow: () => void;
    onOpenSettings: () => void;
    onDismiss: () => void;
}

function actionLine(action: FirstAction): string {
    if (action.kind === 'scan' && action.alreadyCounted >= action.count) {
        return translateUiString(action.count === 1
            ? 'It was already in your balance, so your plan is unchanged.'
            : 'They were already in your balance, so your plan is unchanged.');
    }
    if (action.kind === 'scan' && action.alreadyCounted > 0) {
        return fillTokens(translateUiString('{history} were already in your balance. The rest now count in your plan.'), { '{history}': String(action.alreadyCounted) });
    }
    return translateUiString(action.count === 1 ? 'Your plan now includes it.' : 'Your plan now includes them.');
}

/** "£33.28 → £30.10 a day": the template decides the order (and the arrow's direction in Arabic). */
function AhaLine({ from, to }: { from: string; to: string }) {
    const template = translateUiString('{from} → {to} a day');
    const spoken = fillTokens(template, { '{from}': from, '{to}': to });
    return (
        <Text style={styles.aha} translate={false} accessibilityLabel={spoken} testID="first-use-aha">
            {template.split(/(\{from\}|\{to\})/).map((part, i) => (
                part === '{from}' ? <Text key={i} style={styles.ahaFrom} translate={false}>{from}</Text>
                    : part === '{to}' ? <Text key={i} style={styles.ahaTo} translate={false}>{to}</Text>
                        : part
            ))}
        </Text>
    );
}

export function FirstMoneyActionCard({
    mode, savedNotice, action, freeScansLabel, reminderAsk, reminderAnswered, reminderTimeLabel,
    aha = null, celebrate = false, morningTimeLabel = '', reminderBusy = false,
    onScan, onManual, onSeeScanAccess, onSetReminder, onReminderNotNow, onOpenSettings, onDismiss,
}: FirstMoneyActionCardProps) {
    const done = mode === 'done' && action !== null;
    // Once a first action exists its row is the success; "Plan saved." only shows before any action.
    const showSaved = savedNotice && action === null;
    const title = done
        ? fillTokens(translateUiString(action.count === 1 ? '{count} expense saved.' : '{count} expenses saved.'), { '{count}': String(action.count) })
        // The outcome, not the button's words again: the button below already says "Scan bank screenshot".
        : mode === 'scan' || mode === 'checking'
            ? translateUiString('Keep your number true')
            : mode === 'morning'
                ? translateUiString('Tell me my number each morning')
                : translateUiString('Enter an expense');

    return (
        <View style={styles.card} testID="first-money-action-card" accessibilityLiveRegion="polite">
            <View style={styles.headerRow}>
                <View style={styles.titleCol}>
                    {showSaved ? (
                        <View style={styles.savedRow} testID="first-use-plan-saved">
                            <DrawnCheck size={20} testID="first-use-saved-check" />
                            <Text style={styles.saved}>Plan saved.</Text>
                        </View>
                    ) : null}
                    <View style={styles.titleRow}>
                        {done ? <DrawnCheck size={20} animate={celebrate} testID="first-use-done-check" /> : null}
                        <Text style={[styles.title, styles.titleText]} translate={false} accessibilityRole="header">{title}</Text>
                    </View>
                </View>
                <Pressable
                    ph-label="first-use.dismiss"
                    onPress={onDismiss}
                    hitSlop={8}
                    style={styles.dismiss}
                    accessibilityRole="button"
                    accessibilityLabel="Hide this card"
                    testID="first-use-dismiss"
                >
                    <X size={18} color={QUIET.muted} />
                </Pressable>
            </View>

            {mode === 'scan' || mode === 'checking' ? (
                <>
                    <Text style={styles.detail}>Add today&apos;s spending: screenshot your bank app&apos;s list, or type it in.</Text>
                    {mode === 'checking' ? <Text style={styles.meta}>Checking your scans…</Text> : null}
                    <Pressable ph-label="first-use.scan" onPress={onScan} style={styles.primary} accessibilityRole="button" accessibilityLabel="Scan bank screenshot" testID="first-use-scan">
                        <Text style={styles.primaryText}>Scan bank screenshot</Text>
                    </Pressable>
                    {/* The quiet alternative and the allowance share one line under the button. */}
                    <View style={styles.footRow}>
                        <Pressable ph-label="first-use.manual" onPress={onManual} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Enter an expense instead" testID="first-use-manual">
                            <Text style={styles.quietText}>Enter an expense instead</Text>
                        </Pressable>
                        {mode === 'scan' && freeScansLabel ? (
                            <Text style={styles.scansLeft} translate={false}>{freeScansLabel}</Text>
                        ) : null}
                    </View>
                </>
            ) : null}

            {mode === 'manual_offline' ? (
                <>
                    <Text style={styles.detail}>Scanning needs internet. What you enter now saves on this phone and syncs when you&apos;re back online.</Text>
                    <Pressable ph-label="first-use.manual" onPress={onManual} style={styles.outlined} accessibilityRole="button" accessibilityLabel="Enter an expense" testID="first-use-manual">
                        <Text style={styles.outlinedText}>Enter an expense</Text>
                    </Pressable>
                </>
            ) : null}

            {mode === 'manual_no_scans' ? (
                <>
                    <Text style={styles.detail}>You&apos;ve used your free scans. Typing an expense is free and works offline.</Text>
                    <Pressable ph-label="first-use.manual" onPress={onManual} style={styles.outlined} accessibilityRole="button" accessibilityLabel="Enter an expense" testID="first-use-manual">
                        <Text style={styles.outlinedText}>Enter an expense</Text>
                    </Pressable>
                    <Pressable ph-label="first-use.scan-access" onPress={onSeeScanAccess} style={styles.quiet} accessibilityRole="button" accessibilityLabel="See scan access" testID="first-use-scan-access">
                        <Text style={styles.quietText}>See scan access</Text>
                    </Pressable>
                </>
            ) : null}

            {mode === 'morning' ? (
                <>
                    {/* One line that says the true thing for the state: an offer until the reminder exists. */}
                    {reminderAnswered === 'set' ? (
                        <Text style={styles.confirm} translate={false} testID="first-use-reminder-set">
                            {fillTokens(translateUiString('Reminder set for {time}.'), { '{time}': morningTimeLabel })}
                        </Text>
                    ) : reminderAnswered === 'denied' ? (
                        <>
                            <Text style={styles.detail} testID="first-use-morning-detail">Notifications are off for Stash, so no reminder was set.</Text>
                            <Pressable ph-label="first-use.reminder-settings" onPress={onOpenSettings} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Open Settings">
                                <Text style={styles.quietText}>Open Settings</Text>
                            </Pressable>
                        </>
                    ) : reminderAsk === 'settings' ? (
                        <>
                            <Text style={styles.detail} testID="first-use-morning-detail">Want a reminder? Notifications are off for Stash. Turn them on in Settings first.</Text>
                            <View style={styles.row}>
                                <Pressable ph-label="first-use.reminder-settings" onPress={onOpenSettings} style={styles.outlined} accessibilityRole="button" accessibilityLabel="Open Settings">
                                    <Text style={styles.outlinedText}>Open Settings</Text>
                                </Pressable>
                                <Pressable ph-label="first-use.reminder-not-now" onPress={onReminderNotNow} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Not now" testID="first-use-reminder-not-now">
                                    <Text style={styles.quietText}>Not now</Text>
                                </Pressable>
                            </View>
                        </>
                    ) : (
                        <>
                            <Text style={styles.detail} translate={false} testID="first-use-morning-detail">
                                {fillTokens(translateUiString('Get a reminder at {time} to update your balance, so your number stays true.'), { '{time}': morningTimeLabel })}
                            </Text>
                            <View style={styles.row}>
                                {/* Outlined, not filled: the reminder is an offer, not the task. */}
                                <Pressable ph-label="first-use.reminder" onPress={onSetReminder} disabled={reminderBusy} style={[styles.outlined, reminderBusy && styles.busy]} accessibilityRole="button" accessibilityLabel={reminderBusy ? 'Setting your reminder…' : 'Set reminder'} accessibilityState={{ busy: reminderBusy }} testID="first-use-reminder">
                                    <Text style={styles.outlinedText}>{reminderBusy ? 'Setting your reminder…' : 'Set reminder'}</Text>
                                </Pressable>
                                <Pressable ph-label="first-use.reminder-not-now" onPress={onReminderNotNow} disabled={reminderBusy} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Not now" testID="first-use-reminder-not-now">
                                    <Text style={styles.quietText}>Not now</Text>
                                </Pressable>
                            </View>
                        </>
                    )}
                </>
            ) : null}

            {mode === 'done' && action ? (
                <>
                    {aha ? <AhaLine from={aha.from} to={aha.to} /> : null}
                    {/* The number line says what changed; the sentence stays for history that did not move it. */}
                    {!aha || action.alreadyCounted > 0 ? <Text style={styles.detail} translate={false}>{actionLine(action)}</Text> : null}
                    {reminderAnswered === 'set' ? (
                        <Text style={styles.confirm} translate={false} testID="first-use-reminder-set">
                            {reminderTimeLabel
                                ? fillTokens(translateUiString('Reminder set for {time}.'), { '{time}': reminderTimeLabel })
                                : translateUiString('Reminder set.')}
                        </Text>
                    ) : reminderAnswered === 'denied' ? (
                        <>
                            <Text style={styles.detail}>Notifications are off for Stash, so no reminder was set.</Text>
                            <Pressable ph-label="first-use.reminder-settings" onPress={onOpenSettings} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Open Settings">
                                <Text style={styles.quietText}>Open Settings</Text>
                            </Pressable>
                        </>
                    ) : reminderAsk === 'ask' ? (
                        <View style={styles.ask}>
                            <Text style={styles.askText}>Want a reminder to check your money?</Text>
                            <View style={styles.row}>
                                <Pressable ph-label="first-use.reminder" onPress={onSetReminder} style={styles.outlined} accessibilityRole="button" accessibilityLabel="Set a reminder" testID="first-use-reminder">
                                    <Text style={styles.outlinedText}>Set a reminder</Text>
                                </Pressable>
                                <Pressable ph-label="first-use.reminder-not-now" onPress={onReminderNotNow} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Not now" testID="first-use-reminder-not-now">
                                    <Text style={styles.quietText}>Not now</Text>
                                </Pressable>
                            </View>
                        </View>
                    ) : reminderAsk === 'settings' ? (
                        <View style={styles.ask}>
                            <Text style={styles.askText}>Want a reminder? Notifications are off for Stash. Turn them on in Settings first.</Text>
                            <View style={styles.row}>
                                <Pressable ph-label="first-use.reminder-settings" onPress={onOpenSettings} style={styles.outlined} accessibilityRole="button" accessibilityLabel="Open Settings">
                                    <Text style={styles.outlinedText}>Open Settings</Text>
                                </Pressable>
                                <Pressable ph-label="first-use.reminder-not-now" onPress={onReminderNotNow} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Not now">
                                    <Text style={styles.quietText}>Not now</Text>
                                </Pressable>
                            </View>
                        </View>
                    ) : null}
                </>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    card: { marginBottom: 20, padding: 20, borderRadius: 20, backgroundColor: QUIET.surface, gap: 8 },
    footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
    scansLeft: { color: QUIET.muted, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium' },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    titleCol: { flex: 1, gap: 4 },
    savedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    saved: { color: QUIET.accentText, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold' },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    titleText: { flexShrink: 1 },
    title: { color: QUIET.text, fontSize: 19, lineHeight: 25, fontFamily: 'Inter_700Bold' },
    aha: { color: QUIET.muted, fontSize: 15, lineHeight: 22, fontFamily: 'Inter_500Medium' },
    ahaFrom: { color: QUIET.muted, fontFamily: moneyFont, fontSize: 17, lineHeight: 24 },
    ahaTo: { color: QUIET.text, fontFamily: moneyFont, fontSize: 17, lineHeight: 24 },
    dismiss: { width: 44, height: 44, marginTop: -12, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    detail: { color: QUIET.muted, fontSize: 15, lineHeight: 22, fontFamily: 'Inter_400Regular' },
    meta: { color: QUIET.accentText, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium' },
    confirm: { color: QUIET.accentText, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    primary: {
        marginTop: 4, minHeight: 52, borderRadius: 14, backgroundColor: QUIET.accent,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18,
    },
    primaryText: { color: '#04140E', fontSize: 16, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    outlined: {
        minHeight: 44, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, borderColor: QUIET.accent,
        alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start',
    },
    outlinedText: { color: QUIET.accentText, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    quiet: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
    // The flow's quiet link (green, no underline): the same words and weight as the sign-up screens' links.
    quietText: { color: QUIET.accentText, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_600SemiBold' },
    busy: { opacity: 0.6 },
    ask: { marginTop: 6, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(148,163,184,0.2)', paddingTop: 10 },
    askText: { color: QUIET.text, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
});

export default FirstMoneyActionCard;
