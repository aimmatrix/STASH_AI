/**
 * app/credit-health.tsx — Credit Health coach.
 *
 * Always-reachable from Profile → Money Tools → "Credit health".
 * Personalises a plan from the user's credit cards in Stash. Never invents a
 * bureau score. Official checkers come from lib/creditHealth.ts (code, not LLM).
 */

import * as WebBrowser from 'expo-web-browser';
import { Stack, useRouter } from 'expo-router';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Circle,
  CreditCard,
  ExternalLink,
  MessageCircle,
  Shield,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useUserRegion } from '../hooks/useUserRegion';
import { Analytics } from '../lib/analytics';
import { formatBalance } from '../lib/banking/trueLayer';
import {
  buildCreditHealthPlan,
  defaultScoreScaleForRegion,
  getCreditCheckers,
  parseSelfReportedScore,
  selfReportedScoreBand,
  type CreditAction,
  type CreditScoreScale,
  type FactorStatus,
} from '../lib/creditHealth';
import {
  appendScoreLog,
  latestScore,
  loadCreditHealthPrefs,
  saveCreditHealthPrefs,
  toggleCompletedAction,
  type CreditHealthPrefs,
} from '../lib/creditHealthStore';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import { supabase } from '../lib/supabase';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

const COLORS = {
  bg: '#111827',
  surface: '#1F2937',
  surfaceAlt: '#111111',
  border: '#374151',
  text: '#F9FAFB',
  textMuted: '#9CA3AF',
  emerald: '#10B981',
  amber: '#F59E0B',
  rose: '#EF4444',
};

function statusColor(status: FactorStatus): string {
  if (status === 'good') return COLORS.emerald;
  if (status === 'watch') return COLORS.amber;
  if (status === 'act') return COLORS.rose;
  return COLORS.textMuted;
}

function statusLabel(status: FactorStatus): string {
  if (status === 'good') return 'Looks alright';
  if (status === 'watch') return 'Keep an eye on this';
  if (status === 'act') return 'Act on this';
  return 'We cannot see this yet';
}

function priorityLabel(priority: CreditAction['priority']): string {
  if (priority === 'now') return 'Now';
  if (priority === 'this_month') return 'This month';
  return 'Habit';
}

