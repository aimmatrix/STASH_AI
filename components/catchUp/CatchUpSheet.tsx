// components/catchUp/CatchUpSheet.tsx
//
// The catch-up sheet (logging brief §3): ONE primary action per state, quiet
// alternatives under it. It launches the EXISTING flows and never re-implements them:
// the screenshot scanner (/scan-expenses), Quick Expense, the balance check-in and the
// statement import. What each state shows is decided by lib/catchUpJourney.ts; this
// file draws it and wires the buttons.
//
// Built on PlanSheet (ScreenOverlay), never a transparent Modal, as a direct child of
// Home's root, outside its ScrollView. Disclosures hide collapsed children from
// accessibility. Large text wraps; quiet actions are 44pt+ tall; RTL mirrors chevrons.
//
// Flag off: renders nothing and creates no hooks.

import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { text as textToken } from '../../constants/designTokens';
import { isRtlLanguage } from '../../constants/i18n/languages';
import { useNetwork } from '../../context/NetworkContext';
import { useCatchUpHomeSnapshot } from '../../hooks/useCatchUpHome';
import { isNoSpendOfferable } from '../../lib/catchUp';
import { clearCatchUpDraft } from '../../lib/catchUpDraft';
import { spendDayKeys, type FreshnessRow } from '../../lib/catchUpFreshness';
import {
    CATCHUP_COPY,
    deriveSheetView,
    type CatchUpActionId,
    type CatchUpSheetView,
} from '../../lib/catchUpJourney';
import { undoScanBatchRows } from '../../lib/catchUpBatchUndo';
import {
    beginCatchUpMethod,
    closeCatchUpSession,
    patchCatchUpOutcome,
    setCatchUpOutcome,
    startNextRound,
    type CatchUpMethod,
} from '../../lib/catchUpSession';
import { isCatchUpPilotEnabled } from '../../lib/featureFlags';
import { trackCatchUpComplete, trackCatchUpMethod, trackCatchUpShown, trackCatchUpSummaryViewed, trackCatchUpUndo } from '../../lib/catchUpTelemetry';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { Disclosure } from '../ui/Disclosure';
import { PlanButton } from '../onboarding/plan/ui/PlanFooter';
import { PlanSheet } from '../onboarding/plan/ui/PlanSheet';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

export interface CatchUpScanAccess {
    loading: boolean;
    canScan: boolean;
    freeLeft: number | null;
    isPro: boolean;
    pilotMember: boolean;
}

export interface CatchUpSheetProps {
    /** Home's recent feed: tells the sheet whether anything is already logged today. */
    rows: readonly FreshnessRow[];
    scanAccess: CatchUpScanAccess;
    /** Nothing else owns a new person's attention (no first-session prompt, not in quiet days). */
    reminderAllowed: boolean;
    /** The existing money summary, or null/'updating' when it cannot be drawn now. */
    summary: { label: string; amount: string } | 'updating' | null;
    /** Home's own Add expense (Quick Expense, with its Add money switch). */
    onTypeSpend: () => void;
    /** The existing balance check-in. Stays separate from catch-up. */
    onUpdateBalance: () => void;
    /** The existing statement import. */
    onImportStatement: () => void;
    /** Opens the existing reminder choice sheet. */
    onSetReminder: () => void;
}

export function CatchUpSheet(props: CatchUpSheetProps) {
    if (!isCatchUpPilotEnabled()) return null;
    return <Sheet {...props} />;
}

/** The same words the logged toast uses when its Undo fails (already translated). */
const BATCH_UNDO_FAILED = 'Could not undo that. Open Activity to remove it.';

const METHOD_FOR: Partial<Record<CatchUpActionId, CatchUpMethod>> = {
    scan: 'scan',
    resume: 'scan',
    review_remaining: 'scan',
    type: 'type',
    statement: 'statement',
    balance: 'balance',
};

