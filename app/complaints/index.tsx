/**
 * app/complaints/index.tsx — Complaint tracker list.
 *
 * Lists all the user's complaints, shows status + escalation readiness,
 * and allows status-change transitions.
 */

import { useFocusEffect } from '@react-navigation/native';
import { Plus, RefreshCw } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { Analytics } from '../../lib/analytics';
import {
  canEscalate,
  daysUntilEscalation,
  nextStatuses,
  getRightsInfo,
  COMPLAINT_ISSUES,
} from '../../lib/complaints';
import type { ComplaintStatus } from '../../lib/complaints';
import {
  listComplaints,
  updateComplaintStatus,
} from '../../lib/complaintService';
import type { ComplaintRow } from '../../lib/complaintService';
import { translateUiString } from '../../lib/i18n/translationStore';
import { useCurrency } from '../../context/CurrencyContext';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';

const ACCENT = '#7C3AED';

const STATUS_COLORS: Record<ComplaintStatus, string> = {
  draft: '#6B7280',
  sent: '#3B82F6',
  awaiting_response: '#F59E0B',
  resolved: '#10B981',
  escalated: '#EF4444',
};

function statusLabel(s: ComplaintStatus): string {
  switch (s) {
    case 'draft': return translateUiString('Draft');
    case 'sent': return translateUiString('Sent');
    case 'awaiting_response': return translateUiString('Awaiting response');
    case 'resolved': return translateUiString('Resolved');
    case 'escalated': return translateUiString('Escalated');
  }
}

function issueLabel(issueType: string): string {
  return COMPLAINT_ISSUES.find((i) => i.type === issueType)?.label ?? issueType;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}

