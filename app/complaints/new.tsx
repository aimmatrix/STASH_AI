/**
 * app/complaints/new.tsx — Complaint Assistant composer stepper.
 *
 * Steps:
 *   describe → drafting → review
 *
 * Accepts optional route params to prefill from an Atlas complaint card:
 *   issueType, merchant, amount, description
 *
 * Email: uses Linking.openURL('mailto:...') — expo-mail-composer is NOT a dep.
 * Copy: uses expo-clipboard (expo-clipboard ~8.0.8 is installed).
 */

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Calendar } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { promptSafeName, resolvePreferredName } from '../../lib/preferredName';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { CopyButton } from '../../components/ui/ActionButtons';
import { TextInput } from '../../components/TextInput';
import { FEATURE_FLAGS } from '../../constants/featureFlags';
import { COMPLAINT_ISSUES, validateComplaintInput } from '../../lib/complaints';
import type { ComplaintIssueType } from '../../lib/complaints';
import {
  draftComplaint,
  isComplaintProRequiredError,
  saveComplaint,
} from '../../lib/complaintService';
import type { DraftedComplaint } from '../../lib/complaintService';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { useProStatus } from '../../context/ProStatusContext';
import { useCurrency } from '../../context/CurrencyContext';
import { supabase } from '../../lib/supabase';
import { toDateString } from '../../utils/paydayLogic';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';

type Step = 'describe' | 'drafting' | 'review';

const ACCENT = '#7C3AED';

