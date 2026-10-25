// components/plan/FirstMoneyActionCard.tsx
//
// Home's vNext first-use task (hooks/useFirstUse.ts; brief S6–S8). One card,
// one job at a time:
//   scan            "Scan bank screenshot" is the one filled button on Home
//                   while it shows (Home does not draw its floating Add expense
//                   button while ANY mode shows: every mode carries its own way to
//                   add spending); entering an expense by hand is a quiet link.
//   checking        scan access is still being read: say so, promise nothing.
//   manual_offline  scanning needs internet; Add expense (filled, below) leads.
//   manual_no_scans no scans left: Enter an expense, and a quiet way to see
//                   scan access before choosing any screenshots.
//   done            only what is still open, read once (owner, 25 Oct: the
//                   "1 expense saved" card stayed on Home for days). The "logged"
//                   toast and the ring already say the expense counted, so the
//                   title is the one question: "How did you hear about Stash?"
//                   (chips outlined, a quiet Skip), then, with no reminder yet,
//                   whether they want one. Its answer's confirmation is the title
//                   until the next visit. A scan whose rows were already in the
//                   balance keeps its one sentence. Shown on one visit only
//                   (hooks/useFirstUse `markDoneShown`). The last row is the quiet
//                   link "Add an expense".
//   morning         the one card that follows a task nobody did (hidden, or a
//                   day gone by): a morning reminder at a time you can see. It
//                   OFFERS ("Get a reminder at 8:00 am...") and only says the
//                   reminder exists once it does; with notifications off it
//                   explains Settings instead of promising anything. The last row
//                   is the quiet link "Add an expense".
// Home draws the card directly under the daily number (PlanHomeRow's beforeRow slot), above
// "Improve your plan" and the Wallet row, so on a small phone its title and button are on
// screen on arrival. While it shows, in any mode, Home does not draw its floating Add expense
// button: the button used to sit on the done state's source chips and, on a small phone, on the
// morning card's buttons, so every mode has its own expense entry (a button or the quiet
// "Add an expense" link, all calling onManual) and lib/plan/firstUseCard.ts keeps the list.
// "Plan saved." heads the card once, on the first visit after onboarding, with
// the journey's drawn check, and only until there is a first action. No haptic here: the Save screen, the
// scanner and the log sheet already buzz at the moment of the outcome, and a
// second buzz on Home would double it.

import { X } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { FirstAction, ReminderAnswer } from '../../lib/plan/firstUse';
import { ACQUISITION_OPTIONS, type AcquisitionSource } from '../../lib/plan/firstUseSource';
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
    /** "8:00 am": the morning card's visible time. */
    morningTimeLabel?: string;
    /** A reminder is being scheduled: the button says so and waits. */
    reminderBusy?: boolean;
    /** "How did you hear about Stash?": draw the one-time row (done state only). */
    sourceAsk?: boolean;
    onSource?: (source: AcquisitionSource) => void;
    onSourceSkip?: () => void;
    /** The done card has been drawn: it is read once and gone on the next visit (hooks/useFirstUse). */
    onDoneShown?: () => void;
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

