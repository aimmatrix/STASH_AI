// components/CatchUpSheet.tsx
//
// The one daily catch-up sheet (logging habit plan, docs/strategy/logging-habit-plan-2026-11-03.md,
// sections 2 and 3). "Anything to add from today?", the date visible, ONE filled button
// ("Scan a screenshot") and quiet text actions under it: Type a spend, Nothing today (or, when
// spending is already logged for the date, All spending added) and Update balance.
//
// Presentational + the check-in writes. Where each action goes is the host's call (Home): the
// scanner route, the one Quick Expense form and the balance check-in are all the existing flows,
// never rebuilt here. The sheet closes before any of them opens, so two overlays never stack.
//
// Rules this file keeps:
//  - Flag off (isLoggingCatchUpEnabled) renders nothing at all.
//  - Nothing today is offered only when no real spending is logged for that date; with spending it
//    reads All spending added (an explicit confirmation that records `up_to_date`, never a zero
//    claim). The scope sits beside it: "No spending today in Stash's tracked accounts and cash".
//  - Offline: scanning needs internet, so Type a spend becomes the filled button. Nothing today
//    still works (saved on this phone, will sync) and says so.
//  - Completed is factual ("No spending today, noted"), with Undo and Add more as quiet actions.
//    No reminder, rating or paywall step. A failed write is an inline error, never a success.
//  - Presents through ScreenOverlay (never a transparent Modal): see components/ScreenOverlay.tsx.
//  - Analytics are enums only and can never block a save (safeEmit).

