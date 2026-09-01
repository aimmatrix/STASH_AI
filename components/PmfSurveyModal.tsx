// components/PmfSurveyModal.tsx
//
// Sean-Ellis PMF survey, modelled on components/ExitSurveyModal.tsx: a centred
// RN Modal with single-select chips and a free-text box. Asks the canonical
// "how would you feel if you could no longer use Stash?" question plus the
// follow-up "what's the main benefit you'd miss?".
//
// Unlike the exit survey, the free-text box is ALWAYS shown (the benefit answer
// is the qualitative gold), and all three answer chips are fixed here rather
// than passed in. The survey is OPTIONAL — onDismiss backs out without an answer.

import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlayFrame } from './ScreenOverlay';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';
import type { PmfAnswer } from '../lib/pmfSurvey';

export interface PmfSurveyResult {
  answer: PmfAnswer;
  /** Optional free-text "main benefit you'd miss". */
  reason?: string;
}

interface PmfSurveyModalProps {
  visible: boolean;
  /** Submit with the chosen answer + optional reason. */
  onSubmit: (result: PmfSurveyResult) => void;
  /** Back out without answering (skip / backdrop). */
  onDismiss: () => void;
}

const ANSWERS: { id: PmfAnswer; label: string }[] = [
  { id: 'very', label: 'Very disappointed' },
  { id: 'somewhat', label: 'Somewhat disappointed' },
  { id: 'not', label: 'Not disappointed' },
];

const REASON_MAX = 280;

export function PmfSurveyModal({ visible, onSubmit, onDismiss }: PmfSurveyModalProps) {
  const overlayFrame = useScreenOverlayFrame();
  const [selected, setSelected] = useState<PmfAnswer | null>(null);
  const [reason, setReason] = useState('');
  // Guards against double-submission from rapid taps and blocks a late dismiss
  // from racing an in-flight submit.
  const [submitting, setSubmitting] = useState(false);

  // Reset whenever the sheet is (re)opened so stale state never leaks.
  useEffect(() => {
    if (visible) {
      setSelected(null);
      setReason('');
      setSubmitting(false);
    }
  }, [visible]);

  const handleSelect = (id: PmfAnswer) => {
    void Haptics.selectionAsync().catch(() => {});
    setSelected((cur) => (cur === id ? null : id));
  };

  const handleSubmit = () => {
    if (submitting || selected === null) return;
    setSubmitting(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSubmit({ answer: selected, reason: reason.trim() || undefined });
  };

  const handleDismiss = () => {
    if (submitting) return;
    onDismiss();
  };

  return (
    // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
    <ScreenOverlay visible={visible} animationType="fade" onRequestClose={handleDismiss}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // KAV measures itself relative to its parent; the overlay sits below the
        // navigator header, so re-base it on the overlay's window origin.
        keyboardVerticalOffset={overlayFrame.y}
      >
        <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={handleDismiss}>
          {/* Inner pressable swallows taps so the sheet itself doesn't dismiss. */}
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.title}>
              {translateUiString('How would you feel if you could no longer use Stash?')}
            </Text>
            <Text style={styles.subtitle}>
              {translateUiString('Your honest answer helps us build the right thing.')}
            </Text>

            <View style={styles.chips}>
              {ANSWERS.map((a) => {
                const isSelected = selected === a.id;
                const label = translateUiString(a.label);
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => handleSelect(a.id)}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={label}
                  >
                    <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              style={styles.reasonInput}
              placeholder={translateUiString("What's the main benefit you'd miss?")}
              placeholderTextColor="#6B7280"
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={REASON_MAX}
              accessibilityLabel={translateUiString("What's the main benefit you'd miss?")}
            />

            <View style={styles.actions}>
              <Pressable
                onPress={handleDismiss}
                disabled={submitting}
                style={styles.btnCancel}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Skip')}
              >
                <Text style={styles.btnCancelText}>{translateUiString('Skip')}</Text>
              </Pressable>
              <Pressable
                onPress={handleSubmit}
                disabled={submitting || selected === null}
                style={[
                  styles.btnPrimary,
                  (submitting || selected === null) && styles.btnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Submit')}
                accessibilityState={{ disabled: submitting || selected === null }}
              >
                <Text style={styles.btnPrimaryText}>{translateUiString('Submit')}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </ScreenOverlay>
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
  reasonInput: {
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
  btnDisabled: {
    opacity: 0.5,
  },
});
