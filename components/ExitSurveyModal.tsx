// components/ExitSurveyModal.tsx
//
// Reusable "why are you leaving?" survey. A centred RN Modal (same family as
// RetentionPickerModal) presenting single-select reason chips and an optional
// free-text box for whichever reason is selected. Used by:
//   - app/customer-center.tsx       (trial / subscription cancellation)
//   - app/(tabs)/profile.tsx        (account deletion)
//
// The survey is always OPTIONAL — the primary action proceeds whether or not a
// reason is picked (a null reason is recorded as "skipped"). The dismiss action
// backs out of the destructive flow entirely.
//
// Optional second step (`resolveSaveStep`): after the reason is submitted, the
// caller-supplied resolver may return a SaveStepSpec — one card naming the fix
// for the stated problem (and, on the cancel path, possibly a free-extension
// offer). The modal only RENDERS the spec; routing, sign-out, support mail and
// the grant RPC all live in the caller's onSaveAction handler, so this
// component stays free of expo-router / Supabase imports. When the props are
// absent, behaviour is byte-identical to the original single-step survey.
// Deliberately a single <Modal> — presenting a second RN Modal while the first
// dismisses gets swallowed on iOS (see customer-center's runAfterInteractions
// comment), and in this flow "stuck, cannot cancel" is an App Review magnet.

import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import type { ExitSurveyReason } from '../lib/exitSurveyReasons';
import type { SaveStepSpec } from '../lib/retentionOffers';
import { translateUiString } from '../lib/i18n/translationStore';

export interface ExitSurveyResult {
  /** Stable reason id, or null when the user proceeded without choosing. */
  reasonId: string | null;
  reasonLabel: string | null;
  /** Optional free-text detail accompanying the selected reason. */
  detail?: string;
}

/** What the user did on the (optional) save step. Exactly one fires per view. */
export type ExitSurveySaveAction =
  | 'fix_tapped'      // took the suggested fix — caller closes + routes/acts
  | 'offer_accepted'  // took the extension offer — caller closes + grants
  | 'proceeded'       // continued to the destructive action anyway
  | 'dismissed';      // backed out of the whole flow (counts as saved)

interface ExitSurveyModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  reasons: readonly ExitSurveyReason[];
  /** Label for the proceed button (e.g. "Delete account", "Continue"). */
  primaryLabel: string;
  /** Render the proceed button in a destructive (red) style. */
  primaryDestructive?: boolean;
  /** Label for the back-out button. Defaults to "Cancel". */
  dismissLabel?: string;
  /** Proceed with the destructive action, carrying the (optional) reason. */
  onSubmit: (result: ExitSurveyResult) => void;
  /** Back out of the destructive action entirely. */
  onDismiss: () => void;
  /**
   * Fired exactly once, when the reason step is submitted — BEFORE any save
   * step. The place to record the exit survey, so the churn reason is captured
   * whether the user then proceeds, takes the fix, or stays.
   */
  onReasonSubmitted?: (result: ExitSurveyResult) => void;
  /**
   * Optional save step. Called with the reason-step result; returning a spec
   * inserts one card between the survey and the destructive action. Returning
   * null proceeds immediately (identical to today). Keep it pure — see
   * lib/retentionOffers.ts.
   */
  resolveSaveStep?: (result: ExitSurveyResult) => SaveStepSpec | null;
  /** The user's choice on the save step. 'proceeded' also triggers onSubmit. */
  onSaveAction?: (action: ExitSurveySaveAction, spec: SaveStepSpec, result: ExitSurveyResult) => void;
  /**
   * iOS: fired when the native modal has FINISHED dismissing. Present native
   * view controllers (e.g. RevenueCat's Customer Center) from here, not from
   * runAfterInteractions — interactions can settle while the modal's VC is
   * still animating away, and UIKit refuses to present over a presenting VC
   * ("Attempt to present ... which is already presenting"). Not fired on
   * Android (RN Modal onDismiss is iOS-only).
   */
  onNativeDismissed?: () => void;
}

const OTHER_ID = 'other';
const DETAIL_MAX = 280;