function NewComplaintScreenInner() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    issueType?: string;
    merchant?: string;
    amount?: string;
    description?: string;
  }>();
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const { currencySymbol, currencyCode } = useCurrency();

  // ── Profile (region + name) ────────────────────────────────────────────────
  const [region, setRegion] = useState('');
  const [userName, setUserName] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data: profile } = await supabase
        .from('profiles')
        .select('region, full_name, nickname')
        .eq('id', user.id)
        .single();
      if (!profile || cancelled) return;
      setRegion(profile.region ?? '');
      setUserName(promptSafeName(resolvePreferredName(profile)) ?? '');
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Step state ─────────────────────────────────────────────────────────────
  const [step, setStep] = useState<Step>('describe');

  // ── Describe fields ────────────────────────────────────────────────────────
  const [issueType, setIssueType] = useState<ComplaintIssueType>(
    (params.issueType as ComplaintIssueType | undefined) ?? 'unauthorized_charge'
  );
  const [merchant, setMerchant] = useState(params.merchant ?? '');
  const [amountRaw, setAmountRaw] = useState(params.amount ?? '');
  const [dateOfIssue, setDateOfIssue] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [description, setDescription] = useState(params.description ?? '');
  const [desiredOutcome, setDesiredOutcome] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // ── Review state (populated after drafting) ────────────────────────────────
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftRights, setDraftRights] = useState('');
  const [draftKeyPoints, setDraftKeyPoints] = useState<string[]>([]);
  const [draftIsFreeDraft, setDraftIsFreeDraft] = useState(false);
  const [savingComplaint, setSavingComplaint] = useState(false);

  const draftAbortRef = useRef(false);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleDraft = useCallback(async () => {
    const validation = validateComplaintInput({ issueType, description });
    if (!validation.ok) {
      setValidationError(validation.error ?? null);
      return;
    }
    setValidationError(null);

    const amount = amountRaw.trim() ? parseMoneyInput(amountRaw, currencyCode) : null;
    const issue = COMPLAINT_ISSUES.find((i) => i.type === issueType)!;

    try {
      Analytics.complaintDraftRequested({ issue_type: issueType });
    } catch { /* analytics must not crash */ }

    setStep('drafting');
    draftAbortRef.current = false;

    try {
      const drafted: DraftedComplaint = await draftComplaint({
        issueType,
        issueLabel: issue.label,
        merchant: merchant.trim() || undefined,
        amount: amount ?? null,
        currency: currencyCode ?? 'GBP',
        dateOfIssue: dateOfIssue
          ? dateOfIssue.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
          : undefined,
        description,
        desiredOutcome: desiredOutcome.trim() || undefined,
        userName,
        region,
      });

      if (draftAbortRef.current) return;

      // The server's isFreeDraft is authoritative; the client-side `!viewerIsPro`
      // belt only applies once entitlement has RESOLVED — it reads `false` while
      // still loading, and a Pro member's draft must not get the free-draft nudge.
      const isFreeDraft = drafted.isFreeDraft || (!viewerIsPro && !proStatusLoading);

      setDraftSubject(drafted.subject);
      setDraftBody(drafted.body);
      setDraftRights(drafted.rightsSummary);
      setDraftKeyPoints(drafted.keyPoints ?? []);
      setDraftIsFreeDraft(isFreeDraft);

      try {
        Analytics.complaintDrafted({ issue_type: issueType, is_free_draft: isFreeDraft });
      } catch { /* best-effort */ }

      setStep('review');
    } catch (err: unknown) {
      if (draftAbortRef.current) return;
      const isPro = await isComplaintProRequiredError(err);
      if (isPro) {
        try { Analytics.complaintPaywallHit(); } catch { /* best-effort */ }
        openPaywall('complaint_assistant');
        setStep('describe');
        return;
      }
      setStep('describe');
      Alert.alert(
        translateUiString('Complaint Assistant'),
        (err instanceof Error ? err.message : null) ?? 'Something went wrong. Please try again.'
      );
    }
  }, [
    issueType, description, amountRaw, merchant, dateOfIssue, desiredOutcome,
    currencyCode, userName, region, viewerIsPro, proStatusLoading, openPaywall,
  ]);

  const handleEmail = useCallback(async () => {
    const subject = encodeURIComponent(draftSubject);
    const body = encodeURIComponent(draftBody);
    const mailtoUrl = `mailto:?subject=${subject}&body=${body}`;
    try {
      const canOpen = await Linking.canOpenURL(mailtoUrl);
      if (canOpen) { await Linking.openURL(mailtoUrl); }
      else { await Share.share({ title: draftSubject, message: `Subject: ${draftSubject}\n\n${draftBody}` }); }
      try { Analytics.complaintEmailed({ issue_type: issueType }); } catch {}
    } catch {
      Alert.alert(translateUiString('Could not open Mail'), translateUiString('No email app is set up here. The complaint text has been copied — paste it into any email app.'));
      try { await Clipboard.setStringAsync(`Subject: ${draftSubject}\n\n${draftBody}`); } catch {}
    }
  }, [draftSubject, draftBody, issueType]);

  const handleSave = useCallback(async () => {
    setSavingComplaint(true);
    try {
      const amount = amountRaw.trim() ? parseMoneyInput(amountRaw, currencyCode) : null;
      await saveComplaint({
        issueType,
        merchant: merchant.trim() || null,
        amount: amount ?? null,
        currency: currencyCode ?? 'GBP',
        region: region || null,
        dateOfIssue: dateOfIssue ? toDateString(dateOfIssue) : null,
        description,
        desiredOutcome: desiredOutcome.trim() || null,
        subject: draftSubject,
        body: draftBody,
        rightsSummary: draftRights,
        status: 'draft',
      });
      try { Analytics.complaintSaved({ issue_type: issueType }); } catch { /* best-effort */ }
      router.replace('/complaints' as any);
    } catch (err: unknown) {
      setSavingComplaint(false);
      Alert.alert(
        translateUiString('Complaint Assistant'),
        (err instanceof Error ? err.message : null) ?? 'Could not save complaint.'
      );
    }
  }, [
    issueType, merchant, amountRaw, currencyCode, region, dateOfIssue,
    description, desiredOutcome, draftSubject, draftBody, draftRights, router,
  ]);

  const reviewChecklist = draftKeyPoints.length > 0
    ? draftKeyPoints
    : [
        merchant.trim() ? `Double-check the company name and contact route for ${merchant.trim()}.` : 'Double-check the company name and contact route.',
        amountRaw.trim() || dateOfIssue ? 'Attach screenshots, receipts, or statements that back up the amount and date.' : 'Attach screenshots, receipts, or statements that support what happened.',
        desiredOutcome.trim() ? `Make sure the ask is clear: ${desiredOutcome.trim()}.` : 'Make sure the outcome you want is stated clearly.',
      ];

  // ── Render ─────────────────────────────────────────────────────────────────

  // Feature flag guard — render-time check to avoid violating hook rules
  if (!FEATURE_FLAGS.complaintAssistant) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <Text style={styles.emptyTitle}>
          {translateUiString('Complaint Assistant')}
        </Text>
        <Text style={styles.emptyHint}>Coming soon.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: translateUiString('New complaint'),
          headerStyle: { backgroundColor: '#0D1117' },
          headerTintColor: '#FFF',
          headerBackTitle: '',
        }}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
      {step === 'describe' && (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Issue-type chips */}
          <Text style={styles.fieldLabel}>{translateUiString('Complaint Assistant')}</Text>
          <View style={styles.chipGrid}>
            {COMPLAINT_ISSUES.map((issue) => {
              const selected = issue.type === issueType;
              return (
                <Pressable
                  key={issue.type}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => {
                    setIssueType(issue.type);
                    setValidationError(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {translateUiString(issue.label)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Hint for selected issue */}
          <Text style={styles.hintText}>
            {COMPLAINT_ISSUES.find((i) => i.type === issueType)?.promptHint ?? ''}
          </Text>

          {/* Merchant */}
          <Text style={styles.fieldLabel}>{translateUiString('Which company?')}</Text>
          <TextInput
            style={styles.input}
            value={merchant}
            onChangeText={setMerchant}
            placeholder="e.g. Netflix, Barclays…"
            placeholderTextColor="#4B5563"
            returnKeyType="next"
          />

          {/* Amount */}
          <Text style={styles.fieldLabel}>{translateUiString('Amount (optional)')}</Text>
          <TextInput
            style={styles.input}
            value={amountRaw}
            onChangeText={setAmountRaw}
            placeholder={`${currencySymbol}0.00`}
            placeholderTextColor="#4B5563"
            keyboardType="decimal-pad"
            returnKeyType="next"
          />

          {/* Date — calendar picker so the saved value is always a valid
              ISO date (free text like "23/06/2026" made Postgres reject the
              insert with 22008 "date/time field value out of range"). */}
          <Text style={styles.fieldLabel}>{translateUiString('When did it happen?')}</Text>
          <View style={styles.dateRow}>
            <Pressable
              style={[styles.input, styles.dateBtn]}
              onPress={() => setShowDatePicker((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={
                dateOfIssue
                  ? `${translateUiString('When did it happen?')} ${dateOfIssue.toLocaleDateString()}`
                  : translateUiString('Select a date')
              }
            >
              <Calendar size={16} color="#9CA3AF" />
              <Text style={[styles.dateBtnText, !dateOfIssue && styles.dateBtnPlaceholder]}>
                {dateOfIssue
                  ? dateOfIssue.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
                  : translateUiString('Select a date')}
              </Text>
            </Pressable>
            {dateOfIssue ? (
              <Pressable
                style={styles.dateClearBtn}
                onPress={() => { setDateOfIssue(null); setShowDatePicker(false); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Clear')}
              >
                <Text style={styles.dateClearText}>{translateUiString('Clear')}</Text>
              </Pressable>
            ) : null}
          </View>
          {showDatePicker && (
            <View style={styles.datePickerWrap}>
              <DateTimePicker
                value={dateOfIssue ?? new Date()}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                maximumDate={new Date()}
                themeVariant="dark"
                onChange={(event, date) => {
                  if (Platform.OS === 'android') {
                    setShowDatePicker(false);
                    if (event.type === 'set' && date) setDateOfIssue(date);
                  } else if (date) {
                    setDateOfIssue(date);
                  }
                }}
              />
              {Platform.OS === 'ios' && (
                <Pressable
                  style={styles.datePickerDone}
                  onPress={() => setShowDatePicker(false)}
                  accessibilityRole="button"
                  accessibilityLabel={translateUiString('Done')}
                >
                  <Text style={styles.datePickerDoneText}>{translateUiString('Done')}</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Description */}
          <Text style={styles.fieldLabel}>{translateUiString('What happened?')}</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={description}
            onChangeText={(t) => { setDescription(t); setValidationError(null); }}
            placeholder={translateUiString('What happened?')}
            placeholderTextColor="#4B5563"
            multiline
            numberOfLines={4}
            returnKeyType="default"
            textAlignVertical="top"
          />

          {/* Desired outcome */}
          <Text style={styles.fieldLabel}>{translateUiString('What outcome do you want?')}</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={desiredOutcome}
            onChangeText={setDesiredOutcome}
            placeholder="e.g. Full refund, account correction…"
            placeholderTextColor="#4B5563"
            multiline
            numberOfLines={3}
            returnKeyType="default"
            textAlignVertical="top"
          />

          {validationError ? (
            <Text style={styles.errorText}>{validationError}</Text>
          ) : null}

          <Pressable style={styles.primaryBtn} onPress={handleDraft} accessibilityRole="button">
            <Text style={styles.primaryBtnText}>
              {translateUiString('Draft my complaint')}
            </Text>
          </Pressable>

          {/* Legal disclosure */}
          <Text style={styles.disclosureText}>
            {translateUiString('General guidance, not legal advice.')}
          </Text>
        </ScrollView>
      )}

      {step === 'drafting' && (
        <View style={styles.draftingContainer}>
          <ActivityIndicator color={ACCENT} size="large" />
          <Text style={styles.draftingText}>
            {translateUiString('Drafting your complaint…')}
          </Text>
          <Text style={styles.disclosureText}>
            {translateUiString('General guidance, not legal advice.')}
          </Text>
        </View>
      )}

      {step === 'review' && (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Free-draft upsell nudge */}
          {draftIsFreeDraft ? (
            <View style={styles.freeNudgeBanner}>
              <Text style={styles.freeNudgeText}>
                {translateUiString("That was your free complaint draft — upgrade for unlimited")}
              </Text>
            </View>
          ) : null}

          {/* Subject */}
          <Text style={styles.fieldLabel}>Subject</Text>
          <TextInput
            style={styles.input}
            value={draftSubject}
            onChangeText={setDraftSubject}
            returnKeyType="next"
          />

          {/* Body */}
          <Text style={styles.fieldLabel}>Letter</Text>
          <TextInput
            style={[styles.input, styles.letterBody]}
            value={draftBody}
            onChangeText={setDraftBody}
            multiline
            textAlignVertical="top"
          />

          {/* Rights panel */}
          {draftRights ? (
            <View style={styles.rightsPanel}>
              <Text style={styles.rightsPanelHeader}>
                {translateUiString('Your rights')}
              </Text>
              <Text style={styles.rightsText}>{draftRights}</Text>
            </View>
          ) : null}

          <View style={styles.rightsPanel}>
            <Text style={styles.rightsPanelHeader}>
              {translateUiString('Before you send')}
            </Text>
            <View style={styles.checklistWrap}>
              {reviewChecklist.map((point, index) => (
                <Text key={`${index}-${point}`} style={styles.checklistItem}>
                  {`\u2022 ${point}`}
                </Text>
              ))}
            </View>
            <Text style={styles.reviewHelpText}>
              {translateUiString('We will open your email app so you can make any final edits before sending.')}
            </Text>
          </View>

          {/* Action buttons */}
          <View style={styles.actionRow}>
            <CopyButton
              value={`Subject: ${draftSubject}\n\n${draftBody}`}
              label="Copy"
              style={styles.actionBtnFlex}
              onCopied={() => {
                try { Analytics.complaintCopied({ issue_type: issueType }); } catch { /* best-effort */ }
              }}
            />
            <Pressable style={styles.actionBtnSecondary} onPress={handleEmail}>
              <Text style={styles.actionBtnSecondaryText}>
                {translateUiString('Email it')}
              </Text>
            </Pressable>
          </View>

          <Pressable
            style={[styles.primaryBtn, savingComplaint && styles.primaryBtnDisabled]}
            onPress={handleSave}
            accessibilityRole="button"
            disabled={savingComplaint}
          >
            {savingComplaint ? (
              <ActivityIndicator color="#FFF" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {translateUiString('Save & track')}
              </Text>
            )}
          </Pressable>

          <Text style={styles.disclosureText}>
            {translateUiString('General guidance, not legal advice.')}
          </Text>
        </ScrollView>
      )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  keyboardView: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: '#0D1117',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
  },
  draftingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 32,
  },
  draftingText: {
    color: '#E5E7EB',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#2D3748',
    backgroundColor: '#161E2B',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipSelected: {
    borderColor: ACCENT,
    backgroundColor: ACCENT + '22',
  },
  chipText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '500',
  },
  chipTextSelected: {
    color: '#C4B5FD',
    fontWeight: '700',
  },
  hintText: {
    color: '#6B7280',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 20,
  },
  fieldLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#161E2B',
    borderWidth: 1,
    borderColor: '#2D3748',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    color: '#E5E7EB',
    fontSize: 14,
    letterSpacing: 0,
  },
  multiline: {
    minHeight: 90,
    paddingTop: 12,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateBtnText: {
    color: '#E5E7EB',
    fontSize: 14,
    letterSpacing: 0,
    flexShrink: 1,
  },
  dateBtnPlaceholder: {
    color: '#4B5563',
  },
  dateClearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  dateClearText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
  },
  datePickerWrap: {
    backgroundColor: '#161E2B',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2D3748',
    marginTop: 8,
    overflow: 'hidden',
  },
  datePickerDone: {
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  datePickerDoneText: {
    color: ACCENT,
    fontWeight: '700',
    fontSize: 14,
  },
  letterBody: {
    minHeight: 220,
    paddingTop: 12,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    marginTop: 8,
    marginBottom: 4,
  },
  primaryBtn: {
    backgroundColor: ACCENT,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
  disclosureText: {
    color: '#4B5563',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 12,
  },
  freeNudgeBanner: {
    backgroundColor: ACCENT + '22',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: ACCENT + '55',
  },
  freeNudgeText: {
    color: '#C4B5FD',
    fontSize: 13,
    lineHeight: 19,
  },
  rightsPanel: {
    backgroundColor: '#161E2B',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2D3748',
    padding: 14,
    marginTop: 12,
  },
  rightsPanelHeader: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  rightsText: {
    color: '#C7CFDB',
    fontSize: 13,
    lineHeight: 20,
  },
  checklistWrap: {
    gap: 8,
  },
  checklistItem: {
    color: '#E5E7EB',
    fontSize: 13,
    lineHeight: 20,
  },
  reviewHelpText: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  // Geometry mirrors components/ui/ActionButtons so Copy and "Email it" read as
  // a matched pair rather than two unrelated controls.
  actionBtnFlex: {
    flex: 1,
  },
  actionBtnSecondary: {
    flex: 1,
    height: 36,
    justifyContent: 'center',
    backgroundColor: 'rgba(148,163,184,0.07)',
    borderRadius: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.10)',
  },
  actionBtnSecondaryText: {
    color: '#E5E7EB',
    fontWeight: '500',
    fontSize: 13,
    letterSpacing: -0.1,
  },
  emptyTitle: {
    color: '#E5E7EB',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 60,
  },
  emptyHint: {
    color: '#6B7280',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
});


export default function NewComplaintScreen() {
    if (!isFeatureAvailable('complaints')) return <FeatureUnavailable />;
    return <NewComplaintScreenInner />;
}