function CreditHealthScreenInner() {
  const router = useRouter();
  const { user } = useAuth();
  const { currencyCode } = useCurrency();
  const { region } = useUserRegion();
  const regionCode = region ?? '';

  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<Array<{
    id: string;
    name: string | null;
    balanceMinor: number;
    limitMinor: number | null;
    paymentDueDate: string | null;
    minimumPaymentMinor: number | null;
  }>>([]);
  const [prefs, setPrefs] = useState<CreditHealthPrefs>({ completedActionIds: [], scoreLog: [] });
  const [scale, setScale] = useState<CreditScoreScale>(defaultScoreScaleForRegion(regionCode));
  const [scoreDraft, setScoreDraft] = useState('');
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [savingScore, setSavingScore] = useState(false);

  useEffect(() => {
    Analytics.creditHealthOpened();
  }, []);

  useEffect(() => {
    setScale(defaultScoreScaleForRegion(regionCode));
  }, [regionCode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user?.id) {
        if (!cancelled) setLoading(false);
        return;
      }
      const [prefsRow, cardRes] = await Promise.all([
        loadCreditHealthPrefs(user.id),
        supabase
          .from('bank_accounts')
          .select('id, account_name, card_name, balance_minor, credit_limit_minor, payment_due_date, minimum_payment_minor, account_type, is_hidden')
          .eq('user_id', user.id)
          .eq('account_type', 'CREDIT_CARD')
          .eq('is_hidden', false),
      ]);
      if (cancelled) return;
      setPrefs(prefsRow);
      const rows = (cardRes.data ?? []) as Array<{
        id: string;
        account_name: string | null;
        card_name: string | null;
        balance_minor: number | null;
        credit_limit_minor: number | null;
        payment_due_date: string | null;
        minimum_payment_minor: number | null;
      }>;
      setCards(rows.map((r) => ({
        id: r.id,
        name: r.card_name || r.account_name,
        balanceMinor: Number(r.balance_minor) || 0,
        limitMinor: r.credit_limit_minor != null ? Number(r.credit_limit_minor) : null,
        paymentDueDate: r.payment_due_date,
        minimumPaymentMinor: r.minimum_payment_minor != null ? Number(r.minimum_payment_minor) : null,
      })));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const plan = useMemo(
    () => buildCreditHealthPlan({
      region: regionCode,
      cards: cards.map((c) => ({
        id: c.id,
        name: c.name,
        balanceMinor: c.balanceMinor,
        limitMinor: c.limitMinor,
        paymentDueDate: c.paymentDueDate,
        minimumPaymentMinor: c.minimumPaymentMinor,
      })),
    }),
    [regionCode, cards],
  );

  const checkers = useMemo(() => getCreditCheckers(regionCode), [regionCode]);
  const logged = latestScore(prefs);

  const persistPrefs = useCallback(async (next: CreditHealthPrefs) => {
    setPrefs(next);
    if (user?.id) await saveCreditHealthPrefs(user.id, next);
  }, [user?.id]);

  const onToggleAction = useCallback((actionId: string) => {
    Analytics.creditHealthActionToggled({ action_id: actionId });
    void persistPrefs(toggleCompletedAction(prefs, actionId));
  }, [persistPrefs, prefs]);

  const onSaveScore = useCallback(async () => {
    const parsed = parseSelfReportedScore(scoreDraft, scale);
    if (!parsed.ok) {
      setScoreError(parsed.error);
      return;
    }
    setScoreError(null);
    setSavingScore(true);
    try {
      const next = appendScoreLog(prefs, {
        at: new Date().toISOString(),
        score: parsed.score,
        scale,
      });
      await persistPrefs(next);
      setScoreDraft('');
      Analytics.creditHealthScoreLogged({ scale });
    } finally {
      setSavingScore(false);
    }
  }, [persistPrefs, prefs, scale, scoreDraft]);

  const openAtlas = useCallback(() => {
    Analytics.creditHealthAtlasOpened();
    router.push(`/assistant/atlas?ask=${encodeURIComponent(plan.atlasAskSeed)}` as any);
  }, [plan.atlasAskSeed, router]);

  const usedMinor = cards.reduce((sum, c) => sum + Math.max(0, c.balanceMinor), 0);
  const limitMinor = cards.reduce((sum, c) => sum + Math.max(0, Number(c.limitMinor) || 0), 0);
  const utilPct = plan.utilizationPct != null ? Math.round(plan.utilizationPct * 100) : null;
  const utilColor = plan.utilizationPct == null
    ? COLORS.textMuted
    : plan.utilizationPct < 0.3
      ? COLORS.emerald
      : plan.utilizationPct < 0.5
        ? COLORS.amber
        : COLORS.rose;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable
          onPress={() => safeGoBack(HOME_ROUTE)}
          hitSlop={10}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color={COLORS.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Credit health</Text>
        <View style={styles.backBtn} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.kicker}>A plain plan for the score lenders actually look at</Text>
          <Text style={styles.disclaimer}>
            Stash is not a credit bureau. We never invent a score. This is education, not a rating and not financial advice.
          </Text>

          {loading ? (
            <ActivityIndicator color={COLORS.emerald} style={{ marginVertical: 24 }} />
          ) : (
            <>
              <View style={styles.hero}>
                <Text style={styles.heroTitle}>{plan.headline}</Text>
                <Text style={styles.heroBody}>{plan.body}</Text>
                {plan.cardCount > 0 && limitMinor > 0 ? (
                  <View style={styles.utilBlock}>
                    <View style={styles.utilRow}>
                      <Text style={styles.utilLabel}>Your cards</Text>
                      {utilPct != null ? (
                        <Text style={[styles.utilPct, { color: utilColor }]} translate={false}>
                          {utilPct}%
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.utilMeta} translate={false}>
                      {formatBalance(usedMinor, currencyCode)}
                      {' '}
                      <Text style={styles.utilMetaMuted}>used of</Text>
                      {' '}
                      {formatBalance(limitMinor, currencyCode)}
                    </Text>
                    <View style={styles.utilTrack}>
                      <View
                        style={[
                          styles.utilFill,
                          {
                            width: `${Math.min(100, utilPct ?? 0)}%`,
                            backgroundColor: utilColor,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ) : (
                  <View style={styles.emptyCards}>
                    <CreditCard size={18} color={COLORS.textMuted} />
                    <Text style={styles.emptyTitle}>No cards on file yet</Text>
                    <Text style={styles.emptyBody}>
                      Add a credit card in Connected Accounts so we can personalise utilisation. You can still learn the rules and check your real score.
                    </Text>
                    <Pressable
                      onPress={() => router.push('/connected-accounts')}
                      style={styles.secondaryBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Open connected accounts"
                    >
                      <Text style={styles.secondaryBtnText}>Open connected accounts</Text>
                      <ChevronRight size={16} color={COLORS.emerald} />
                    </Pressable>
                  </View>
                )}
              </View>

              <Text style={styles.sectionTitle}>What lenders look at</Text>
              {plan.factors.map((factor) => (
                <View key={factor.id} style={styles.factorCard}>
                  <View style={styles.factorTop}>
                    <Text style={styles.factorTitle}>{factor.title}</Text>
                    <View style={[styles.statusPill, { borderColor: `${statusColor(factor.status)}66` }]}>
                      <View style={[styles.statusDot, { backgroundColor: statusColor(factor.status) }]} />
                      <Text style={[styles.statusText, { color: statusColor(factor.status) }]}>
                        {statusLabel(factor.status)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.factorShare}>{factor.typicalShare}</Text>
                  <Text style={styles.factorSummary}>{factor.summary}</Text>
                </View>
              ))}

              <Text style={styles.sectionTitle}>Your plan</Text>
              {plan.actions.map((action) => {
                const done = prefs.completedActionIds.includes(action.id);
                return (
                  <Pressable
                    key={action.id}
                    onPress={() => onToggleAction(action.id)}
                    style={[styles.actionCard, done && styles.actionCardDone]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    accessibilityLabel={done ? 'Done — tap to undo' : action.title}
                  >
                    <View style={styles.actionCheck}>
                      {done
                        ? <CheckCircle2 size={22} color={COLORS.emerald} />
                        : <Circle size={22} color={COLORS.textMuted} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.actionTop}>
                        <Text style={[styles.actionTitle, done && styles.actionTitleDone]}>{action.title}</Text>
                        <View style={[
                          styles.priorityPill,
                          action.priority === 'now' && styles.priorityNow,
                          action.priority === 'this_month' && styles.priorityMonth,
                        ]}
                        >
                          <Text style={styles.priorityText}>{priorityLabel(action.priority)}</Text>
                        </View>
                      </View>
                      <Text style={styles.actionWhy}>{action.why}</Text>
                      <Text style={styles.actionHow}>{action.how}</Text>
                    </View>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={openAtlas}
                style={styles.atlasBtn}
                accessibilityRole="button"
                accessibilityLabel="Ask Atlas how to tackle this"
              >
                <MessageCircle size={18} color="#04140e" />
                <Text style={styles.atlasBtnText}>Ask Atlas how to tackle this</Text>
              </Pressable>

              {plan.overdueCount > 0 ? (
                <Pressable
                  onPress={() => {
                    Analytics.debtAdviceOpened();
                    router.push('/debt-help' as any);
                  }}
                  style={styles.debtBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Free money support"
                >
                  <Text style={styles.debtBtnText}>Free money support</Text>
                  <ChevronRight size={16} color={COLORS.amber} />
                </Pressable>
              ) : null}

              <Text style={styles.sectionTitle}>Check your real score</Text>
              <Text style={styles.sectionHint}>{checkers.intro}</Text>
              {checkers.resources.map((res) => (
                <Pressable
                  key={res.name}
                  onPress={() => {
                    Analytics.creditHealthResourceTapped({ name: res.name });
                    void WebBrowser.openBrowserAsync(res.url);
                  }}
                  style={styles.resourceRow}
                  accessibilityRole="link"
                  accessibilityLabel={res.name}
                >
                  <Shield size={16} color={COLORS.amber} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resourceName}>{res.name}</Text>
                    <Text style={styles.resourceWhat}>{res.what}</Text>
                  </View>
                  <ExternalLink size={14} color={COLORS.amber} />
                </Pressable>
              ))}
              <Text style={styles.footerNote}>Official free reports — these are the ones that count.</Text>

              <View style={styles.logCard}>
                <Text style={styles.logTitle}>Log a score you already have</Text>
                <Text style={styles.logHint}>
                  Optional. Paste the number from your latest report so we can remember it here. It does not change anything at the bureaus.
                </Text>
                {logged ? (
                  <View style={styles.loggedRow}>
                    <Text style={styles.loggedScore} translate={false}>{logged.score}</Text>
                    <View>
                      <Text style={styles.loggedBand}>
                        {selfReportedScoreBand(logged.score, logged.scale).label}
                      </Text>
                      <Text style={styles.loggedMeta}>You entered this from your report</Text>
                    </View>
                  </View>
                ) : null}
                <View style={styles.scaleRow}>
                  <Pressable
                    onPress={() => setScale('uk')}
                    style={[styles.scaleChip, scale === 'uk' && styles.scaleChipOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: scale === 'uk' }}
                    accessibilityLabel="UK scale (0–999)"
                  >
                    <Text style={[styles.scaleChipText, scale === 'uk' && styles.scaleChipTextOn]}>UK scale (0–999)</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setScale('us')}
                    style={[styles.scaleChip, scale === 'us' && styles.scaleChipOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: scale === 'us' }}
                    accessibilityLabel="US scale (300–850)"
                  >
                    <Text style={[styles.scaleChipText, scale === 'us' && styles.scaleChipTextOn]}>US scale (300–850)</Text>
                  </Pressable>
                </View>
                <TextInput
                  value={scoreDraft}
                  onChangeText={(t) => { setScoreDraft(t); setScoreError(null); }}
                  keyboardType="number-pad"
                  placeholder={scale === 'us' ? '680' : '720'}
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.scoreInput}
                  accessibilityLabel="Log a score you already have"
                />
                {scoreError ? <Text style={styles.scoreError}>{scoreError}</Text> : null}
                <Pressable
                  onPress={() => { void onSaveScore(); }}
                  style={styles.saveBtn}
                  disabled={savingScore}
                  accessibilityRole="button"
                  accessibilityLabel="Save this number"
                >
                  <Text style={styles.saveBtnText}>Save this number</Text>
                </Pressable>
              </View>

              <Text style={styles.legal}>
                Not financial advice. These are free, independent services.
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  backBtn: { width: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
  },
  content: { padding: 20, paddingBottom: 48, gap: 12 },
  kicker: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  disclaimer: {
    fontSize: 12,
    color: '#D1D5DB',
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  hero: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.22)',
    gap: 8,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    fontFamily: 'Inter_700Bold',
    lineHeight: 26,
  },
  heroBody: {
    fontSize: 14,
    color: '#D1D5DB',
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
  },
  utilBlock: { marginTop: 8, gap: 6 },
  utilRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  utilLabel: { fontSize: 12, color: COLORS.textMuted, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  utilPct: { fontSize: 18, fontFamily: 'JetBrainsMono_700Bold', fontWeight: '700' },
  utilMeta: { fontSize: 13, color: COLORS.text, fontFamily: 'Inter_400Regular' },
  utilMetaMuted: { color: COLORS.textMuted },
  utilTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(148,163,184,0.12)',
    overflow: 'hidden',
  },
  utilFill: { height: 8, borderRadius: 4 },
  emptyCards: { gap: 6, marginTop: 4 },
  emptyTitle: { fontSize: 14, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },
  emptyBody: { fontSize: 13, color: COLORS.textMuted, lineHeight: 18, fontFamily: 'Inter_400Regular' },
  secondaryBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  secondaryBtnText: { color: COLORS.emerald, fontSize: 13, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  sectionTitle: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    fontFamily: 'Inter_700Bold',
  },
  sectionHint: { fontSize: 13, color: COLORS.textMuted, lineHeight: 18, fontFamily: 'Inter_400Regular' },
  factorCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  factorTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  factorTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 10, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  factorShare: { fontSize: 11, color: COLORS.emerald, fontFamily: 'Inter_400Regular' },
  factorSummary: { fontSize: 13, color: '#D1D5DB', lineHeight: 18, fontFamily: 'Inter_400Regular' },
  actionCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionCardDone: { opacity: 0.72, borderColor: 'rgba(16,185,129,0.35)' },
  actionCheck: { paddingTop: 2 },
  actionTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 4 },
  actionTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },
  actionTitleDone: { textDecorationLine: 'line-through', color: COLORS.textMuted },
  actionWhy: { fontSize: 12, color: '#D1D5DB', lineHeight: 17, fontFamily: 'Inter_400Regular', marginBottom: 4 },
  actionHow: { fontSize: 12, color: COLORS.textMuted, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  priorityPill: {
    backgroundColor: 'rgba(148,163,184,0.12)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  priorityNow: { backgroundColor: 'rgba(239,68,68,0.16)' },
  priorityMonth: { backgroundColor: 'rgba(245,158,11,0.16)' },
  priorityText: { fontSize: 10, color: COLORS.text, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  atlasBtn: {
    marginTop: 4,
    backgroundColor: COLORS.emerald,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  atlasBtnText: { color: '#04140e', fontSize: 15, fontWeight: '700', fontFamily: 'Inter_700Bold' },
  debtBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
  },
  debtBtnText: { color: COLORS.amber, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
  resourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.28)',
  },
  resourceName: { fontSize: 14, fontWeight: '600', color: COLORS.amber, fontFamily: 'Inter_600SemiBold' },
  resourceWhat: { fontSize: 12, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', marginTop: 2 },
  footerNote: { fontSize: 12, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
  logCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  logTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold' },
  logHint: { fontSize: 12, color: COLORS.textMuted, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  loggedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  loggedScore: { fontSize: 32, color: COLORS.text, fontFamily: 'JetBrainsMono_700Bold', fontWeight: '700' },
  loggedBand: { fontSize: 14, color: COLORS.emerald, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  loggedMeta: { fontSize: 11, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
  scaleRow: { flexDirection: 'row', gap: 8 },
  scaleChip: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  scaleChipOn: { borderColor: COLORS.emerald, backgroundColor: 'rgba(16,185,129,0.12)' },
  scaleChipText: { fontSize: 11, color: COLORS.textMuted, fontFamily: 'Inter_600SemiBold', fontWeight: '600', textAlign: 'center' },
  scaleChipTextOn: { color: COLORS.emerald },
  scoreInput: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 18,
    fontFamily: 'JetBrainsMono_500Medium',
  },
  scoreError: { fontSize: 12, color: COLORS.rose, fontFamily: 'Inter_400Regular' },
  saveBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  saveBtnText: { color: COLORS.text, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
  legal: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    marginTop: 8,
  },
});


export default function CreditHealthScreen() {
    if (!isFeatureAvailable('creditHealth')) return <FeatureUnavailable />;
    return <CreditHealthScreenInner />;
}