function Sheet({ rows, scanAccess, reminderAllowed, summary, onTypeSpend, onUpdateBalance, onImportStatement, onSetReminder }: CatchUpSheetProps) {
    const router = useRouter();
    const { isOnline, pendingCount: queuedExpenses } = useNetwork();
    const home = useCatchUpHomeSnapshot();
    const [saving, setSaving] = useState(false);
    const [writeFailed, setWriteFailed] = useState(false);
    const [undoing, setUndoing] = useState(false);
    const busy = useRef(false);

    const userId = home?.userId ?? null;
    const session = home?.session ?? null;
    const status = home?.status;
    const todayKey = home?.todayKey ?? '';
    const open = !!session?.open && !!status?.enabled;

    // A fresh opening starts clean: no stale failure from the last visit.
    useEffect(() => {
        if (open) {
            setWriteFailed(false);
            setSaving(false);
        }
    }, [open, session?.operationId]);

    const known = useMemo(() => new Set(spendDayKeys(rows)), [rows]);

    const outcome = useMemo(() => {
        const o = session?.outcome;
        if (!o) return null;
        // Still "on this phone" only while something is genuinely still waiting to send.
        const expensesWaiting = o.queuedRows > 0 && queuedExpenses > 0;
        const factWaiting = !o.factSynced && !o.factFailed && (status?.pendingCount ?? 0) > 0;
        return { ...o, queuedRows: expensesWaiting ? o.queuedRows : 0, factSynced: o.factSynced || !factWaiting };
    }, [session?.outcome, queuedExpenses, status?.pendingCount]);

    const view: CatchUpSheetView = deriveSheetView({
        online: isOnline,
        scan: scanAccess.loading ? 'checking' : scanAccess.canScan ? 'allowed' : 'restricted',
        restrictedReason: scanAccess.freeLeft === 0 && !scanAccess.isPro && !scanAccess.pilotMember ? 'used' : 'unavailable',
        draftCount: home?.draftCount ?? 0,
        creditedDayCount: status?.creditedDayCount ?? 0,
        daysSinceLastCredit: home?.daysSinceLastCredit ?? null,
        noSpendOfferable: !!todayKey && isNoSpendOfferable(todayKey, known),
        spendKnownToday: !!todayKey && known.has(todayKey),
        today: status?.today ?? { status: 'none' },
        saving,
        writeFailed,
        outcome,
        // The quiet reminder follows the FIRST success only, and only when Home says nothing else owns attention.
        reminderAllowed: reminderAllowed && (status?.creditedDayCount ?? 0) <= 1,
    });

    // Analytics: the offer is visible. One `catchUpId` per visit/round (lib/catchUpTelemetry.ts dedupes), so a state
    // change inside the same visit (saving, completed, partial) is not a second offer.
    const shownOperationId = open ? session?.operationId ?? null : null;
    const shownSurface = session?.surface;
    const shownHasDraft = (home?.draftCount ?? 0) > 0;
    useEffect(() => {
        if (shownOperationId && userId) trackCatchUpShown({ userId, operationId: shownOperationId, surface: shownSurface, hasDraft: shownHasDraft });
        // one call per opening or new round
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shownOperationId, userId]);

    // Analytics: the money summary is on screen straight after a completion (not while it is still "updating").
    const summaryOperationId = open && view.id === 'completed' && summary !== null && summary !== 'updating'
        ? outcome?.operationId ?? null
        : null;
    useEffect(() => {
        if (summaryOperationId) trackCatchUpSummaryViewed({ operationId: summaryOperationId, afterCompletion: true });
    }, [summaryOperationId]);

    const close = useCallback(() => {
        if (userId) closeCatchUpSession(userId);
    }, [userId]);

    const recordNoSpend = useCallback(async () => {
        if (!status || !userId || !session || busy.current) return;
        // Synchronous claim: a double tap runs this once; state alone is a tick too late.
        busy.current = true;
        setSaving(true);
        setWriteFailed(false);
        try {
            const result = await status.recordCatchUp({
                kind: 'no_spend',
                operationId: session.operationId,
                noSpendDate: todayKey,
                scope: { v: 1, all_tracked: true },
            });
            // Success is claimed only for a durable result (on this phone at least).
            if (result.ok) {
                trackCatchUpComplete({ userId, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: result.synced, operationId: result.operationId, duplicate: result.duplicate });
                setCatchUpOutcome(userId, {
                    kind: 'no_spend', savedRows: 0, queuedRows: 0, unresolvedRows: 0,
                    operationId: result.operationId, factSynced: result.synced, factFailed: false,
                    txnId: null, noSpendDate: todayKey, at: Date.now(),
                });
            } else {
                setWriteFailed(true);
            }
        } catch {
            setWriteFailed(true);
        } finally {
            busy.current = false;
            setSaving(false);
        }
    }, [status, userId, session, todayKey]);

    const undo = useCallback(async () => {
        if (!status || !userId || !outcome || undoing) return;
        setUndoing(true);
        try {
            // A scan batch: its rows go first, each through the existing delete (balance reversed per row). The
            // check-in is taken back only once every row is gone; a retry finds just the rows still there.
            const batch = outcome.txnExternalIds ?? null;
            if (batch && batch.length > 0) {
                const rowsUndone = await undoScanBatchRows(userId, batch);
                if (!rowsUndone.ok) {
                    if (rowsUndone.removed > 0) {
                        patchCatchUpOutcome(userId, { txnExternalIds: rowsUndone.remaining, savedRows: rowsUndone.remaining.length });
                    }
                    Alert.alert(translateUiString(BATCH_UNDO_FAILED));
                    return;
                }
            }
            const result = await status.undoCatchUp(outcome.operationId);
            if (result.ok) {
                trackCatchUpUndo({ operationId: outcome.operationId, kind: outcome.kind });
                startNextRound(userId);
            }
        } finally {
            setUndoing(false);
        }
    }, [status, userId, outcome, undoing]);

    const confirmDiscard = useCallback(() => {
        if (!userId) return;
        Alert.alert(
            translateUiString('Discard this review?'),
            translateUiString('Nothing has been saved. The unsaved expenses will be removed.'),
            [
                { text: translateUiString('Keep it'), style: 'cancel' },
                { text: translateUiString('Discard'), style: 'destructive', onPress: () => { void clearCatchUpDraft(userId); } },
            ],
        );
    }, [userId]);

    // A new scan would overwrite the saved review (the scanner keeps one), so it asks first. Typing a spend,
    // updating the balance or importing a statement leave the draft exactly where it is.
    const confirmReplaceDraft = useCallback((proceed: () => void) => {
        Alert.alert(
            translateUiString('Replace your unsaved review?'),
            translateUiString('Scanning something new will remove the expenses waiting to be saved.'),
            [
                { text: translateUiString('Keep it'), style: 'cancel' },
                { text: translateUiString('Replace'), style: 'destructive', onPress: proceed },
            ],
        );
    }, []);

    const act = useCallback((id: CatchUpActionId) => {
        if (!userId) return;
        const method = METHOD_FOR[id];
        // Analytics: a way to add spending was chosen ("Nothing today" included; a balance check is not one).
        const chosen = method ?? (id === 'no_spend' || id === 'retry' ? 'no_spend' : undefined);
        if (chosen && session) trackCatchUpMethod({ method: chosen, operationId: session.operationId });
        switch (id) {
            case 'scan': {
                const go = () => {
                    void clearCatchUpDraft(userId);
                    beginCatchUpMethod(userId, 'scan');
                    router.push('/scan-expenses?from=catchup' as never);
                };
                if ((home?.draftCount ?? 0) > 0) confirmReplaceDraft(go);
                else go();
                return;
            }
            case 'resume':
            case 'review_remaining':
                beginCatchUpMethod(userId, 'scan');
                router.push('/scan-expenses?from=catchup&resume=1' as never);
                return;
            case 'type':
                beginCatchUpMethod(userId, 'type');
                onTypeSpend();
                return;
            case 'balance':
                beginCatchUpMethod(userId, 'balance');
                onUpdateBalance();
                return;
            case 'statement':
                beginCatchUpMethod(userId, 'statement');
                onImportStatement();
                return;
            case 'no_spend':
            case 'retry':
                void recordNoSpend();
                return;
            case 'discard_draft':
                confirmDiscard();
                return;
            case 'undo':
                void undo();
                return;
            case 'add_more':
                startNextRound(userId);
                return;
            case 'set_reminder':
                close();
                onSetReminder();
                return;
            case 'close':
                close();
                return;
            default:
                if (method) beginCatchUpMethod(userId, method);
        }
    }, [userId, session, home?.draftCount, router, onTypeSpend, onUpdateBalance, onImportStatement, onSetReminder, recordNoSpend, confirmDiscard, confirmReplaceDraft, undo, close]);

    if (!home || !status?.enabled) return null;

    const lang = getActiveTranslationLanguage();
    const dateLabel = formatSheetDate(new Date(), lang, translateUiString('Today'));
    const tr = (source: string) => translateUiString(source);
    const title = outcomeTitle(view, outcome, tr);
    const body = view.body ? fillCount(tr(view.body), outcome, home.draftCount) : null;

    return (
        <PlanSheet visible={open} onClose={close} title={title}>
            <View style={styles.stack} testID={`catchup-sheet-${view.id}`}>
                {view.id === 'completed' || view.id === 'partial' ? null : (
                    <Text translate={false} style={styles.date}>{dateLabel}</Text>
                )}
                {body ? <Text translate={false} style={styles.body}>{body}</Text> : null}
                {view.note ? <Text translate={false} style={styles.note}>{tr(view.note)}</Text> : null}
                {view.id === 'completed' && summary ? (
                    <Text translate={false} style={styles.summary} testID="catchup-summary">
                        {summary === 'updating'
                            ? tr(CATCHUP_COPY.summaryUpdating)
                            : `${tr(summary.label)}  ${summary.amount}`}
                    </Text>
                ) : null}

                <PlanButton
                    title={view.primary.label}
                    onPress={() => act(view.primary.id)}
                    disabled={view.primary.disabled}
                    accessibilityLabel={tr(view.primary.label)}
                />

                <View style={styles.quietList}>
                    {view.secondary.map((id) => (
                        <QuietAction
                            key={id}
                            id={id}
                            noSpendNote={id === 'no_spend' ? tr(CATCHUP_COPY.noSpendScope) : null}
                            disabled={id === 'undo' && undoing}
                            onPress={() => act(id)}
                        />
                    ))}
                    {view.showAllSpendingAdded ? (
                        <Text translate={false} style={styles.allAdded} testID="catchup-all-spending-added">
                            {tr(CATCHUP_COPY.allSpendingAdded)}
                        </Text>
                    ) : null}
                </View>

                {view.showStatement ? (
                    <Disclosure title={tr(CATCHUP_COPY.statement)} summary={tr(CATCHUP_COPY.statementBody)}>
                        <PlanButton
                            title={CATCHUP_COPY.statementAction}
                            variant="grey"
                            onPress={() => act('statement')}
                        />
                    </Disclosure>
                ) : null}
            </View>
        </PlanSheet>
    );
}