import { Check, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';
import { accent, border, control, radius, surface, text } from '../constants/designTokens';
import { Analytics } from '../lib/analytics';
import { safeEmit } from '../lib/analyticsPolicy';
import { catchUpEnabled, recordCatchUp, undoCatchUp } from '../lib/catchUp';
import type { CatchUpEntry } from '../lib/catchUpEvents';
import type { CheckInKind } from '../lib/checkIns';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { useUiLanguage } from '../lib/i18n/useUiLanguage';
import { localDayKey } from '../lib/firstDaysGate';
import { formatWeekdayDayMonth } from '../lib/plan/planMath';

/** What the sheet shows once something is recorded (or already was today). */
export interface CatchUpCompletion {
    kind: Exclude<CheckInKind, 'balance_checked'>;
    /** Only for expense_saved: how many expenses were saved that day. */
    count?: number;
    /** Set when this sheet can take it back (no_spend / up_to_date). */
    opId?: string;
    sync: 'local' | 'synced';
}

export interface CatchUpSheetProps {
    visible: boolean;
    userId: string | null | undefined;
    /** Local 'YYYY-MM-DD' the catch-up is about. */
    day: string;
    entry: CatchUpEntry;
    /** A real spend is already logged for `day`. */
    hasSpending: boolean;
    /** False until Home's spending data has loaded: Nothing today waits rather than guess. */
    spendingKnown?: boolean;
    isOnline: boolean;
    /** Open on the completed state (a late reminder tap after the catch-up was already done). */
    initialCompletion?: CatchUpCompletion | null;
    /** This day's recorded "Nothing today" / "All spending added". Choosing it again shows that fact (with its Undo) instead of writing a second. */
    declared?: CatchUpCompletion | null;
    onClose: () => void;
    /** The existing scanner route. The host closes the sheet first. */
    onScan: () => void;
    /** The one Quick Expense form. */
    onTypeSpend: () => void;
    /** The existing balance check-in. */
    onUpdateBalance: () => void;
}

type Phase = 'default' | 'saving' | 'done' | 'undoing';

/** The factual line for a completed catch-up. Exported for tests. */
export function completionTitle(completion: CatchUpCompletion, isToday: boolean): string {
    switch (completion.kind) {
        case 'no_spend':
            return translateUiString(isToday ? 'No spending today, noted' : 'No spending that day, noted');
        case 'up_to_date':
            return translateUiString('All spending added, noted');
        case 'expense_saved': {
            const n = completion.count ?? 1;
            return fillTokens(
                translateUiString(n === 1 ? '{count} expense saved' : '{count} expenses saved'),
                { '{count}': String(n) },
            );
        }
        case 'scan_reviewed':
            return translateUiString('Screenshot reviewed');
        case 'import_reviewed':
            return translateUiString('Statement reviewed');
    }
}

export function CatchUpSheet({
    visible,
    userId,
    day,
    entry,
    hasSpending,
    spendingKnown = true,
    isOnline,
    initialCompletion = null,
    declared = null,
    onClose,
    onScan,
    onTypeSpend,
    onUpdateBalance,
}: CatchUpSheetProps) {
    const enabled = catchUpEnabled();
    const language = useUiLanguage();
    const insets = useScreenOverlaySafeInsets();
    const [phase, setPhase] = useState<Phase>(initialCompletion ? 'done' : 'default');
    const [completion, setCompletion] = useState<CatchUpCompletion | null>(initialCompletion);
    const [failed, setFailed] = useState(false);
    // Claimed synchronously so a double tap can never write two facts or undo twice.
    const busy = useRef(false);

    // Each opening starts fresh: the completed state it was opened on, or the default.
    const wasVisible = useRef(false);
    useEffect(() => {
        if (visible && !wasVisible.current) {
            busy.current = false;
            setFailed(false);
            setCompletion(initialCompletion);
            setPhase(initialCompletion ? 'done' : 'default');
            if (enabled) safeEmit(() => Analytics.catchUpShown({ entry }));
        }
        wasVisible.current = visible;
    }, [visible, initialCompletion, enabled, entry]);

    const select = useCallback((method: 'scan' | 'type' | 'nothing_today' | 'all_added' | 'balance') => {
        safeEmit(() => Analytics.catchUpMethodSelected({ method }));
    }, []);

    const handleScan = useCallback(() => { select('scan'); onClose(); onScan(); }, [select, onClose, onScan]);
    const handleType = useCallback(() => { select('type'); onClose(); onTypeSpend(); }, [select, onClose, onTypeSpend]);
    const handleBalance = useCallback(() => { select('balance'); onClose(); onUpdateBalance(); }, [select, onClose, onUpdateBalance]);

    const today = localDayKey(new Date());
    const isToday = day === today;

    const record = useCallback(async (kind: 'no_spend' | 'up_to_date') => {
        if (busy.current || !userId) return;
        select(kind === 'no_spend' ? 'nothing_today' : 'all_added');
        // Already recorded for this day: show it (so Undo takes back the real one), never a second.
        if (declared && declared.kind === kind) {
            setFailed(false);
            setCompletion(declared);
            setPhase('done');
            return;
        }
        busy.current = true;
        setFailed(false);
        setPhase('saving');
        const fact = await recordCatchUp({ userId, kind, targetDay: kind === 'no_spend' ? day : null });
        busy.current = false;
        if (!fact) {
            setFailed(true);
            setPhase('default');
            return;
        }
        safeEmit(() => Analytics.catchUpCompleted({ kind, sync: fact.syncState }));
        setCompletion({ kind, opId: fact.opId, sync: fact.syncState });
        setPhase('done');
    }, [userId, day, select, declared]);

    const undo = useCallback(async () => {
        if (busy.current || !userId || !completion?.opId) return;
        busy.current = true;
        setPhase('undoing');
        const undone = await undoCatchUp(userId, completion.opId, completion.kind);
        busy.current = false;
        if (!undone) {
            // The local undo is the first write and cannot normally fail; if it did, the fact stands.
            setPhase('done');
            return;
        }
        const undoneKind = completion.kind === 'up_to_date' ? 'up_to_date' : 'no_spend';
        safeEmit(() => Analytics.catchUpUndone({ kind: undoneKind }));
        setCompletion(null);
        setPhase('default');
    }, [userId, completion]);

    const addMore = useCallback(() => { setCompletion(null); setFailed(false); setPhase('default'); }, []);

    if (!enabled) return null;

    const dateLabel = formatWeekdayDayMonth(day, language);
    const title = isToday
        ? translateUiString('Anything to add from today?')
        : fillTokens(translateUiString('Anything to add from {date}?'), { '{date}': dateLabel });
    const saving = phase === 'saving';
    const noSpendOffered = !hasSpending;
    const zeroLabel = translateUiString(isToday ? 'Nothing today' : 'Nothing that day');
    const scopeText = isToday
        ? translateUiString("No spending today in Stash's tracked accounts and cash")
        : fillTokens(translateUiString("No spending on {date} in Stash's tracked accounts and cash"), { '{date}': dateLabel });
    const zeroDisabled = saving || !spendingKnown;

    const primaryScan = isOnline;

    return (
        <ScreenOverlay visible={visible} animationType="slide" onRequestClose={onClose} testID="catch-up-overlay">
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                // VoiceOver leaves through the overlay's escape gesture; a second "Close" node would only collide with the button.
                accessible={false}
                testID="catch-up-backdrop"
            />
            <View style={styles.anchor} pointerEvents="box-none">
                <View style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]} testID="catch-up-sheet">
                    <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                        {phase === 'done' || phase === 'undoing' ? (
                            completion ? (
                                <>
                                    <View style={styles.doneRow}>
                                        <View style={styles.doneIcon}>
                                            <Check size={18} color={accent.light} strokeWidth={2.6} />
                                        </View>
                                        <Text
                                            style={styles.doneTitle}
                                            translate={false}
                                            accessibilityRole="header"
                                            testID="catch-up-done-title"
                                        >
                                            {completionTitle(completion, isToday)}
                                        </Text>
                                    </View>
                                    {completion.sync === 'local' ? (
                                        <Text style={styles.doneNote} testID="catch-up-sync-note">Saved on this phone, will sync</Text>
                                    ) : null}
                                    <Pressable
                                        style={styles.primary}
                                        onPress={onClose}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Close')}
                                        testID="catch-up-close"
                                    >
                                        <Text style={styles.primaryText}>Close</Text>
                                    </Pressable>
                                    <View style={styles.doneActions}>
                                        {completion.opId ? (
                                            <Pressable
                                                style={styles.link}
                                                onPress={() => void undo()}
                                                disabled={phase === 'undoing'}
                                                accessibilityRole="button"
                                                accessibilityLabel={translateUiString('Undo')}
                                                accessibilityState={{ disabled: phase === 'undoing', busy: phase === 'undoing' }}
                                                testID="catch-up-undo"
                                            >
                                                <Text style={styles.linkText}>Undo</Text>
                                            </Pressable>
                                        ) : null}
                                        <Pressable
                                            style={styles.link}
                                            onPress={addMore}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Add more')}
                                            testID="catch-up-add-more"
                                        >
                                            <Text style={styles.linkText}>Add more</Text>
                                        </Pressable>
                                    </View>
                                </>
                            ) : null
                        ) : (
                            <>
                                <View style={styles.titleRow}>
                                    <Text style={styles.title} translate={false} accessibilityRole="header" testID="catch-up-title">{title}</Text>
                                    <Pressable
                                        style={styles.closeIcon}
                                        onPress={onClose}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Close')}
                                        testID="catch-up-close-x"
                                    >
                                        <X size={20} color={text.secondary} strokeWidth={2.2} />
                                    </Pressable>
                                </View>
                                <Text style={styles.date} translate={false} testID="catch-up-date">{dateLabel}</Text>

                                {primaryScan ? (
                                    <Pressable
                                        style={[styles.primary, saving && styles.disabled]}
                                        onPress={handleScan}
                                        disabled={saving}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Scan a screenshot')}
                                        accessibilityHint={translateUiString('Scan screenshots of your bank app’s transactions')}
                                        accessibilityState={{ disabled: saving }}
                                        testID="catch-up-scan"
                                    >
                                        <Text style={styles.primaryText}>Scan a screenshot</Text>
                                    </Pressable>
                                ) : (
                                    <>
                                        <Pressable
                                            style={[styles.primary, saving && styles.disabled]}
                                            onPress={handleType}
                                            disabled={saving}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Type a spend')}
                                            accessibilityState={{ disabled: saving }}
                                            testID="catch-up-type"
                                        >
                                            <Text style={styles.primaryText}>Type a spend</Text>
                                        </Pressable>
                                        <Text style={styles.note} testID="catch-up-offline-note">Scanning needs internet.</Text>
                                    </>
                                )}

                                <View style={styles.links}>
                                    {primaryScan ? (
                                        <Pressable
                                            style={styles.link}
                                            onPress={handleType}
                                            disabled={saving}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Type a spend')}
                                            testID="catch-up-type"
                                        >
                                            <Text style={styles.linkText}>Type a spend</Text>
                                        </Pressable>
                                    ) : null}

                                    {noSpendOffered ? (
                                        <View>
                                            <Pressable
                                                style={[styles.link, zeroDisabled && styles.disabled]}
                                                onPress={() => void record('no_spend')}
                                                disabled={zeroDisabled}
                                                accessibilityRole="button"
                                                accessibilityLabel={zeroLabel}
                                                accessibilityHint={scopeText}
                                                accessibilityState={{ disabled: zeroDisabled, busy: saving }}
                                                testID="catch-up-nothing"
                                            >
                                                <Text style={styles.linkText} translate={false}>{zeroLabel}</Text>
                                            </Pressable>
                                            <Text style={styles.scope} translate={false} testID="catch-up-scope">{scopeText}</Text>
                                        </View>
                                    ) : (
                                        <Pressable
                                            style={[styles.link, saving && styles.disabled]}
                                            onPress={() => void record('up_to_date')}
                                            disabled={saving}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('All spending added')}
                                            accessibilityState={{ disabled: saving, busy: saving }}
                                            testID="catch-up-all-added"
                                        >
                                            <Text style={styles.linkText}>All spending added</Text>
                                        </Pressable>
                                    )}

                                    <Pressable
                                        style={styles.link}
                                        onPress={handleBalance}
                                        disabled={saving}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Update balance')}
                                        testID="catch-up-balance"
                                    >
                                        <Text style={styles.linkText}>Update balance</Text>
                                    </Pressable>
                                </View>

                                {failed ? (
                                    <Text style={styles.error} accessibilityRole="alert" testID="catch-up-error">
                                        Couldn’t save that. Check your connection and try again.
                                    </Text>
                                ) : null}
                            </>
                        )}
                    </ScrollView>
                </View>
            </View>
        </ScreenOverlay>
    );
}

