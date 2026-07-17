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

import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import type { ExitSurveyReason } from '../lib/exitSurveyReasons';

export interface ExitSurveyResult {
  /** Stable reason id, or null when the user proceeded without choosing. */
  reasonId: string | null;
  reasonLabel: string | null;
  /** Optional free-text detail accompanying the selected reason. */
  detail?: string;
}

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
}: ExitSurveyModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState('');
  // Guards against double-submission from rapid taps — critical because the
  // account-deletion path triggers an irreversible server call. Also blocks a
  // late dismiss (backdrop/back gesture) from racing an in-flight submit.
  const [submitting, setSubmitting] = useState(false);

  // Reset whenever the sheet is (re)opened so stale state never leaks across
  // separate cancellation / deletion attempts.
  useEffect(() => {
    if (visible) {
      setSelectedId(null);
      setDetail('');
      setSubmitting(false);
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
    setSubmitting(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const reason = reasons.find((r) => r.id === selectedId) ?? null;
    onSubmit({
      reasonId: reason?.id ?? null,
      reasonLabel: reason?.label ?? null,
      detail: reason ? detail.trim() || undefined : undefined,
    });
  };

  // Ignore dismiss attempts once a submit is in flight so a stray backdrop tap
  // or back gesture can't fire onDismiss (e.g. router.back) after onSubmit.
  const handleDismiss = () => {
    if (submitting) return;
    onDismiss();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleDismiss}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={handleDismiss}>
          {/* Inner pressable swallows taps so the sheet itself doesn't dismiss. */}
          <Pressable style={styles.sheet} onPress={() => {}}>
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
                placeholder={selectedId === OTHER_ID ? 'Tell us more (optional)' : 'Anything specific? (optional)'}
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
});