export function FirstMoneyActionCard({
    mode, savedNotice, action, freeScansLabel, reminderAsk, reminderAnswered, reminderTimeLabel,
    morningTimeLabel = '', reminderBusy = false, sourceAsk = false, onSource, onSourceSkip, onDoneShown,
    onScan, onManual, onSeeScanAccess, onSetReminder, onReminderNotNow, onOpenSettings, onDismiss,
}: FirstMoneyActionCardProps) {
    const done = mode === 'done' && action !== null;
    // Once a first action exists its row is the success; "Plan saved." only shows before any action.
    const showSaved = savedNotice && action === null;
    // The done card only asks (owner, 25 Oct: a card that only confirms is space wasted once read). The
    // toast and the ring already said the expense was saved, so its title is the one open question:
    // where they heard about Stash, then whether they want a reminder, then the answer's confirmation.
    const doneAsk = !done ? null
        : sourceAsk && onSource ? 'source'
            : reminderAnswered ? null
                : reminderAsk === 'ask' ? 'reminder'
                    : reminderAsk === 'settings' ? 'settings' : null;
    const showDone = done;
    useEffect(() => {
        if (showDone) onDoneShown?.();
    }, [showDone, onDoneShown]);
    const title = done
        ? doneAsk === 'source' ? translateUiString('How did you hear about Stash?')
            : doneAsk === 'reminder' ? translateUiString('Want a reminder to check your money?')
                : doneAsk === 'settings' ? translateUiString('Want a reminder? Notifications are off for Stash. Turn them on in Settings first.')
                    : reminderAnswered === 'set'
                        ? (reminderTimeLabel ? fillTokens(translateUiString('Reminder set for {time}.'), { '{time}': reminderTimeLabel }) : translateUiString('Reminder set.'))
                        : reminderAnswered === 'denied' ? translateUiString('Notifications are off for Stash, so no reminder was set.')
                            : actionLine(action)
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
                        <Text style={[done ? styles.askTitle : styles.title, styles.titleText]} translate={false} accessibilityRole="header"
                            testID={!done ? undefined : doneAsk === null && reminderAnswered === 'set' ? 'first-use-reminder-set' : 'first-use-done-title'}>{title}</Text>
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
                    {/* History a scan found already in the balance did not move the number: the one case that needs a sentence. */}
                    {doneAsk !== null && action.kind === 'scan' && action.alreadyCounted > 0
                        ? <Text style={styles.detail} translate={false}>{actionLine(action)}</Text> : null}
                    {/* One skippable question, once (lib/plan/firstUseSource.ts). The chips are outlined: the card has no filled button here. */}
                    {doneAsk === 'source' && onSource ? (
                        <View style={styles.ask} testID="first-use-source">
                            <View style={styles.chips} testID="first-use-source-chips">
                                {ACQUISITION_OPTIONS.map(({ source, label }) => (
                                    <Pressable
                                        key={source}
                                        ph-label={`first-use.source-${source}`}
                                        onPress={() => onSource(source)}
                                        style={styles.chip}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString(label)}
                                        testID={`first-use-source-${source}`}
                                    >
                                        <Text style={styles.chipText} translate={false}>{translateUiString(label)}</Text>
                                    </Pressable>
                                ))}
                                {onSourceSkip ? (
                                    <Pressable ph-label="first-use.source-skip" onPress={onSourceSkip} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Skip" testID="first-use-source-skip">
                                        <Text style={styles.quietText}>Skip</Text>
                                    </Pressable>
                                ) : null}
                            </View>
                        </View>
                    ) : null}
                    {doneAsk === null && reminderAnswered === 'denied' ? (
                        <Pressable ph-label="first-use.reminder-settings" onPress={onOpenSettings} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Open Settings">
                            <Text style={styles.quietText}>Open Settings</Text>
                        </Pressable>
                    ) : doneAsk === 'reminder' ? (
                        <View style={styles.ask}>
                            <View style={styles.row}>
                                <Pressable ph-label="first-use.reminder" onPress={onSetReminder} style={styles.outlined} accessibilityRole="button" accessibilityLabel="Set a reminder" testID="first-use-reminder">
                                    <Text style={styles.outlinedText}>Set a reminder</Text>
                                </Pressable>
                                <Pressable ph-label="first-use.reminder-not-now" onPress={onReminderNotNow} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Not now" testID="first-use-reminder-not-now">
                                    <Text style={styles.quietText}>Not now</Text>
                                </Pressable>
                            </View>
                        </View>
                    ) : doneAsk === 'settings' ? (
                        <View style={styles.ask}>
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

            {/* The morning and done states are not tasks, so they carry no expense button of their own: this quiet
                last row is their way to add spending (Home's floating button is not drawn over any mode). Same form
                as "Enter an expense instead", same 44pt target. */}
            {mode === 'morning' || mode === 'done' ? (
                <Pressable ph-label="first-use.manual" onPress={onManual} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Add an expense" testID="first-use-manual">
                    <Text style={styles.quietText}>Add an expense</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    // Directly under the number (between its qualifier and "Improve your plan"): a little air above, a little less below.
    card: { marginTop: 10, marginBottom: 12, padding: 20, borderRadius: 20, backgroundColor: QUIET.surface, gap: 8 },
    footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
    scansLeft: { color: QUIET.muted, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium' },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    titleCol: { flex: 1, gap: 4 },
    savedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    saved: { color: QUIET.accentText, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_600SemiBold' },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    titleText: { flexShrink: 1 },
    title: { color: QUIET.text, fontSize: 19, lineHeight: 25, fontFamily: 'Inter_700Bold' },
    // The done card's title is its one question, set as a question rather than a headline.
    askTitle: { color: QUIET.text, fontSize: 16, lineHeight: 22, fontFamily: 'Inter_600SemiBold' },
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
    ask: { marginTop: 2, gap: 8 },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    // An outlined chip, never filled: the card keeps one filled button rule. 44pt tall, a real button.
    chip: {
        minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: QUIET.accent,
        alignItems: 'center', justifyContent: 'center',
    },
    chipText: { color: QUIET.accentText, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_600SemiBold' },
});

export default FirstMoneyActionCard;