/** The heading, with counts filled in (template literals never translate: fill a translated template). */
function outcomeTitle(
    view: CatchUpSheetView,
    outcome: { savedRows: number; unresolvedRows: number } | null,
    tr: (s: string) => string,
): string {
    const source = tr(view.title);
    if (!outcome) return source;
    return fillTokens(source, {
        '{count}': String(outcome.savedRows),
        '{saved}': String(outcome.savedRows),
        '{left}': String(outcome.unresolvedRows),
    });
}

function fillCount(source: string, outcome: { savedRows: number } | null, draftCount: number): string {
    return fillTokens(source, { '{count}': String(outcome ? outcome.savedRows : draftCount) });
}

/** "Today · Tue 4 Nov" in the app language. */
export function formatSheetDate(now: Date, lang: string, todayWord: string): string {
    let day = '';
    try {
        day = now.toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { weekday: 'short', day: 'numeric', month: 'short' });
    } catch {
        day = '';
    }
    return day ? `${todayWord} · ${day}` : todayWord;
}

const QUIET_LABEL: Partial<Record<CatchUpActionId, string>> = {
    scan: CATCHUP_COPY.scanNew,
    type: CATCHUP_COPY.type,
    no_spend: CATCHUP_COPY.noSpend,
    balance: CATCHUP_COPY.balance,
    discard_draft: CATCHUP_COPY.discard,
    undo: CATCHUP_COPY.undo,
    add_more: CATCHUP_COPY.addMore,
    set_reminder: CATCHUP_COPY.setReminder,
    close: CATCHUP_COPY.close,
};