function ComplaintsIndexScreenInner() {
  const router = useRouter();
  const { currencySymbol } = useCurrency();

  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Track which complaint row has the status picker open
  const [statusPickerOpen, setStatusPickerOpen] = useState<string | null>(null);

  const nowISO = new Date().toISOString();

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const rows = await listComplaints();
      setComplaints(rows);
    } catch {
      // silently fail — UI shows empty state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const handleStatusChange = useCallback(async (id: string, currentStatus: ComplaintStatus, newStatus: ComplaintStatus) => {
    setStatusPickerOpen(null);
    try {
      await updateComplaintStatus(id, newStatus);
      try {
        Analytics.complaintStatusChanged({ from: currentStatus, to: newStatus });
      } catch { /* best-effort */ }
      setComplaints((prev) =>
        prev.map((c) => c.id === id ? { ...c, status: newStatus } : c)
      );
    } catch (err: unknown) {
      Alert.alert(
        translateUiString('Complaint Assistant'),
        (err instanceof Error ? err.message : null) ?? 'Could not update status.'
      );
    }
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: translateUiString('Complaint Assistant'),
          headerStyle: { backgroundColor: '#0D1117' },
          headerTintColor: '#FFF',
          headerRight: () => (
            <Pressable
              style={styles.headerBtn}
              onPress={() => router.push('/complaints/new' as any)}
              accessibilityRole="button"
              accessibilityLabel={translateUiString('New complaint')}
            >
              <Plus size={20} color="#FFF" />
            </Pressable>
          ),
        }}
      />

      {loading && complaints.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={ACCENT} size="large" />
        </View>
      ) : complaints.length === 0 ? (
        /* Empty state */
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>⚖️</Text>
          <Text style={styles.emptyTitle}>{translateUiString('Complaint Assistant')}</Text>
          <Text style={styles.emptyHint}>
            {translateUiString("Describe what went wrong — we'll draft a formal complaint letter with your rights and escalation options.")}
          </Text>
          <Pressable
            style={styles.emptyCtaBtn}
            onPress={() => router.push('/complaints/new' as any)}
            accessibilityRole="button"
          >
            <Text style={styles.emptyCtaBtnText}>
              {translateUiString('New complaint')}
            </Text>
          </Pressable>
          <Text style={styles.disclosureText}>
            {translateUiString('General guidance, not legal advice.')}
          </Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          {refreshing ? (
            <ActivityIndicator color={ACCENT} size="small" style={{ marginBottom: 12 }} />
          ) : null}

          {complaints.map((complaint) => {
            const cRegion = complaint.region ?? '';
            const days = daysUntilEscalation(complaint.sentAt, nowISO, cRegion);
            const escalatable = canEscalate(complaint.status, complaint.sentAt, nowISO, cRegion);
            const rightsInfo = getRightsInfo(complaint.issueType as any, cRegion);
            const nextS = nextStatuses(complaint.status);

            return (
              <View key={complaint.id} style={styles.row}>
                {/* Top: label + status pill */}
                <View style={styles.rowTop}>
                  <View style={styles.rowLabels}>
                    <Text style={styles.rowIssue} numberOfLines={1}>
                      {issueLabel(complaint.issueType)}
                    </Text>
                    {complaint.merchant ? (
                      <Text style={styles.rowMerchant} numberOfLines={1}>
                        {complaint.merchant}
                        {complaint.amount != null
                          ? `  ·  ${currencySymbol}${complaint.amount.toLocaleString()}`
                          : ''}
                      </Text>
                    ) : null}
                  </View>

                  {/* Status pill — tappable to open status picker */}
                  <Pressable
                    style={[styles.statusPill, { backgroundColor: STATUS_COLORS[complaint.status] + '22', borderColor: STATUS_COLORS[complaint.status] }]}
                    onPress={() => setStatusPickerOpen(statusPickerOpen === complaint.id ? null : complaint.id)}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.statusPillText, { color: STATUS_COLORS[complaint.status] }]}>
                      {statusLabel(complaint.status)}
                    </Text>
                  </Pressable>
                </View>

                {/* Created date */}
                <Text style={styles.rowDate}>{formatDate(complaint.createdAt)}</Text>

                {/* Escalation hint */}
                {escalatable && rightsInfo.regulator ? (
                  <View style={styles.escalateBanner}>
                    <Text style={styles.escalateBannerText}>
                      {translateUiString('Ready to escalate to {regulator}').replace('{regulator}', rightsInfo.regulator)}
                    </Text>
                  </View>
                ) : days !== null && days > 0 ? (
                  <Text style={styles.daysHint}>
                    {translateUiString('You can escalate in {days} days.').replace('{days}', String(days))}
                  </Text>
                ) : null}

                {/* Inline status picker */}
                {statusPickerOpen === complaint.id && nextS.length > 0 ? (
                  <View style={styles.statusPicker}>
                    {nextS.map((s) => (
                      <Pressable
                        key={s}
                        style={styles.statusPickerRow}
                        onPress={() => handleStatusChange(complaint.id, complaint.status, s)}
                      >
                        <View style={[styles.statusPickerDot, { backgroundColor: STATUS_COLORS[s] }]} />
                        <Text style={styles.statusPickerText}>{statusLabel(s)}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}

          {/* Refresh button at bottom */}
          <Pressable
            style={styles.refreshBtn}
            onPress={() => void load(true)}
            accessibilityRole="button"
          >
            <RefreshCw size={14} color="#6B7280" />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>

          {/* New complaint CTA */}
          <Pressable
            style={styles.newBtn}
            onPress={() => router.push('/complaints/new' as any)}
            accessibilityRole="button"
          >
            <Plus size={16} color="#FFF" />
            <Text style={styles.newBtnText}>{translateUiString('New complaint')}</Text>
          </Pressable>

          <Text style={styles.disclosureText}>
            {translateUiString('General guidance, not legal advice.')}
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D1117',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 4,
  },
  emptyTitle: {
    color: '#E5E7EB',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyHint: {
    color: '#6B7280',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },
  emptyCtaBtn: {
    backgroundColor: ACCENT,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 28,
    marginTop: 8,
  },
  emptyCtaBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  row: {
    backgroundColor: '#161E2B',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 14,
    marginBottom: 10,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 10,
  },
  rowLabels: {
    flex: 1,
    gap: 2,
  },
  rowIssue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '700',
  },
  rowMerchant: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  rowDate: {
    color: '#4B5563',
    fontSize: 11,
    marginTop: 2,
  },
  escalateBanner: {
    marginTop: 8,
    backgroundColor: '#F59E0B22',
    borderRadius: 6,
    padding: 8,
    borderWidth: 1,
    borderColor: '#F59E0B55',
  },
  escalateBannerText: {
    color: '#FCD34D',
    fontSize: 12,
    lineHeight: 18,
  },
  daysHint: {
    color: '#6B7280',
    fontSize: 11,
    marginTop: 6,
  },
  statusPicker: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
    paddingTop: 10,
    gap: 8,
  },
  statusPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  statusPickerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusPickerText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  headerBtn: {
    padding: 8,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    marginBottom: 8,
  },
  refreshBtnText: {
    color: '#6B7280',
    fontSize: 13,
  },
  newBtn: {
    backgroundColor: ACCENT,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  newBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
  disclosureText: {
    color: '#4B5563',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
});


export default function ComplaintsIndexScreen() {
    if (!isFeatureAvailable('complaints')) return <FeatureUnavailable />;
    return <ComplaintsIndexScreenInner />;
}