export function ExitSurveyModal({
  visible,
  title,
  subtitle,
  reasons,
  primaryLabel,
  primaryDestructive = false,
  dismissLabel = 'Cancel',
  onSubmit,
  onDismiss,
  onReasonSubmitted,
  resolveSaveStep,
  onSaveAction,
  onNativeDismissed,
}: ExitSurveyModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState('');
  // Guards against double-submission from rapid taps — critical because the
  // account-deletion path triggers an irreversible server call. Also blocks a
  // late dismiss (backdrop/back gesture) from racing an in-flight submit.
  const [submitting, setSubmitting] = useState(false);
  // Save-step state. Non-null saveSpec == we are on step 2; savedResult pins
  // the reason-step answer so it survives to whichever action ends the step.
  const [saveSpec, setSaveSpec] = useState<SaveStepSpec | null>(null);
  const [savedResult, setSavedResult] = useState<ExitSurveyResult | null>(null);

  // Reset whenever the sheet is (re)opened so stale state never leaks across
  // separate cancellation / deletion attempts.
  useEffect(() => {
    if (visible) {
      setSelectedId(null);
      setDetail('');
      setSubmitting(false);
      setSaveSpec(null);
      setSavedResult(null);
    }
  }, [visible]);

  const handleSelect = (id: string) => {
    void Haptics.selectionAsync().catch(() => {});
    const next = selectedId === id ? null : id;
    setSelectedId(next);
    // Typed detail survives switching reasons (it's still the user's words);
    // it only clears when they deselect entirely, which hides the box.
    if (next === null) setDetail('');
  };

  const handleSubmit = () => {
    if (submitting) return;
    const reason = reasons.find((r) => r.id === selectedId) ?? null;
    const result: ExitSurveyResult = {
      reasonId: reason?.id ?? null,
      reasonLabel: reason?.label ?? null,
      detail: reason ? detail.trim() || undefined : undefined,
    };
    // Record the churn reason NOW, before any save step — so it is captured
    // whether the user then leaves, takes the fix, or stays.
    onReasonSubmitted?.(result);

    const spec = resolveSaveStep?.(result) ?? null;
    if (spec) {
      // Step 2. Deliberately NOT `submitting` — nothing irreversible has
      // happened yet, and the guard belongs on the branch that does it.
      void Haptics.selectionAsync().catch(() => {});
      setSavedResult(result);
      setSaveSpec(spec);
      return;
    }

    setSubmitting(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSubmit(result);
  };

  // Save-step actions. All submit-guarded: fix/offer close the modal from the
  // caller side, and proceed triggers the irreversible call, so every branch
  // must be un-double-tappable.
  const handleSaveProceed = () => {
    if (submitting || !saveSpec || !savedResult) return;
    setSubmitting(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSaveAction?.('proceeded', saveSpec, savedResult);
    onSubmit(savedResult);
  };

  const handleSaveFix = () => {
    if (submitting || !saveSpec || !savedResult) return;
    setSubmitting(true);
    void Haptics.selectionAsync().catch(() => {});
    onSaveAction?.('fix_tapped', saveSpec, savedResult);
  };

  const handleSaveOffer = () => {
    if (submitting || !saveSpec || !savedResult) return;
    setSubmitting(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSaveAction?.('offer_accepted', saveSpec, savedResult);
  };

  // Ignore dismiss attempts once a submit is in flight so a stray backdrop tap
  // or back gesture can't fire onDismiss (e.g. router.back) after onSubmit.
  const handleDismiss = () => {
    if (submitting) return;
    if (saveSpec && savedResult) onSaveAction?.('dismissed', saveSpec, savedResult);
    onDismiss();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleDismiss}
      onDismiss={onNativeDismissed}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={handleDismiss}>
          {/* Inner pressable swallows taps so the sheet itself doesn't dismiss. */}
          <Pressable style={styles.sheet} onPress={() => {}}>
            {saveSpec ? (
              // ── Step 2: the save card ──────────────────────────────────────
              // One card, once. The proceed action is always rendered at equal
              // visual weight (full-width, same padding as every other button)
              // — App Review reads a buried escape hatch as obstruction.
              <>
                <Text style={styles.title}>{saveSpec.headline}</Text>
                {saveSpec.body.map((paragraph) => (
                  <Text key={paragraph} style={styles.saveBody}>
                    {paragraph}
                  </Text>
                ))}
                <View style={styles.saveActions}>
                  {saveSpec.offer ? (
                    <Pressable
                      onPress={handleSaveOffer}
                      disabled={submitting}
                      style={[styles.btnPrimary, styles.btnFull, submitting && styles.btnSubmitting]}
                      accessibilityRole="button"
                      accessibilityLabel={saveSpec.offer.label}
                    >
                      <Text style={styles.btnPrimaryText}>{saveSpec.offer.label}</Text>
                    </Pressable>
                  ) : null}
                  {saveSpec.fix ? (
                    <Pressable
                      onPress={handleSaveFix}
                      disabled={submitting}
                      style={[
                        saveSpec.offer ? styles.btnSecondary : styles.btnPrimary,
                        styles.btnFull,
                        submitting && styles.btnSubmitting,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={saveSpec.fix.label}
                    >
                      <Text style={saveSpec.offer ? styles.btnSecondaryText : styles.btnPrimaryText}>
                        {saveSpec.fix.label}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={handleSaveProceed}
                    disabled={submitting}
                    style={[styles.btnCancel, styles.btnFull, submitting && styles.btnSubmitting]}
                    accessibilityRole="button"
                    accessibilityLabel={saveSpec.proceedLabel}
                  >
                    <Text style={[styles.btnCancelText, primaryDestructive && styles.btnDestructiveOutlineText]}>
                      {saveSpec.proceedLabel}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
            <>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.chips}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {reasons.map((r) => {
                const selected = selectedId === r.id;
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => handleSelect(r.id)}
                    style={[styles.chip, selected && styles.chipSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Reason: ${r.label}`}
                    accessibilityHint={selected ? 'Tap to deselect' : 'Tap to select'}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {r.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {selectedId !== null ? (
              <TextInput
                style={styles.detailInput}
                placeholder={translateUiString(selectedId === OTHER_ID ? 'Tell us more (optional)' : 'Anything specific? (optional)')}
                placeholderTextColor="#6B7280"
                value={detail}
                onChangeText={setDetail}
                multiline
                maxLength={DETAIL_MAX}
                accessibilityLabel="Additional detail"
              />
            ) : null}

            <View style={styles.actions}>
              <Pressable
                onPress={handleDismiss}
                disabled={submitting}
                style={styles.btnCancel}
                accessibilityRole="button"
                accessibilityLabel={dismissLabel}
              >
                <Text style={styles.btnCancelText}>{dismissLabel}</Text>
              </Pressable>
              <Pressable
                onPress={handleSubmit}
                disabled={submitting}
                style={[
                  styles.btnPrimary,
                  primaryDestructive && styles.btnDestructive,
                  submitting && styles.btnSubmitting,
                ]}
                accessibilityRole="button"
                accessibilityLabel={primaryLabel}
                accessibilityState={{ disabled: submitting }}
              >
                <Text
                  style={[
                    styles.btnPrimaryText,
                    primaryDestructive && styles.btnDestructiveText,
                  ]}
                >
                  {primaryLabel}
                </Text>
              </Pressable>
            </View>
            </>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
    gap: 14,
    borderWidth: 1,
    borderColor: '#374151',
  },
  title: {
    fontSize: 20,
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  scroll: {
    maxHeight: 260,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#374151',
  },
  chipSelected: {
    borderColor: '#10B981',
    backgroundColor: '#064E3B',
  },
  chipText: {
    fontSize: 14,
    color: '#D1D5DB',
    fontFamily: 'Inter_400Regular',
  },
  chipTextSelected: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
  },
  detailInput: {
    minHeight: 64,
    maxHeight: 120,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#111827',
    color: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  btnCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333333',
    alignItems: 'center',
  },
  btnCancelText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  btnPrimary: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#10B981',
    alignItems: 'center',
  },
  btnPrimaryText: {
    fontSize: 16,
    color: '#000000',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  btnDestructive: {
    backgroundColor: '#EF4444',
  },
  btnSubmitting: {
    opacity: 0.6,
  },
  btnDestructiveText: {
    color: '#FFFFFF',
  },
  // ── Save step ──────────────────────────────────────────────────────────────
  saveBody: {
    fontSize: 14,
    color: '#D1D5DB',
    fontFamily: 'Inter_400Regular',
    lineHeight: 20,
  },
  saveActions: {
    gap: 10,
    marginTop: 4,
  },
  btnFull: {
    flex: undefined,
    alignSelf: 'stretch',
  },
  btnSecondary: {
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#10B981',
    alignItems: 'center',
  },
  btnSecondaryText: {
    fontSize: 16,
    color: '#10B981',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  // On the delete path the "proceed anyway" text reads red so the destructive
  // nature stays legible, while the button itself keeps equal weight.
  btnDestructiveOutlineText: {
    color: '#EF4444',
  },
});