/** Actions that open another place get a chevron; the rest are plain quiet text. */
const NAVIGATES = new Set<CatchUpActionId>(['scan', 'type', 'balance']);

function QuietAction({ id, noSpendNote, disabled, onPress }: {
    id: CatchUpActionId;
    noSpendNote: string | null;
    disabled?: boolean;
    onPress: () => void;
}) {
    const label = translateUiString(QUIET_LABEL[id] ?? id);
    const rtl = isRtlLanguage(getActiveTranslationLanguage());
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            style={styles.quiet}
            testID={`catchup-action-${id}`}
            accessibilityRole="button"
            accessibilityLabel={noSpendNote ? `${label}. ${noSpendNote}` : label}
            accessibilityState={{ disabled: !!disabled }}
        >
            <View style={styles.quietText}>
                <Text translate={false} style={id === 'discard_draft' ? styles.quietDanger : styles.quietLabel}>{label}</Text>
                {noSpendNote ? <Text translate={false} style={styles.quietNote}>{noSpendNote}</Text> : null}
            </View>
            {NAVIGATES.has(id) ? (
                <ChevronRight size={16} color={textToken.secondary} style={rtl ? styles.flip : undefined} />
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    stack: { gap: 14 },
    date: { color: textToken.secondary, fontSize: 13, lineHeight: 18 },
    body: { color: textToken.primary, fontSize: 15, lineHeight: 22 },
    note: { color: textToken.secondary, fontSize: 13, lineHeight: 19 },
    summary: { color: textToken.primary, fontSize: 15, lineHeight: 22, fontWeight: '600' },
    quietList: { gap: 2 },
    quiet: { minHeight: 48, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    quietText: { flexShrink: 1, gap: 2 },
    quietLabel: { color: textToken.primary, fontSize: 15, lineHeight: 21, fontWeight: '500' },
    quietDanger: { color: textToken.secondary, fontSize: 15, lineHeight: 21, fontWeight: '500' },
    quietNote: { color: textToken.secondary, fontSize: 12, lineHeight: 17 },
    allAdded: { color: textToken.secondary, fontSize: 13, lineHeight: 19, paddingVertical: 8 },
    flip: { transform: [{ scaleX: -1 }] },
});