export default CatchUpSheet;

const styles = StyleSheet.create({
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,5,10,0.72)' },
    anchor: { flex: 1, justifyContent: 'flex-end' },
    sheet: {
        maxHeight: '90%',
        paddingTop: 24,
        paddingHorizontal: 20,
        borderTopLeftRadius: radius.panel,
        borderTopRightRadius: radius.panel,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: border.hairline,
        backgroundColor: surface.card,
    },
    titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    closeIcon: { width: 32, height: 32, marginTop: -2, alignItems: 'center', justifyContent: 'center' },
    title: { flex: 1, color: text.primary, fontSize: 22, lineHeight: 28, fontFamily: 'Inter_700Bold' },
    date: { marginTop: 4, marginBottom: 20, color: text.secondary, fontSize: 15, lineHeight: 21, fontFamily: 'Inter_400Regular' },
    primary: {
        minHeight: control.height,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.base,
    },
    primaryText: { color: accent.onAccent, fontSize: 16, lineHeight: 22, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    disabled: { opacity: 0.5 },
    links: { marginTop: 8 },
    link: { minHeight: 48, justifyContent: 'center', paddingVertical: 8 },
    linkText: { color: accent.light, fontSize: 16, lineHeight: 22, fontFamily: 'Inter_500Medium' },
    scope: { marginTop: -4, marginBottom: 8, color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
    note: { marginTop: 8, color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
    doneNote: { marginTop: 4, marginBottom: 16, color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
    error: { marginTop: 8, color: '#F87171', fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
    doneIcon: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.wash,
    },
    doneTitle: { flex: 1, color: text.primary, fontSize: 20, lineHeight: 26, fontFamily: 'Inter_700Bold' },
    doneActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 4 },
});
